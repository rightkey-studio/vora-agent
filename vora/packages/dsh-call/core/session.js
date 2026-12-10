import { Playback } from './playback.js'
import { CAPTURE_RATE, PLAYBACK_RATE, assertRoute } from './route.js'

const END_TOOL = 'end_conversation'
const CANCEL_TOOL = 'cancel_task'
const FAREWELL_GRACE_MS = 2500
// A task that takes a while gets one spoken word that it is still going; one that
// takes too long to wait for is closed on the route with a word that its result will
// be in the chat, while Vora goes on. The service sends no deadline of its own (KB-248);
// when it does, the task is closed a little before it.
export const DELEGATION_TIMINGS = Object.freeze({ progressMs: 45_000, limitMs: 600_000, marginMs: 3_000 })
const STILL_WORKING = '这件事还在处理，需要多一点时间'
const LEFT_IN_CHAT = '这件事比较久，还没做完；做完的结果会留在聊天里'
// Being asked to be quiet is the model's own business and keeps the connection.
// Ending the conversation closes it; cancelling is a tool rather than a task
// ("停止任务：……") so that stopping is a definite act, not something Vora has to read.
export const CONTROL_TOOLS = [
  { name: END_TOOL, description: '仅在用户明确表示结束这次对话时调用，例如“今天就到这里”“结束对话”“断开连接”“回到待机”。调用后连接会关闭，用户需要重新唤醒你。用户只是要你安静、别说话、先退下或等一会儿时不要调用，自己停下来等着即可。' },
  { name: CANCEL_TOOL, description: '用户要求停下、取消或不用再做正在后台处理的事时调用，例如“别查了”“不用了，取消吧”“停下刚才那件事”。调用后后台的事会停止。不要为此再交一个“停止任务”给后台。' },
]

const idle = () => ({
  phase: 'idle', attention: 'listening', attentionChanging: false, cloudConnected: false,
  stage: '', activity: '', transcript: '', error: '',
  muted: false, micOff: false, localLevel: 0, remoteLevel: 0,
  microphoneName: '', microphoneId: '', inputWarning: '',
})

// One voice session on this machine: it owns the microphone and the player, waits in
// local standby for the wake word, and holds a route open only while in conversation.
//
// Ports
//   createMedia(options)   the native capture/playback stack
//   prepare()              -> { wakeConfig, maxBufferedSeconds } for a new session
//   openRoute()            -> { route, persona, instructions, idleMs?, onApplied? } for one conversation;
//                          after idleMs without the route speaking, the session returns to standby
//   delegate(task)         -> { result }; runs a task the route handed over. Its signal
//                          aborts with reason 'cancel' when the user cancels, with 'closed'
//                          when the conversation ends, and with 'timeout' when it ran too
//                          long to wait for
//   record(entry)          receives finished transcript lines
//   meter(direction, seconds)  receives the duration of audio sent ('input') and received ('output')
//   onConversationEnd()    called each time a conversation's route has been closed
export class VoiceSession {
  constructor({ createMedia, prepare, openRoute, delegate = null, record = () => {}, meter = null, onConversationEnd = null, timings = DELEGATION_TIMINGS, now = Date.now }) {
    Object.assign(this, { createMedia, prepare, openRoute, delegate, record, timings, now })
    this.meter = meter || (() => {}); this.onConversationEnd = onConversationEnd || (() => {})
    this.state = idle(); this.listeners = new Set()
    this.media = null; this.route = null; this.playback = null
    this.microphoneId = ''; this.resumeId = null; this.revision = 0; this.round = 0
    this.transition = Promise.resolve(); this.wanted = null; this.generation = 0
    this.delegations = new Map(); this.endRequested = false; this.idleMs = 0
  }

  subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  update(patch) {
    this.state = { ...this.state, ...patch }
    this.media?.setAudioPriority?.(this.conversing && !this.state.micOff ? 'listening' : 'idle')
    for (const listener of this.listeners) listener()
  }
  get running() { return this.state.phase === 'active' }
  get conversing() { return this.running && this.state.attention === 'conversation' && !this.state.attentionChanging && this.route !== null }

