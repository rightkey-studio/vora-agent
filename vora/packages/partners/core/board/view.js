// Where every task of the board stands (docs/dsh-plugin/task-board.md, 状态怎么推导),
// worked out from the conversations and the groups' work each time it is asked
// for. Nothing here is written down, so nothing here can be out of date.
//
// A task is done in one of two places. What a group hands out has its goes in
// `group_work`; anything else goes on in the conversation the task names, and
// follows the turns there. A task a group was opened for stands where its parts do.
import { countOf, taskList } from '../engine/step-list.js'
import { shortened } from '../engine/suggestion.js'
import { ASK_SHOWN, RESULT_SHOWN, RETURNS_MAX } from './limits.js'

// What somebody wrote, in the lines it was written in: the user reads it as Markdown. A long one keeps its start and its end.
const written = (text, max) => text.length <= max ? text : `${text.slice(0, max * 0.4)}\n\n…\n\n${text.slice(-max * 0.6)}`

const NOW = Object.freeze({ text: '', partnerId: null, done: null, total: null })
const todo = Object.freeze({ column: 'todo' })
const doing = now => ({ column: 'doing', now: { ...NOW, ...now } })
// An open go of a group's work, or a turn: something is under way whatever the user is asked meanwhile.
const busy = state => ({ ...state, busy: true })

/**
 * @typedef {object} BoardTask - docs/dsh-plugin/task-board.md, 任务的样子.
 */

/** One look at the whole board. What it read of the queues and requests holds for that look only. */
export class BoardView {
  /** @param {{ groups: ReturnType<import('../groups/index.js').createGroups>, conductor: import('../engine/conductor.js').PartnerConductor, plans: import('./plans.js').BoardPlans }} from */
  constructor({ groups, conductor, plans }) {
    Object.assign(this, { conductor, plans, registry: conductor.registry, coordinator: groups.coordinator, store: groups.store, board: groups.store.board, work: groups.work })
    this.requests = groups.opening.open().map(request => ({ ...request, shown: groups.opening.shown(request) }))
    this.queued = new Map()
    for (const row of this.registry.db.all(`SELECT id, queue_json, queue_paused FROM sessions WHERE queue_json LIKE '%"task":{"id":%'`)) {
      for (const input of JSON.parse(row.queue_json)) if (input.content.task) this.queued.set(input.content.task.id, { sessionId: row.id, paused: row.queue_paused === 1 })
    }
    this.names = new Map(this.registry.db.all('SELECT id, display_name FROM partner_profiles').map(row => [row.id, row.display_name]))
    this.shown = new Map()
    this.quiet = new Map()
  }

  // Whether nobody in a group has anything to read or to say: what waits there for a word waits for nobody but the user.
  still(groupId) {
    let still = this.quiet.get(groupId)
    if (still === undefined) {
      still = !this.coordinator.speaking(groupId) && !this.store.reads(groupId).length
      this.quiet.set(groupId, still)
    }
    return still
  }

  /** @returns {BoardTask} */
  of(task) {
    let shown = this.shown.get(task.id)
    if (!shown) this.shown.set(task.id, shown = this.show(task))
    return shown
  }

  show(task) {
    const parts = task.parentId === null ? this.board.parts(task.id) : []
    const whole = task.groupId !== null || parts.length > 0
    const state = this.stateOf(task, parts)
    const { column, now = null, ask = null, sessionId = null } = state
    const owner = task.ownerKind === 'partner' ? { kind: 'partner', id: task.ownerId, name: this.names.get(task.ownerId) ?? task.ownerName ?? '' } : task.ownerKind === 'user' ? { kind: 'user' } : null
    const { text = '', files = [] } = task.result ?? {}
    return {
      id: task.id, parentId: task.parentId, kind: task.kind, title: task.title, goal: task.goal, steps: task.steps, owner, assignedBy: task.assignedBy, raisedBy: task.raisedBy,
      crew: this.crew(task, parts, state), projectId: task.projectId, groupId: task.groupId, chatId: sessionId && this.chatOf(sessionId, task.ownerId),
      column, dropped: task.closed === 'dropped', returns: task.returns, dueAt: task.dueAt, position: task.position, now: column === 'doing' ? now : null, ask: column === 'confirm' ? ask : null,
      result: task.result && { text: written(text, RESULT_SHOWN), ...(files.length ? { files } : {}) }, children: whole ? this.board.progress(task.id) : null,
      source: task.source && { text: task.source.text, links: task.source.links }, createdAt: task.createdAt, updatedAt: task.updatedAt, closedAt: task.closedAt,
    }
  }

