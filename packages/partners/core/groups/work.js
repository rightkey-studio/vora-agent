// The sessions a group's work is done in (GroupWork): a conversation of its
// own for each matter (`errand` of the registry), in the group's project if it
// has one, which the partner goes on in when there is more to do on the same.
// The work is an input of its queue like any other, so holds, stops, failures
// and restarts treat it the same; the conductor tells here how its turn goes,
// and the group hears of it. The partner's own chat only keeps that it began
// and what came of it (engine/errand.js), written before the group is told.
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
import { errandContent } from '../engine/errand.js'
import { failureOf } from '../engine/failure.js'
import { countOf, listOf, taskList } from '../engine/step-list.js'
import { quoteReference, shortened } from '../engine/suggestion.js'
import { tool } from '../engine/tool.js'
import { writeTurnFiles } from '../engine/turn-input.js'
import { leadsAway } from '../network-path.js'
import { IMAGES_PER_INPUT, IMAGE_MEDIA_TYPES } from '../partners/attachments.js'
import { PartnerError } from '../partners/errors.js'
import { OPEN_WORK } from '../partners/schema.js'
import { sourceRules, STUCK, markedMessages, memberLine, purposeText, roleOf } from './context.js'
import { systemClock } from './limiter.js'

const RESULT_MAX = 20_000
const FILES_MAX = 20
const ERRANDS_MAX = 200
const ERRAND_STATES = new Set(['running', 'done', 'failed', 'stopped'])
const CUT_OFF = '应用关闭时这件工作还没做完'
// What the partner keeps of itself: it outlives the work, so only the user's own words change it.
const KEPT = new Set(['memory_write', 'memory_delete', 'skill_save', 'self_profile_update', 'user_name_set'])
// Some of it a partner does by the way, and its work is no worse without.
const BY_THE_WAY = new Set(['memory_write', 'memory_delete', 'skill_save'])
// The events after which a chat may ask the user for something else.
const TELLING = new Set(['interaction', 'interaction-settled', 'queue', 'message', 'turn-end', 'work', 'plan', 'assigned', 'requests'])

/**
 * What the session is handed.
 * @param {{ group: import('./store.js').Group, partnerId: string, title: string, brief: string, assignedBy: string | null, messages: import('./store.js').GroupMessage[], again: boolean,
 *   more?: boolean, purpose?: ReturnType<import('./store.js').GroupStore['purpose']> }} work - `again`: it waited for these messages; `more`: it was over, and there is more to do on it; `purpose`: what the group is for.
 *   The group's members come with their `role`, as for `memberLine`.
 */
export function workText({ group, partnerId, title, brief, assignedBy, messages, again, more = false, purpose = null }) {
  const others = group.members.filter(member => member.id !== partnerId && !member.resting)
  const from = assignedBy === null ? '用户' : `伙伴「${quoteReference(group.members.find(member => member.id === assignedBy)?.name ?? '')}」`
  return [
    more ? `你在群聊「${quoteReference(group.name)}」里做过的工作「${quoteReference(title)}」还要接着做。前面的过程都在这个会话里，看下面的消息要你改什么、接着做什么，在原来的基础上做。`
      : again ? `你在群聊「${quoteReference(group.name)}」里停下来等的工作「${quoteReference(title)}」等到了下面的消息，接着做。` : `你在群聊「${quoteReference(group.name)}」里接了一件工作：「${quoteReference(title)}」，由${from}提出。`,
    purpose && purposeText(purpose, { partnerId, members: group.members }),
    brief.trim() && `你自己在群里写下的理解（不是用户的话，也不代表谁同意了什么，和原文不一致时以原文为准）：\n<own-note>\n${quoteReference(brief.trim())}\n</own-note>`,
    `相关群消息的原文：\n${markedMessages(messages, { reader: partnerId })}`,
    sourceRules(),
    `怎么做：
- 这里只有你，群里的人看不到过程。你这一轮最后说的话会作为结果带回群里：写清结论、要紧的发现和没做成的部分。不要带上用户只和你单独说过的私事。
- 先动手试一次，不要先回群里讨论能不能做、有没有授权。能不能做，试了就知道。
- 结束前用 group_result 报告结果：真的做成了才报 done。一次没成、换个办法可能成的报 failed。缺工具、没授权、被权限拦下、要用户决定的，第一次碰到就报 stuck，不要换着办法再试，也不要让别的伙伴替你传话要授权。
- 你自己的头像、名字、岗位和其他资料，在群里接的活里改不了：只有用户打开和你的单聊、在那里亲口让你改才算，在群里同意没有用。交办的就是这件事时直接报 stuck，原因选 alone，结果里写明要用户去单聊里说，不要请用户在群里确认。
- 要给大家看的产出文件，用 group_share_files 附上。${purpose ? '\n- 只做到这件工作要的程度。做的时候发现的别的问题和想法写进结果，由用户决定，不要自己接着做。' : ''}
${others.length ? `- 消息里属于下面几位分工的事不要替 TA 们做，做完你的部分就停，回到群里再交给 TA：
${others.map(member => `  ${memberLine(member)}`).join('\n')}
- 缺其中一位手里的东西、没有它做不下去时，用 group_wait 停下来，不要猜。
` : ''}- 要用户允许或回答时照常问，用户在群里也看得到。`,
  ].filter(Boolean).join('\n\n')
}

