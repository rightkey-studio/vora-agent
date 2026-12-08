// The thinking suggestion: after a partner's turn ends normally, one short
// line the user is likely to send next, shown in the composer and taken with
// Tab. Modified from Cindy's prompt recommendation (Apache-2.0, Copyright 2026
// XD Inc.; see NOTICE): its rules are ported as they are (what makes a turn
// eligible, the recent turns it reads and how they are cut, the prompt, the
// short no-reasoning request with one retry, silence on any failure) and the
// code is written for this project.
//
// Lengths are UTF-16 code units, as Cindy counts them.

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

const SYSTEM_PROMPT = [
  'You are a terse predictive text engine for a coding chat input.',
  'Return only the predicted next user message — no quotes, markdown, commentary, or multiple options.',
  `Keep it under ${SUGGESTION_MAX_CHARS} characters. Make it actionable for a coding agent.`,
  "Match the user's language. The user types in Simplified Chinese.",
].join('\n')

const escapeReference = value => value.replace(/[&<>]/gu, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char])

// The last few turns of the user's and the partner's words. A long reply
// keeps its start and, more of, its end: where a reply sums up, asks or
// proposes the next step. Over the budget, the oldest side gives way.
export function suggestionContext(messages) {
  const lines = []
  for (const message of messages.filter(row => row.role === 'user' || row.role === 'assistant').slice(-RECENT_PAIRS * 2)) {
    const text = (message.content?.text ?? '').replace(/\s+/g, ' ').trim()
    const max = message.role === 'user' ? USER_MESSAGE_MAX : ASSISTANT_MESSAGE_MAX
    const cut = text.length <= max ? text
      : message.role === 'assistant' ? `${text.slice(0, Math.floor(max * 0.4))} … ${text.slice(-Math.floor(max * 0.6))}`
        : text.slice(0, max)
    if (cut) lines.push(`${message.role === 'user' ? 'User' : 'Assistant'}: ${cut}`)
  }
  const context = lines.join('\n')
  return context.length > CONTEXT_MAX ? context.slice(-CONTEXT_MAX) : context
}

export function suggestionPrompt(context, workingDir) {
  const prompt = [
    'Predict the next message the user is likely to type.',
    workingDir ? `Current working directory: ${escapeReference(workingDir)}` : null,
    '',
    '<recent_conversation>',
    escapeReference(context),
    '</recent_conversation>',
    '',
    'Return exactly one concise user prompt.',
    "Match the user's tone, brevity, phrasing, and terminology based on their recent messages.",
    'Do not copy prior messages verbatim.',
    'Make it actionable.',
    `Keep it under ${SUGGESTION_MAX_CHARS} characters.`,
    'No quotes, markdown, commentary, explanations, or multiple options.',
  ].filter(line => line !== null).join('\n')
  // The newest lines carry the reply just given and the instructions; a cut takes the oldest.
  return { system: SYSTEM_PROMPT, prompt: prompt.slice(-PROMPT_MAX) }
}

const QUOTES = [['"', '"'], ["'", "'"], ['“', '”'], ['‘', '’'], ['「', '」'], ['『', '』'], ['`', '`']]

// One line of plain text, or null: the model's wrapping quotes and a label
// it puts in front are taken off; anything spanning lines, or too long to be
// a line, is not a suggestion.
export function normalizeSuggestion(raw) {
  if (typeof raw !== 'string') return null
  let text = raw.trim().replace(/^(?:suggestion|prompt|next message|建议|下一句)\s*[:：]\s*/iu, '')
  for (const [open, close] of QUOTES) {
    if (text.length >= 2 && text.startsWith(open) && text.endsWith(close)) text = text.slice(open.length, -close.length).trim()
  }
  if (!text || text.length > OUTPUT_MAX || /[\r\n\u0000-\u001f\u007f]/u.test(text)) return null
  return Array.from(text).slice(0, SUGGESTION_MAX_CHARS).join('')
}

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
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

/**
 * One suggestion per completed turn. It is generated when a composer asks for
 * it (the partner's chat is open), so a partner that finishes in the
 * background costs nothing until it is opened; every window asking for the
 * same turn shares one request. Results live in memory only. A suggestion is
 * returned only while its turn is still the last thing that happened.
 */
export class PartnerSuggestions {
  /**
   * @param {object} options
   * @param {import('./conductor.js').PartnerConductor} options.conductor
   * @param {() => boolean} options.enabled - the user's switch, read on every step.
   * @param {(ms: number) => Promise<void>} [options.delay]
   */
  constructor({ conductor, enabled, delay = wait }) {
    this.conductor = conductor
    this.enabled = enabled
    this.delay = delay
    // partnerId → { revision, pending }
    this.entries = new Map()
  }

  // Whether the turn this suggestion answers is still current.
  current(partnerId, revision) {
    return this.enabled() && this.conductor.completedRevision(partnerId) === revision
  }

  async suggest(partnerId) {
    if (!this.enabled()) return NONE
    const revision = this.conductor.completedRevision(partnerId)
    if (revision === null) {
      this.entries.delete(partnerId)
      return NONE
    }
    let entry = this.entries.get(partnerId)
    if (entry?.revision !== revision) {
      entry = { revision, pending: this.generate(partnerId, revision).catch(() => null) }
      this.entries.set(partnerId, entry)
    }
    const text = await entry.pending
    return text && this.current(partnerId, revision) ? { revision, text } : NONE
  }

  async generate(partnerId, revision) {
    const { messages, workingDir } = this.conductor.suggestionMaterial(partnerId, RECENT_PAIRS * 2)
    const context = suggestionContext(messages)
    if (!context) return null
    const { system, prompt } = suggestionPrompt(context, workingDir)
    const attempt = async () => {
      if (!this.current(partnerId, revision)) return null
      return normalizeSuggestion(await this.conductor.completeText(partnerId, {
        system, prompt, maxTokens: SUGGESTION_MAX_TOKENS, signal: AbortSignal.timeout(SUGGESTION_TIMEOUT_MS),
      }))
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
