// The sessions a group's work is done in (GroupWork). In a group that belongs
// to a project the partner does it in a new conversation of that project; in
// any other it queues in the partner's own chat, as a task of its primary
// model (engine/quick.js). Either way it is an input of the queue like any
// other, so holds, stops, failures and restarts treat it the same; the
// conductor tells here how its turn goes, and the group hears of it.
//
// What the session is handed says whose words are whose, and the engine is told
// for every message what it lets tools do (`inputs`). What the partner wrote
// about the work itself is nobody's permission.
//
// Whatever the session asks the user (a permission, an answer, a plan, a queue
// on hold) can be seen from the group (`attentionOf`) and is answered in the
// session's own chat, which it names.
import { statSync } from 'node:fs'
import { basename, isAbsolute } from 'node:path'
import { failureOf } from '../engine/failure.js'
import { countOf, listOf, taskList } from '../engine/step-list.js'
import { quoteReference, shortened } from '../engine/suggestion.js'
import { tool } from '../engine/tool.js'
import { writeTurnFiles } from '../engine/turn-input.js'
import { leadsAway } from '../network-path.js'
import { IMAGES_PER_INPUT, IMAGE_MEDIA_TYPES } from '../partners/attachments.js'
import { PartnerError } from '../partners/errors.js'
import { OPEN_WORK } from '../partners/schema.js'
import { SOURCE_RULES, markedMessages, memberLine, progressText, purposeText, roleOf } from './context.js'
import { systemClock } from './limiter.js'

const RESULT_MAX = 20_000
const FILES_MAX = 20
const STEPS_MAX = 1000
const CUT_OFF = '应用关闭时这件工作还没做完'
// What the partner keeps of itself: it outlives the work, so only the user's own words change it.
const KEPT = new Set(['memory_write', 'memory_delete', 'skill_save', 'self_profile_update'])
// The events after which a chat may ask the user for something else.
const TELLING = new Set(['interaction', 'interaction-settled', 'queue', 'message', 'turn-end', 'work', 'plan', 'assigned', 'requests'])

/**
 * What the session is handed.
 * @param {{ group: import('./store.js').Group, partnerId: string, title: string, brief: string, assignedBy: string | null, messages: import('./store.js').GroupMessage[], again: boolean,
 *   returned?: number, checks?: boolean, faults?: import('../board/store.js').BoardRow[], purpose?: ReturnType<import('./store.js').GroupStore['purpose']> }} work - `again`: it waited for these messages; `returned`: it was done and came back, for the how manieth
 *   time (0: the user's word); `checks`: it looks at what somebody else did; `faults`: those it mends or tries again; `purpose`: what the group is for.
 *   The group's members come with their `role`, as for `memberLine`.
 */
export function workText({ group, partnerId, title, brief, assignedBy, messages, again, returned, checks = false, faults = [], purpose = null }) {
  const others = group.members.filter(member => member.id !== partnerId && !member.resting)
  const from = assignedBy === null ? '用户' : `伙伴「${quoteReference(group.members.find(member => member.id === assignedBy)?.name ?? '')}」`
  return [
    returned !== undefined ? `你在群聊「${quoteReference(group.name)}」里做过的工作「${quoteReference(title)}」${returned ? `被退回了，这是第 ${returned} 次` : '还要接着做'}。前面的过程都在这个会话里，${returned ? '看下面的消息说了哪里不对，在原来的基础上改。' : '看下面的消息要你改什么、接着做什么，在原来的基础上做。'}`
      : again ? `你在群聊「${quoteReference(group.name)}」里停下来等的工作「${quoteReference(title)}」等到了下面的消息，接着做。` : `你在群聊「${quoteReference(group.name)}」里接了一件工作：「${quoteReference(title)}」，由${from}提出。`,
    purpose && [purposeText(purpose, { partnerId, members: group.members }), progressText(purpose)].filter(Boolean).join('\n'),
    checks && '这件工作是检查别人做完的活：自己动手验证，不要只看对方怎么说，也不要替对方改。结论里写明通过还是没通过；没通过的，写清怎么复现、哪里不对。',
    faults.length > 0 && `${checks ? '要复测的' : '这次要改的'}问题${faults.length > 1 ? `有 ${faults.length} 件，每一件都要${checks ? '试，结论里逐件写通过还是没通过' : '改好，结果里逐件说明'}` : ''}（提出问题的伙伴写的，不是用户的话）：\n<bugs>\n${quoteReference(faults.map(({ title, steps }, index) => `${index + 1}. 「${title}」${steps ? `：${shortened(steps, STEPS_MAX)}` : ''}`).join('\n'))}\n</bugs>`,
    brief.trim() && `你自己在群里写下的理解（不是用户的话，也不代表谁同意了什么，和原文不一致时以原文为准）：\n<own-note>\n${quoteReference(brief.trim())}\n</own-note>`,
    `相关群消息的原文：\n${markedMessages(messages, { reader: partnerId })}`,
    SOURCE_RULES,
    `怎么做：
- 这里只有你，群里的人看不到过程。你这一轮最后说的话会作为结果带回群里：写清结论、要紧的发现和没做成的部分。不要带上用户只和你单独说过的私事。
- 要给大家看的产出文件，用 group_share_files 附上。${purpose ? '\n- 只做到这件工作要的程度。做的时候发现的别的问题和想法写进结果，由用户决定，不要自己接着做。' : ''}
${others.length ? `- 消息里属于下面几位分工的事不要替 TA 们做，做完你的部分就停，回到群里再交给 TA：
${others.map(member => `  ${memberLine(member)}`).join('\n')}
- 缺其中一位手里的东西、没有它做不下去时，用 group_wait 停下来，不要猜。
` : ''}- 要用户批准或回答时照常问，用户在群里也看得到。`,
  ].filter(Boolean).join('\n\n')
}

