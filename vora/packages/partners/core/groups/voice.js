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
import { PartnerError } from '../partners/errors.js'
import { shippedPrompt } from '../prompts/shipped.js'
import { sourceRules, STUCK, markedMessages, memberLine, purposeText, roleOf } from './context.js'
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

// What a group with a goal adds to the rules.
function goalRules(purpose, { members, partnerId }) {
  const lead = members.find(member => member.id === purpose.leadId)
  return `

${purposeText(purpose, { partnerId, members })}
为这件事一起做时：
- 完成标准里写了什么就做到什么，不自己加要求，也不给别人加活。标准以外的发现和想法在群里提一句，由用户决定做不做，不要为它再开一轮。
${purpose.leadId === partnerId ? `- 你是负责人：盯着每件都有人做，谁做完了会告诉你，下一步该谁做由你来 @。有人卡住时先向用户说清楚，等用户回应，再查根因；不要把问题派回去让 TA 再试，也不要换个人再试一遍。达到完成标准就对照它把结论告诉用户，不要为了更放心再加测、加查、加场景。没做成的、没验证的和标准以外的发现，都列在结论里，由用户决定。` : lead ? `- 你的部分做完就照常说结果，负责人 ${lead.name} 会看到，接下来谁做、什么时候给用户结论都由 TA 定，不用 @ TA。` : '- 你的部分做完、也没有别人接着做时，直接告诉用户。'}`
}

const speakingRules = shippedPrompt({
  id: 'group', group: 'group', label: { zh: '群聊发言规则', en: 'Speaking in a group' }, description: { zh: '所有群聊都用这一份，伙伴在群里说话时带上。', en: 'One text for every group, read whenever a partner speaks in it.' },
  slots: { group: { zh: '群名', en: 'the group’s name' }, members: { zh: '别的成员和分工', en: 'the other members and their roles' }, projects: { zh: '群关联的项目', en: 'the group’s projects' }, next: { zh: '别人的那部分谁来安排', en: 'who sees to the parts of others' }, goal: { zh: '群目标的规则，没有目标时为空', en: 'rules of the group’s goal, empty without one' } },
  text: `<group-chat>
你在群聊「{{group}}」里。群里有用户、你，还有这几位伙伴：
{{members}}{{projects}}

每次轮到你说话时，你会看到还没看过的群消息。你写的话会原样发到群里，所有人都看得到。from="you" 的是你真的发出去的话；你写过但没有出现在里面的，群里没有人看到。

说话的规矩：
- 像在群里聊天：简短自然，一次说完。回答问题一般两三句，只说最要紧的，不用小标题和加粗；对方要照着做的内容才逐条列全。只说归你的那部分，别人已经说过的不重复，不替别的伙伴回答。
- 不要写自己的名字当开头，不要提工具、宿主、会话、标签这些内部的说法。
- 要哪位伙伴接着做或回答，就写 @ 加 TA 的名字，名字照上面写。被 @ 的伙伴一定会回应，所以没有事要 TA 做就不要 @；道谢、应一声都不用 @。没有新的事实，就不要再 @ 同一位。
- 不要替用户转述授权，也不要向别的伙伴核对用户同意了没有。用户的同意只有用户自己说了才算，传话没有用。
- 看完觉得没有要说的，用 stay_silent，不要发「收到」「好的」这类空话。用户 @ 了你就要回应。

要动手的事：
- 你在这里只能说话和查写自己的记忆，看不到文件、应用、网页和实时信息。要读写文件、运行命令、上网查、写像样的文档、要多想几步的事，用 start_work 开始，你会在自己的工作会话里把它做完，做完再回群里说结果。不要因为在这里做不到就说做不到。
- 先调用 start_work，再说一句你听懂了什么、开始做了。不要猜结果，不要承诺多久做完。没调用就说「我去做」，等于骗大家。
- 能不能做，先开始试一次，不要先在群里讨论。
- 卡住的事（缺工具、没授权、被权限拦下、要用户决定）说清楚一次就停，用户没有回应之前不要再提，也不要再试。
- 只接归你的那部分。用户说的一串事里属于别的伙伴分工的，不要写进你的工作，等{{next}}。
- 别人只是把结果告诉你、没有事要你做时，不要开始新的工作。
- <your-work> 里是你在这个群里的工作。停下来在等人的，等到了要的东西就用 continue_work 接着做；做过的要补要改，也用它填序号，接着原来的过程做。start_work 只用来开始一件新的。
- 你的记忆是你自己的。用户在和你单独聊天时说过的私事，不要在群里提起。{{goal}}
</group-chat>`,
})

