// An in-memory stand-in for the remote service, with faults to switch on.
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
import { fromBase64Url } from '../src/bytes.js'
import { RelayLink, deviceId } from '../src/index.js'

export class FakeRelay {
  constructor() {
    this.online = new Map() // id -> { ws, peer }
    this.known = new Map()
    this.dials = 0
    this.up = true
    this.heartbeat = 10_000
    this.latency = 0
    this.frames = [] // every relayed body, as the service sees it
    /** (body, { from, to, n }) => body | null | body[] */
    this.fault = (body) => body
    this.checkToken = () => true
    this.silent = false
    const relay = this
    this.WebSocket = class {
      constructor() {
        relay.dials++
        this.closed = false
        setTimeout(() => {
          if (this.closed) return
          if (!relay.up) return this.end(1006)
          this.onopen?.()
        }, relay.latency)
      }
      send(data) {
        if (this.closed) return
        const copy = typeof data === 'string' ? data : data.slice()
        setTimeout(() => relay.receive(this, copy), relay.latency)
      }
      deliver(data) {
        if (relay.silent) return
        setTimeout(() => { if (!this.closed) this.onmessage?.({ data }) }, relay.latency)
      }
      end(code) {
        if (this.closed) return
        this.closed = this.gone = true
        relay.leave(this, '')
        this.onclose?.({ code })
      }
      close() { // what was sent before still arrives
        this.closed = true
        setTimeout(() => { this.gone = true; relay.leave(this, '') }, relay.latency)
      }
    }
  }

  link(identity, role, options = {}) {
    return new RelayLink({
      url: 'ws://fake', identity, app: '1.0.0', platform: role, getToken: async () => role,
      minDelay: 20, maxDelay: 100, connectTimeout: 1000, WebSocket: this.WebSocket, ...options,
    })
  }

  tell(role, message) {
    for (const { ws, peer } of this.online.values()) if (peer.role !== role) ws.deliver(JSON.stringify(message))
  }

  leave(ws, reason) {
    const entry = this.online.get(ws.id)
    if (entry?.ws !== ws) return
    this.online.delete(ws.id)
    entry.peer = { ...entry.peer, online: false, reason }
    this.known.set(ws.id, entry.peer)
    this.tell(entry.peer.role, { t: 'peer', peer: entry.peer })
  }

  receive(ws, data) {
    if (ws.gone || this.silent) return
    if (typeof data !== 'string') return this.forward(ws, data)
    const m = JSON.parse(data)
    if (m.t === 'ping') return ws.deliver('{"t":"pong"}')
    if (m.t === 'bye') return this.leave(ws, m.reason)
    if (!this.checkToken(m.token)) return ws.end(4401)
    ws.id = deviceId(fromBase64Url(m.public_key))
    const role = m.token.startsWith('desktop') ? 'desktop' : 'phone'
    const peer = { id: ws.id, role, name: role, public_key: m.public_key, app: m.app, platform: m.platform, online: true, conn: bytesToHex(crypto.getRandomValues(new Uint8Array(8))), reason: '', last_seen: Date.now() }
    const before = this.online.get(ws.id)
    this.online.set(ws.id, { ws, peer })
    before?.ws.end(4409)
    this.known.set(ws.id, peer)
    ws.deliver(JSON.stringify({ t: 'welcome', v: 1, device_id: ws.id, heartbeat_ms: this.heartbeat, peers: [...this.known.values()].filter((p) => p.role !== role) }))
    this.tell(role, { t: 'peer', peer })
  }

  forward(ws, data) {
    const to = bytesToHex(data.subarray(1, 17))
    const target = this.online.get(to)
    if (!target) return ws.deliver(JSON.stringify({ t: 'undeliverable', id: to }))
    const body = data.slice(17)
    this.frames.push(body)
    const out = this.fault(body, { from: this.online.get(ws.id).peer.role, n: this.frames.length })
    for (const b of out === null ? [] : Array.isArray(out) ? out : [out]) this.inject(ws.id, to, b)
  }

  /** Hands a body to a device as if it came from another. */
  inject(from, to, body) {
    const frame = new Uint8Array(17 + body.length)
    frame[0] = 1
    frame.set(hexToBytes(from), 1)
    frame.set(body, 17)
    this.online.get(to)?.ws.deliver(frame.buffer)
  }

  /** Cuts a device's connection, as a lost network does. */
  cut(id) {
    this.online.get(id)?.ws.end(1006)
  }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function until(check, what = 'condition', ms = 8000) {
  const end = Date.now() + ms
  while (!(await check())) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`)
    await sleep(5)
  }
}
