import { PLUGINS_ROOT } from './paths.js'
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { legacyCatalog, parseCatalog, discoverDevices, selectDevice, textValue, objectValue } from './catalog.js'
import { readRegistry, haRegistry } from './ha-registry.js'
import { deviceSnapshot, deviceAction, deviceMatches, coverMatcher } from './device-adapters.js'
import { resolveAddress } from './home.js'
import { syncXiaomiDevices } from './xiaomi-sync.js'
import { HomeDiagnostics } from './home-diagnostics.js'

export function deviceSummary(device, registered) {
  const primary = device.entities.find(e => e.entityId === device.entityId)
  const state = primary?.snapshot
  const fields = ['state', 'value', 'unit', 'brightness', 'brightnessPercent', 'colorTempKelvin', 'rgbColor', 'effect', 'colorMode', 'hvacMode', 'temperature', 'targetTemperature', 'currentTemperature', 'percentage', 'presetMode', 'fanMode', 'swingMode', 'oscillating', 'position', 'deviceClass', 'rawState', 'updatedAt', 'reportedAt']
  const gaps = new Map()
  for (const gap of device.capabilityGaps) {
    const key = JSON.stringify([gap.domain, gap.reason, gap.unmappedFeatures])
    const row = gaps.get(key) ?? { domain: gap.domain, reason: gap.reason, nextSkill: gap.nextSkill, count: 0, ...(gap.unmappedFeatures === undefined ? {} : { unmappedFeatures: gap.unmappedFeatures }) }
    row.count++; gaps.set(key, row)
  }
  return {
    id: device.id, name: device.name, room: device.room ?? '', kind: device.kind, registered,
    discovered: device.discovered, entityChanged: device.entityChanged,
    entityId: device.entityId, available: device.discovered && state?.available !== false && !!state,
    state: state ? Object.fromEntries(fields.filter(k => state[k] !== undefined && state[k] !== null).map(k => [k, state[k]])) : null,
    capabilities: state?.capabilities ?? {},
    features: Object.fromEntries([...new Set(device.entities.map(e => e.domain))].map(domain => [domain, device.entities.filter(e => e.entityId !== device.entityId && e.domain === domain).map(e => e.name)]).filter(([, names]) => names.length)),
    capabilityGaps: [...gaps.values()],
    ...(!state?.available ? { nextAction: { tool: 'home_manage_devices', action: 'diagnose', device: device.id } } : {}),
    details: '需要功能范围、绑定或排障证据时，使用当前设备 ID 和 detail=full 查询。',
  }
}

