/** The phone's end: one RemoteComputer for each computer it talks to. */
import { bytesToHex, randomBytes } from '@noble/hashes/utils.js'
import { fromBase64Url } from './bytes.js'
import { Channel, PRIORITY } from './channel.js'
import { deviceId } from './identity.js'
import { initiate } from './noise.js'
import { APP_VERSION, KIND, PROLOGUE, SESSION_ID_BYTES, linkError, pack, same, unpack } from './wire.js'

/**
 * @typedef {'offline' | 'connecting' | 'ready' | 'incompatible'} ComputerState
 * @typedef {{
 *   id: string, method: string, params: unknown, readOnly: boolean, sentTo: string | null,
 *   resolve: (value: any) => void, reject: (error: Error) => void, timer: ReturnType<typeof setTimeout>,
 * }} Call
 * @typedef {{
 *   onSnapshot: (data: any, cursor: any) => void,
 *   onEvent: (data: any, cursor: any) => void,
 *   onEnd?: (error: Error) => void,
 * }} Handlers
 * @typedef {{ id: string, topic: string, params: unknown, cursor: unknown, handlers: Handlers }} Subscription
 */

export class RemoteClient {
  /** @param {{ link: import('./relay.js').RelayLink, handshakeTimeout?: number, stallMs?: number }} options */
  constructor({ link, handshakeTimeout = 5_000, stallMs }) {
    this.link = link
    this.handshakeTimeout = handshakeTimeout
    this.stallMs = stallMs
    /** @type {Map<string, RemoteComputer>} */
    this.computers = new Map()
    link.onFrame = (from, body) => this.computers.get(from)?.receive(body)
    link.listen(() => { for (const c of this.computers.values()) c.follow() })
  }

  /** The computer with this id. It connects now and stays connected until closed. @param {string} id */
  computer(id) {
    let c = this.computers.get(id)
    if (!c) {
      this.computers.set(id, (c = new RemoteComputer(this, id)))
      c.follow()
    }
    return c
  }
}

export class RemoteComputer {
  /** @param {RemoteClient} client @param {string} id */
  constructor(client, id) {
    this.client = client
    this.id = id
    /** @type {ComputerState} */
    this.state = 'offline'
    this.conn = ''
    this.epoch = ''
    /** @type {Uint8Array | undefined} */
    this.sid = undefined
    /** @type {ReturnType<typeof initiate> | null} */
    this.handshake = null
    /** @type {Channel | null} */
    this.channel = null
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.timer = undefined
    /** Handshakes in a row that led to no session. */
    this.failures = 0
    /** @type {Map<string, Call>} */
    this.calls = new Map()
    /** @type {Map<string, Subscription>} */
    this.subs = new Map()
    /** @type {((state: ComputerState) => void)[]} */
    this.listeners = []
    this.closed = false
  }

  /** @param {(state: ComputerState) => void} listener @returns {() => void} */
  listen(listener) {
    this.listeners.push(listener)
    return () => { this.listeners = this.listeners.filter((l) => l !== listener) }
  }

  /** @param {ComputerState} state */
  setState(state) {
    if (this.state === state) return
    this.state = state
    for (const l of this.listeners) l(state)
  }

  get peer() {
    return this.client.link.peers.get(this.id)
  }

  /** Follows the connection and the computer's presence. */
  follow() {
    if (this.closed) return
    const { link } = this.client
    if (link.state === 'stopped' && link.stopReason) this.failCalls(linkError('CLOSED', `the connection has ended: ${link.stopReason}`))
    const peer = this.peer
    if (link.state !== 'online' || !peer?.online) {
      this.reset()
      return this.setState('offline')
    }
    if (peer.conn !== this.conn) this.begin()
  }

  reset() {
    clearTimeout(this.timer)
    this.channel?.close()
    this.channel = null
    this.handshake = null
    this.sid = undefined
    this.conn = ''
  }

  /** Starts a new session with the computer's present connection. */
  begin() {
    this.reset()
    const peer = /** @type {import('./relay.js').Peer} */ (this.peer)
    this.conn = peer.conn
    this.setState('connecting')
    const { link, handshakeTimeout } = this.client
    try {
      const remoteKey = fromBase64Url(peer.public_key)
      if (deviceId(remoteKey) !== this.id) throw new Error('the key is not the one of this computer')
      this.handshake = initiate({ self: link.options.identity, remoteKey, prologue: PROLOGUE })
    } catch {
      return // stays "connecting" until the service names another key
    }
    this.sid = randomBytes(SESSION_ID_BYTES)
    // A slow phone or network needs longer, not more attempts.
    this.timer = setTimeout(() => this.begin(), handshakeTimeout * 2 ** Math.min(this.failures, 3))
    this.failures++
    link.send(this.id, pack(KIND.start, this.sid, this.handshake.message))
  }