  async start(attention = 'listening') {
    if (this.state.phase !== 'idle') return
    const generation = ++this.generation
    this.update({ ...idle(), microphoneId: this.microphoneId, phase: 'preparing', stage: '等待麦克风授权' })
    try {
      const { wakeConfig, maxBufferedSeconds } = await this.prepare()
      if (generation !== this.generation) return
      const current = () => generation === this.generation
      this.media = this.createMedia({
        deviceId: this.microphoneId, outputSampleRate: PLAYBACK_RATE, wakeConfig, maxBufferedSeconds,
        onFrame: frame => {
          if (!current() || !this.conversing || this.state.micOff) return
          this.route.audio(Buffer.from(frame))
          this.meter('input', frame.byteLength / 2 / CAPTURE_RATE)
        },
        onPlayed: id => { if (current()) this.playback?.played(id) },
        onLevel: level => { if (current()) this.update({ localLevel: level }) },
        onOutput: level => { if (current()) this.update({ remoteLevel: this.conversing && !this.state.muted ? level : 0 }) },
        onWake: () => { if (current() && !this.state.micOff) this.setAttention('conversation') },
        onStandby: message => { if (current()) this.setAttention('listening', message) },
        onError: message => { if (current()) this.update({ error: message }) },
        onFailure: message => { if (current()) this.stop(message) },
      })
      await this.media.start()
      if (!current()) return
      this.media.standby(true)
      this.update({ phase: 'active', stage: '本地待机' })
      this.refreshMicrophone()
    } catch (error) {
      if (generation === this.generation) await this.stop(error.message)
      return
    }
    if (attention === 'conversation') await this.setAttention('conversation')
  }

  async stop(reason = '') {
    if (this.state.phase === 'idle') return
    this.generation++; this.wanted = null
    this.update({ phase: 'stopping', stage: '结束通话', localLevel: 0, remoteLevel: 0 })
    await this.transition.catch(() => {})
    await this.closeRoute()
    const media = this.media
    this.media = null
    await media?.close()
    this.update({ ...idle(), microphoneId: this.microphoneId, error: reason })
  }

  // Requests are applied one at a time and only the latest one matters: a wake word
  // heard while the previous conversation is still closing must still be honoured.
  setAttention(attention, reason = '') {
    if (!['listening', 'conversation'].includes(attention)) throw new Error('聆听状态错误')
    if (!this.running) return Promise.resolve()
    this.wanted = { attention, reason }
    this.transition = this.transition.catch(() => {}).then(async () => {
      const wanted = this.wanted
      if (!wanted || !this.running) return
      this.wanted = null
      if (wanted.attention === this.state.attention) { if (wanted.reason) this.update({ error: wanted.reason }); return }
      if (wanted.attention === 'conversation') await this.enterConversation()
      else await this.enterStandby(wanted.reason)
    })
    return this.transition
  }

  async enterConversation() {
    const generation = this.generation
    this.revision++
    this.update({ attention: 'conversation', attentionChanging: true, error: '', stage: '正在建立语音连接' })
    // Capture keeps buffering while the route connects, so the words that follow the
    // wake word are not lost.
    this.media.standby(false)
    let route = null
    try {
      const opened = await this.openRoute()
      route = assertRoute(opened.route)
      const { sessionId } = await route.start({
        persona: opened.persona, instructions: opened.instructions, tools: CONTROL_TOOLS, sessionId: this.resumeId,
        onEvent: event => { if (this.route === route) this.routeEvent(event) },
      })
      if (generation !== this.generation) { await route.stop(); return }
      this.route = route; this.resumeId = sessionId; this.idleMs = opened.idleMs ?? 0
      opened.onApplied?.()
      this.playback = new Playback({ media: this.media, route, now: this.now, onIdle: () => this.playbackIdle() })
      route.microphone(!this.state.micOff)
      this.update({ attentionChanging: false, cloudConnected: true, stage: '正在聆听' })
      this.media.uplink(true)
      this.armIdle()
    } catch (error) {
      await route?.stop()
      if (generation !== this.generation) return
      this.media.standby(true)
      this.update({ attention: 'listening', attentionChanging: false, cloudConnected: false, stage: '本地待机', error: '连接未建立，已回到本地待机：' + error.message })
    }
  }

