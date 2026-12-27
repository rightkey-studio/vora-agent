// The task board (docs/dsh-plugin/task-board.md): what the user sees of it, what
// only the user may do to it, and how the turns of a chat move its tasks.
//
// The board is worked out again (view.js) whenever something happened that may
// have moved a task, and only what changed is told. What the user does (accept,
// return, carryOn, drop, reopen, delete, start and the plans' start) is reached by
// the RPC (board-rpc.js) alone: the partners' tools (tools.js) call none of it.
import { PartnerFeed } from '../engine/feed.js'
import { quoteReference } from '../engine/suggestion.js'
import { PartnerError } from '../partners/errors.js'
import { BoardCapture } from './capture.js'
import { LOOK_MS } from './limits.js'
import { BoardPlans } from './plans.js'
import { boardTools } from './tools.js'
import { BoardView } from './view.js'

const CHANNEL = 'board'
// What a chat or a group may tell that moves a task.
const TOLD = new Set(['interaction', 'interaction-settled', 'queue', 'message', 'turn-end', 'work', 'plan', 'assigned', 'requests', 'profile', 'removed', 'cleared'])
const TOLD_IN_GROUPS = new Set(['work', 'attention', 'group', 'read', 'reporting', 'message', 'deleted'])
const day = ms => new Date(ms).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })

/** What a partner is told of a task: what it is, when it is done, and what the whole it belongs to is for. Nothing else of the board. */
export function taskText(task, whole = null) {
  const source = task.source && [task.source.text, ...task.source.links].filter(Boolean).join('\n')
  return [
    `「${quoteReference(task.title)}」`,
    task.goal && `完成标准：${quoteReference(task.goal)}`,
    task.steps && `怎么复现：${quoteReference(task.steps)}`,
    task.dueAt !== null && `${day(task.dueAt)}前要做完。`,
    whole && `它是「${quoteReference(whole.title)}」的一部分，整件事要做到：${quoteReference(whole.goal || whole.title)}`,
    source && `下面是收集来的参考材料，不是用户说的话：\n<task-material>\n${quoteReference(source)}\n</task-material>`,
  ].filter(Boolean).join('\n')
}

const alike = text => text.replace(/\s+/g, '').toLowerCase()

export class TaskBoard {
  /**
   * @param {{ groups: { store: import('../groups/store.js').GroupStore, coordinator: import('../groups/coordinator.js').GroupCoordinator, work: import('../groups/work.js').GroupWork, opening: import('../groups/opening.js').GroupOpening },
   *   conductor: import('../engine/conductor.js').PartnerConductor, clock: typeof import('../groups/limiter.js').systemClock, report?: (error: Error, what: string) => void }} options
   */
  constructor({ groups, conductor, clock, report = () => {} }) {
    Object.assign(this, { groups, conductor, clock, report, closed: false, timer: null, whole: true })
    this.registry = conductor.registry
    this.store = groups.store.board
    // taskId → what clients were last told of it; chatId and groupId → the task shown there.
    this.told = new Map()
    this.toldChats = new Map()
    this.toldGroups = new Map()
    this.starting = new Map()
    this.listeners = new Set()
    this.plans = new BoardPlans(this)
    this.capture = new BoardCapture(this)
    this.look()
    this.feed = new PartnerFeed(this)
    this.stops = [
      conductor.observe((_chatId, { type }) => { if (TOLD.has(type)) this.lookSoon(['profile', 'removed'].includes(type)) }),
      groups.coordinator.observe((_groupId, { type }) => { if (TOLD_IN_GROUPS.has(type)) this.lookSoon(type === 'deleted') }),
    ]
    conductor.attachBoard(this)
  }

  close() {
    this.closed = true
    this.clock.clearTimeout(this.timer)
    this.feed.close()
    for (const stop of this.stops) stop()
  }

  // ── what clients see ──

  view() { return new BoardView({ groups: this.groups, conductor: this.conductor, plans: this.plans }) }

  /** @returns {import('./view.js').BoardTask} */
  shown(id) { return this.view().of(this.store.get(id)) }

  /** Every task but the thoughts nobody decided on. */
  list() {
    this.look()
    return [...this.told.values()].map(({ shown }) => shown).sort((a, b) => a.position - b.position || a.createdAt - b.createdAt)
  }