  /** Begins again soon, not at once: a broken path must not make two devices spin. */
  restart() {
    this.channel?.close()
    this.channel = null
    this.sid = undefined // the rest of what is under way for it, such as more resets, no longer counts
    this.setState('connecting')
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.begin(), (100 + Math.random() * 400) * 2 ** Math.min(this.failures, 5))
  }

  /** @param {Uint8Array} frame */
  receive(frame) {
    const f = unpack(frame)
    if (!f || !same(f.sid, this.sid)) return
    if (f.kind === KIND.reset) return this.restart()
    if (f.kind === KIND.data) return this.channel?.receive(f.body)
    if (f.kind !== KIND.answer || !this.handshake) return
    const { handshake } = this
    this.handshake = null
    let keys
    try {
      keys = handshake.finish(f.body)
    } catch {
      return this.restart()
    }
    const { sid } = f
    this.channel = new Channel({
      ...keys,
      stallMs: this.client.stallMs,
      send: (ciphertext) => this.client.link.send(this.id, pack(KIND.data, sid, ciphertext)),
      onMessage: (m) => this.handle(m),
      onBroken: () => this.restart(),
    })
    this.channel.send({ k: 'hi', v: APP_VERSION, app: this.client.link.options.app }, PRIORITY.control)
  }

  /** @param {any} m */
  handle(m) {
    if (this.state !== 'ready') return m?.k === 'hi' ? this.greeted(m) : undefined
    const sub = this.subs.get(m?.id)
    switch (m?.k) {
      case 'res': {
        const call = this.calls.get(m.id)
        if (!call) return
        this.settle(call)
        return m.e ? call.reject(linkError(m.e.code, m.e.message)) : call.resolve(m.r)
      }
      case 'snap':
        if (!sub) return
        sub.cursor = m.c
        return 'd' in m ? sub.handlers.onSnapshot(m.d, m.c) : undefined
      case 'ev':
        if (!sub) return
        sub.cursor = m.c
        return sub.handlers.onEvent(m.d, m.c)
      case 'lag':
        return sub && this.sendSubscription(sub)
      case 'end':
        if (!sub) return
        this.subs.delete(m.id)
        return sub.handlers.onEnd?.(linkError(m.e.code, m.e.message))
    }
  }

  /** @param {{ v: number, epoch: string }} m */
  greeted(m) {
    clearTimeout(this.timer)
    if (m.v !== APP_VERSION) {
      this.channel?.close()
      return this.setState('incompatible')
    }
    this.failures = 0
    this.epoch = m.epoch
    this.setState('ready')
    for (const sub of this.subs.values()) this.sendSubscription(sub)
    for (const call of [...this.calls.values()]) {
      if (call.sentTo === null || call.sentTo === m.epoch || call.readOnly) this.sendCall(call)
      else {
        // The program that was asked is gone, and with it whether it did it.
        this.settle(call)
        call.reject(linkError('UNCERTAIN', 'the computer restarted before it answered'))
      }
    }
  }

  /** @param {Subscription} sub */
  sendSubscription(sub) {
    if (this.state === 'ready') this.channel?.send({ k: 'sub', id: sub.id, m: sub.topic, p: sub.params, c: sub.cursor }, PRIORITY.control)
  }

  /** @param {Call} call */
  sendCall(call) {
    if (this.state !== 'ready' || !this.channel) return
    this.channel.send({ k: 'req', id: call.id, m: call.method, p: call.params }, PRIORITY.control)
    call.sentTo = this.epoch
  }

  /** @param {Call} call */
  settle(call) {
    clearTimeout(call.timer)
    this.calls.delete(call.id)
  }

  /** @param {Error} error */
  failCalls(error) {
    for (const call of [...this.calls.values()]) {
      this.settle(call)
      call.reject(error)
    }
  }

  /**
   * Asks the computer to do something, once however often the connection drops.
   * Rejects with a code: NOT_SENT may be tried again, UNCERTAIN may have been
   * done, TIMEOUT is a readOnly request without an answer, and any other is
   * the computer's.
   * @param {string} method @param {unknown} [params]
   * @param {{ readOnly?: boolean, timeout?: number }} [options]
   * @returns {Promise<any>}
   */
  call(method, params, { readOnly = false, timeout = 60_000 } = {}) {
    if (this.closed) return Promise.reject(linkError('CLOSED', 'the connection has ended'))
    return new Promise((resolve, reject) => {
      /** @type {Call} */
      const call = {
        id: bytesToHex(randomBytes(12)), method, params, readOnly, sentTo: null, resolve, reject,
        timer: setTimeout(() => {
          this.settle(call)
          if (call.sentTo === null) reject(linkError('NOT_SENT', 'the computer could not be reached'))
          else reject(readOnly ? linkError('TIMEOUT', 'no answer') : linkError('UNCERTAIN', 'no answer; it may have been done'))
        }, timeout),
      }
      this.calls.set(call.id, call)
      try {
        this.sendCall(call)
      } catch (e) {
        this.settle(call)
        reject(/** @type {Error} */ (e))
      }
    })
  }

  /**
   * Follows a topic across reconnects: nothing is missed or repeated, and
   * onSnapshot replaces everything whenever it is called.
   * @param {string} topic @param {unknown} params @param {Handlers} handlers @param {{ cursor?: unknown }} [options]
   * @returns {() => void} ends it
   */
  subscribe(topic, params, handlers, { cursor = null } = {}) {
    const sub = { id: bytesToHex(randomBytes(12)), topic, params, cursor, handlers }
    this.subs.set(sub.id, sub)
    this.sendSubscription(sub)
    return () => {
      if (this.subs.delete(sub.id) && this.state === 'ready') this.channel?.send({ k: 'unsub', id: sub.id }, PRIORITY.control)
    }
  }

  close() {
    this.closed = true
    this.reset()
    this.subs.clear()
    this.failCalls(linkError('CLOSED', 'the connection has ended'))
    this.client.computers.delete(this.id)
    this.setState('offline')
  }
}