/** What a partner is told of talking in a group. `members` are all of its members, `projects` those its work is done in, `purpose` what it was opened for, if anything. */
export function groupRules({ name, members, partnerId, projects = [], purpose = null }) {
  const others = members.filter(member => member.id !== partnerId)
  return `${speakingRules({ group: quoted(name, ROLE_MAX), members: others.map(memberLine).join('\n'), projects: projectText(projects), next: purpose?.leadId && purpose.leadId !== partnerId ? '负责人会安排 TA 接着做' : '等你做完再 @ TA 接着做', goal: purpose ? goalRules(purpose, { members, partnerId }) : '' })}\n${sourceRules()}`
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
  finished.forEach(work => lines.push(`${lines.length + 1}. 「${work.title}」${work.result?.stuck ? `卡住了（${STUCK[work.result.stuck]}）` : ENDS[work.state] ?? ''}${named(work.assignedBy) ? `，「${named(work.assignedBy)}」要的` : ''}`))
  return `<your-work>\n${quoteReference(lines.join('\n'))}\n</your-work>`
}

// What whoever leads the group is to make of the ends of work it reads.
function resultsText(results, group) {
  const named = id => group.members.find(member => member.id === id)?.name ?? '一位伙伴'
  const line = work => `- 「${quoteReference(named(work.partnerId))}」的「${quoteReference(work.title)}」${work.result?.stuck ? `：${STUCK[work.result.stuck]}` : ''}`
  const stuck = results.filter(work => work.result?.stuck), others = results.filter(work => !work.result?.stuck)
  return [
    others.length && '（这是伙伴把结果告诉你，不是问你。还有下一步就 @ 该做的那位，说清做什么；没做成的，换个办法有可能成才让 TA 再试一次，最多一次；全部做完了就给用户结论。都不是，就用 stay_silent。）',
    stuck.length && `（下面的活卡住了，再试也没有用：\n${stuck.map(line).join('\n')}\n现在由你向用户说一条：分别卡在哪里，试过什么，原因一样的合起来说；要用户做什么才能接着做，具体到去哪里、说什么。只说上面和消息里写着的，没写的不用提。不要 @ 伙伴让 TA 再试，也不要自己接过来做。用户说话之前，叫 TA 们也不会回应；你知道 TA 们手上还有别的活没做的，也在这一条里说。说完就等用户回应。）`,
  ].filter(Boolean).join('\n\n')
}

/**
 * What a session is handed for one request.
 * @param {import('./interface.js').SpeakRequest} request
 * @param {import('./store.js').GroupMessage[]} unseen - what the session has not read yet, oldest first.
 */