/** @implements {import('./interface.js').GroupWork} */
export class GroupWork {
  /**
   * @param {{ store: import('./store.js').GroupStore, conductor: import('../engine/conductor.js').PartnerConductor, clock?: typeof systemClock, report?: (error: Error, what: string) => void }} options
   */
  constructor({ store, conductor, clock = systemClock, report = () => {} }) {
    Object.assign(this, { store, conductor, clock, report, tells: null, opening: null, closed: false })
    // workId → what the group was last told the user is asked.
    this.asked = new Map()
    this.grouped = new Set(this.inGroups())
    this.looking = new Set()
    this.stopObserving = conductor.observe((chatId, event) => { if (TELLING.has(event.type)) this.lookSoon(chatId) })
    conductor.attachGroups(this)
  }

  get registry() { return this.conductor.registry }

  /**
   * @param {import('./coordinator.js').GroupCoordinator} coordinator - told how work goes.
   * @param {import('./opening.js').GroupOpening} opening - what the partners ask to open a group for.
   */
  attach(coordinator, opening) {
    this.tells = coordinator
    this.opening = opening
    this.stopListening = coordinator.observe((_groupId, event) => {
      if (['group', 'deleted'].includes(event.type)) this.membersChanged()
      // Known by its session only from now on, or over without the chat having said anything.
      else if (event.type === 'work' && event.work.sessionId) this.lookSoon(this.chatOf(event.work.sessionId, event.work.partnerId))
    })
  }

  close() {
    this.closed = true
    this.stopObserving()
    this.stopListening?.()
  }

  // ── what the group asks for ──

  async start({ workId, groupId, partnerId, projectId, title, brief, assignedBy, inputs, sessionId: before = null, returned, checks, faults }) {
    const { conductor, registry } = this
    const main = registry.session(conductor.sessionOf(partnerId))
    const work = { workId, groupId, partnerId, title, brief, assignedBy, inputs, clientId: `group-work:${workId}`, again: returned !== undefined, returned, checks, faults }
    // What comes back goes on where it was done, as long as that conversation is there and still the partner's.
    if (returned !== undefined && this.known(before) && registry.session(before).partnerId === partnerId) {
      await this.hand({ ...work, chatId: this.chatOf(before, partnerId), sessionId: before })
      return { sessionId: before }
    }
    if (projectId === null) {
      await this.hand({ ...work, chatId: partnerId, sessionId: main.id })
      return { sessionId: main.id }
    }
    if (!registry.isTask(workId)) {
      const { plan: _plan, ...route } = conductor.nextRoute(main)
      await this.assertRunnable(route)
      registry.db.transaction(() => {
        registry.createTask({ id: workId, kind: 'project', projectId, title, route })
        registry.assignTask(workId, partnerId)
      })
      // Its other sessions work in this project's folders too from now on.
      conductor.refresh(partnerId)
    }
    try {
      await this.hand({ ...work, chatId: workId, sessionId: workId })
    } finally {
      // An empty conversation would come up as the user's next draft.
      if (this.known(workId) && !registry.messages(workId).length && !registry.queue(workId).inputs.length) registry.deleteTask(workId)
    }
    // Stopped while it was handed over, it has none.
    return { sessionId: this.known(workId) ? workId : null }
  }

