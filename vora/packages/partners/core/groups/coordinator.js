// Runs the groups (partners-plan §8). A message is stored with who is to read
// it; those who read it are judged in one request, whoever answers thinks at
// the same time as the others, and what they say goes out one after another,
// each looking once more at what was said meanwhile.
//
// The database holds every step (`group_reads`, `group_work`), and memory only
// what is under way. A step is taken only from the state it was in, inside a
// transaction, so a partner the user stopped or removed while its model was
// answering says nothing, and after a restart everything unsettled is taken up
// from the last step that was finished. What a partner said, the end of its
// reads, the work it begins and whom it wakes are written together.
import { failureOf } from '../engine/failure.js'
import { shortened } from '../engine/suggestion.js'
import { DEFAULT_SOUL } from '../partners/home.js'
import { PartnerError } from '../partners/errors.js'
import { OPEN_READS, OPEN_WORK } from '../partners/schema.js'
import { asksToStop, mentionsIn } from './content.js'
import { roleOf, sourcedInput } from './context.js'
import { assertGroupPorts } from './interface.js'
import { judge, recheck, speakers } from './judge.js'
import { AccountLimiter, systemClock } from './limiter.js'
import { readable, whoReadsNow } from './reading.js'

// Without a word of the user's, this many messages on one another's say end in asking the user. In a group with a goal
// only those count that nothing came of: work that a partner says it did starts the count again.
export const CHAIN_MAX = 10
const WINDOW = 60
const WINDOW_MAX = 200
const SPOKEN_MAX = 20_000
const RESULT_MAX = 500
const OWN_TITLE = 40
const RECHECKS = 3
const TRIES = 2
const DECIDED = Object.freeze(['chosen', 'typing', 'later'])
const TIMING = Object.freeze({ requestMs: 20_000, judgeMs: 45_000, recheckMs: 20_000, silenceMs: 90_000 })
const REASONS = Object.freeze({
  mentioned: '你 @ 了它', appointed: '群里由它来答', turn: '大家都能答，这次轮到我', stopped: '你按了停止', resting: '已暂停',
  silent: '看完觉得不用回', stuck: '手上的活卡住了，等用户说话', stops: '你让大家停下，由它说一声', fallback: '没有判断出结果，由最近说过话的来答',
})

const byPartner = message => message.author.kind === 'partner'

export class GroupCoordinator {
  /**
   * @param {object} options
   * @param {import('./store.js').GroupStore} options.store
   * @param {import('./interface.js').GroupVoice} options.voice
   * @param {import('./interface.js').GroupJudge} options.judge
   * @param {import('./interface.js').GroupWork} options.work
   * @param {import('./interface.js').GroupPresence} options.presence
   * @param {typeof systemClock} [options.clock] - the timers; its time is the registry's as well.
   * @param {AccountLimiter} [options.limiter] - the one the partners' own chats use too.
   * @param {(error: Error, what: string) => void} [options.report] - told of failures nobody else sees.
   * @param {Partial<typeof TIMING>} [options.timing]
   */
  constructor({ store, voice, judge: judging, work, presence, clock = systemClock, limiter = new AccountLimiter({ clock }), report = () => {}, timing = {} }) {
    assertGroupPorts({ voice, judge: judging, work, presence })
    Object.assign(this, { store, voice, judging, working: work, presence, clock, limiter, report, timing: { ...TIMING, ...timing } })
    this.talks = new Map()
    this.listeners = new Map()
    // Told of every group's events.
    this.observers = new Set()
    this.running = new Set()
    // Partners whose next piece of work is being handed over, and the work that had not begun when the app last stopped.
    this.starting = new Set()
    this.leftPending = new Set()
    this.closed = false
    this.stopListening = presence.onIdle(partnerId => { for (const groupId of store.groupsOf(partnerId)) this.look(groupId) })
  }

  // ── what clients see and do ──

  /** @param {(event: object) => void} listener - `message`, `read`, `work`, `attention` (GroupWork.attentionOf), `group`, `reporting` and `deleted` events; PartnerFeed takes them as they are. */
  subscribe(groupId, listener) {
    const listeners = this.listeners.get(groupId) ?? new Set()
    this.listeners.set(groupId, listeners.add(listener))
    return () => { if (listeners.delete(listener) && !listeners.size && this.listeners.get(groupId) === listeners) this.listeners.delete(groupId) }
  }

  /**
   * @param {(groupId: string, event: object) => void} listener - told of the events of every group.
   * @returns {() => void} how to stop being told.
   */
  observe(listener) {
    this.observers.add(listener)
    return () => { this.observers.delete(listener) }
  }

  emit(groupId, event) {
    const told = [...this.listeners.get(groupId) ?? [], ...[...this.observers].map(observer => observed => observer(groupId, observed))]
    for (const listener of told) try { listener(event) } catch (error) { this.report(error, '群聊的界面更新失败') }
  }

  /** A group with its latest messages, all its work, and what it asks the user: `asking` names the two who talk on. */
  snapshot(groupId, page) {
    const group = this.store.get(groupId)
    return { group, ...this.store.page(groupId, page), work: this.store.work(groupId), reporting: [...this.talks.get(groupId)?.reporting.values() ?? []],
      asking: group.halt === 'asking' ? { partners: this.store.chainPartners(groupId), count: this.store.chainLength(groupId) } : null }
  }

  /**
   * The user says something. It is kept at once, whoever is thinking or writing; sent again with the same `clientId`, nothing happens twice.
   * @param {{ clientId: string, text?: string, images?: object[], files?: object[], quoteId?: string | null }} input
   * @returns {import('./store.js').GroupMessage}
   */
  send(groupId, { clientId, text, images, files, quoteId = null }) {
    this.assertOpen()
    const { message, duplicate, reads = [], went = false, stopped = null } = this.store.db.transaction(() => {
      const kept = this.store.append(groupId, { clientId, text, images, files, quoteId })
      if (kept.duplicate) return kept
      const group = this.store.get(groupId)
      if (asksToStop(text ?? '') && this.goingOn(group)) return { ...kept, ...this.quiet(group, kept.message) }
      // The user is back in the talk: what waited for that goes on.
      if (group.halt) this.store.setHalt(groupId, null)
      return { ...kept, went: group.halt !== null, reads: this.deal(group, kept.message) }
    })
    if (duplicate) return message
    this.emit(groupId, { type: 'message', message })
    if (went) this.groupChanged(groupId)
    if (stopped) this.endAll(groupId, stopped)
    for (const read of reads) this.emit(groupId, { type: 'read', read })
    this.look(groupId, message.mentions)
    this.wake(groupId)
    return message
  }

