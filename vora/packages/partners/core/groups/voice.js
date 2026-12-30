// What the partners say in groups (GroupVoice): the quick model of each, in a
// session of its own for every group. Like the quick replies of a partner's own
// chat (engine/quick.js) it can neither read a file nor run anything. It knows
// the partner's identity and memory and what was said in the group, and nothing
// of the partner's own chat; nothing it hears or says is written there either.
//
// The sessions live in memory. One that was stopped, failed or was not used for
// a while is closed, and the next request opens another with the latest messages.
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { saidRow, sentBlocks, speakerKey } from '../engine/message-context.js'
import { composePartnerPrompt } from '../engine/prompt.js'
import { quoteReference, shortened } from '../engine/suggestion.js'
import { tool } from '../engine/tool.js'
import { partnerTools } from '../engine/tools.js'
import { IMAGES_PER_INPUT } from '../partners/attachments.js'
import { OPTIONS_MAX, OPTIONS_MIN, OPTION_MAX, QUESTION_MAX, RETURNS_MAX } from '../board/limits.js'
import { PartnerError } from '../partners/errors.js'
import { OPEN_WORK } from '../partners/schema.js'
import { shippedPrompt } from '../prompts/shipped.js'
import { sourceRules, markedMessages, memberLine, progressText, purposeText, roleOf } from './context.js'
import { systemClock } from './limiter.js'

const DIRECTORY = 'group'
// Its history tools would bring the partner's own chat into the group.
const OWN_TOOLS = /^(memory_|conversation_read$|self_profile$)/
const NONE = Object.freeze({ enabled: [], disabled: [] })
const NOBODY = Object.freeze({ userTask: false, todo: false })
const RESULT_MAX = 3000
const ROLE_MAX = 300
// How long an engine may go on trying by itself against a rate limit.
const RETRY_MS = 2 * 60_000
const IDLE_MS = 15 * 60_000

const oneLine = (text, max) => shortened(text.replace(/\s+/g, ' ').trim(), max)
const quoted = (text, max) => quoteReference(shortened(text, max))

/** Where the work of the group is done: the numbers are those of `start_work`. */
function projectText(projects) {
  if (!projects.length) return ''
  const named = projects.map(({ name, folders }, index) => `${projects.length > 1 ? `${index + 1}. ` : ''}「${quoteReference(name)}」${folders.length ? `（${quoteReference(folders.join('、'))}）` : ''}`)
  return projects.length === 1 ? `\n\n这个群关联的项目是${named[0]}，群里开始的工作都在这个项目里做。你自己关联的项目是另一回事，别人问起群的项目时说这一个。`
    : `\n\n这个群关联了这几个项目，群里开始的工作在其中一个里做：\n${named.join('\n')}\n开始工作时按这件事的内容选一个。从消息里看不出该去哪个项目时，不要猜，也不要开始，先在群里问用户。你自己关联的项目是另一回事，别人问起群的项目时说这几个。`
}

// What a group with a goal adds to the rules: who looks at what, and where work goes that comes back.
function goalRules(purpose, { members, partnerId }) {
  const lead = members.find(member => member.id === purpose.leadId)
  return `

${purposeText(purpose, { partnerId, members })}
为这件事一起做时：
- 谁派的活谁来看，谁提的问题谁复测，做的人不能自己说通过。
- <to-review> 里是交给你看的活。要动手检查的，先用 start_work 开始，checks 填它的序号，查完再说结果；看得出结论时用 review_work 写明通过还是没通过，再说话。
- <open-bugs> 里是看板上记着、还没有人动手改的问题（Bug）。要改其中的，start_work 的 bugs 填它们的序号，几件一起改就都填上，不要另起一件；指给别人的，群里说好换你改才填。不在里面的，fixes 写提它的人。改完由提的人复测，不是你说了算。
- 没通过只用在交来的东西本身不对、要改的时候：写清哪里不对，它会自动回到原来做它的会话接着改，并记一次退回，你不用再派一次。东西没有错，只是要 TA 做下一步（比如等别人修好以后再跑一遍），就算通过，再 @ TA 说下一步做什么，这不是退回。
- 你做过的活要补要改，用 continue_work 填它的序号，接着原来的过程做；start_work 只用来开始一件新的。
- 完成标准里写了什么就做到什么，不自己加要求，也不给别人加活。标准以外的发现和想法在群里提一句，由用户决定做不做，不要为它再开一轮。
${purpose.leadId === partnerId ? `- 你是负责人：盯着每件都有人做、有人看。达到完成标准就对照它写出结论告诉用户，并用 conclude 交给用户确认，不要为了更放心再加测、加查、加场景。没做成的、没验证的和标准以外的发现，都列在结论里，由用户决定。
- 要用户定的事（完成标准要改、几种做法选哪个、标准以外的要不要做），用 ask_user 问。只在群里写「请用户确认」，用户不会收到提醒。等回答的时候，不靠这个答案的活接着推进；能自己定的不要问。` : lead ? `- 你的部分做完、也没有别人接着做时，@${lead.name} 说一声，由 TA 给用户结论。` : '- 你的部分做完、也没有别人接着做时，直接告诉用户。'}`
}

