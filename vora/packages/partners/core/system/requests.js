// What partners do with the system abilities (partners/abilities.js), and the user's say on it where they are to ask first.
//
// Every ability goes the same way. Its tool puts together what is wanted and hands it to `act`: done at once where the
// user always allows it, else written down as a request, and the partner's turn ends. Only the user's answer over the
// RPC decides a request (`answer`): once, always, or no. What came of it goes back to the same session as an input of
// the host's, and nobody's words but the user's ever stand for the user's.
//
// `system_requests` holds at most one open request of an ability a session, so asking again asks nothing twice and
// answering twice does nothing twice. Triggers void a request whose partner rests, whose group is gone or whose work is
// over; one that nobody can say yes to any more is settled in `look`, with word to the session.
import { randomUUID } from 'node:crypto'
import { quickModel } from '../engine/capabilities.js'
import { quoteReference } from '../engine/suggestion.js'
import { PartnerError } from '../partners/errors.js'
import { ABILITIES } from '../partners/abilities.js'
import { alike } from './matter.js'

const DECISIONS = Object.freeze(['once', 'always', 'refuse'])

const toRequest = row => ({
  id: row.id, ability: row.ability, partnerId: row.partner_id, sessionId: row.session_id, groupId: row.group_id, state: row.state,
  made: row.made_json && JSON.parse(row.made_json), answeredSeq: row.answered_seq, createdAt: row.created_at, ...JSON.parse(row.content_json),
})

/**
 * What a partner wants. The rest of it is the ability's own; `name` is what the user calls the thing.
 * @typedef {{ ability: string, partnerId: string, sessionId: string, groupId: string | null, name: string }} Wanted - `groupId`: the group it is about.
 */
/**
 * What an ability made: where the user is led to.
 * @typedef {{ kind: 'group' | 'conversation' | 'project' | 'partner' | 'schedule', id: string }} Made
 */
/**
 * One ability, as its owner provides it.
 * @typedef {object} Provided
 * @property {(state: object) => object[]} tools - for the session in `state`; left out where the ability is off.
 * @property {(request: Wanted) => object} shown - what clients see of a request, besides who asks.
 * @property {(request: Wanted) => boolean} possible - whether it can still be done.
 * @property {(request: Wanted, chosen?: { folders?: string[] }) => { made: Made | null, fresh: boolean, name: string, text: string, announce?: () => void }} grant - does it. `fresh`: it was not there before. `chosen` is what only the user gives to it; `text` tells the partner; `announce` is called once it is written.
 * @property {(id: string) => { name: string } | null} standing - what the card that leads to it says of it now; null once it is gone.
 * @property {(request: Wanted) => string} refused - what the partner is told of a no.
 * @property {(request: Wanted) => string} gone - and when it can no longer be done.
 */

export class SystemRequests {
  /** @param {{ conductor: import('../engine/conductor.js').PartnerConductor, report?: (error: Error, what: string) => void }} options */
  constructor({ conductor, report = () => {} }) {
    Object.assign(this, { conductor, report, closed: false })
    this.db = conductor.registry.db
    /** @type {Map<string, Provided>} */
    this.provided = new Map()
    // chatId → the requests it was last told of.
    this.told = new Map()
    this.stopObserving = conductor.observe((_chatId, event) => { if (['profile', 'removed', 'cleared'].includes(event.type)) this.lookSoon() })
  }

  get registry() { return this.conductor.registry }

  /** @param {string} ability @param {Provided} provider */
  provide(ability, provider) {
    if (!Object.hasOwn(ABILITIES, ability)) throw new TypeError(`Unknown system ability: ${ability}`)
    this.provided.set(ability, provider)
  }

  /** What was open when the app stopped, clients read with the chat; once every ability is provided. */
  begin() { for (const request of this.open()) this.told.set(this.chatOf(request), this.key(this.chatOf(request))) }

  close() {
    this.closed = true
    this.stopObserving()
  }

  // ── what a partner may do ──

  leave(partnerId, ability) { return this.registry.get(partnerId).system[ability] }

  // Nobody is there while a scheduled task is done, so what it would make waits for the user, whatever is allowed otherwise.
  mayGoAhead({ partnerId, sessionId, ability }) { return this.leave(partnerId, ability) === 'always' && !this.conductor.live.get(sessionId)?.scheduled }

  // What a group gave the partner to do is that one thing: it begins nothing else from there.
  tools(state) { return state.errand ? [] : [...this.provided].flatMap(([ability, provider]) => this.leave(state.partnerId, ability) === 'off' ? [] : provider.tools(state)) }

  /**
   * Whether a partner may bring it up now. An engine may still hold the tool of an ability that was switched off meanwhile.
   * @returns {boolean} false after a no, until the user says something again.
   */
  welcome({ partnerId, sessionId }, ability) {
    if (this.leave(partnerId, ability) === 'off') throw new PartnerError('ability-off', offText(ability))
    const last = this.db.one("SELECT state, answered_seq FROM system_requests WHERE session_id = ? AND ability = ? AND state != 'void' ORDER BY created_at DESC, rowid DESC LIMIT 1", sessionId, ability)
    return last?.state !== 'refused' || this.registry.userSpokeAfter(sessionId, last.answered_seq)
  }

