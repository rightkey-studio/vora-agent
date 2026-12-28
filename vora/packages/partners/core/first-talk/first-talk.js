// The first talk of an installation: Vora speaks first, asks how to call the user, how to talk to them and whether to go
// by another name, keeps the answers, and then shows what she can do. The first lines are the product's; from the first
// answer on the model talks, and this module tells it which question stands and keeps what it hears. The state is one
// small file beside the partner database, written when the default partner is made: an installation without it, or one
// whose talk is over, never begins one.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { PartnerError } from '../partners/errors.js'
import { readOwnedText, writeTextAtomic } from '../partners/files.js'
import { nameInWords } from '../partners/user-name.js'
import { tool } from '../engine/tool.js'
import { styleOf, withStyle } from './style.js'
import { WORDS } from './words.js'

const FILE = 'first-talk.json'
const QUESTIONS = ['call', 'style', 'name']
const STYLE_MAX = 60
const WANT_MAX = 200
// Turns in a row in which the user went on to something else, after which nothing is asked any more.
const MOST_ASIDE = 2
export const NOTED = 'first-talk-noted'

const ASKED = {
  call: '该怎么称呼 TA',
  style: 'TA 喜欢你怎么跟 TA 说话',
  name: '要不要给你改名',
}
const line = text => String(text).replace(/\s+/gu, ' ').trim()
// How a scene is stopped, alone in a message.
const STOP = /^(?:停|停下|停吧|停一下|先停|不演了|stop)$/iu
const bare = text => line(text).replace(/[。.!！~～]+$/u, '')

/** Lets the first talk of a new installation begin once its user looks at the chat. */
export const armFirstTalk = root => writeTextAtomic(join(root, FILE), `${JSON.stringify({ step: 'waiting' })}\n`)

export class FirstTalk {
  /**
   * @param {object} options
   * @param {import('../engine/conductor.js').PartnerConductor} options.conductor
   */
  constructor({ conductor }) {
    this.conductor = conductor
    this.registry = conductor.registry
    this.path = join(this.registry.root, FILE)
    // The turn under way was told which question stands (`asked`), and answered it (`moved`). `quick` is whether the quick
    // model takes it; `before` is how far the talk was then.
    this.turn = null
    conductor.attachFirstTalk(this)
    // A chat that begins anew asks nothing again.
    this.stop = conductor.observe((chatId, { type }) => { if (type === 'cleared' && this.of(chatId)) this.write({ step: 'over' }) })
  }

  close() { this.stop() }

  /** The state while the talk is not over and this is the chat it happens in; null otherwise. */
  of(chatId) {
    if (this.over ??= !existsSync(this.path)) return null
    if (chatId !== this.registry.getDefault()?.id) return null
    let state = null
    try { state = JSON.parse(readOwnedText(this.path) ?? 'null') } catch { state = null }
    // Whoever spoke first has something to do.
    if (state?.step === 'waiting' && this.registry.wordsOfUser(this.conductor.sessionIdOf(chatId), 1).length) return this.write({ step: 'over' })
    if (!state || state.step === 'over') {
      this.over = true
      return null
    }
    return { lang: 'zh', want: '', aside: 0, used: [], trying: null, own: 0, ...state }
  }

  write(state) {
    writeTextAtomic(this.path, `${JSON.stringify(state)}\n`)
    this.over = state.step === 'over'
    return this.over ? null : state
  }

  move(chatId, state, changes) {
    const next = this.write({ ...state, ...changes })
    this.conductor.emit(chatId, { type: 'first-talk' })
    return next
  }

  /** Vora speaks. Called when the user looks at the chat and a model can answer; twice, or too late, it does nothing. */
  begin(chatId, { lang = 'zh', want = '' } = {}) {
    const state = this.of(chatId)
    if (state?.step !== 'waiting') return
    const sessionId = this.conductor.sessionOf(chatId)
    for (const what of ['hello', 'who']) {
      // As with the quick model's words, the primary model is told of them with the user's first answer (conductor.lead).
      const message = this.registry.appendMessage(sessionId, { clientId: `first-talk:${what}`, role: 'assistant', source: 'host', content: { text: WORDS[lang][what], quick: 1 } })
      this.conductor.emit(chatId, { type: 'message', message })
    }
    this.move(chatId, state, { step: 'call', lang, want: line(want).slice(0, WANT_MAX) })
    this.conductor.warmQuick(chatId)
  }

  /** Whether the quick model can go on with it: for what else she shows it has no tools. */
  light(chatId) {
    const state = this.of(chatId)
    return state?.step !== 'offers' || state.trying === 'play'
  }

  /** How far it is, for the clients: null once it is over. */
  view(chatId) {
    const state = this.of(chatId)
    return state && { step: state.step }
  }