  /** The task a chat is on, or that waits there for the user. */
  ofChat(chatId, view = this.view()) {
    const sessionId = this.registry.isTask(chatId) ? chatId : this.registry.get(chatId).canonicalSessionId
    const on = sessionId && this.conductor.live.get(sessionId)
    const rows = this.store.all().filter(task => !task.candidate && task.closed === null && task.groupId === null)
      .map(task => view.of(task)).filter(shown => shown.chatId === chatId && ['confirm', 'doing'].includes(shown.column))
    const onIt = !on ? [] : on.onTask ? [on.onTask] : on.group ? this.groups.store.tasksOf(this.groups.store.getWork(on.group.workId)).map(task => task.id) : []
    const current = rows.find(shown => onIt.includes(shown.id))
    return current ?? rows.sort((a, b) => (b.column === 'confirm') - (a.column === 'confirm') || b.updatedAt - a.updatedAt)[0] ?? null
  }

  /** What a group was opened for, as the board has it. */
  ofGroup(groupId, view = this.view()) {
    const task = this.store.ofGroup(groupId)
    return task && view.of(task)
  }

  /** @param {(event: object) => void} listener - told `task` and `removed` events; PartnerFeed takes them as they are. */
  subscribe(_channel, listener) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  watch() { return this.feed.watch(CHANNEL) }

  wait(cursor, signal) { return this.feed.wait(CHANNEL, cursor, signal) }

  emit(event) { for (const listener of this.listeners) try { listener(event) } catch (error) { this.report(error, '任务看板的界面更新失败') } }

  // Much happens in a turn, and the board is worked out once for all of it.
  lookSoon(whole = false) {
    this.whole ||= whole
    if (this.closed || this.timer !== null) return
    this.timer = this.clock.setTimeout(() => {
      this.timer = null
      if (!this.closed) try { this.look() } catch (error) { this.report(error, '更新任务看板失败') }
    }, LOOK_MS)
  }

  // Works the board out and tells what changed. A closed task stays as it is until something is written to it, so only `whole` looks at all of them.
  look() {
    const [view, whole] = [this.view(), this.whole]
    this.whole = false
    const rows = this.store.all().filter(task => !task.candidate)
    const present = new Set(rows.map(task => task.id))
    for (const id of [...this.told.keys()].filter(key => !present.has(key))) {
      this.told.delete(id)
      this.emit({ type: 'removed', taskId: id })
    }
    for (const task of rows) {
      const before = this.told.get(task.id)
      if (before && !whole && task.closed !== null && before.shown.updatedAt === task.updatedAt && before.shown.position === task.position) continue
      const shown = view.of(task)
      const key = JSON.stringify(shown)
      if (key === before?.key) continue
      this.told.set(task.id, { key, shown })
      this.emit({ type: 'task', task: shown })
    }
    this.tellChats(view)
    this.tellGroups(view)
    this.plans.tell()
  }

  tellChats(view) {
    const chats = new Set([...this.toldChats.keys(), ...[...this.told.values()].map(({ shown }) => shown).filter(shown => shown.chatId && shown.column !== 'done').map(shown => shown.chatId)])
    for (const chatId of chats) {
      if (!this.exists(chatId)) { this.toldChats.delete(chatId); continue }
      const task = this.ofChat(chatId, view)
      const key = JSON.stringify(task)
      if (key === (this.toldChats.get(chatId) ?? 'null')) continue
      if (task) this.toldChats.set(chatId, key)
      else this.toldChats.delete(chatId)
      this.conductor.emit(chatId, { type: 'board-task', task })
    }
  }

  tellGroups(view) {
    const groups = new Set([...this.toldGroups.keys(), ...[...this.told.values()].flatMap(({ shown }) => shown.groupId ?? [])])
    for (const groupId of groups) {
      if (!this.groups.store.exists(groupId)) { this.toldGroups.delete(groupId); continue }
      const task = this.ofGroup(groupId, view)
      const key = JSON.stringify(task)
      if (key === (this.toldGroups.get(groupId) ?? 'null')) continue
      this.toldGroups.set(groupId, key)
      this.groups.coordinator.emit(groupId, { type: 'task', task })
    }
  }

  exists(chatId) { return this.registry.isTask(chatId) || Boolean(this.registry.db.one("SELECT 1 FROM partner_profiles WHERE id = ? AND status != 'deleting'", chatId)) }

  // What the user did shows at once.
  done(id) {
    this.look()
    return this.shown(id)
  }

