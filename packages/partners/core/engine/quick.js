import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { conversationLink } from '../conversations/link.js'
import { PartnerError } from '../partners/errors.js'
import { errandLines, isErrand } from './errand.js'
import { shippedPrompt } from '../prompts/shipped.js'
import { failureOf } from './failure.js'
import { buildHandoff } from './handoff.js'
import { stamp } from './local-stamp.js'
import { saidRow, sentBlocks } from './message-context.js'
import { composePartnerPrompt } from './prompt.js'
import { partnerTools } from './tools.js'
import { tool } from './tool.js'
import { isBareReply, voiceTool } from './voice-message.js'

// Quick replies: in a partner's own chat the quick model talks to the user at
// once, and what needs doing goes to the primary model, which works on it in
// the background, one task at a time. Both write the one timeline. The
// partner's canonical session stays the primary model's in every respect
// (queue, handoffs, engine switches); the quick model has a second engine
// session, kept in memory only and told the timeline again whenever it opens.
// That session can neither read a file nor run anything: besides the partner's
// memory and history it has the three tools below, and the primary model is
// given the user's own words, never the quick model's account of them.
//
// Rows of the timeline say whose they are: `content.quick` marks the messages
// the quick model read and wrote, `content.work` those of a task by its ID.

// How long the quick model may stay silent before the primary model answers instead.
const SILENCE_MS = 90_000
// How long the primary model answers everything after the quick one failed.
const OFF_MS = 10 * 60_000
const DIRECTORY = 'quick'
// What it may use of the partner's own tools: reading and keeping its memory, its history, its own profile, what the user answers in the first talk.
const OWN_TOOLS = /^(memory_|history_|conversation_read$|self_profile$|first_talk_answer$)/
const TEXT_MAX = 200
const RESULT_MAX = 3000
const RECENT_STEPS = 4
// How far back from its end a task's result is looked for.
const RESULT_ROWS = 20
const STEP_MAX = 160
const NAMES_MAX = 40
// What the primary model is told of the chat it was not in.
export const LEAD_MESSAGES = 40
const LEAD_LENGTH = 6000
const LEAD_MESSAGE_LENGTH = 1000

const cut = (text, max) => { const chars = [...text]; return chars.length > max ? chars.slice(0, max).join('') + '…' : text }
const clip = (text, max) => cut(text.replace(/\s+/g, ' ').trim(), max)
// The end of a long result says what came of it.
const ends = (text, max) => { const chars = [...text]; return chars.length > max ? `${chars.slice(0, max / 3).join('')}\n…\n${chars.slice(-max * 2 / 3).join('')}` : text }

function attachmentsText({ images, files }) {
  return [images?.length ? `（${images.length} 张图片）` : '', files?.length ? `（文件：${files.map(file => (file.conversation ? `对话「${file.conversation.title}」，链接 ${conversationLink(file.conversation.id)}` : file.name || '未命名')).join('、')}）` : ''].filter(Boolean).join('')
}

/** A message in one text: what it brings by name, then its words. */
export const messageText = content => [attachmentsText(content), content.text].filter(Boolean).join('\n')

/** What the user and the quick model said since the primary model last read the chat, as the lead of its next input. */
export function quickChatLead(rows) {
  const lines = []
  let room = LEAD_LENGTH
  for (const row of rows.toReversed()) {
    const line = `${row.role === 'user' ? '用户' : '你'}（${stamp(row.createdAt)}）：${cut(messageText(row.content), LEAD_MESSAGE_LENGTH)}`
    if (line.length > room) break
    lines.unshift(line)
    room -= line.length
  }
  return lines.length ? `（你在这期间和用户说过这些，是你自己说的话，供参考，不用再回应）\n${lines.join('\n')}\n\n` : ''
}

/**
 * Tells the primary model that the task still open in its own context is over: left unsaid, it takes the stopped task
 * up again with whatever it is asked next.
 * @param {string} text the user's words that began the stopped task
 */
export const stoppedWorkLead = text => `（这件事没做完就停下了：「${cut(text, LEAD_MESSAGE_LENGTH)}」。它到此为止，不要接着做，也不要重新开始；只做下面这件。除非下面明确要你继续它）\n\n`