/** @implements {import('./interface.js').GroupWork} */
export class GroupWork {
  /**
   * @param {{ store: import('./store.js').GroupStore, conductor: import('../engine/conductor.js').PartnerConductor, clock?: typeof systemClock, report?: (error: Error, what: string) => void }} options
   */
  constructor({ store, conductor, clock = systemClock, report = () => {} }) {
    Object.assign(this, { store, conductor, clock, report, tells: null, requests: null, closed: false })
    // workId → what the group was last told the user is asked.
    this.asked = new Map()
    this.looking = new Set()
    this.stopObserving = conductor.observe((chatId, event) => { if (TELLING.has(event.type)) this.lookSoon(chatId) })
    conductor.attachGroups(this)
  }

  get registry() { return this.conductor.registry }

  /**
   * @param {import('./coordinator.js').GroupCoordinator} coordinator - told how work goes.
   * @param {import('../system/requests.js').SystemRequests} requests - what the partners may do besides, and what they ask the user for.
   */
  attach(coordinator, requests) {
    this.tells = coordinator
    this.requests = requests
    this.stopListening = coordinator.observe((_groupId, event) => {
      // Known by its session only from now on, or over without the chat having said anything.
      if (event.type === 'work' && event.work.sessionId) this.lookSoon(event.work.sessionId)
    })
  }

  close() {
    this.closed = true
    this.stopObserving()
    this.stopListening?.()
  }

  // ── what the group asks for ──

  async start({ workId, groupId, partnerId, projectId, title, brief, assignedBy, inputs, sessionId: before = null }) {
    const { conductor, registry } = this
    const main = registry.session(conductor.sessionOf(partnerId))
    const work = { workId, groupId, partnerId, title, brief, assignedBy, inputs, clientId: `group-work:${workId}`, again: false }
    // More of the same goes on where it was done, as long as that conversation is there and still the partner's.
    if (this.ownConversation(before, partnerId)) {
      await this.hand({ ...work, more: true, sessionId: before })
      return { sessionId: before }
    }
    if (!registry.isTask(workId)) {
      await this.assertRunnable(conductor.nextRoute(main))
      const { name: groupName } = this.store.get(groupId)
      conductor.startConversation({ id: workId, projectId, partnerId, title, errand: { groupId, groupName, by: assignedBy && { id: assignedBy, name: registry.get(assignedBy).name } } })
    }
    try {
      await this.hand({ ...work, sessionId: workId })
    } finally {
      registry.dropEmptyTask(workId)
    }
    // Stopped while it was handed over, it has none.
    return { sessionId: this.known(workId) ? workId : null }
  }