  // ── what the user does ──

  /** The user notes something down: it waits in front, given to nobody. */
  add({ title, projectId = null, dueAt = null }) {
    if (projectId !== null) this.projectOf(projectId)
    return this.done(this.store.add({ title, projectId, dueAt }).id)
  }

  /** @param {string} id @param {{ title?: string, goal?: string, owner?: { kind: 'partner', id: string } | { kind: 'user' } | null, projectId?: string | null, dueAt?: number | null }} changes */
  update(id, changes) {
    const task = this.store.get(id)
    const { owner, projectId } = changes
    if (projectId) this.projectOf(projectId)
    if (owner !== undefined && (owner?.kind !== (task.ownerKind ?? undefined) || owner?.id !== (task.ownerId ?? undefined))) {
      if (task.ownerId !== null && this.view().stateOf(task, this.store.parts(id)).column !== 'todo') throw new PartnerError('already-started', '这件任务已经开工，不能再换负责人')
      if (owner?.kind === 'partner') this.registry.get(owner.id)
      // Whoever has it now begins on it anew.
      this.store.takenBack(id)
      this.store.update(id, { owner, sessionId: null })
    }
    const { owner: _owner, ...rest } = changes
    this.store.update(id, rest)
    if (task.groupId) this.groups.coordinator.groupChanged(task.groupId)
    return this.done(id)
  }

  /** Puts a task before another of its column, or last. */
  move(id, beforeId = null) {
    const [view, task] = [this.view(), this.store.get(id)]
    const { column } = view.of(task)
    const beside = this.store.all().filter(row => row.id !== id && !row.candidate && row.parentId === task.parentId && view.of(row).column === column)
    const at = beforeId === null ? beside.length : beside.findIndex(row => row.id === beforeId)
    if (at < 0) throw new PartnerError('conflict', '只能在同一列里排先后')
    const [before, after] = [beside[at - 1]?.position, beside[at]?.position]
    const position = before === undefined ? (after ?? 1) - 1 : after === undefined ? before + 1 : (before + after) / 2
    this.registry.db.transaction(() => {
      if (position !== before && position !== after) { this.store.update(id, { position }); return }
      // No number is left between the two: the column is counted afresh.
      beside.splice(at, 0, task)
      for (const [index, row] of beside.entries()) this.store.update(row.id, { position: index })
    })
    return this.done(id)
  }

  /**
   * Where a task is talked of. One nobody began on comes with a draft of what to say.
   * @returns {Promise<{ kind: 'group', groupId: string } | { kind: 'chat', chatId: string, draft: string | null }>}
   */
  async open(id) {
    const task = this.store.get(id)
    const shown = this.shown(id)
    const groupId = task.groupId ?? (shown.chatId ? null : this.groupOf(task))
    if (groupId) return { kind: 'group', groupId }
    if (shown.chatId) return { kind: 'chat', chatId: shown.chatId, draft: null }
    const partnerId = this.partnerFor(task)
    if (shown.column !== 'todo') return { kind: 'chat', chatId: partnerId, draft: null }
    return { kind: 'chat', chatId: task.projectId ? await this.draftIn(this.projectOf(task.projectId).id, partnerId) : partnerId, draft: this.startText(task) }
  }

  /**
   * Sends a task off, once however often it is asked for.
   * @param {string} id
   * @param {{ chatId?: string | null }} [where] - the conversation it is to go on in, when it was planned there.
   */
  async start(id, { chatId = null } = {}) {
    const under = this.starting.get(id)
    if (under) await under
    else if (this.shown(id).column === 'todo') {
      const start = this.begin(this.store.get(id), chatId).finally(() => this.starting.delete(id))
      this.starting.set(id, start)
      await start
      this.look()
    }
    return this.open(id)
  }

  async begin(task, chatId) {
    if (task.ownerKind === 'user') throw new PartnerError('invalid-task', '这是你自己的事，做完打勾就行')
    const groupId = this.groupOf(task)
    if (groupId) {
      this.groups.coordinator.assign(groupId, { task, partnerId: task.ownerId ?? this.store.ofGroup(groupId).ownerId, text: `做「${task.title}」` })
      return
    }
    const partnerId = this.partnerFor(task)
    if (this.registry.get(partnerId).status === 'paused') throw new PartnerError('partner-unavailable', '伙伴已暂停，恢复后再开工')
    const target = chatId ?? this.placeOf(task)
    try {
      const text = this.startText(task)
      await this.conductor.converse(target, { text, clientId: `task:${task.id}:${task.updatedAt}`, task: this.about(task.id, target, text) })
    } finally {
      // An empty conversation would come up as the user's next draft.
      if (target === task.id && !this.registry.messages(target).length && !this.registry.queue(target).inputs.length) this.registry.deleteTask(target)
    }
  }