const names = rows => (rows.length > NAMES_MAX ? `${rows.slice(0, NAMES_MAX).join('、')} 等 ${rows.length} 个` : rows.join('、'))

const VOICE_RULE = '用户想听你说话时（「发条语音给我」「说给我听」）用 send_voice 直接发，这不算要做的事，不用 start_work；要先做事才知道说什么的，才用 start_work。'
const talkingRules = shippedPrompt({
  id: 'quick', group: 'chat', label: { zh: '快速回复规则', en: 'Quick reply rules' }, description: { zh: '开了快速回复的伙伴都用。快速模型先和你说话，要动手的事交给工作模型。', en: 'For every partner with quick replies on. The quick model talks to you and hands what needs doing to the working model.' },
  slots: { voice: { zh: '能不能发语音', en: 'whether it can speak' }, voice_rule: { zh: '什么时候发语音', en: 'when it speaks' }, abilities: { zh: '能用的应用、服务和技能', en: 'the apps, services and skills it has' } },
  text: `<talking-while-working>
你可以一边和用户说话，一边做事。这里是你说话的地方：马上回应用户。要动手的事用 start_work 开始做，你会在说话的同时把它做完，结果由宿主作为一条新消息直接发给用户。

在这里你只能说话{{voice}}、查和写自己的记忆、查以前的对话。看不到文件、应用、网页和实时信息，也写不了任何东西。用 start_work 开始的事才能：读写电脑上的文件和项目、运行命令、上网查、改你自己的设置、写文档和方案{{abilities}}。

每条消息先判断属于哪一种：
1. 你现在就能答：问候、闲聊、感谢、应一声（「嗯」「好」）、催促和抱怨（「你好慢啊」）、问你是谁、记忆和以前的对话里有的事、问事情做到哪了、对刚才内容的简短追问、不用查证的常识、改一句话。直接回答，简短自然，什么都不用开始。{{voice_rule}}
2. 要做事：查、看、找、读、写、改、建、删、发、跑、整理、比较分析、写一段像样的内容、需要多想几步才能答好的问题。记到应用里的也是：待办、日程、吃了什么、训练、体重。用 start_work。用户说了就是要做：缺细节、要联网、要改文件、要发出去或删东西，也先开始，不要先反问或先征求同意；做的时候该确认的会在对话里弹出卡片请用户批准。
3. 在说正在做的那件事：给它加要求、改范围、给材料。用 add_to_work。只有离开那件事就说不通的话才算；能单独成立的事，哪怕说「顺便」「再帮我」，也是第 2 种，会排在后面做。
4. 让你停下或取消：用 stop_work。
拿不准是第 1 种还是第 2 种，就按第 2 种。不要因为自己在这里做不到就说做不到，也不要让用户自己去查：先 start_work。
memory_write 只记以后长期用得上的、关于用户的事（偏好、背景、约定），当场写好再回答。

说话的规矩：
- 先调用工具，拿到结果再说话，一条消息只回一次。说「我去看看」「开始做了」之前必须已经调用 start_work，说「停了」「取消了」之前必须已经调用 stop_work，说「加上了」之前必须已经调用 add_to_work。没调用就这样说，等于骗用户：什么都没有发生。
- 开始做事之后只说一句：听懂了什么、开始做了。不要猜结果，不要承诺多久做完，不要列做法，也不要先给一份自己编的答案。
- 对用户只说「我」。不要提工具名、转交、宿主，也不要说这里做不到。模型只在用户问起时说。
- 用户问你会不会做某件事、打算怎么做：按上面写的应用、服务和技能能做什么来答，比如「会，用某某应用就能做」，不要另编一套办法。
- 用户问你用什么模型：先用 self_profile 看。现在说话的是 quickModel 里的那个（快速模型），动手做事的是 model 里的那个（工作模型），两个都要说清，比如「聊天是甲在回，动手做事用乙」。不要把工作模型说成现在说话的这个。
- 用户问怎么看出你在聊天还是在做事：动手做事时，对话末尾会写着在做什么（「正在搜索网页」「正在思考」），点它能看过程，做完把结果发到对话里；没有出现就是直接回答的。
- 每条消息前面的 <work-status> 是宿主写给你的当前情况，用户看不到，只在用户问起或者有关时才提。问进展时照它用自己的话说，没写的就说还不清楚，不要编。里面写着在等用户允许或回答时，请用户在对话里的卡片上操作；你不能替用户允许。
- 结果已经发给用户了，不要重复一遍；用户追问时可以引用。
</talking-while-working>`,
})

