// A new partner speaks first, once: when its own chat is first looked at. Its quick model says it from what the partner is
// and where it comes from (words.js), without tools; what does not come in time is said in fixed words, so that there always
// is a greeting. The default partner has a first talk of its own (first-talk/).
import { setTimeout as delay } from 'node:timers/promises'
import { PartnerError } from '../partners/errors.js'
import { MADE, SETS, greetingPrompt } from './words.js'

const WAIT_MS = 8000
// Nobody says hello in the same instant.
const LEAST_MS = 700
const TOKENS_MAX = 400
// Two sentences. Whatever is longer did not keep to what was asked.
const LENGTH_MAX = 240
const WORK_MAX = 3

const wordsOf = raw => {
  const text = String(raw ?? '').trim().replace(/^["“「]([^"“”「」]*)["”」]$/u, '$1').trim()
  return text && [...text].length <= LENGTH_MAX ? text : null
}

export class Greetings {
  /**
   * @param {object} options
   * @param {import('../engine/conductor.js').PartnerConductor} options.conductor
   * @param {{ store: import('../groups/store.js').GroupStore, work: import('../groups/work.js').GroupWork } | null} [options.groups]
   * @param {number} [options.waitMs]
   * @param {number} [options.leastMs]
   * @param {() => number} [options.random]
   */
  constructor({ conductor, groups = null, waitMs = WAIT_MS, leastMs = LEAST_MS, random = Math.random }) {
    Object.assign(this, { conductor, groups, waitMs, leastMs, random, registry: conductor.registry })
    // partnerId → what ends the wait for its words.
    this.writing = new Map()
    conductor.attachGreetings(this)
    this.stop = conductor.observe(chatId => { if (this.writing.has(chatId) && !this.due(chatId)) this.writing.get(chatId).abort() })
  }

  close() {
    this.stop()
    for (const wait of this.writing.values()) wait.abort()
    this.writing.clear()
  }

  // The user who speaks first is answered, not greeted.
  due(partnerId) {
    if (!this.registry.greets(partnerId)) return false
    const { status, canonicalSessionId } = this.registry.get(partnerId)
    return status === 'active' && !this.registry.wordsOfUser(canonicalSessionId, 1).length && !this.registry.queue(canonicalSessionId).inputs.length
  }

  /** @returns {'due' | 'writing' | null} for the clients: whether it is still to greet the user who looks at its chat. */
  view(partnerId) { return this.due(partnerId) ? this.writing.has(partnerId) ? 'writing' : 'due' : null }

  /**
   * The user looks at the chat of a partner that has not greeted them. Called twice, on this computer and on a phone, it is said once.
   * @param {string} partnerId
   * @param {'zh' | 'en'} lang
   * @returns {Promise<void>} once it is said, or need not be any more.
   */
  async greet(partnerId, lang) {
    if (this.writing.has(partnerId) || !this.due(partnerId)) return
    const wait = new AbortController()
    this.writing.set(partnerId, wait)
    this.conductor.emit(partnerId, { type: 'greeting' })
    const [text] = await Promise.all([this.words(partnerId, lang, AbortSignal.any([wait.signal, AbortSignal.timeout(this.waitMs)])), delay(this.leastMs, null, { signal: wait.signal }).catch(() => { /* Nobody waits for it any more. */ })])
    if (this.writing.get(partnerId) !== wait) return
    this.writing.delete(partnerId)
    if (!this.due(partnerId)) return
    // Its primary model is told of it with the user's first words, as of what the quick model says (conductor.lead).
    const message = this.registry.greeted(partnerId, { clientId: 'greeting', role: 'assistant', source: 'host', content: { text, quick: 1 } })
    this.conductor.lanes.get(partnerId)?.outdate()
    this.conductor.emit(partnerId, { type: 'message', message })
  }

  async words(partnerId, lang, signal) {
    const { name, jobTitle } = this.registry.get(partnerId), origin = this.registry.originOf(partnerId)
    const set = SETS[Math.floor(this.random() * SETS.length)]
    try {
      const said = wordsOf(await this.ask(partnerId, { origin, set, lang }, signal))
      if (said) return said
    } catch { /* No model, or none in time. */ }
    return origin ? MADE[lang](name, jobTitle, origin.by.name) : set[lang](name, jobTitle)
  }

  // An engine that takes no notice of the signal is not waited for either.
  ask(partnerId, { origin, set, lang }, signal) {
    const { persona, memory } = this.conductor.promptBlocks(partnerId, this.conductor.sessionOf(partnerId))
    const over = new Promise((_, reject) => signal.addEventListener('abort', () => reject(new PartnerError('timeout', '没有等到招呼')), { once: true }))
    return Promise.race([over, this.conductor.completeText(partnerId, {
      system: [...persona, ...memory.filter(block => block.kind === 'profile')].map(block => block.text).join('\n\n'),
      prompt: greetingPrompt({ origin, places: this.places(partnerId), set, lang }), maxTokens: TOKENS_MAX, signal,
    })])
  }

  places(partnerId) {
    if (!this.groups) return []
    const names = this.groups.store.groupsOf(partnerId).map(id => this.groups.store.get(id).name)
    const given = this.groups.work.errandsOf(partnerId).filter(row => ['pending', 'running', 'waiting'].includes(row.state)).slice(0, WORK_MAX)
    if (!names.length) return []
    return [`你现在在：${names.map(name => `群聊「${name}」`).join('、')}，${given.length ? `手上的活：${given.map(row => row.title).join('；')}` : '手上还没有活'}`]
  }
}