  // Those at work now; the owner is shown as the owner.
  crew(task, parts, { working = [] }) {
    const ids = task.closed ? [] : [...working, ...parts.filter(part => part.closed === null).flatMap(part => {
      const shown = this.of(part)
      return [...shown.column === 'done' || !this.busy(part) ? [] : [part.ownerId], ...shown.crew]
    })]
    return [...new Set(ids)].filter(id => id && id !== task.ownerId)
  }

  /** Whether something works on a task, or is in line to: nobody may close it under its hands. */
  busy(task) {
    if (task.closed !== null) return false
    return Boolean(this.leaf(task).busy) || task.parentId === null && this.board.parts(task.id).some(part => this.busy(part))
  }

  stateOf(task, parts) {
    const run = this.store.lastRun(task.id)
    const sessionId = task.sessionId ?? run?.sessionId ?? null
    if (task.closed !== null) return { column: 'done', sessionId }
    const own = this.leaf(task, run)
    // Split into parts, a task whose own conversation has gone quiet stands where they do.
    const quiet = own.column === 'todo' || own.ask?.kind === 'interrupted'
    if (task.groupId === null && (!parts.length || !quiet)) return { sessionId, ...own }
    return { sessionId, ...this.whole(task, parts) }
  }

  // ── a task somebody does ──

  leaf(task, run = this.store.lastRun(task.id)) {
    const live = task.sessionId && this.conductor.live.get(task.sessionId)
    if (live?.onTask === task.id) return busy(this.turn(task, live))
    const queued = this.queued.get(task.id)
    if (queued) return busy({ ...(queued.paused ? this.ask(task, 'held') : doing({ kind: 'queued', partnerId: task.ownerId })), sessionId: queued.sessionId })
    // Somebody else is to do it now: what became of it before is not where it stands.
    const passedOn = run && task.ownerId !== null && task.ownerId !== run.partnerId
    if (run && !passedOn) return this.handedOut(task, run)
    // Where it was done may be gone, and what came of it is still there to look at.
    if (task.sessionId === null || passedOn) return !passedOn && task.deliveredAt !== null ? this.over(task) : todo
    const request = this.requests.find(row => row.taskId === task.id)
    if (request) return this.ask(task, 'request', request.reason)
    const proposed = this.plans.ofTask(task.id)
    if (proposed) return this.ask(task, 'plan', proposed.title)
    if (this.work.planning(task.sessionId, 0)) return this.ask(task, 'plan', this.registry.openPlan(task.sessionId).content.title)
    // In a conversation of its own whatever waits there is about it.
    const { paused, inputs } = this.registry.isTask(task.sessionId) && this.current(task) ? this.registry.queue(task.sessionId) : { inputs: [] }
    if (inputs.length) return busy(paused ? this.ask(task, 'held') : doing({ kind: 'queued', partnerId: task.ownerId }))
    return this.over(task)
  }

  // Whether it is what the turns of its conversation are about.
  current(task) { return this.board.ofSession(task.sessionId)[0]?.id === task.id }

  over(task, text = '') {
    if (task.deliveredAt !== null) return this.ask(task, 'review', task.result?.text)
    return this.ask(task, 'interrupted', text)
  }

  turn(task, live) {
    const [asked] = this.conductor.pendingInteractions(live.chatId)
    if (asked) return this.asked(task, asked)
    const steps = taskList(this.registry.messagesAfter(task.sessionId, live.taskSince).filter(row => !row.content.agent))
    return doing({ kind: 'working', partnerId: task.ownerId, ...(steps ? { ...countOf(steps), text: steps.find(step => step.state === 'doing')?.text ?? '' } : {}) })
  }

