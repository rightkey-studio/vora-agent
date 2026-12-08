import { readFile, mkdir, writeFile, rename, unlink } from 'node:fs/promises'
import { dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { discoverDevices, selectDevice } from './catalog.js'
import { stateEvidence, diagnosticFailure } from './ha-evidence.js'
import { deviceSnapshot } from './device-adapters.js'

const nextDiagnosis = device => ({ tool: 'home_manage_devices', action: 'diagnose', device })
const maintenance = { tool: 'skill', name: 'dsh-plugin-maintain' }
const entityEvidence = state => {
  const evidence = stateEvidence(state)
  const actionHistory = state?.entity_id?.startsWith('button.')
  return { ...evidence, ...(actionHistory && state.state === 'unknown' ? { available: null } : {}), stateMeaning: actionHistory ? 'last_action_time' : 'device_state' }
}
const timestamp = value => typeof value === 'number' && Number.isFinite(value) ? new Date(value * 1000).toISOString() : null

// Only fixed classifications leave the host; integration logs can contain account IDs and tokens.
export function logEvidence(logs, now = Date.now()) {
  const patterns = [
    ['cloud_disconnect', /mips.*disconnect|mqtt.*disconnect/i],
    ['cloud_reconnect', /mips.*(?:reconnect|connect success)|mqtt.*reconnect/i],
    ['property_refresh_failed', /(?:get_prop|refresh.*(?:prop|device)).*(?:fail|error|timeout)/i],
    ['cloud_authorization_error', /(?:oauth|token).*(?:invalid|expired|fail)/i],
  ]
  return logs.filter(row => /^custom_components\.xiaomi_home(?:\.|$)/.test(row.name ?? '')).flatMap(row => {
    const message = Array.isArray(row.message) ? row.message.join(' ') : String(row.message ?? '')
    return patterns.filter(([, pattern]) => pattern.test(message)).map(([kind]) => ({ kind, lastSeen: timestamp(row.timestamp), count: Number.isSafeInteger(row.count) ? row.count : 1, recent: Number.isFinite(row.timestamp) && row.timestamp * 1000 >= now - 300000 && row.timestamp * 1000 <= now }))
  }).sort((a, b) => (b.lastSeen ?? '').localeCompare(a.lastSeen ?? '')).slice(0, 8)
}

export class HomeDiagnostics {
  constructor(manager, { file = manager.stateFile + '.recovery', pollMs = 2000, verifyMs = 60000, cooldownMs = 600000, now = Date.now } = {}) {
    this.manager = manager; this.file = file; this.pollMs = pollMs; this.verifyMs = verifyMs; this.cooldownMs = cooldownMs; this.now = now
  }
  async records() {
    try {
      const value = JSON.parse(await readFile(this.file, 'utf8'))
      if (!value || Array.isArray(value) || typeof value !== 'object' || Object.values(value).some(row => !row || !Number.isFinite(row.attemptedAt) || !['submitted', 'unconfirmed', 'recovered', 'attention_required'].includes(row.status))) throw Error('invalid recovery records')
      return value
    } catch (error) { if (error.code === 'ENOENT') return {}; throw Error('恢复记录不可读，停止重载以免重放未知操作') }
  }
  async save(records) {
    await mkdir(dirname(this.file), { recursive: true, mode: 0o700 })
    const temporary = this.file + '.' + randomUUID()
    try { await writeFile(temporary, JSON.stringify(records), { mode: 0o600, flag: 'wx' }); await rename(temporary, this.file) }
    finally { await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error }) }
  }
  key(context, report) { return context.settings.baseUrl + '|' + report.integration.entryId }
  async inspect(context, selector, { logs = true } = {}) {
    const { manager } = this, { settings, signal, catalog } = context
    let data, entries
    try {
      data = await manager.registry(settings, signal)
      ;[entries] = await manager.transport(settings, ['config_entries/get'], signal)
    } catch (error) { signal.throwIfAborted(); return diagnosticFailure(error) }
    const candidates = discoverDevices(data)
    const all = [...catalog.devices, ...candidates.filter(c => !catalog.devices.some(d => d.id === c.id || d.entityId === c.entityId))]
    const matchingBinding = all.filter(d => d.bindings.some(b => b.entityId === selector))
    const target = matchingBinding.length === 1 ? matchingBinding[0] : selectDevice(all, selector)
    const entityId = matchingBinding.length === 1 ? selector : target.entityId
    const entity = data.entities.find(e => e.entity_id === entityId)
    const binding = target.bindings.find(b => b.entityId === entityId)
    const device = data.devices.find(d => d.id === target.haDeviceId || d.id === entity?.device_id)
    const entry = entries.find(e => e.entry_id === entity?.config_entry_id && e.domain === 'xiaomi_home')
    const raw = data.states.find(s => s.entity_id === entityId)
    const primary = { entityId, disabled: !!entity?.disabled_by, ...entityEvidence(raw) }
    const peers = data.entities.filter(e => device && e.device_id === device.id && e.platform === 'xiaomi_home').map(e => ({ entityId: e.entity_id, disabled: !!e.disabled_by, ...entityEvidence(data.states.find(s => s.entity_id === e.entity_id)) }))
    let status = 'healthy', reason = 'ha_entity_available', nextAction, recoveryAllowed = false
    if (!entity || !raw) { status = 'attention_required'; reason = 'entity_missing'; nextAction = { tool: 'home_devices', device: target.id, detail: 'full' } }
    else if (entity.device_id !== device?.id || binding && !target.id.startsWith('legacy:') && binding.key !== (entity.unique_id || entity.entity_id)) { status = 'attention_required'; reason = 'entity_identity_changed'; nextAction = { tool: 'home_devices', device: target.id, detail: 'full' } }
    else if (entity.platform !== 'xiaomi_home' || !entry || !device?.config_entries?.includes(entry.entry_id)) { status = 'adaptation_required'; reason = 'integration_binding_unverified'; nextAction = maintenance }
    else if (entity.disabled_by || device.disabled_by || entry.disabled_by) { status = 'attention_required'; reason = 'disabled'; nextAction = { tool: 'home_setup', action: 'open_xiaomi' } }
    else if (entry.state !== 'loaded') { status = 'attention_required'; reason = 'integration_not_loaded'; nextAction = { tool: 'home_setup', action: 'status' } }
    else if (!['climate', 'light', 'cover', 'fan', 'switch', 'number', 'select', 'sensor', 'binary_sensor'].includes(entityId.split('.')[0])) { status = 'adaptation_required'; reason = 'unsupported_entity_domain'; nextAction = maintenance }
    else if (!primary.available) { status = 'degraded'; reason = raw.state === 'unavailable' ? 'ha_entity_unavailable' : 'ha_state_unknown'; recoveryAllowed = true; nextAction = { tool: 'home_manage_devices', action: 'recover', device: entityId } }
    else {
      const snapshot = deviceSnapshot(entityId.split('.')[0], { name: target.name, entityId }, raw)
      if (snapshot.state === 'unknown') { status = 'adaptation_required'; reason = 'state_contract_mismatch'; nextAction = maintenance }
    }
    let logStatus = 'not_requested', events = []
    if (logs) {
      try { const [rows] = await manager.transport(settings, ['system_log/list'], signal); events = logEvidence(rows, this.now()); logStatus = 'available' }
      catch { signal.throwIfAborted(); logStatus = 'unavailable' }
    }
    return {
      status, reason, observedAt: new Date(this.now()).toISOString(), baseUrl: settings.baseUrl,
      device: { id: target.id, name: target.name, model: target.model ?? null, entityId },
      primary, entities: peers, entitySummary: { total: peers.length, reportedUnavailable: peers.filter(e => e.rawState === 'unavailable').length, knownDeviceStates: peers.filter(e => e.stateMeaning === 'device_state' && e.available).length, unknownDeviceStates: peers.filter(e => e.stateMeaning === 'device_state' && e.rawState === 'unknown').length, unknownActionHistory: peers.filter(e => e.stateMeaning === 'last_action_time' && e.rawState === 'unknown').length }, integration: entry ? { entryId: entry.entry_id, domain: entry.domain, state: entry.state, disabled: !!entry.disabled_by } : null,
      physicalOnline: 'unknown', cloudOnline: 'not_observed', continuousRefresh: 'not_verified', recoveryAllowed, ...(nextAction ? { nextAction } : {}),
      logs: { status: logStatus, scope: 'xiaomi_home_integration', events },
      message: status === 'healthy' ? '本次 HA 主实体可用；单次快照及时间戳不能证明持续刷新正常。按钮 unknown 仅表示没有最近动作时间，不能说按钮或整机离线。历史不可用不代表当前离线。' : '这是 HA 与集成层证据，不能据此判定实物离线。米家/小爱可控时应检查状态推送与刷新链路；现有实体不可用不使用设备导入同步。',
      limitations: '读取 HA 状态不是主动查询小米云；日志可能涉及同一集成的其他设备，历史断线不能证明当前仍断线。',
    }
  }
  async diagnose(context, selector) {
    const report = await this.inspect(context, selector)
    if (!report.integration) return report
    const records = await this.records(), key = this.key(context, report), previous = records[key]
    if (report.status === 'healthy' && previous && previous.entityId === report.device.entityId && previous.status !== 'recovered') {
      records[key] = { ...previous, status: 'recovered', observedAt: report.observedAt }; await this.save(records)
    }
    if (previous) report.recovery = { ...records[key], nextEligibleAt: new Date(previous.attemptedAt + this.cooldownMs).toISOString() }
    if (report.recoveryAllowed && previous && (records[key].status !== 'recovered' || this.now() < previous.attemptedAt + this.cooldownMs)) {
      report.recoveryAllowed = false; report.nextAction = maintenance
      report.message += ' 该集成已有恢复记录；未恢复前不重复重载，冷却期间也不重载。继续检查证据或维护插件。'
    }
    return report
  }
  async recover(context, selector) {
    const before = await this.diagnose(context, selector)
    if (before.status === 'healthy') return { status: 'unchanged', reloadSent: false, diagnosis: before, message: 'HA 实体已可用，无需重载；未发送设备动作。' }
    if (!before.recoveryAllowed) return { status: 'blocked', reloadSent: false, diagnosis: before, nextAction: before.nextAction, message: '诊断不允许自动重载，请按诊断回执继续。' }
    const { manager } = this, { settings, signal, saved } = context
    const entryId = before.integration.entryId
    if (!/^[a-zA-Z0-9_-]+$/.test(entryId)) throw Error('集成 ID 无效，未重载')
    if (manager.store.read('home').revision !== saved.revision) throw Error('家庭配置已变化，请重新诊断；未重载')
    const records = await this.records(), key = this.key(context, before)
    const previous = records[key]
    signal.throwIfAborted()
    records[key] = { attemptedAt: this.now(), status: 'submitted', entityId: before.device.entityId }
    await this.save(records)
    let acknowledgement = 'unknown', after = before, consecutive = 0, dispatched = false
    try {
      signal.throwIfAborted()
      if (manager.store.read('home').revision !== saved.revision) throw Error('家庭配置已变化，未重载')
      try {
        dispatched = true
        const response = await manager.home.request(settings, `/api/config/config_entries/entry/${entryId}/reload`, signal, {})
        if (response?.require_restart === true) {
          records[key].status = 'attention_required'; await this.save(records)
          return { status: 'attention_required', reloadSent: true, diagnosis: before, nextAction: maintenance, message: 'HA 报告集成重载后需要进一步恢复；没有重启 HA 或虚拟机，也没有发送设备动作。' }
        }
        if (response?.require_restart === false) acknowledgement = 'received'
      } catch (error) {
        if (error.code === 'ha_unauthorized') {
          records[key].status = 'attention_required'; await this.save(records)
          return { ...diagnosticFailure(error), reloadSent: false, message: 'HA 拒绝集成重载；检查现有权限，不重新申请小米授权。' }
        }
      }
      const deadline = this.now() + this.verifyMs
      do {
        signal.throwIfAborted()
        if (manager.store.read('home').revision !== saved.revision) throw Error('家庭配置在恢复期间变化')
        after = await this.inspect(context, before.device.entityId, { logs: false })
        const healthy = after.status === 'healthy' && after.integration?.entryId === entryId
        consecutive = healthy ? consecutive + 1 : 0
        if (consecutive >= 2) {
          records[key].status = 'recovered'; records[key].observedAt = after.observedAt; await this.save(records)
          return { status: 'recovered', reloadSent: true, acknowledgement, before, diagnosis: after, message: '目标所属 Xiaomi Home 集成已尝试重载，HA 连续两次回报目标可用；未发送设备开关或重放此前指令。恢复相关性不能证明最初断线的唯一原因。' }
        }
        await delay(this.pollMs, undefined, { signal })
      } while (this.now() < deadline)
    } catch (error) {
      if (!dispatched) {
        if (previous) records[key] = previous
        else delete records[key]
        await this.save(records); throw error
      }
    }
    records[key].status = 'unconfirmed'; await this.save(records)
    return { status: 'unconfirmed', reloadSent: true, acknowledgement, diagnosis: after, nextAction: nextDiagnosis(before.device.entityId), nextSkill: 'dsh-plugin-maintain', message: '重载可能已提交，目标恢复尚未确认；只查询不重载、不重放设备指令。持续异常时加载维护技能，附带诊断证据。' }
  }
}
