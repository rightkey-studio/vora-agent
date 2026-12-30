// The prompt suggestion: after a turn ends normally, one short line the user
// is likely to send next, shown in the composer and taken with Tab. Modified from Cindy's prompt recommendation (Apache-2.0, Copyright 2026
// XD Inc.; see NOTICE): its rules are ported (what makes a turn
// eligible, the recent turns it reads and how they are cut, the prompt, the
// short no-reasoning request with one retry, silence on any failure), its
// prompt speaks of conversations of any kind instead of coding only, and the
// code is written for this project.
//
// Lengths are UTF-16 code units, as Cindy counts them.

import { shippedPrompt } from '../prompts/shipped.js'

export const SUGGESTION_MAX_CHARS = 140
const RECENT_PAIRS = 3
const USER_MESSAGE_MAX = 400
const ASSISTANT_MESSAGE_MAX = 600
const CONTEXT_MAX = 2000
const PROMPT_MAX = CONTEXT_MAX + 1024
const OUTPUT_MAX = 512
export const SUGGESTION_MAX_TOKENS = 96
export const SUGGESTION_TIMEOUT_MS = 12_000
export const SUGGESTION_RETRY_DELAY_MS = 1_500

const suggestingPrompt = shippedPrompt({ id: 'suggestion', group: 'chat', label: { zh: '输入建议', en: 'Input suggestion' }, description: { zh: '每次回答写完后，快速模型用它猜你下一句，显示在输入框里。', en: 'After each reply the quick model guesses your next message with it, shown in the composer.' }, slots: { wanted: { zh: '要猜一句还是几句', en: 'one guess or several' } }, text: [
  'You are a terse predictive text engine for the input box of a chat between a user and their assistant.',
  'Return only the {{wanted}}.',
  `Keep it under ${SUGGESTION_MAX_CHARS} characters. Write it in the user's own voice, as something they would say to the assistant.`,
  "Write in the language of the user's recent messages.",
].join('\n') })
const ONE_GUESS = 'predicted next user message — no quotes, markdown, commentary, or multiple options'
const SEVERAL_GUESSES = 'predicted next user messages, one per line — no quotes, markdown, or commentary'

/** @returns {string} `value` as quoted data, unable to close the tag it stands in. */
export const quoteReference = value => value.replace(/[&<>]/gu, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char])

/**
 * A long text keeps its start and, more of, its end: where a reply sums up, asks or proposes the next step.
 * @returns {string} `value` on one line, about `max` long at most.
 */
export function shortened(value, max) {
  const text = (value ?? '').replace(/\s+/g, ' ').trim()
  return text.length <= max ? text : `${text.slice(0, Math.floor(max * 0.4))} … ${text.slice(-Math.floor(max * 0.6))}`
}

// The last few turns of the user's and the assistant's words. Over the budget, the oldest side gives way.
export function suggestionContext(messages) {
  const lines = []
  for (const message of messages.filter(row => row.role === 'user' || row.role === 'assistant').slice(-RECENT_PAIRS * 2)) {
    const text = message.content?.text
    // A question says what it is about at its start.
    const cut = message.role === 'user' ? (text ?? '').replace(/\s+/g, ' ').trim().slice(0, USER_MESSAGE_MAX) : shortened(text, ASSISTANT_MESSAGE_MAX)
    if (cut) lines.push(`${message.role === 'user' ? 'User' : 'Assistant'}: ${cut}`)
  }
  const context = lines.join('\n')
  return context.length > CONTEXT_MAX ? context.slice(-CONTEXT_MAX) : context
}

/** How many a first talk asks for: what it asks is answered in several ways, and a new user is shown what they are. */
const SEVERAL = 3

export function suggestionPrompt(context, workingDir, several = false) {
  const prompt = [
    'Predict the next message the user is likely to type.',
    workingDir ? `Current working directory: ${quoteReference(workingDir)}` : null,
    '',
    '<recent_conversation>',
    quoteReference(context),
    '</recent_conversation>',
    '',
    several ? `Return ${SEVERAL} clearly different concise user messages, each on a line of its own: answers to what the last reply asks. Take the options it names first.`
      : 'Return exactly one concise user message: the next step that follows from the last reply, or an answer to what it asks.',
    "Match the user's tone, brevity, phrasing, and terminology based on their recent messages.",
    'Do not copy prior messages verbatim.',
    `Keep ${several ? 'each of them' : 'it'} under ${SUGGESTION_MAX_CHARS} characters.`,
    several ? 'No quotes, numbers, markdown, commentary, or explanations.' : 'No quotes, markdown, commentary, explanations, or multiple options.',
  ].filter(line => line !== null).join('\n')
  // The newest lines carry the reply just given and the instructions; a cut takes the oldest.
  return { system: suggestingPrompt({ wanted: several ? SEVERAL_GUESSES : ONE_GUESS }), prompt: prompt.slice(-PROMPT_MAX) }
}