  // Who reads a message of the user's, and when.
  deal(group, message) {
    const add = (id, read) => this.store.addRead(message.id, id, read)
    const awake = group.members.filter(member => !member.resting).map(member => member.id)
    const named = message.mentions.length ? message.mentions : group.answers === 'one' ? [group.answererId] : null
    if (named) {
      const verdict = message.mentions.length ? 'mentioned' : 'appointed'
      return named.map(id => add(id, awake.includes(id) ? { state: 'chosen', verdict, reason: REASONS[verdict] } : { state: 'passed', verdict, reason: REASONS.resting }))
    }
    if (group.answers !== 'all') return []
    const { now, later } = whoReadsNow({ readers: awake, busy: id => this.presence.busy(id), waitMinutes: group.waitMinutes, order: this.store.turnOrder(group.id) })
    return [...now.map(id => add(id, { state: 'unread' })), ...later.map(id => add(id, { state: 'unread', late: true }))]
  }

  // Whether there is anything in a group for the user to stop.
  goingOn(group) {
    return group.halt !== null || this.speaking(group.id) || this.store.reads(group.id).length > 0 || this.store.work(group.id, { states: OPEN_WORK }).length > 0
  }

  // The user said to stop, all of them or those the message names. One of them answers it; written with the message.
  quiet(group, message) {
    const named = message.mentions
    const who = named.length ? named : group.members.map(member => member.id)
    const moved = this.pass(group.id, who)
    if (!named.length) this.store.setHalt(group.id, 'stopped')
    else if (group.halt === 'asking') this.store.setHalt(group.id, null)
    const awake = group.members.filter(member => !member.resting).map(member => member.id)
    const answers = named.length ? named.filter(id => awake.includes(id)) : !awake.length ? [] : [this.leadOf(group) ?? this.store.lastSpeaker(group.id, awake)]
    return { went: !named.length || group.halt === 'asking', stopped: who, reads: [...moved, ...answers.map(id => this.store.addRead(message.id, id, { state: 'chosen', verdict: named.length ? 'mentioned' : 'appointed', reason: named.length ? REASONS.mentioned : REASONS.stops }))] }
  }

  // What they had not answered stays unanswered.
  pass(groupId, partnerIds) {
    return this.store.reads(groupId).filter(read => partnerIds.includes(read.partnerId)).map(read => this.store.moveRead(read.messageId, read.partnerId, [read.state], { state: 'passed', reason: REASONS.stopped }))
  }

  // Ends what these partners say and do in a group.
  endAll(groupId, partnerIds) {
    const talk = this.talk(groupId), named = id => partnerIds.includes(id)
    if (this.store.get(groupId).members.every(member => named(member.id))) {
      talk.judging.abort(new PartnerError('stopped', REASONS.stopped))
      talk.judging = new AbortController()
    }
    for (const [id, lane] of talk.lanes) if (named(id)) this.halt(lane)
    const open = this.store.work(groupId, { states: OPEN_WORK }).filter(work => named(work.partnerId))
    // None that waits its turn may begin once the one before it has ended.
    for (const work of open) if (work.state !== 'running') this.workEnded(work.id, { outcome: 'stopped' })
    for (const work of open) if (work.state === 'running') this.track(this.working.stop(work.id), '停止群里的工作失败')
  }

  /** Stops everything in the group: what is thought, waited for and written, and the work it handed out. */
  stop(groupId) {
    const group = this.store.get(groupId)
    if (group.halt === 'stopped' || !this.goingOn(group)) return
    const { reads, note } = this.store.db.transaction(() => {
      const moved = this.pass(groupId, group.members.map(member => member.id))
      this.store.setHalt(groupId, 'stopped')
      return { reads: moved, note: this.store.append(groupId, { clientId: `stopped:${this.store.latestSeq(groupId)}`, note: 'stopped' }).message }
    })
    this.endAll(groupId, group.members.map(member => member.id))
    for (const read of reads) this.emit(groupId, { type: 'read', read })
    this.emit(groupId, { type: 'message', message: note })
    this.groupChanged(groupId)
  }

  halt(lane) {
    lane.again = false
    lane.controller.abort(new PartnerError('stopped', REASONS.stopped))
  }

  /** The user lets the partners talk on; the count begins again. */
  carryOn(groupId) {
    this.assertOpen()
    if (this.store.get(groupId).halt === null) return
    this.store.setHalt(groupId, null, { anew: true })
    this.groupChanged(groupId)
    this.wake(groupId)
  }

  create(choices) {
    this.assertOpen()
    const group = this.store.create(choices)
    this.groupChanged(group.id)
    return group
  }

  /**
   * A partner opens a group for something the user asked of it, or brings others into one it is in. The host writes who came and what the user said of the
   * matter; the partner's own first message tells everybody what is theirs to do, and they begin on it as on any message that names them.
   * @param {{ partnerId: string, groupId?: string | null, name?: string, goal?: string, members: { id: string, duty: string }[], own?: string, said?: { id: string, text: string }[],
   *   projectId?: string | null, sessionId?: string | null }} what - `groupId` adds to that group; `own` is what the partner does itself; `sessionId`: where the user asked for it.
   * @returns {{ group: import('./store.js').Group, announce: () => void }} call `announce` once what this belongs to is written.
   */
  openFor({ partnerId, groupId = null, name = '', goal = '', members, own = '', said = [], projectId = null, sessionId = null }) {
    this.assertOpen()
    const { store } = this
    const { id, messages, reads, work } = store.db.transaction(() => {
      const known = groupId && store.get(groupId).members.map(member => member.id)
      if (known && !known.includes(partnerId)) throw new PartnerError('not-member', '你已经不在这个群里')
      const fresh = members.filter(member => member.id !== partnerId && !known?.includes(member.id))
      const { id: at } = known ? store.update(groupId, { members: [...known, ...fresh.map(member => member.id)] })
        : store.create({ name, members: [partnerId, ...fresh.map(member => member.id)], goal, openedIn: sessionId, projectIds: projectId ? [projectId] : [] })
      const group = store.get(at)
      const face = memberId => ({ id: memberId, name: group.members.find(member => member.id === memberId).name })
      const append = message => store.append(at, { clientId: `opened:${store.latestSeq(at) + 1}`, ...message }).message
      const rows = [append({ note: { kind: 'opened', by: face(partnerId), members: fresh.map(member => face(member.id)) } })]
      if (said.length) rows.push(append({ note: { kind: 'brief', said } }))
      const text = [known ? '' : `完成标准：${goal}`, [...fresh.map(member => `@${face(member.id).name} ${member.duty}`), own && `我来做：${own}`].filter(Boolean).join('\n\n')].filter(Boolean).join('\n\n')
      const first = append({ authorId: partnerId, text })
      return {
        id: at, messages: [...rows, first], reads: this.name(group, first),
        work: own ? store.addWork({ groupId: at, partnerId, messageId: first.id, assignedBy: null, title: shortened(own, OWN_TITLE), request: { brief: own, messageIds: [first.id] } }) : null,
      }
    })
    const announce = () => {
      const { mentions } = messages.at(-1)
      const group = store.get(id)
      this.release(group)
      this.groupChanged(id)
      for (const message of messages) this.emit(id, { type: 'message', message })
      for (const read of reads) this.emit(id, { type: 'read', read })
      if (work) this.beginWork(work)
      this.look(id, mentions)
      for (const read of reads) if (read.state === 'chosen') this.kick(id, read.partnerId)
    }
    return { group: store.get(id), announce }
  }