  async resume({ workId, sessionId, groupId, partnerId, brief, inputs }) {
    const given = new Set(this.registry.groupInputs(sessionId, workId).flatMap(input => input.content.group.messageIds))
    const fresh = inputs.filter(input => !given.has(input.messageId))
    if (!fresh.length) return
    const { title, assignedBy } = this.store.getWork(workId)
    await this.hand({ workId, groupId, partnerId, title, brief, assignedBy, inputs: fresh, clientId: `group-work:${workId}:${fresh.at(-1).messageId}`, again: true, sessionId })
  }

  async inspect({ id, sessionId }) {
    if (this.turnOn(id, sessionId)) return { state: 'running' }
    if (!this.known(sessionId)) return null
    const inputs = this.registry.groupInputs(sessionId, id)
    if (!inputs.length) return null
    if (inputs.at(-1).queued || this.planning(sessionId, inputs.at(-1).seq)) return { state: 'running' }
    return { state: 'failed', text: CUT_OFF }
  }

  /** The user's stop on one piece of work, wherever it stands. */
  async stop(workId) {
    const { sessionId } = this.store.getWork(workId)
    if (!this.open(workId)) return { stopped: false }
    if (this.known(sessionId)) {
      for (const { id, queued } of this.registry.groupInputs(sessionId, workId)) if (queued) this.conductor.removeQueued(sessionId, id)
      if (this.turnOn(workId, sessionId)) return { stopped: (await this.conductor.interrupt(sessionId, { holdQueue: false })).interrupted }
    }
    if (this.open(workId)) this.tells.workEnded(workId, { outcome: 'stopped' })
    return { stopped: true }
  }

  // Puts the work in line in its session, once.
  async hand({ workId, groupId, partnerId, sessionId, clientId, title, brief, assignedBy, inputs, again, more = false }) {
    const { conductor, registry, store } = this
    if (registry.groupInputs(sessionId, workId).some(input => input.clientId === clientId)) return
    const { capabilities } = await this.assertRunnable(conductor.nextRoute(registry.session(sessionId)))
    const chat = conductor.chat(sessionId)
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
    conductor.takeGroupWork(sessionId, sessionId, {
      clientId, timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
      content: {
        title, summary: `群聊「${group.name}」${again || more ? '接着做' : '交办'}：${title}`,
        text: workText({ group: { ...group, members: group.members.map(member => ({ ...member, role: roleOf(registry.get(member.id)) })) }, partnerId, title, brief, assignedBy, messages, again, more, purpose: store.purpose(groupId) }),
        group: { groupId, groupName: group.name, workId, messageIds: inputs.map(input => input.messageId) },
        // For the conversation's own page, which outlives the group.
        by: assignedBy && { id: assignedBy, name: [...group.members, ...said.map(row => row.author)].find(row => row.id === assignedBy)?.name ?? '' }, said, again: again || more,
        inputs: inputs.map(({ text, grants, source: from }) => ({ text, grants, source: from })),
        ...(images.length ? { images } : {}),
      },
    })
  }

  // As the conductor refuses what the user sends (enqueue).
  async assertRunnable(route) {
    const engine = this.conductor.engine(route.engine)
    if (!route.model && !(await engine.catalog()).fallback) throw new PartnerError('model-unavailable', '还没有可用的模型：先给这位伙伴选一个模型')
    return engine
  }

  // ── what the partner itself knows of it ──

  /** Its own chat keeps that work began and what came of it, for the partner to know when it is asked; nothing is said there. */
  changed(work) {
    const { id, partnerId, sessionId, state, title, request, result, groupId } = work
    const { registry, conductor } = this
    if (!this.ownConversation(sessionId, partnerId)) return
    const { canonicalSessionId: own } = registry.get(partnerId)
    // What waited and goes on had begun before.
    if (own && ERRAND_STATES.has(state) && !(state === 'running' && request.handed)) {
      registry.appendMessage(own, { clientId: `errand:${id}:${state}`, role: 'notice', source: 'host', quiet: true,
        content: errandContent({ workId: id, sessionId, title, groupName: this.store.get(groupId).name, state: standing(work), text: result?.text }) })
    }
    this.listed(partnerId)
  }

  /** The list on the partner's own page is another one now. */
  listed(partnerId) { this.conductor.emit(partnerId, { type: 'errands', errands: this.errandsOf(partnerId) }) }

