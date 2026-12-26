// What a model read for one message the user sent. Vora's part (the prompt's
// pieces, the tools and skills it gave, and what went with the message) is
// written down when the message goes, so it can be shown whichever engine ran
// it. The rest comes from the engine's own record of its session (interface.js
// `readContext`), read only when somebody looks: the engine's own prompt, the
// history as the model had it after compactions, and the count of tokens.

import { createHash } from 'node:crypto'
import { appendFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { PartnerError } from '../partners/errors.js'
import { clockText } from './turn-input.js'

const FILE = 'contexts.jsonl'
// A single text past this length is cut for the view; `length` says how long it was.
const TEXT_LIMIT = 200_000
// Vora's parts an engine's record does not hold even when the model has them:
// tools are mounted beside the prompt, and attachments are stored elsewhere.
const UNRECORDED = new Set(['tool', 'skill', 'attachment'])
// What Vora puts beside the user's words; an engine's reader knows it by its form.
const ADDED = new Set(['clock', 'handoff'])

const idOf = ({ kind, name = '', text }) => createHash('sha256').update(JSON.stringify([kind, name, text])).digest('base64url').slice(0, 16)

/**
 * One named piece of a model's context.
 * @typedef {object} ContextBlock
 * @property {string} kind - what it is; the client names and groups kinds (apps/client/workspace/context-rows.mjs).
 * @property {string} [name] - which one, for a kind there are several of (a tool, a skill, a file).
 * @property {string} text
 */

/**
 * Vora's part of what goes with one input, in the order it is composed.
 * @param {{ prompt: Record<string, ContextBlock[]>, tools?: import('./interface.js').PartnerTool[], skills?: import('./interface.js').PartnerSkill[],
 *   handoff?: string, lead?: string, text: string, timeZone?: string, attachments?: { name?: string, mediaType?: string }[] }} parts
 * @returns {ContextBlock[]}
 */
export function sentBlocks({ prompt, tools = [], skills = [], handoff = '', lead = '', text, timeZone, attachments = [] }) {
  return [
    ...Object.values(prompt).flat(),
    ...tools.map(tool => ({ kind: 'tool', name: tool.name, text: `${tool.description}\n\n${JSON.stringify(tool.parameters, null, 2)}` })),
    ...skills.map(skill => ({ kind: 'skill', name: skill.name, text: skill.description })),
    { kind: 'handoff', text: handoff },
    { kind: 'clock', text: clockText(timeZone) },
    { kind: 'lead', text: lead },
    ...attachments.map(file => ({ kind: 'attachment', name: file.name ?? file.mediaType ?? '', text: '' })),
    { kind: 'input', text },
  ].filter(block => block.text.trim() || block.kind === 'attachment')
}

/** What Vora sent with each message of one chat, in a file beside its attachments. A text is written once, however many messages carry it. */
export class SentContexts {
  constructor(root) {
    this.path = join(root, FILE)
    this.blocks = new Map()
    this.messages = new Map()
    let lines = []
    try { lines = readFileSync(this.path, 'utf8').split('\n') } catch (error) { if (error.code !== 'ENOENT') throw error }
    for (const line of lines) {
      let row
      // The line a crash cut short is the only one that does not parse.
      try { row = JSON.parse(line) } catch { continue }
      if (row.id) this.blocks.set(row.id, row.block)
      else this.messages.set(row.clientId, row)
    }
  }

  /** @param {{ clientId: string, engine: string, nativeId: string, inputId: string, blocks: ContextBlock[] }} sent `inputId` is what the engine knows the input by. */
  add({ blocks, ...sent }) {
    const fresh = []
    const ids = blocks.map(block => {
      const id = idOf(block)
      if (!this.blocks.has(id)) {
        this.blocks.set(id, block)
        fresh.push({ id, block })
      }
      return id
    })
    const row = { ...sent, blocks: ids }
    this.messages.set(row.clientId, row)
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 })
    // The leading line break ends a line a crash cut short.
    appendFileSync(this.path, `\n${[...fresh, row].map(line => JSON.stringify(line)).join('\n')}`, { mode: 0o600 })
  }

  /** Forgets every message, on disk as well. */
  clear() {
    this.blocks.clear()
    this.messages.clear()
    rmSync(this.path, { force: true })
  }

  get(clientId) {
    const row = this.messages.get(clientId)
    return row ? { ...row, blocks: row.blocks.map(id => this.blocks.get(id)).filter(Boolean) } : null
  }
}

// The pieces of `entry` that Vora wrote, each under its own name, and what is left between them.
function split(entry, known) {
  const { text } = entry
  const found = []
  for (const { block, stale } of known) {
    for (let at = text.indexOf(block.text); at !== -1; at = text.indexOf(block.text, at + block.text.length)) {
      const end = at + block.text.length
      if (!found.some(piece => at < piece.end && end > piece.at)) found.push({ at, end, row: { ...block, section: entry.section, source: 'vora', ...(stale ? { stale } : {}) } })
    }
  }
  const rows = []
  let from = 0
  for (const { at, end, row } of [...found.sort((a, b) => a.at - b.at), { at: text.length, end: text.length, row: null }]) {
    const rest = text.slice(from, at).trim()
    if (rest) rows.push({ ...entry, text: rest })
    if (row) rows.push(row)
    from = end
  }
  return rows
}

const sameTool = (name, own) => name === own || name.endsWith(`__${own}`) || name.endsWith(`.${own}`)