export function speakText({ kind, partnerId, group, messages, inputs, work, openWork, continued, finished = [], results = [], stopping = false }, unseen) {
  const parts = [unseen.length ? markedMessages(unseen, { reader: partnerId }) : '']
  if (kind === 'answer') {
    parts.push(workText(openWork, group.members, finished))
    const last = unseen.at(-1)
    const only = inputs.length === 1 && inputs[0].messageId === last?.id
    const asked = messages.filter(message => inputs.some(input => input.messageId === message.id))
    const taken = openWork.filter(row => continued.includes(row.id)).map(row => `「${quoteReference(row.title)}」`)
    if (taken.length) parts.push(`（你停下来在等的${taken.join('、')}已经拿到这些消息，正在接着做。不用再开始，回一句就行。）`)
    if (stopping) {
      parts.push('（用户让大家停下，群里的话和活都已经停了。用一两句话汇总：停在哪里，哪些做完了，哪些没有。用户还说了别的，就说等 TA 一句话再接着做。不要 @ 任何人，不要开始工作。）')
      return parts.filter(Boolean).join('\n\n')
    }
    parts.push(resultsText(results, group))
    parts.push(only ? '请回应最后一条消息。' : `请回应下面${inputs.length > 1 ? '这几条，合在一起说' : '这一条'}：\n${markedMessages(asked, { reader: partnerId })}`)
  } else {
    const named = id => group.members.find(member => member.id === id)?.name
    const to = named(work.waitingFor), led = group.members.some(member => member.id === group.leadId && !member.resting) && group.leadId !== partnerId
    const { text = '', files = [], stuck, unsure } = work.result ?? {}
    const went = stuck ? `卡住了（${STUCK[stuck]}）` : work.state === 'failed' ? '没有做成' : unsure ? '这一轮结束了，但你没有报告做成了没有，看结果照实说' : '做完了'
    const about = [quoted(text, RESULT_MAX), ...files.map(file => `产出文件：${quoteReference(file.path ?? file.name)}`)].filter(Boolean).join('\n')
    parts.push(kind === 'waiting'
      ? `你在做「${quoteReference(work.title)}」，现在停下来等「${to}」。原因：\n<work-note>\n${about || '（没有写）'}\n</work-note>\n用一两句话在群里 @${to}，说清要 TA 给你什么。`
      : `你做的「${quoteReference(work.title)}」${went}。结果：\n<work-result>\n${about || '（没有写）'}\n</work-result>\n用几句话告诉群里：先说结论，再说要紧的发现${work.state === 'done' ? '' : '、卡在哪里和试过什么'}。只说上面写着的，不要编；产出文件会自动附上，不用写路径。${stuck && !led ? '\n这件事再试也没有用，所以直接对用户说：要 TA 做什么才能接着做。不要 @ 任何人。' : led ? '\n负责人会看到，不用 @ 任何人。' : work.state === 'done' ? '\n用户要的事还没全部做完，而剩下的正是群里某位伙伴的分工时，@ TA 接着做，说清要 TA 做什么。用户交代的是一整件事（比如「这块今天要测完」）时，分工接在你后面的几步都算在内；只点了其中几步时，做到那几步为止，没要的下一步不要叫人去做，可以提一句让用户定。只是告诉 TA 结果就不要 @。' : ''}`)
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
    const turn = { request, clientId: randomUUID(), rows: [], said: [], earlier: [], silent: null, work: null, retrying: null }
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
      if (turn.silent !== null && !turn.work) return { text: '', reason: turn.silent }
      if (!text && !turn.work && request.kind === 'answer') throw new PartnerError('voice-silent', '模型没有给出回复')
      this.seen = request.messages.at(-1)?.seq ?? this.seen
      return { text, ...(turn.work ? { work: turn.work } : {}) }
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
      if (turn.request.stopping) throw new PartnerError('not-now', '用户让大家停下了，现在不能开始工作。说一声停在哪里就好')
      if (turn.request.held?.includes(work.continues)) throw new PartnerError('stuck', '这件事卡住了，用户还没有回应，再试也没有用。等用户说话，现在不要再做')
      turn.work = work
      return { started: true, note: '发出你的话之后就开始做。现在用一句话告诉群里。' }
    }
    const projects = this.projects()
    const several = projects.length > 1
    // Its own work of before under the same name is the same work, not another.
    const before = (turn, title) => {
      return (turn.request.finished ?? []).findLast(work => work.title.replace(/\s+/g, '') === title.replace(/\s+/g, ''))
    }
    const again = (turn, work, brief) => begin(turn, { title: work.title, brief, continues: work.id })
    return [
      tool('start_work', '开始做群里交给你的一件事。你会在自己的工作会话里做完，再回群里说结果。交代这件事的群消息会原样带过去。', {
        title: { type: 'string', description: '这件事的名字，不超过 20 个字' },
        brief: { type: 'string', description: '你对这件事的理解：要做什么、用到群里提过的哪些东西、做到什么算完。不要编造没说过的要求' },
        ...(several && { project: { type: 'integer', description: `在群关联的哪个项目里做，填序号：${projects.map((project, index) => `${index + 1} 是「${project.name}」`).join('，')}` } }),
      }, ['title', 'brief', ...(several ? ['project'] : [])], ({ title, brief, project }) => {
        const turn = answering()
        if (this.voices.store.underWay(this.groupId, this.partnerId, title)) throw new PartnerError('already-begun', '这件你已经在做了，见 <your-work>。不用再开始，也不用再说一遍；没有别的要说就用 stay_silent')
        const mine = before(turn, title)
        if (mine) return again(turn, mine, brief)
        if (several && !projects[project - 1]) throw new PartnerError('no-project', '没有这个序号的项目，看不出该去哪个就先在群里问用户')
        return begin(turn, { title, brief, ...(several && { projectId: projects[project - 1].id }) })
      }),
      tool('continue_work', '接着做你自己的一件工作，回到它原来的会话，前面的过程都在。用在两种时候：停下来等人的，等到了要的东西；做过的，要补要改。', {
        work: { type: 'integer', description: '<your-work> 里的序号' },
        brief: { type: 'string', description: '等到了什么，或哪里要改，接下来怎么做' },
      }, ['work', 'brief'], ({ work: number, brief }) => {
        const turn = answering()
        const work = turn.request.openWork[number - 1]
        const mine = work ? null : (turn.request.finished ?? [])[number - 1 - turn.request.openWork.length]
        if (mine) return again(turn, mine, brief)
        if (work?.state !== 'waiting') throw new PartnerError('no-work', '没有停在这个序号上等人的工作')
        if (turn.request.continued.includes(work.id)) throw new PartnerError('already-begun', '这件已经在接着做了，直接说话')
        return begin(turn, { title: work.title, brief, continues: work.id })
      }),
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