  // Whoever a partner's message names is to answer it; not one whose work is stuck, which only the user can help.
  name(group, message, named = message.mentions) {
    const stuck = new Set(this.store.held(group.id).map(work => work.partnerId))
    return named.map(id => {
      const passed = group.members.find(member => member.id === id).resting ? REASONS.resting : stuck.has(id) ? REASONS.stuck : null
      return this.store.addRead(message.id, id, { verdict: 'mentioned', ...(passed ? { state: 'passed', reason: passed } : { state: 'chosen', reason: `${message.author.name} @ 了它` }) })
    })
  }

  // Who leads the group just now.
  leadOf(group) { return group.members.find(member => member.id === group.leadId && !member.resting)?.id ?? null }

  // Whom the end of a piece of work wakes. It tells, and asks nobody: whoever leads the group reads it and says what is next. Where nobody does, or it is
  // the lead's own, one that did its part may name who goes on; whoever asked for it is only told.
  hear(group, message, work) {
    const lead = this.leadOf(group)
    if (lead && lead !== work.partnerId) return work.result?.stuck ? [] : [this.toLead(message, lead, work)]
    return work.state === 'done' ? this.name(group, message, message.mentions.filter(id => id !== work.assignedBy)) : []
  }

  toLead(message, lead, work) { return this.store.addRead(message.id, lead, { state: 'chosen', verdict: 'mentioned', reason: `「${work.title}」${work.result?.stuck ? '卡住了' : '有结果了'}` }) }

  // Whoever leads the group tells the user of what is stuck, in one message, once everybody else is through with what they were at.
  summon(groupId) {
    if (this.closed || !this.store.exists(groupId)) return
    const group = this.store.get(groupId), lead = this.leadOf(group)
    if (!lead || group.halt === 'stopped') return
    const stuck = this.store.held(groupId).filter(work => work.partnerId !== lead && work.reportId && !this.store.read(work.reportId, lead))
    if (!stuck.length || this.store.work(groupId, { states: ['pending', 'running'] }).length) return
    const awake = group.members.filter(member => !member.resting).map(member => member.id), { untellable } = this.talk(groupId)
    if (this.store.untold(groupId).some(work => work.state !== 'waiting' && awake.includes(work.partnerId) && !untellable.has(work.id))) return
    for (const read of stuck.map(work => this.toLead(this.store.message(work.reportId), lead, work))) this.emit(groupId, { type: 'read', read })
    this.kick(groupId, lead)
  }

  beginWork(work) {
    this.emit(work.groupId, { type: 'work', work })
    this.launch(work)
  }

  /** Changes a group's settings or members; whoever is no longer in it stops at once. */
  update(groupId, changes) {
    this.assertOpen()
    const group = this.store.update(groupId, changes)
    this.release(group)
    this.endWaits(group)
    this.groupChanged(groupId)
    this.look(groupId)
    this.wake(groupId)
    return group
  }

  delete(groupId) {
    this.store.delete(groupId)
    const talk = this.talks.get(groupId)
    this.talks.delete(groupId)
    if (talk) this.quit(talk)
    this.emit(groupId, { type: 'deleted', groupId })
    this.listeners.delete(groupId)
    for (const partnerId of this.store.waitingToWork()) this.takeNext(partnerId)
  }

  /** A partner was renamed, paused, brought back or deleted. */
  partnerChanged(partnerId) {
    for (const { group_id: groupId } of this.store.db.all('SELECT group_id FROM group_members WHERE partner_id = ?', partnerId)) {
      const group = this.store.get(groupId)
      this.release(group)
      this.settleResting(group)
      this.endWaits(group)
      this.groupChanged(groupId)
      this.look(groupId)
      this.wake(groupId)
    }
  }

  markWrong(groupId, messageId, partnerId, wrong) {
    if (this.store.message(messageId)?.groupId !== groupId) throw new PartnerError('not-found', '消息不存在')
    const read = this.store.markWrong(messageId, partnerId, wrong)
    this.emit(groupId, { type: 'read', read })
    return read
  }

  groupChanged(groupId) { this.emit(groupId, { type: 'group', group: this.store.get(groupId) }) }

  assertOpen() { if (this.closed) throw new PartnerError('closed', '群聊已关闭') }

  // ── what the sessions report ──

  /** @param {{ done?: number | null, total?: number | null, now?: string }} progress - the steps of the session's own list; null without one. */
  workProgress(workId, { done, total, now }) { this.changeWork(workId, { done, total, now }) }

  /** The work's turn is over until another partner of the group says the word; the group is told whom it waits for. */
  workWaiting(workId, { forId, text = '' }) {
    const work = this.store.getWork(workId)
    if (!this.canWaitFor(work, forId)) throw new PartnerError('not-member', '要等的伙伴不在群里')
    if (this.store.held(work.groupId).some(row => row.partnerId === forId)) return void this.workEnded(workId, { outcome: 'failed', stuck: 'user', text: this.stuckText(work.groupId, forId) })
    if (this.changeWork(workId, { state: 'waiting', waitingFor: forId, result: { text }, untold: true })) this.kick(work.groupId, work.partnerId)
  }