/**
 * What the quick model is told of its part. `abilities` is what the partner can do once it works on something.
 * @param {{ apps: { name: string, description: string }[], connectors: string[], skills: string[], speaks?: boolean }} abilities `speaks` is whether it can send voice messages.
 */
export function quickRules({ apps, connectors, skills, speaks = false }) {
  const more = [
    apps.length ? `用这些应用（${names(apps.map(({ name, description }) => (description ? `${name}：${description}` : name)))}）` : '',
    connectors.length ? `用这些连接的服务（${names(connectors)}）` : '',
    skills.length ? `用这些技能（${names(skills)}）` : '',
  ].filter(Boolean).map(line => `；${line}`).join('')
  return talkingRules({ voice: speaks ? '（打字或者发语音）' : '', voice_rule: speaks ? VOICE_RULE : '', abilities: more })
}

/**
 * How the partner's work stands, as the quick model reads it before the user's words.
 * @param {{ work: object[], paused: boolean, finished: { text: string, outcome: string, result: string }[], errands?: string[], now?: number }} state - `errands`: lines on what it does for groups elsewhere (errand.js).
 */
export function workStatus({ work, paused, finished, errands = [], now = Date.now() }) {
  const lines = []
  const [current, waiting] = [work.find(task => task.startedAt), work.filter(task => !task.startedAt)]
  if (current) {
    const minutes = Math.floor((now - current.startedAt) / 60_000)
    lines.push(`正在做：「${clip(current.text, TEXT_MAX)}」，${minutes ? `已经 ${minutes} 分钟` : '刚开始不到一分钟'}`)
    const steps = current.steps.filter(row => row.role === 'tool_use' || row.role === 'assistant' && row.content.text).slice(-RECENT_STEPS)
    if (steps.length) lines.push('最近几步：', ...steps.map(row => `- ${clip(row.role === 'assistant' ? row.content.text : `${row.content.name} ${typeof row.content.arguments === 'string' ? row.content.arguments : JSON.stringify(row.content.arguments ?? {})}`, STEP_MAX)}`))
    for (const row of current.steps.filter(row => row.content.kind === 'work-note')) lines.push(`已经看到的补充：「${clip(row.content.text, TEXT_MAX)}」`)
    if (current.waiting) lines.push(current.waiting === 'approval' ? '现在停在这里：等用户在对话里的卡片上允许' : '现在停在这里：等用户在对话里的卡片上回答')
  } else lines.push('现在没有在做的事。')
  if (waiting.length) lines.push(paused ? '排着的事（已暂停，用户点「继续发送」才会接着做）：' : '排着的事：', ...waiting.map((task, index) => `${index + 1}. 「${clip(task.text, TEXT_MAX)}」`))
  for (const { text, outcome, result } of finished) {
    lines.push(`刚结束：「${clip(text, TEXT_MAX)}」${outcome === 'done' ? '，做完了，结果已经发给用户：' : outcome === 'stopped' ? '，被停下了，没有做完' : `，没做成：${clip(result, TEXT_MAX)}`}`)
    if (outcome === 'done') lines.push(`<result>\n${ends(result, RESULT_MAX)}\n</result>`)
  }
  return `<work-status>\n${[...lines, ...errands].join('\n')}\n</work-status>`
}

/** What came of a task, from its rows: one without an end was cut off by the Host. */
export function workOutcome(rows) {
  const ended = rows.findLast(row => row.content.kind === 'work-end')?.content.outcome
  const said = role => rows.findLast(row => row.role === role)?.content
  if (ended === 'completed') return { outcome: 'done', result: said('assistant')?.text || '（没有说结果）' }
  if (ended === 'error' || ended === 'rejected') return { outcome: 'failed', result: said('error')?.message || '没有说原因' }
  return { outcome: 'stopped', result: '' }
}