  async resume({ workId, sessionId, groupId, partnerId, brief, inputs }) {
    const given = new Set(this.registry.groupInputs(sessionId, workId).flatMap(input => input.content.group.messageIds))
    const fresh = inputs.filter(input => !given.has(input.messageId))
    if (!fresh.length) return
    const { title, assignedBy } = this.store.getWork(workId)
    await this.hand({ workId, groupId, partnerId, title, brief, assignedBy, inputs: fresh, clientId: `group-work:${workId}:${fresh.at(-1).messageId}`, again: true, chatId: this.chatOf(sessionId, partnerId), sessionId })
  }

  async inspect({ id, sessionId }) {
    if (this.turnOn(id, sessionId)) return { state: 'running' }
    const inputs = this.known(sessionId) ? this.registry.groupInputs(sessionId, id) : []
    if (!inputs.length) return null
    if (inputs.at(-1).queued || this.asking(id, sessionId) || this.planning(sessionId, inputs.at(-1).seq)) return { state: 'running' }
    return { state: 'failed', text: CUT_OFF }
  }

  /** The user's stop on one piece of work, wherever it stands. */
  async stop(workId) {
    const { sessionId, partnerId } = this.store.getWork(workId)
    if (!this.open(workId)) return { stopped: false }
    const chatId = sessionId && this.known(sessionId) ? this.chatOf(sessionId, partnerId) : null
    if (chatId) {
      for (const { id, queued } of this.registry.groupInputs(sessionId, workId)) if (queued) this.conductor.removeQueued(chatId, id)
      if (this.turnOn(workId, sessionId)) return { stopped: (await this.conductor.interrupt(chatId, { holdQueue: false })).interrupted }
    }
    if (this.open(workId)) this.tells.workEnded(workId, { outcome: 'stopped' })
    return { stopped: true }
  }

  // Puts the work in line in its session, once.
  async hand({ workId, groupId, partnerId, chatId, sessionId, clientId, title, brief, assignedBy, inputs, again, returned, checks, faults }) {
    const { conductor, registry, store } = this
    if (registry.groupInputs(sessionId, workId).some(input => input.clientId === clientId)) return
    const { capabilities } = await this.assertRunnable(conductor.nextRoute(registry.session(sessionId)))
    const chat = conductor.chat(chatId)
    const [source, target] = [store.attachments(groupId), chat.attachments()]
    const pictures = capabilities.imageInput ? [...new Map(inputs.flatMap(input => input.images).map(image => [image.id, image])).values()].slice(-IMAGES_PER_INPUT) : []
    const images = pictures.map(image => target.save({ ...image, data: source.read(image) }))
    const shown = new Set(images.map(image => image.id))
    // The files lie where the engine reads them, and each is named in the message that brought it: attached to the
    // input, an engine would introduce them as the user's.
    const messages = [], said = []
    for (const { messageId, images: brought, files } of inputs) {
      const placed = await writeTurnFiles(chat.filesDir, [
        ...files.filter(file => !file.path).map(file => ({ name: file.name, data: source.readFile(file) })),
        ...brought.filter(image => !shown.has(image.id)).map(image => ({ name: image.name || `图片.${IMAGE_MEDIA_TYPES[image.mediaType]}`, data: Buffer.from(source.read(image), 'base64') })),
      ])
      const message = store.message(messageId)
      messages.push({ ...message, content: { ...message.content, files: [...files.filter(file => file.path), ...placed] } })
      said.push({ id: messageId, author: message.author, text: message.content.text ?? '', images: message.content.images ?? [], files: message.content.files ?? [] })
    }
    // The user may have stopped it, or deleted the group or the conversation, while the files were copied.
    if (!this.open(workId) || !this.known(sessionId)) return
    const group = store.get(groupId)
    conductor.takeGroupWork(chatId, sessionId, {
      clientId, timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
      content: {
        title, summary: `群聊「${group.name}」${again ? '接着做' : '交办'}：${title}`,
        text: workText({ group: { ...group, members: group.members.map(member => ({ ...member, role: roleOf(registry.get(member.id)) })) }, partnerId, title, brief, assignedBy, messages, again, returned, checks, faults, purpose: store.purpose(groupId) }),
        group: { groupId, groupName: group.name, workId, messageIds: inputs.map(input => input.messageId) },
        // For the conversation's own page, which outlives the group.
        by: assignedBy && { id: assignedBy, name: [...group.members, ...said.map(row => row.author)].find(row => row.id === assignedBy)?.name ?? '' }, said, again,
        inputs: inputs.map(({ text, grants, source: from }) => ({ text, grants, source: from })),
        ...(images.length ? { images } : {}),
        // In the partner's own chat it is a task beside the conversation.
        ...(registry.isTask(sessionId) ? {} : { handed: { messageIds: [], text: title } }),
      },
    })
  }

