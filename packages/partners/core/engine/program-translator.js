// What an official program says and does in one session as the timeline rows
// every engine writes: `assistant` { text, usage? }, `thinking` { text },
// `tool_use` { name, arguments }, `tool_result` { text, isError, images? },
// plus live `delta`s.

import { randomUUID } from 'node:crypto'
import { redactSecrets } from '../codex/translator.js'

const CONTEXT_OVERFLOW_RE = /context[_\s-]*(?:window|length)[\s\S]{0,40}(?:exceed|too long|full)|maximum context length|input token count[\s\S]{0,40}exceeds|prompt is too long/i
const SIGN_IN_RE = /not (?:signed|logged) in|sign[- ]?in (?:again|required)|unauthenticated|authentication required|invalid_grant/i
const QUOTA_RE = /quota|usage limit|out of credits|insufficient[_ ](?:balance|credits)/i
const RATE_RE = /rate.?limit|too many requests|RESOURCE_EXHAUSTED|\b429\b/i

/**
 * A program's failure as the conductor records it. These programs report
 * failures in words, so the code the interface knows is read from them.
 * @param {unknown} error
 * @param {{ engine: string, name: string, signedOut?: boolean }} options - `signedOut`: the program said so by a code of its own.
 * @returns {{ code: string, message: string, fault?: 'context-overflow' }}
 */
export function classifyFailure(error, { engine, name, signedOut = false }) {
  const message = redactSecrets(error?.message || `${name} 本轮出错`)
  if (CONTEXT_OVERFLOW_RE.test(message)) return { code: `${engine}-context-overflow`, message, fault: 'context-overflow' }
  if (signedOut || SIGN_IN_RE.test(message)) return { code: 'ACCOUNT_SIGN_IN_REQUIRED', message }
  if (QUOTA_RE.test(message)) return { code: 'QUOTA', message }
  if (RATE_RE.test(message)) return { code: 'RATE_LIMIT', message }
  return { code: typeof error?.code === 'string' ? error.code : `${engine}-error`, message }
}

/** A turn's usage with that of one more request to the model. */
export function addUsage(total, { inputTokens = 0, cachedReadTokens = 0, outputTokens = 0 }) {
  return {
    inputTokens: (total?.inputTokens ?? 0) + inputTokens,
    cacheReadTokens: (total?.cacheReadTokens ?? 0) + cachedReadTokens,
    outputTokens: (total?.outputTokens ?? 0) + outputTokens,
  }
}

/**
 * Text comes in pieces, so a reply or a thought becomes a row once something
 * else begins; the last reply waits for the turn's end, which brings the usage.
 * Calls outlive their turn: a background command ends when it ends.
 */
export class ProgramTranslator {
  /**
   * @param {object} options
   * @param {string} options.sessionId
   * @param {(event: import('./interface.js').EngineEvent) => void} options.emit
   * @param {() => string | null} options.model - the model answering now.
   */
  constructor({ sessionId, emit, model }) {
    this.sessionId = sessionId
    this.emit = emit
    this.model = model
    this.reply = null
    this.thought = null
    // Tool call ID → its latest state, from its announcement to its result.
    this.calls = new Map()
  }

  /** Whether a call goes on after its turn. */
  isBackground() { return false }
  /** What a reply shows besides its words, before its row. */
  beforeReply() {}

  /** Whether a call of the running turn has no result yet; background commands do not count. */
  get working() {
    return [...this.calls.values()].some(call => !this.isBackground(call))
  }

  message(clientId, role, content, toolUseId) {
    const model = role === 'tool_result' ? null : this.model()
    this.emit({ type: 'message', clientId: `${this.sessionId}:${clientId}`, role, content, ...(toolUseId ? { toolUseId } : {}), ...(model ? { model } : {}) })
  }

  /** `messageId` changes with each reply of the model's. */
  say(text, messageId) {
    if (!text) return
    this.flushThought()
    if (this.reply && this.reply.messageId !== messageId) this.flushReply()
    this.reply ??= { messageId, text: '' }
    const words = this.reply.text ? text : text.trimStart()
    if (!words) return
    this.reply.text += words
    this.emit({ type: 'delta', block: 'text', text: words })
  }

  /** Something said whole, as a thought. */
  note(text) { this.message(`thought:${randomUUID()}`, 'thinking', { text }) }

  think(text) {
    if (!text) return
    this.flushReply()
    this.thought = (this.thought ?? '') + text
    this.emit({ type: 'delta', block: 'reasoning', text })
  }

  /** @param {{ name: string, arguments: any }} call */
  callRow(id, call) {
    this.flush()
    this.message(`${id}:call`, 'tool_use', call, id)
  }

  /** @param {{ text: string, isError: boolean, images?: any[] }} result */
  resultRow(id, { text, ...result }) {
    this.message(`${id}:result`, 'tool_result', { text: redactSecrets(text), ...result }, id)
  }

  flushThought() {
    const text = this.thought?.trim()
    this.thought = null
    if (text) this.note(text)
  }

  flushReply({ usage = null, interrupted = false } = {}) {
    const text = this.reply?.text.trimEnd()
    this.reply = null
    if (!text) return
    this.beforeReply(text)
    this.message(`reply:${randomUUID()}`, 'assistant', { text, ...(usage ? { usage } : {}), ...(interrupted ? { interrupted: true } : {}) })
  }

  /** Writes what was said so far, before something else reads after it. */
  flush() {
    this.flushThought()
    this.flushReply()
  }

  /** The turn ended. A stop ends its calls too; background commands go on and report when they end. */
  finish({ usage = null, interrupted = false } = {}) {
    this.flushThought()
    this.flushReply({ usage, interrupted })
    if (interrupted) this.dropCalls(call => !this.isBackground(call))
  }

  /** Those calls ended without a result of their own: stopped, or their process is gone. A subclass gives `dropCall(id)`. */
  dropCalls(ended = () => true) {
    for (const [id, call] of [...this.calls]) if (ended(call)) this.dropCall(id)
  }
}