const speakingRules = shippedPrompt({
  id: 'group', group: 'group', label: { zh: '群聊发言规则', en: 'Speaking in a group' }, description: { zh: '所有群聊都用这一份，伙伴在群里说话时带上。', en: 'One text for every group, read whenever a partner speaks in it.' },
  slots: { group: { zh: '群名', en: 'the group’s name' }, members: { zh: '别的成员和分工', en: 'the other members and their roles' }, projects: { zh: '群关联的项目', en: 'the group’s projects' }, goal: { zh: '群目标的规则，没有目标时为空', en: 'rules of the group’s goal, empty without one' } },
  text: `<group-chat>
你在群聊「{{group}}」里。群里有用户、你，还有这几位伙伴：
{{members}}{{projects}}

每次轮到你说话时，你会看到还没看过的群消息。你写的话会原样发到群里，所有人都看得到。from="you" 的是你真的发出去的话；你写过但没有出现在里面的，群里没有人看到。

说话的规矩：
- 像在群里聊天：简短自然，一次说完。回答问题一般两三句，只说最要紧的，不用小标题和加粗；对方要照着做的内容才逐条列全。只说归你的那部分，别人已经说过的不重复，不替别的伙伴回答。
- 不要写自己的名字当开头，不要提工具、宿主、会话、标签这些内部的说法。
- 要哪位伙伴接着做或回答，就写 @ 加 TA 的名字，名字照上面写。被 @ 的伙伴一定会回应，所以没有事要 TA 做就不要 @；道谢、应一声都不用 @。
- 看完觉得没有要说的，用 stay_silent，不要发「收到」「好的」这类空话。用户 @ 了你就要回应。

要动手的事：
- 你在这里只能说话和查写自己的记忆，看不到文件、应用、网页和实时信息。要读写文件、运行命令、上网查、写像样的文档、要多想几步的事，用 start_work 开始，你会在自己的工作会话里把它做完，做完再回群里说结果。不要因为在这里做不到就说做不到。
- 先调用 start_work，再说一句你听懂了什么、开始做了。不要猜结果，不要承诺多久做完。没调用就说「我去做」，等于骗大家。
- 只接归你的那部分。用户说的一串事里属于别的伙伴分工的，不要写进你的工作，等你做完再 @ TA 接着做。
- 别人只是把结果告诉你、没有事要你做时，不要开始新的工作。
- 你停下来在等人的工作，等到了要的东西就用 continue_work 接着做，不要另外开始一件。
- 你的记忆是你自己的。用户在和你单独聊天时说过的私事，不要在群里提起。{{goal}}
</group-chat>`,
})

/** What a partner is told of talking in a group. `members` are all of its members, `projects` those its work is done in, `purpose` what it was opened for, if anything. */
export function groupRules({ name, members, partnerId, projects = [], purpose = null }) {
  const others = members.filter(member => member.id !== partnerId)
  return `${speakingRules({ group: quoted(name, ROLE_MAX), members: others.map(memberLine).join('\n'), projects: projectText(projects), goal: purpose ? goalRules(purpose, { members, partnerId }) : '' })}\n${sourceRules()}`
}

const STATES = Object.freeze({ pending: '马上开始', running: '正在做', waiting: '停下来在等' })
const ENDS = Object.freeze({ done: '做完了', failed: '没有做成', stopped: '停下了' })

/** The partner's own open work, numbered for `continue_work`. */
function workText(openWork, members, finished = []) {
  if (!openWork.length && !finished.length) return ''
  const lines = openWork.map((work, index) => {
    const steps = work.total ? `，做完 ${work.done ?? 0}/${work.total} 步` : ''
    const whom = work.state === 'waiting' ? `「${members.find(member => member.id === work.waitingFor)?.name ?? '一位伙伴'}」${work.result?.text ? `：${oneLine(work.result.text, 200)}` : ''}` : steps
    return `${index + 1}. 「${work.title}」${STATES[work.state] ?? ''}${whom}`
  })
  const named = id => members.find(member => member.id === id)?.name
  finished.forEach(({ tasks, work }) => lines.push(`${lines.length + 1}. 「${work.title}」${ENDS[work.state] ?? ''}${tasks.every(task => task.closed) ? '，已经通过' : returnsOf(tasks) ? `，退回过 ${returnsOf(tasks)} 次` : ''}${named(work.assignedBy) ? `，「${named(work.assignedBy)}」要的` : ''}`))
  return `<your-work>\n${quoteReference(lines.join('\n'))}\n</your-work>`
}

// How often what was done in one go came back.
const returnsOf = tasks => Math.max(...tasks.map(task => task.returns))

// What others handed in for this partner to look at, numbered for `review_work` and `start_work`.
function reviewText(review, members) {
  if (!review.length) return ''
  const lines = review.map(({ task, tasks, work }, index) => `${index + 1}. 「${tasks.length > 1 ? work.title : task.title}」${members.find(member => member.id === work.partnerId)?.name ?? '一位伙伴'}做完了${returnsOf(tasks) ? `，之前退回过 ${returnsOf(tasks)} 次` : ''}${tasks.length > 1 ? `，一次改了 ${tasks.length} 件：${tasks.map((row, at) => `（${at + 1}）「${row.title}」`).join('')}` : ''}`)
  return `<to-review>\n${quoteReference(lines.join('\n'))}\n</to-review>`
}

