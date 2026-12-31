// The name of a conversation. Its first words stand in until a round has been answered; then the quick model names what
// it is about. A title is the user's own as soon as it is anything but those first words, and is never replaced.
import { shippedPrompt } from '../prompts/shipped.js'
import { oneLine, quoteReference, shortened } from './suggestion.js'

const FIRST_WORDS_MAX = 40
const TITLE_MAX = 24
// A round that has no topic yet, or whose request failed, leaves the naming to the next one, up to this many.
const NAMING_ROUNDS = 3
const QUOTED_MAX = 600
export const TITLE_MAX_TOKENS = 64
export const TITLE_TIMEOUT_MS = 12_000

const namingPrompt = shippedPrompt({ id: 'title', group: 'chat', label: { zh: '生成标题', en: 'Naming a conversation' }, description: { zh: '一段对话聊完第一轮后，快速模型用它起标题。', en: 'The quick model names a conversation with it after the first round.' }, text: [
  'You name conversations for a sidebar.',
  'Return only the title: no quotes, markdown, label, ending punctuation or commentary.',
  'Name the subject or the goal, not the act of asking. Keep product names, file names and code as they are written.',
  'Use the language the user writes in: 4 to 12 characters for Chinese, 2 to 6 words otherwise.',
  'When the conversation has no subject yet, such as a mere greeting, return a single hyphen.',
].join('\n') })

/**
 * @param {string} words - what the user wrote.
 * @returns {string} their first line, cut to a title's length; empty when there is none.
 */
export function firstWords(words) {
  const line = [...words.trim().split('\n')[0].replace(/\s+/g, ' ').trim()]
  return line.length > FIRST_WORDS_MAX ? `${line.slice(0, FIRST_WORDS_MAX).join('')}…` : line.join('')
}

// The ending punctuation goes, inside the quotes and after them.
const unended = value => value?.trim().replace(/[。.!！,，;；:：]+$/u, '')

/**
 * @param {string} raw - the model's answer.
 * @returns {string | null} a title, or null when it gave none.
 */
export function normalizeTitle(raw) {
  const text = unended(oneLine(unended(raw), /^(?:title|标题)\s*[:：]\s*/iu))
  return text && !/^[-—–]+$/u.test(text) && [...text].length <= TITLE_MAX ? text : null
}

function titlePrompt(messages) {
  const lines = messages.map(row => [row.role, shortened(row.content.text, QUOTED_MAX)]).filter(([, text]) => text)
    .map(([role, text]) => `${role === 'user' ? 'User' : 'Assistant'}: ${text}`)
  return ['Name this conversation.', '', '<conversation>', quoteReference(lines.join('\n')), '</conversation>'].join('\n')
}

/** Names the conversations of a conductor as their first rounds end. */
export class ConversationTitles {
  /** @param {{ registry: object, conductor: import('./conductor.js').PartnerConductor }} options */
  constructor({ registry, conductor }) {
    this.registry = registry
    this.conductor = conductor
    this.naming = new Set()
    this.closing = new AbortController()
    this.stop = conductor.observe((chatId, event) => {
      if (event.type === 'turn-end' && event.outcome === 'completed') void this.name(chatId)
    })
  }

  // The rounds a conversation is still named from, or null: a partner's chat, one the user named, or one well under way.
  unnamed(chatId) {
    if (!this.registry.isTask(chatId)) return null
    const users = this.registry.firstMessages(chatId, 'user', NAMING_ROUNDS + 1)
    if (users.length > NAMING_ROUNDS) return null
    const first = users.map(row => firstWords(row.content.text ?? '')).find(Boolean) ?? ''
    return this.registry.task(chatId).title === first ? users : null
  }

  // A failure is silent: the first words stay, and the next round tries again.
  async name(chatId) {
    const users = !this.naming.has(chatId) && this.unnamed(chatId)
    if (!users) return
    this.naming.add(chatId)
    try {
      const [answer] = this.registry.messagePage(chatId, { limit: 1, roles: ['assistant'] }).messages
      const title = normalizeTitle(await this.conductor.completeText(chatId, {
        system: namingPrompt(), prompt: titlePrompt([...users, ...(answer ? [answer] : [])]), maxTokens: TITLE_MAX_TOKENS,
        signal: AbortSignal.any([this.closing.signal, AbortSignal.timeout(TITLE_TIMEOUT_MS)]),
      }))
      // The user may have named, or deleted, it meanwhile.
      if (title && !this.closing.signal.aborted && this.unnamed(chatId)) {
        this.registry.renameTask(chatId, title)
        this.conductor.emit(chatId, { type: 'title', title })
      }
    } catch { /* No model, or no answer. */ } finally {
      this.naming.delete(chatId)
    }
  }

  close() {
    this.stop()
    this.closing.abort()
  }
}