  async enterStandby(reason) {
    this.revision++
    this.update({ attention: 'listening', attentionChanging: true, remoteLevel: 0, stage: '正在关闭语音连接' })
    this.media.standby(true)
    await this.closeRoute()
    this.update({ attentionChanging: false, stage: '本地待机', transcript: '', error: reason })
  }

  async closeRoute() {
    const route = this.route
    this.route = null; this.endRequested = false
    clearTimeout(this.farewellTimer); clearTimeout(this.idleTimer)
    for (const controller of this.delegations.values()) controller.abort('closed')
    this.delegations.clear()
    this.playback?.reset(); this.playback = null
    this.update({ cloudConnected: false })
    await route?.stop()
    if (route) this.onConversationEnd()
  }

  // An open connection costs money and keeps sending the room's audio to the service,
  // so a conversation in which the route has stopped speaking is closed. Speech in the
  // room does not count: the user may be talking to someone else.
  armIdle() {
    clearTimeout(this.idleTimer)
    if (!this.idleMs || !this.route) return
    this.idleTimer = setTimeout(() => {
      if (!this.conversing) return
      if (this.playback.active || this.delegations.size) this.armIdle()
      else this.setAttention('listening')
    }, this.idleMs)
    this.idleTimer.unref?.()
  }

  routeEvent(event) {
    if (['audio-start', 'audio', 'delegation', 'tool'].includes(event.type)) this.armIdle()
    switch (event.type) {
      case 'input-start':
        this.round++
        this.update({ transcript: '', activity: 'listening', stage: '正在聆听' })
        break
      case 'input':
        if (!event.text.trim()) break
        this.update({ transcript: '我：' + event.text, ...(event.final ? { activity: 'thinking', stage: '正在理解' } : {}) })
        if (event.final) this.record({ id: `${this.resumeId}:user:${event.turn}`, role: 'user', text: event.text })
        break
      case 'output':
        if (!event.text.trim()) break
        this.update({ transcript: '助理：' + event.text })
        if (event.final) this.record({ id: `${this.resumeId}:assistant:${event.runId}`, role: 'assistant', text: event.text })
        break
      case 'audio-start':
        this.playback.begin(event.runId, event.turnId)
        this.update({ activity: 'answerStart', stage: '正在说话' })
        break
      case 'audio':
        this.meter('output', event.pcm.length / 2 / PLAYBACK_RATE)
        try { this.playback.chunk(event) } catch (error) {
          if (error.code !== 'AUDIO_BACKLOG') throw error
          this.playback.interrupt('backlog')
          this.update({ error: error.message })
        }
        break
      case 'audio-end': this.playback.end(event.runId); break
      case 'audio-stop':
        this.playback.stop(event.runId, event.reason)
        this.update({ activity: 'interrupted', stage: '已打断 · 正在聆听' })
        break
      case 'interrupted':
        // Only the part that was heard belongs in the record.
        if (event.text.trim()) this.record({ id: `${this.resumeId}:assistant:${event.runId}`, role: 'assistant', text: event.text })
        break
      case 'delegation': this.runDelegation(event); break
      case 'delegation-cancelled': this.delegations.get(event.id)?.abort('cancel'); this.delegations.delete(event.id); break
      case 'tool': this.runTool(event); break
      case 'error': this.update({ error: '语音服务提示：' + event.code }); break
      case 'failure': this.setAttention('listening', event.error.message); break
    }
  }

  playbackIdle() {
    this.update({ activity: 'answerFinish', stage: '正在聆听', remoteLevel: 0 })
    this.armIdle()
    if (this.endRequested) this.setAttention('listening')
  }

