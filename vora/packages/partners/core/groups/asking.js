// The model that judges for a group (GroupJudge): the quick model of one of its
// members. Any of them will do, so when one's account does not answer, another
// member's is asked for a while.
import { PartnerError } from '../partners/errors.js'
import { systemClock } from './limiter.js'

const AVOID_MS = 5 * 60_000

/** @implements {import('./interface.js').GroupJudge} */
export class GroupJudging {
  /** @param {{ store: import('./store.js').GroupStore, conductor: import('../engine/conductor.js').PartnerConductor, clock?: typeof systemClock, avoidMs?: number }} options */
  constructor({ store, conductor, clock = systemClock, avoidMs = AVOID_MS }) {
    Object.assign(this, { store, conductor, clock, avoidMs })
    // account → until when another one is asked.
    this.avoided = new Map()
  }

  // The member whose quick model judges now: the first whose account answers, else the one that failed longest ago.
  member(groupId) {
    const now = this.clock.now()
    const until = member => { const at = this.avoided.get(this.conductor.quickAccount(member.id)) ?? 0; return at > now ? at : 0 }
    return this.store.get(groupId).members.toSorted((a, b) => until(a) - until(b))[0].id
  }

  account(groupId) { return this.conductor.quickAccount(this.member(groupId)) }

  async complete({ groupId, signal, ...request }) {
    const partnerId = this.member(groupId)
    const account = this.conductor.quickAccount(partnerId)
    // An engine that waits for its rate limit to lift takes longer than another account's answer.
    const refused = new AbortController()
    let route = null
    try {
      this.conductor.sessionOf(partnerId)
      const quick = await this.conductor.quickRoute(partnerId)
      if (!quick.available) throw new PartnerError('model-unavailable', '快速模型暂不可用')
      route = quick.route
      return await this.conductor.engine(route.engine).completeText({ ...request, route, signal: AbortSignal.any([signal, refused.signal]),
        onLimited: retryAfterMs => refused.abort(Object.assign(new PartnerError('RATE_LIMIT', '模型被限流'), retryAfterMs === undefined ? {} : { retryAfterMs })) })
    } catch (thrown) {
      const error = refused.signal.aborted ? refused.signal.reason : thrown
      if (!signal.aborted || signal.reason?.code === 'timeout') this.avoided.set(account, this.clock.now() + this.avoidMs)
      if (error instanceof Error && route && error.engine === undefined) error.engine = route.engine
      throw error
    }
  }
}
