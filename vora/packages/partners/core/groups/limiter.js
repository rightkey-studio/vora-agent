// How many requests go out at once. Two counts hold a request back. An engine
// limits by account, so its count is kept per account over every group and the
// partners' own chats, and one account that is held up holds up nobody on
// another. A group's own count (`lane`, `limit`) is of the whole group,
// whatever accounts its members are on.
//
// After an account answered "too many requests" it gets one request at a time,
// the first after a pause that grows while the answer stays the same; then, for
// every quiet spell, one more. Requests wait in line by what they are for, then
// by how long they have waited.

/** Real time; tests bring their own. */
export const systemClock = Object.freeze({ now: () => Date.now(), setTimeout: (run, ms) => { const timer = setTimeout(run, ms); timer.unref?.(); return timer }, clearTimeout: timer => clearTimeout(timer) })

const LATER_MS = 15_000
const RECOVER_MS = 60_000
const PAUSE_MS = 15_000
const PAUSE_MAX_MS = 5 * 60_000
// How long a request that an engine tries again itself keeps its place.
const HELD_MS = 2 * 60_000
// What an account gets at once unless a group asks for more.
const SHARED = 3
// Past the most a group may ask for, an account counts as recovered.
const RECOVERED = 8
const ORDER = Object.freeze({ judge: 0, first: 1, normal: 2 })

/**
 * @typedef {object} Slot - the right to have one request running. Always released.
 * @property {(retryAfterMs?: number) => void} limited - the engine says the account is limited, whether the request failed of it or the engine tries again itself.
 *   One that does not get through in time gives up its place, though the engine may go on.
 * @property {() => void} resumed - the request goes on after all.
 * @property {() => void} stepOut - it waits for the user, so nothing is asked with it: its place goes to the next. That says nothing about the account.
 * @property {() => void} stepIn - it goes on, at once and past any count: what runs already does not wait in line again.
 * @property {(options?: { unused?: boolean }) => void} release - `unused`: nothing was asked with it, so it says nothing about the account.
 */