  canWaitFor(work, forId) { return forId !== work.partnerId && this.store.get(work.groupId).members.some(member => member.id === forId) }

  /**
   * @param {{ outcome: 'done' | 'failed' | 'stopped', text?: string, files?: object[], sure?: boolean, stuck?: string | null }} end - `stopped`, by the user, is not reported.
   *   `sure`: whoever did it says that it is done, and only that counts as something that came of the talk. `stuck` is why trying again is of no use
   *   (`STUCK` of context.js) until the user says something.
   */
  workEnded(workId, { outcome, text = '', files = [], sure = false, stuck = null }) {
    const { groupId, partnerId, request } = this.store.getWork(workId)
    const why = outcome !== 'failed' ? null : stuck ?? (this.failedBefore(groupId, request.continues) ? 'again' : null)
    const work = this.changeWork(workId, { state: outcome, untold: true,
      result: { text, ...(files.length ? { files } : {}), ...(outcome === 'done' && !sure && { unsure: true }), ...(outcome === 'failed' && { seq: this.store.latestSeq(groupId) }), ...(why && { stuck: why }) } })
    if (!work) return
    if (outcome === 'done' && sure) this.store.progressed(groupId)
    if (why) for (const row of this.store.work(groupId, { states: ['waiting'] })) if (row.waitingFor === partnerId) this.workEnded(row.id, { outcome: 'failed', stuck: 'user', text: this.stuckText(groupId, partnerId) })
    if (outcome !== 'stopped') this.kick(groupId, partnerId)
    this.summon(groupId)
  }

  // Tried again without a word of the user's in between.
  failedBefore(groupId, workId) {
    const before = workId ? this.store.getWork(workId) : null
    return before?.state === 'failed' && before.result?.seq >= this.store.userSeq(groupId)
  }

  stuckText(groupId, partnerId) { return `要等的「${this.store.get(groupId).members.find(member => member.id === partnerId).name}」自己也卡住了，要用户先说话` }

  // Whoever does it knows before the group is told: what it says next, here or elsewhere, fits.
  changeWork(workId, changes) {
    const work = this.store.updateWork(workId, changes)
    if (!work) return null
    if (changes.state) this.working.changed(work)
    this.emit(work.groupId, { type: 'work', work })
    if (changes.state && changes.state !== 'running') this.takeNext(work.partnerId)
    return work
  }

  // ── start and end ──

  /**
   * Takes up what a stopped app left: read but not judged is judged again, decided but not said is said, work nobody started is started, and work
   * that ran is asked after. Speaking does nothing but speak, so doing it over is safe; a session keeps its own rules for what it had not finished.
   */
  recover() {
    this.assertOpen()
    for (const { id } of this.store.db.all('SELECT id FROM groups ORDER BY created_at, id')) {
      this.store.db.transaction(() => {
        for (const read of this.store.reads(id, ['thinking', 'typing', 'later'])) this.store.moveRead(read.messageId, read.partnerId, [read.state], { state: read.state === 'thinking' ? 'unread' : 'chosen' })
      })
      this.settleResting(this.store.get(id))
      this.endWaits(this.store.get(id))
      for (const work of this.store.work(id, { states: ['pending'] })) {
        this.leftPending.add(work.id)
        this.takeNext(work.partnerId)
      }
      for (const work of this.store.work(id, { states: ['running'] })) this.catchUp(work)
      this.look(id)
      this.wake(id)
      this.summon(id)
    }
  }

  async catchUp(work) {
    try {
      const status = await this.working.inspect(work)
      if (this.closed || !this.store.exists(work.groupId)) return
      if (status === null) this.workEnded(work.id, { outcome: 'stopped' })
      else if (status.state === 'running') this.workProgress(work.id, status)
      else if (status.state === 'waiting' && this.canWaitFor(work, status.forId)) this.workWaiting(work.id, status)
      else if (status.state === 'waiting') this.workEnded(work.id, { outcome: 'failed', text: this.goneText(work.groupId, status.forId) })
      else this.workEnded(work.id, { ...status, outcome: status.state })
    } catch (error) { if (!this.closed) this.report(error, '查看群聊工作的进度失败') }
  }

  /** Ends everything under way; the database keeps where each step was, for `recover`. */
  async close() {
    if (this.closed) return
    this.closed = true
    this.stopListening()
    for (const talk of this.talks.values()) this.quit(talk)
    await Promise.all(this.running)
  }

  quit(talk) {
    this.clock.clearTimeout(talk.timer)
    talk.judging.abort(new PartnerError('closed', '群聊已关闭'))
    for (const lane of talk.lanes.values()) this.halt(lane)
  }

  // Nobody waits for these but `close`: all of them end when their signal aborts.
  track(promise, what) {
    const kept = promise.catch(error => { if (!this.closed) this.report(error, what) }).finally(() => this.running.delete(kept))
    this.running.add(kept)
  }

  talk(groupId) {
    let talk = this.talks.get(groupId)
    if (!talk) this.talks.set(groupId, talk = { lanes: new Map(), judging: new AbortController(), sending: Promise.resolve(), timer: null, reporting: new Map(), untellable: new Set() })
    return talk
  }

  release(group) {
    const answering = new Set(group.members.filter(member => !member.resting).map(member => member.id))
    for (const [partnerId, lane] of this.talks.get(group.id)?.lanes ?? []) if (!answering.has(partnerId)) this.halt(lane)
  }

  // A paused partner answers nothing it had not answered yet.
  settleResting(group) {
    for (const { id } of group.members.filter(member => member.resting)) for (const read of this.store.reads(group.id, OPEN_READS, id)) this.move(group.id, [read], { state: 'passed', reason: REASONS.resting })
  }

  // Work that waits for somebody who is no longer in the group would wait for ever: whoever does it tells the group. Whoever left cannot tell it anything.
  endWaits(group) {
    const present = new Set(group.members.map(member => member.id))
    for (const work of this.store.work(group.id, { states: ['waiting'] })) {
      if (!present.has(work.partnerId)) this.workEnded(work.id, { outcome: 'stopped' })
      else if (!present.has(work.waitingFor)) this.workEnded(work.id, { outcome: 'failed', text: this.goneText(group.id, work.waitingFor) })
    }
  }

