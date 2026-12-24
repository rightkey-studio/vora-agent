/**
 * The connection to the remote service: sign-in, presence, heartbeat and
 * reconnecting. It carries frames between devices without knowing what they are.
 */
import { hexToBytes, bytesToHex } from '@noble/hashes/utils.js'
import { concat, toBase64Url } from './bytes.js'

/**
 * @typedef {{
 *   id: string, role: 'desktop' | 'phone', name: string, public_key: string, app: string, platform: string,
 *   online: boolean, conn: string, reason: string, last_seen: number,
 * }} Peer
 * @typedef {'stopped' | 'connecting' | 'online' | 'waiting'} RelayState
 * @typedef {{
 *   url: string,
 *   identity: import('./identity.js').Identity,
 *   getToken: (options: { rejected: string | null }) => Promise<string>,
 *   app: string, platform: string,
 *   minDelay?: number, maxDelay?: number, connectTimeout?: number, grace?: number, stableAfter?: number,
 *   WebSocket?: typeof globalThis.WebSocket,
 * }} RelayOptions
 *
 * getToken returns the UI access token, renewing it when `rejected` names the
 * one the service has just refused. It throws { code: 'SIGNED_OUT' } only when
 * the renewal was refused too; any other error is tried again.
 */

/** Close codes after which connecting again cannot help. @type {Record<number, string>} */
const FINAL = { 4400: 'protocol', 4403: 'removed', 4409: 'replaced', 4426: 'version' }
const TOKEN_REJECTED = 4401

export class RelayLink {
  /** @param {RelayOptions} options */
  constructor(options) {
    this.options = { minDelay: 500, maxDelay: 15_000, connectTimeout: 10_000, grace: 5_000, stableAfter: 10_000, WebSocket: globalThis.WebSocket, ...options }
    /** @type {RelayState} */
    this.state = 'stopped'
    /** Why it stopped: '' when stop() was called, else signed_out or one of FINAL. */
    this.stopReason = ''
    /** What the service last said; it stays while reconnecting. @type {Map<string, Peer>} */
    this.peers = new Map()
    /** @type {((change: 'state' | 'peers') => void)[]} */
    this.listeners = []
    /** @type {(from: string, body: Uint8Array) => void} */
    this.onFrame = () => {}
    /** @type {WebSocket | null} */
    this.socket = null
    this.attempt = 0
    this.failures = 0
    /** @type {string | null} */
    this.rejected = null
    /** @type {string} */
    this.token = ''
    /** @type {number | null} */
    this.askedDelay = null
    this.heartbeat = 10_000
    /** @type {Record<string, ReturnType<typeof setTimeout> | undefined>} */
    this.timers = {}
  }

  /** @param {(change: 'state' | 'peers') => void} listener @returns {() => void} */
  listen(listener) {
    this.listeners.push(listener)
    return () => { this.listeners = this.listeners.filter((l) => l !== listener) }
  }

  /** @param {'state' | 'peers'} change */
  tell(change) {
    for (const l of this.listeners) l(change)
  }

  start() {
    if (this.state === 'stopped') this.connect()
  }

  /** Leaves for good, telling the others why. @param {'sleep' | 'quit' | 'disabled' | 'background'} [reason] */
  stop(reason) {
    if (this.state === 'online' && reason) this.sendControl({ t: 'bye', reason })
    this.finish('')
  }

  /** Connects again at once: the network changed, the app came back, the computer woke up. */
  kick() {
    if (this.state !== 'stopped') this.connect()
  }

  /** @param {string} to @param {Uint8Array} body @returns {boolean} whether there was a connection to send it on */
  send(to, body) {
    if (this.state !== 'online' || !this.socket) return false
    this.socket.send(concat(Uint8Array.of(1), hexToBytes(to), body))
    return true
  }

  /** @param {object} message */
  sendControl(message) {
    this.socket?.send(JSON.stringify(message))
  }

  /** @param {RelayState} state */
  setState(state) {
    if (this.state === state) return
    this.state = state
    this.tell('state')
  }

