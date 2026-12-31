// Codex app-server v2 thread notifications as partner engine events, the same
// timeline rows the DSH engine writes: `assistant` { text, usage? },
// `thinking` { text }, `tool_use` { name, arguments }, `tool_result`
// { text, isError }, plus live `delta`s. Modified from Cindy's Codex
// translator (Apache-2.0, Copyright 2026 XD Inc.; see NOTICE): ported from
// TypeScript to JavaScript; kept are the item dispatch, the reasoning text
// choice (summary before raw content), the tool names and result texts of
// command, file-change, MCP and dynamic tool items, the file-citation
// normalization of the final reply and the error classification. Cindy's
// sampling-retry bookkeeping, token-speed meter, web-citation stripping,
// sub-agent cards (sub-agents.js) and rollout plan recovery are not ported; a generated image
// is a tool call whose result carries the image, as Cindy keeps its bytes
// apart from the saved path; a turn's usage goes on its last reply as the DSH
// engine puts it on a step's reply.

import { resolve } from 'node:path'
import { codexErrorInfoTag, Notification } from './app-server/protocol.js'
import { PARTNER_MCP_SERVER } from '../engine/partner-mcp.js'
import { asksAlong } from './request-user-input.js'
import { diffOf, keptChanges, openedText } from '../engine/wants.js'

