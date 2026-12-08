import { randomUUID } from 'node:crypto'
import WebSocket from 'ws'
import { INPUT_RATE, OUTPUT_RATE, appendFrame, attachFrame, clipProgress, realtimeURL, routeEvents, sessionFrame } from './protocol.js'

const HANDSHAKE_MS = 15000, ACK_MS = 15000, HEARTBEAT_MS = 15000
const UPLINK_BACKLOG_BYTES = 64000

// One MOSS-Live conversation. Implements the voice route contract in core/route.js.
export class MossRoute {
  inputRate = INPUT_RATE
  outputRate = OUTPUT_RATE

  // `trace` receives every JSON frame sent ('out') and received ('in'), for the local protocol log.
  constructor({ apiKey, url = 'wss://api.mosi.cn/v1/realtime', connect = (target, options) => new WebSocket(target, options), trace = null }) {
    if (typeof apiKey !== 'string' || !apiKey.trim()) throw new Error('请配置 MOSS API Key')
    this.apiKey = apiKey.trim(); this.url = realtimeURL(url); this.connect = connect; this.trace = trace
    this.socket = null; this.emit = () => {}; this.sessionId = null
    this.audioContexts = []; this.acks = new Map(); this.toolCalls = new Map()
    this.waiters = new Map(); this.heartbeat = null; this.alive = true; this.ended = false
    this.ready = false; this.handshakeFailure = null
  }

  // Resolves with the service's session id once the persona has been applied.
  async start({ persona, instructions, tools, sessionId, onEvent }) {
    if (this.socket) throw new Error('语音线路已经启动')
    this.emit = onEvent
    const socket = this.socket = this.connect(this.url, { headers: { Authorization: `Bearer ${this.apiKey}` }, handshakeTimeout: HANDSHAKE_MS, maxPayload: 8 * 1024 * 1024 })
    socket.on('message', (data, binary) => this.receive(data, binary))
    socket.on('pong', () => { this.alive = true })
    socket.on('unexpected-response', (_request, response) => this.fail(new Error(response.statusCode === 401 || response.statusCode === 403 ? 'MOSS API Key 无效或没有权限' : `MOSS 拒绝连接（HTTP ${response.statusCode}）`)))
    socket.on('error', error => this.fail(new Error('MOSS 连接错误：' + this.redact(error.message))))
    socket.on('close', code => this.fail(new Error(`MOSS 连接已断开（${code}）`)))
    try {
      await this.expect('open', () => new Promise(resolve => socket.once('open', resolve)))
      this.send(attachFrame(sessionId))
      const attached = await this.expect('session_attached')
      if (typeof attached.session_id !== 'string' || !attached.session_id) throw new Error('MOSS 没有返回会话标识')
      if (attached.delegation !== 'client') throw new Error('MOSS 没有启用客户端委托')
      this.sessionId = attached.session_id
      this.send(sessionFrame({ persona, instructions, tools }))
      const updated = await this.expect('session.updated')
      if (updated.error) throw new Error('MOSS 没有接受会话配置：' + this.redact(String(updated.error)))
    } catch (error) {
      await this.stop()
      throw error
    }
    this.ready = true
    this.heartbeat = setInterval(() => {
      if (!this.alive) { this.fail(new Error('MOSS 连接无响应')); return }
      this.alive = false; socket.ping()
    }, HEARTBEAT_MS)
    this.heartbeat.unref?.()
    return { sessionId: this.sessionId }
  }

  async stop() {
    if (this.ended) return
    this.ended = true
    clearInterval(this.heartbeat)
    this.trace?.close()
    const closed = new Error('语音线路已关闭')
    for (const waiter of this.waiters.values()) { clearTimeout(waiter.timer); waiter.reject(closed) }
    for (const ack of this.acks.values()) { clearTimeout(ack.timer); ack.reject(closed) }
    this.waiters.clear(); this.acks.clear(); this.toolCalls.clear(); this.audioContexts = []
    const socket = this.socket
    if (!socket) return
    socket.removeAllListeners(); socket.on('error', () => {})
    if (socket.readyState === WebSocket.OPEN) socket.close(1000)
    else socket.terminate()
  }

  audio(pcm) {
    if (!this.open) return
    if (this.socket.bufferedAmount > UPLINK_BACKLOG_BYTES) { this.fail(new Error('上行语音网络积压，已回到待机')); return }
    this.socket.send(pcm, { binary: true })
  }
  microphone(on) { this.send({ action: 'mic_state', enabled: on }) }

  played({ runId, turnId, chunkId }) { this.send({ action: 'playback.chunk.completed', chunk_id: chunkId, run_id: runId, turn_id: turnId }) }
  playbackDone({ runId, turnId }) { this.send({ action: 'playback.completed', run_id: runId, turn_id: turnId }) }
  playbackStopped({ runId, turnId, playedMs, reason }) {
    this.send({ action: 'playback.stopped', run_id: runId, turn_id: turnId, played_audio_ms: Math.max(0, Math.round(playedMs)), ...(reason ? { reason } : {}) })
  }