/** The messages of one quick turn as one input for the primary model. */
export function handedContent(messages, wordsOf) {
  const contents = messages.map(({ content: { quick: _quick, ...content } }) => content)
  const joined = key => contents.flatMap(content => content[key] ?? [])
  const [images, files] = [joined('images'), joined('files')]
  return {
    messageIds: messages.map(message => message.id),
    shown: contents.map(messageText).filter(Boolean).join('\n'),
    content: contents.length === 1 ? contents[0] : { text: contents.map(wordsOf).filter(Boolean).join('\n\n'), ...(images.length ? { images } : {}), ...(files.length ? { files } : {}) },
  }
}

const NONE = Object.freeze({ enabled: [], disabled: [] })

/** The quick model's side of one partner's chat. */
export class QuickLane {
  /**
   * @param {import('./conductor.js').PartnerConductor} conductor
   * @param {string} partnerId
   * @param {{ silenceMs?: number, offMs?: number }} [timing]
   */
  constructor(conductor, partnerId, { silenceMs = SILENCE_MS, offMs = OFF_MS } = {}) {
    Object.assign(this, { conductor, partnerId, silenceMs, offMs })
    this.handle = null
    this.token = null
    this.route = null
    // The model it answers with, read once; null after either model or an engine changed.
    this.resolved = null
    // Whether the session misses something of the timeline and opens again with all of it.
    this.stale = false
    // The timeline position the session was last told the state of the work at.
    this.seen = 0
    // The task it was last told is under way.
    this.following = null
    // The user's messages no turn has taken yet.
    this.waiting = []
    this.turn = null
    this.running = null
    this.offUntil = 0
    this.closed = false
  }

  get registry() { return this.conductor.registry }
  get busy() { return this.running !== null }
  /** Whether the primary model answers for now because the quick one failed. */
  get off() { return Date.now() < this.offUntil }

  /** A message of the user's, already in the timeline. Those that come during a reply are answered together after it. */
  take(message, timeZone) {
    this.waiting.push({ message, timeZone })
    this.running ??= this.drain().finally(() => {
      this.running = null
      this.conductor.emit(this.partnerId, { type: 'quick', running: false })
      this.conductor.quickIdle(this.partnerId)
    })
  }

  async drain() {
    this.conductor.emit(this.partnerId, { type: 'quick', running: true })
    while (this.waiting.length && !this.closed) {
      const batch = this.waiting.splice(0)
      try {
        await this.answer(batch)
        this.offUntil = 0
      } catch (error) {
        if (this.closed) return
        this.fail([...batch, ...this.waiting.splice(0)], error)
      }
    }
  }

  // Nothing said and nothing begun: the primary model answers these messages and what follows for a while.
  fail(batch, error) {
    const { conductor, partnerId } = this
    conductor.report(error, '快速模型没有回应')
    this.drop()
    this.resolved = null
    const again = this.offUntil > 0
    this.offUntil = Date.now() + this.offMs
    conductor.takeOver(partnerId, batch, !again)
  }

