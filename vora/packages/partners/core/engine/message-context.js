// What a model read for one message the user sent. Vora's part (the prompt's
// pieces, the tools and skills it gave, and what went with the message) is
// written down when the message goes, so it can be shown whichever engine ran
// it. The rest comes from the engine's own record of its session (interface.js
// `readContext`), read only when somebody looks: the engine's own prompt, the
// history as the model had it after compactions. What each message took is
// counted as it happens (usage-log.js).
//
// A chat may have two models: the one that works, and the quick one that talks
// (quick.js). What a partner says in a group is a third kind, known by
// `speakerKey`; no message of the user's stands for it, so what is kept says
// itself when it was and what it was about.

import { createHash } from 'node:crypto'
import { appendFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { GROUPS_DIRECTORY } from '../groups/store.js'
import { PartnerError } from '../partners/errors.js'
import { shortened } from './suggestion.js'
import { clockText } from './turn-input.js'
import { UsageLog } from './usage-log.js'

const FILE = 'contexts.jsonl'
// A single text past this length is cut for the view; `length` says how long it was.
const TEXT_LIMIT = 200_000
// Vora's parts an engine's record does not hold even when the model has them:
// tools are mounted beside the prompt, and attachments are stored elsewhere.
const UNRECORDED = new Set(['tool', 'skill', 'attachment'])
// What Vora puts beside the user's words; an engine's reader knows it by its form.
const ADDED = new Set(['clock', 'handoff'])
// Vora's parts that belong to one message; the others are the same for all of them.
const PASSING = new Set(['clock', 'handoff', 'lead', 'attachment', 'input'])
const ASKED_MAX = 5000
const TITLE_MAX = 80

/** What a partner says in a group is kept under this instead of a chat's id. */
export const speakerKey = (groupId, partnerId) => `group/${groupId}/${partnerId}`
const speakerOf = key => { const [kind, groupId, partnerId] = key.split('/'); return kind === 'group' && partnerId ? { groupId, partnerId } : null }

const idOf = ({ kind, name = '', text }) => createHash('sha256').update(JSON.stringify([kind, name, text])).digest('base64url').slice(0, 16)

/**
 * One named piece of a model's context.
 * @typedef {object} ContextBlock
 * @property {string} kind - what it is; the client names and groups kinds (apps/client/context/parts.mjs).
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
    // clientId → what the model wrote, for the sessions no engine keeps a record of.
    this.said = new Map()
    let lines = []
    try { lines = readFileSync(this.path, 'utf8').split('\n') } catch (error) { if (error.code !== 'ENOENT') throw error }
    for (const line of lines) {
      let row
      // The line a crash cut short is the only one that does not parse.
      try { row = JSON.parse(line) } catch { continue }
      if (row.id) this.blocks.set(row.id, row.block)
      else if (row.said) this.said.set(row.said, row.rows)
      else this.messages.set(row.clientId, row)
    }
  }

  /**
   * @param {{ clientId: string, engine: string, nativeId: string, inputId: string, at?: number, title?: string, blocks: ContextBlock[] }} sent
   *   `inputId` is what the engine knows the input by; `at` and `title` are of one that is no message of a chat.
   */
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
    this.write([...fresh, row])
  }

  /** @param {{ kind: string, name?: string, text: string }[]} rows - what the model wrote, called and was answered with after the message `clientId`. */
  answer(clientId, rows) {
    // Of a chat that was cleared meanwhile nothing is kept.
    if (!rows.length || !this.messages.has(clientId)) return
    this.said.set(clientId, rows)
    this.write([{ said: clientId, rows }])
  }

  write(rows) {
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 })
    // The leading line break ends a line a crash cut short.
    appendFileSync(this.path, `\n${rows.map(line => JSON.stringify(line)).join('\n')}`, { mode: 0o600 })
  }

  /** Forgets every message, on disk as well. */
  clear() {
    this.blocks.clear()
    this.messages.clear()
    this.said.clear()
    rmSync(this.path, { force: true })
  }

  get(clientId) {
    const row = this.messages.get(clientId)
    return row ? { ...row, blocks: row.blocks.map(id => this.blocks.get(id)).filter(Boolean) } : null
  }

  /**
   * The context of `clientId` in a session that lives in memory, put together from everything the session was handed
   * and answered; null when nothing says what it answered.
   */
  talk(clientId) {
    const { nativeId, inputId } = this.messages.get(clientId)
    const rows = []
    let known = false
    const handed = new Set()
    for (const row of this.messages.values()) {
      const now = row.inputId === inputId
      // Messages answered together went as one input.
      if (row.nativeId === nativeId && !handed.has(row.inputId)) {
        handed.add(row.inputId)
        const { blocks } = this.get(row.clientId)
        if (now) rows.unshift(...blocks.filter(block => !PASSING.has(block.kind)).map(block => ({ ...block, section: 'now', source: 'vora' })))
        rows.push(...blocks.filter(block => PASSING.has(block.kind)).map(block => ({ ...block, section: now ? 'now' : 'before', source: 'vora' })))
      }
      const said = row.nativeId === nativeId && this.said.get(row.clientId)
      if (said) {
        known = true
        rows.push(...said.map(block => ({ ...block, section: now ? 'after' : 'before', source: 'engine' })))
      }
      if (row.clientId === clientId) break
    }
    return known ? rows : null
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

/** What a message event of the engine puts into the session's context; null for one that puts nothing there. */
export function saidRow({ role, content }) {
  if (role === 'assistant') return content.text ? { kind: 'assistant', text: content.text } : null
  if (role === 'tool_use') return { kind: 'tool-call', name: content.name ?? '', text: JSON.stringify(content.arguments ?? {}) }
  if (role === 'tool_result') return { kind: 'tool-result', text: content.text ?? '' }
  return null
}

// The rows by which the host opens a turn: what the quick model passed on or the user approved, and what a group, a request, another conversation or the clock brought.
const OPENING = new Set(['work', 'plan-approved', 'group-work', 'request-answer', 'conversation-opened', 'schedule-fired'])
const isAsked = ({ role, content }) => role === 'user' || role === 'notice' && OPENING.has(content.kind)

// What a message is known by in a list of them.
function titleOf({ kind, title, name, text, images, files }) {
  const words = title || name || text || files?.[0]?.name || (images?.length ? '图片' : '') || (kind === 'plan-approved' ? '执行计划' : '')
  return shortened(words, TITLE_MAX)
}

/**
 * One model of a chat and the messages it read.
 * @typedef {object} ContextLane
 * @property {'work' | 'quick' | 'speak'} id
 * @property {string | null} engine
 * @property {string | null} model
 * @property {{ afterMs: number, share: number } | null} tidying - when its history is summed up unasked.
 * @property {{ id: string, number: number, title: string, at: number, usage: import('./usage-log.js').MessageUsage | null }[]} messages -
 *   those that were counted, and the last one whether or not it was.
 */

/** The contexts of the messages in every chat, and of what the partners say in groups. */
export class MessageContexts {
  constructor({ registry, conductor, report }) {
    this.registry = registry
    this.conductor = conductor
    this.report = report
    this.chats = new Map()
    this.usages = new Map()
    // The native sessions whose own count was read already.
    this.recovered = new Set()
  }

  rootOf(key) {
    const { registry } = this
    const speaker = speakerOf(key)
    if (speaker) return join(registry.root, GROUPS_DIRECTORY, speaker.groupId, 'voice', speaker.partnerId)
    return registry.isTask(key) ? registry.taskRoot(key) : registry.home(key).root
  }

  of(key) {
    let contexts = this.chats.get(key)
    if (!contexts) this.chats.set(key, contexts = new SentContexts(this.rootOf(key)))
    return contexts
  }

  usage(key) {
    let log = this.usages.get(key)
    if (!log) this.usages.set(key, log = new UsageLog(this.rootOf(key)))
    return log
  }

  /** @param {string} chatId - a chat whose messages are gone. */
  forget(chatId) {
    this.of(chatId).clear()
    this.usage(chatId).clear()
  }

  // What is kept here is for this view alone: a failure is reported and never costs the message.
  safely(what, run) {
    try { run() } catch (error) { this.report(error, `保存消息的${what}失败`) }
  }

  /**
   * Keeps what Vora sent with a message.
   * @param {string} key - a chat, or a `speakerKey`.
   * @param {Omit<Parameters<SentContexts['add']>[0], 'blocks'>} sent
   * @param {() => ContextBlock[]} blocks
   */
  keep(key, sent, blocks) { this.safely('上下文', () => this.of(key).add({ ...sent, blocks: blocks() })) }

  /** Keeps what a model answered, for the sessions no engine keeps. */
  answered(key, clientId, rows) { this.safely('上下文', () => this.of(key).answer(clientId, rows)) }

  /** Counts one request of the message `clientId`. */
  count(key, { clientId, engine, model, quick }, { type: _type, ...counted }) {
    this.safely('用量', () => this.usage(key).add({ clientId, engine, model: model ?? null, at: Date.now(), ...(quick ? { quick } : {}) }, counted))
  }

  /** The turn is over: what was counted is written down. */
  settle(key) { this.safely('用量', () => this.usage(key).settle()) }

  /** @returns {import('./usage-log.js').MessageUsage | null} what its last message was counted at. */
  latest(key) { return this.usage(key).latest }

  /**
   * What the models read and wrote today, by the hour of a message's last request. Engines that only say how full they are count for nothing.
   * @param {string[]} keys - chats and `speakerKey`s.
   * @returns {number[]} tokens for each of the 24 hours.
   */
  today(keys, now = new Date()) {
    const hours = Array(24).fill(0), start = new Date(now).setHours(0, 0, 0, 0)
    for (const key of keys) for (const { at, total, output } of this.usage(key).rows.values()) if (at >= start && at <= now) hours[new Date(at).getHours()] += total.input + output
    return hours
  }

  // What the models of a chat were asked, oldest first: the user's messages and the turns the host opened.
  asked(chatId) {
    const sessionId = this.conductor.sessionIdOf(chatId)
    return sessionId ? this.registry.messagePage(sessionId, { limit: ASKED_MAX, roles: ['user', 'notice'] }).messages.filter(isAsked) : []
  }

  // A chat from before Vora kept count: the engine's own record may still say.
  async recover(chatId, messages) {
    const [contexts, usage] = [this.of(chatId), this.usage(chatId)]
    const session = this.registry.session(this.conductor.sessionIdOf(chatId))
    const natives = new Map()
    for (const message of messages.filter(row => !usage.get(row.clientId))) {
      const { engine, nativeId } = contexts.get(message.clientId) ?? { engine: message.engine, nativeId: message.engine === session.engine ? session.engineSessionId : null }
      if (nativeId && !this.recovered.has(nativeId) && this.conductor.engines.get(engine)?.readUsage) natives.set(nativeId, engine)
    }
    const quick = new Map(messages.map(row => [row.clientId, Boolean(row.content.quick)]))
    for (const [nativeId, engine] of natives) {
      this.recovered.add(nativeId)
      try {
        const rows = await this.conductor.engines.get(engine).readUsage(nativeId)
        this.safely('用量', () => usage.restore([...rows.values()].filter(row => quick.has(row.clientId)).map(row => quick.get(row.clientId) ? { ...row, quick: true } : row)))
      } catch (error) { this.report(error, '读取引擎的用量记录失败') }
    }
  }

  lane(id, key, messages, route = null) {
    const usage = this.usage(key)
    const rows = messages.map((message, index) => ({ ...message, number: index + 1, usage: usage.get(message.clientId) }))
      .filter((row, index) => row.usage || index === messages.length - 1).map(({ clientId: _clientId, ...row }) => row)
    const last = rows.findLast(row => row.usage)?.usage
    return { id, engine: last?.engine ?? route?.engine ?? null, model: last?.model ?? route?.model ?? null, tidying: null, messages: rows }
  }

  /**
   * @param {string} key - a chat, or a `speakerKey`.
   * @returns {Promise<ContextLane[]>} the models that read something there, the working one first.
   */
  async lanes(key) {
    const { conductor, registry } = this
    if (speakerOf(key)) {
      const messages = [...this.of(key).messages.values()].map(({ clientId, at, title }) => ({ id: clientId, clientId, title, at }))
      return messages.length ? [this.lane('speak', key, messages)] : []
    }
    const messages = this.asked(key)
    if (!messages.length) return []
    await this.recover(key, messages)
    const rows = messages.map(({ id, clientId, content, createdAt }) => ({ id, clientId, title: titleOf(content), at: createdAt, quick: Boolean(content.quick) }))
    const mine = quick => rows.filter(row => row.quick === quick).map(({ quick: _quick, ...row }) => row)
    const [work, quick] = [mine(false), mine(true)]
    const route = conductor.routeFor(registry.session(conductor.sessionIdOf(key)))
    const tidying = !registry.isTask(key) && conductor.engines.get(route.engine)?.capabilities.nativeCompaction ? conductor.idleCompaction : null
    return [
      ...(work.length ? [{ ...this.lane('work', key, work, route), tidying }] : []),
      ...(quick.length ? [this.lane('quick', key, quick)] : []),
    ]
  }

  /**
   * @param {string} key - a chat, or a `speakerKey`.
   * @param {string} messageId - one of a lane's messages.
   * @returns {Promise<{ engine: string | null, model: string | null, recorded: boolean, readable: boolean, complete: boolean, usage: import('./usage-log.js').MessageUsage | null, rows: ReturnType<typeof arrange> }>}
   *   `recorded` is whether Vora wrote its own part down when the message went; `readable` whether the engine has records
   *   to read; `complete` whether everything the model read is here.
   */
  async read(key, messageId) {
    const { registry, conductor } = this
    const contexts = this.of(key)
    const speaker = speakerOf(key)
    const session = speaker ? null : registry.session(conductor.sessionIdOf(key))
    const kept = speaker && contexts.get(messageId)
    const message = speaker ? kept && { clientId: messageId, engine: kept.engine, content: {}, createdAt: kept.at } : registry.findMessageById(session.id, messageId)
    if (!message || !speaker && !isAsked(message)) throw new PartnerError('not-found', '消息不存在')
    const sent = kept || contexts.get(message.clientId)
    // A message from before Vora kept this may still be in the session the chat runs on.
    const native = sent ?? (!message.content.quick && message.engine === session.engine && session.engineSessionId ? { engine: session.engine, nativeId: session.engineSessionId, inputId: message.clientId } : null)
    const engine = native && conductor.engines.get(native.engine)
    let record = null
    if (engine?.readContext) {
      try { record = await engine.readContext(native.nativeId, { clientId: native.inputId, text: message.content.text ?? '', at: message.createdAt }) } catch (error) { this.report(error, '读取引擎的会话记录失败') }
    }
    const talk = sent && !record ? contexts.talk(sent.clientId) : null
    const earlier = sent ? [...contexts.blocks.values()] : Object.values(conductor.promptBlocks(session.partnerId, session.id)).flat()
    const rows = (talk ?? arrange(sent?.blocks ?? [], earlier, record)).map(({ stale, ...row }) => shown(sent && stale ? { ...row, stale } : row))
    const usage = this.usage(key).get(message.clientId)
    return { engine: native?.engine ?? message.engine, model: record?.model ?? usage?.model ?? null, recorded: Boolean(sent), readable: Boolean(engine?.readContext), complete: Boolean(record ?? talk), usage, rows }
  }
}