// The faults on the board the partner may begin on, numbered for `start_work`.
function faultText(faults, members, partnerId) {
  if (!faults.length) return ''
  const lines = faults.map((task, index) => `${index + 1}. 「${task.title}」${task.raisedBy === null ? '用户' : members.find(member => member.id === task.raisedBy)?.name ?? '一位伙伴'}提的${task.ownerId === partnerId ? '，指给你改' : task.ownerId ? `，指给「${members.find(member => member.id === task.ownerId)?.name ?? '一位伙伴'}」改` : ''}`)
  return `<open-bugs>\n${quoteReference(lines.join('\n'))}\n</open-bugs>`
}

/**
 * What a session is handed for one request.
 * @param {import('./interface.js').SpeakRequest} request
 * @param {import('./store.js').GroupMessage[]} unseen - what the session has not read yet, oldest first.
 */
export function speakText({ kind, partnerId, group, messages, inputs, work, openWork, continued, purpose = null, finished = [], review = [], faults = [], question = null }, unseen) {
  const parts = [unseen.length ? markedMessages(unseen, { reader: partnerId }) : '']
  if (purpose) {
    const over = purpose.total && purpose.done === purpose.total && purpose.leadId === partnerId
    const last = !over && purpose.leadId === partnerId && review.length > 0 && purpose.total - purpose.done === review.flatMap(({ tasks }) => tasks).length
    parts.push([progressText(purpose), over && '完成标准里明明写了、却还没人做的，才派下去；没有就对照完成标准写出结论告诉用户，并调用 conclude。标准以外的发现列在结论里，不要再开一轮。',
      last && '<to-review> 里的都通过，就全部做完了：这次就对照完成标准写出结论告诉用户，并调用 conclude。'].filter(Boolean).join(''), reviewText(review, group.members), kind === 'answer' && faultText(faults, group.members, partnerId))
    if (question) parts.push(question.answered ? `（你问过用户：「${quoted(question.text, QUESTION_MAX)}」。用户刚说的就是回答，照它往下做；真没答到的，才用 ask_user 再问。）` : `（你问用户的「${quoted(question.text, QUESTION_MAX)}」还没有回答，不要替用户决定，也不用再问一遍。）`)
  }
  if (kind === 'answer') {
    parts.push(workText(openWork, group.members, finished))
    const last = unseen.at(-1)
    const only = inputs.length === 1 && inputs[0].messageId === last?.id
    const asked = messages.filter(message => inputs.some(input => input.messageId === message.id))
    const taken = openWork.filter(row => continued.includes(row.id) && row.request?.returned === undefined && !row.request?.given).map(row => `「${quoteReference(row.title)}」`)
    const back = openWork.filter(row => continued.includes(row.id) && row.request?.returned !== undefined).map(row => `「${quoteReference(row.title)}」`)
    if (back.length) parts.push(`（你做的${back.join('、')}已经带着这些消息回到原来的会话，正在接着改。不用再开始，回一句就行。）`)
    const given = openWork.filter(row => continued.includes(row.id) && row.request?.given).map(row => `「${quoteReference(row.title)}」`)
    if (given.length) parts.push(`（用户把${given.join('、')}直接交给了你，已经在你的工作会话里开始做。不用再开始，回一句就行。）`)
    if (taken.length) parts.push(`（你停下来在等的${taken.join('、')}已经拿到这些消息，正在接着做。不用再开始，回一句就行。）`)
    parts.push(only ? '请回应最后一条消息。' : `请回应下面${inputs.length > 1 ? '这几条，合在一起说' : '这一条'}：\n${markedMessages(asked, { reader: partnerId })}`)
  } else {
    const named = id => group.members.find(member => member.id === id)?.name
    const to = named(kind === 'waiting' ? work.waitingFor : work.assignedBy)
    const looked = kind === 'report' && work.request?.checks && review.find(({ tasks }) => tasks.some(task => [work.taskId, ...work.request.also ?? []].includes(task.id)))
    const { text = '', files = [] } = work.result ?? {}
    const about = [quoted(text, RESULT_MAX), ...files.map(file => `产出文件：${quoteReference(file.path ?? file.name)}`)].filter(Boolean).join('\n')
    parts.push(kind === 'waiting'
      ? `你在做「${quoteReference(work.title)}」，现在停下来等「${to}」。原因：\n<work-note>\n${about || '（没有写）'}\n</work-note>\n用一两句话在群里 @${to}，说清要 TA 给你什么。`
      : `你做的「${quoteReference(work.title)}」${work.state === 'done' ? '做完了' : '没有做成'}。结果：\n<work-result>\n${about || '（没有写）'}\n</work-result>\n用几句话告诉群里${to ? `，并 @${to}，这件事是 TA 交给你的` : ''}：先说结论，再说要紧的发现${work.state === 'done' ? '' : '和卡在哪里'}。只说上面写着的，不要编；产出文件会自动附上，不用写路径。${looked ? `\n这次是替「${quoteReference(looked.tasks.length > 1 ? looked.work.title : looked.task.title)}」做检查。先用 review_work 写明通过还是没通过（<to-review> 里第 ${review.indexOf(looked) + 1} 件${looked.tasks.length > 1 ? '，只有其中几件不对时在 failed 里填是哪几件' : ''}），再说话。` : ''}${work.state === 'done' ? '\n用户要的事还没全部做完，而剩下的正是群里某位伙伴的分工时，@ TA 接着做，说清要 TA 做什么。用户交代的是一整件事（比如「这块今天要测完」）时，分工接在你后面的几步都算在内；只点了其中几步时，做到那几步为止，没要的下一步不要叫人去做，可以提一句让用户定。' : ''}`)
  }
  return parts.filter(Boolean).join('\n\n')
}