  goneText(groupId, partnerId) {
    const { name } = this.store.authors(groupId).find(author => author.id === partnerId) ?? {}
    return name ? `要等的「${name}」已经不在群里了` : '要等的伙伴不在群里'
  }

  /** Moves the reads that are still where `reads` has them open, and says so. */
  move(groupId, reads, change, from = OPEN_READS) {
    const moved = reads.map(read => this.store.moveRead(read.messageId, read.partnerId, from, change)).filter(Boolean)
    for (const read of moved) this.emit(groupId, { type: 'read', read })
    return moved
  }

  // ── reading and judging ──

  // Lets everybody whose time has come read what they have not; `named` were called by name and read at once.
  look(groupId, named = []) {
    if (this.closed || !this.store.exists(groupId)) return
    const talk = this.talk(groupId)
    this.clock.clearTimeout(talk.timer)
    talk.timer = null
    const { waitMinutes } = this.store.get(groupId)
    const { ready, nextAt } = readable(this.store.reads(groupId, ['unread']), { waitMinutes, now: this.clock.now(), busy: id => !named.includes(id) && this.presence.busy(id) })
    if (nextAt !== null) talk.timer = this.clock.setTimeout(() => this.look(groupId), nextAt - this.clock.now())
    // Those who have the same messages to read share a request.
    for (const readers of Map.groupBy(ready.values(), reads => reads.map(read => read.messageId).join()).values()) {
      const reads = this.move(groupId, readers.flat(), { state: 'thinking' }, ['unread'])
      if (reads.length) this.track(this.decide(groupId, reads, talk.judging.signal), '群聊的接话判断失败')
    }
  }

  async decide(groupId, reads, signal) {
    const judged = [...new Set(reads.map(read => read.messageId))]
    const readers = [...new Set(reads.map(read => read.partnerId))]
    let levels = null
    try {
      const first = Math.min(...judged.map(id => this.store.message(id).seq))
      const latest = this.store.latestSeq(groupId)
      const messages = this.store.saidUpTo(groupId, latest, Math.min(WINDOW_MAX, Math.max(WINDOW, latest - first + WINDOW / 2)))
      levels = await this.within(this.timing.judgeMs, signal, limit => judge({ members: this.describe(groupId), readers, messages, judged }, this.asking(groupId, limit)))
    } catch (error) {
      if (signal.aborted) return
      // Without a judgement somebody still answers.
      this.report(error, '群聊的接话判断失败')
    }
    if (signal.aborted || !this.store.exists(groupId)) return
    const settled = this.store.db.transaction(() => {
      const open = reads.filter(read => this.store.read(read.messageId, read.partnerId)?.state === 'thinking')
      const present = readers.filter(id => open.some(read => read.partnerId === id))
      if (!present.length) return []
      const names = new Map(this.store.get(groupId).members.map(member => [member.id, member.name]))
      const order = this.store.turnOrder(groupId).filter(id => present.includes(id))
      const chosen = levels ? speakers(levels, order) : [this.store.lastSpeaker(groupId, present)]
      const decision = id => {
        if (!levels) return chosen.includes(id) ? { state: 'chosen', verdict: 'fallback', reason: REASONS.fallback } : { state: 'passed', reason: `没有判断出结果，这次由${names.get(chosen[0])}回答` }
        const { level, reason } = levels.get(id)
        if (chosen.includes(id)) return { state: 'chosen', verdict: level, reason: reason || REASONS.turn }
        return { state: 'passed', verdict: level, reason: level === 'could' ? `大家都能答，这次让${names.get(chosen[0])}说` : reason }
      }
      return open.map(read => this.store.moveRead(read.messageId, read.partnerId, ['thinking'], decision(read.partnerId)))
    })
    for (const read of settled) this.emit(groupId, { type: 'read', read })
    for (const partnerId of readers) this.kick(groupId, partnerId)
  }

  // The members as the judgement knows them: what they do, then who they are.
  describe(groupId) {
    const { registry } = this.store
    return this.store.get(groupId).members.map(({ id, name }) => {
      const soul = registry.home(id).readSoul().trim()
      return { id, name, role: roleOf(registry.get(id)), persona: soul === DEFAULT_SOUL.trim() ? '' : soul }
    })
  }

  // One request of the judging model at a time in line, each with its own time to answer.
  asking(groupId, signal) {
    return {
      signal,
      failed: error => this.report(error, '群聊的判断模型没有回应'),
      complete: async request => {
        const slot = await this.limiter.acquire({ account: this.judging.account(groupId), priority: 'judge', signal })
        try {
          const text = await this.within(this.timing.requestMs, signal, limit => this.judging.complete({ groupId, ...request, signal: limit }))
          if (text === null) throw new PartnerError('judge-timeout', '判断模型没有及时回应')
          return text
        } catch (error) {
          const { waits, retryAfterMs } = failureOf(error, this.clock.now())
          if (waits) slot.limited(retryAfterMs)
          throw error
        } finally { slot.release() }
      },
    }
  }

  /** What `run` resolves to, or null once `ms` are over; ends at once when `signal` aborts, whether or not `run` heeds it. */
  async within(ms, signal, run) {
    const limit = new AbortController()
    const timer = this.clock.setTimeout(() => limit.abort(new PartnerError('timeout', '没有及时回应')), ms)
    const both = AbortSignal.any([signal, limit.signal])
    try { return await heeding(both, () => run(both)) } catch (error) {
      if (limit.signal.aborted && !signal.aborted) return null
      throw error
    } finally { this.clock.clearTimeout(timer) }
  }

  // ── speaking ──

  /** Everybody who has something to say. */
  wake(groupId) {
    if (!this.store.exists(groupId)) return
    for (const id of new Set([...this.store.reads(groupId, DECIDED), ...this.store.untold(groupId)].map(row => row.partnerId))) this.kick(groupId, id)
  }

  /** Whether a partner has something to say in a group just now. */
  speaking(groupId) { return (this.talks.get(groupId)?.lanes.size ?? 0) > 0 }

  // A partner says one thing at a time in a group; what comes meanwhile is answered together after it.
  kick(groupId, partnerId) {
    if (this.closed || !this.store.exists(groupId)) return
    const talk = this.talk(groupId)
    const busy = talk.lanes.get(partnerId)
    if (busy) { busy.again = true; return }
    const lane = { controller: new AbortController(), again: false }
    talk.lanes.set(partnerId, lane)
    this.track(this.speak(groupId, partnerId, talk, lane.controller.signal).finally(() => {
      talk.lanes.delete(partnerId)
      this.showReport(groupId, partnerId, talk, null)
      if (lane.again) this.kick(groupId, partnerId)
    }), '群聊的回复失败')
  }