  /**
   * What the composer suggests now: what she can show, while nothing of it is being tried, and the name of the account for the first question.
   * @returns {string[] | null} null where the last thing said is what the user answers, which a model guesses better.
   */
  proposes(chatId) {
    const state = this.of(chatId)
    if (!state) return null
    const t = WORDS[state.lang]
    if (state.step === 'waiting') return []
    if (state.step === 'call') {
      const account = this.registry.user.accountName()
      return account && !state.aside ? [t.callMe(account)] : []
    }
    const offers = state.step === 'offers' && state.trying !== 'play' && !this.halfTeam(state) ? this.offers(state).map(id => t.offers[id]) : []
    return offers.length ? offers : null
  }

  // A group needs somebody to be in it.
  offers({ used }) {
    const others = this.registry.list().some(partner => partner.kind !== 'default')
    return ['team', 'group', 'play', 'daily'].filter(id => !used.includes(id) && (id !== 'group' || others))
  }

  /** What the talk came to, as the card in the chat shows it; it stays right when something is changed elsewhere. */
  noted(chatId) {
    const partner = this.registry.get(chatId)
    if (partner.kind !== 'default') return null
    const { name, accountName } = this.registry.user.read()
    return { call: name || accountName, style: styleOf(this.registry.home(chatId).readSoul()), name: partner.name }
  }

  /** The user puts right on the card what was noted. */
  set(chatId, { call, style, name }) {
    if (this.registry.get(chatId).kind !== 'default') throw new PartnerError('not-found', '没有这张卡片')
    if (call !== undefined) this.registry.user.update({ name: call })
    if (style !== undefined) this.talk(chatId, style)
    if (name !== undefined) this.conductor.settings.update(chatId, { name }, this.registry.get(chatId).version)
    this.conductor.emit(chatId, { type: 'first-talk' })
    return this.noted(chatId)
  }

  talk(chatId, wanted) {
    const style = bare(wanted)
    if (style.length > STYLE_MAX) throw new PartnerError('text-too-large', `说话方式不能超过 ${STYLE_MAX} 个字`)
    const { soul, version } = this.conductor.settings.profile(chatId)
    this.conductor.settings.update(chatId, { soul: withStyle(soul, style) }, version)
    return style
  }

  /** What the model must know with this input of the user's; `quick` when it is the quick model that answers it. */
  lead(chatId, { content }, { quick = false } = {}) {
    const state = this.of(chatId)
    // A partner may ask for another only after the user spoke (core/system/requests.js), so the second of a team is theirs to call for.
    if (content.answered?.ability === 'partners' && content.answered.made && state && this.halfTeam(state)) {
      return '（团队还差一位：说完第一位到了，接着问用户要不要把你说的第二位也请来，然后结束这一轮）\n\n'
    }
    // Only what the user says themself; what the quick model left unanswered is that too.
    if (!state || state.step === 'waiting' || ['handed', 'approved', 'group', 'answered', 'opened', 'scheduled'].some(key => content[key])) return ''
    this.turn = { asked: state.step !== 'offers', moved: false, quick, before: state }
    if (state.step !== 'offers') {
      return `（这是你和用户第一次说话，你刚问了${ASKED[state.step]}。TA 这句是回答或跳过，就直接调用 first_talk_answer，调用前一个字都不要说，之后只照返回的 next 说一遍；TA 是在交代事情，就直接去办，不要再问刚才的问题）\n\n`
    }
    const said = bare(content.text ?? ''), t = WORDS[state.lang]
    const picked = this.offers(state).find(id => said.startsWith(t.offers[id]))
    if (picked) {
      this.move(chatId, state, { used: [...state.used, picked], trying: picked, own: 0 })
      return `（${this.shows(picked, state)}）\n\n`
    }
    if (state.trying === 'play') {
      if (!STOP.test(said)) {
        if (!state.own) this.move(chatId, state, { own: 1 })
        return quick ? '（你正在和用户演 TA 选的那场戏：接着演，动作写在括号里，每次只推进一小步，把话留给用户。这不算要做的事，不要用 start_work）\n\n' : ''
      }
      this.move(chatId, state, { trying: null, own: 0 })
      return '（用户喊停了：出戏，用你平常的语气说一句回来了）\n\n'
    }
    const half = this.halfTeam(state)
    // One word more about what is being tried belongs to it; after that the user is on something of their own.
    this.move(chatId, state, state.trying && !state.own ? { own: 1 } : { step: 'over' })
    return half ? '（你刚问要不要请第二位。TA 同意就用 partner_create 提你说过的那位，不同意就不提；TA 说的是别的事就去办）\n\n' : ''
  }