  asked(task, { kind, questions }) { return kind === 'approval' ? this.ask(task, 'approval') : this.ask(task, 'question', questions?.[0]?.question) }

  // ── a task a group handed out ──

  handedOut(task, run) {
    if (['pending', 'running', 'waiting'].includes(run.state)) return busy(this.run(task, run))
    if (task.deliveredAt === null) return task.returns >= RETURNS_MAX ? this.ask(task, 'returns', this.store.lastWordTo(run.groupId, run.partnerId, run.reportId)?.content.text) : this.ask(task, 'interrupted', run.result?.text)
    const check = this.store.checkRun(task.id)
    if (check) {
      const state = this.run(task, check)
      return busy({ ...(state.column === 'confirm' ? state : doing({ ...state.now, kind: 'reviewing', partnerId: check.partnerId })), working: [check.partnerId] })
    }
    const reviewer = this.store.reviewer(run.groupId, task, run)
    // Whoever was to look at it let it lie, or was stopped.
    return reviewer === null || this.still(run.groupId) ? this.ask(task, 'review', task.result?.text) : doing({ kind: 'reviewing', partnerId: reviewer })
  }

  run(task, run) {
    const { partnerId, state, done, total, now: text } = run
    if (state === 'waiting') return doing({ kind: 'waiting', partnerId: run.waitingFor, text: shortened(run.result?.text ?? '', ASK_SHOWN), done, total })
    const asks = this.work.attentionOf(run)
    if (asks?.interactions.length) return this.asked(task, asks.interactions[0])
    if (asks?.requests.length) return this.ask(task, 'request', asks.requests[0].reason)
    if (asks?.plan) return this.ask(task, 'plan', asks.plan.title)
    if (asks) return this.ask(task, 'held')
    const on = run.sessionId && this.work.turnOn(run.id, run.sessionId)
    return doing({ kind: on ? run.request.returned > 0 ? 'returned' : 'working' : 'queued', partnerId, text, done, total })
  }

  // ── a task with parts ──

  whole(task, parts) {
    const group = task.groupId && this.store.get(task.groupId)
    const open = parts.filter(part => part.closed === null).map(part => [part, this.of(part)])
    // The user's word on the whole counts for its parts too, so a conclusion comes first.
    if (task.deliveredAt !== null) return this.ask(task, 'review', task.result?.text)
    // Whatever the user says in the group answers it, so they are to see it before anything else there.
    const question = group && this.store.openQuestion(group.id)
    if (question) return this.ask(task, 'question', question.question, question.options)
    const joining = group && this.requests.find(row => row.groupId === group.id && row.workId === null)
    if (joining) return this.ask(task, 'request', joining.reason)
    const asking = open.find(([, shown]) => shown.ask)
    if (asking) return { column: 'confirm', ask: asking[1].ask }
    if (group?.halt === 'asking') return this.ask(task, 'talked')
    const at = open.find(([, shown]) => shown.column === 'doing')
    if (at) return doing({ ...at[1].now, text: at[0].title, partnerId: at[1].now.partnerId ?? at[0].ownerId })
    const { done, total } = this.board.progress(task.id)
    if (!group) return total > 0 && done === total ? this.ask(task, 'review') : todo
    const lead = group.members.find(member => member.id === task.ownerId && !member.resting)
    if (!lead || group.halt === 'stopped' || this.still(group.id)) return this.ask(task, 'interrupted')
    return doing({ kind: total > 0 && done === total ? 'concluding' : 'working', partnerId: lead.id })
  }

  ask(task, kind, text = '', options = []) {
    return { column: 'confirm', ask: { kind, text: written(text ?? '', ASK_SHOWN), taskId: task.id, title: task.title, returns: task.returns, options } }
  }

  chatOf(sessionId, ownerId) {
    if (this.registry.isTask(sessionId)) return sessionId
    return this.registry.db.one('SELECT id FROM partner_profiles WHERE canonical_session_id = ?', sessionId)?.id ?? ownerId
  }
}