// What a partner was given the word for, as a list of its turns names it.
const speakTitle = ({ kind, messages, work }) => shortened(kind === 'answer' ? messages.at(-1)?.content.text ?? '' : work?.title ?? '', ROLE_MAX)

/** One partner's session for one group. */
class VoiceSession {
  constructor(voices, groupId, partnerId) {
    Object.assign(this, { voices, groupId, partnerId, handle: null, engine: null, route: null, token: null, seen: 0, turn: null, idle: null })
  }

  /** @param {import('./interface.js').SpeakRequest} request @returns {Promise<import('./interface.js').Draft>} */
  async speak(request) {
    const { clock, retryMs } = this.voices
    const turn = { request, clientId: randomUUID(), rows: [], said: [], earlier: [], silent: null, work: null, reviews: [], concluded: '', asks: null, reminded: false, retrying: null }
    turn.ended = new Promise((resolve, reject) => Object.assign(turn, { resolve, reject }))
    turn.ended.catch(() => {})
    turn.limited = retryAfterMs => {
      turn.retrying ??= clock.setTimeout(() => turn.reject(Object.assign(new PartnerError('RATE_LIMIT', '模型一直被限流'), { engine: this.route?.engine })), retryMs)
      request.limited(retryAfterMs)
    }
    turn.resumed = () => {
      clock.clearTimeout(turn.retrying)
      turn.retrying = null
      request.resumed()
    }
    let stop
    const stopped = new Promise((_, reject) => { request.signal.addEventListener('abort', stop = () => reject(request.signal.reason), { once: true }) })
    stopped.catch(() => {})
    clock.clearTimeout(this.idle)
    this.turn = turn
    try {
      request.signal.throwIfAborted()
      await Promise.race([this.open(turn).then(input => { if (this.turn === turn) this.handle.send(input) }), turn.ended, stopped])
      const end = await Promise.race([turn.ended, stopped])
      if (end.outcome !== 'completed') throw Object.assign(new Error(end.error?.message || '这一轮没有完成'), end.error, { engine: this.route.engine })
      if (end.fault) this.drop()
      else await Promise.race([this.handle?.whenIdle(), stopped])
      const text = (turn.said.length ? turn.said : turn.earlier).join('\n\n').trim()
      const reviewed = { ...(turn.reviews.length && { reviews: turn.reviews }), ...(turn.concluded && { concluded: turn.concluded }), ...(turn.asks && { asks: turn.asks }) }
      if (turn.silent !== null && !turn.work) return { text: '', reason: turn.silent, ...reviewed }
      if (!text && !turn.work && !turn.reviews.length && !turn.concluded && !turn.asks && request.kind === 'answer') throw new PartnerError('voice-silent', '模型没有给出回复')
      this.seen = request.messages.at(-1)?.seq ?? this.seen
      return { text, ...(turn.work ? { work: turn.work } : {}), ...reviewed }
    } catch (error) {
      // Half a turn is no state to go on from.
      this.drop()
      if (this.route && error instanceof Error && error.engine === undefined && error.name !== 'PartnerError') error.engine = this.route.engine
      throw error
    } finally {
      clock.clearTimeout(turn.retrying)
      request.signal.removeEventListener('abort', stop)
      if (this.turn === turn) this.turn = null
      this.keepSaid(turn)
      if (this.handle) this.idle = clock.setTimeout(() => this.drop(), this.voices.idleMs)
    }
  }