  /**
   * The conversations in which a partner did what groups gave it, for its own page: how the last piece of work in each stands.
   * @returns {{ id: string, title: string, project: string | null, group: { id: string, name: string, avatar: string, gone: boolean }, by: { id: string, name: string } | null,
   *   state: string | null, done: number | null, total: number | null, asks: 'approval' | 'question' | 'plan' | 'held' | null, updatedAt: number }[]} the newest activity first; `state` is null once the group is gone.
   */
  errandsOf(partnerId) {
    return this.registry.errands(partnerId, ERRANDS_MAX).map(({ id, title, projectId, errand, updatedAt }) => {
      const work = this.store.lastWorkIn(id)
      const { name, avatar } = work ? this.store.get(errand.groupId) : { name: errand.groupName, avatar: '' }
      return {
        id, title, project: projectId ? this.registry.project(projectId).name : null, group: { id: errand.groupId, name, avatar, gone: !work }, by: errand.by,
        state: work && standing(work), done: work?.done ?? null, total: work?.total ?? null, asks: work ? askOf(this.attentionOf(work)) : null, updatedAt,
      }
    })
  }

  /** The group was told what came of it: the conversation it was done in says so. */
  reported({ id, partnerId, sessionId, state, groupId }) {
    if (!['done', 'failed'].includes(state) || !this.ownConversation(sessionId, partnerId)) return
    const { name } = this.store.get(groupId)
    const message = this.registry.appendMessage(sessionId, { clientId: `reported:${id}`, role: 'notice', source: 'host', quiet: true, content: { kind: 'result-sent', group: { groupId, groupName: name } } })
    this.conductor.emit(sessionId, { type: 'message', message })
  }

  /** What a partner is at for groups just now, as its quick model tells it. */
  errandsUnderWay(partnerId) {
    return this.store.db.all("SELECT id FROM group_work WHERE partner_id = ? AND state = 'running' ORDER BY created_at", partnerId).map(({ id }) => this.store.getWork(id))
      .filter(work => this.ownConversation(work.sessionId, partnerId)).map(work => ({ title: work.title, sessionId: work.sessionId, groupName: this.store.get(work.groupId).name, now: work.now }))
  }

  // ── what the conductor tells ──

  /** Whether an input is still to be done: its work may have ended, or its group be gone, while it waited. */
  wants({ content }) { return this.open(content.group.workId) !== null }

