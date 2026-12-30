// What a Codex model read for one input, from the thread's rollout file. Codex
// writes every item of the model's history there, with the kind of each text
// (`content_item_kinds`), the items a compaction left, and the tokens each
// request took. The reasoning is encrypted, so it is left out.

import { withRequest } from '../engine/usage-log.js'

const KINDS = Object.freeze({
  'model.base_instructions': 'base',
  'generic.developer_instructions': 'instructions',
  'permissions.instructions': 'permissions',
  'host_skills.instructions': 'engine-skills',
  'agents_md.instructions': 'project-rules',
  'environments.environment_context': 'environment',
})
const text = value => (typeof value === 'string' ? value : JSON.stringify(value ?? '', null, 2))
const partText = part => (typeof part?.text === 'string' ? part.text : /image/.test(part?.type ?? '') ? '[图片]' : /file|audio/.test(part?.type ?? '') ? '[附件]' : text(part))
const isClock = value => value.startsWith('<current-time ')

function messageEntries(item) {
  const parts = Array.isArray(item.content) ? item.content : [{ text: item.content }]
  if (item.role === 'assistant') return [{ kind: 'assistant', text: parts.map(partText).join('\n') }]
  const kinds = item.internal_chat_message_metadata_passthrough?.content_item_kinds ?? []
  return parts.flatMap((part, index) => {
    const value = partText(part)
    const named = kinds[index]
    if (KINDS[named]) return [{ kind: KINDS[named], text: value, mixed: true }]
    if (item.role !== 'user') return [named && named !== 'unknown' ? { kind: 'engine', name: named, text: value, mixed: true } : { kind: 'instructions', text: value, mixed: true }]
    if (named && named !== 'user.text' && named !== 'unknown') return /image|file|audio/.test(part.type ?? '') ? [] : [{ kind: 'engine', name: named, text: value }]
    if (part.type !== 'input_text') return []
    return [isClock(value) ? { kind: 'clock', text: value } : { kind: 'input', text: value, mixed: true }]
  })
}

const toolName = (tool, space) => (space ? `${space}.${tool.name}` : tool.name ?? tool.type)

function entriesOf(item, calls) {
  switch (item.type) {
    case 'message': return messageEntries(item)
    case 'additional_tools':
      return (item.tools ?? []).flatMap(row => (Array.isArray(row.tools) ? row.tools.map(tool => [tool, row.name]) : [[row, null]]))
        .map(([tool, space]) => ({ kind: 'tool', name: toolName(tool, space), text: [tool.description, tool.parameters && text(tool.parameters)].filter(Boolean).join('\n\n') }))
    case 'compaction':
    case 'compaction_summary': return [{ kind: 'summary', text: '' }]
    default:
  }
  if (typeof item.type !== 'string') return []
  if (item.type.endsWith('_output')) {
    const output = Array.isArray(item.output) ? item.output.map(partText).join('\n') : text(item.output)
    return [{ kind: 'tool-result', name: calls.get(item.call_id) ?? '', text: output }]
  }
  if (!item.type.endsWith('_call')) return []
  const name = item.namespace ? `${item.namespace}.${item.name}` : item.name ?? item.type.replace(/_call$/, '')
  if (item.call_id) calls.set(item.call_id, name)
  return [{ kind: 'tool-call', name, text: text(item.arguments ?? item.input ?? item.action) }]
}

const isOutput = item => item.type === 'reasoning' || item.role === 'assistant' || (item.type?.endsWith('_call') ?? false)
const isUserInput = ({ type, payload }, clientId) => type === 'event_msg' && payload.type === 'item_completed' && payload.item?.type === 'UserMessage' && payload.item.client_id === clientId

const recordsOf = rollout => rollout.split('\n').flatMap(line => {
  // Codex may be writing the last line.
  try { return line ? [JSON.parse(line)] : [] } catch { return [] }
}).filter(record => record?.payload)