  // The session ready for a request, and what it is handed.
  async open(turn) {
    const { conductor, store } = this.voices
    const { request } = turn
    const { route, available, name } = await this.voices.route(this.partnerId)
    if (!available) throw new PartnerError('model-unavailable', `${name ?? '快速模型'} 当前不可用`)
    const engine = conductor.engine(route.engine)
    if (this.handle && this.engine !== engine) this.drop()
    const changed = JSON.stringify(route) !== JSON.stringify(this.route)
    this.route = route
    if (!this.handle) await this.start(engine, turn)
    else {
      // Its members, what they do and what the partner remembers may have changed since.
      this.handle.refresh()
      if (changed) this.handle.routeChanged?.()
    }
    this.assertCurrent(turn)
    const unseen = request.messages.filter(message => message.seq > this.seen)
    const shown = request.messages.filter(message => message.seq > this.seen || request.inputs.some(input => input.messageId === message.id))
    const brought = key => shown.flatMap(message => message.content[key] ?? [])
    const pictures = [...new Map(brought('images').map(image => [image.id, image])).values()].slice(-IMAGES_PER_INPUT)
    const attachments = store.attachments(this.groupId)
    const images = pictures.length && engine.capabilities.imageInput
      ? await this.handle.stageImages(pictures.map(image => ({ mediaType: image.mediaType, data: attachments.read(image), ...(image.name ? { name: image.name } : {}) }))) : []
    this.assertCurrent(turn)
    const closed = [pictures.length > images.length ? '图片' : '', brought('files').some(file => !file.conversation) ? '文件' : ''].filter(Boolean).join('和')
    const text = [speakText(request, unseen), closed && `（消息里的${closed}你在这里打不开，要看内容就用 start_work。）`].filter(Boolean).join('\n\n')
    const inputs = request.inputs.length ? request.inputs.map(({ text: words, grants, source }) => ({ text: words, grants, source })) : [{ text, grants: NOBODY, source: { kind: 'host' } }]
    const { clientId } = turn
    conductor.contexts.keep(this.key, { clientId, engine: this.route.engine, nativeId: this.handle.id, inputId: clientId, at: Date.now(), title: speakTitle(request) },
      () => sentBlocks({ prompt: this.promptBlocks(), tools: this.tools(), text }))
    return { clientId, text, inputs, timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone, ...(images.length ? { staged: { images, files: [] } } : {}) }
  }

  assertCurrent(turn) { if (this.turn !== turn || turn.request.signal.aborted) throw new PartnerError('voice-closed', '群里的会话已关闭') }

  async start(engine, turn) {
    const { conductor } = this.voices
    const { registry } = conductor
    const directory = join(registry.home(this.partnerId).root, DIRECTORY)
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    const token = {}
    Object.assign(this, { token, engine, seen: 0 })
    const handle = await engine.start({
      partnerId: this.partnerId, sessionId: `group:${this.groupId}:${this.partnerId}`, projectId: null, chatOnly: true,
      title: registry.get(this.partnerId).name, workingDir: directory, writableRoots: () => [], filesDir: directory,
      route: this.route, currentRoute: () => this.route,
      prompt: () => this.prompt(), tools: () => this.tools(), skills: () => NONE,
      onEvent: event => { if (this.token === token) this.heard(event) },
    })
    if (this.token !== token || this.turn !== turn) {
      handle.close().catch(error => this.voices.report(error, '关闭群里的会话失败'))
      throw new PartnerError('voice-closed', '群里的会话已关闭')
    }
    this.handle = handle
  }

  get key() { return speakerKey(this.groupId, this.partnerId) }

  // The session is kept nowhere else, so what it wrote is. A group that was deleted meanwhile keeps nothing.
  keepSaid({ clientId, rows }) {
    const { conductor, store } = this.voices
    if (!store.has(this.groupId)) return
    conductor.contexts.answered(this.key, clientId, rows)
    conductor.contexts.settle(this.key)
  }

  prompt() { return composePartnerPrompt(this.promptBlocks()) }

  promptBlocks() {
    const { conductor, store } = this.voices
    // No session of the partner's: a project or the user's main task has no part in a group.
    const { persona, memory } = conductor.promptBlocks(this.partnerId, null)
    const { name, members } = store.get(this.groupId)
    const projects = this.projects()
    const roles = members.map(member => ({ ...member, role: roleOf(conductor.registry.get(member.id)) }))
    return { persona, memory: memory.filter(block => block.kind !== 'projects'), mainRules: [{ kind: 'group-rules', text: groupRules({ name, members: roles, partnerId: this.partnerId, projects, purpose: store.purpose(this.groupId) }) }], project: [] }
  }

  projects() {
    const { conductor, store } = this.voices
    return store.get(this.groupId).projectIds.map(id => conductor.registry.project(id))
  }

