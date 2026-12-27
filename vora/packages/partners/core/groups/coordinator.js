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
import { randomUUID } from 'node:crypto'
import { failureOf } from '../engine/failure.js'
import { shortened } from '../engine/suggestion.js'
import { DEFAULT_SOUL } from '../partners/home.js'
import { RETURNS_MAX } from '../board/limits.js'
import { PartnerError } from '../partners/errors.js'
import { OPEN_READS, READ_STATES } from '../partners/schema.js'
import { mentionsIn } from './content.js'
import { roleOf, sourcedInput } from './context.js'
import { assertGroupPorts } from './interface.js'
import { judge, recheck, speakers } from './judge.js'
import { AccountLimiter, systemClock } from './limiter.js'
import { readable, whoReadsNow } from './reading.js'

// Without a word of the user's, this many messages on one another's say end in asking the user. In a group with a goal
// only those count that nothing came of: work that begins, ends or comes back starts the count again.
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
  silent: '看完觉得不用回', over: '全部做完了，由它写结论', answered: '你回答了它问的', fallback: '没有判断出结果，由最近说过话的来答',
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
   * @param {(message: import('./store.js').GroupMessage) => object[]} [begin] - work the message begins whatever anybody makes of it, written with it.
   * @returns {import('./store.js').GroupMessage}
   */
  send(groupId, { clientId, text, images, files, quoteId = null }, begin = () => []) {
    this.assertOpen()
    const { message, duplicate, reads = [], went = false, begun = [] } = this.store.db.transaction(() => {
      const kept = this.store.append(groupId, { clientId, text, images, files, quoteId })
      if (kept.duplicate) return kept
      const group = this.store.get(groupId)
      // The user is back in the talk: what waited for that goes on.
      if (group.halt) this.store.setHalt(groupId, null)
      return { ...kept, went: group.halt !== null, reads: this.deal(group, kept.message), begun: begin(kept.message) }
    })
    if (duplicate) return message
    this.emit(groupId, { type: 'message', message })
    if (went || begun.length) this.groupChanged(groupId)
    for (const read of reads) this.emit(groupId, { type: 'read', read })
    for (const work of begun) this.beginWork(work)
    this.look(groupId, message.mentions)
    this.wake(groupId)
    return message
  }

  // Who reads a message of the user's, and when.
  deal(group, message) {
    const add = (id, read) => this.store.addRead(message.id, id, read)
    const awake = group.members.filter(member => !member.resting).map(member => member.id)
    const named = message.mentions.length ? message.mentions : group.answers === 'one' ? [group.answererId] : null
    // Whoever asked the user something hears the answer, whomever it names.
    const asked = this.store.lastQuestion(group.id)
    const waited = asked?.answeredSeq === message.seq && awake.includes(asked.message.author.id) && !named?.includes(asked.message.author.id) ? asked.message.author.id : null
    const heard = waited ? [add(waited, { state: 'chosen', verdict: 'mentioned', reason: REASONS.answered })] : []
    if (named) {
      const verdict = message.mentions.length ? 'mentioned' : 'appointed'
      return [...heard, ...named.map(id => add(id, awake.includes(id) ? { state: 'chosen', verdict, reason: REASONS[verdict] } : { state: 'passed', verdict, reason: REASONS.resting }))]
    }
    if (group.answers !== 'all') return heard
    const { now, later } = whoReadsNow({ readers: awake.filter(id => id !== waited), busy: id => this.presence.busy(id), waitMinutes: group.waitMinutes, order: this.store.turnOrder(group.id) })
    return [...heard, ...now.map(id => add(id, { state: 'unread' })), ...later.map(id => add(id, { state: 'unread', late: true }))]
  }

  /** Stops whoever is thinking, waiting or writing in the group. Work goes on in its sessions. */
  stop(groupId) {
    const group = this.store.get(groupId)
    const talk = this.talk(groupId)
    const { reads, note } = this.store.db.transaction(() => {
      const open = this.store.reads(groupId, ['thinking', ...DECIDED])
      const moved = open.map(read => this.store.moveRead(read.messageId, read.partnerId, [read.state], { state: 'passed', reason: REASONS.stopped }))
      if (group.halt !== 'asking') return { reads: moved }
      this.store.setHalt(groupId, 'stopped')
      return { reads: moved, note: this.store.append(groupId, { clientId: `stopped:${this.store.latestSeq(groupId)}`, note: 'stopped' }).message }
    })
    talk.judging.abort(new PartnerError('stopped', REASONS.stopped))
    talk.judging = new AbortController()
    for (const lane of talk.lanes.values()) this.halt(lane)
    for (const read of reads) this.emit(groupId, { type: 'read', read })
    if (note) {
      this.emit(groupId, { type: 'message', message: note })
      this.groupChanged(groupId)
    }
  }

  halt(lane) {
    lane.again = false
    lane.controller.abort(new PartnerError('stopped', REASONS.stopped))
  }

  /** The user lets the partners talk on; the count begins again. */
  carryOn(groupId) {
    this.assertOpen()
    if (this.store.get(groupId).halt === null) return
    const begun = this.store.db.transaction(() => {
      this.store.setHalt(groupId, null, { anew: true })
      return this.stuckAgain(groupId)
    })
    this.groupChanged(groupId)
    for (const work of begun) this.beginWork(work)
    this.wake(groupId)
  }

  // What came back too often is done over after all, from where it came back last.
  stuckAgain(groupId) {
    const whole = this.store.board.ofGroup(groupId)
    const begun = []
    // What was done in one go is done over in one.
    for (const { id } of whole ? this.store.board.stuck(whole.id) : []) if (this.store.board.get(id).returns >= RETURNS_MAX) begun.push(this.overAgain(groupId, this.store.board.get(id)))
    return begun.filter(Boolean)
  }

  overAgain(groupId, task) {
    const run = this.store.lastRun(task.id)
    const message = this.store.lastWordTo(groupId, run.partnerId, run.reportId) ?? this.store.message(run.messageId)
    return this.goBack({ tasks: this.store.unfinishedWith(task, run), run, message, messageIds: [message.id], brief: '', by: message.author.id ?? null, count: 'anew' })
  }

  // ── what the user decides on the board (board/board.js) ──

  /** One task that came back too often is done over after all; the others wait on. */
  letGoOn(groupId, task) {
    this.assertOpen()
    const work = this.store.db.transaction(() => {
      if (this.store.get(groupId).halt === 'asking') this.store.setHalt(groupId, null, { anew: true })
      const begun = this.overAgain(groupId, task)
      if (!begun) throw new PartnerError('partner-unavailable', '做这件的伙伴不在群里或已暂停')
      return begun
    })
    this.groupChanged(groupId)
    this.beginWork(work)
    this.wake(groupId)
  }

  /**
   * The user hands a task to a member in the group, in words everybody reads. It begins with the message, in the session it was done in before.
   * @param {string} groupId
   * @param {{ task: import('../board/store.js').BoardRow, partnerId: string, text: string }} what
   */
  assign(groupId, { task, partnerId, text }) {
    const member = this.store.get(groupId).members.find(row => row.id === partnerId)
    if (!member) throw new PartnerError('not-member', '这位伙伴不在群里')
    if (member.resting) throw new PartnerError('partner-unavailable', '伙伴已暂停，恢复后再交给 TA')
    const run = this.store.lastRun(task.id)
    return this.send(groupId, { clientId: randomUUID(), text: naming(text, [member]) }, message => [run?.partnerId === partnerId
      ? this.goBack({ tasks: this.store.unfinishedWith(task, run), run, message, messageIds: [message.id], brief: '', by: null, count: 'anew' })
      : this.store.addWork({ groupId, partnerId, messageId: message.id, assignedBy: task.assignedBy, title: task.title, taskIds: [task.id], request: { brief: task.goal, messageIds: [message.id], given: true, ...(task.projectId && { projectId: task.projectId }) } })])
  }

  /** The user says something to whoever leads the group. */
  tellLead(groupId, partnerId, text) {
    const group = this.store.get(groupId)
    return this.send(groupId, { clientId: randomUUID(), text: naming(text, group.members.filter(member => member.id === partnerId)) })
  }

  /** A part was closed from outside the group. With the last one done, the lead is to say what came of it all. */
  partClosed(groupId, messageId) {
    for (const read of this.callLead(groupId, messageId)) this.emit(groupId, { type: 'read', read })
    this.groupChanged(groupId)
    this.wake(groupId)
  }

  // Has the lead read a message once more, or for the first time, when nothing is left to do and nobody concluded.
  callLead(groupId, messageId) {
    const purpose = this.store.purpose(groupId)
    const lead = purpose?.leadId && this.store.get(groupId).members.find(member => member.id === purpose.leadId && !member.resting)
    if (!lead || !messageId || !this.concludes(groupId)) return []
    const change = { state: 'chosen', verdict: 'mentioned', reason: REASONS.over }
    return [this.store.read(messageId, lead.id) ? this.store.moveRead(messageId, lead.id, READ_STATES, change) : this.store.addRead(messageId, lead.id, change)]
  }

  // Whether every part is done and only the conclusion is missing.
  concludes(groupId) {
    const whole = this.store.board.ofGroup(groupId)
    if (!whole || whole.closed !== null || whole.deliveredAt !== null) return false
    const { done, total } = this.store.board.progress(whole.id)
    return total > 0 && done === total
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
   *   projectId?: string | null, sessionId?: string | null, taskId?: string | null }} what - `groupId` adds to that group; `own` is what the partner does itself; `sessionId`: where the user asked for it; `taskId`: the task of the board it is,
   *   whose own words of what is wanted stay.
   * @returns {{ group: import('./store.js').Group, announce: () => void }} call `announce` once what this belongs to is written.
   */
  openFor({ partnerId, groupId = null, name = '', goal = '', members, own = '', said = [], projectId = null, sessionId = null, taskId = null }) {
    this.assertOpen()
    const { store } = this
    const { id, messages, reads, work } = store.db.transaction(() => {
      const known = groupId && store.get(groupId).members.map(member => member.id)
      if (known && !known.includes(partnerId)) throw new PartnerError('not-member', '你已经不在这个群里')
      const fresh = members.filter(member => member.id !== partnerId && !known?.includes(member.id))
      const { id: at } = known ? store.update(groupId, { members: [...known, ...fresh.map(member => member.id)] })
        : store.create({ name, members: [partnerId, ...fresh.map(member => member.id)], projectIds: projectId ? [projectId] : [] })
      const matter = known ? null : store.board.find(taskId)
      if (matter && matter.closed === null && matter.groupId === null) store.board.update(taskId, { groupId: at, ...(matter.goal ? {} : { goal }), ...(matter.projectId === null && projectId && { projectId }) })
      else if (!known) store.board.add({ title: name, goal, ownerId: partnerId, groupId: at, projectId, sessionId })
      const wanted = store.get(at).goal?.text || goal
      const group = store.get(at)
      const face = memberId => ({ id: memberId, name: group.members.find(member => member.id === memberId).name })
      const append = message => store.append(at, { clientId: `opened:${store.latestSeq(at) + 1}`, ...message }).message
      const rows = [append({ note: { kind: 'opened', by: face(partnerId), members: fresh.map(member => face(member.id)) } })]
      if (said.length) rows.push(append({ note: { kind: 'brief', said } }))
      const text = [known ? '' : `完成标准：${wanted}`, [...fresh.map(member => `@${face(member.id).name} ${member.duty}`), own && `我来做：${own}`].filter(Boolean).join('\n\n')].filter(Boolean).join('\n\n')
      const first = append({ authorId: partnerId, text })
      return {
        id: at, messages: [...rows, first], reads: this.name(group, first),
        work: own ? store.addWork({ groupId: at, partnerId, messageId: first.id, assignedBy: null, own: true, title: shortened(own, OWN_TITLE), request: { brief: own, messageIds: [first.id] } }) : null,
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

  // Whoever a partner's message names is to answer it.
  name(group, message) {
    return message.mentions.map(id => this.store.addRead(message.id, id, group.members.find(member => member.id === id).resting
      ? { state: 'passed', verdict: 'mentioned', reason: REASONS.resting } : { state: 'chosen', verdict: 'mentioned', reason: `${message.author.name} @ 了它` }))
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
    if (this.changeWork(workId, { state: 'waiting', waitingFor: forId, result: { text }, untold: true })) this.kick(work.groupId, work.partnerId)
  }

  canWaitFor(work, forId) { return forId !== work.partnerId && this.store.get(work.groupId).members.some(member => member.id === forId) }

  /** @param {{ outcome: 'done' | 'failed' | 'stopped', text?: string, files?: object[] }} end - `stopped`, by the user, is not reported. */
  workEnded(workId, { outcome, text = '', files = [] }) {
    const work = this.changeWork(workId, { state: outcome, result: { text, ...(files.length ? { files } : {}) }, untold: true })
    if (work && outcome === 'done') this.store.progressed(work.groupId)
    if (work && outcome !== 'stopped') this.kick(work.groupId, work.partnerId)
  }

  changeWork(workId, changes) {
    const work = this.store.updateWork(workId, changes)
    if (work) this.emit(work.groupId, { type: 'work', work })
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
      // A session may have got it just before the app stopped, and stopped with it.
      for (const work of this.store.work(id, { states: ['pending'] })) this.launch(work).then(() => {
        const now = !this.closed && this.store.exists(id) && this.store.getWork(work.id)
        if (now?.state === 'running') return this.catchUp(now)
      }).catch(error => { if (!this.closed) this.report(error, '接着做群聊工作失败') })
      for (const work of this.store.work(id, { states: ['running'] })) this.catchUp(work)
      this.look(id)
      this.wake(id)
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
    const goesOn = this.goesOn(group)
    const reads = this.store.reads(groupId, DECIDED, partnerId)
    const untold = this.store.untold(groupId, partnerId).filter(work => !talk.untellable.has(work.id))
    const free = reads.filter(read => goesOn || !byPartner(read.message))
    if (free.length) return { kind: 'answer', reads: free, work: null }
    const work = untold.find(row => goesOn || !chainedWork(row))
    if (work) return { kind: work.state === 'waiting' ? 'waiting' : 'report', reads: [], work }
    if (reads.length || untold.length) this.askUser(group)
    return null
  }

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

  // What a partner put to the user: still open, or answered by what it reads now.
  asked(groupId, partnerId, turn) {
    const asked = this.store.lastQuestion(groupId)
    if (asked?.message.author.id !== partnerId) return null
    const answered = turn.reads.some(read => read.message.seq === asked.answeredSeq)
    return answered || asked.answeredSeq === null ? { text: asked.question, answered } : null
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
    const parts = group.goal && { purpose: this.store.purpose(groupId), finished: this.store.finished(groupId, partnerId), review: this.store.toReview(groupId, partnerId), faults: this.store.openFaults(groupId), question: this.asked(groupId, partnerId, turn) }
    let over = false
    const during = run => value => { if (!over && !both.aborted) run(value) }
    alive()
    try {
      const draft = await heeding(both, () => this.voice.speak({
        kind: turn.kind, groupId, partnerId, group, ...parts, messages: this.store.saidUpTo(groupId, upTo, WINDOW),
        inputs: turn.reads.map(read => sourcedInput(read.message)), work: turn.work, openWork: this.store.work(groupId, { states: ['pending', 'running', 'waiting'], partnerId }),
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
    // What is wrong is said where whoever does it over can read it.
    if (!draft.text.trim() && draft.reviews?.some(review => !review.passed)) draft.text = draft.reviews.map(review => review.problem).filter(Boolean).join('\n') || '还没好'
    if (!draft.text.trim() && draft.concluded) draft.text = draft.concluded
    if (!draft.text.trim() && draft.asks) draft.text = draft.asks.question
    if (!draft.text.trim() && !draft.images?.length && !draft.files?.length) {
      this.move(groupId, turn.reads, { state: 'passed', reason: draft.reason || REASONS.silent }, DECIDED)
      this.lookedAt(groupId, partnerId, draft)
      return
    }
    // Whoever was asked by name answers, whatever the others said; so does whoever looked at what another did.
    if (!draft.reviews?.length && !draft.concluded && !draft.asks && !turn.reads.some(read => ['mentioned', 'appointed'].includes(read.verdict))) {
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
      const open = !this.concludes(groupId)
      const asked = this.store.lastQuestion(groupId)
      const reads = turn.reads.filter(read => DECIDED.includes(this.store.read(read.messageId, partnerId)?.state))
      if (turn.kind === 'answer' && !reads.length) return null
      // Work that went on meanwhile has another end to tell.
      if (turn.work && !this.store.untold(groupId, partnerId).some(work => work.id === turn.work.id && work.state === turn.work.state)) return null
      const last = reads.at(-1)?.message
      const chained = turn.kind === 'answer' ? reads.every(read => byPartner(read.message)) : chainedWork(turn.work)
      if (chained && !this.goesOn(group)) return { held: reads.map(read => this.store.moveRead(read.messageId, partnerId, DECIDED, { state: 'chosen' })) }
      const late = reads.filter(read => read.late).map(read => read.messageId)
      const { message } = this.store.append(groupId, {
        clientId: turn.kind === 'answer' ? `answer:${partnerId}:${last.id}` : `${turn.kind}:${turn.work.id}:${turn.work.updatedAt}`, authorId: partnerId,
        text: [...naming(turn.kind === 'answer' ? draft.text : reportText(turn.work, draft.text, group), this.sentBack(groupId, partnerId, draft))].slice(0, SPOKEN_MAX).join(''), images: draft.images, files: draft.files ?? (turn.kind === 'answer' ? [] : turn.work.result?.files),
        answersId: last?.id ?? null, quoteId: late.includes(draft.quoteId) ? draft.quoteId : late.at(-1) ?? null, chained, asks: draft.asks,
      })
      const settled = reads.map(read => this.store.moveRead(read.messageId, partnerId, DECIDED, { state: 'done' }))
      const told = turn.kind === 'answer' ? null : this.store.setReported(turn.work.id, message.id)
      const woken = this.name(group, message)
      const begun = this.handOver(groupId, partnerId, { message, reads, last, chained, begins })
      if (group.goal) begun.push(...this.settleReviews(groupId, partnerId, { draft, message }))
      if (group.goal && !begun.length) woken.push(...this.conclude(groupId, partnerId, { draft, message, reads, open, asked }))
      return { message, settled, woken, told, begun, changed: Boolean(group.goal) && JSON.stringify(this.store.get(groupId)) !== JSON.stringify(group) }
    })
    if (!outcome) return
    if (outcome.held) {
      for (const read of outcome.held) this.emit(groupId, { type: 'read', read })
      return
    }
    const { message, settled, woken, told, begun, changed } = outcome
    this.emit(groupId, { type: 'message', message })
    for (const read of [...settled, ...woken]) this.emit(groupId, { type: 'read', read })
    for (const work of [told, ...begun].filter(Boolean)) this.emit(groupId, { type: 'work', work })
    if (changed) this.groupChanged(groupId)
    for (const work of begun) this.launch(work)
    this.look(groupId, message.mentions)
    for (const { partnerId: id, state } of woken) if (state === 'chosen') this.kick(groupId, id)
  }

  // The work a message begins, and the work that waited for it: written as pending, for `launch`.
  handOver(groupId, partnerId, { message, reads, last, chained, begins }) {
    const begun = []
    const again = (work, messageIds, brief) => begun.push(this.store.updateWork(work.id, { state: 'pending', untold: true, request: { ...work.request, handed: { messageIds, brief } } }))
    const waiting = this.store.work(groupId, { states: ['waiting'] })
    const starts = begins && !begins.continues
    // Whoever is only now beginning on it has nothing to hand over yet.
    for (const work of starts ? [] : waiting.filter(row => row.waitingFor === partnerId && message.mentions.includes(row.partnerId))) again(work, [message.id], '')
    const messageIds = reads.map(read => read.messageId)
    const own = begins?.continues && waiting.find(row => row.id === begins.continues && row.partnerId === partnerId)
    const back = begins?.continues && !own && this.store.get(groupId).goal && this.store.finished(groupId, partnerId).find(({ work }) => work.id === begins.continues)
    if (own) again(own, messageIds, begins.brief ?? '')
    else if (back) {
      if (last && !this.takenUp(groupId, partnerId, reads).length) begun.push(this.goBack({ tasks: back.tasks.some(task => task.closed === null) ? back.tasks.filter(task => task.closed === null) : back.tasks, run: back.work, message, messageIds, brief: begins.brief ?? '', by: chained ? last.author.id : null, count: !chained ? 'anew' : begins.sentBack ? 'more' : 'same' }))
    }
    // The host took its work up again for these messages; it does not begin the same twice.
    else if (starts && last && !this.takenUp(groupId, partnerId, reads).length) {
      const looked = begins.checks && this.store.toReview(groupId, partnerId).find(({ tasks }) => tasks.some(task => task.id === begins.checks))
      const taskIds = looked ? looked.tasks.map(task => task.id) : begins.checks ? [begins.checks] : begins.faults ? this.store.takeFaults(groupId, partnerId, begins.faults) : []
      // Somebody else began on all of it meanwhile.
      if (begins.faults && !taskIds.length) return begun.filter(Boolean)
      begun.push(this.store.addWork({ groupId, partnerId, messageId: message.id, assignedBy: chained ? last.author.id : null, title: begins.title?.trim() || last.content.text || '新的工作',
        request: { brief: begins.brief ?? '', messageIds, ...(begins.projectId && { projectId: begins.projectId }), ...(begins.checks && { checks: true }) }, taskIds, bug: begins.bug ? this.fault(groupId, begins.bug, reads) : null }))
    }
    return begun.filter(Boolean)
  }

  // How a fault shows is what whoever found it said of it.
  fault(groupId, { raisedBy }, reads) {
    const said = reads.findLast(({ message: { author } }) => raisedBy === null ? author.kind === 'user' : author.id === raisedBy)?.message ?? this.store.lastWordOf(groupId, raisedBy)
    return { raisedBy, steps: said?.content.text ?? '' }
  }

  // ── what others handed in ──

  // Another go at what was done in one, in the session it was done in: it came back once, however many tasks it is. When one of them came back as often as it may, all wait for the user instead.
  goBack({ tasks, run, message, messageIds, brief, by, count }) {
    // Only what was handed in comes back; and after the user let it go on, the count begins again.
    const counted = tasks.some(task => task.returns >= RETURNS_MAX) ? 'anew' : count === 'more' && run.state !== 'done' ? 'same' : count
    const sent = tasks.map(task => this.store.board.sendBack(task.id, { count: counted }))
    const returns = Math.max(...sent.map(row => row.returns))
    this.store.progressed(run.groupId)
    if (sent.some(row => row.over)) {
      this.store.setHalt(run.groupId, 'asking')
      return null
    }
    if (!this.store.get(run.groupId).members.some(member => member.id === run.partnerId && !member.resting)) return null
    return this.store.addWork({ groupId: run.groupId, partnerId: run.partnerId, messageId: message.id, assignedBy: by ?? run.assignedBy, title: run.title, taskIds: tasks.map(task => task.id), sessionId: run.sessionId,
      request: { brief, messageIds, ...(run.request.projectId && { projectId: run.request.projectId }), returned: counted === 'more' ? returns : 0 } })
  }

  // The members a draft sends something back to: the message names them, whether or not the model did.
  sentBack(groupId, partnerId, { reviews = [] }) {
    const back = reviews.filter(review => !review.passed).map(review => review.taskId)
    if (!back.length) return []
    const { members } = this.store.get(groupId)
    return this.store.toReview(groupId, partnerId).filter(({ tasks }) => tasks.some(task => back.includes(task.id))).map(({ work }) => members.find(member => member.id === work.partnerId)).filter(Boolean)
  }

  // What a partner made of the work it was to look at. It read the report and let it be: that is a yes as well.
  settleReviews(groupId, partnerId, { draft, message = null }) {
    const { reviews = [], turn } = draft
    return this.store.toReview(groupId, partnerId).map(({ tasks, work }) => {
      const review = reviews.find(row => tasks.some(task => task.id === row.taskId))
      if (review && !review.passed && message) {
        const wrong = tasks.filter(task => !review.failed || review.failed.includes(task.id))
        for (const task of tasks) if (!wrong.includes(task)) this.store.board.close(task.id)
        return wrong.length ? this.goBack({ tasks: wrong, run: work, message, messageIds: [message.id], brief: '', by: partnerId, count: 'more' }) : null
      }
      const read = turn.kind === 'answer' && turn.reads.some(row => row.messageId === work.reportId)
      const looking = message?.mentions.includes(work.partnerId) || tasks.some(task => draft.work?.checks === task.id || this.store.checking(task.id))
      // What was found wrong is tried out by whoever found it, not taken on trust.
      if (read && !looking && !review?.passed && tasks[0].kind === 'bug') return this.tryOut({ groupId, partnerId, tasks, work })
      if (review?.passed || read && !looking) for (const task of tasks) this.store.board.close(task.id)
      return null
    }).filter(Boolean)
  }

  tryOut({ groupId, partnerId, tasks, work }) {
    return this.store.addWork({ groupId, partnerId, messageId: work.reportId, assignedBy: work.partnerId, title: `复测：${tasks.length > 1 ? work.title : tasks[0].title}`, taskIds: tasks.map(task => task.id),
      request: { brief: '', messageIds: [work.reportId], checks: true, ...(work.request.projectId && { projectId: work.request.projectId }) } })
  }

  // The lead's conclusion goes to the user. It says so itself, or it is what the lead says once all is done and nobody asked for anything else. When
  // another's word was the last that was missing, the lead is called.
  conclude(groupId, partnerId, { draft, message, reads, open, asked }) {
    const whole = this.store.board.ofGroup(groupId)
    if (whole.closed !== null ) return []
    const leads = whole.ownerId === partnerId
    const answered = asked && reads.some(read => read.message.seq === asked.answeredSeq)
    const said = leads && draft.turn.kind !== 'waiting' && this.concludes(groupId) && !message.mentions.length && !this.store.openQuestion(groupId) && (open || answered || !reads.some(read => read.message.author.kind === 'user'))
    if (leads && (draft.concluded || said)) this.store.board.delivered(whole.id, { text: draft.concluded || message.content.text })
    else if (!leads && open && !message.mentions.includes(whole.ownerId)) return this.callLead(groupId, message.id)
    return []
  }

  // The same after a turn in which it said nothing.
  lookedAt(groupId, partnerId, draft) {
    const group = this.store.get(groupId)
    if (!group.goal) return
    const open = !this.concludes(groupId)
    const { begun, called } = this.store.db.transaction(() => {
      const works = this.settleReviews(groupId, partnerId, { draft })
      return { begun: works, called: open && !works.length ? this.callLead(groupId, draft.turn.reads.at(-1)?.messageId ?? null) : [] }
    })
    for (const read of called) this.emit(groupId, { type: 'read', read })
    for (const work of begun) this.beginWork(work)
    if (called.length) this.wake(groupId)
    if (JSON.stringify(this.store.get(groupId)) !== JSON.stringify(group)) this.groupChanged(groupId)
  }

  // The partner's work that one of these messages was handed to.
  takenUp(groupId, partnerId, reads) {
    return this.store.work(groupId, { partnerId }).filter(work => reads.some(read => (work.request.returned === undefined && !work.request.given ? work.request.handed : work.request)?.messageIds.includes(read.messageId)))
  }

  // ── work ──

  // Starts pending work, or hands work that waited the messages it waited for. Not finished when the app closes, it is done again by `recover`.
  async launch(work) {
    const { id: workId, groupId, partnerId, sessionId, title, assignedBy, request } = work
    const { handed, returned, checks = false } = request
    const faults = this.store.tasksOf(work).filter(task => task.kind === 'bug')
    const { brief, messageIds } = handed ?? request
    const inputs = messageIds.map(id => sourcedInput(this.store.message(id)))
    try {
      if (handed) await this.working.resume({ workId, sessionId, groupId, partnerId, brief, inputs })
      const started = handed ? { sessionId } : await this.working.start({ workId, groupId, partnerId, projectId: this.placeOf(groupId, request.projectId), title, brief, assignedBy, inputs, ...(returned !== undefined && { sessionId, returned }), ...(checks && { checks }), ...(faults.length && { faults }) })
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
    const { state, groupId, request } = this.store.getWork(workId)
    // Going on with what waited is no news: two could wait for each other for ever.
    if (state === 'pending' && !request.handed) this.store.progressed(groupId)
    // It may have ended before its start was confirmed.
    if (this.changeWork(workId, { sessionId, ...(state === 'pending' ? { state: 'running' } : {}) })) return
    this.emit(groupId, { type: 'work', work: this.store.keepSession(workId, sessionId) })
  }
}

// Work another partner asked for goes back to it, and counts among what they say on one another's word.
const chainedWork = work => work.assignedBy !== null || work.state === 'waiting'

/** `text`, with an @ for each of `members` it does not name yet. */
function naming(text, members) {
  const missing = members.filter(member => !mentionsIn(text, [member]).length)
  return missing.length ? `${missing.map(member => `@${member.name}`).join(' ')} ${text}` : text
}

/** What `run` resolves to, or the signal's reason as soon as it aborts. */
async function heeding(signal, run) {
  signal.throwIfAborted()
  let stop
  const stopped = new Promise((_, reject) => { signal.addEventListener('abort', stop = () => reject(signal.reason), { once: true }) })
  try { return await Promise.race([run(), stopped]) } finally { signal.removeEventListener('abort', stop) }
}

// A report names whoever is to read it, whether or not the model did, and says how it went even when the model said nothing.
function reportText(work, spoken, group) {
  const { state, title, assignedBy, waitingFor, result } = work
  const to = group.members.find(member => member.id === (state === 'waiting' ? waitingFor : assignedBy))
  const about = shortened(result?.text ?? '', RESULT_MAX)
  const text = spoken.trim() || [{ waiting: `「${title}」在等你`, done: `「${title}」做完了`, failed: `「${title}」没有做成` }[state], about].filter(Boolean).join('：')
  return to && !mentionsIn(text, [to]).length ? `@${to.name} ${text}` : text
}
