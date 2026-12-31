// What a DSH model read for one input, from the session's event log. The log
// is the record of every request: system prompt, tools, history and what each
// plugin added, with replacements where a compaction took a range's place.

import { withRequest } from '../partners/core/engine/usage-log.js'

const contentOf = message => (typeof message.content === 'string' ? [{ type: 'text', text: message.content }] : message.content ?? [])
const tokens = value => (Number.isSafeInteger(value) && value > 0 ? value : 0)

/** What one request took, from DSH's usage, whose `inputTokens` leave out what came from the cache. */
export function dshCount({ inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, totalTokens }) {
  const [cached, output] = [tokens(cacheReadTokens), tokens(outputTokens)]
  const input = tokens(inputTokens) + cached + tokens(cacheWriteTokens)
  return { used: tokens(totalTokens) || input + output, input, cached, output }
}

const textOf = blocks => blocks.map(block => (block.type === 'text' ? block.text : block.type === 'image' ? '[图片]' : block.type === 'file' ? '[附件]' : JSON.stringify(block))).join('\n')

function entriesOf(event, { handoff, calls, replaced }) {
  const message = event.type === 'user/message' ? event.data : event.data.message
  const content = contentOf(message)
  switch (event.type) {
    case 'system/message': return [{ kind: 'base', text: textOf(content), mixed: true }]
    case 'developer/message': return [{ kind: 'engine', name: 'developer', text: textOf(content), mixed: true }]
    case 'tool/result': {
      const callId = message.toolCallId ?? message.callId ?? content[0]?.toolCallId
      return [{ kind: 'tool-result', name: calls.get(callId) ?? '', text: textOf(content) }]
    }
    case 'assistant/message': return content.map(block => {
      if (block.type === 'tool-call') {
        calls.set(block.id, block.name)
        return { kind: 'tool-call', name: block.name, text: typeof block.arguments === 'string' ? block.arguments : JSON.stringify(block.arguments) }
      }
      return block.type === 'reasoning' ? { kind: 'thinking', text: block.text ?? '' } : { kind: 'assistant', text: textOf([block]) }
    })
    default:
  }
  if (replaced) return [{ kind: 'summary', text: textOf(content) }]
  const source = message.source ?? {}
  switch (source.kind === 'plugin' ? source.plugin : source.kind) {
    case 'user': return [{ kind: 'input', text: textOf(content.filter(block => block.type === 'text')), mixed: true }]
    case 'time-context': return [{ kind: 'clock', text: textOf(content) }]
    case 'runtime-context': return [{ kind: 'environment', text: textOf(content) }]
    case 'agent-instructions': return [{ kind: 'project-rules', text: textOf(content) }]
    case handoff: return [{ kind: 'handoff', text: textOf(content) }]
    default: return [{ kind: 'engine', name: source.plugin ?? source.kind ?? '', text: textOf(content), mixed: true }]
  }
}

// The events in the model's history once those up to `end` are applied: a replacement takes the place of a range.
function surface(events) {
  const nodes = []
  for (const event of events) {
    const { surfaceOp } = event
    if (!surfaceOp) continue
    if (surfaceOp === 'append') nodes.push(event)
    else {
      const start = nodes.findIndex(node => node.seq === surfaceOp.startSeq)
      const last = nodes.findIndex(node => node.seq === surfaceOp.endSeq)
      nodes.splice(start, last - start + 1, event)
    }
  }
  return nodes
}

/**
 * @param {readonly object[]} events - the session's log, whole.
 * @returns {Map<string, import('../partners/core/engine/usage-log.js').MessageUsage>} by the input's message id.
 */
export function dshUsage(events) {
  const rows = new Map()
  let clientId = null
  let config = {}
  for (const event of events) {
    if (event.type === 'user/message' && event.data.source?.kind === 'user') clientId = event.data.id
    else if (event.type === 'request/header') config = event.data.header.config ?? {}
    else if (event.type === 'assistant/message' && event.data.usage && clientId) rows.set(clientId, withRequest(rows.get(clientId), { clientId, engine: 'dsh', model: config.model ?? null, at: event.time ?? 0 }, dshCount(event.data.usage)))
  }
  return rows
}

/**
 * @param {readonly object[]} events - the session's log, whole.
 * @param {string} clientId - the input's message id.
 * @param {{ handoff: string }} options `handoff` is the source kind of a handoff this adapter injects.
 * @returns {import('../partners/core/engine/interface.js').EngineContext | null}
 */
export function dshContext(events, clientId, { handoff }) {
  const at = events.findIndex(event => event.type === 'user/message' && event.data.id === clientId)
  if (at === -1) return null
  const after = (index, types) => {
    const found = events.findIndex((event, place) => place > index && types.includes(event.type))
    return found === -1 ? events.length : found
  }
  const end = after(at, ['turn/end'])
  const answered = Math.min(end, after(at, ['assistant/message', 'assistant/attempt']))
  const opened = events.findLastIndex((event, index) => index < at && ['turn/start', 'assistant/message', 'tool/result'].includes(event.type))
  const calls = new Map()
  // A replaced system message is still the system message; any other replacement is what a compaction left.
  const read = (list, section) => list.flatMap(event => entriesOf(event, { handoff, calls, replaced: event.surfaceOp !== 'append' }).map(entry => ({ section, ...entry })))
  const history = surface(events.slice(0, answered))
  const header = events.slice(0, answered).findLast(event => event.type === 'request/header')?.data.header
  const usage = events[answered]?.data?.usage
  const entries = [
    ...(header?.tools ?? []).map(tool => ({ section: 'before', kind: 'tool', name: tool.name, text: [tool.description, JSON.stringify(tool.parameters, null, 2)].join('\n\n') })),
    ...history.flatMap(event => read([event], events.indexOf(event) > opened ? 'now' : 'before')),
    ...read(events.slice(answered, end).filter(event => event.surfaceOp), 'after'),
  ]
  return {
    entries: entries.filter(entry => entry.text.trim() || entry.kind === 'tool'),
    model: header?.config?.model ?? null,
    inputTokens: Number.isSafeInteger(usage?.inputTokens) ? usage.inputTokens + (usage.cacheReadTokens ?? 0) + (usage.cacheWriteTokens ?? 0) : null,
  }
}