  async speak(groupId, partnerId, talk, signal) {
    while (!signal.aborted) {
      // It is still reading: what it makes of that goes into the same answer, and `decide` comes back here.
      if (this.store.reads(groupId, ['thinking'], partnerId).length) return
      const turn = this.nextTurn(groupId, partnerId, talk)
      if (!turn) return
      const draft = await this.think(groupId, partnerId, talk, signal, turn)
      if (!draft) continue
      // One after another: whoever is ready first speaks first, and the next one has read it.
      const sent = talk.sending.then(() => signal.aborted ? undefined : this.deliver(groupId, partnerId, talk, signal, draft))
      talk.sending = sent.catch(() => {})
      try { await heeding(signal, () => sent) } catch (error) {
        if (signal.aborted) return
        this.giveUp(groupId, partnerId, talk, draft.turn, error)
      }
    }
  }

  // What the partner says next: an answer to everything it decided to answer, else how its work went.
  nextTurn(groupId, partnerId, talk) {
    if (!this.store.exists(groupId)) return null
    const group = this.store.get(groupId)
    if (!group.members.some(member => member.id === partnerId && !member.resting)) return null
    const goesOn = this.goesOn(group), halted = group.halt === 'stopped'
    const reads = this.store.reads(groupId, DECIDED, partnerId)
    const untold = this.store.untold(groupId, partnerId).filter(work => !talk.untellable.has(work.id))
    // That work is stuck gets told, however long the partners talked already.
    const free = reads.filter(read => goesOn || !byPartner(read.message) || !halted && this.store.toldIn(read.messageId)?.result?.stuck)
    if (free.length) return { kind: 'answer', reads: free, work: null, stopping: free.some(read => !byPartner(read.message) && this.stops(group, read)) }
    const work = halted ? null : untold.find(row => goesOn || !chainedWork(row) || row.result?.stuck)
    if (work) return { kind: work.state === 'waiting' ? 'waiting' : 'report', reads: [], work }
    if (reads.length || untold.length) this.askUser(group)
    return null
  }

  // Whether a message to answer is the one that had everybody, or the partner it names, stop.
  stops(group, { message }) { return asksToStop(message.content.text ?? '') && (group.halt === 'stopped' || message.mentions.length > 0) }

  // Whether the partners may still say things on one another's word (invariant 8).
  goesOn(group) { return group.halt === null && this.store.chainLength(group.id) < CHAIN_MAX }

  askUser(group) {
    if (group.halt !== null) return
    this.store.setHalt(group.id, 'asking')
    this.groupChanged(group.id)
  }

  // Has the quick model write what the turn says; null when there is nothing to say any more.
  async think(groupId, partnerId, talk, signal, turn) {
    const since = this.clock.now()
    const show = state => {
      if (signal.aborted) return
      if (turn.kind === 'answer') turn.reads = this.move(groupId, turn.reads, { state }, DECIDED).map(read => ({ ...read, message: this.store.message(read.messageId) }))
      else this.showReport(groupId, partnerId, talk, { workId: turn.work.id, state })
    }
    for (let failures = 0; ;) {
      let slot = null
      let asked = false
      try {
        const first = turn.reads.some(read => read.verdict === 'mentioned')
        slot = await this.limiter.acquire({ account: this.voice.account(partnerId), lane: groupId, limit: this.store.get(groupId).maxSpeakers, priority: first ? 'first' : 'normal', since, signal, onLater: () => show('later') })
        signal.throwIfAborted()
        // Waiting took time: more may have come to answer, and what there was may be settled.
        const now = this.nextTurn(groupId, partnerId, talk)
        if (now?.kind !== turn.kind || now.work?.id !== turn.work?.id) return null
        Object.assign(turn, now)
        show('typing')
        const upTo = this.store.latestSeq(groupId)
        asked = true
        const draft = await this.ask(groupId, partnerId, talk, signal, turn, slot, upTo, show)
        signal.throwIfAborted()
        return { ...draft, turn }
      } catch (error) {
        if (signal.aborted || !this.store.exists(groupId)) return null
        const { waits, retryAfterMs, final } = failureOf(error, this.clock.now())
        if (waits) {
          slot?.limited(retryAfterMs)
          show('later')
          continue
        }
        failures += 1
        this.report(error, '群聊的回复失败')
        if (!final && failures < TRIES) continue
        this.giveUp(groupId, partnerId, talk, turn, error)
        return null
      } finally { slot?.release({ unused: !asked }) }
    }
  }

  async ask(groupId, partnerId, talk, signal, turn, slot, upTo, show) {
    const silence = new AbortController()
    let timer = null
    const alive = () => {
      this.clock.clearTimeout(timer)
      timer = this.clock.setTimeout(() => silence.abort(new PartnerError('voice-timeout', '模型没有响应')), this.timing.silenceMs)
    }
    const both = AbortSignal.any([signal, silence.signal])
    const group = this.store.get(groupId)
    const about = { purpose: this.store.purpose(groupId), finished: this.store.finished(groupId, partnerId) }
    let over = false
    const during = run => value => { if (!over && !both.aborted) run(value) }
    alive()
    try {
      const draft = await heeding(both, () => this.voice.speak({
        kind: turn.kind, groupId, partnerId, group, ...about, messages: this.store.saidUpTo(groupId, upTo, WINDOW),
        inputs: turn.reads.map(read => sourcedInput(read.message)), work: turn.work, stopping: Boolean(turn.stopping), results: turn.reads.map(read => this.store.toldIn(read.messageId)).filter(Boolean),
        openWork: this.store.work(groupId, { states: OPEN_WORK, partnerId }), held: this.store.held(groupId).filter(work => work.partnerId === partnerId).map(work => work.id),
        continued: this.takenUp(groupId, partnerId, turn.reads).map(work => work.id), signal: both, alive: during(alive),
        limited: during(retryAfterMs => { this.clock.clearTimeout(timer); slot.limited(retryAfterMs); show('later') }),
        resumed: during(() => { alive(); slot.resumed(); show('typing') }),
      }))
      return { text: '', ...draft }
    } finally {
      over = true
      this.clock.clearTimeout(timer)
    }
  }

