// One Antigravity session's ACP updates as partner engine events, the timeline
// rows every engine writes: `assistant` { text, usage? }, `thinking` { text },
// `tool_use` { name, arguments }, `tool_result` { text, isError, images? },
// plus live `delta`s. Tool names and arguments become those the timeline
// already words for the other engines (apps/client/conversation/work-text.mjs).

import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { redactSecrets } from '../codex/translator.js'
import { PARTNER_MCP_SERVER } from '../engine/partner-mcp.js'
import { AcpError } from '../acp/client.js'

const PARTNER_TOOL_PREFIX = `mcp_${PARTNER_MCP_SERVER}_`
const ANSI_RE = /\x1B\[[0-?]*[ -/]*[@-~]/g
const SETTLED = new Set(['completed', 'failed'])

// The first of `keys` the call names; `agy` capitalizes its arguments (`Path`, `CommandLine`).
const pick = (args, ...keys) => keys.map(key => args[key]).find(value => value !== undefined && value !== null && value !== '')
const named = values => Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined))
// `agy` asks the model for a caption with each call; it is no argument of the tool's.
const withoutSummary = ({ toolSummary: _summary, ...args }) => args
const changedFile = (args, kind) => ({ name: 'file_change', arguments: { changes: [named({ path: pick(args, 'Path', 'TargetFile', 'FilePath'), kind })] } })
const readFile = args => ({ name: 'read', arguments: named({ path: pick(args, 'Path', 'AbsolutePath', 'DirectoryPath') }) })
const search = name => args => ({ name, arguments: named({ pattern: pick(args, 'Pattern', 'Query', 'SearchPattern'), path: pick(args, 'Path', 'SearchPath', 'SearchDirectory') }) })
const openPage = args => ({ name: 'web_fetch', arguments: named({ url: pick(args, 'Url', 'URL', 'url') }) })

const TOOLS = {
  run_command: args => ({ name: 'exec', arguments: named({ command: pick(args, 'CommandLine'), cwd: pick(args, 'Cwd') }) }),
  write_file: args => changedFile(args, 'write'),
  edit_file: args => changedFile(args, 'update'),
  replace_file_content: args => changedFile(args, 'update'),
  delete_file: args => changedFile(args, 'delete'),
  read_file: readFile,
  view_file: readFile,
  list_dir: readFile,
  list_directory: readFile,
  grep: search('grep'),
  grep_search: search('grep'),
  glob: search('glob'),
  find_by_name: search('glob'),
  search_web: args => ({ name: 'web_search', arguments: named({ query: pick(args, 'Query', 'query') }) }),
  read_url: openPage,
  read_url_content: openPage,
  generate_image: args => ({ name: 'image_generation', arguments: named({ prompt: pick(args, 'Prompt') }) }),
  invoke_subagent: args => ({ name: 'subagent', arguments: named({ description: pick(args, 'Role', 'TypeName'), prompt: pick(args, 'Prompt') }) }),
}

/** The partner tool a call runs, directly or through `agy`'s lazy `call_mcp_tool`; null for any other call. */
export function partnerToolOf(call) {
  if (call?.name?.startsWith(PARTNER_TOOL_PREFIX)) return { name: call.name.slice(PARTNER_TOOL_PREFIX.length), arguments: withoutSummary(call.args ?? {}) }
  const args = call?.args
  if (call?.name === 'call_mcp_tool' && args?.ServerName === PARTNER_MCP_SERVER && typeof args.ToolName === 'string') return { name: args.ToolName, arguments: args.Arguments ?? {} }
  return null
}

/** What the timeline calls a tool call and says it was given. */
export function describeCall(call) {
  const args = call.args ?? call.rawInput ?? {}
  const own = partnerToolOf(call)
  if (own) return own
  if (Object.hasOwn(TOOLS, call.name)) return TOOLS[call.name](args)
  if (call.name === 'call_mcp_tool') return { name: `mcp:${args.ServerName}:${args.ToolName}`, arguments: args.Arguments ?? {} }
  return { name: call.name ?? call.title ?? 'tool', arguments: withoutSummary(args) }
}