  async answer(batch) {
    const { conductor, partnerId } = this
    const slot = conductor.limits?.active() ? await conductor.enter(conductor.quickAccount(partnerId)) : null
    if (this.closed) {
      slot?.release({ unused: true })
      return
    }
    const turn = { batch, slot, rows: [], said: false, handed: false, acknowledged: false, hidden: new Set() }
    turn.ended = new Promise((resolve, reject) => Object.assign(turn, { resolve, reject }))
    turn.ended.catch(() => {})
    this.turn = turn
    this.alive()
    let outcome = 'completed'
    try {
      await Promise.race([this.open(batch).then(input => this.handle.send(input)), turn.ended])
      const end = await turn.ended
      const { waits, retryAfterMs } = failureOf(end.error ?? {})
      if (waits) slot?.limited(retryAfterMs)
      if (end.outcome === 'error' || end.fault) this.drop()
      else await this.handle?.whenIdle()
      if (turn.handed) return
      if (end.outcome !== 'completed') throw new PartnerError('quick-failed', end.error?.message || `这一轮没有完成（${end.outcome}）`)
      if (!turn.said) throw new PartnerError('quick-silent', '快速模型没有给出回复')
    } catch (error) {
      // What was begun goes on; only the words about it are missing.
      if (!turn.handed) {
        outcome = 'error'
        throw error
      }
      this.conductor.report(error, '快速模型没有把话说完')
      this.drop()
    } finally {
      clearTimeout(this.silence)
      this.turn = null
      // The session is kept nowhere else, so what it wrote is.
      conductor.contexts.answered(partnerId, batch[0].message.clientId, turn.rows)
      conductor.contexts.settle(partnerId)
      slot?.release()
      conductor.firstTalk?.ended({ chatId: partnerId, sessionId: conductor.sessionIdOf(partnerId) }, { outcome }, { quick: true })
      // What the first talk adds belongs to the turn.
      if (outcome === 'completed' && !turn.handed) conductor.quickAnswered(partnerId)
    }
  }

  /** Opens the session ahead of the user's first message, which need not wait for it then. A failure is left to that message. */
  warm() {
    if (this.handle || this.busy || this.closed) return
    this.resolved ??= this.conductor.quickRoute(this.partnerId)
    this.resolved.then(async ({ route, available }) => {
      if (!available || this.handle || this.busy || this.closed) return
      this.route = route
      await this.start(this.conductor.engine(route.engine), this.conductor.sessionIdOf(this.partnerId), [])
    }).catch(error => {
      this.resolved = null
      if (error.code !== 'quick-closed') this.conductor.report(error, '提前打开快速模型的会话失败')
    })
  }

  /** Any sign of life puts off the moment the primary model takes over. */
  alive() {
    clearTimeout(this.silence)
    const { turn } = this
    if (!turn) return
    this.silence = setTimeout(() => {
      turn.reject(new PartnerError('quick-timeout', '快速模型没有响应'))
      this.drop()
    }, this.silenceMs)
    this.silence.unref?.()
  }

  // The session ready for these messages, and what it is handed.
  async open(batch) {
    const { conductor, registry, partnerId } = this
    const { turn } = this
    this.resolved ??= conductor.quickRoute(partnerId)
    const { route, available, name } = await this.resolved
    if (!available) throw new PartnerError('quick-unavailable', `${name ?? '快速模型'} 当前不可用`)
    const engine = conductor.engine(route.engine)
    if (this.handle && (this.stale || this.route.engine !== route.engine)) this.drop(turn)
    const changed = JSON.stringify(route) !== JSON.stringify(this.route)
    this.route = route
    const sessionId = conductor.sessionIdOf(partnerId)
    if (!this.handle) await this.start(engine, sessionId, batch)
    else if (changed) this.handle.routeChanged?.()
    if (this.turn !== turn) throw new PartnerError('quick-closed', '快速模型的会话已关闭')
    const contents = batch.map(({ message }) => message.content)
    const pictures = contents.flatMap(content => content.images ?? [])
    const seen = pictures.length > 0 && engine.capabilities.imageInput
    const attachments = seen ? conductor.chat(partnerId).attachments() : null
    const images = seen ? await this.handle.stageImages(pictures.map(image => ({ mediaType: image.mediaType, data: attachments.read(image), ...(image.name ? { name: image.name } : {}) }))) : []
    const asked = conductor.firstTalk?.lead(partnerId, { content: { text: contents.map(content => content.text).filter(Boolean).join('\n') } }, { quick: true }).trim()
    const lead = [this.status(sessionId), asked, attachmentsText({ images: seen ? [] : pictures, files: contents.flatMap(content => content.files ?? []).filter(file => !file.conversation) }) && '（用户带来的图片或文件你在这里打不开，要看内容就用 start_work）'].filter(Boolean).join('\n\n')
    const words = contents.map(content => [attachmentsText(content), conductor.words(content)].filter(Boolean).join('\n')).join('\n\n')
    const text = [lead, words].filter(Boolean).join('\n\n')
    const { timeZone } = batch.at(-1)
    const clientId = randomUUID()
    const { handoff } = this
    this.handoff = ''
    const blocks = () => sentBlocks({ prompt: this.promptBlocks(sessionId), tools: this.tools(), handoff, lead, text: words, timeZone, attachments: contents.flatMap(content => [...(content.images ?? []), ...(content.files ?? [])]) })
    for (const { message } of batch) conductor.contexts.keep(partnerId, { clientId: message.clientId, engine: route.engine, nativeId: this.handle.id, inputId: clientId }, blocks)
    return { clientId, text, ...(images.length ? { staged: { images, files: [] } } : {}), ...(timeZone ? { timeZone } : {}) }
  }