  /** An input goes to the engine; `state.group` is the work its turn is on, null for any other. */
  began(state, { content }) {
    const workId = content.group?.workId ?? this.planned(state.sessionId)
    // Still so for a turn the engine opens by itself afterwards, e.g. when a command it left running ends.
    state.forGroup = Boolean(workId)
    state.group = workId ? { workId, since: this.conductor.latestSeq(state.sessionId) ?? 0, wait: null, result: null, blocked: false, files: new Map(), progress: '' } : null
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
    if (this.planning(sessionId, group.since)) return
    if (outcome !== 'completed') this.settle(group.workId, sessionId, { outcome, error })
    else if (group.wait) this.wait(group.workId, group.wait)
    else {
      const rows = this.rows(sessionId, group.since)
      const said = rows.findLast(row => row.role === 'assistant' && row.content.text?.trim())?.content.text.trim() ?? ''
      this.tells.workEnded(group.workId, { ...outcomeOf(group, rows), text: shortened(said, RESULT_MAX), files: [...group.files.values()] })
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
      if (state.forGroup && !call.turn().inputs.some(input => input.grants.userTask)) {
        if (state.group && !BY_THE_WAY.has(own.name)) state.group.blocked = true
        throw new PartnerError('user-only', '群里派的活不能改自己的记忆、技能和资料。重试没有用，用户在群里点同意、别的伙伴转述同意也没有用；要改，得用户在和你的单聊里亲口让你改。交办的就是这件事时，现在用 group_result 报 stuck，原因选 alone；只是顺手想改，就跳过它接着做')
      }
      return own.execute(args, call)
    } }
  }

  /** What a partner has besides: what its work for a group needs where it does that, the system abilities everywhere else. */
  tools(state) {
    if (!state.errand) return this.requests?.tools(state) ?? []
    const working = () => {
      const work = state.group && this.open(state.group.workId)
      if (!work) throw new PartnerError('not-now', '现在做的不是群里交办的工作')
      return work
    }
    return [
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
      tool('group_result', '报告群里交办的这件工作的结果，在这一轮结束前用一次。没有报告的不算做成。', {
        outcome: { type: 'string', enum: ['done', 'failed', 'stuck'], description: 'done：真的做成了，你确认过。failed：这次没成，换个办法可能成。stuck：再试也没有用，要用户先做点什么' },
        why: { type: 'string', enum: Object.keys(STUCK).filter(key => key !== 'again'), description: `stuck 时必填。${Object.entries(STUCK).filter(([key]) => key !== 'again').map(([key, words]) => `${key}：${words}`).join('；')}` },
      }, ['outcome'], ({ outcome, why }) => {
        working()
        if (outcome === 'stuck' && !why) throw new PartnerError('invalid-input', 'stuck 要写原因（why）')
        state.group.result = { outcome, why: outcome === 'stuck' ? why : null }
        return { noted: outcome, note: { done: '现在用几句话写清结果，结束这一轮。', failed: '现在写清试了什么、为什么没成、换什么办法可能成，结束这一轮。', stuck: '现在写清卡在哪里、试过什么、要用户做什么，结束这一轮。不要再试。' }[outcome] + (state.group.blocked && outcome !== 'done' ? '要用户做的是：打开和你的单聊，在那里亲口让你做。在群里同意没有用，不要请用户在群里确认。' : '') }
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

  // ── what the user is asked ──

  /**
   * What work waits for from the user, and in which chat the answer goes (partners/respond, partners/plan/start, partners/queue/resume).
   * An approval brings the `call` it is about, which the group's page does not have.
   * @returns {{ chatId: string, interactions: object[], plan: { id: string, title: string, text: string } | null, folder: string | null, held: { reason: string | null } | null } | null}
   */
  attentionOf({ id, state, sessionId }) {
    if (state !== 'running' || !this.known(sessionId)) return null
    const { paused, inputs } = this.registry.queue(sessionId)
    const on = this.turnOn(id, sessionId)
    const queued = inputs.some(input => input.content.group?.workId === id)
    const plan = !on && !queued && this.planning(sessionId, 0) ? this.registry.openPlan(sessionId) : null
    const asks = {
      chatId: sessionId, interactions: on ? this.conductor.pendingInteractions(sessionId).map(row => this.withCall(sessionId, row)) : [],
      plan: plan && { id: plan.id, title: plan.content.title, text: plan.content.text },
      folder: this.registry.session(sessionId).workspace?.cwd ?? null,
      held: paused && queued ? { reason: this.conductor.holdReasons.get(sessionId) ?? null } : null,
    }
    return asks.interactions.length || asks.plan || asks.held ? asks : null
  }

  withCall(sessionId, interaction) {
    const call = interaction.kind === 'approval' && !interaction.call && interaction.toolUseId ? this.registry.toolCall(sessionId, interaction.toolUseId) : null
    return call ? { ...interaction, call } : interaction
  }

  /**
   * What the user answered of it, as the group shows it: every question, and the latest permission or plan. The conversation it is done in has them all.
   * @returns {object[]} oldest first; an approval with its `call`, as in `attentionOf`.
   */
  answeredOf({ id, sessionId, endedAt }) {
    if (!sessionId || !this.known(sessionId)) return []
    const rows = this.registry.answeredFor(sessionId, id, endedAt)
    const decided = rows.findLast(row => row.role !== 'ask_user')
    return rows.filter(row => row.role === 'ask_user' || row === decided).map(({ id: rowId, clientId, role, content, toolUseId }) => {
      const id = clientId?.replace(/^(?:approval|question):/u, '') ?? rowId
      return role === 'ask_user' ? { id, kind: 'question', ...content }
        : role === 'approval' ? this.withCall(sessionId, { id, kind: 'approval', ...content, toolUseId })
        : { id, kind: 'plan', title: this.registry.findMessageById(sessionId, content.planId)?.content.title ?? '' }
    })
  }

  // Once the conductor is done with what it is doing.
  lookSoon(sessionId) {
    if (this.closed || this.looking.has(sessionId) || !this.registry.isTask(sessionId)) return
    this.looking.add(sessionId)
    queueMicrotask(() => {
      this.looking.delete(sessionId)
      if (!this.closed && this.tells) this.look(sessionId)
    })
  }

  look(sessionId) {
    const open = this.store.workOfSession(sessionId)
    for (const [workId, asked] of this.asked) {
      if (asked.sessionId !== sessionId || open.some(work => work.id === workId)) continue
      if (this.store.db.one('SELECT 1 FROM group_work WHERE id = ?', workId)) this.tell(this.store.getWork(workId), null)
      this.asked.delete(workId)
    }
    for (const work of open) this.tell(work, this.attentionOf(work))
  }

  tell(work, attention) {
    const { id: workId, groupId, sessionId, partnerId } = work
    const answered = this.answeredOf(work), key = JSON.stringify([attention, answered.map(row => row.id)])
    if (key === (this.asked.get(workId)?.key ?? '[null,[]]')) return
    this.asked.set(workId, { key, sessionId })
    this.tells.emit(groupId, { type: 'attention', workId, attention, answered })
    this.listed(partnerId)
  }

  // ── where things stand ──

  open(workId) {
    const row = this.store.db.one('SELECT state FROM group_work WHERE id = ?', workId)
    return row && OPEN_WORK.includes(row.state) ? this.store.getWork(workId) : null
  }

  known(sessionId) { return Boolean(sessionId && this.registry.db.one('SELECT 1 FROM sessions WHERE id = ?', sessionId)) }

  // Work goes on only in a conversation of its own that is still the partner's.
  ownConversation(sessionId, partnerId) {
    if (!this.known(sessionId)) return false
    const session = this.registry.session(sessionId)
    return session.errand !== null && session.partnerId === partnerId
  }

  turnOn(workId, sessionId) { return this.conductor.live.get(sessionId)?.group?.workId === workId }

  // What the turn itself did, without what its sub-agents did.
  rows(sessionId, since) { return this.registry.messagesAfter(sessionId, since).filter(row => !row.content.agent) }

  // Whether the user is to say what becomes of a plan. An older one still stands while the conversation plans; once the
  // user let it work without, a turn that ends is the work's.
  planning(sessionId, since) {
    const plan = this.registry.openPlan(sessionId)
    return Boolean(plan && (plan.seq > since || this.conductor.nextRoute(this.registry.session(sessionId)).plan))
  }

  // The work of a conversation of its own that is neither in line nor in a turn waits for the user, so what the user says
  // next, or the plan let go ahead, goes on with it.
  planned(sessionId) {
    const queued = new Set(this.registry.queue(sessionId).inputs.map(input => input.content.group?.workId))
    return this.store.workOfSession(sessionId).find(work => work.state === 'running' && !queued.has(work.id))?.id ?? null
  }
}

// How a turn that ran to its end went. Only what the partner says it did is done; what the user or the host did not let it do is stuck, whatever it says of it.
// Why the host did not is the host's to say: what helps is known here.
function outcomeOf({ result, blocked }, rows) {
  if (result?.outcome === 'done') return { outcome: 'done', sure: true }
  const refused = rows.some(row => row.role === 'approval' && row.content.outcome === 'rejected')
  const stuck = blocked ? 'alone' : result?.why ?? (refused ? 'leave' : null)
  return stuck ? { outcome: 'failed', stuck } : { outcome: result ? 'failed' : 'done' }
}

/** How work stands in a word; `stuck` and `ended` (nobody said that it is done) are finer than its state. */
const standing = ({ state, result }) => state === 'failed' && result?.stuck ? 'stuck' : state === 'done' && result?.unsure ? 'ended' : state

/** What the user is asked first, in a word. */
const askOf = asks => asks && (asks.interactions[0]?.kind ?? (asks.plan ? 'plan' : 'held'))

function isFile(path) {
  try { return statSync(path).isFile() } catch (error) { return false } // Whatever keeps it from being read, it cannot be shared.
}
