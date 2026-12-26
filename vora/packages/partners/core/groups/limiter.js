// How many requests an engine account gets at once. Engines limit by account,
// so the count is kept per account over every group and the partners' own
// chats, and one account that is held up holds up nobody on another.
//
// After an account answered "too many requests" it gets one request at a time,
// the first after a pause that grows while the answer stays the same; then, for
// every quiet spell, one more. Requests wait in line by what they are for, then
// by how long they have waited.

/** Real time; tests bring their own. */
export const systemClock = Object.freeze({ now: () => Date.now(), setTimeout: (run, ms) => { const timer = setTimeout(run, ms); timer.unref?.(); return timer }, clearTimeout: timer => clearTimeout(timer) })

/** Whether an engine refused because of the account's rate limit. Adapters throw `EngineError('rate-limited')`, with `retryAfterMs` when the engine says it. */
export const isRateLimited = error => error?.code === 'rate-limited' || (error?.failure?.status ?? error?.status) === 429

const LATER_MS = 15_000
const RECOVER_MS = 60_000
const PAUSE_MS = 15_000
const PAUSE_MAX_MS = 5 * 60_000
// What an account gets at once unless a group asks for more.
const SHARED = 3
// Past the most a group may ask for, an account counts as recovered.
const RECOVERED = 8
const ORDER = Object.freeze({ judge: 0, first: 1, normal: 2 })

/**
 * @typedef {object} Slot - the right to have one request running. Always released.
 * @property {(retryAfterMs?: number) => void} limited - the engine says the account is limited, whether the request failed of it or the engine tries again itself.
 * @property {() => void} resumed - the request goes on after all.
 * @property {() => void} release
 */

export class AccountLimiter {
  /**
   * @param {{ clock?: typeof systemClock, laterMs?: number, recoverMs?: number, pauseMs?: number, pauseMaxMs?: number }} [options] - `laterMs`: how
   *   long a request waits before whoever made it says so; `recoverMs`: the quiet spell for one more at once.
   */
  constructor({ clock = systemClock, laterMs = LATER_MS, recoverMs = RECOVER_MS, pauseMs = PAUSE_MS, pauseMaxMs = PAUSE_MAX_MS } = {}) {
    Object.assign(this, { clock, laterMs, recoverMs, pauseMs, pauseMaxMs })
    this.accounts = new Map()
    this.count = 0
  }

  account(id) {
    let account = this.accounts.get(id)
    if (!account) this.accounts.set(id, account = { running: new Set(), waiting: [], refusals: 0, openAt: 0, quietFrom: null, timer: null })
    return account
  }

  /** How an account stands, for the view: what runs, what waits, and how many it gets at once while it recovers (null: no limit of its own). */
  state(id) {
    const account = this.account(id)
    const allowed = this.allowed(account)
    return { running: account.running.size, waiting: account.waiting.length, allowed: allowed === Infinity ? null : allowed }
  }

  /**
   * Waits for a turn on an account.
   * @param {object} request
   * @param {string} request.account
   * @param {string | null} [request.lane] - what `limit` counts within: a group's id. Null for a partner's own chat.
   * @param {number} [request.limit] - at most this many of the lane at once on the account; without it only the account's own rate limit holds it back.
   * @param {'judge' | 'first' | 'normal'} [request.priority] - `judge`: the short requests everything waits for; `first`: a partner named with an @, and
   *   the partners' own chats.
   * @param {number} [request.since] - when it began to wait, for one that comes back after a refusal.
   * @param {AbortSignal} [request.signal]
   * @param {() => void} [request.onLater] - it has waited too long to say nothing.
   * @returns {Promise<Slot>}
   */
  acquire({ account: id, lane = null, limit = Infinity, priority = 'normal', since = this.clock.now(), signal, onLater }) {
    const account = this.account(id)
    return new Promise((resolve, reject) => {
      if (signal?.aborted) { reject(signal.reason); return }
      const entry = { lane, limit, rank: ORDER[priority], since, order: this.count += 1 }
      const settle = () => {
        this.clock.clearTimeout(entry.later)
        signal?.removeEventListener('abort', gone)
      }
      const gone = () => {
        settle()
        account.waiting.splice(account.waiting.indexOf(entry), 1)
        reject(signal.reason)
        this.pump(account)
      }
      entry.grant = () => {
        settle()
        const slot = { lane, limited: false }
        account.running.add(slot)
        resolve(this.slot(account, slot))
      }
      signal?.addEventListener('abort', gone, { once: true })
      if (onLater) entry.later = this.clock.setTimeout(onLater, Math.max(0, since + this.laterMs - this.clock.now()))
      const before = account.waiting.findIndex(row => row.rank > entry.rank || row.rank === entry.rank && row.since > entry.since)
      account.waiting.splice(before === -1 ? account.waiting.length : before, 0, entry)
      this.pump(account)
    })
  }

  slot(account, slot) {
    // Quiet begins when the last request that met the limit is through.
    const quiet = () => { if (![...account.running].some(row => row.limited)) account.quietFrom = Math.max(this.clock.now(), account.openAt) }
    return {
      limited: retryAfterMs => {
        if (!account.running.has(slot)) return
        if (!slot.limited) account.refusals += 1
        slot.limited = true
        const pause = Math.min(this.pauseMaxMs, this.pauseMs * 2 ** (account.refusals - 1))
        account.openAt = Math.max(account.openAt, this.clock.now() + Math.max(retryAfterMs ?? 0, pause))
        account.quietFrom = account.openAt
      },
      resumed: () => {
        if (!slot.limited || !account.running.has(slot)) return
        slot.limited = false
        Object.assign(account, { refusals: 0, openAt: this.clock.now() })
        quiet()
        this.pump(account)
      },
      release: () => {
        if (!account.running.delete(slot)) return
        if (slot.limited) quiet()
        else if (account.quietFrom !== null) account.refusals = 0
        this.pump(account)
      },
    }
  }

  // What the rate limit leaves the account at this moment.
  allowed(account) {
    if (account.quietFrom === null) return Infinity
    if ([...account.running].some(row => row.limited)) return 1
    const allowed = 1 + Math.max(0, Math.floor((this.clock.now() - account.quietFrom) / this.recoverMs))
    if (allowed < RECOVERED) return allowed
    Object.assign(account, { quietFrom: null, refusals: 0 })
    return Infinity
  }

  pump(account) {
    this.clock.clearTimeout(account.timer)
    account.timer = null
    const now = this.clock.now()
    if (account.waiting.length && now < account.openAt) {
      account.timer = this.clock.setTimeout(() => this.pump(account), account.openAt - now)
      return
    }
    const allowed = this.allowed(account)
    for (const entry of [...account.waiting]) {
      if ([...account.running].filter(slot => slot.lane === entry.lane).length >= entry.limit) continue
      // A lane that asks for little is not overtaken for ever by one that asks for much: the first in line holds the rest.
      if (account.running.size >= Math.min(allowed, Math.max(SHARED, entry.limit))) break
      account.waiting.splice(account.waiting.indexOf(entry), 1)
      entry.grant()
    }
    if (account.waiting.length && allowed !== Infinity && ![...account.running].some(row => row.limited)) {
      account.timer = this.clock.setTimeout(() => this.pump(account), Math.max(1, account.quietFrom + allowed * this.recoverMs - now))
    }
  }
}