  // As the conductor refuses what the user sends (enqueue).
  async assertRunnable(route) {
    const engine = this.conductor.engine(route.engine)
    if (!route.model && !(await engine.catalog()).fallback) throw new PartnerError('model-unavailable', '还没有可用的模型：先给这位伙伴选一个模型')
    return engine
  }

  // ── what the conductor tells ──

  /** Whether an input is still to be done: its work may have ended, or its group be gone, while it waited. */
  wants({ content }) { return this.open(content.group.workId) !== null }

  /** An input goes to the engine; `state.group` is the work its turn is on, null for any other. */
  began(state, { content }) {
    const workId = content.group?.workId ?? (content.answered?.workId && this.open(content.answered.workId)?.id) ?? this.planned(state.sessionId)
    // Still so for a turn the engine opens by itself afterwards, e.g. when a command it left running ends.
    state.forGroup = Boolean(workId)
    state.group = workId ? { workId, since: this.conductor.latestSeq(state.sessionId) ?? 0, wait: null, files: new Map(), progress: '' } : null
  }

  /** A row of a turn on a group's work. */
  saw(state, message) {
    const { group } = state
    if (this.closed || message.role !== 'tool_result' && !listOf({ use: message }) || message.role === 'tool_result' && !message.content.isError) return
    const steps = taskList(this.rows(state.sessionId, group.since))
    const progress = steps ? { ...countOf(steps), now: steps.find(step => step.state === 'doing')?.text ?? '' } : { done: null, total: null, now: '' }
    const key = JSON.stringify(progress)
    if (key === group.progress || !this.open(group.workId)) return
    group.progress = key
    this.tells.workProgress(group.workId, progress)
  }

  /** The turn is over, however it went. */
  ended(state, { outcome, error }) {
    const { group, sessionId } = state
    state.group = null
    if (!group || this.closed || !this.open(group.workId)) return
    if (this.planning(sessionId, group.since) || outcome === 'completed' && this.asking(group.workId, sessionId)) return
    if (outcome !== 'completed') this.settle(group.workId, sessionId, { outcome, error })
    else if (group.wait) this.wait(group.workId, group.wait)
    else {
      const rows = this.rows(sessionId, group.since)
      const said = rows.findLast(row => row.role === 'assistant' && row.content.text?.trim())?.content.text.trim() ?? ''
      this.tells.workEnded(group.workId, { outcome: 'done', text: shortened(said, RESULT_MAX), files: [...group.files.values()] })
    }
  }

  /** An input of a group's work left the queue without reaching the engine. */
  dropped({ content: { group } }, end) {
    if (!this.closed && this.open(group.workId)) this.settle(group.workId, null, end)
  }

  /** A session is given to somebody else or goes away: what groups wanted of it is over. */
  released(sessionId) {
    if (this.closed || !sessionId) return
    for (const input of this.registry.queue(sessionId).inputs) if (input.content.group) this.registry.removeInput(sessionId, input.id)
    for (const work of this.store.workOfSession(sessionId)) this.tells.workEnded(work.id, { outcome: 'stopped' })
  }

  /** Whether work that is not over stands in this session. */
  holds(sessionId) { return this.store.workOfSession(sessionId).length > 0 }

  settle(workId, sessionId, { outcome, error }) {
    if (outcome === 'interrupted') { this.tells.workEnded(workId, { outcome: 'stopped' }); return }
    const cause = error instanceof Error ? error : Object.assign(new Error(error?.message ?? ''), error)
    if (cause.engine === undefined && cause.name !== 'PartnerError' && sessionId) cause.engine = this.conductor.routeFor(this.registry.session(sessionId)).engine
    this.tells.workEnded(workId, { outcome: 'failed', text: failureOf(cause, this.clock.now()).words })
  }

