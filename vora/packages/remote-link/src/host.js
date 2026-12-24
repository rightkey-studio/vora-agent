/** The computer's end: answers the phones of the same account. */
import { bytesToHex, randomBytes } from '@noble/hashes/utils.js'
import { fromBase64Url } from './bytes.js'
import { Channel, PRIORITY } from './channel.js'
import { deviceId } from './identity.js'
import { respond } from './noise.js'
import { APP_VERSION, KIND, PROLOGUE, linkError, pack, same, unpack } from './wire.js'

const REMEMBER_MS = 10 * 60_000
const REMEMBER_MAX = 1000
const MAX_RUNNING = 64
const MAX_SUBSCRIPTIONS = 32
const LARGE_REPLY = 64 * 1024
const MAX_WAITING_EVENTS = 1024 * 1024

/**
 * @typedef {import('./relay.js').Peer} Peer
 * @typedef {{ phone: Peer }} CallContext
 * @typedef {{
 *   cursor: unknown,
 *   phone: Peer,
 *   signal: AbortSignal,
 *   emit: (data: unknown, cursor: unknown) => void,
 * }} TopicContext
 *
 * A topic starts sending events and returns where it began. It returns `data`
 * when the phone must replace what it has: there was no cursor, or it is too
 * old. Events emitted before it returns are sent after that.
 * @typedef {(params: any, context: TopicContext) => Promise<{ cursor: unknown, data?: unknown }> | { cursor: unknown, data?: unknown }} Topic
 *
 * @typedef {{
 *   sid: Uint8Array, channel: Channel, phone: Peer, greeted: boolean,
 *   subs: Map<string, AbortController>,
 * }} Session
 * @typedef {{ result: Promise<object>, at: number, done: boolean }} Remembered
 */

export class RemoteHost {
  /**
   * @param {{
   *   link: import('./relay.js').RelayLink,
   *   methods: Record<string, (params: any, context: CallContext) => unknown>,
   *   topics?: Record<string, Topic>,
   *   onError?: (error: unknown, where: string) => void,
   *   stallMs?: number,
   * }} options
   */
  constructor({ link, methods, topics = {}, onError = () => {}, stallMs }) {
    this.link = link
    this.methods = new Map(Object.entries(methods))
    this.topics = new Map(Object.entries(topics))
    this.onError = onError
    this.stallMs = stallMs
    /** Tells a phone whether what it asked before was asked of this run. */
    this.epoch = bytesToHex(randomBytes(8))
    /** Sessions in use, and those whose phone has yet to show it is there. @type {Map<string, Session>} */
    this.sessions = new Map()
    /** @type {Map<string, Session>} */
    this.offered = new Map()
    /** Results by phone, so that a request asked twice runs once; large ones are not kept. @type {Map<string, Map<string, Remembered>>} */
    this.remembered = new Map()
    link.onFrame = (from, body) => this.receive(from, body)
    link.listen((change) => (change === 'state' ? this.linkChanged() : this.peersChanged()))
  }

  linkChanged() {
    if (this.link.state === 'online') return
    for (const s of [...this.sessions.values(), ...this.offered.values()]) this.end(s)
  }

  peersChanged() {
    for (const s of [...this.sessions.values(), ...this.offered.values()]) {
      const now = this.link.peers.get(s.phone.id)
      if (!now?.online || now.conn !== s.phone.conn) this.end(s)
      if (!now) this.remembered.delete(s.phone.id)
    }
  }

  /** @param {Session} s */
  end(s) {
    if (this.sessions.get(s.phone.id) === s) this.sessions.delete(s.phone.id)
    if (this.offered.get(s.phone.id) === s) this.offered.delete(s.phone.id)
    s.channel.close()
    for (const stop of s.subs.values()) stop.abort()
    s.subs.clear()
  }

  /** @param {string} from @param {Uint8Array} frame */
  receive(from, frame) {
    const f = unpack(frame)
    const phone = this.link.peers.get(from)
    if (!f || phone?.role !== 'phone') return
    if (f.kind === KIND.start) return this.offer(phone, f.sid, f.body)
    if (f.kind !== KIND.data) return
    const s = [this.sessions.get(from), this.offered.get(from)].find((x) => same(f.sid, x?.sid))
    if (s) s.channel.receive(f.body)
    else this.link.send(from, pack(KIND.reset, f.sid))
  }

  /** @param {Peer} phone @param {Uint8Array} sid @param {Uint8Array} message */
  offer(phone, sid, message) {
    let keys
    try {
      keys = respond({ self: this.link.options.identity, prologue: PROLOGUE, message })
    } catch {
      return // not for this computer, or changed on the way
    }
    // The key has to be the one the service names for this phone, by its id.
    if (deviceId(keys.remoteKey) !== phone.id || !same(keys.remoteKey, fromBase64Url(phone.public_key))) return
    const earlier = this.offered.get(phone.id)
    if (earlier) this.end(earlier)
    /** @type {Session} */
    const s = {
      sid, phone, greeted: false, subs: new Map(),
      channel: new Channel({
        ...keys,
        stallMs: this.stallMs,
        send: (ciphertext) => this.link.send(phone.id, pack(KIND.data, sid, ciphertext)),
        onMessage: (m) => this.handle(s, m),
        onBroken: () => {
          this.end(s)
          this.link.send(phone.id, pack(KIND.reset, sid))
        },
      }),
    }
    this.offered.set(phone.id, s)
    this.link.send(phone.id, pack(KIND.answer, sid, keys.message))
  }

