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
import { STYLES, WORDS } from './words.js'

const FILE = 'first-talk.json'
const QUESTIONS = ['call', 'style', 'name']
const IDEAS = 3
const STYLE_MAX = 60
const WANT_MAX = 200
// Turns in a row in which the user went on to something else, after which nothing is asked any more.
const MOST_ASIDE = 2
export const NOTED = 'first-talk-noted'

const ASKED = {
  call: '该怎么称呼 TA',
  style: 'TA 喜欢你怎么跟 TA 说话（界面上有干脆利落、温柔耐心、爱开玩笑可选）',
  name: '要不要给你改名',
}
const line = text => String(text).replace(/\s+/gu, ' ').trim()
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
    // The turn under way was told which question stands (`asked`), and answered it (`moved`).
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
    return { lang: 'zh', want: '', aside: 0, ideas: [], used: [], trying: null, own: 0, ...state }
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
  }

  /** What the chat shows beside the messages: null once there is nothing left to pick. */
  view(chatId) {
    const state = this.of(chatId)
    if (!state) return null
    const { step, aside, trying } = state
    if (step === 'waiting') return { step, choices: [], offers: [] }
    const t = WORDS[state.lang]
    const name = this.registry.get(chatId).name, account = this.registry.user.accountName()
    const choices = {
      call: () => [...(account ? [t.callMe(account)] : []), t.skip],
      style: () => [...Object.values(t.styles), t.skip],
      name: () => state.ideas.length ? [...state.ideas, t.keep(name)] : [t.keep(name), t.think],
      offers: () => trying === 'play' ? state.own ? [t.stop] : t.scenes : this.halfTeam(state) ? [t.more] : [],
    }[step]
    return { step, choices: aside ? [] : choices().map(text => ({ text, ...(text === t.skip && { quiet: true }) })), offers: step === 'offers' && trying !== 'play' ? this.offers(state).map(id => t.offers[id]) : [] }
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
    const id = Object.keys(STYLES).find(id => Object.values(WORDS).some(({ styles }) => styles[id] === style))
    const { soul, version } = this.conductor.settings.profile(chatId)
    this.conductor.settings.update(chatId, { soul: withStyle(soul, style, id && STYLES[id]) }, version)
    return id ? `${style}：${STYLES[id]}` : style
  }

  /** What the model must know with this input of the user's. */
  lead(chatId, { content }) {
    const state = this.of(chatId)
    // A partner may ask for another only after the user spoke (core/system/requests.js), so the second of a team is theirs to call for.
    if (content.answered?.ability === 'partners' && content.answered.made && state && this.halfTeam(state)) {
      return `（团队还差一位：说完第一位到了，接着问用户要不要把你说的第二位也请来，然后结束这一轮。界面上有「${WORDS[state.lang].more}」可点）\n\n`
    }
    // Only what the user says themself.
    if (!state || state.step === 'waiting' || ['handed', 'relay', 'approved', 'group', 'answered', 'opened', 'scheduled'].some(key => content[key])) return ''
    if (state.step !== 'offers') {
      this.turn = { asked: true, moved: false }
      return `（这是你和用户第一次说话，你刚问了${ASKED[state.step]}。TA 这句是回答或跳过，就直接调用 first_talk_answer，调用前一个字都不要说，之后只照返回的 next 说一遍；TA 是在交代事情，就直接去办，不要再问刚才的问题）\n\n`
    }
    const said = bare(content.text ?? ''), t = WORDS[state.lang]
    const picked = this.offers(state).find(id => t.offers[id] === said)
    if (picked) {
      this.move(chatId, state, { used: [...state.used, picked], trying: picked, own: 0 })
      return `（${this.shows(picked, state)}）\n\n`
    }
    if (said === t.more && this.halfTeam(state)) return '（用 partner_create 提你说过的第二位）\n\n'
    if (state.trying === 'play') {
      if (said.toLowerCase() !== t.stop.toLowerCase()) {
        if (!state.own) this.move(chatId, state, { own: 1 })
        return ''
      }
      this.move(chatId, state, { trying: null, own: 0 })
      return '（用户喊停了：出戏，用你平常的语气说一句回来了）\n\n'
    }
    // One word more about what is being tried belongs to it; after that the user is on something of their own.
    this.move(chatId, state, state.trying && !state.own ? { own: 1 } : { step: 'over' })
    return ''
  }

  /** Whether the team that is being tried has only its first partner. */
  halfTeam({ trying }) { return trying === 'team' && this.others().length === 1 }

  /** The names of the partners besides the one who talks. */
  others() { return this.registry.list().filter(partner => partner.kind !== 'default').map(partner => partner.name) }

  shows(id, { want }) {
    const likes = want ? `用户说过最想做的是：${want}。` : ''
    return {
      team: `用户想看你怎么组团队。${likes}先用一句话说打算请哪两位、各管什么，岗位要互相配合，名字像人名；再用 partner_create 提第一位。用户点了允许才会建。一次只能提一位，第二位等第一位到了再问用户`,
      group: `用户想看群聊。现在的伙伴有：${this.others().join('、')}。${likes}先用一句话说拉谁、聊什么，再用 group_open 提出来；用户点了允许才会建`,
      play: `用户想和你演一场戏。只问一句想演哪一场、说「停」你就回来，不用列出选项：界面上有「${WORDS.zh.scenes.join('」「')}」可点。选定后直接进戏，动作写在括号里，每次只推进一小步，把话留给用户`,
      daily: `用户想每天早上听你讲一件事。${likes}先用一句话说讲什么，再用 scheduled_task_create 提出来：每天 09:00，讲一件这方面的新鲜事，三分钟能看完；用户点了允许才会设`,
    }[id]
  }

  /** Only for the chat the talk is in, and only until it is over. */
  tools({ chatId }) {
    if (!this.of(chatId)) return []
    return [tool('first_talk_answer', '用户回答了你在第一次对话里问的事（称呼、说话方式、你的名字），或说跳过时调用。它记下来，并告诉你接着说什么。用户在说别的事时不要调用。', {
      answer: { type: 'string', description: '用户的回答本身，不带「叫我」「吧」这类话。称呼必须是用户的原话；跳过或保持原样时写空字符串' },
      ideas: { type: 'array', items: { type: 'string' }, description: `只在用户让你帮忙想名字时写：${IDEAS} 个不超过 6 个字的名字，answer 留空` },
    }, ['answer'], (args, call) => this.hear(chatId, args, call))]
  }

  hear(chatId, { answer, ideas = [] }, call) {
    const state = this.of(chatId)
    if (!QUESTIONS.includes(state?.step)) throw new PartnerError('nothing-asked', '现在没有在问用户什么，直接回应用户')
    const text = bare(answer)
    const result = this[`hear_${state.step}`](chatId, state, text, call, ideas.map(bare).filter(Boolean).slice(0, IDEAS))
    if (this.turn) this.turn.moved = true
    return result
  }

  hear_call(chatId, state, text, call) {
    if (text) this.registry.user.update({ name: nameInWords(text, call) })
    this.move(chatId, state, { step: 'style', aside: 0 })
    return { noted: text, next: `${text ? '用一句话应下这个称呼' : '用一句话带过'}，另起一段问 TA 喜欢你怎么跟 TA 说话。不要列出选项，界面上有可点的` }
  }

  hear_style(chatId, state, text) {
    const style = text && this.talk(chatId, text)
    this.move(chatId, state, { step: 'name', aside: 0 })
    return { noted: text, next: `${style ? `从这一句起就这样说话（${style}）。用这个语气应一句` : '用一句话带过'}，另起一段说你叫「${this.registry.get(chatId).name}」，问 TA 想不想给你换个名字。不要列出选项` }
  }

  hear_name(chatId, state, text, _call, ideas) {
    if (ideas.length && !text) {
      this.move(chatId, state, { ideas, aside: 0 })
      return { next: '用一句话请 TA 挑一个或自己起一个。名字已经显示成可点的，不用再写一遍' }
    }
    const { name, version } = this.registry.get(chatId)
    if (text && text !== name) this.conductor.settings.update(chatId, { name: text }, version)
    this.move(chatId, state, { step: 'offers', aside: 0, ideas: [] })
    if (this.turn) this.turn.noted = true
    return { noted: text || name, next: '用一句话应下名字，说都记下了、想改随时说；另起一段请 TA 挑一样试试。不要列出能做什么，下面会出现记下的卡片和可点的几样' }
  }

  /** A turn of the chat is over. */
  ended({ chatId, sessionId }, { outcome }) {
    const { turn } = this
    if (!turn || chatId !== this.registry.getDefault()?.id) return
    this.turn = null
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