  /**
   * The same for every ability that makes something of its own: only where the user spoke in this turn, and one request at a time.
   * @param {object} state
   * @param {string} ability
   * @param {string} name - what is to be made.
   * @param {{ turn: () => { inputs: { grants: { userTask: boolean } }[] } }} call
   * @returns {boolean} false after a no, until the user says something again.
   */
  mayMake(state, ability, name, call) {
    if (!this.welcome(state, ability)) return false
    const what = ABILITIES[ability].name
    if (!call.turn().inputs.some(input => input.grants.userTask)) throw new PartnerError('user-only', `这一轮里没有用户自己说的话，不能${what}。你觉得值得做的，先告诉用户`)
    // Another one would take the place of what the user has not answered.
    const waiting = this.open().find(request => request.sessionId === state.sessionId && request.ability === ability)
    if (waiting && alike(waiting.name) !== alike(name) && !this.registry.wordsOfUser(state.sessionId, 1).some(message => message.createdAt > waiting.createdAt)) throw new PartnerError('not-now', `${labelOf(waiting)}的请求还在等用户回答，一次只问一个。结束这一轮，有了结果再说下一个`)
    return true
  }

  /**
   * Does what a partner wants, or asks the user first.
   * @param {Wanted} wanted
   * @returns {ReturnType<Provided['grant']> | null} null while the user is asked.
   */
  act(wanted) {
    if (!this.mayGoAhead(wanted)) { this.ask(wanted); return null }
    const done = this.provided.get(wanted.ability).grant(wanted)
    this.lead(wanted, done)
    done.announce?.()
    return done
  }

  // ── what was made ──

  /** The way to what was just made stands in the chat, by the host's word and at once: the partner may say nothing of it, or be busy still. */
  lead(request, { made, fresh }) {
    if (!fresh) return
    const { sessionId, ability } = request
    const message = this.registry.appendMessage(sessionId, { clientId: `made:${made.id}`, role: 'notice', source: 'host', quiet: true, content: { kind: 'made', ability, made, ...this.provided.get(ability).standing(made.id) } })
    this.conductor.emit(this.chatOf(request), { type: 'message', message })
  }

  /** Rows of a chat, with what was made told as it is now: `gone` once it is there no more, by the name it had. */
  asTheyStand(messages) {
    return messages.map(row => {
      const { kind, ability, made } = row.content
      return kind === 'made' ? { ...row, content: { ...row.content, ...this.provided.get(ability).standing(made.id) ?? { gone: true } } } : row
    })
  }

  // ── requests ──

  open() { return this.db.all("SELECT * FROM system_requests WHERE state = 'open' ORDER BY created_at, rowid").map(toRequest) }

  get(id) {
    const row = typeof id === 'string' && this.db.one('SELECT * FROM system_requests WHERE id = ?', id)
    if (!row) throw new PartnerError('not-found', '没有这条请求')
    return toRequest(row)
  }

  chatOf({ sessionId, partnerId }) { return this.registry.isTask(sessionId) ? sessionId : partnerId }

  /** What the user is asked, as clients see it (`SystemRequest` of the client API). */
  shown(request) {
    const { id, ability, partnerId, createdAt } = request
    return { id, ability, partnerId, chatId: this.chatOf(request), createdAt, ...(this.leave(partnerId, ability) === 'always' && { always: true }), ...this.provided.get(ability).shown(request) }
  }

  /** What a chat waits for the user to answer. */
  requestsOf(chatId) { return this.open().filter(request => this.chatOf(request) === chatId).map(request => this.shown(request)) }