// ── file citations ───────────────────────────────────────────────────────────
// Codex marks a file reference as `:codex-file-citation{path="…" …}`; the
// reply shows the path as inline code. The attribute run is non-quote,
// non-brace characters or double-quoted strings (with \" and \\ escapes), so a
// path with braces or quotes still matches.
const CITATION_RE = /:codex-file-citation\{((?:[^"{}]|"(?:[^"\\]|\\.)*")*)\}/g
const CITATION_OPEN = ':codex-file-citation{'
const CITATION_UNFINISHED = -1
const CITATION_POISONED = -2

// A fence one backtick longer than the longest run inside, padded where CommonMark would strip.
function inlineCodePath(path) {
  const longestRun = path.match(/`+/g)?.reduce((max, run) => Math.max(max, run.length), 0) ?? 0
  const fence = '`'.repeat(longestRun + 1)
  const symmetricSpace = path.startsWith(' ') && path.endsWith(' ') && path.trim().length > 0
  const pad = path.startsWith('`') || path.endsWith('`') || symmetricSpace ? ' ' : ''
  return `${fence}${pad}${path}${pad}${fence}`
}

// `path=` must start the attributes or follow whitespace; only \" and \\ are
// escapes, so a Windows path keeps its backslashes, and exactly two leading
// backslashes are a native UNC prefix.
function extractCitationPath(attrs) {
  const raw = /(?:^|\s)path="((?:[^"\\]|\\.)*)"/.exec(attrs)?.[1]
  if (raw === undefined) return undefined
  const nativeUnc = raw.startsWith('\\\\') && raw[2] !== '\\'
  return (nativeUnc ? '\\\\' : '') + (nativeUnc ? raw.slice(2) : raw).replace(/\\([\\"])/g, '$1')
}

export function normalizeCodexFileCitations(text) {
  if (!text.includes(CITATION_OPEN)) return text
  return text.replace(CITATION_RE, (_all, attrs) => {
    const path = extractCitationPath(attrs)
    return path ? inlineCodePath(path) : ''
  })
}

function findCitationClose(text, attrsStart) {
  let inQuote = false
  for (let index = attrsStart; index < text.length; index += 1) {
    const char = text[index]
    if (inQuote && char === '\\') index += 1
    else if (char === '"') inQuote = !inQuote
    else if (!inQuote && char === '}') return index
    else if (!inQuote && char === '{') return CITATION_POISONED
  }
  return CITATION_UNFINISHED
}

function findUnfinishedCitationOpen(text) {
  let from = 0
  for (;;) {
    const open = text.indexOf(CITATION_OPEN, from)
    if (open === -1) return -1
    const close = findCitationClose(text, open + CITATION_OPEN.length)
    if (close === CITATION_UNFINISHED) return open
    from = close === CITATION_POISONED ? open + CITATION_OPEN.length : close + 1
  }
}

/** The reply as shown: a marker cut off at the end is dropped, complete ones become inline code. */
export function finalizeCodexCitationText(text) {
  const open = findUnfinishedCitationOpen(text)
  return normalizeCodexFileCitations(open === -1 ? text : text.slice(0, open))
}

// ── errors ───────────────────────────────────────────────────────────────────

const CONTEXT_OVERFLOW_RE = /context[_\s-]*(?:window|length)[\s\S]{0,40}(?:exceed|too long|full)|maximum context length|input exceeds the context window/i
// Credentials never reach the timeline, whatever an upstream message quotes.
const SECRET_RES = [/\b(Bearer)\s+[A-Za-z0-9._~+/-]+=*/gi, /\bsk-[A-Za-z0-9_-]{8,}/g, /\b(eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})/g]

export function redactSecrets(text) {
  return SECRET_RES.reduce((value, pattern) => value.replace(pattern, (_match, scheme) => (scheme && /^bearer$/i.test(scheme) ? `${scheme} [redacted]` : '[redacted]')), text)
}

const RATE_LIMIT_RE = /\b429\b|rate.?limit|too many requests/i

/** Whether the account is limited for a moment, which Codex tells by the status or in words; quota that is gone is something else. */
export function isCodexRateLimit(error) {
  const tag = codexErrorInfoTag(error?.codexErrorInfo)
  if (tag === 'usageLimitExceeded') return false
  return error?.codexErrorInfo?.[tag]?.httpStatusCode === 429 || RATE_LIMIT_RE.test([error?.message, error?.additionalDetails].join('\n'))
}

const kebab = tag => tag.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)

/**
 * A failed turn's error as the conductor records it: a stable code from the
 * Codex error tag, the redacted message, and the broken-context fault that
 * makes the conductor rebuild the native context.
 * @param {import('./app-server/protocol.js').TurnError | null | undefined} error
 * @returns {{ code: string, message: string, status?: 429, fault?: 'context-overflow' }} `status` marks a rate limit, which has no tag of its own.
 */
export function classifyCodexError(error) {
  const message = redactSecrets(error?.message || 'ChatGPT 本轮出错')
  const tag = codexErrorInfoTag(error?.codexErrorInfo)
  const overflow = tag === 'contextWindowExceeded' || CONTEXT_OVERFLOW_RE.test(message)
  return { code: tag && tag !== 'other' ? `codex-${kebab(tag)}` : 'codex-error', message, ...(isCodexRateLimit(error) ? { status: 429 } : {}), ...(overflow ? { fault: 'context-overflow' } : {}) }
}

// ── items ────────────────────────────────────────────────────────────────────

const failed = status => status === 'failed' || status === 'declined'

function reasoningText(item) {
  if (item.summary?.length) return item.summary.join('\n\n')
  if (item.content?.length) return item.content.join('\n\n')
  return ''
}

function mcpResultText(result) {
  const texts = (result?.content ?? []).filter(part => part?.type === 'text' && typeof part.text === 'string').map(part => part.text)
  if (texts.length) return texts.join('\n')
  if (result?.structuredContent !== undefined) {
    try { return JSON.stringify(result.structuredContent, null, 2) } catch { return '' }
  }
  return ''
}

function dynamicResultText(items) {
  return (items ?? []).map(item => {
    if (item.type === 'inputText' && typeof item.text === 'string') return item.text
    if (item.type === 'inputImage' && typeof item.imageUrl === 'string') return `<image: ${item.imageUrl}>`
    return ''
  }).filter(Boolean).join('\n')
}

// A generated image as the engine hands it to the conductor, which stores it
// with the partner: the bytes when Codex sent them inline (Cindy: bare Base64
// may come even with a saved path), else the file Codex saved. A URL or a
// reference into Codex's own attachment store carries no bytes here.
function generatedImage(item) {
  const result = typeof item.result === 'string' ? item.result : ''
  if (result.startsWith('data:')) return { data: result.slice(result.indexOf(',') + 1) }
  if (result && !/^https?:/i.test(result) && !/\.(?:png|jpe?g|gif|webp)$/i.test(result)) return { data: result }
  if (typeof item.savedPath === 'string' && item.savedPath) return { path: item.savedPath }
  return null
}

function imageGenerationFailure(failure) {
  if (failure?.type !== 'usageLimitExceeded') return '图片生成失败。'
  return failure.resetsAt ? `生图额度已用完，${new Date(failure.resetsAt * 1000).toLocaleString('zh-CN', { hour12: false })} 后恢复。` : '生图额度已用完。'
}

// Codex gives the whole text of a file it adds or deletes, and a diff of one it changes.
const changedBy = (kind, diff) => typeof diff !== 'string' ? undefined : kind === 'add' ? diffOf('', diff) : kind === 'delete' ? diffOf(diff, '') : diff

// The files a command only reads, as Codex makes them out.
function readBy({ commandActions, cwd }) {
  const reads = [...new Set((commandActions ?? []).filter(action => action.type === 'read' && action.path).map(action => cwd ? resolve(cwd, action.path) : action.path))]
  return reads.length ? { reads } : {}
}

// What each tool item is called and was given, and what it returned.
const TOOL_ITEMS = {
  commandExecution: {
    use: item => ({ name: 'exec', arguments: { command: item.command, ...(item.cwd ? { cwd: item.cwd } : {}), ...readBy(item) } }),
    result: item => {
      const output = (item.aggregatedOutput ?? '').replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '')
      const isError = failed(item.status)
      const fallback = item.status === 'declined' ? '命令被拒绝执行。' : isError ? '命令执行失败，没有输出。' : ''
      const exit = item.exitCode != null && item.exitCode !== 0 ? `\n（退出码 ${item.exitCode}）` : ''
      return { text: `${output || fallback}${output ? exit : ''}`, isError }
    },
  },
  fileChange: {
    use: item => ({ name: 'file_change', arguments: { changes: keptChanges((item.changes ?? []).map(({ path, kind, diff }) => ({ path, kind: kind?.type, diff: changedBy(kind?.type, diff) }))) } }),
    result: item => {
      const isError = failed(item.status)
      const summary = (item.changes ?? []).map(change => `${change.kind?.type ?? 'update'} ${change.path}`).join('\n')
      return { text: summary || (isError ? '文件修改失败。' : ''), isError }
    },
  },
  mcpToolCall: {
    // The partner's own tools read as they do under DSH.
    use: item => ({ name: item.server === PARTNER_MCP_SERVER ? item.tool : `mcp:${item.server}:${item.tool}`, arguments: item.arguments ?? {} }),
    // A tool's refusal comes back as a result with `isError`, whatever status Codex gives the call.
    result: item => {
      const images = (item.result?.content ?? []).filter(part => part?.type === 'image').map(({ data }) => ({ data }))
      return { text: item.error?.message ?? mcpResultText(item.result), isError: Boolean(item.error) || item.status === 'failed' || item.result?.isError === true, ...(images.length ? { images } : {}) }
    },
  },
  dynamicToolCall: {
    use: item => ({ name: item.namespace ? `dynamic:${item.namespace}:${item.tool}` : `dynamic:${item.tool}`, arguments: item.arguments ?? {} }),
    result: item => ({ text: dynamicResultText(item.contentItems), isError: item.success === false || item.status === 'failed' }),
  },
  webSearch: {
    use: item => ({ name: 'web_search', arguments: { query: item.query ?? '' } }),
    result: ({ query, action }) => ({ text: ['openPage', 'findInPage'].includes(action?.type) && action.url ? openedText(action.url) : query ? `搜索：${query}` : '', isError: false }),
  },
  imageGeneration: {
    use: item => ({ name: 'image_generation', arguments: item.revisedPrompt ? { prompt: item.revisedPrompt } : {} }),
    result: item => {
      if (failed(item.status) || item.failure) return { text: imageGenerationFailure(item.failure), isError: true }
      const image = generatedImage(item)
      const text = item.savedPath ? `图片已保存到 ${item.savedPath}` : '图片已生成。'
      return { text, isError: false, ...(image ? { images: [image] } : {}) }
    },
  },
  imageView: {
    use: item => ({ name: 'view_image', arguments: { path: item.path } }),
    result: () => ({ text: '', isError: false }),
  },
}

function addUsage(total, last) {
  const sum = (key, value) => (total?.[key] ?? 0) + (Number.isFinite(value) ? value : 0)
  return {
    inputTokens: sum('inputTokens', last.inputTokens - (last.cachedInputTokens ?? 0)),
    cacheReadTokens: sum('cacheReadTokens', last.cachedInputTokens),
    outputTokens: sum('outputTokens', last.outputTokens),
  }
}

/**
 * The translation of one Codex thread. A reply is held until the next item
 * begins or the turn ends, so the turn's usage can go on its last reply;
 * meanwhile its words stream as deltas. Rows are keyed by thread and item,
 * so an item reported twice writes one row.
 */
export class CodexTranslator {
  /**
   * @param {object} options
   * @param {string} options.threadId
   * @param {(event: import('../engine/interface.js').EngineEvent) => void} options.emit
   * @param {() => string | null} options.model - the model answering now.
   */
  constructor({ threadId, emit, model }) {
    this.threadId = threadId
    this.emit = emit
    this.model = model
    this.begin()
  }

  // A new turn: nothing is held over from the last one.
  begin() {
    this.reply = null
    this.usage = null
    // The words of the reply being written, until its item completes.
    this.partial = null
    this.toolUses = new Set()
    this.reasoningStarted = new Set()
    this.plans = 0
  }

  key(itemId, part) {
    return `${this.threadId}:${itemId}${part ? `:${part}` : ''}`
  }

  message(clientId, role, content, toolUseId) {
    const model = role === 'tool_result' ? null : this.model()
    this.emit({ type: 'message', clientId, role, content, ...(toolUseId ? { toolUseId } : {}), ...(model ? { model } : {}) })
  }

  flushReply() {
    const reply = this.reply
    if (!reply) return
    this.reply = null
    // An empty reply is no row, as with DSH; its usage waits for the next one.
    if (!reply.text && !reply.interrupted) return
    const usage = this.usage
    this.usage = null
    this.message(reply.clientId, 'assistant', { text: reply.text, ...(usage ? { usage } : {}), ...(reply.interrupted ? { interrupted: true } : {}) })
  }

  // A reply cut off is kept as far as it was written. One the stop cut off is marked interrupted, as the DSH engine does.
  cutReply({ interrupted }) {
    const { partial } = this
    this.partial = null
    if (!partial?.text) return
    this.flushReply()
    this.reply = { clientId: this.key(partial.itemId), text: finalizeCodexCitationText(partial.text), interrupted }
    this.flushReply()
  }

  /** The turn ended: what is held is written, a reply the stop cut off included. */
  finish({ interrupted = false } = {}) {
    if (interrupted) this.cutReply({ interrupted: true })
    this.flushReply()
    this.begin()
  }

  /** A thread notification; those that are not about the turn's work are ignored. */
  notify(method, params) {
    switch (method) {
      case Notification.ItemStarted:
      case Notification.ItemUpdated:
      case Notification.ItemCompleted:
        this.item(method, params.item)
        return
      case Notification.AgentMessageDelta:
        if (!params.delta) return
        if (this.partial?.itemId !== params.itemId) this.partial = { itemId: params.itemId, text: '' }
        this.partial.text += params.delta
        this.emit({ type: 'delta', block: 'text', text: params.delta })
        return
      case Notification.ReasoningSummaryTextDelta:
      case Notification.ReasoningTextDelta:
        if (params.delta) {
          this.reasoningStarted.add(params.itemId)
          this.emit({ type: 'delta', block: 'reasoning', text: params.delta })
        }
        return
      case Notification.ReasoningSummaryPartAdded:
        // A separator between summary parts, once there is a part before it.
        if (params.summaryIndex > 0 && this.reasoningStarted.has(params.itemId)) this.emit({ type: 'delta', block: 'reasoning', text: '\n\n' })
        return
      case Notification.TokenUsageUpdated:
        if (params.tokenUsage?.last) this.usage = addUsage(this.usage, params.tokenUsage.last)
        return
      case Notification.TurnPlanUpdated:
        this.plan(params)
        return
      default:
    }
  }

  item(method, item) {
    if (!item || typeof item.type !== 'string' || typeof item.id !== 'string') return
    const completed = method === Notification.ItemCompleted
    // Anything that begins after a reply means the reply is final.
    if (method === Notification.ItemStarted) this.flushReply()
    if (item.type === 'userMessage') {
      // Codex drops the reply it is writing to read a steered message, and begins another.
      if (completed) this.cutReply({ interrupted: false })
      return
    }
    if (item.type === 'agentMessage') {
      if (!completed) return
      this.flushReply()
      if (this.partial?.itemId === item.id) this.partial = null
      // Its text only repeats the questions, which the engine asks (askAlong).
      if (asksAlong(item)) return
      this.reply = { clientId: this.key(item.id), text: finalizeCodexCitationText(item.text ?? '') }
      return
    }
    if (item.type === 'reasoning') {
      if (!completed) return
      this.reasoningStarted.delete(item.id)
      const text = reasoningText(item)
      if (text) this.message(this.key(item.id, 'thinking'), 'thinking', { text })
      return
    }
    if (item.type === 'plan') {
      if (!completed || !item.text?.trim()) return
      this.flushReply()
      this.message(this.key(item.id), 'plan', { text: item.text })
      return
    }
    const tool = TOOL_ITEMS[item.type]
    if (!tool) return
    // Started shows the call while it runs; completed adds the result, and the call when started was missed.
    this.announce(item)
    if (!completed) return
    this.toolUses.delete(item.id)
    this.message(this.key(item.id, 'result'), 'tool_result', tool.result(item), item.id)
  }

  /**
   * Shows a tool call before Codex starts it, e.g. while it waits for the
   * user's approval; its start then adds nothing.
   */
  announce(item) {
    if (this.toolUses.has(item.id)) return
    this.flushReply()
    this.toolUses.add(item.id)
    this.message(this.key(item.id, 'call'), 'tool_use', TOOL_ITEMS[item.type].use(item), item.id)
  }

  // A plan update is one call with its result: the steps as Codex reports them.
  plan(params) {
    this.flushReply()
    const steps = (params.plan ?? []).map(step => ({ step: step.step, status: step.status }))
    const id = `plan:${params.turnId}:${this.plans++}`
    this.message(this.key(id, 'call'), 'tool_use', { name: 'update_plan', arguments: { ...(params.explanation ? { explanation: params.explanation } : {}), plan: steps } }, id)
    this.message(this.key(id, 'result'), 'tool_result', { text: steps.map(step => `[${step.status}] ${step.step}`).join('\n'), isError: false }, id)
  }
}