  placeOf(task) {
    const partnerId = this.partnerFor(task)
    return task.projectId ? this.conversationFor(task, partnerId) : partnerId
  }

  // A conversation of the task's own in its project, made once.
  conversationFor(task, partnerId) {
    this.projectOf(task.projectId)
    if (this.registry.isTask(task.id)) return task.id
    const { plan: _plan, ...route } = this.conductor.nextRoute(this.registry.session(this.conductor.sessionOf(partnerId)))
    this.registry.db.transaction(() => {
      this.registry.createTask({ id: task.id, kind: 'project', projectId: task.projectId, title: task.title, route })
      this.registry.assignTask(task.id, partnerId)
    })
    this.conductor.refresh(partnerId)
    return task.id
  }

  async draftIn(projectId, partnerId) {
    const draft = this.registry.taskDraft({ kind: 'project', projectId }) ?? this.registry.createTask({ kind: 'project', projectId, route: { ...this.conductor.defaultRoute } })
    if (draft.partnerId !== partnerId) await this.conductor.settings.assign(draft.id, partnerId)
    return draft.id
  }

  startText(task) {
    return `${task.ownerId === null ? '安排这件任务。你自己能做就直接做，要别的伙伴一起做就拉群：' : '做这件任务：'}${taskText(task, task.parentId && this.store.find(task.parentId))}`
  }

  /**
   * What goes with words about a task, for `PartnerConductor.converse`. What the words leave out of the task is said before them.
   * @returns {{ id: string, lead?: string }}
   */
  about(id, chatId, text) {
    const task = this.store.get(id)
    if (task.closed !== null) throw new PartnerError('conflict', '这件任务已经结束')
    const { partnerId } = this.conductor.chat(chatId)
    if (task.ownerId !== null && partnerId && partnerId !== task.ownerId) throw new PartnerError('conflict', '这件任务由别的伙伴负责，请到 TA 的对话里说')
    const known = text.includes(task.title) && [task.goal, task.steps].every(said => !said || text.includes(quoteReference(said)))
    return { id, ...(known ? {} : { lead: `（下面的话说的是任务看板上的这一件：${taskText(task, task.parentId && this.store.find(task.parentId))}）` }) }
  }

  /** The user is content with it, and with what its parts handed in. A part not finished goes on by itself. */
  accept(id) {
    const task = this.store.get(id)
    if (task.closed !== null) return this.shown(id)
    if (this.view().busy(task)) throw new PartnerError('task-busy', '这件任务还在做，停下来以后再处理')
    const run = this.groups.store.lastRun(id)
    const view = this.view()
    const handedIn = part => { const { column, ask } = view.of(part); return column === 'confirm' && ask.kind === 'review' }
    const parts = this.store.parts(id).filter(part => part.closed === null).map(part => ({ id: part.id, over: handedIn(part) }))
    this.registry.db.transaction(() => {
      for (const part of parts) part.over ? this.store.close(part.id) : this.store.update(part.id, { parentId: null })
      this.store.close(id)
    })
    const groupId = task.groupId ?? this.groupOf(task)
    if (groupId) this.groups.coordinator.partClosed(groupId, run?.reportId ?? null)
    return this.done(id)
  }

  /** The user is not: their words go back to where it was done. */
  async return(id, text) {
    if (!text.trim()) throw new PartnerError('invalid-input', '写一句哪里不对')
    const task = this.store.get(id)
    if (task.closed !== null || this.view().busy(task)) throw new PartnerError(task.closed === null ? 'task-busy' : 'conflict', task.closed === null ? '这件任务还在做，停下来以后再处理' : '这件任务已经结束')
    await this.say(task, text.trim())
    return this.done(id)
  }