  status(sessionId) {
    const { conductor, registry, partnerId } = this
    const running = conductor.runningWork(partnerId)?.id
    // A task it knew to be under way may have ended without another word.
    const ended = new Set([...(this.following ? [this.following] : []), ...registry.messagesAfter(sessionId, this.seen).map(row => row.content.work).filter(Boolean)])
    ended.delete(running)
    const finished = [...ended].map(id => ({ text: registry.findMessageById(sessionId, id)?.content.text ?? '', ...workOutcome(registry.workRows(sessionId, id, RESULT_ROWS)) }))
    this.following = running ?? null
    const errands = errandLines(registry.errandsSince(sessionId, this.seen), conductor.groups?.errandsUnderWay(partnerId) ?? [])
    this.seen = conductor.latestSeq(sessionId) ?? 0
    return workStatus({ work: conductor.work(partnerId), paused: registry.queue(sessionId).paused, finished, errands })
  }

  // A session of its own that reads and writes no file. What was said so far leads its first turn.
  async start(engine, sessionId, batch) {
    const { conductor, registry, partnerId, turn } = this
    const home = registry.home(partnerId)
    const directory = join(home.root, DIRECTORY)
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    const asked = new Set(batch.map(({ message }) => message.id))
    const past = registry.messages(sessionId).filter(message => !asked.has(message.id))
    const token = {}
    this.token = token
    this.stale = false
    // The handoff tells what is finished already.
    this.seen = past.at(-1)?.seq ?? 0
    this.following = null
    const handle = await engine.start({
      partnerId, sessionId, projectId: null, chatOnly: true,
      title: registry.get(partnerId).name, workingDir: directory, writableRoots: () => [], filesDir: directory,
      route: this.route, currentRoute: () => this.route,
      prompt: () => composePartnerPrompt(this.promptBlocks(sessionId)),
      tools: () => this.tools(), skills: () => NONE,
      onEvent: event => { if (this.token === token) this.heard(event) },
    })
    if (this.token !== token || this.turn !== turn) {
      await handle.close()
      throw new PartnerError('quick-closed', '快速模型的会话已关闭')
    }
    this.handle = handle
    this.handoff = past.some(message => ['user', 'assistant'].includes(message.role) || isErrand(message)) ? buildHandoff(past, { reason: 'quick-chat' }).text : ''
    if (this.handoff) handle.prime(this.handoff)
  }

  promptBlocks(sessionId) {
    const { conductor, partnerId } = this
    const { persona, memory } = conductor.promptBlocks(partnerId, sessionId)
    return { persona, memory, mainRules: [{ kind: 'quick-rules', text: quickRules(conductor.abilities(partnerId)) }], project: [] }
  }