  tools() {
    const { conductor } = this.voices
    const { registry } = conductor
    const own = partnerTools(registry, this.partnerId, () => conductor.refresh(this.partnerId), conductor.settings, conductor.conversations).filter(({ name }) => OWN_TOOLS.test(name)).map(userOnly)
    const answering = () => {
      const { turn } = this
      if (!turn) throw new PartnerError('no-turn', '现在没有要处理的消息')
      return turn
    }
    const begin = (turn, work) => {
      if (turn.request.kind !== 'answer') throw new PartnerError('not-now', '这一轮只要把情况告诉群里')
      if (turn.work) throw new PartnerError('already-begun', '这一轮已经开始了一件工作，直接说话')
      turn.work = work
      return { started: true, note: '发出你的话之后就开始做。现在用一句话告诉群里。' }
    }
    const projects = this.projects()
    const several = projects.length > 1
    const { goal: aim, members } = this.voices.store.get(this.groupId)
    const goal = aim !== null
    const leads = goal && this.voices.store.purpose(this.groupId).leadId === this.partnerId
    const reviewed = (turn, number) => {
      const row = (turn.request.review ?? [])[number - 1]
      if (!row) throw new PartnerError('no-work', '<to-review> 里没有这个序号')
      return row
    }
    // Who found the fault, by the name the model gives; null is the user.
    const finder = name => {
      const wanted = name.replace(/^[@＠]/, '').replace(/\s+/g, '')
      if (wanted === '用户') return null
      const found = members.find(member => member.name.replace(/\s+/g, '') === wanted)
      if (!found) throw new PartnerError('not-member', `群里没有「${name}」。fixes 写提出这个问题的人；不是改 Bug 就留空`)
      return found.id
    }
    // The faults on the board it says it mends. With some given to it, or found by whom it names, and none chosen it is asked once: what is on the board already is not to be there twice.
    const chosen = (turn, numbers, bug) => {
      const { faults = [], kind } = turn.request
      const picked = [...new Set(numbers)].map(number => faults[number - 1])
      if (picked.includes(undefined)) throw new PartnerError('no-bug', '<open-bugs> 里没有这个序号')
      const given = faults.filter(task => task.ownerId === this.partnerId || bug && task.raisedBy === bug.raisedBy)
      if (!picked.length && given.length && kind === 'answer' && !turn.work && !turn.reminded) {
        turn.reminded = true
        throw new PartnerError('name-the-bugs', `看板上已经记着这些问题，还没有人动手：${given.map(task => `${faults.indexOf(task) + 1}. 「${task.title}」`).join('，')}。这次改的是其中的，再调一次并在 bugs 里填序号，几件一起改就都填上；都不是，就原样再调一次`)
      }
      return picked.map(task => task.id)
    }
    // Its own work of before under the same name is the same work, not another.
    const before = (turn, title) => {
      const same = (turn.request.finished ?? []).filter(({ work }) => work.title.replace(/\s+/g, '') === title.replace(/\s+/g, ''))
      // Of what was done in one go, some may have passed and some come back.
      return same.find(({ tasks }) => tasks.some(task => !task.closed)) ?? same[0]
    }
    const again = (turn, { tasks, work }, brief, sentBack = false) => {
      const from = turn.request.inputs.at(-1)?.source.kind
      const started = begin(turn, { title: work.title, brief, continues: work.id, ...(sentBack && { sentBack }) })
      return sentBack && from === 'partner' && work.state === 'done' && returnsOf(tasks) === RETURNS_MAX - 1
        ? { started: false, note: `「${work.title}」已经退回 ${RETURNS_MAX} 次，这件会停下来等用户决定。现在用一句话把卡在哪里告诉群里。` } : started
    }
    return [
      tool('start_work', '开始做群里交给你的一件事。你会在自己的工作会话里做完，再回群里说结果。交代这件事的群消息会原样带过去。', {
        title: { type: 'string', description: '这件事的名字，不超过 20 个字' },
        brief: { type: 'string', description: '你对这件事的理解：要做什么、用到群里提过的哪些东西、做到什么算完。不要编造没说过的要求' },
        ...(several && { project: { type: 'integer', description: `在群关联的哪个项目里做，填序号：${projects.map((project, index) => `${index + 1} 是「${project.name}」`).join('，')}` } }),
        ...(goal && { checks: { type: 'integer', description: '这件事是不是去检查 <to-review> 里别人做完的活：是就填它的序号，不是就填 0' },
          bugs: { type: 'array', items: { type: 'integer' }, description: '这件事要改 <open-bugs> 里的哪几件，填序号，一次改几件就填几个；没有就留空' },
          fixes: { type: 'string', description: '要改的问题（Bug）不在 <open-bugs> 里时，写提出它的人的名字，用户提的写「用户」；不是改问题，或已经填了 bugs，就留空' } }),
      }, ['title', 'brief', ...(several ? ['project'] : []), ...(goal ? ['checks'] : [])], ({ title, brief, project, checks = 0, bugs = [], fixes = '' }) => {
        const turn = answering()
        const mine = goal && !checks && !bugs.length && turn.request.kind === 'answer' && before(turn, title)
        if (mine && !turn.request.continued.includes(mine.work.id)) return again(turn, mine, brief)
        const looks = goal && checks ? reviewed(turn, checks).task.id : null
        const bug = goal && !checks && !bugs.length && fixes.trim() ? { raisedBy: finder(fixes) } : null
        const faults = goal && !checks ? chosen(turn, bugs, bug) : []
        if (several && !projects[project - 1]) throw new PartnerError('no-project', '没有这个序号的项目，看不出该去哪个就先在群里问用户')
        return begin(turn, { title, brief, ...(several && { projectId: projects[project - 1].id }), ...(looks && { checks: looks }), ...(faults.length && { faults }), ...(bug && { bug }) })
      }),
      tool('continue_work', goal ? '接着做你自己的一件工作，回到它原来的会话，前面的过程都在。用在两种时候：停下来等人的，等到了要的东西；做过的，被退回或要补要改。' : '接着做你停下来在等人的那件工作。只在等到了要的东西时用。', {
        work: { type: 'integer', description: '<your-work> 里的序号' },
        brief: { type: 'string', description: goal ? '等到了什么，或哪里要改，接下来怎么做' : '等到了什么，接下来怎么做' },
        ...(goal && { sent_back: { type: 'boolean', description: '对方说你交的东西本身不对、要改，填 true；只是请你接着做下一步，或等到了要的东西，填 false' } }),
      }, ['work', 'brief', ...(goal ? ['sent_back'] : [])], ({ work: number, brief, sent_back: sentBack = false }) => {
        const turn = answering()
        const work = turn.request.openWork[number - 1]
        const mine = work ? null : (turn.request.finished ?? [])[number - 1 - turn.request.openWork.length]
        if (mine) return again(turn, mine, brief, sentBack)
        if (work?.state !== 'waiting') throw new PartnerError('no-work', '没有停在这个序号上等人的工作')
        if (turn.request.continued.includes(work.id)) throw new PartnerError('already-begun', '这件已经在接着做了，直接说话')
        return begin(turn, { title: work.title, brief, continues: work.id })
      }),
      ...(goal ? [tool('review_work', '对 <to-review> 里别人做完的一件活说结论：通过，或者没通过。没通过只用在东西本身不对、要改的时候，它会自动回到原来做它的会话接着改，并记一次退回。东西没错、只是要 TA 做下一步，填通过，再在群里 @ TA。没有检查过就不要说通过。', {
        work: { type: 'integer', description: '<to-review> 里的序号' },
        passed: { type: 'boolean', description: 'true 是通过；false 是东西本身不对，要改' },
        problem: { type: 'string', description: '没通过时写：哪里不对，怎么复现，要改成什么样。通过时留空' },
        failed: { type: 'array', items: { type: 'integer' }, description: '一次改了几件、只有其中几件没通过时，填没通过的是括号里的第几件，其余的就算通过；全都没通过或全都通过时留空' },
      }, ['work', 'passed', 'problem'], ({ work: number, passed, problem, failed = [] }) => {
        const turn = answering()
        if (turn.request.kind === 'waiting') throw new PartnerError('not-now', '这一轮只要把情况告诉群里')
        const { task, tasks } = reviewed(turn, number)
        const wrong = passed ? [] : [...new Set(failed)].map(at => tasks[at - 1])
        if (wrong.includes(undefined)) throw new PartnerError('no-work', '这件里没有 failed 填的那个序号')
        if (!passed && !problem.trim()) throw new PartnerError('invalid-input', '没通过要写明哪里不对')
        turn.reviews = [...turn.reviews.filter(row => row.taskId !== task.id), { taskId: task.id, passed, problem: problem.trim(), ...(wrong.length && { failed: wrong.map(row => row.id) }) }]
        const stops = !passed && returnsOf(wrong.length ? wrong : tasks) === RETURNS_MAX - 1
        return { noted: true, note: passed ? '已经记下通过。现在在群里说一句结论。' : stops ? `这是第 ${RETURNS_MAX} 次退回，这件会停下来等用户决定。现在在群里说清哪里还不对。` : '已经记下没通过，你的话发出去后它就接着改。现在在群里说清哪里不对。' }
      })] : []),
      ...(leads ? [tool('conclude', '达到完成标准、也都看过了，就把结论交给用户确认，不用等更多的检查。只有你这位负责人能交；交了以后由用户说通过还是退回。还有人在做时不要用。', {
        summary: { type: 'string', description: '对照完成标准的结论，两三句：做成了什么，没做成和没验证的是什么，标准以外发现了什么' },
      }, ['summary'], ({ summary }) => {
        const turn = answering()
        if (!summary.trim()) throw new PartnerError('invalid-input', '要写出结论')
        if (turn.asks) throw new PartnerError('not-now', '这一轮已经问了用户，等回答了再交结论')
        if (turn.work || this.voices.store.work(this.groupId, { states: OPEN_WORK }).length) throw new PartnerError('not-now', '还有工作没做完，等做完再交结论')
        turn.concluded = summary.trim()
        return { noted: true, note: '你的话发出去后，这件事就交给用户确认。现在在群里把结论说给用户听。' }
      }), tool('ask_user', '有一件事要用户来定，问用户一个问题。用户会收到提醒，在群里说的下一句话就是回答。只有你这位负责人能问。一次只问一件，能自己定的不要问；要删除、发送、付款的，也不能靠它代替用户在工作里点批准。', {
        question: { type: 'string', description: `要用户定什么，一两句话说清，不超过 ${QUESTION_MAX} 个字` },
        options: { type: 'array', items: { type: 'string' }, description: `可以直接选的回答，${OPTIONS_MIN} 到 ${OPTIONS_MAX} 个，每个不超过 ${OPTION_MAX} 个字。用户点了，就等于在群里说了这句话，所以要写成用户的话，单独看也懂。没有现成的就留空` },
      }, ['question', 'options'], ({ question, options = [] }) => {
        const turn = answering()
        if (turn.request.kind === 'waiting') throw new PartnerError('not-now', '这一轮只要把情况告诉群里')
        if (turn.concluded) throw new PartnerError('not-now', '这一轮已经交了结论，要用户定的写在结论里')
        const [asked, ready] = [question.trim(), [...new Set(options.map(option => option.trim()).filter(Boolean))]]
        if (!asked || [...asked].length > QUESTION_MAX) throw new PartnerError('invalid-input', `问题要写清楚，不超过 ${QUESTION_MAX} 个字`)
        if (ready.length && (ready.length < OPTIONS_MIN || ready.length > OPTIONS_MAX) || ready.some(option => [...option].length > OPTION_MAX)) throw new PartnerError('invalid-input', `选项要 ${OPTIONS_MIN} 到 ${OPTIONS_MAX} 个，每个不超过 ${OPTION_MAX} 个字，或者不写`)
        turn.asks = { question: asked, options: ready }
        return { noted: true, note: '你的话发出去后，用户会看到这个问题。现在在群里把它说出来，说清为什么要问；选项会自动列出来，不用再写一遍。' }
      })] : []),
      tool('stay_silent', '这次不在群里说话。用户看得到理由，别人看不到。', { reason: { type: 'string', description: '为什么不说，不超过 20 个字，用你自己的口吻' } }, ['reason'], ({ reason }) => {
        const turn = answering()
        if (turn.request.kind !== 'answer') throw new PartnerError('not-now', '这件事要告诉群里，直接说')
        turn.silent = reason
        return { silent: true }
      }),
      ...own,
    ]
  }

