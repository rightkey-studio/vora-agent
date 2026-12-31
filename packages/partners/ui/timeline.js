// Turns the partner timeline (one row per stored message, in seq order) into
// what the chat shows. The user's and the partner's words stand on their own;
// consecutive steps of work (thinking, tool calls and their results) fold
// into one 工作过程 item. A plan the user is to approve stands on its own, and letting it go ahead starts a turn (`start`). A decision the user made for a call still in
// flight (a refusal, an answer) belongs to that work item but stays visible
// under its header, with the call it was about. Of the approvals the user granted only the latest of a work item has a line: the calls they let
// through show the rest, and what goes through on the user's earlier word shows none. One granted on a phone, which the user here has not seen
// happen, and one granted for good, which can be taken back, keep theirs.
// What a sub-agent does (`content.agent`) goes under the call that sent it
// off, and its result to that call, also when the partner spoke in between;
// such a row's seq goes to the last item.
// What the host noted (stops, errors, rebuilt contexts) stands alone. Every item lists the seqs it shows, and items and their seqs
// keep the stored order, so the chat accounts for every row in order.
const WORK_ROLES = new Set(['thinking', 'tool_use', 'tool_result'])
const DECISION_ROLES = new Set(['approval', 'ask_user'])
// What the host passes on to the partner as its next input: work a group gave it, what became of a request of its, what the conversation it opened is for, or a scheduled task whose time has come.
const PASSED_ON = new Set(['group-work', 'request-answer', 'conversation-opened', 'schedule-fired'])
// What starts a turn: the user's words, their letting a plan go ahead, or what the host passes on. Words steered into a running turn start none.
export const opensTurn = item => item.kind === 'start' || item.kind === 'user' && !item.message.content.steer || item.kind === 'notice' && PASSED_ON.has(item.message.content.kind)

const ITEM_KINDS = { user: 'user', assistant: 'assistant', plan: 'plan', approval: 'approval', ask_user: 'question', notice: 'notice', error: 'error', agent_switch: 'switch' }

export function buildTimeline(messages) {
  const items = []
  let work = null
  // The calls whose rows may come after the work they belong to, by ID, and those of this turn without a result.
  const agents = new Map()
  const atWork = new Set()
  for (const message of messages) {
    const start = message.role === 'notice' && message.content.kind === 'plan-approved'
    if (start || message.role === 'user' && !message.content.steer || PASSED_ON.has(message.content.kind)) atWork.clear()
    if (isPlainGrant(message) && (work || atWork.size || message.content.standing && items.length)) {
      items.at(-1).seqs.push(message.seq)
      if (work && !message.content.standing) work.decisions = [...work.decisions.filter(row => !isPlainGrant(row.message)), decided(message)]
      continue
    }
    const sender = agents.get(message.content.agent)
    if (sender || message.role === 'tool_result' && atWork.has(message.toolUseId)) {
      items.at(-1).seqs.push(message.seq)
      if (sender) addStep(sender.children, message)
      else agents.get(message.toolUseId).result = message
      atWork.delete(message.role === 'tool_result' ? message.toolUseId : null)
      if (isDelegation(message)) enlist(sender.children.at(-1))
      continue
    }
    if (DECISION_ROLES.has(message.role) && work?.steps.some(step => step.kind === 'tool' && step.use && !step.result)) {
      work.seqs.push(message.seq)
      work.decisions.push(decided(message))
      continue
    }
    if (message.content.kind === 'made') {
      // What is made in one go shares a card, whatever the partner did in between.
      const card = items.findLast(item => !['work', 'steps'].includes(item.kind))
      if (card?.kind === 'made') { card.rows.push(message); card.seqs.push(message.seq) }
      else items.push({ kind: 'made', key: message.id, seqs: [message.seq], message, rows: [message] })
      continue
    }
    if (message.content.carded) {
      work = null
      continue
    }
    if (!WORK_ROLES.has(message.role)) {
      // The partner spoke by calling a tool: the result of the call comes after its words and still belongs to the call.
      if (message.content.spoken) for (const step of work?.steps ?? []) if (step.use?.toolUseId && !step.result) expect(step)
      work = null
      items.push({ kind: start ? 'start' : ITEM_KINDS[message.role] ?? 'notice', key: message.id, seqs: [message.seq], message })
      continue
    }
    if (!work) {
      work = { kind: 'work', key: `work:${message.id}`, seqs: [], steps: [], decisions: [] }
      items.push(work)
    }
    work.seqs.push(message.seq)
    addStep(work.steps, message)
    if (isDelegation(message)) enlist(work.steps.at(-1))
  }
  return items

  function decided(message) {
    const call = message.toolUseId && everyStep(work.steps).find(step => step.use?.toolUseId === message.toolUseId)?.use.content
    return { kind: ITEM_KINDS[message.role], key: message.id, seqs: [message.seq], message, ...(call && { call }) }
  }
  function enlist(step) {
    step.children = []
    expect(step)
  }
  function expect(step) {
    agents.set(step.use.toolUseId, step)
    atWork.add(step.use.toolUseId)
  }
}

/** A grant the user gave here for this one call, or gave earlier for all of its kind. */
export const isPlainGrant = ({ role, content }) => role === 'approval' && content.outcome === 'allowed' && !content.by && !content.receipt && !content.always

const isDelegation = message => message.role === 'tool_use' && message.content.name === 'subagent' && Boolean(message.toolUseId)

function addStep(steps, message) {
  const paired = message.role === 'tool_result' && message.toolUseId
    ? steps.find(step => step.kind === 'tool' && step.use?.toolUseId === message.toolUseId && !step.result)
    : undefined
  if (paired) paired.result = message
  else if (message.role === 'tool_use') steps.push({ kind: 'tool', key: message.id, use: message, result: null })
  else if (message.role === 'tool_result') steps.push({ kind: 'tool', key: message.id, use: null, result: message })
  else steps.push({ kind: message.role, key: message.id, message })
}

/** Whether a step, or one under it, sent off a sub-agent that is still at work. */
export const delegating = steps => everyStep(steps).some(step => step.children && !step.result)

/** The steps with what sub-agents did among them. */
export const everyStep = steps => steps.flatMap(step => step.children?.length ? [step, ...everyStep(step.children)] : [step])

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
  if (step.result.content.stopped) return 'unfinished'
  return step.result.content.isError ? 'failed' : 'done'
}

// Markdown as one line of plain words, for previews and quotes; the markers would read as noise there.
export function plainText(text) {
  return text.replace(/```[^\n]*|[#>*_`~|]+/g, ' ').replace(/\s+/g, ' ').trim()
}
