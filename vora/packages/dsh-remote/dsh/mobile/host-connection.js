import WebSocket from 'ws'
import { requireValue, verifyMessage } from './protocol.js'

export class HostConnection {
  constructor({ authority, client, socketFactory = url => new WebSocket(url, { maxPayload: 32768 }), changed = () => {}, dispatch }) {
    this.authority = authority
    this.client = client
    this.socketFactory = socketFactory
    this.changed = changed
    this.dispatch = dispatch
    this.state = 'offline'
    this.stopped = true
    this.attempt = 0
  }
  start() { if (this.stopped) { this.stopped = false; void this.open() } }
  async open() {
    if (this.stopped) return
    this.state = 'connecting'; this.changed()
    try {
      const proof = await this.client.proof('socket', { role: 'host', hostId: this.authority.hostId })
      if (this.stopped) return
      const ws = this.socketFactory(this.authority.serviceOrigin.replace('https:', 'wss:') + '/v1/socket')
      this.socket = ws
      let queue = Promise.resolve(), lastSeen = performance.now()
      const timeout = setTimeout(() => ws.terminate(), 10000)
      const heartbeat = setInterval(() => {
        if (performance.now() - lastSeen > 15000) return ws.terminate()
        this.send({ type: 'heartbeat' })
        this.authority.sweep(); this.changed()
      }, 5000)
      ws.on('open', () => ws.send(JSON.stringify({ proof, publicJwk: this.authority.identity.publicJwk })))
      ws.on('message', raw => {
        if (this.socket !== ws || this.stopped) return
        let frame
        try { frame = JSON.parse(raw.toString()) } catch { ws.terminate(); return }
        // Media negotiation can await the network. Heartbeats measure receipt, not dispatch completion.
        if (frame.type === 'heartbeat') { lastSeen = performance.now(); return }
        queue = queue.then(async () => {
          if (this.socket !== ws || this.stopped) return
          if (frame.type === 'ready') {
            const seat = await verifyMessage(frame.proof, this.authority.serviceKey, 'eva-socket+jws')
            requireValue(seat.role === 'host' && seat.hostId === this.authority.hostId && seat.serviceOrigin === this.authority.serviceOrigin, 'WRONG_TARGET')
            clearTimeout(timeout); this.state = 'online'; this.attempt = 0
          } else if (frame.type === 'error') {
            ws.terminate()
          } else {
            await this.handle(frame)
          }
          this.changed()
        }).catch(() => ws.terminate())
      })
      ws.on('error', () => {})
      ws.on('close', () => {
        clearTimeout(timeout); clearInterval(heartbeat)
        if (this.socket === ws) { this.socket = null; this.disconnected(); this.retry() }
      })
    } catch { this.disconnected(); this.retry() }
  }
  async handle(frame) {
    const a = this.authority
    try {
      if (frame.type === 'hello') {
        const challenge = a.connectionChallenge(frame.grantId, frame.body?.deviceNonce)
        this.send({ type: 'challenge', grantId: frame.grantId, body: await a.sign('eva-challenge+jws', challenge) })
      } else if (frame.type === 'connect') {
        const result = await a.connect(frame.grantId, frame.body.proof, frame.body.qualification)
        this.send({ type: 'connected', grantId: frame.grantId, body: result })
      } else if (frame.type === 'command') {
        const { value, context } = await a.authenticateCommand(frame.body, frame.grantId)
        const socket = this.socket
        const valid = () => {
          if (this.stopped || this.socket !== socket) return false
          try { const current = a.sessions.get(context.grantId); a.assertSession(context.grantId, current?.epoch); return true } catch { return false }
        }
        let result
        try {
          requireValue(this.dispatch, 'CALL_UNAVAILABLE')
          result = { ok: true, value: await this.dispatch(value, context, valid) }
        } catch (error) { result = { ok: false, error: { code: 'CALL_FAILED', message: String(error.message).slice(0, 160) } } }
        a.assertSession(context.grantId, context.connectionEpoch)
        this.send({ type: 'reply', grantId: frame.grantId, body: await a.sign('eva-reply+jws', { grantId: context.grantId, grantVersion: context.grantVersion, connectionEpoch: context.connectionEpoch, requestId: value.requestId, ...result }) })
      } else requireValue(false, 'UNKNOWN_OPERATION')
    } catch (error) {
      this.send({ type: 'error', grantId: frame.grantId, body: await a.sign('eva-error+jws', { grantId: frame.grantId, code: error.code ?? 'REMOTE_DISABLED' }) })
    }
  }
  send(frame) {
    if (this.socket?.readyState === WebSocket.OPEN) {
      if (this.socket.bufferedAmount > 262144) this.socket.terminate()
      else this.socket.send(JSON.stringify(frame))
    }
  }
  disconnected() {
    this.state = 'offline'
    this.authority.sessions.clear(); this.authority.challenges.clear()
    this.changed()
  }
  retry() {
    if (this.stopped || this.authority.closed) return
    this.retryTimer = setTimeout(() => void this.open(), Math.min(15000, 500 * 2 ** Math.min(this.attempt++, 5)) + Math.random() * 300)
    this.retryTimer.unref?.()
  }
  stop() {
    this.stopped = true; clearTimeout(this.retryTimer)
    this.socket?.terminate(); this.disconnected()
  }
}
