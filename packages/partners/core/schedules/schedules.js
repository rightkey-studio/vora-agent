// The scheduled tasks (docs/scheduled-tasks/README.md): what a partner is to do at a time the user set. Vora keeps the
// time itself, so they are the same on every engine.
//
// A task belongs to the conversation it was asked for in. When its time has come it is put in line there like any other
// input, and the partner answers there. Times that went by while Vora was closed, or while the conversation could take
// nothing, are made up for once, by the newest. A time that comes while the last one is still being done is left out.
//
// Nobody is there when it is done, so a system ability it needs is asked for whatever the user allows otherwise
// (system/requests.js). The user's own changes come over the RPC (schedules-rpc.js), a partner's through its tools (setting.js).
import { randomUUID } from 'node:crypto'
import { quickModel } from '../engine/capabilities.js'
import { PartnerFeed } from '../engine/feed.js'
import { quoteReference } from '../engine/suggestion.js'
import { tool } from '../engine/tool.js'
import { PartnerError } from '../partners/errors.js'
import { ScheduleStore } from './store.js'
import { isRule, latestBy, momentText, nextAfter, ruleText } from './timing.js'

const CHANNEL = 'schedules'
// A timer does not run on while the computer sleeps, so the clock is looked at this often.
const TICK_MS = 30_000
// Done later than this after its time, it says so.
const LATE_MS = 5 * 60_000
const RUNS_SHOWN = 5
const RESULT_MAX = 60
const DELETED_KEPT = 20
// What a chat may tell that ends a time, or changes who does a task.
const TOLD = new Set(['queue', 'assigned', 'profile', 'removed', 'cleared'])
const INTERRUPTED = '没做完就中断了'