  /** Whether the user is asked about the second partner of the team that is being tried. */
  halfTeam({ trying, own }) { return trying === 'team' && !own && this.others().length === 1 }

  /** The names of the partners besides the one who talks. */
  others() { return this.registry.list().filter(partner => partner.kind !== 'default').map(partner => partner.name) }

  shows(id, { want }) {
    const likes = want ? `用户说过最想做的是：${want}。` : ''
    return {
      team: `用户想看你怎么组团队。${likes}先用一句话说打算请哪两位、各管什么，岗位要互相配合，名字像人名；再用 partner_create 提第一位。用户点了允许才会建。一次只能提一位，第二位等第一位到了再问用户`,
      group: `用户想看群聊。现在的伙伴有：${this.others().join('、')}。${likes}先用一句话说拉谁、聊什么，再用 group_open 提出来；用户点了允许才会建`,
      play: `用户想和你演一场戏。问一句想演哪一场，随口举三个很不一样的场景，并说一声「停」你就回来。选定后直接进戏，动作写在括号里，每次只推进一小步，把话留给用户`,
      daily: `用户想每天早上听你讲一件事。${likes}先用一句话说讲什么，再用 scheduled_task_create 提出来：每天 09:00，讲一件这方面的新鲜事，三分钟能看完；用户点了允许才会设`,
    }[id]
  }

  /** Only for the chat the talk is in, and only until it is over. */
  tools({ chatId }) {
    if (!this.of(chatId)) return []
    return [tool('first_talk_answer', '用户回答了你在第一次对话里问的事（称呼、说话方式、你的名字），或说跳过时调用。它记下来，并告诉你接着说什么。用户在说别的事时不要调用。', {
      answer: { type: 'string', description: '用户的回答本身，不带「叫我」「吧」这类话。称呼必须是用户的原话；跳过、保持原样或还没定时写空字符串' },
      undecided: { type: 'boolean', description: '用户还没定，让你出主意或再说说时写 true' },
    }, ['answer'], (args, call) => this.hear(chatId, args, call))]
  }

  hear(chatId, { answer, undecided = false }, call) {
    const state = this.of(chatId)
    if (!QUESTIONS.includes(state?.step)) throw new PartnerError('nothing-asked', '现在没有在问用户什么，直接回应用户')
    const result = undecided ? { next: `给 TA 出三个很不一样的主意，写短，再问一遍${ASKED[state.step]}` } : this[`hear_${state.step}`](chatId, state, bare(answer), call)
    if (this.turn) this.turn.moved = true
    return result
  }

  hear_call(chatId, state, text, call) {
    if (text) this.registry.user.update({ name: nameInWords(text, call) })
    this.move(chatId, state, { step: 'style', aside: 0 })
    return { noted: text, next: `${text ? '用一句话应下这个称呼' : '用一句话带过'}，另起一段问 TA 喜欢你怎么跟 TA 说话，顺口举两三种，让 TA 有数` }
  }

  hear_style(chatId, state, text) {
    const style = text && this.talk(chatId, text)
    this.move(chatId, state, { step: 'name', aside: 0 })
    return { noted: text, next: `${style ? `从这一句起就这样说话（${style}）。用这个语气应一句` : '用一句话带过'}，另起一段说你叫「${this.registry.get(chatId).name}」，问 TA 想不想给你换个名字` }
  }

  hear_name(chatId, state, text) {
    const { name, version } = this.registry.get(chatId)
    if (text && text !== name) this.conductor.settings.update(chatId, { name: text }, version)
    this.move(chatId, state, { step: 'offers', aside: 0 })
    if (this.turn) this.turn.noted = true
    return { noted: text || name, next: '用一句话应下名字，说都记下了、想改随时说；另起一段请 TA 挑一样试试：输入框里会轮着出现几样，看到想试的按 Tab。不要列出是哪几样' }
  }

  /** A turn of the chat is over. */
  ended({ chatId, sessionId }, { outcome }, { quick = false } = {}) {
    const { turn } = this
    if (!turn || turn.quick !== quick || chatId !== this.registry.getDefault()?.id) return
    this.turn = null
    // The primary model answers the same words next, from where the talk stood.
    if (quick && outcome === 'error') {
      if (!this.over) this.move(chatId, turn.before, {})
      return
    }
    if (!turn.asked) return
    // The card stands after her words.
    if (turn.noted) {
      const message = this.registry.appendMessage(sessionId, { clientId: NOTED, role: 'notice', source: 'host', content: { kind: NOTED } })
      this.conductor.emit(chatId, { type: 'message', message })
    }
    const state = this.of(chatId)
    if (outcome !== 'completed' || turn.moved || !state) return
    this.move(chatId, state, state.aside + 1 < MOST_ASIDE ? { aside: state.aside + 1 } : { step: 'over' })
  }
}