  progress(delegationId, text, { spoken = false } = {}) {
    return this.append({ delegationId, content: clipProgress(text), status: 'in_progress', spoken })
  }
  // A result is spoken; a failure is spoken too, so the user is not left waiting.
  // `silent` closes a delegation whose conclusion is delivered through a later one.
  settle(delegationId, { result, error, silent = false }) {
    return this.append({ delegationId, content: error ?? result, status: error ? 'failed' : 'completed', spoken: !silent })
  }
  append(fields) {
    const eventId = randomUUID()
    const frame = appendFrame({ eventId, ...fields })
    if (!this.open) return Promise.reject(new Error('语音线路已关闭'))
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.acks.delete(eventId); reject(new Error('MOSS 没有确认委托回传')) }, ACK_MS)
      this.acks.set(eventId, { resolve, reject, timer })
      this.send(frame)
    })
  }

  // The model speaks again once it is asked to continue from a tool result. `respond: false`
  // records the result without that, for a tool after which nothing more should be said.
  toolResult(callId, output, { respond = true } = {}) {
    if (!this.toolCalls.has(callId)) throw new Error('工具调用不存在或已回复')
    if (respond) this.toolCalls.set(callId, 'submitted')
    else this.toolCalls.delete(callId)
    this.send({ action: 'conversation.item.create', item: { type: 'function_call_output', call_id: callId, output: JSON.stringify(output) } })
  }

  get open() { return !this.ended && this.socket?.readyState === WebSocket.OPEN }
  send(frame) {
    if (!this.open) return
    this.trace?.write('out', frame)
    this.socket.send(JSON.stringify(frame))
  }
  redact(text) { return text.split(this.apiKey).join('[redacted]') }

  expect(action, pending) {
    if (this.handshakeFailure) return Promise.reject(this.handshakeFailure)
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.waiters.delete(action); reject(new Error('连接 MOSS 超时')) }, HANDSHAKE_MS)
      const done = value => { clearTimeout(timer); this.waiters.delete(action); resolve(value) }
      this.waiters.set(action, { resolve: done, reject, timer })
      pending?.().then(done)
    })
  }

  fail(error) {
    if (this.ended) return
    // A failure during the handshake is reported by start(); afterwards the owner is told once.
    if (!this.ready) {
      this.handshakeFailure ??= error
      for (const waiter of [...this.waiters.values()]) { clearTimeout(waiter.timer); waiter.reject(error) }
      this.waiters.clear()
      return
    }
    this.stop()
    this.emit({ type: 'failure', error })
  }

  receive(data, binary) {
    if (this.ended) return
    if (binary) {
      const context = this.audioContexts.shift()
      if (!context) { this.fail(new Error('MOSS 发来了没有归属的音频')); return }
      if (data.length % 2) { this.fail(new Error('MOSS 发来的音频格式无效')); return }
      this.emit({ type: 'audio', pcm: data, runId: context.run_id, turnId: context.turn_id, chunkId: context.chunk_id })
      return
    }
    let frame
    try { frame = JSON.parse(data.toString()) } catch { this.fail(new Error('MOSS 返回了无效 JSON')); return }
    this.trace?.write('in', frame)
    const action = frame?.action, body = frame?.data ?? {}
    if (typeof action !== 'string') return
    const waiter = this.waiters.get(action)
    if (waiter) { waiter.resolve(body); return }
    if (action === 'response.audio.context') { this.audioContexts.push(body); return }
    if (action === 'session.thinking.appended' || action === 'session.commentary.appended') { this.acknowledge(body.client_event_id); return }
    if (action === 'error') {
      const code = String(body.error?.code ?? 'error').replace(/[^\w.-]/g, '').slice(0, 100)
      if (this.acknowledge(body.error?.client_event_id, new Error(code === 'content_too_long' ? '委托结果过长，MOSS 未接受' : 'MOSS 未接受委托回传：' + code))) return
      this.emit({ type: 'error', code })
      return
    }
    if (action === 'conversation.item.created') {
      // The model continues only after it is told which tool results to use.
      const callId = body.item?.call_id
      if (this.toolCalls.get(callId) === 'submitted') { this.toolCalls.delete(callId); this.send({ action: 'response.create', response: { call_ids: [callId] } }) }
      return
    }
    let events
    try { events = routeEvents(action, body) } catch (error) { this.fail(error); return }
    for (const event of events) {
      if (event.type === 'tool') {
        if (this.toolCalls.has(event.callId)) continue
        this.toolCalls.set(event.callId, 'pending')
      }
      this.emit(event)
    }
  }
  acknowledge(eventId, error) {
    const ack = this.acks.get(eventId)
    if (!ack) return false
    clearTimeout(ack.timer); this.acks.delete(eventId)
    if (error) ack.reject(error); else ack.resolve()
    return true
  }
}