const cut = (text, max) => { const all = [...text.trim()]; return all.length > max ? all.slice(0, max - 1).join('') + '…' : all.join('') }
// The first line of a reply, as the list has room for.
const headline = text => cut(text.split('\n').map(line => line.replace(/[#>*_`~|]+/g, ' ').replace(/\s+/g, ' ').trim()).find(Boolean) ?? '', RESULT_MAX)

/** @typedef {{ taskId: string, runId: string, title: string, dueAt: number, late: boolean, asked: boolean }} Fired - what an input and its timeline row say of the time that began it. */

export class Schedules {
  /** @param {{ conductor: import('../engine/conductor.js').PartnerConductor, clock: typeof import('../groups/limiter.js').systemClock, report?: (error: Error, what: string) => void }} options */
  constructor({ conductor, clock, report = () => {} }) {
    Object.assign(this, { conductor, clock, report, closed: false, begun: false, timer: null })
    this.registry = conductor.registry
    this.store = new ScheduleStore(this.registry, () => clock.now())
    // taskId → what clients were last told of it.
    this.told = new Map()
    // taskId → the rows of one the user deleted, to take it back.
    this.deleted = new Map()
    this.listeners = new Set()
    this.feed = new PartnerFeed(this)
    this.stopObserving = conductor.observe((_chatId, { type }) => { if (TOLD.has(type)) this.lookSoon() })
    conductor.attachSchedules(this)
  }

  /** Settles what was under way when the app stopped, and begins to keep the time; once, when the engines are there. */
  begin() {
    this.begun = true
    this.registry.db.transaction(() => {
      for (const run of this.store.openRuns()) this.takeUp(run)
      // The clock may have been set otherwise meanwhile.
      const now = this.clock.now()
      for (const { id, rule, nextAt } of this.store.all()) {
        const next = nextAt !== null && nextAt > now && rule.repeat !== 'every' ? nextAfter(rule, now) : null
        if (next !== null && next !== nextAt) this.store.update(id, { nextAt: next })
      }
    })
    this.tick()
  }

  // One that never reached the engine is due still; one that did may have done half of it, so it is not done again unasked.
  takeUp({ id, taskId, dueAt, asked, state, messageId }) {
    if (state === 'running') return this.store.updateRun(id, { state: 'failed', result: INTERRUPTED, endedAt: this.clock.now() })
    const { chatId, nextAt } = this.store.get(taskId)
    this.registry.removeInput(this.conductor.sessionOf(chatId), messageId)
    if (asked) return this.store.updateRun(id, { state: 'stopped', endedAt: this.clock.now() })
    this.store.deleteRun(id)
    this.store.update(taskId, { nextAt: Math.min(nextAt ?? Infinity, dueAt) })
  }

  close() {
    this.closed = true
    this.clock.clearTimeout(this.timer)
    this.stopObserving()
    this.feed.close()
  }

  // ── keeping the time ──

  arm() {
    this.clock.clearTimeout(this.timer)
    this.timer = null
    if (this.closed || !this.begun) return
    const now = this.clock.now(), times = this.store.all().flatMap(task => task.nextAt ?? [])
    if (!times.length) return
    const nearest = Math.min(...times.filter(at => at > now))
    this.timer = this.clock.setTimeout(() => this.tick(), Math.min(TICK_MS, nearest - now))
  }

  tick() {
    if (this.closed || !this.begun) return
    const now = this.clock.now()
    for (const task of this.store.all()) if (task.nextAt !== null && task.nextAt <= now) {
      try { this.come(task, now) } catch (error) { this.report(error, `定时任务「${task.title}」没有开始`) }
    }
    this.look()
    this.arm()
  }

  come(task, now) {
    if (this.resting(task)) return
    const next = nextAfter(task.rule, now)
    if (this.openRun(task.id)) {
      // The only time there is waits for the one under way.
      if (next !== null) this.store.update(task.id, { nextAt: next })
      return
    }
    this.fire(task, { dueAt: latestBy(task.rule, task.nextAt, now), nextAt: next })
  }

  openRun(taskId) { return this.store.openRuns().find(run => run.taskId === taskId) ?? null }

  /** @returns {'partner' | 'conversation' | null} what rests, so that the task does not come up: a paused partner, or a conversation put away. */
  resting({ chatId }) {
    if (this.registry.isTask(chatId)) {
      const { archivedAt, projectId } = this.registry.task(chatId)
      if (archivedAt !== null || projectId && this.registry.project(projectId).archivedAt !== null) return 'conversation'
    }
    try { this.conductor.assertSendable(chatId) } catch (error) {
      if (error.code !== 'partner-unavailable') throw error
      return 'partner'
    }
    return null
  }

  // Puts it in line in its conversation. The time it waits for next is written with it, so it never comes up twice for one.
  fire(task, { dueAt, nextAt, asked = false }) {
    const { conductor, registry, store } = this
    const { id: taskId, chatId, title } = task
    const [sessionId, runId] = [conductor.sessionOf(chatId), randomUUID()]
    const fired = { taskId, runId, title, dueAt, late: !asked && this.clock.now() - dueAt > LATE_MS, asked }
    const { partnerId } = conductor.chat(chatId)
    const text = firedText(task, fired, partnerId !== null)
    // Where a quick model answers the user, the primary one does it as any task it is given.
    const beside = !registry.isTask(chatId) && quickModel(registry.capabilities(chatId)).enabled
    const input = {
      clientId: `scheduled:${runId}`, timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
      content: { text, scheduled: fired, inputs: [{ text, grants: { userTask: true, todo: false }, source: { kind: 'host' } }], ...(beside ? { handed: { messageIds: [], text: title } } : {}) },
    }
    const messageId = registry.db.transaction(() => {
      store.addRun({ id: runId, taskId, dueAt, asked })
      if (nextAt !== undefined) store.update(taskId, { nextAt })
      const queued = registry.enqueueInput(sessionId, input).input.id
      store.updateRun(runId, { messageId: queued })
      return queued
    })
    conductor.takeGroupWork(chatId, sessionId, input)
    return { chatId, messageId }
  }

  // ── what the turns of a chat tell ──

  /** An input goes to the engine: `state.scheduled` is the time that began the turn, null for any other. */
  began(state, { content }) {
    Object.assign(state, { scheduled: content.scheduled ?? null, scheduleResult: null })
    if (!content.scheduled) return
    this.store.updateRun(content.scheduled.runId, { state: 'running' })
    this.lookSoon()
  }

  ended(state, { outcome, error }) {
    const { scheduled: fired, scheduleResult: said } = state
    if (!fired) return
    state.scheduled = null
    if (outcome === 'completed') this.settle(fired.runId, said?.failed ? 'failed' : 'done', said?.text ?? this.lastWords(state.sessionId, fired.runId))
    else this.settle(fired.runId, outcome === 'interrupted' ? 'stopped' : 'failed', outcome === 'interrupted' ? '' : headline(error?.message ?? ''))
  }

  /** One that could not go to the engine: nobody is there to send it on, so it is over, and its conversation says so. */
  dropped(chatId, { content }, { error }) {
    const { scheduled: fired } = content
    const message = this.registry.appendMessage(this.conductor.sessionOf(chatId), { clientId: `schedule-missed:${fired.runId}`, role: 'notice', source: 'host', content: { kind: 'schedule-missed', ...fired, message: error?.message ?? '' } })
    this.store.updateRun(fired.runId, { messageId: message.id })
    this.conductor.emit(chatId, { type: 'message', message })
    this.settle(fired.runId, 'failed', headline(error?.message ?? ''))
  }

  lastWords(sessionId, runId) {
    const asked = this.registry.findMessageById(sessionId, this.store.run(runId)?.messageId ?? '')
    return asked ? headline(this.registry.messagesAfter(sessionId, asked.seq).findLast(message => message.role === 'assistant' && message.content.text?.trim())?.content.text ?? '') : ''
  }

  settle(runId, state, result) {
    const run = this.store.run(runId)
    if (!run) return
    this.store.updateRun(runId, { state, result, endedAt: this.clock.now() })
    const { rule, nextAt } = this.store.get(run.taskId)
    // What was to be done once, and is, is nothing to keep.
    if (state === 'done' && rule.repeat === 'once' && nextAt === null) this.store.delete(run.taskId)
    this.lookSoon()
  }

  // ── what clients see ──

  /** @returns {object} A `ScheduledTask` as `client-api` declares it; declarations stay out of the package, so nothing here imports them. */
  shown(task) {
    const { partnerId } = this.conductor.chat(task.chatId)
    return {
      id: task.id, chatId: task.chatId, partnerId, conversation: this.registry.isTask(task.chatId) ? this.registry.task(task.chatId).title : null,
      title: task.title, words: task.words, rule: task.rule, nextAt: task.nextAt, resting: this.resting(task), createdAt: task.createdAt,
      runs: this.store.runs(task.id, RUNS_SHOWN).map(({ id, dueAt, state, messageId, result, createdAt }) => ({ id, at: dueAt, late: createdAt - dueAt > LATE_MS, state, messageId, result })),
    }
  }

  list() {
    this.look()
    return this.store.all().map(task => this.shown(task))
  }

  subscribe(_channel, listener) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  watch() { return this.feed.watch(CHANNEL) }

  wait(cursor, signal) { return this.feed.wait(CHANNEL, cursor, signal) }

  lookSoon() {
    if (this.closed || this.looking) return
    this.looking = true
    queueMicrotask(() => {
      this.looking = false
      if (!this.closed) try { this.look() } catch (error) { this.report(error, '更新定时任务失败') }
    })
  }

  // A time is under way while its input waits or its turn runs. Whatever took it away (the user, a chat begun anew), it is over then.
  goesOn({ id, taskId, state, messageId }) {
    const { sessionId } = this.conductor.chat(this.store.get(taskId).chatId)
    if (!sessionId) return false
    return state === 'running' ? this.conductor.live.get(sessionId)?.scheduled?.runId === id : this.registry.queue(sessionId).inputs.some(input => input.id === messageId)
  }

  // Tells clients what is not as they were told.
  look() {
    if (this.begun) for (const run of this.store.openRuns()) if (!this.goesOn(run)) this.store.updateRun(run.id, { state: 'stopped', endedAt: this.clock.now() })
    const tasks = new Map(this.store.all().map(task => [task.id, this.shown(task)]))
    for (const id of [...this.told.keys()]) if (!tasks.has(id)) {
      this.told.delete(id)
      this.emit({ type: 'removed', taskId: id })
    }
    for (const [id, task] of tasks) {
      const key = JSON.stringify(task)
      if (this.told.get(id) === key) continue
      this.told.set(id, key)
      this.emit({ type: 'task', task })
    }
  }

  emit(event) { for (const listener of this.listeners) try { listener(event) } catch (error) { this.report(error, '定时任务的界面更新失败') } }

  // ── what is changed ──

  /** @returns {number} the next time of a rule that is to be kept from now on. */
  firstOf(rule) {
    if (!isRule(rule)) throw new PartnerError('invalid-schedule', '定时任务的时间无效')
    const at = nextAfter(rule, this.clock.now())
    if (at === null) throw new PartnerError('schedule-past', '这个时间已经过了，换一个以后的时间')
    return at
  }

  add({ chatId, title, words, rule }) { return this.changed(this.store.add({ chatId, title, words, rule, nextAt: this.firstOf(rule) })) }

  /** Another time turns it on: whoever sets one wants it kept. */
  update(id, { on, rule, ...words }) {
    const task = this.store.get(id)
    const kept = rule ?? task.rule
    const nextAt = rule || on === true ? this.firstOf(kept) : on === false ? null : undefined
    return this.changed(this.store.update(id, { ...words, ...(rule && { rule }), ...(nextAt !== undefined && { nextAt }) }))
  }

  changed(task) {
    this.look()
    this.arm()
    return this.shown(task)
  }

  /** What is being done for it goes on; what waits does not begin. */
  delete(id) {
    const { chatId } = this.store.get(id)
    const run = this.openRun(id)
    if (run?.state === 'waiting') {
      this.store.deleteRun(run.id)
      this.conductor.removeQueued(chatId, run.messageId)
    }
    this.deleted.set(id, this.store.delete(id))
    if (this.deleted.size > DELETED_KEPT) this.deleted.delete(this.deleted.keys().next().value)
    this.look()
    this.arm()
  }

  /** Takes a deletion back, while the app has not been closed since. */
  restore(id) {
    const rows = this.deleted.get(id)
    if (!rows) return this.shown(this.store.get(id))
    this.store.restore(rows)
    this.deleted.delete(id)
    return this.changed(this.store.get(id))
  }

  /** Has it done now, beside its times. Asked while it is under way, it leads to that. */
  run(id) {
    const task = this.store.get(id)
    const under = this.openRun(id)
    if (under) return { chatId: task.chatId, messageId: under.messageId }
    if (this.resting(task)) throw new PartnerError('schedule-resting', '伙伴已暂停，或者对话已归档，现在不能执行')
    const place = this.fire(task, { dueAt: this.clock.now(), asked: true })
    this.look()
    return place
  }

  // ── what every partner has, whatever the user lets it set ──

  /** Those a partner is to do. */
  of(partnerId) { return this.store.all().filter(task => this.conductor.chat(task.chatId).partnerId === partnerId) }

  tools(state) {
    return [
      tool('scheduled_task_list', '查你名下的定时任务：编号、时间、内容、下一次和上一次的结果。用户问起，或者要改、要停某一个之前用。', {}, [], () => ({ now: momentText(this.clock.now()), tasks: this.of(state.partnerId).map(task => this.described(task)) })),
      tool('scheduled_task_result', '只在定时任务到点的那一轮用：把结果告诉用户以后，记一句话的结果，显示在定时任务列表里。没做成也要用，写原因。', {
        result: { type: 'string', description: '结果，一句话，不超过 20 个字，比如「12 条，2 条着急」。没做成就写原因，比如「打不开反馈后台」' },
        failed: { type: 'boolean', description: '没做成时填 true' },
      }, ['result'], ({ result, failed = false }) => {
        if (!state.scheduled) throw new PartnerError('not-now', '这一轮不是定时任务，不用记结果')
        state.scheduleResult = { text: headline(result), failed }
        return { noted: true }
      }),
    ]
  }

  described(task) {
    const [last] = this.store.runs(task.id, 1), resting = this.resting(task)
    return {
      id: task.id.slice(0, 8), title: task.title, when: ruleText(task.rule), content: task.words, next: task.nextAt === null ? '已暂停' : momentText(task.nextAt),
      ...(resting && { note: resting === 'partner' ? '你已暂停，恢复以前不会执行' : '它的对话已归档，恢复以前不会执行' }), ...(last && { last: { at: momentText(last.dueAt), state: STATES[last.state], result: last.result } }),
    }
  }
}

const STATES = { waiting: '在排队', running: '正在做', done: '做完了', failed: '没做成', stopped: '被停下了' }

// What the partner is told when the time has come. The words are what the user agreed to; nothing else is asked for.
function firedText({ title, words, rule }, { dueAt, late, asked }, partnered) {
  return `<host-notice>\n${[
    asked ? `用户让你现在就做一次定时任务「${quoteReference(title)}」（平时：${ruleText(rule)}）。` : `定时任务「${quoteReference(title)}」到点了（${ruleText(rule)}）。`,
    late && `本来该在 ${momentText(dueAt)} 做，那时电脑关着或者你在休息，现在补上这一次。`,
    `用户当时定下要做的事：\n> ${quoteReference(words).replace(/\n/g, '\n> ')}`,
    '现在就做这一件，别的不做，也不要再设定时任务。用户多半不在旁边：能自己定的就自己定，做完像平时说话一样直接说结果，不要提这条通知。没做成就说清楚卡在哪里。',
    partnered && '说完以后用 scheduled_task_result 记一句结果。',
  ].filter(Boolean).join('\n\n')}\n</host-notice>`
}