  runTool({ callId, name }) {
    if (name === CANCEL_TOOL) {
      const running = this.delegations.size
      for (const controller of this.delegations.values()) controller.abort('cancel')
      this.route.toolResult(callId, running ? { ok: true, cancelled: running } : { ok: false, reason: '没有正在后台处理的事' })
      return
    }
    if (name !== END_TOOL) { this.route.toolResult(callId, { error: '未知工具' }); return }
    // The model says goodbye in the same turn as the call. Asking it to continue from
    // the result would make it say goodbye twice, so the result is only recorded; the
    // connection closes once what it said has been heard, or after a short wait.
    this.route.toolResult(callId, { ok: true }, { respond: false })
    this.endRequested = true
    this.farewellTimer = setTimeout(() => { if (this.endRequested && !this.playback?.active) this.setAttention('listening') }, FAREWELL_GRACE_MS)
  }

  async runDelegation({ id, objective, purpose, context, timeoutMs }) {
    const route = this.route
    if (this.delegations.has(id)) return
    const controller = new AbortController()
    this.delegations.set(id, controller)
    const live = () => this.route === route && !controller.signal.aborted
    const limit = Math.min(this.timings.limitMs, timeoutMs ? Math.max(0, timeoutMs - this.timings.marginMs) : Infinity)
    const progress = setTimeout(() => { if (live()) route.progress(id, STILL_WORKING, { spoken: true }).catch(() => {}) }, Math.min(this.timings.progressMs, limit / 2))
    const deadline = setTimeout(() => controller.abort('timeout'), limit)
    progress.unref?.(); deadline.unref?.()
    let outcome
    try {
      if (!this.delegate) throw new Error('当前无法把任务交给后台')
      const { result } = await this.delegate({
        id, objective, purpose, context, signal: controller.signal,
        onProgress: (text, options) => { if (live()) route.progress(id, text, options).catch(() => {}) },
      })
      outcome = { result }
    } catch (error) {
      const reason = controller.signal.reason
      // A cancelled task still has to end on the route, but there is nothing to report.
      outcome = reason === 'cancel' ? { error: '已取消', silent: true } : reason === 'timeout' ? { result: LEFT_IN_CHAT } : { error: '这件事没有办成：' + error.message }
    } finally { clearTimeout(progress); clearTimeout(deadline) }
    // Ended elsewhere: the conversation closed, or the service withdrew the task.
    if (this.route !== route || this.delegations.get(id) !== controller) return
    this.delegations.delete(id)
    this.armIdle()
    try { await route.settle(id, outcome) }
    catch (error) {
      if (!live()) return
      if (outcome.error) { this.update({ error: error.message }); return }
      await route.settle(id, { error: '结果没能送达，请在主会话查看。' }).catch(failure => { if (live()) this.update({ error: failure.message }) })
    }
  }

  interrupt() {
    if (!this.conversing) throw new Error('当前为本地待机，请先唤醒通话')
    this.playback.interrupt('user')
    this.update({ activity: 'interrupted', stage: '已打断 · 正在聆听' })
  }

  async setMicrophone(off) {
    if (!this.running) return
    this.update({ micOff: off, ...(off ? { localLevel: 0 } : {}) })
    await this.media.microphone(off)
    this.route?.microphone(!off)
    this.refreshMicrophone()
  }
  setMuted(muted) {
    if (!this.running) return
    this.media.mute(muted)
    this.update({ muted, ...(muted ? { remoteLevel: 0 } : {}) })
  }
  async selectMicrophone(deviceId) {
    if (typeof deviceId !== 'string' || deviceId.length > 512) throw new Error('输入设备无效')
    this.microphoneId = deviceId
    if (this.running) await this.media.microphone(this.state.micOff, deviceId, { forceRestart: true })
    this.update({ microphoneId: deviceId })
    this.refreshMicrophone()
  }
  refreshMicrophone() {
    if (this.media) this.update({ microphoneName: this.media.diagnostics?.().microphone || '', inputWarning: this.media.inputWarning?.() || '' })
  }
}