  heard(event) {
    const { turn } = this
    if (!turn) return
    if (event.type === 'limited') { turn.limited(event.retryAfterMs); return }
    if (event.type === 'resumed') { turn.resumed(); return }
    if (!turn.retrying) turn.request.alive()
    if (event.type === 'usage') {
      this.voices.conductor.contexts.count(this.key, { clientId: turn.clientId, engine: this.route.engine, model: this.route.model }, event)
      return
    }
    const row = event.type === 'message' && saidRow(event)
    if (row) turn.rows.push(row)
    if (event.type === 'turn-end') turn.resolve(event)
    else if (event.type === 'interaction') {
      const { id, kind, questions } = event.interaction
      this.handle.respond(id, kind === 'approval' ? { decision: 'reject' } : { answers: questions.map(question => ({ id: question.id, selected: [], custom: '（直接在群里问用户）' })) })
    } else if (event.type === 'message' && event.role === 'tool_use') {
      // What it says before it has looked something up is not its answer, unless nothing follows.
      if (turn.said.length) turn.earlier = turn.said.splice(0)
    } else if (event.type === 'message' && event.role === 'assistant' && event.content.text?.trim()) turn.said.push(event.content.text.trim())
  }

  /** The session ends; the next request opens another. */
  drop() {
    const { handle } = this
    this.voices.clock.clearTimeout(this.idle)
    Object.assign(this, { handle: null, engine: null, token: null, seen: 0 })
    return handle?.close().catch(error => this.voices.report(error, '关闭群里的会话失败'))
  }

