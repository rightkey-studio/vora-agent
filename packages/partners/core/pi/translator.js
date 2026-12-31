// One Pi session's events as timeline rows. Tool names and arguments become
// those the timeline already words for the other engines
// (apps/client/conversation/work-text.mjs).

import { PARTNER_MCP_SERVER } from '../engine/partner-mcp.js'
import { ProgramTranslator, classifyFailure } from '../engine/program-translator.js'
import { editDiff, keptChanges } from '../engine/wants.js'

const PARTNER_TOOL_PREFIX = `mcp__${PARTNER_MCP_SERVER}__`
const KEY_RE = /\b401\b|invalid (?:api[ _-]?key|x-api-key|authentication)|incorrect api key|unauthorized|authentication[_ ](?:error|fails)|no api key/i
const BALANCE_RE = /\b402\b|insufficient[_ ](?:balance|quota|credits)/i

const named = values => Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined && value !== null && value !== ''))
const replaced = row => ({ before: row?.oldText, after: row?.newText })
const changedFile = kind => args => ({ name: 'file_change', arguments: { changes: keptChanges([{ path: args.path, kind, diff: editDiff(kind === 'write' ? { after: args.content } : { ...replaced(args), edits: Array.isArray(args.edits) ? args.edits.map(replaced) : [] }) }]) } })
const search = name => args => ({ name, arguments: named({ pattern: args.pattern, path: args.path }) })
const command = args => ({ name: 'exec', arguments: named({ command: args.command }) })
const readFile = args => ({ name: 'read', arguments: named({ path: args.path }) })

const TOOLS = { bash: command, powershell: command, read: readFile, ls: readFile, write: changedFile('write'), edit: changedFile('update'), grep: search('grep'), find: search('glob') }

/** Whether a call runs a tool of the partner's own. */
export const isPartnerTool = name => name.startsWith(PARTNER_TOOL_PREFIX)

/** What the timeline calls a tool call and says it was given. */
export function describeCall({ name, input }) {
  const args = input ?? {}
  if (isPartnerTool(name)) return { name: name.slice(PARTNER_TOOL_PREFIX.length), arguments: args }
  return Object.hasOwn(TOOLS, name) ? TOOLS[name](args) : { name, arguments: args }
}

/** A failed turn's error as the conductor records it. Pi runs on the user's keys, so there is nobody to sign in. */
export function classifyPiError(error) {
  const failure = classifyFailure(error, { engine: 'pi', name: 'Pi' })
  if (failure.fault) return failure
  if (BALANCE_RE.test(failure.message)) return { code: 'QUOTA', message: failure.message }
  return failure.code === 'ACCOUNT_SIGN_IN_REQUIRED' || KEY_RE.test(failure.message) ? { code: 'INVALID_CREDENTIAL', message: failure.message } : failure
}

export class PiTranslator extends ProgramTranslator {
  constructor(options) {
    super(options)
    this.replies = 0
    // What each block of the running reply has said so far.
    this.said = new Map()
  }

  begin() {
    this.replies += 1
    this.said.clear()
  }

  /** A piece of the running reply. A block's end brings its whole content, for what came before the first piece. */
  block({ type, contentIndex, delta, content }) {
    const [kind, step] = type.split('_')
    if (!['text', 'thinking'].includes(kind) || !['delta', 'end'].includes(step)) return
    const said = this.said.get(contentIndex) ?? ''
    const words = step === 'delta' ? delta : content?.startsWith(said) ? content.slice(said.length) : ''
    this.said.set(contentIndex, said + words)
    if (kind === 'text') this.say(words, `${this.replies}:${contentIndex}`)
    else this.think(words)
  }

  callStarted({ toolCallId: id, toolName, args }) {
    this.calls.set(id, toolName)
    this.callRow(id, describeCall({ name: toolName, input: args }))
  }

  callEnded({ toolCallId: id, result, isError }) {
    const name = this.calls.get(id)
    if (!this.calls.delete(id)) return
    const parts = result?.content ?? []
    // A picture the model only read is the user's own, not one it made.
    const images = name === 'read' ? [] : parts.filter(part => part.type === 'image').map(({ data }) => ({ data }))
    const text = parts.map(part => (part.type === 'text' ? part.text : '')).filter(Boolean).join('\n')
    this.resultRow(id, { text: text || (isError ? '没有完成。' : ''), isError: Boolean(isError), ...(images.length ? { images } : {}) })
  }

  dropCall(id) {
    this.calls.delete(id)
    this.resultRow(id, { text: '已停止。', isError: true })
  }
}