  drop() {
    this.attempt++
    for (const t of Object.values(this.timers)) clearTimeout(t)
    this.timers = {}
    const ws = this.socket
    this.socket = null
    if (!ws) return
    ws.onopen = ws.onmessage = ws.onclose = null
    ws.onerror = () => {} // closing one that is still opening reports an error
    ws.close()
  }

  /** @param {string} why */
  finish(why) {
    this.drop()
    this.stopReason = why
    this.failures = 0
    this.setState('stopped')
  }

  async connect() {
    this.drop()
    this.setState('connecting')
    const attempt = this.attempt
    this.timers.connect = setTimeout(() => this.retry(), this.options.connectTimeout)
    try {
      this.token = await this.options.getToken({ rejected: this.rejected })
    } catch (e) {
      if (attempt !== this.attempt) return
      return /** @type {any} */ (e)?.code === 'SIGNED_OUT' ? this.finish('signed_out') : this.retry()
    }
    if (attempt !== this.attempt) return
    const { url, identity, app, platform } = this.options
    const ws = new this.options.WebSocket(url)
    ws.binaryType = 'arraybuffer'
    this.socket = ws
    ws.onopen = () => this.sendControl({ t: 'hello', v: 1, token: this.token, public_key: toBase64Url(identity.publicKey), app, platform })
    ws.onmessage = (e) => this.receive(e.data)
    ws.onerror = () => {} // onclose follows
    ws.onclose = (e) => this.closed(e.code)
  }

  /** @param {number} code */
  closed(code) {
    this.socket = null
    if (FINAL[code]) return this.finish(FINAL[code])
    if (code === TOKEN_REJECTED) {
      // Once per token without waiting; a second refusal in a row waits as any failure.
      const again = this.rejected !== null
      this.rejected = this.token
      if (!again) return void this.connect()
    }
    this.retry()
  }

  retry() {
    this.drop()
    const { minDelay, maxDelay } = this.options
    const ceiling = Math.min(maxDelay, minDelay * 2 ** Math.min(this.failures, 20))
    const delay = this.askedDelay ?? ceiling / 2 + (Math.random() * ceiling) / 2
    this.askedDelay = null
    this.failures++
    this.timers.retry = setTimeout(() => this.connect(), delay)
    this.setState('waiting')
  }

  /** @param {string | ArrayBuffer} data */
  receive(data) {
    this.lastReceived = Date.now()
    if (typeof data !== 'string') {
      const frame = new Uint8Array(data)
      if (this.state === 'online' && frame.length > 17 && frame[0] === 1) this.onFrame(bytesToHex(frame.subarray(1, 17)), frame.slice(17))
      return
    }
    const m = JSON.parse(data)
    switch (m.t) {
      case 'welcome':
        clearTimeout(this.timers.connect)
        this.rejected = null
        this.heartbeat = m.heartbeat_ms
        this.peers = new Map(m.peers.map((/** @type {Peer} */ p) => [p.id, p]))
        this.beat()
        this.timers.stable = setTimeout(() => { this.failures = 0 }, this.options.stableAfter)
        this.setState('online')
        return this.tell('peers')
      case 'peer':
        this.peers.set(m.peer.id, m.peer)
        return this.tell('peers')
      case 'peer_removed':
        this.peers.delete(m.id)
        return this.tell('peers')
      case 'undeliverable': {
        const p = this.peers.get(m.id)
        if (p?.online) {
          this.peers.set(m.id, { ...p, online: false })
          this.tell('peers')
        }
        return
      }
      case 'drain':
        this.askedDelay = m.retry_ms
    }
  }

  beat() {
    const every = this.heartbeat
    const tick = Math.max(20, every / 5)
    let last = Date.now()
    let pinged = last
    const run = () => {
      const now = Date.now()
      // A timer this late means the device slept: the connection is a guess at best.
      if (now - last > tick + every) return this.kick()
      if (now - (this.lastReceived ?? now) > every + this.options.grace) return this.retry()
      if (now - pinged >= every) {
        pinged = now
        this.sendControl({ t: 'ping' })
      }
      last = now
      this.timers.beat = setTimeout(run, tick)
    }
    this.timers.beat = setTimeout(run, tick)
  }
}