function resultText(call) {
  const output = call.rawOutput
  if (call.name === 'run_command' && typeof output?.output === 'string') {
    const text = output.output.replace(ANSI_RE, '').replace(/\r\n/g, '\n')
    const start = text.indexOf('Command output:\n')
    const words = (start === -1 ? text : text.slice(start + 'Command output:\n'.length)).trimEnd()
    return output.exit_code ? `${words}\n（退出码 ${output.exit_code}）`.trim() : words
  }
  const texts = (call.content ?? []).map(part => part?.type === 'content' && part.content?.type === 'text' ? part.content.text : '').filter(Boolean)
  if (texts.length) return texts.join('\n')
  if (typeof output === 'string') return output
  return call.status === 'failed' ? '没有完成。' : ''
}

const CONTEXT_OVERFLOW_RE = /context[_\s-]*(?:window|length)[\s\S]{0,40}(?:exceed|too long|full)|maximum context length|input token count[\s\S]{0,40}exceeds/i
const SIGN_IN_RE = /not (?:signed|logged) in|sign[- ]?in (?:again|required)|unauthenticated|authentication required|invalid_grant/i
const QUOTA_RE = /quota|usage limit|out of credits/i
const RATE_RE = /rate.?limit|too many requests|RESOURCE_EXHAUSTED|\b429\b/i

/**
 * A failed turn's error as the conductor records it. `agy` reports failures in
 * words, so the code the interface knows is read from them.
 * @returns {{ code: string, message: string, fault?: 'context-overflow' }}
 */
export function classifyAgyError(error) {
  const message = redactSecrets(error?.message || 'Antigravity 本轮出错')
  if (CONTEXT_OVERFLOW_RE.test(message)) return { code: 'antigravity-context-overflow', message, fault: 'context-overflow' }
  if (error?.rpcCode === AcpError.authRequired || SIGN_IN_RE.test(message)) return { code: 'ACCOUNT_SIGN_IN_REQUIRED', message }
  if (QUOTA_RE.test(message)) return { code: 'QUOTA', message }
  if (RATE_RE.test(message)) return { code: 'RATE_LIMIT', message }
  return { code: typeof error?.code === 'string' ? error.code : 'antigravity-error', message }
}

// The pictures a reply links to that `agy` made for this session; its image
// agent answers with a link into the session's own data, never with the bytes.
const FILE_LINK_RE = /\]\((file:\/\/[^)\s]+\.(?:png|jpe?g|webp|gif))\)/gi
function linkedImages(text, owns) {
  const paths = []
  for (const [, url] of text.matchAll(FILE_LINK_RE)) {
    let path
    try { path = fileURLToPath(url) } catch { continue } // A link the model misspelled is no picture of the session's.
    if (owns(path) && !paths.includes(path)) paths.push(path)
  }
  return paths
}

/**
 * Text comes in pieces, so a reply or a thought becomes a row once something
 * else begins; the last reply waits for the turn's end, which brings the usage.
 * Calls outlive their turn: a background command ends when it ends.
 */
export class AntigravityTranslator {
  /**
   * @param {object} options
   * @param {string} options.sessionId
   * @param {(event: import('../engine/interface.js').EngineEvent) => void} options.emit
   * @param {() => string | null} options.model - the model answering now.
   * @param {(path: string) => boolean} options.ownsImage - whether a file is one `agy` made for this session.
   */
  constructor({ sessionId, emit, model, ownsImage }) {
    this.sessionId = sessionId
    this.emit = emit
    this.model = model
    this.ownsImage = ownsImage
    this.reply = null
    this.thought = null
    // Tool call ID → its latest state, from its announcement to its result.
    this.calls = new Map()
    this.shownImages = new Set()
  }