  /** @param {Session} s @param {any} m */
  handle(s, m) {
    if (!s.greeted) {
      if (m?.k !== 'hi') return this.end(s)
      // Only now is it known that the phone itself is there, not a recording.
      s.greeted = true
      const earlier = this.sessions.get(s.phone.id)
      if (earlier) this.end(earlier)
      this.offered.delete(s.phone.id)
      this.sessions.set(s.phone.id, s)
      return s.channel.send({ k: 'hi', v: APP_VERSION, epoch: this.epoch, app: this.link.options.app }, PRIORITY.control)
    }
    if (typeof m?.id !== 'string') return
    if (m.k === 'req') void this.answer(s, m)
    else if (m.k === 'sub') void this.subscribe(s, m)
    else if (m.k === 'unsub') this.unsubscribe(s, m.id)
  }

  /** @param {Session} s @param {object} message @param {number} [priority] */
  reply(s, message, priority) {
    try {
      s.channel.send(message, priority ?? PRIORITY.control)
    } catch (e) {
      const { id, k } = /** @type {any} */ (message)
      s.channel.send({ k: k === 'res' ? 'res' : 'end', id, e: describe(e) }, PRIORITY.control)
    }
  }

  /** @param {Session} s @param {{ id: string, m: string, p?: any }} m */
  async answer(s, m) {
    const mine = this.resultsOf(s.phone.id)
    let known = mine.get(m.id)
    if (!known) {
      if ([...mine.values()].filter((r) => !r.done).length >= MAX_RUNNING) {
        return this.reply(s, { k: 'res', id: m.id, e: { code: 'BUSY', message: 'too many requests' } })
      }
      const entry = { result: this.run(m, s.phone), at: Date.now(), done: false }
      void entry.result.then(() => { entry.done = true })
      mine.set(m.id, entry)
      known = entry
    }
    const result = await known.result
    // The phone may have come back since on another session: that one asks again.
    const large = JSON.stringify(result).length > LARGE_REPLY
    this.reply(s, result, large ? PRIORITY.bulk : PRIORITY.control)
    // Kept for ten minutes, a few pictures would fill the computer's memory. Only what reads answers
    // at length, and reading twice does no harm.
    if (large) mine.delete(m.id)
  }

  /** @param {string} phoneId */
  resultsOf(phoneId) {
    let mine = this.remembered.get(phoneId)
    if (!mine) this.remembered.set(phoneId, (mine = new Map()))
    for (const [id, r] of mine) {
      if (r.done && (mine.size > REMEMBER_MAX || Date.now() - r.at > REMEMBER_MS)) mine.delete(id)
    }
    return mine
  }

  /** @param {{ id: string, m: string, p?: any }} m @param {Peer} phone @returns {Promise<object>} */
  async run(m, phone) {
    const method = this.methods.get(m.m)
    try {
      if (!method) throw linkError('UNKNOWN_METHOD', `unknown method ${m.m}`)
      return { k: 'res', id: m.id, r: (await method(m.p, { phone })) ?? null }
    } catch (e) {
      if (method) this.onError(e, m.m)
      return { k: 'res', id: m.id, e: describe(e) }
    }
  }

  /** @param {Session} s @param {{ id: string, m: string, p?: any, c?: unknown }} m */
  async subscribe(s, m) {
    this.unsubscribe(s, m.id)
    const topic = this.topics.get(m.m)
    if (!topic || s.subs.size >= MAX_SUBSCRIPTIONS) {
      const e = topic ? { code: 'BUSY', message: 'too many subscriptions' } : { code: 'UNKNOWN_TOPIC', message: `unknown topic ${m.m}` }
      return this.reply(s, { k: 'end', id: m.id, e })
    }
    const stop = new AbortController()
    s.subs.set(m.id, stop)
    /** @type {object[] | null} */
    let early = []
    const emit = (/** @type {unknown} */ data, /** @type {unknown} */ cursor) => {
      if (stop.signal.aborted) return
      const event = { k: 'ev', id: m.id, c: cursor, d: data }
      if (early) return void early.push(event)
      if (s.channel.waiting(PRIORITY.event) > MAX_WAITING_EVENTS) {
        // The phone cannot keep up. Forget the rest and let it ask from its cursor.
        this.unsubscribe(s, m.id)
        return this.reply(s, { k: 'lag', id: m.id }, PRIORITY.event)
      }
      s.channel.send(event, PRIORITY.event, stop)
    }
    try {
      const from = await topic(m.p, { cursor: m.c ?? null, phone: s.phone, signal: stop.signal, emit })
      if (stop.signal.aborted) return
      const snap = from.data === undefined ? { k: 'snap', id: m.id, c: from.cursor } : { k: 'snap', id: m.id, c: from.cursor, d: from.data }
      s.channel.send(snap, PRIORITY.event, stop)
      const waiting = early
      early = null
      for (const event of waiting) if (!stop.signal.aborted) s.channel.send(event, PRIORITY.event, stop)
    } catch (e) {
      if (stop.signal.aborted) return
      this.unsubscribe(s, m.id)
      this.onError(e, m.m)
      this.reply(s, { k: 'end', id: m.id, e: describe(e) }, PRIORITY.event)
    }
  }

  /** @param {Session} s @param {string} id */
  unsubscribe(s, id) {
    const stop = s.subs.get(id)
    if (!stop) return
    s.subs.delete(id)
    stop.abort()
    s.channel.dropQueued(PRIORITY.event, stop)
  }

  /** Phones with a session now. @returns {Peer[]} */
  connected() {
    return [...this.sessions.values()].map((s) => s.phone)
  }
}

/** @param {unknown} e */
function describe(e) {
  const error = /** @type {any} */ (e)
  return { code: typeof error?.code === 'string' ? error.code : 'FAILED', message: String(error?.message ?? 'failed') }
}