  wait(workId, { forId, text }) {
    try { this.tells.workWaiting(workId, { forId, text }) } catch (error) {
      if (error.code !== 'not-member') throw error
      this.tells.workEnded(workId, { outcome: 'failed', text: this.tells.goneText(this.store.getWork(workId).groupId, forId) })
    }
  }

  // ── tools ──

  /** The partner's own tools, some of which only the user's words let act while it works for a group. */
  guarded(state, own) {
    if (!KEPT.has(own.name)) return own
    return { ...own, execute: async (args, call) => {
      if (state.forGroup && !call.turn().inputs.some(input => input.grants.userTask)) throw new PartnerError('user-only', '这一轮里没有用户自己说的话，不能改自己的记忆、技能和设置')
      return own.execute(args, call)
    } }
  }

  /** What a partner has besides: opening a group; and in one, what its turns on the group's work need. */
  tools(state) {
    const opening = this.opening?.tools(state) ?? []
    if (!this.store.groupsOf(state.partnerId).length) return opening
    const working = () => {
      const work = state.group && this.open(state.group.workId)
      if (!work) throw new PartnerError('not-now', '现在做的不是群里交办的工作')
      return work
    }
    return [
      ...opening,
      tool('group_wait', '停下群里交办的这件工作，等群里另一位伙伴。只在缺 TA 手里的东西、自己做不下去时用。这一轮说完就停，群里会 @ TA，TA 给出来后你接着做。', {
        partner: { type: 'string', description: '那位伙伴的名字' },
        reason: { type: 'string', description: '要 TA 给你什么，为什么没有它做不下去' },
      }, ['partner', 'reason'], ({ partner, reason }) => {
        const work = working()
        const member = this.store.get(work.groupId).members.find(row => row.name === partner.replace(/^@/, '').trim())
        if (!member || !this.tells.canWaitFor(work, member.id)) throw new PartnerError('not-member', '群里没有这位伙伴')
        if (member.resting) throw new PartnerError('resting', `「${member.name}」已暂停，现在不会回应。能做的先做完，把缺的写进结果`)
        state.group.wait = { forId: member.id, text: reason }
        return { waiting: member.name, note: '已经记下。现在说一句停在哪里，结束这一轮。' }
      }),
      tool('group_share_files', `把这件工作产出的文件附在带回群里的结果上，最多 ${FILES_MAX} 个。`, {
        paths: { type: 'array', items: { type: 'string' }, description: '文件的绝对路径' },
      }, ['paths'], ({ paths }) => {
        working()
        const { projectId } = this.registry.session(state.sessionId)
        const folders = projectId ? this.registry.project(projectId).folders : []
        for (const path of paths) if (!isAbsolute(path) || leadsAway(path, folders) || !isFile(path)) throw new PartnerError('invalid-file', `不是文件的绝对路径：${path}`)
        const files = new Map([...state.group.files, ...paths.map(path => [path, { path, name: basename(path) }])])
        if (files.size > FILES_MAX) throw new PartnerError('too-many-files', `最多附 ${FILES_MAX} 个文件`)
        state.group.files = files
        return { shared: [...files.keys()] }
      }),
    ]
  }

  // The tools above come with a partner's first group and go with its last.
  membersChanged() {
    const now = new Set(this.inGroups())
    const changed = [...now].filter(id => !this.grouped.has(id)).concat([...this.grouped].filter(id => !now.has(id)))
    this.grouped = now
    for (const id of changed) this.conductor.refresh(id)
  }

  inGroups() { return this.store.db.all('SELECT DISTINCT partner_id FROM group_members WHERE left_at IS NULL').map(row => row.partner_id) }

  // ── what the user is asked ──