export class AccountLimiter {
  /**
   * @param {{ clock?: typeof systemClock, laterMs?: number, recoverMs?: number, pauseMs?: number, pauseMaxMs?: number, heldMs?: number }} [options] - `laterMs`: how
   *   long a request waits before whoever made it says so; `recoverMs`: the quiet spell for one more at once; `heldMs`: how long a limited one keeps its place.
   */
  constructor({ clock = systemClock, laterMs = LATER_MS, recoverMs = RECOVER_MS, pauseMs = PAUSE_MS, pauseMaxMs = PAUSE_MAX_MS, heldMs = HELD_MS } = {}) {
    Object.assign(this, { clock, laterMs, recoverMs, pauseMs, pauseMaxMs, heldMs })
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
   * @param {number} [request.limit] - at most this many of the lane at once, on all accounts together; without it only the account's own rate limit holds it back.
   * @param {'judge' | 'first' | 'normal'} [request.priority] - `judge`: the short requests everything waits for; `first`: a partner named with an @, and
   *   the partners' own chats.
   * @param {number} [request.since] - when it began to wait, for one that comes back after a refusal.
   * @param {number} [request.atMost] - it goes after this many ms at the latest, whatever the account's limit says: what the user says to a
   *   partner alone is not held up for minutes by the groups.
   * @param {AbortSignal} [request.signal]
   * @param {() => void} [request.onLater] - it has waited too long to say nothing.
   * @returns {Promise<Slot>}
   */
  acquire({ account: id, lane = null, limit = Infinity, priority = 'normal', since = this.clock.now(), atMost, signal, onLater }) {
    const account = this.account(id)
    return new Promise((resolve, reject) => {
      if (signal?.aborted) { reject(signal.reason); return }
      const entry = { lane, limit, rank: ORDER[priority], since, order: this.count += 1 }
      const settle = () => {
        this.clock.clearTimeout(entry.later)
        this.clock.clearTimeout(entry.latest)
        signal?.removeEventListener('abort', gone)
      }
      const gone = () => {
        settle()
        account.waiting.splice(account.waiting.indexOf(entry), 1)
        reject(signal.reason)
        this.pump()
      }
      entry.grant = () => {
        settle()
        account.waiting.splice(account.waiting.indexOf(entry), 1)
        const slot = { lane, limited: false, out: false }
        account.running.add(slot)
        resolve(this.slot(account, slot))
      }
      signal?.addEventListener('abort', gone, { once: true })
      if (onLater) entry.later = this.clock.setTimeout(onLater, Math.max(0, since + this.laterMs - this.clock.now()))
      if (atMost !== undefined) entry.latest = this.clock.setTimeout(entry.grant, atMost)
      account.waiting.push(entry)
      this.pump()
    })
  }

  slot(account, slot) {
    // Quiet begins when the last request that met the limit is through.
    const quiet = () => { if (![...account.running].some(row => row.limited)) account.quietFrom = Math.max(this.clock.now(), account.openAt) }
    const release = ({ unused = false } = {}) => {
      this.clock.clearTimeout(slot.held)
      // It ends while the user is asked: its place is with another already.
      slot.out = false
      if (!account.running.delete(slot)) return
      if (slot.limited) quiet()
      else if (!unused && account.quietFrom !== null) account.refusals = 0
      this.pump()
    }
    const hold = () => { slot.held = this.clock.setTimeout(() => release(), this.heldMs) }
    const over = () => !slot.out && !account.running.has(slot)
    return {
      limited: retryAfterMs => {
        if (over()) return
        if (!slot.limited) {
          account.refusals += 1
          if (!slot.out) hold()
        }
        slot.limited = true
        const pause = Math.min(this.pauseMaxMs, this.pauseMs * 2 ** (account.refusals - 1))
        account.openAt = Math.max(account.openAt, this.clock.now() + Math.max(retryAfterMs ?? 0, pause))
        account.quietFrom = account.openAt
      },
      resumed: () => {
        if (!slot.limited || over()) return
        this.clock.clearTimeout(slot.held)
        slot.limited = false
        Object.assign(account, { refusals: 0, openAt: this.clock.now() })
        quiet()
        this.pump()
      },
      stepOut: () => {
        if (!account.running.delete(slot)) return
        this.clock.clearTimeout(slot.held)
        slot.out = true
        if (slot.limited) quiet()
        this.pump()
      },
      stepIn: () => {
        if (!slot.out) return
        slot.out = false
        account.running.add(slot)
        if (slot.limited) hold()
      },
      release,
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

  // Lets go whoever may, over all accounts: a place in a group is for the next in its line, whatever account that one is on.
  pump() {
    const now = this.clock.now()
    const accounts = [...this.accounts.values()].filter(account => account.waiting.length)
    const held = new Set(accounts.filter(account => now < account.openAt))
    const line = accounts.flatMap(account => account.waiting.map(entry => ({ account, entry }))).sort((a, b) => a.entry.rank - b.entry.rank || a.entry.since - b.entry.since || a.entry.order - b.entry.order)
    for (const { account, entry } of line) {
      if (held.has(account) || this.inLane(entry.lane) >= entry.limit) continue
      const inGroups = [...account.running].filter(slot => slot.lane !== null).length
      // A lane that asks for little is not overtaken for ever by one that asks for much: the first in line holds the rest.
      if (account.running.size >= this.allowed(account) || entry.lane !== null && inGroups >= Math.max(SHARED, entry.limit)) {
        held.add(account)
        continue
      }
      entry.grant()
    }
    for (const account of accounts) this.lookAgain(account, now)
  }

  inLane(lane) {
    let count = 0
    for (const { running } of this.accounts.values()) for (const slot of running) if (slot.lane === lane) count += 1
    return count
  }

  // An account that opens or recovers has nobody else to say so.
  lookAgain(account, now) {
    this.clock.clearTimeout(account.timer)
    account.timer = null
    if (!account.waiting.length) return
    const allowed = this.allowed(account)
    const at = now < account.openAt ? account.openAt
      : allowed === Infinity || [...account.running].some(row => row.limited) ? null : Math.max(now + 1, account.quietFrom + allowed * this.recoverMs)
    if (at !== null) account.timer = this.clock.setTimeout(() => this.pump(), at - now)
  }
}
