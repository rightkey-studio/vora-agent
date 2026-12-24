// Turns the partner timeline (one row per stored message, in seq order) into
// what the chat shows. The user's and the partner's words stand on their own;
// consecutive steps of work (thinking, tool calls and their results, plans)
// fold into one 工作过程 item. A decision the user made for a call still in
// flight (a refusal, an answer) belongs to that work item but stays visible
// under its header. An approval the user granted says nothing the call it let
// through does not show, so the work item counts its row and shows no line,
// unless it was granted on a phone: the user here has not seen it happen.
// What the host noted (stops, errors, rebuilt contexts) stands alone. Every item lists the seqs it shows, and items and their seqs
// keep the stored order, so the chat accounts for every row in order.
const WORK_ROLES = new Set(['thinking', 'tool_use', 'tool_result', 'plan'])
const DECISION_ROLES = new Set(['approval', 'ask_user'])
const ITEM_KINDS = { user: 'user', assistant: 'assistant', approval: 'approval', ask_user: 'question', notice: 'notice', error: 'error', agent_switch: 'switch' }

export function buildTimeline(messages) {
  const items = []
  let work = null
  for (const message of messages) {
    if (work && message.role === 'approval' && message.content.outcome === 'allowed' && !message.content.by) {
      work.seqs.push(message.seq)
      continue
    }
    if (DECISION_ROLES.has(message.role) && work?.steps.some(step => step.kind === 'tool' && step.use && !step.result)) {
      work.seqs.push(message.seq)
      work.decisions.push({ kind: ITEM_KINDS[message.role], key: message.id, seqs: [message.seq], message })
      continue
    }
    if (!WORK_ROLES.has(message.role)) {
      work = null
      items.push({ kind: ITEM_KINDS[message.role] ?? 'notice', key: message.id, seqs: [message.seq], message })
      continue
    }
    if (!work) {
      work = { kind: 'work', key: `work:${message.id}`, seqs: [], steps: [], decisions: [] }
      items.push(work)
    }
    work.seqs.push(message.seq)
    const paired = message.role === 'tool_result' && message.toolUseId
      ? work.steps.find(step => step.kind === 'tool' && step.use?.toolUseId === message.toolUseId && !step.result)
      : undefined
    if (paired) paired.result = message
    else if (message.role === 'tool_use') work.steps.push({ kind: 'tool', key: message.id, use: message, result: null })
    else if (message.role === 'tool_result') work.steps.push({ kind: 'tool', key: message.id, use: null, result: message })
    else work.steps.push({ kind: message.role, key: message.id, message })
  }
  return items
}

// A short line for a work item's header: what it did, counted.
export function workSummary(steps) {
  const tools = steps.filter(step => step.kind === 'tool').length
  const thoughts = steps.filter(step => step.kind === 'thinking').length
  const parts = []
  if (thoughts) parts.push('思考')
  if (tools) parts.push(`调用 ${tools} 个工具`)
  return parts.join('，') || '工作过程'
}

export function toolName(step) {
  return step.use?.content.name ?? '工具'
}

export function toolState(step) {
  if (!step.result) return 'running'
  return step.result.content.isError ? 'failed' : 'done'
}

// Markdown as one line of plain words, for previews and quotes; the markers would read as noise there.
export function plainText(text) {
  return text.replace(/```[^\n]*|[#>*_`~|]+/g, ' ').replace(/\s+/g, ' ').trim()
}