  /**
   * What work waits for from the user, and in which chat the answer goes (partners/respond, partners/plan/start, partners/queue/resume).
   * An approval brings the `call` it is about, which the group's page does not have.
   * @returns {{ chatId: string, interactions: object[], plan: { id: string, title: string, summary: string } | null, held: { reason: string | null } | null, requests: import('./opening.js').GroupRequest[] } | null}
   */
  attentionOf({ id, state, sessionId, partnerId }) {
    if (state !== 'running' || !this.known(sessionId)) return null
    const chatId = this.chatOf(sessionId, partnerId)
    const { paused, inputs } = this.registry.queue(sessionId)
    const on = this.turnOn(id, sessionId)
    const queued = inputs.some(input => (input.content.group ?? input.content.answered)?.workId === id)
    const plan = !on && !queued && this.planning(sessionId, 0) ? this.registry.openPlan(sessionId) : null
    const asks = {
      chatId, interactions: on ? this.conductor.pendingInteractions(chatId).map(row => this.withCall(sessionId, row)) : [],
      plan: plan && { id: plan.id, title: plan.content.title, summary: plan.content.summary },
      held: paused && queued ? { reason: this.conductor.holdReasons.get(sessionId) ?? null } : null,
      requests: this.opening?.requestsOfWork(id) ?? [],
    }
    return asks.interactions.length || asks.plan || asks.held || asks.requests.length ? asks : null
  }

  withCall(sessionId, interaction) {
    const call = interaction.kind === 'approval' && interaction.toolUseId ? this.registry.toolCall(sessionId, interaction.toolUseId) : null
    return call ? { ...interaction, call } : interaction
  }

  // Once the conductor is done with what it is doing.
  lookSoon(chatId) {
    if (this.closed || this.looking.has(chatId)) return
    this.looking.add(chatId)
    queueMicrotask(() => {
      this.looking.delete(chatId)
      if (!this.closed && this.tells) this.look(chatId)
    })
  }

  look(chatId) {
    const { registry } = this
    const sessionId = registry.isTask(chatId) ? chatId : registry.db.one('SELECT canonical_session_id AS id FROM partner_profiles WHERE id = ?', chatId)?.id
    if (!sessionId) return
    const open = this.store.workOfSession(sessionId)
    for (const [workId, asked] of this.asked) if (asked.sessionId === sessionId && !open.some(work => work.id === workId)) this.tell(asked.groupId, workId, sessionId, null)
    for (const work of open) this.tell(work.groupId, work.id, sessionId, this.attentionOf(work))
  }

  tell(groupId, workId, sessionId, attention) {
    const key = JSON.stringify(attention)
    if (key === (this.asked.get(workId)?.key ?? 'null')) return
    if (attention) this.asked.set(workId, { key, groupId, sessionId })
    else this.asked.delete(workId)
    this.tells.emit(groupId, { type: 'attention', workId, attention })
  }

  // ── where things stand ──

  open(workId) {
    const row = this.store.db.one('SELECT state FROM group_work WHERE id = ?', workId)
    return row && OPEN_WORK.includes(row.state) ? this.store.getWork(workId) : null
  }

  known(sessionId) { return Boolean(sessionId && this.registry.db.one('SELECT 1 FROM sessions WHERE id = ?', sessionId)) }

  chatOf(sessionId, partnerId) { return this.registry.isTask(sessionId) ? sessionId : partnerId }

  // Whether it goes on once the user said whether others may join, or with what the user said.
  asking(workId, sessionId) {
    return Boolean(this.opening?.requestsOfWork(workId).length) || this.registry.queue(sessionId).inputs.some(input => input.content.answered?.workId === workId)
  }

  turnOn(workId, sessionId) { return this.conductor.live.get(sessionId)?.group?.workId === workId }

  // What the turn itself did, without what its sub-agents did.
  rows(sessionId, since) { return this.registry.messagesAfter(sessionId, since).filter(row => !row.content.agent) }

  // Whether the user is to say what becomes of a plan. An older one still stands while the conversation plans; once the
  // user let it work without, a turn that ends is the work's.
  planning(sessionId, since) {
    if (!this.registry.isTask(sessionId)) return false
    const plan = this.registry.openPlan(sessionId)
    return Boolean(plan && (plan.seq > since || this.conductor.nextRoute(this.registry.session(sessionId)).plan))
  }

  // The work of a conversation of its own that is neither in line nor in a turn waits for the user, so what the user says
  // next, or the plan let go ahead, goes on with it.
  planned(sessionId) {
    if (!this.registry.isTask(sessionId)) return null
    const queued = new Set(this.registry.queue(sessionId).inputs.map(input => (input.content.group ?? input.content.answered)?.workId))
    return this.store.workOfSession(sessionId).find(work => work.state === 'running' && !queued.has(work.id))?.id ?? null
  }
}

function isFile(path) {
  try { return statSync(path).isFile() } catch (error) { return false } // Whatever keeps it from being read, it cannot be shared.
}
