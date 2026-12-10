import { randomUUID } from 'node:crypto'
import { VoiceSession, CONTROL_TOOLS } from '../core/session.js'
import { MossRoute } from '../routes/moss/route.js'
import { composeMossContext } from '../routes/moss/context.js'
import { NativeAudio, inputDevices } from './native-audio.js'
import { prepareWakeConfig } from './wake-keywords.js'
import { personaWakeName, resolveWakeConfig } from './wake-config.js'
import { calibrationKey, calibrationMatches } from './wake-calibration-config.js'
import { voiceRules } from './prompt-rules.js'

const SURFACE_TIMEOUT_MS = 10000
const ID = /^[a-zA-Z0-9-]{1,64}$/

// `history` is Vora's recent chat, read when a conversation opens (assistantVoice).
export function mossContext(binding, settings, history = []) {
  const persona = settings.inheritPersona && binding.persona ? binding.persona : ''
  return composeMossContext({
    name: personaWakeName(persona) || 'Vora',
    aliases: resolveWakeConfig(settings, binding).names,
    persona,
    userProfile: settings.inheritUserProfile ? binding.userProfile : '',
    customInstructions: settings.customInstructions,
    history,
    rules: voiceRules(settings).filter(row => row.slot === 'voice.persona' && (!row.enabledBy || settings[row.enabledBy] === true)),
    tools: CONTROL_TOOLS,
  })
}

// The `voice/*` endpoints of this machine's voice session: what the Web Client and
// the system companion call to start, steer and observe it.
export class VoiceHost {
  constructor({ store, settings, identity, conversation = () => [], delegate = null, recordCall = null, usage = null, timings, trace = null, createMedia = options => new NativeAudio(options), devices = inputDevices, createRoute = config => new MossRoute({ apiKey: config.mossApiKey, trace: trace?.open() ?? null }) }) {
    Object.assign(this, { store, settings, identity, conversation, recordCall, devices, createRoute })
    // What was said since the call was last recorded in Vora's timeline, by transcript line ID,
    // and the lines of this conversation already recorded there. A recorded line is final:
    // the heard part of a reply that is interrupted after its record does not come again.
    this.callLines = new Map(); this.recordedLines = new Set(); this.recordError = ''
    this.instanceId = randomUUID(); this.snapshotSequence = 0; this.surface = null; this.disposed = false
    this.preferences = { autoListen: true }; this.settingsError = ''
    this.voiceRoute = ''; this.routeSwitching = false; this.maintenanceHeld = false
    this.wake = undefined; this.wakeError = ''; this.wakeSignature = null
    this.sent = null; this.applied = null; this.contextError = ''
    this.session = new VoiceSession({
      createMedia,
      prepare: async () => {
        const [config, binding] = await Promise.all([this.settings(), this.identity()])
        this.voiceRoute = config.voiceRoute
        const wakeConfig = prepareWakeConfig(config, binding, this.store.state.wakeCalibration)
        const { keywords, calibration, ...wake } = wakeConfig
        this.wake = wake; this.wakeError = ''; this.wakeSignature = null
        return { wakeConfig, maxBufferedSeconds: 30 }
      },
      openRoute: () => this.openRoute(),
      // Vora reads what was said before a task with the task.
      delegate: delegate && (task => { this.flushCall(); return delegate(task) }),
      record: entry => { if (!this.recordedLines.has(entry.id)) this.callLines.set(entry.id, entry) },
      meter: usage && ((direction, seconds) => usage.audio(this.instanceId, 'moss-live-1.0', direction, seconds)),
      onConversationEnd: () => { this.flushCall(); this.recordedLines.clear(); usage?.flush(this.instanceId) },
      timings,
    })
    this.session.microphoneId = store.state.microphoneId || ''
    this.session.update({ microphoneId: this.session.microphoneId })
    this.timer = setInterval(() => {
      if (this.surface && Date.now() - this.surface.seenAt > SURFACE_TIMEOUT_MS) this.detach(this.surface.id)
      this.refreshWake()
    }, 2000)
    this.timer.unref?.()
  }