  // The model has no answer to give, and the group is not left guessing: a report goes out in the host's words.
  giveUp(groupId, partnerId, talk, turn, error) {
    if (!this.store.exists(groupId)) return
    if (turn.kind === 'answer') {
      this.move(groupId, turn.reads, { state: 'failed', reason: failureOf(error, this.clock.now()).words }, DECIDED)
      return
    }
    this.showReport(groupId, partnerId, talk, null)
    // A file that cannot be sent must not keep the words back.
    for (const files of [undefined, []]) {
      try { return void this.post(groupId, partnerId, { text: '', files, turn }) } catch (failure) { this.report(failure, '群聊的工作结果没有发出去') }
    }
    // Tried again after a restart, not over and over now.
    talk.untellable.add(turn.work.id)
  }

  showReport(groupId, partnerId, talk, reporting) {
    if (reporting) talk.reporting.set(partnerId, { partnerId, ...reporting })
    else if (!talk.reporting.delete(partnerId)) return
    this.emit(groupId, { type: 'reporting', partnerId, reporting: talk.reporting.get(partnerId) ?? null })
  }

  async deliver(groupId, partnerId, talk, signal, draft) {
    const { turn } = draft
    if (turn.kind !== 'answer') {
      this.showReport(groupId, partnerId, talk, null)
      this.post(groupId, partnerId, draft)
      return
    }
    // Nobody begins on something without a word.
    if (!draft.text.trim() && draft.work) draft.text = draft.work.title?.trim() ? `我来做「${draft.work.title.trim()}」` : '我来做'
    if (!draft.text.trim() && !draft.images?.length && !draft.files?.length) {
      this.move(groupId, turn.reads, { state: 'passed', reason: draft.reason || REASONS.silent }, DECIDED)
      return
    }
    // Whoever was asked by name answers, whatever the others said.
    if (!turn.reads.some(read => ['mentioned', 'appointed'].includes(read.verdict))) {
      const taken = await this.within(this.timing.recheckMs, signal, limit => this.saidAlready(groupId, partnerId, limit, draft)).catch(error => {
        signal.throwIfAborted()
        this.report(error, '群聊的发出前重读失败')
      })
      if (taken) {
        this.move(groupId, turn.reads, { state: 'withdrawn', reason: taken.reason || '想说的别人已经说了' }, DECIDED)
        return
      }
    }
    if (!signal.aborted) this.post(groupId, partnerId, draft)
  }

  // Reads what the others said since the messages it answers, again while more comes; the verdict to say nothing, or null. Unclear answers let it speak.
  async saidAlready(groupId, partnerId, signal, { text, turn }) {
    let seen = turn.reads.at(-1).message.seq
    for (let round = 0; round < RECHECKS; round += 1) {
      const said = this.store.saidAfter(groupId, seen).filter(message => message.author.id !== partnerId)
      if (!said.length) return null
      seen = said.at(-1).seq
      const members = this.describe(groupId)
      const verdict = await recheck({ member: members.find(row => row.id === partnerId), members, messages: this.store.saidUpTo(groupId, seen, WINDOW), draft: text }, this.asking(groupId, signal))
      if (verdict?.level === 'drop') return verdict
    }
    return null
  }

  // Says it. Everything that follows from it is written with it; what needs a model or a session starts after.
  post(groupId, partnerId, draft) {
    const { turn, work: begins = null } = draft
    const outcome = this.store.db.transaction(() => {
      if (!this.store.exists(groupId)) return null
      const group = this.store.get(groupId)
      if (!group.members.some(member => member.id === partnerId && !member.resting)) return null
      const reads = turn.reads.filter(read => DECIDED.includes(this.store.read(read.messageId, partnerId)?.state))
      if (turn.kind === 'answer' && !reads.length) return null
      // Work that went on meanwhile has another end to tell.
      if (turn.work && !this.store.untold(groupId, partnerId).some(work => work.id === turn.work.id && work.state === turn.work.state)) return null
      const last = reads.at(-1)?.message
      const chained = turn.kind === 'answer' ? reads.every(read => byPartner(read.message)) : chainedWork(turn.work)
      const urgent = turn.kind === 'answer' ? reads.some(read => this.store.toldIn(read.messageId)?.result?.stuck) : turn.work.result?.stuck
      if (group.halt === 'stopped' ? chained || turn.kind !== 'answer' : chained && !urgent && !this.goesOn(group)) return { held: reads.map(read => this.store.moveRead(read.messageId, partnerId, DECIDED, { state: 'chosen' })) }
      const late = reads.filter(read => read.late).map(read => read.messageId)
      const { message } = this.store.append(groupId, {
        clientId: turn.kind === 'answer' ? `answer:${partnerId}:${last.id}` : `${turn.kind}:${turn.work.id}:${turn.work.updatedAt}`, authorId: partnerId,
        text: [...(turn.kind === 'answer' ? draft.text : reportText(turn.work, draft.text, group))].slice(0, SPOKEN_MAX).join(''), images: draft.images, files: draft.files ?? (turn.kind === 'answer' ? [] : turn.work.result?.files),
        answersId: last?.id ?? null, quoteId: late.includes(draft.quoteId) ? draft.quoteId : late.at(-1) ?? null, chained,
      })
      const settled = reads.map(read => this.store.moveRead(read.messageId, partnerId, DECIDED, { state: 'done' }))
      const told = turn.kind === 'answer' ? null : this.store.setReported(turn.work.id, message.id)
      if (told) this.working.reported(told)
      // That it begins on what somebody asked for is no question to them.
      const askers = begins ? reads.map(read => read.message.author.id) : []
      const woken = turn.stopping ? [] : turn.kind === 'report' ? this.hear(group, message, turn.work) : this.name(group, message, message.mentions.filter(id => !askers.includes(id)))
      const begun = this.handOver(groupId, partnerId, { message, reads, last, chained, askedBy: turn.kind === 'report' ? turn.work.assignedBy : null, begins: turn.stopping ? null : begins })
      return { message, settled, woken, told, begun }
    })
    if (!outcome) return
    if (outcome.held) {
      for (const read of outcome.held) this.emit(groupId, { type: 'read', read })
      return
    }
    const { message, settled, woken, told, begun } = outcome
    this.emit(groupId, { type: 'message', message })
    for (const read of [...settled, ...woken]) this.emit(groupId, { type: 'read', read })
    for (const work of [told, ...begun].filter(Boolean)) this.emit(groupId, { type: 'work', work })
    for (const work of begun) this.launch(work)
    this.look(groupId, message.mentions)
    for (const { partnerId: id, state } of woken) if (state === 'chosen') this.kick(groupId, id)
    this.summon(groupId)
  }

