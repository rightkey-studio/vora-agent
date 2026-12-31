// One OpenCode session's ACP updates as timeline rows. Tool names and
// arguments become those the timeline already words for the other engines
// (apps/client/conversation/work-text.mjs).

import { AcpError } from '../acp/client.js'
import { AcpTranslator, contentText } from '../acp/translator.js'
import { PARTNER_MCP_SERVER } from '../engine/partner-mcp.js'
import { classifyFailure } from '../engine/program-translator.js'
import { editDiff, keptChanges } from '../engine/wants.js'

const PARTNER_TOOL_PREFIX = `${PARTNER_MCP_SERVER}_`
/** The tool a plan is handed over with (engine.js). */
export const PRESENT_PLAN = 'present_plan'
const QUOTA_EXCEEDED = -32003
// One file of a patch: what happens to it, its path, and the lines up to the next one.
const PATCH_FILE_RE = /^\*\*\* (Add|Update|Delete) File: (.+)\n?((?:(?!\*\*\* ).*\n?)*)/gm
const PATCH_KINDS = Object.freeze({ Add: 'write', Update: 'update', Delete: 'delete' })

const named = values => Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined && value !== null && value !== ''))
const pathOf = args => args.path ?? args.filePath
const changedFile = kind => args => ({ name: 'file_change', arguments: { changes: keptChanges([{ path: pathOf(args), kind, diff: editDiff(kind === 'write' ? { after: args.content } : { before: args.oldString, after: args.newString }) }]) } })
const search = name => args => ({ name, arguments: named({ pattern: args.pattern, path: args.path }) })
const command = args => ({ name: 'exec', arguments: named({ command: args.command ?? args.cmd, cwd: args.workdir ?? args.cwd }) })
const delegate = args => ({ name: 'subagent', arguments: named({ description: args.description, prompt: args.prompt }) })
const patch = args => ({ name: 'file_change', arguments: { changes: keptChanges([...String(args.patchText ?? '').matchAll(PATCH_FILE_RE)].map(([, kind, path, diff]) => ({ path: path.trim(), kind: PATCH_KINDS[kind], diff }))) } })

const stepList = args => ({ name: 'update_plan', arguments: { plan: (args.todos ?? []).map(({ content, status }) => ({ step: content, status })) } })

const TOOLS = {
  shell: command,
  bash: command,
  read: args => ({ name: 'read', arguments: named({ path: pathOf(args) }) }),
  write: changedFile('write'),
  edit: changedFile('update'),
  patch,
  apply_patch: patch,
  glob: search('glob'),
  grep: search('grep'),
  webfetch: args => ({ name: 'web_fetch', arguments: named({ url: args.url }) }),
  websearch: args => ({ name: 'web_search', arguments: named({ query: args.query }) }),
  generate_image: args => ({ name: 'image_generation', arguments: named({ prompt: args.prompt }) }),
  subagent: delegate,
  task: delegate,
  todowrite: stepList,
  skill: args => ({ name: 'skill', arguments: named({ name: args.name ?? args.id }) }),
}

/** Whether a call runs a tool of the partner's own. */
export const isPartnerTool = call => Boolean(call?.name?.startsWith(PARTNER_TOOL_PREFIX))

/** What the timeline calls a tool call and says it was given. */
export function describeCall(call) {
  const args = call.rawInput ?? {}
  if (isPartnerTool(call)) return { name: call.name.slice(PARTNER_TOOL_PREFIX.length), arguments: args }
  if (Object.hasOwn(TOOLS, call.name)) return TOOLS[call.name](args)
  return { name: call.name ?? call.title ?? 'tool', arguments: args }
}

/** The background command a call left running, by its ID. */
export function backgroundShell(update) {
  const metadata = update.rawOutput?.metadata
  return update.sessionUpdate === 'tool_call_update' && update.status === 'completed' && metadata?.status === 'running' ? metadata.shellID ?? null : null
}

/** The session of the sub-agent a call set to work, by its ID. */
function delegatedTo(call) {
  const metadata = call.rawOutput?.metadata
  return call.status === 'completed' && metadata?.status === 'running' ? metadata.sessionID ?? null : null
}

/** A failed turn's error as the conductor records it (program-translator.js). */
export function classifyOpencodeError(error) {
  const failure = classifyFailure(error, { engine: 'opencode', name: 'OpenCode', signedOut: error?.rpcCode === AcpError.authRequired })
  return error?.rpcCode === QUOTA_EXCEEDED || error?.data?.errorName === 'provider.quota' ? { code: 'QUOTA', message: failure.message } : failure
}

export class OpencodeTranslator extends AcpTranslator {
  /** @param {ConstructorParameters<typeof AcpTranslator>[0] & { onDelegated: (call: object) => void }} options - `onDelegated`: a call set a sub-agent to work (sub-agents.js). */
  constructor({ onDelegated, ...options }) {
    super(options)
    this.onDelegated = onDelegated
  }

  // A question is shown by the partner's own card, a plan by its own row; their calls add nothing.
  isHidden(call) { return call.name === 'question' || call.name === `${PARTNER_TOOL_PREFIX}${PRESENT_PLAN}` }
  // A call is announced while the model still writes its arguments; a command's then has only the folder it runs in.
  isTold(call) { return call.status !== 'pending' || Object.keys(call.rawInput ?? {}).some(key => key !== 'cwd') }
  describe(call) { return describeCall(call) }

  settled(id, call) {
    const sessionId = delegatedTo(call)
    if (sessionId) this.onDelegated({ id, given: this.describe(call).arguments, sender: this, sessionId })
    else super.settled(id, call)
  }

  resultOf(call) {
    const { error, metadata } = call.rawOutput ?? {}
    // A picture the model only read is the user's own, not one it made.
    const images = call.name === 'read' ? [] : (call.content ?? []).filter(part => part?.type === 'content' && part.content?.type === 'image').map(part => ({ data: part.content.data }))
    const failed = call.status === 'failed'
    return {
      text: contentText(call) || (failed ? (typeof error === 'string' && error) || '没有完成。' : ''),
      isError: failed || Boolean(metadata?.exit),
      ...(images.length ? { images } : {}),
    }
  }
}