  // Records what was said since the last record as one stretch of the call in Vora's
  // timeline. A failed record is kept to be tried again with the next stretch.
  flushCall() {
    if (!this.recordCall || !this.callLines.size) return
    const lines = [...this.callLines.values()]
    try {
      this.recordCall({ id: lines[0].id, lines: lines.map(({ role, text }) => ({ role, text })) })
      for (const line of lines) this.recordedLines.add(line.id)
      this.callLines.clear(); this.recordError = ''
    } catch (error) { this.recordError = '通话记录没能写进 Vora 的聊天：' + error.message }
  }

  async openRoute() {
    if (this.maintenanceHeld) throw new Error('插件正在启用新版本，完成后请再次唤醒')
    const [config, binding] = await Promise.all([this.settings(), this.identity()])
    if (config.voiceRoute !== 'moss') throw new Error('本地语音线路正在迁移到新的通话核心，暂时不可用，请在设置中选择 MOSS-Live')
    this.contextError = ''
    let context
    try { context = mossContext(binding, config, await this.conversation()) } catch (error) { this.contextError = error.message; throw error }
    this.sent = context
    // The snapshot counts as applied only after the service has accepted the session.
    return { route: this.createRoute(config), persona: context.persona, instructions: context.instructions, idleMs: config.idleStandbyMinutes * 60000, onApplied: () => { this.applied = context } }
  }

  // Assistant holds this while it swaps in a new plugin version. Standby may continue;
  // a conversation may not start or be in progress.
  acquireMaintenance() {
    const state = this.session.state
    if (this.disposed || this.maintenanceHeld || this.routeSwitching || !['idle', 'active'].includes(state.phase) || state.attentionChanging || state.attention === 'conversation' && state.phase === 'active') return null
    this.maintenanceHeld = true
    let released = false
    return () => { if (!released) { released = true; this.maintenanceHeld = false } }
  }

  async refreshWake() {
    if (this.calibrationSaving || this.refreshingWake || !this.session.running) return this.calibrationSaving || this.refreshingWake
    const media = this.session.media
    this.refreshingWake = (async () => {
      try {
        const [settings, binding] = await Promise.all([this.settings(), this.identity()])
        const signature = JSON.stringify([settings.wakeWords, settings.wakeMinDbfs, settings.inheritPersona, binding.persona, this.store.state.wakeCalibration])
        if (this.session.media !== media) return
        if (signature === this.wakeSignature) { this.wakeError = ''; return }
        const config = prepareWakeConfig(settings, binding, this.store.state.wakeCalibration)
        await media.configureWake?.(config)
        if (this.session.media !== media) return
        this.wakeSignature = signature; this.wakeError = ''
        const { keywords, calibration, ...wake } = media.publicWake?.() ?? config
        this.wake = wake
      } catch (error) { if (this.session.media === media) this.wakeError = '唤醒设置未更新，继续使用原设置：' + error.message }
    })().finally(() => { this.refreshingWake = null })
    return this.refreshingWake
  }

  // A changed route setting takes effect by restarting the session in standby.
  async switchRoute() {
    if (this.disposed || this.routeSwitching) return
    this.routeSwitching = true
    try {
      const wasRunning = this.session.state.phase !== 'idle'
      await this.session.stop()
      if (wasRunning && !this.disposed) await this.session.start('listening')
    } finally { this.routeSwitching = false }
  }

  async commitCalibration(media, profile, valid) {
    const previous = media.baseWakeConfig
    try {
      await media.configureWake({ ...previous, calibration: profile }, { preserveCalibration: true })
      if (!valid()) throw new Error('校准页面或麦克风已改变，未保存校准')
      await this.store.update(state => {
        if (!valid()) throw new Error('校准结果已失效，未保存')
        if (profile) state.wakeCalibration = profile
        else delete state.wakeCalibration
      })
      this.wakeSignature = null; this.wake = media.publicWake(); this.wakeError = ''
    } catch (error) {
      if (!media.closed) {
        try { await media.configureWake(previous, { preserveCalibration: true }) }
        catch (failure) { media.fail('校准设置恢复失败：' + failure.message) }
      }
      throw error
    }
  }