  /** Whether a call of the running turn has no result yet; background commands do not count. */
  get working() {
    return [...this.calls.values()].some(call => !call.args?.IsDaemon)
  }

  message(clientId, role, content, toolUseId) {
    const model = role === 'tool_result' ? null : this.model()
    this.emit({ type: 'message', clientId: `${this.sessionId}:${clientId}`, role, content, ...(toolUseId ? { toolUseId } : {}), ...(model ? { model } : {}) })
  }

  /** Whether an update is work of the model's, which a turn must hold. */
  static isWork(update) {
    return ['agent_message_chunk', 'agent_thought_chunk', 'tool_call'].includes(update.sessionUpdate)
  }

  update(update) {
    switch (update.sessionUpdate) {
      case 'agent_message_chunk': {
        const text = update.content?.type === 'text' ? update.content.text : ''
        if (!text) return
        this.flushThought()
        if (this.reply && this.reply.messageId !== update.messageId) this.flushReply()
        this.reply ??= { messageId: update.messageId, text: '' }
        const words = this.reply.text ? text : text.trimStart()
        if (!words) return
        this.reply.text += words
        this.emit({ type: 'delta', block: 'text', text: words })
        return
      }
      case 'agent_thought_chunk': {
        const text = update.content?.type === 'text' ? update.content.text : ''
        if (!text) return
        this.flushReply()
        this.thought = (this.thought ?? '') + text
        this.emit({ type: 'delta', block: 'reasoning', text })
        return
      }
      case 'tool_call':
      case 'tool_call_update':
        this.call(update)
        return
      default:
    }
  }

  call(update) {
    const { toolCallId: id } = update
    if (!id) return
    const known = this.calls.get(id)
    // A result of a call this translator never saw begin (before a restart) has no row to join.
    if (!known && update.sessionUpdate === 'tool_call_update') return
    const call = { ...known, ...update }
    // A question is shown by the partner's own card; its call adds nothing.
    if (call.name === 'ask_question') return
    if (!known) this.announce(call)
    this.calls.set(id, call)
    if (!SETTLED.has(call.status)) return
    this.calls.delete(id)
    this.message(`${id}:result`, 'tool_result', { text: redactSecrets(resultText(call)), isError: call.status === 'failed' || Boolean(call.rawOutput?.exit_code) }, id)
  }

  announce(call) {
    this.flush()
    this.message(`${call.toolCallId}:call`, 'tool_use', describeCall(call), call.toolCallId)
  }

  flushThought() {
    const text = this.thought?.trim()
    this.thought = null
    if (text) this.message(`thought:${randomUUID()}`, 'thinking', { text })
  }

  flushReply({ usage = null, interrupted = false } = {}) {
    const text = this.reply?.text.trimEnd()
    this.reply = null
    if (!text) return
    this.showImages(text)
    this.message(`reply:${randomUUID()}`, 'assistant', { text, ...(usage ? { usage } : {}), ...(interrupted ? { interrupted: true } : {}) })
  }

  // Each new picture reads as a generation with its result, before the reply that names it.
  showImages(text) {
    for (const path of linkedImages(text, this.ownsImage)) {
      if (this.shownImages.has(path)) continue
      this.shownImages.add(path)
      const id = `image:${randomUUID()}`
      this.message(`${id}:call`, 'tool_use', { name: 'image_generation', arguments: {} }, id)
      this.message(`${id}:result`, 'tool_result', { text: `图片已保存到 ${path}`, isError: false, images: [{ path }] }, id)
    }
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
    if (interrupted) this.dropCalls(call => !call.args?.IsDaemon)
  }

  /** Those calls ended without a result of their own: stopped, or their process is gone. */
  dropCalls(ended = () => true) {
    for (const [id, call] of [...this.calls]) if (ended(call)) this.call({ sessionUpdate: 'tool_call_update', toolCallId: id, status: 'failed', rawOutput: '已停止。', content: [] })
  }
}