/**
 * The engine's record and Vora's own part as one list, in the order the model read it.
 * @param {ContextBlock[]} own - what Vora sent with the message.
 * @param {ContextBlock[]} earlier - every text Vora sent in this chat, so an outdated one still in the model's context is told from the engine's.
 * @param {import('./interface.js').EngineContext | null} record
 * @returns {(ContextBlock & { section: 'before' | 'now' | 'after', source: 'vora' | 'engine', stale?: boolean, deferred?: boolean })[]}
 *   `deferred` is a tool the engine left out of the request: the model reads about it only when it looks for it.
 */
export function arrange(own, earlier, record) {
  const current = new Set(own.map(idOf))
  if (!record) return own.map(block => ({ ...block, section: 'now', source: 'vora' }))
  // Longest first: a short text may also be part of a longer one.
  const known = [...own, ...earlier.filter(block => !current.has(idOf(block)))]
    .filter(block => !UNRECORDED.has(block.kind) && block.text.trim())
    .map(block => ({ block, stale: !current.has(idOf(block)) && !['input', 'lead', 'clock', 'handoff'].includes(block.kind) }))
    .sort((a, b) => b.block.text.length - a.block.text.length)
  const listed = record.entries.filter(entry => entry.kind === 'tool')
  const isListed = block => listed.some(entry => sameTool(entry.name, block.name))
  // An engine may also describe a tool inside the text of another, where it is read as part of that.
  const isWithin = block => listed.some(entry => entry.text.includes(block.name) && entry.text.includes(block.text.split('\n', 1)[0]))
  const mounted = []
  const deferred = []
  for (const block of own.filter(block => UNRECORDED.has(block.kind))) {
    if (block.kind !== 'tool' || !listed.length || isListed(block)) mounted.push({ ...block, section: 'now', source: 'vora' })
    else if (!isWithin(block)) deferred.push({ ...block, section: 'now', source: 'vora', deferred: true })
  }
  const rows = record.entries.flatMap(({ mixed, ...entry }) => {
    if (mixed) return split({ ...entry, source: 'engine' }, known)
    if (entry.kind === 'tool' && mounted.some(block => block.kind === 'tool' && sameTool(entry.name, block.name))) return []
    return [{ ...entry, source: ADDED.has(entry.kind) ? 'vora' : 'engine' }]
  })
  return [...mounted, ...rows, ...deferred]
}

const shown = row => (row.text.length > TEXT_LIMIT ? { ...row, text: row.text.slice(0, TEXT_LIMIT), length: row.text.length } : row)

/** The contexts of the messages in every chat. */
export class MessageContexts {
  constructor({ registry, conductor, report }) {
    this.registry = registry
    this.conductor = conductor
    this.report = report
    this.chats = new Map()
  }

  of(chatId) {
    let contexts = this.chats.get(chatId)
    if (!contexts) this.chats.set(chatId, contexts = new SentContexts(this.registry.isTask(chatId) ? this.registry.taskRoot(chatId) : this.registry.home(chatId).root))
    return contexts
  }

  /** @param {string} chatId - a chat whose messages are gone. */
  forget(chatId) { this.of(chatId).clear() }

  /**
   * Keeps what Vora sent with a message. A failure is reported and costs only this view, never the message.
   * @param {string} chatId
   * @param {{ clientId: string, engine: string, nativeId: string, inputId: string }} sent
   * @param {() => ContextBlock[]} blocks
   */
  keep(chatId, sent, blocks) {
    try { this.of(chatId).add({ ...sent, blocks: blocks() }) } catch (error) { this.report(error, '保存消息的上下文失败') }
  }

  /**
   * @param {string} chatId
   * @param {string} messageId - a message the user sent.
   * @returns {Promise<{ engine: string | null, model: string | null, recorded: boolean, readable: boolean, complete: boolean, inputTokens: number | null, rows: ReturnType<typeof arrange> }>}
   *   `recorded` is whether Vora wrote its own part down when the message went; `readable` whether the engine has records
   *   to read; `complete` whether this one was read.
   */
  async read(chatId, messageId) {
    const { registry, conductor } = this
    const session = registry.session(conductor.sessionIdOf(chatId))
    const message = registry.findMessageById(session.id, messageId)
    if (message?.role !== 'user') throw new PartnerError('not-found', '消息不存在')
    const contexts = this.of(chatId)
    const sent = contexts.get(message.clientId)
    // A message from before Vora kept this may still be in the session the chat runs on.
    const native = sent ?? (message.engine === session.engine && session.engineSessionId ? { engine: session.engine, nativeId: session.engineSessionId, inputId: message.clientId } : null)
    const engine = native && conductor.engines.get(native.engine)
    let record = null
    if (engine?.readContext) {
      try { record = await engine.readContext(native.nativeId, { clientId: native.inputId, text: message.content.text ?? '', at: message.createdAt }) } catch (error) { this.report(error, '读取引擎的会话记录失败') }
    }
    const own = sent?.blocks ?? []
    const earlier = sent ? [...contexts.blocks.values()] : Object.values(conductor.promptBlocks(session.partnerId, session.id)).flat()
    const rows = arrange(own, earlier, record).map(({ stale, ...row }) => shown(sent && stale ? { ...row, stale } : row))
    return { engine: native?.engine ?? message.engine, model: record?.model ?? null, recorded: Boolean(sent), readable: Boolean(engine?.readContext), complete: Boolean(record), inputTokens: record?.inputTokens ?? null, rows }
  }
}