  detach(surfaceId) {
    if (this.surface?.id !== surfaceId) return
    this.session.media?.clearWakeTest?.()
    this.session.media?.cancelCalibration?.()
    this.surface = null
  }

  state(payload = {}) {
    const owned = Boolean(payload.surfaceId) && this.surface?.id === payload.surfaceId
    if (owned) this.surface.seenAt = Date.now()
    const media = this.session.media, state = this.session.state
    const wake = media?.wakeSnapshot?.() || {}
    if (!owned) { wake.wakeTest = null; wake.wakeCalibration = null }
    return {
      instanceId: this.instanceId, snapshotSequence: ++this.snapshotSequence,
      state: {
        ...state, ...this.preferences, error: state.error || this.settingsError || this.recordError,
        voiceRoute: this.voiceRoute, routeSwitching: this.routeSwitching, wake: this.wake, wakeError: this.wakeError,
        tasks: [], taskCounts: { active: 0, pendingNotification: 0 }, autoplay: false,
        playbackLevel: 0, playbackLevelAt: 0, playbackMeterSupported: false, ...media?.playbackSnapshot?.(),
        wakeTest: null, wakeCalibration: null, ...wake, local: true,
      },
      run: this.session.running ? { callId: this.instanceId, runtimeRevision: this.session.revision, round: this.session.round } : null,
      surfaceOwned: owned, surfaceAvailable: !this.surface,
      ...(payload.diagnostics === true ? { diagnostics: { capture: media?.diagnostics?.() ?? null } } : {}),
    }
  }

  ownedMedia(payload, message) {
    if (!this.surface || payload.surfaceId !== this.surface.id) throw new Error(message)
    return this.session.media
  }
  standbyMedia(payload, message) {
    const media = this.ownedMedia(payload, message), state = this.session.state
    if (!this.session.running || state.attention !== 'listening' || state.attentionChanging || state.micOff) throw new Error('请先进入聆听模式并打开麦克风')
    if (this.wakeError) throw new Error(this.wakeError)
    return media
  }