  end() {
    this.turn?.reject(new PartnerError('voice-closed', '群里的会话已关闭'))
    return this.drop()
  }
}

// A memory outlives the group, and is read as what the partner knows of the user: no other partner's word puts anything there.
function userOnly(own) {
  if (!['memory_write', 'memory_delete'].includes(own.name)) return own
  return { ...own, async execute(args, call) {
    if (!call.turn().inputs.some(input => input.grants.userTask)) throw new PartnerError('user-only', '这一轮里没有用户自己说的话，不能改记忆')
    return own.execute(args, call)
  } }
}

/** @implements {import('./interface.js').GroupVoice} */
export class GroupVoices {
  /**
   * @param {object} options
   * @param {import('./store.js').GroupStore} options.store
   * @param {import('../engine/conductor.js').PartnerConductor} options.conductor
   * @param {typeof systemClock} [options.clock]
   * @param {(error: Error, what: string) => void} [options.report]
   * @param {number} [options.retryMs] - how long an engine may try again by itself against a rate limit.
   * @param {number} [options.idleMs] - how long a session nobody speaks through is kept.
   */
  constructor({ store, conductor, clock = systemClock, report = () => {}, retryMs = RETRY_MS, idleMs = IDLE_MS }) {
    Object.assign(this, { store, conductor, clock, report, retryMs, idleMs })
    this.sessions = new Map()
    this.stopWatching = conductor.onEnding(({ engineId, partnerId }) => this.end(session => session.partnerId === partnerId || engineId !== undefined && session.route?.engine === engineId))
  }

  account(partnerId) { return this.conductor.quickAccount(partnerId) }

  /** The partner's quick model, on its lowest effort unless the user chose one. */
  async route(partnerId) {
    this.conductor.sessionOf(partnerId)
    const found = await this.conductor.quickRoute(partnerId)
    return found.available && !found.route.reasoningEffort ? { ...found, route: await this.conductor.lowEffort(found.route) } : found
  }

  speak(request) {
    const { groupId, partnerId } = request
    const key = `${groupId}:${partnerId}`
    let session = this.sessions.get(key)
    // One that is still ending a stopped turn is left to it.
    if (!session || session.turn) this.sessions.set(key, session = new VoiceSession(this, groupId, partnerId))
    return session.speak(request)
  }

  /** Ends the sessions of a group, or of a partner that is no longer in it. */
  end(which) {
    const ended = [...this.sessions].filter(([, session]) => which(session))
    for (const [key] of ended) this.sessions.delete(key)
    return Promise.all(ended.map(([, session]) => session.end()))
  }

  async close() {
    this.stopWatching()
    await this.end(() => true)
  }
}