const QUOTES = [['"', '"'], ["'", "'"], ['“', '”'], ['‘', '’'], ['「', '」'], ['『', '』'], ['`', '`']]

/**
 * What a model answered when asked for one line of plain text, without its wrapping quotes and the label it put in front.
 * @param {string} raw
 * @param {RegExp} label
 * @returns {string | null} null for anything that spans lines or is too long to be one.
 */
export function oneLine(raw, label) {
  if (typeof raw !== 'string') return null
  let text = raw.trim().replace(label, '')
  for (const [open, close] of QUOTES) {
    if (text.length >= 2 && text.startsWith(open) && text.endsWith(close)) text = text.slice(open.length, -close.length).trim()
  }
  return !text || text.length > OUTPUT_MAX || /[\r\n\u0000-\u001f\u007f]/u.test(text) ? null : text
}

export function normalizeSuggestion(raw) {
  const text = oneLine(raw, /^(?:suggestion|prompt|next message|建议|下一句)\s*[:：]\s*/iu)
  return text && [...text].slice(0, SUGGESTION_MAX_CHARS).join('')
}

/** @returns {string[]} The lines of an answer that was asked for several, each once. */
const normalizeSuggestions = raw => typeof raw !== 'string' ? [] : [...new Set(raw.split('\n').map(line => normalizeSuggestion(line.replace(/^\s*(?:[-*•]|\d+[.)、．])\s*/u, ''))).filter(Boolean))].slice(0, SEVERAL)

// Failures worth one more try: the request timed out, did not get through,
// came back empty, or the provider was busy. A missing model, refused
// credentials or an unusable answer are not tried again. `failure` is the
// model service's serializable account (LlmFailure), on its errors and on
// the engine's for a stream that ended in one.
const TRANSIENT_CODES = new Set(['empty-response', 'TIMEOUT', 'TRANSPORT', 'STREAM_CLOSED'])
export function isTransientFailure(error) {
  if (error?.name === 'TimeoutError') return true
  const status = error?.failure?.status ?? error?.status
  if (Number.isInteger(status)) return status === 429 || status >= 500
  return TRANSIENT_CODES.has(error?.failure?.code ?? error?.code)
}

const NONE = Object.freeze({ revision: null, text: null })
const given = (revision, [text, ...more]) => text ? { revision, text, ...(more.length && { more }) } : NONE
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

/**
 * One suggestion per completed turn. It is generated when a composer asks for
 * it (the chat is open, the user's switch is on), so one that finishes in the
 * background costs nothing until it is opened; every window asking for the
 * same turn shares one request. Results live in memory only. A suggestion is
 * returned only while its turn is still the last thing that happened.
 */
export class PartnerSuggestions {
  /**
   * @param {object} options
   * @param {import('./conductor.js').PartnerConductor} options.conductor
   * @param {(ms: number) => Promise<void>} [options.delay]
   */
  constructor({ conductor, delay = wait }) {
    this.conductor = conductor
    this.delay = delay
    // chatId → { revision, pending }
    this.entries = new Map()
  }

  // Whether the turn this suggestion answers is still current.
  current(chatId, revision) {
    return this.conductor.completedRevision(chatId) === revision
  }

  /** @returns {Promise<{ revision: number | null, text: string | null, more?: string[] }>} `more` are shown after `text`, in turn. */
  async suggest(chatId) {
    const proposed = this.conductor.firstTalk?.proposes(chatId)
    if (proposed) {
      const revision = this.conductor.idleRevision(chatId)
      return revision === null ? NONE : given(revision, proposed)
    }
    const revision = this.conductor.completedRevision(chatId)
    if (revision === null) {
      this.entries.delete(chatId)
      return NONE
    }
    let entry = this.entries.get(chatId)
    if (entry?.revision !== revision) {
      entry = { revision, pending: this.generate(chatId, revision).catch(() => null) }
      this.entries.set(chatId, entry)
    }
    const texts = await entry.pending
    return texts && this.current(chatId, revision) ? given(revision, texts) : NONE
  }

  async generate(chatId, revision) {
    const { messages, workingDir } = this.conductor.suggestionMaterial(chatId, RECENT_PAIRS * 2)
    const context = suggestionContext(messages)
    if (!context) return null
    const several = Boolean(this.conductor.firstTalk?.of(chatId))
    const { system, prompt } = suggestionPrompt(context, workingDir, several)
    const attempt = async () => {
      if (!this.current(chatId, revision)) return null
      const raw = await this.conductor.completeText(chatId, { system, prompt, maxTokens: SUGGESTION_MAX_TOKENS, signal: AbortSignal.timeout(SUGGESTION_TIMEOUT_MS) })
      return several ? normalizeSuggestions(raw) : [normalizeSuggestion(raw)]
    }
    try {
      return await attempt()
    } catch (error) {
      if (!isTransientFailure(error)) throw error
      await this.delay(SUGGESTION_RETRY_DELAY_MS)
      return attempt()
    }
  }
}