  tools() {
    const { conductor, registry, partnerId } = this
    const own = partnerTools(registry, partnerId, () => conductor.refresh(partnerId), conductor.settings).filter(({ name }) => OWN_TOOLS.test(name))
    // The user's words go over as they are, so none of these takes any.
    const once = run => () => {
      const { turn } = this
      if (!turn) throw new PartnerError('no-turn', '现在没有要处理的消息')
      if (turn.handed) throw new PartnerError('already-begun', '用户这条消息已经在处理了，直接回应用户')
      const result = run(turn.batch)
      turn.handed = true
      turn.acknowledged = turn.said
      return result
    }
    return [
      tool('start_work', '开始做用户这条消息里要做的事。用户的原话和附件会原样带过去，不用复述。同时只做一件，其余排队。做完后结果会自动发给用户。', {}, [], once(batch => conductor.startWork(partnerId, batch))),
      tool('add_to_work', '把用户这条消息补充给正在做的那件事，做事时会马上看到。用户的原话和附件会原样带过去。', {}, [], once(batch => conductor.addToWork(partnerId, batch))),
      tool('stop_work', '停下正在做的事，或取消一件排着的事。只在用户要求停下或取消时用。', { task: { type: 'integer', description: '停哪一件：0 是正在做的（默认），1 起是「排着的事」里的序号' } }, [], ({ task = 0 }) => conductor.stopWorkAt(partnerId, task)),
      ...(conductor.firstTalk?.tools({ chatId: partnerId }, once(batch => conductor.startWork(partnerId, batch))) ?? []),
      ...(conductor.speaks ? [voiceTool(() => conductor.speakerOf(partnerId), () => conductor.voiceModel(), content => this.speak(content))] : []),
      ...own,
    ]
  }

  /** A voice message is a reply like any other. */
  speak(content) {
    const { turn } = this
    if (!turn) throw new PartnerError('no-turn', '现在没有要处理的消息')
    this.conductor.appendQuick(this.partnerId, this.route, { clientId: `spoken:${randomUUID()}`, role: 'assistant', content })
    turn.said = turn.spoke = true
  }

  heard(event) {
    this.alive()
    const { conductor, partnerId, turn } = this
    if (!turn) return
    switch (event.type) {
      case 'delta':
        if (event.block === 'text' && !turn.acknowledged) conductor.emit(partnerId, event)
        return
      case 'usage':
        conductor.contexts.count(partnerId, { clientId: turn.batch.at(-1).message.clientId, engine: this.route.engine, model: this.route.model, quick: true }, event)
        return
      case 'message': {
        const row = saidRow(event)
        if (row) turn.rows.push(row)
        this.keep(event, turn)
        return
      }
      case 'interaction': {
        // It has nothing to ask permission for, and asks the user in words.
        const { id, kind, questions } = event.interaction
        this.handle.respond(id, kind === 'approval' ? { decision: 'reject' } : { answers: questions.map(question => ({ id: question.id, selected: [], custom: '（直接在回复里问用户）' })) })
        return
      }
      case 'limited':
        turn.slot?.limited(event.retryAfterMs)
        return
      case 'resumed':
        turn.slot?.resumed()
        return
      case 'turn-end':
        turn.resolve(event)
        return
      default:
    }
  }

  // What the user sees of a quick turn: its words, and what it looked up in the memory and the history.
  keep({ clientId, role, content, toolUseId, model }, turn) {
    if (role === 'assistant') {
      // One word about what it begins is enough, whether it came before the call or after.
      if (!content.text?.trim() || turn.acknowledged || turn.spoke && !turn.handed && isBareReply(content)) return
      turn.said = true
      if (turn.handed) turn.acknowledged = true
    } else if (role === 'tool_use') {
      if (!OWN_TOOLS.test(content.name ?? '')) {
        turn.hidden.add(toolUseId)
        return
      }
    } else if (role !== 'tool_result' || turn.hidden.has(toolUseId)) return
    this.conductor.appendQuick(this.partnerId, this.route, { clientId, role, content, toolUseId, model })
  }

  /** The session ends; the next message opens another. A turn under way is over unless it is `keep`. */
  drop(keep = null) {
    const { handle, turn } = this
    this.handle = null
    this.token = null
    if (turn && turn !== keep) turn.reject(new PartnerError('quick-closed', '快速模型的会话已关闭'))
    handle?.close().catch(error => this.conductor.report(error, '关闭快速模型的会话失败'))
  }

  /** The user chose another quick or primary model, or an engine came or went. */
  changed() {
    this.resolved = null
    this.offUntil = 0
  }

  /** The timeline got rows this session was not told of. */
  outdate() { this.stale = true }

  refresh() { this.handle?.refresh() }

  /** What it was answering stays unanswered (the partner is paused). Whether there was anything. */
  stop() {
    const busy = this.busy
    this.closed = true
    this.waiting = []
    clearTimeout(this.silence)
    this.drop()
    return busy
  }
}