  ask({ ability, partnerId, sessionId, groupId = null, ...content }) {
    const same = this.open().find(request => request.sessionId === sessionId && request.ability === ability)
    const wanted = JSON.stringify(content)
    if (same && same.groupId === groupId && JSON.stringify(Object.fromEntries(Object.keys(content).map(key => [key, same[key]]))) === wanted) return same
    const [id, now] = [randomUUID(), this.registry.now()]
    // Something else than what the user is looking at is another request: nobody agrees to what they did not read.
    this.db.transaction(() => {
      this.db.run("UPDATE system_requests SET state = 'void', updated_at = ? WHERE session_id = ? AND ability = ? AND state = 'open'", now, sessionId, ability)
      this.db.run('INSERT INTO system_requests (id, ability, partner_id, session_id, group_id, content_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, ability, partnerId, sessionId, groupId, wanted, now, now)
    })
    this.look()
    return this.get(id)
  }

  /**
   * The user's answer. A request that was answered already keeps its first one.
   * @param {string} id
   * @param {'once' | 'always' | 'refuse'} decision
   * @param {{ folders?: string[] }} [chosen] - what the user added to it on the card: the folders of a project.
   * @returns {{ state: 'granted' | 'refused' | 'void', made: Made | null }} what became of it.
   */
  answer(id, decision, chosen = {}) {
    if (!DECISIONS.includes(decision)) throw new PartnerError('invalid-input', '请求的回答无效')
    const request = this.get(id)
    if (request.state !== 'open') return { state: request.state, made: request.made }
    const { ability, partnerId } = request
    if (chosen.folders && ability !== 'projects') throw new PartnerError('invalid-input', '只有新建项目能选文件夹')
    const provider = this.provided.get(ability)
    const always = decision === 'always' && this.leave(partnerId, ability) === 'ask'
    const outcome = this.db.transaction(() => {
      if (decision === 'refuse') return this.settle(request, 'refused', { text: provider.refused(request) })
      if (always) this.registry.setSystem(partnerId, { [ability]: 'always' })
      const lost = this.lost(request)
      if (lost) return this.settle(request, 'void', { text: lost })
      const { announce, ...done } = provider.grant(request, chosen)
      return { ...this.settle(request, 'granted', done), announce, done }
    })
    if (outcome.done) this.lead(request, outcome.done)
    if (always) this.conductor.emit(partnerId, { type: 'profile', partner: this.registry.get(partnerId) })
    outcome.announce?.()
    this.pass(request, outcome.input)
    this.look()
    return { state: outcome.state, made: outcome.made }
  }

  // Why nobody can say yes to it any more, as the partner is told; null while somebody can.
  lost(request) {
    if (this.leave(request.partnerId, request.ability) === 'off') return `没有做成${quoteReference(labelOf(request))}：${offText(request.ability)}`
    const provider = this.provided.get(request.ability)
    return provider.possible(request) ? null : provider.gone(request)
  }

  // Closes a request and puts word of it in line in its session, in the transaction it is called in.
  settle(request, state, { text, made = null, fresh = false, name = request.name }) {
    const { id, ability, sessionId, partnerId, said } = request
    this.db.run('UPDATE system_requests SET state = ?, made_json = ?, answered_seq = ?, updated_at = ? WHERE id = ?', state, made && JSON.stringify(made), this.conductor.latestSeq(sessionId) ?? 0, this.registry.now(), id)
    // Where a card leads to what was made, nothing else needs to say it.
    const answered = { requestId: id, ability, state, made, name, ...(fresh && { carded: true }) }
    // Where a quick model answers the user, the primary one goes on with it as with any task it was given.
    const beside = !this.registry.isTask(sessionId) && quickModel(this.registry.capabilities(partnerId)).enabled
    // What the user asked for goes on with their yes, and only with it: the next partner of three, or the group they are for.
    const input = {
      clientId: `system-request:${id}`, timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
      content: { text: `<host-notice>\n${text}\n</host-notice>`, answered, inputs: [{ text, grants: { userTask: state === 'granted', todo: false }, source: { kind: 'host' } }], ...(beside ? { handed: { messageIds: (said ?? []).map(row => row.id), text: labelOf(answered) } } : {}) },
    }
    this.registry.enqueueInput(sessionId, input)
    return { state, made, input }
  }

  // Sends on what `settle` put in line.
  pass(request, input) {
    try { this.conductor.takeGroupWork(this.chatOf(request), request.sessionId, input) } catch (error) { this.report(error, `${ABILITIES[request.ability].name}的结果没有送到伙伴手里`) }
  }

  // ── keeping up ──

  lookSoon() {
    if (this.closed || this.looking) return
    this.looking = true
    queueMicrotask(() => {
      this.looking = false
      if (!this.closed) try { this.look() } catch (error) { this.report(error, '更新伙伴的请求失败') }
    })
  }

  key(chatId) { return JSON.stringify(this.requestsOf(chatId)) }

  // Settles what nobody can say yes to any more, and tells every chat whose requests are not what it was told.
  look() {
    for (const request of this.open()) {
      const lost = this.lost(request)
      if (lost) this.pass(request, this.db.transaction(() => this.settle(request, 'void', { text: lost })).input)
    }
    for (const chatId of new Set([...this.told.keys(), ...this.open().map(request => this.chatOf(request))])) {
      const key = this.key(chatId)
      if (key === (this.told.get(chatId) ?? '[]')) continue
      if (key === '[]') this.told.delete(chatId)
      else this.told.set(chatId, key)
      this.conductor.emit(chatId, { type: 'requests', requests: this.requestsOf(chatId) })
    }
  }
}

const offText = ability => `用户关掉了你的「${ABILITIES[ability].name}」能力。自己能做的接着做；少了它做不下去，就告诉用户可以在伙伴设置的「能力 · 系统」里打开，然后结束这一轮。`

/** What was asked for, in a few words. */
const labelOf = ({ ability, name }) => `${ABILITIES[ability].name}「${name}」`