  // The work a message begins, and the work that waited for it: written as pending, for `launch`.
  handOver(groupId, partnerId, { message, reads, last, chained, askedBy, begins }) {
    const begun = []
    const again = (work, messageIds, brief) => begun.push(this.store.updateWork(work.id, { state: 'pending', untold: true, request: { ...work.request, handed: { messageIds, brief } } }))
    const waiting = this.store.work(groupId, { states: ['waiting'] })
    const starts = begins && !begins.continues
    // Whoever is only now beginning on it has nothing to hand over yet.
    for (const work of starts ? [] : waiting.filter(row => row.waitingFor === partnerId && (row.partnerId === askedBy || message.mentions.includes(row.partnerId)))) again(work, [message.id], '')
    const messageIds = reads.map(read => read.messageId)
    const own = begins?.continues && waiting.find(row => row.id === begins.continues && row.partnerId === partnerId)
    if (own) again(own, messageIds, begins.brief ?? '')
    // The host took its work up again for these messages; it does not begin the same twice.
    else if (begins && last && !this.takenUp(groupId, partnerId, reads).length && !this.store.held(groupId).some(work => work.id === begins.continues)) {
      const before = begins.continues ? this.store.finished(groupId, partnerId).find(work => work.id === begins.continues) : null
      const projectId = before ? before.request.projectId : begins.projectId, title = before?.title ?? (begins.title?.trim() || last.content.text || '新的工作')
      if (!this.store.underWay(groupId, partnerId, title)) begun.push(this.store.addWork({ groupId, partnerId, messageId: message.id, assignedBy: chained ? last.author.id : null, title, sessionId: before?.sessionId ?? null,
        request: { brief: begins.brief ?? '', messageIds, ...(projectId && { projectId }), ...(before && { continues: before.id }) } }))
    }
    return begun
  }

  // The partner's work that one of these messages was handed to.
  takenUp(groupId, partnerId, reads) {
    return this.store.work(groupId, { partnerId }).filter(work => reads.some(read => work.request.handed?.messageIds.includes(read.messageId)))
  }

  // ── work ──

  /**
   * Work of a partner waits as `pending` while it is at another piece, of whatever group: all of it is done among the same files.
   * Its own chat and its talk go on beside.
   */
  async launch(work) {
    const { partnerId } = work
    if (this.starting.has(partnerId) || this.store.atWork(partnerId)) return
    this.starting.add(partnerId)
    try { await this.begin(work) } finally {
      this.starting.delete(partnerId)
      this.takeNext(partnerId)
    }
    // A session may have got it just before the app stopped, and stopped with it.
    if (this.leftPending.delete(work.id) && !this.closed && this.store.exists(work.groupId)) {
      const now = this.store.getWork(work.id)
      if (now.state === 'running') await this.catchUp(now)
    }
  }

  // Not within what is being written just now.
  takeNext(partnerId) {
    queueMicrotask(() => {
      const next = this.closed ? null : this.store.nextWork(partnerId)
      if (next) this.launch(next).catch(error => { if (!this.closed) this.report(error, '接着做群聊工作失败') })
    })
  }

  // Starts pending work, or hands work that waited the messages it waited for. Not finished when the app closes, it is done again by `recover`.
  async begin(work) {
    const { id: workId, groupId, partnerId, sessionId, title, assignedBy, request } = work
    const { handed, continues } = request
    const { brief, messageIds } = handed ?? request
    try {
      const inputs = messageIds.map(id => sourcedInput(this.store.message(id)))
      if (handed) await this.working.resume({ workId, sessionId, groupId, partnerId, brief, inputs })
      const started = handed ? { sessionId } : await this.working.start({ workId, groupId, partnerId, projectId: this.placeOf(groupId, request.projectId), title, brief, assignedBy, inputs, ...(continues && { sessionId }) })
      if (!this.closed && this.store.exists(groupId)) this.workStarted(workId, started.sessionId)
    } catch (error) {
      if (this.closed || !this.store.exists(groupId)) return
      this.report(error, '群聊交办的工作没有开始')
      this.workEnded(workId, { outcome: 'failed', text: failureOf(error, this.clock.now()).words })
    }
  }

  // The group's projects may have changed since the partner chose one of them.
  placeOf(groupId, chosen) {
    const { projectIds } = this.store.get(groupId)
    return projectIds.includes(chosen) ? chosen : projectIds.length === 1 ? projectIds[0] : null
  }

  workStarted(workId, sessionId) {
    const { state, groupId } = this.store.getWork(workId)
    // It may have ended before its start was confirmed.
    if (this.changeWork(workId, { sessionId, ...(state === 'pending' ? { state: 'running' } : {}) })) return
    const kept = this.store.keepSession(workId, sessionId)
    this.working.changed(kept)
    this.emit(groupId, { type: 'work', work: kept })
  }
}

// Work another partner asked for goes back to it, and counts among what they say on one another's word.
const chainedWork = work => work.assignedBy !== null || work.state === 'waiting'

/** What `run` resolves to, or the signal's reason as soon as it aborts. */
async function heeding(signal, run) {
  signal.throwIfAborted()
  let stop
  const stopped = new Promise((_, reject) => { signal.addEventListener('abort', stop = () => reject(signal.reason), { once: true }) })
  try { return await Promise.race([run(), stopped]) } finally { signal.removeEventListener('abort', stop) }
}

// A report says how it went even when the model said nothing. Work that waits names whom it waits for, whether or not the model did.
function reportText(work, spoken, group) {
  const { state, title, waitingFor, result } = work
  const to = state === 'waiting' && group.members.find(member => member.id === waitingFor)
  const about = shortened(result?.text ?? '', RESULT_MAX)
  const text = spoken.trim() || [{ waiting: `「${title}」在等你`, done: `「${title}」${result?.unsure ? '停下来了' : '做完了'}`, failed: `「${title}」${result?.stuck ? '卡住了' : '没有做成'}` }[state], about].filter(Boolean).join('：')
  return to && !mentionsIn(text, [to]).length ? `@${to.name} ${text}` : text
}