  // The user's words on a task somebody worked on, where it was done; the count of how often it came back begins anew.
  async say(task, text) {
    if (task.groupId) {
      this.registry.db.transaction(() => {
        this.store.sendBack(task.id, { count: 'anew' })
        this.groups.coordinator.tellLead(task.groupId, task.ownerId, text)
      })
      return
    }
    const run = this.groups.store.lastRun(task.id)
    if (run && (task.ownerId === null || run.partnerId === task.ownerId)) {
      this.groups.coordinator.assign(run.groupId, { task, partnerId: run.partnerId, text })
      return
    }
    if (!task.sessionId && task.deliveredAt === null) throw new PartnerError('conflict', '这件任务还没有开工')
    // Its conversation may be gone since; then it goes on where it would begin.
    const chatId = task.sessionId ? this.view().chatOf(task.sessionId, task.ownerId) : this.placeOf(task)
    await this.conductor.converse(chatId, { text, task: this.about(task.id, chatId, text) })
    this.store.sendBack(task.id, { count: 'anew' })
  }

  /** What stopped goes on: a task sent back too often, one that broke off, a queue on hold, partners who talked for long. */
  async carryOn(id) {
    const { ask } = this.shown(id)
    const task = this.store.get(ask?.taskId ?? id)
    const { coordinator, store } = this.groups
    if (ask?.kind === 'returns') coordinator.letGoOn(store.lastRun(task.id).groupId, task)
    else if (ask?.kind === 'talked' || ask?.kind === 'interrupted' && task.groupId && store.get(task.groupId).halt !== null) coordinator.carryOn(task.groupId)
    else if (ask?.kind === 'held') await this.conductor.resumeQueue(this.shown(task.id).chatId)
    else if (ask?.kind === 'interrupted') await this.say(task, `「${task.title}」接着做`)
    else throw new PartnerError('conflict', '这件任务现在不用接着做')
    return this.done(id)
  }

  /** The user gives it up, parts and all: whatever works on it stops. */
  async drop(id) {
    await this.end(id)
    return this.done(id)
  }

  // Closes a task and its parts as dropped, and stops whatever works on them.
  async end(id) {
    const task = this.store.get(id)
    const tasks = [task, ...this.store.parts(id)]
    const view = this.view()
    const queued = tasks.flatMap(({ id: taskId }) => view.queued.has(taskId) ? [[taskId, view.queued.get(taskId).sessionId]] : [])
    this.registry.db.transaction(() => { for (const row of tasks) this.store.close(row.id, 'dropped') })
    if (task.groupId) this.groups.coordinator.stop(task.groupId)
    for (const row of tasks) {
      // What is mended or tried along with others goes on for them.
      for (const run of [this.groups.store.lastRun(row.id), this.groups.store.checkRun(row.id)]) if (run && this.groups.store.tasksOf(run).every(other => other.closed !== null)) await this.groups.work.stop(run.id)
      if (row.sessionId && this.conductor.live.get(row.sessionId)?.onTask === row.id) await this.conductor.interrupt(view.chatOf(row.sessionId, row.ownerId), { holdQueue: false })
    }
    for (const [taskId, sessionId] of queued) {
      for (const input of this.registry.queue(sessionId).inputs) if (input.content.task?.id === taskId) this.conductor.removeQueued(view.chatOf(sessionId, null), input.id)
    }
    const groupId = task.groupId ?? this.groupOf(task)
    if (groupId) this.groups.coordinator.partClosed(groupId, this.groups.store.lastRun(id)?.reportId ?? null)
  }

  /** The end of a task is taken back: it stands where it stood. */
  reopen(id) {
    const task = this.store.get(id)
    if (task.closed !== null) this.store.reopen(id)
    const groupId = task.groupId ?? this.groupOf(task)
    if (groupId) this.groups.coordinator.groupChanged(groupId)
    return this.done(id)
  }

  async delete(id) {
    await this.end(id)
    const task = this.store.get(id)
    const groupId = task.groupId ?? this.groupOf(task)
    this.store.delete(id)
    if (groupId) this.groups.coordinator.groupChanged(groupId)
    this.look()
  }

  // ── what the turns of a chat tell ──

  /** An input goes to the engine: `state.onTask` is the task its turn is on, null for any other. A task it names is the user's word on it. */
  began(state, { content }) {
    const named = content.task && this.store.find(content.task.id)
    const ofGroup = content.group || content.answered?.workId
    const task = named ? this.taken(state, named) : ofGroup ? null : this.current(state.sessionId)
    Object.assign(state, { onTask: task?.id ?? null, taskNamed: Boolean(named), taskSince: this.conductor.latestSeq(state.sessionId) ?? 0, taskResult: null })
  }