/**
 * @param {string} rollout - the rollout file's content, one JSON record per line.
 * @returns {Map<string, import('../engine/usage-log.js').MessageUsage>} by the input's `clientUserMessageId`.
 */
export function codexUsage(rollout) {
  const rows = new Map()
  let clientId = null
  let model = null
  let total = null
  for (const { timestamp, type, payload } of recordsOf(rollout)) {
    if (type === 'turn_context') model = payload.model ?? model
    if (type !== 'event_msg') continue
    if (payload.type === 'task_started') clientId = null
    else if (payload.type === 'item_completed' && payload.item?.type === 'UserMessage') clientId = payload.item.client_id ?? null
    else if (payload.type === 'token_count' && payload.info?.last_token_usage) {
      const { last_token_usage: last, total_token_usage: all, model_context_window: window } = payload.info
      // The same count comes again with each change of the account's limits.
      const again = all?.total_tokens > 0 && all.total_tokens === total
      total = all?.total_tokens ?? null
      if (clientId && !again) rows.set(clientId, withRequest(rows.get(clientId), { clientId, engine: 'codex', model, at: Date.parse(timestamp) || 0 }, { used: last.total_tokens ?? last.input_tokens + last.output_tokens, window, input: last.input_tokens, cached: last.cached_input_tokens ?? 0, output: last.output_tokens }))
    }
  }
  return rows
}

/**
 * @param {string} rollout - the rollout file's content, one JSON record per line.
 * @param {string} clientId - the input's `clientUserMessageId`.
 * @returns {import('../engine/interface.js').EngineContext | null}
 */
export function codexContext(rollout, clientId) {
  const records = recordsOf(rollout)
  const at = records.findIndex(record => isUserInput(record, clientId))
  if (at === -1) return null
  const endsTurn = ({ type, payload }) => type === 'event_msg' && ['task_started', 'task_complete', 'turn_aborted'].includes(payload.type)
  let end = records.findIndex((record, index) => index > at && endsTurn(record))
  if (end === -1) end = records.length
  let answered = records.findIndex((record, index) => index > at && index < end && record.type === 'response_item' && isOutput(record.payload))
  if (answered === -1) answered = end
  const startsInput = ({ type, payload }) => type === 'response_item' ? isOutput(payload) || Boolean(payload.type?.endsWith('_output')) : endsTurn({ type, payload })
  const opened = records.findLastIndex((record, index) => index < at && startsInput(record))

  const calls = new Map()
  let entries = []
  let model = null
  let inputTokens = null
  let instructions = null
  for (const [index, { type, payload }] of records.slice(0, end).entries()) {
    const section = index >= answered ? 'after' : index > opened ? 'now' : 'before'
    const add = items => entries.push(...items.flatMap(item => entriesOf(item, calls)).map(entry => ({ section, ...entry })))
    if (type === 'session_meta') instructions = payload.base_instructions?.text ?? null
    else if (type === 'turn_context') { if (index < answered) model = payload.model ?? model }
    else if (type === 'response_item') add([payload])
    else if (type === 'compacted') {
      // The history starts over from what the compaction left; what it left out is no longer read.
      if (section !== 'after') entries = []
      if (payload.replacement_history) add(section === 'after' ? payload.replacement_history.filter(item => /^compaction/.test(item.type ?? '')) : payload.replacement_history)
      else entries.push({ section, kind: 'summary', text: payload.message ?? '' })
    } else if (section === 'after' && inputTokens === null && payload.type === 'token_count') inputTokens = payload.info?.last_token_usage?.input_tokens ?? null
  }
  // Codex before it recorded this prompt as an item of the history kept it at the head of the file only.
  if (instructions && !entries.some(entry => entry.kind === 'base')) entries.unshift({ section: 'before', kind: 'base', text: instructions })
  return { entries: entries.filter(entry => entry.text.trim() || entry.kind === 'summary' || entry.kind === 'tool'), model, inputTokens }
}