  async handle(endpoint, payload) {
    if (this.disposed) throw new Error('本机语音已关闭')
    if (endpoint === 'voice/attach' || endpoint === 'voice/state') {
      try { this.preferences = { autoListen: (await this.settings()).autoListen !== false }; this.settingsError = '' }
      catch (error) { this.settingsError = error.message }
      if (this.disposed) throw new Error('本机语音已关闭')
    }
    const session = this.session
    switch (endpoint) {
      case 'voice/attach':
        if (this.surface) this.detach(this.surface.id)
        this.surface = { id: randomUUID(), seenAt: Date.now() }
        return { surfaceId: this.surface.id, ...this.state({ surfaceId: this.surface.id }) }
      case 'voice/detach': this.detach(payload.surfaceId); return { detached: true }
      case 'voice/state': break
      case 'voice/devices': return this.devices()
      case 'voice/ensure-listening': {
        if (this.routeSwitching || this.maintenanceHeld || session.state.phase === 'stopping') return { ...this.state(payload), deferred: true }
        if (session.state.phase !== 'idle') break
        const config = await this.settings()
        if (this.disposed || session.state.phase !== 'idle' || config.autoListen === false) break
        if (!await this.identity().then(() => true, () => false)) return { ...this.state(payload), deferred: true }
        if (session.state.phase === 'idle') await session.start('listening')
        break
      }
      case 'voice/start':
        if (!['listening', 'conversation'].includes(payload.attention)) throw new Error('通话模式错误')
        if (session.state.phase === 'idle') await session.start('listening')
        if (payload.attention === 'conversation') await session.setAttention('conversation')
        break
      case 'voice/stop': await session.stop(); break
      case 'voice/attention': await session.setAttention(payload.attention); break
      case 'voice/microphone': await session.setMicrophone(!session.state.micOff); break
      case 'voice/mute': session.setMuted(!session.state.muted); break
      case 'voice/resume': await session.media?.resume?.(); session.update({ error: '' }); break
      case 'voice/select-microphone':
        await session.selectMicrophone(payload.deviceId)
        await this.store.update(state => { state.microphoneId = payload.deviceId })
        break
      case 'voice/control':
        if (payload.action !== 'interrupt') throw new Error('不支持的语音操作')
        session.interrupt()
        break
      case 'voice/wake-test-start': {
        if (typeof payload.id !== 'string' || !ID.test(payload.id)) throw new Error('测试标识无效')
        this.ownedMedia(payload, '请在当前语音页面测试')
        await this.refreshWake()
        this.standbyMedia(payload, '请在当前语音页面测试').startWakeTest(payload.id)
        break
      }
      case 'voice/wake-test-stop': {
        if (typeof payload.id !== 'string' || !ID.test(payload.id)) throw new Error('测试标识无效')
        const media = this.ownedMedia(payload, '测试页面已失效')
        if (payload.clear === true) media?.clearWakeTest?.(payload.id)
        else media?.stopWakeTest?.(payload.id)
        break
      }
      case 'voice/wake-calibration-reset': {
        const media = this.ownedMedia(payload, '请在当前语音页面操作')
        if (this.calibrationSaving) throw new Error('正在保存校准，请稍候')
        await this.refreshingWake
        const valid = () => this.session.media === media && this.surface?.id === payload.surfaceId && !(media.calibration && !media.calibration.closed)
        if (!media || !valid()) throw new Error('请先退出校准，再恢复默认匹配')
        this.calibrationSaving = this.commitCalibration(media, null, valid).finally(() => { this.calibrationSaving = null })
        await this.calibrationSaving
        break
      }
      case 'voice/wake-calibration-start':
      case 'voice/wake-calibration-record':
      case 'voice/wake-calibration-retry':
      case 'voice/wake-calibration-cancel': {
        if (typeof payload.id !== 'string' || !ID.test(payload.id)) throw new Error('校准标识无效')
        if (endpoint === 'voice/wake-calibration-cancel') { this.ownedMedia(payload, '请在当前语音页面校准')?.cancelCalibration?.('', payload.id); break }
        if (this.calibrationSaving) throw new Error('正在保存校准，请稍候')
        this.ownedMedia(payload, '请在当前语音页面校准')
        await this.refreshWake()
        const media = this.standbyMedia(payload, '请在当前语音页面校准')
        if (endpoint === 'voice/wake-calibration-start') media.startCalibration(payload.id, async () => {
          await this.refreshingWake
          const calibration = media.calibration
          const valid = () => this.session.media === media && this.surface?.id === payload.surfaceId && calibration === media.calibration && !calibration.closed && calibration.state.phase === 'saving' && calibration.state.id === payload.id && calibration.key === calibrationKey(media.baseWakeConfig) && calibrationMatches(calibration.profile, media.actualDeviceId)
          if (!calibration || !valid()) throw new Error('校准结果已失效，请重新校准')
          this.calibrationSaving = this.commitCalibration(media, structuredClone(calibration.profile), valid).finally(() => { this.calibrationSaving = null })
          await this.calibrationSaving
        })
        else if (endpoint === 'voice/wake-calibration-record') {
          if (media.calibration?.state.id !== payload.id) throw new Error('校准页面已失效')
          media.calibration.record(payload.step)
        } else {
          if (media.calibration?.state.id !== payload.id || media.calibration.state.phase !== 'save-error') throw new Error('没有待重试的保存')
          await media.calibration.save()
        }
        break
      }
      default: throw new Error('未知本机语音操作')
    }
    return this.state(payload)
  }

  async close() {
    this.disposed = true; clearInterval(this.timer); this.surface = null
    await this.session.stop()
  }
}