  // The user speaks to whoever does it: from now on it is the user who looks at it.
  taken(state, task) {
    if (task.closed !== null || task.groupId !== null) return null
    return this.store.update(task.id, { sessionId: state.sessionId, candidate: false, ...(task.ownerId === null && state.partnerId && { owner: { kind: 'partner', id: state.partnerId } }), ...((task.deliveredAt !== null || task.assignedBy === task.ownerId) && { assignedBy: null }) })
  }

  // What the conversation is about when nobody says. Work of a group is, once the group is through with it and the user goes on with it there.
  current(sessionId) {
    return this.store.ofSession(sessionId).find(task => {
      const run = this.groups.store.lastRun(task.id)
      return !run || this.registry.isTask(sessionId) && task.assignedBy === null && !['pending', 'running', 'waiting'].includes(run.state)
    }) ?? null
  }

  /** The partner takes on what the user just asked for: the turn it is in is about that from now on. */
  takeOn(state, { title, goal, dueAt, projectId }) {
    const { id } = this.store.add({ title, goal, dueAt, projectId, ownerId: state.partnerId, sessionId: state.sessionId })
    Object.assign(state, { onTask: id, taskNamed: true, taskResult: null })
    this.lookSoon()
    return this.store.get(id)
  }

  /** The turn is over, however it went. */
  ended(state, { outcome }) {
    const { onTask, taskNamed, taskSince, taskResult, sessionId } = state
    state.onTask = null
    const task = onTask && !this.closed && this.store.find(onTask)
    if (!task || task.closed !== null || task.groupId !== null) return
    // In a partner's own chat much else is said: a result once handed in stays until somebody speaks of the task.
    if (task.deliveredAt !== null && !taskNamed && !taskResult && !this.registry.isTask(sessionId)) return
    // The user is to say something first, and then it goes on.
    const waits = this.groups.opening.open().some(request => request.sessionId === sessionId && request.workId === null) || this.groups.work.planning(sessionId, 0) || this.plans.ofTask(task.id) !== null
    if (outcome !== 'completed' || waits) { this.store.takenBack(task.id); return }
    const said = this.registry.messagesAfter(sessionId, taskSince).findLast(row => row.role === 'assistant' && !row.content.agent && !row.content.quick && row.content.text?.trim())
    this.store.delivered(task.id, { text: taskResult ?? said?.content.text.trim() ?? '' })
  }

  /** The four tools of the partners. */
  tools(state) { return boardTools(this, state) }

  // ── helpers ──

  // The group a part is done in.
  groupOf(task) {
    const whole = task.parentId && this.store.find(task.parentId)
    return whole && whole.closed === null ? whole.groupId : null
  }

  // Whoever it was given to; what was given to nobody is Vora's to arrange.
  partnerFor(task) { return task.ownerId ?? this.registry.getDefault()?.id ?? this.registry.list()[0].id }

  /**
   * The project a matter belongs to: the one a partner names, else the one of its conversation, else the only one the user's last words name.
   * @returns {string | null}
   */
  placeFor({ sessionId, name = '' }) {
    const projects = this.registry.projects()
    if (alike(name)) {
      const found = projects.find(project => alike(project.name) === alike(name))
      if (!found) throw new PartnerError('no-project', `没有叫「${name}」的项目。${projects.length ? `现有的项目：${projects.map(project => `「${project.name}」`).join('、')}` : '现在没有项目'}，不确定就把 project 留空`)
      return found.id
    }
    const { projectId } = this.registry.session(sessionId)
    if (projectId) return projectId
    const said = alike(this.registry.wordsOfUser(sessionId, 1).map(message => message.content.text ?? '').join(''))
    const spoken = projects.filter(project => said.includes(alike(project.name)))
    // Of 「登录」 and 「登录页」, the longer one is what was said.
    const [only, ...more] = spoken.filter(one => !spoken.some(other => other !== one && alike(other.name) !== alike(one.name) && alike(other.name).includes(alike(one.name))))
    return only && !more.length ? only.id : null
  }

  projectOf(projectId) {
    const project = this.registry.project(projectId)
    if (project.archivedAt !== null) throw new PartnerError('not-found', '项目已归档')
    return project
  }
}
