// One Antigravity session's ACP updates as timeline rows. Tool names and
// arguments become those the timeline already words for the other engines
// (apps/client/conversation/work-text.mjs).

import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AcpTranslator, contentText } from '../acp/translator.js'
import { AcpError } from '../acp/client.js'
import { PARTNER_MCP_SERVER } from '../engine/partner-mcp.js'
import { classifyFailure } from '../engine/program-translator.js'
import { editDiff, keptChanges } from '../engine/wants.js'

const PARTNER_TOOL_PREFIX = `mcp_${PARTNER_MCP_SERVER}_`
const ANSI_RE = /\x1B\[[0-?]*[ -/]*[@-~]/g

// The first of `keys` the call names; `agy` capitalizes its arguments (`Path`, `CommandLine`).
const pick = (args, ...keys) => keys.map(key => args[key]).find(value => value !== undefined && value !== null && value !== '')
const named = values => Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined))
// `agy` asks the model for a caption with each call; it is no argument of the tool's.
const withoutSummary = ({ toolSummary: _summary, ...args }) => args
const replaced = args => ({ before: pick(args ?? {}, 'TargetContent', 'OldString'), after: pick(args ?? {}, 'ReplacementContent', 'NewString') })
const changedFile = (args, kind) => ({ name: 'file_change', arguments: { changes: keptChanges([{ path: pick(args, 'Path', 'TargetFile', 'FilePath'), kind, diff: editDiff(kind === 'write' ? { after: pick(args, 'Content', 'CodeContent') } : { ...replaced(args), edits: Array.isArray(args.ReplacementChunks) ? args.ReplacementChunks.map(replaced) : [] }) }]) } })
const readFile = args => ({ name: 'read', arguments: named({ path: pick(args, 'Path', 'AbsolutePath', 'DirectoryPath') }) })
const search = name => args => ({ name, arguments: named({ pattern: pick(args, 'Pattern', 'Query', 'SearchPattern'), path: pick(args, 'Path', 'SearchPath', 'SearchDirectory') }) })
const openPage = args => ({ name: 'web_fetch', arguments: named({ url: pick(args, 'Url', 'URL', 'url') }) })
const STEP_STATES = { done: 'completed', skipped: 'cancelled' }
const stepList = args => ({ name: 'update_plan', arguments: { plan: (args.steps ?? []).map(({ title, status }) => ({ step: title, status: STEP_STATES[status] ?? status })) } })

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
  update_steps: stepList,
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
  const words = contentText(call)
  if (words) return words
  if (typeof output === 'string') return output
  return call.status === 'failed' ? '没有完成。' : ''
}

/** A failed turn's error as the conductor records it (program-translator.js). */
export const classifyAgyError = error => classifyFailure(error, { engine: 'antigravity', name: 'Antigravity CLI', signedOut: error?.rpcCode === AcpError.authRequired })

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

export class AntigravityTranslator extends AcpTranslator {
  /**
   * @param {ConstructorParameters<typeof AcpTranslator>[0] & { ownsImage: (path: string) => boolean, planPath?: string, onDelegated: (call: object) => void }} options -
   *   `ownsImage`: whether a file is one `agy` made for this session; `planPath`: the file it writes a plan to; `onDelegated`: a call sent off a sub-agent (sub-agents.js).
   */
  constructor({ ownsImage, planPath = null, onDelegated, ...options }) {
    super(options)
    this.planPath = planPath
    this.onDelegated = onDelegated
    this.ownsImage = ownsImage
    this.shownImages = new Set()
  }

  isBackground(call) { return Boolean(call.args?.IsDaemon) }
  /** Whether a call writes the plan, which the timeline shows itself. */
  writesPlan(call) {
    const args = call.args ?? call.rawInput ?? {}
    const path = this.planPath && pick(args, 'Path', 'TargetFile', 'FilePath')
    return Boolean(path) && resolve(path) === this.planPath
  }
  // A question is shown by the partner's own card, a plan by its own row; their calls add nothing.
  isHidden(call) { return call.name === 'ask_question' || this.writesPlan(call) }
  describe(call) { return describeCall(call) }
  settled(id, call) {
    if (call.name === 'invoke_subagent' && call.status === 'completed') this.onDelegated({ id, given: this.describe(call).arguments, sender: this })
    else super.settled(id, call)
  }

  resultOf(call) { return { text: resultText(call), isError: call.status === 'failed' || Boolean(call.rawOutput?.exit_code) } }

  // Each new picture reads as a generation with its result, before the reply that names it.
  beforeReply(text) {
    for (const path of linkedImages(text, this.ownsImage)) {
      if (this.shownImages.has(path)) continue
      this.shownImages.add(path)
      const id = `image:${randomUUID()}`
      this.message(`${id}:call`, 'tool_use', { name: 'image_generation', arguments: {} }, id)
      this.message(`${id}:result`, 'tool_result', { text: `图片已保存到 ${path}`, isError: false, images: [{ path }] }, id)
    }
  }
}