export class DeviceManager {
  constructor(home, store, { registry = readRegistry, transport = haRegistry, stateFile = join(PLUGINS_ROOT, 'home', 'operations.json'), diagnostics = {} } = {}) {
    this.home = home; this.store = store; this.registry = registry; this.transport = transport; this.stateFile = stateFile; this.busy = false
    this.diagnostics = new HomeDiagnostics(this, diagnostics)
  }
  async context(caller, { ensure = true } = {}) {
    const signal = this.home.signal(caller)
    if (ensure && this.home.environment) {
      const environment = await this.home.environment.ensure(signal)
      if (environment.status !== 'ready') return { attention: environment }
    }
    const saved = this.store.read('home')
    if (typeof saved.value.accessToken !== 'string' || !saved.value.accessToken.trim() || saved.value.accessToken.length > 4096 || /[\x00-\x1f]/.test(saved.value.accessToken)) throw Error('请在家庭控制设置中保存 HA 令牌，不要在聊天中提供')
    const settings = { baseUrl: resolveAddress(saved.value.baseUrl), accessToken: saved.value.accessToken }
    const catalog = legacyCatalog(saved.value)
    return { saved, settings, catalog, signal }
  }
  async inventory(context) {
    const data = await this.registry(context.settings, context.signal)
    return { data, candidates: discoverDevices(data) }
  }
  async list(args = {}, caller) {
    if (!objectValue(args) || Object.keys(args).some(k => !['device', 'kind', 'includeCandidates', 'detail', 'limit', 'offset'].includes(k)) || (args.detail !== undefined && !['summary', 'full'].includes(args.detail)) || (args.includeCandidates !== undefined && typeof args.includeCandidates !== 'boolean') || (args.device !== undefined && !textValue(args.device)) || (args.kind !== undefined && !textValue(args.kind))) throw Error('设备查询参数无效')
    const limit = args.limit ?? 20, offset = args.offset ?? 0
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50 || !Number.isSafeInteger(offset) || offset < 0) throw Error('设备分页需要 limit=1–50、offset>=0')
    if (args.detail === 'full' && !args.device) throw Error('完整能力查询需要指定唯一设备')
    const context = await this.context(caller)
    if (context.attention) return context.attention
    const { catalog, settings, signal, saved } = context, { data, candidates } = await this.inventory(context)
    const unit = await this.home.climateContext(settings, signal)
    const project = record => {
      const fresh = candidates.find(c => c.id === record.id || c.bindings.some(b => b.entityId === record.entityId))
      const bindings = record.bindings.map(b => fresh?.bindings.find(n => n.key === b.key || n.entityId === b.entityId) ?? b)
      return { ...record, discovered: !!fresh, capabilityGaps: fresh?.capabilityGaps ?? [], entityChanged: bindings.some((b, i) => b.entityId !== record.bindings[i].entityId), entities: bindings.map(b => {
        const state = data.states.find(s => s.entity_id === b.entityId)
        return { ...b, ...(state ? { snapshot: deviceSnapshot(b.domain, { name: b.name, entityId: b.entityId }, state, unit) } : { available: false }) }
      }) }
    }
    const registered = catalog.devices.map(project)
    const pending = candidates.filter(c => !catalog.devices.some(d => d.id === c.id || c.bindings.some(b => b.entityId === d.entityId))).map(project)
    const all = [...registered, ...pending]
    const chosen = args.device ? selectDevice(all, args.device, args.kind, catalog.defaults) : null
    const matches = all.filter(d => (!chosen || d.id === chosen.id) && (!args.kind || d.kind === args.kind) && (args.includeCandidates !== false || registered.includes(d)))
    const page = matches.slice(offset, offset + limit)
    const projectResult = d => args.detail === 'full' ? d : deviceSummary(d, registered.includes(d))
    return { status: 'ready', revision: saved.revision, catalogRevision: catalog.revision, defaults: catalog.defaults, detail: args.detail ?? 'summary', total: matches.length, offset, nextOffset: offset + page.length < matches.length ? offset + page.length : null, devices: page.filter(d => registered.includes(d)).map(projectResult), candidates: page.filter(d => pending.includes(d)).map(projectResult), verification: 'home_assistant_state' }
  }
  async remember(operation) {
    await mkdir(join(this.stateFile, '..'), { recursive: true, mode: 0o700 })
    const previous = await readFile(this.stateFile, 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return null; throw error })
    const history = previous ? [...(previous.history ?? []), ...(!previous.id || previous.id === operation.id ? [] : [Object.fromEntries(Object.entries(previous).filter(([k]) => k !== 'history'))])].slice(-16) : []
    const temporary = this.stateFile + '.' + randomUUID()
    await writeFile(temporary, JSON.stringify({ ...operation, history }), { mode: 0o600 }); await rename(temporary, this.stateFile)
  }
  async manage(args, caller) {
    if (!objectValue(args) || Object.keys(args).some(k => !['action', 'device', 'name', 'aliases', 'entityId', 'setDefault', 'revision', 'entryId'].includes(k)) || !['register', 'update', 'sync', 'status', 'diagnose', 'recover'].includes(args.action)) throw Error('设备维护参数无效')
    if (args.action === 'status') {
      try { const result = JSON.parse(await readFile(this.stateFile, 'utf8')); return result.status === 'running' && !this.busy ? { ...result, status: 'interrupted', message: '上次维护中断；先重新查询，不自动重放配置或设备写入' } : result }
      catch (error) { if (error.code === 'ENOENT') return { status: 'idle' }; throw Error('维护记录不可读') }
    }
    if (this.busy || this.home.busy) throw Error('家庭设备维护或控制正在进行，请等待当前结果')
    this.busy = true; this.home.busy = true
    const diagnostic = ['diagnose', 'recover'].includes(args.action)
    const operation = { id: randomUUID(), action: args.action, status: 'running', startedAt: new Date().toISOString() }
    try {
      if (diagnostic && (!textValue(args.device) || Object.keys(args).some(k => !['action', 'device'].includes(k)))) throw Error('诊断/恢复需要唯一 device，不能夹带登记或同步参数')
      if (!diagnostic) await this.remember(operation)
      const context = await this.context(caller, { ensure: !diagnostic })
      if (diagnostic) return await this.diagnostics[args.action === 'diagnose' ? 'diagnose' : 'recover'](context, args.device)
      if (context.attention) { await this.remember({ ...operation, status: 'attention_required', result: context.attention }); return context.attention }
      const { saved, catalog, signal } = context
      if (args.revision !== undefined && args.revision !== saved.revision) throw Error('设备配置已变化，请重新查询后合并')
      if (args.action === 'sync') {
        const result = await syncXiaomiDevices(this.home, context, args.entryId, this.transport)
        await this.remember({ ...operation, ...result, finishedAt: new Date().toISOString() })
        return result
      }
      const { candidates } = await this.inventory(context)
      const old = args.action === 'update' ? selectDevice(catalog.devices, args.device, undefined, catalog.defaults) : null
      const target = old ? candidates.find(c => c.id === old.id || c.bindings.some(b => old.bindings.some(o => o.key === b.key || o.entityId === b.entityId))) : selectDevice([...candidates, ...catalog.devices.filter(d => !candidates.some(c => c.id === d.id || c.bindings.some(b => b.entityId === d.entityId)))], args.device)
      if (!target) throw Error('设备暂未发现；保留登记，不删除失联设备')
      if (!target.bindings.length) {
        const result = { status: 'adaptation_required', device: target, message: '设备已发现，但没有已适配实体；加载 dsh-plugin-maintain 补充适配后再登记，未修改目录' }
        await this.remember({ ...operation, ...result }); return result
      }
      const existing = old ?? catalog.devices.find(d => d.id === target.id || target.bindings.some(b => b.entityId === d.entityId))
      if (!args.entityId && !existing && target.primaryCandidates?.length > 1) { const result = { status: 'selection_required', message: '多个主实体，请指定 entityId', candidates: target.primaryCandidates }; await this.remember({ ...operation, ...result }); return result }
      const name = args.name ?? existing?.name ?? target.name, aliases = args.aliases ?? existing?.aliases ?? [target.originalName].filter(n => n && n !== name)
      if (!textValue(name) || !Array.isArray(aliases) || !aliases.every(textValue)) throw Error('设备名称或别名无效')
      const record = { id: target.id, haDeviceId: target.haDeviceId, name, kind: existing?.kind ?? target.kind, room: target.room, model: target.model, aliases, entityId: args.entityId ?? (existing ? target.bindings.find(b => b.key === existing.bindings.find(x => x.entityId === existing.entityId)?.key || b.entityId === existing.entityId)?.entityId : null) ?? target.entityId, bindings: target.bindings }
      if (!record.bindings.some(b => b.entityId === record.entityId)) throw Error('主实体不属于此设备')
      if (existing) catalog.devices[catalog.devices.indexOf(existing)] = record
      else catalog.devices.push(record)
      for (const [kind, id] of Object.entries(catalog.defaults)) if (id === existing?.id) catalog.defaults[kind] = record.id
      if (args.setDefault === true || (!catalog.defaults[record.kind] && catalog.devices.filter(d => d.kind === record.kind).length === 1)) catalog.defaults[record.kind] = record.id
      catalog.revision++
      parseCatalog(catalog); signal.throwIfAborted()
      this.store.update('home', saved.revision, current => {
        for (const key of ['lights', 'airConditioners', 'defaultLight', 'defaultAirConditioner']) delete current[key]
        return { ...current, deviceCatalog: JSON.stringify(catalog) }
      })
      const result = { status: 'registered', device: record, catalogRevision: catalog.revision, message: '设备已登记，尚未执行实物控制；按 mihome-manage 的验证流程继续' }
      await this.remember({ ...operation, status: 'completed', deviceId: record.id, finishedAt: new Date().toISOString() })
      return result
    } catch (error) {
      if (!diagnostic) await this.remember({ ...operation, status: 'interrupted', message: '维护未完成，请查询现状后继续；没有自动重放', finishedAt: new Date().toISOString() })
      throw error
    } finally { this.busy = false; this.home.busy = false }
  }
  async control(args, caller) {
    if (!objectValue(args) || Object.keys(args).some(k => !['device', 'kind', 'feature', 'changes', 'purpose'].includes(k)) || !objectValue(args.changes) || (args.purpose !== undefined && !['control', 'verification'].includes(args.purpose))) throw Error('设备控制参数无效')
    if (this.busy) throw Error('正在维护设备目录，请等待结果')
    this.busy = true
    try {
    const context = await this.context(caller)
    if (context.attention) return context.attention
    const record = selectDevice(context.catalog.devices, args.device, args.kind, context.catalog.defaults)
    const { candidates } = await this.inventory(context), found = candidates.find(c => c.id === record.id || c.bindings.some(b => b.entityId === record.entityId))
    if (!found) throw Error('已登记设备未在 HA 中找到，请先更新目录；不猜测替代实体')
    const choices = record.bindings.filter(b => args.feature ? [b.key, b.entityId, b.name].includes(args.feature) : b.entityId === record.entityId)
    if (choices.length !== 1) throw Error('未找到唯一功能，请查询 home_devices 的实体列表')
    const binding = choices[0]
    if (!found.bindings.some(b => b.entityId === binding.entityId && (b.key === binding.key || record.id.startsWith('legacy:')))) throw Error('实体身份已变化，请先更新设备目录')
    if (args.purpose === 'verification' && (!['light', 'fan', 'air_purifier', 'curtain'].includes(record.kind) || binding.entityId !== record.entityId)) throw Error('此设备不允许自动实物测试；登记后只读验证，等待用户明确控制请求')
    const target = { name: record.name, entityId: binding.entityId }, domain = binding.domain
    const operation = { id: randomUUID(), action: 'control', purpose: args.purpose ?? 'control', deviceId: record.id, feature: binding.key, changes: args.changes, status: 'running', startedAt: new Date().toISOString() }
    const currentConfig = () => { if (this.store.read('home').revision !== context.saved.revision) throw Error('设备配置在控制准备期间变化，请重新查询；没有发送动作') }
    // 窗帘开合是行程动作：写入非阻塞，过渡态不算完成，并按行程放宽核验窗口。其他域沿用原有可用性判定。
    const cover = domain === 'cover'
    const available = s => s.available !== false && !['unknown', 'unavailable'].includes(s.state) && (!cover || ['open', 'closed', 'opening', 'closing'].includes(s.state))
    const result = await this.home.control(args.changes, context.signal, {
      label: record.name, key: 'device', domain, find: () => target,
      prepare: async signal => { signal.throwIfAborted(); currentConfig(); return { settings: context.settings } },
      project: (d, s, c) => deviceSnapshot(domain, d, s, c), plan: (a, s) => deviceAction(domain, a, s),
      matches: cover ? (a, e) => coverMatcher(e)(a) : (a, e, rounding) => deviceMatches(domain, a, e, rounding),
      available,
      ...(cover ? { verifyMs: 60000 } : {}), readContext: (s, signal) => this.home.climateContext(s, signal),
      onPrepared: async receipt => { Object.assign(operation, receipt); await this.remember(operation); currentConfig() }, stableReads: 2,
    })
    await this.remember({ ...operation, status: result.status, result, finishedAt: new Date().toISOString() })
    return result
    } finally { this.busy = false }
  }
}
