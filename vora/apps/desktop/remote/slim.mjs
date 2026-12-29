/** Conversations and groups as phones get them: what tools were given and returned is cut short, and read whole on request. */

const TOOL_TEXT = 2048
const PREVIEW = 200
// `agent_switch` carries the text written for the next engine, which no page shows.
const CUT_ROLES = new Set(['tool_use', 'tool_result', 'agent_switch'])
// The list of steps is read from these calls, and half of one says nothing.
const LISTS = new Set(['update_plan', 'todo_write'])
/** What ends the text streamed so far without a message taking its place (core/engine/feed.js). */
const clears = event => ['turn-end', 'assigned'].includes(event.type) || (event.type === 'quick' && !event.running)

const cutText = (text, length) => text.length > length ? text.slice(0, length).toWellFormed() : text

function cutValue(value, cut) {
  if (typeof value === 'string') {
    const short = cutText(value, TOOL_TEXT)
    if (short !== value) cut.any = true
    return short
  }
  if (Array.isArray(value)) return value.map(item => cutValue(item, cut))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cutValue(item, cut)]))
  return value
}

/** @returns {object} The row, with `cut: true` when some of its text was left out. */
export function slimRow(row) {
  if (!CUT_ROLES.has(row.role) || row.role === 'tool_use' && LISTS.has(row.content.name)) return row
  const cut = { any: false }
  const content = cutValue(row.content, cut)
  return cut.any ? { ...row, content, cut: true } : row
}

/** @returns {object} A partner of the list, with the beginning of what was said last. */
export const slimPartner = partner => partner.preview
  ? { ...partner, preview: { ...partner.preview, text: cutText(partner.preview.text, PREVIEW) } } : partner

/** @returns {object} A `partners/chat` answer, whole or an older page. */
export const slimChat = page => ({
  ...page, messages: page.messages.map(slimRow),
  ...(page.partner && { partner: slimPartner(page.partner) }),
  ...(page.work && { work: page.work.map(task => task.steps ? { ...task, steps: task.steps.map(slimRow) } : task) }),
})

/** @returns {object} What a conversation is besides its messages: the partner, its queue, tasks and open confirmations. */
export function chatState(page) {
  const { messages, hasMore, cursor, streaming, ...state } = slimChat({ ...page, messages: [] })
  return state
}

/**
 * @param {{ event: object }[]} entries Events of `partners/events`.
 * @returns {{ events: object[], changed: boolean }} `events` are `delta` (adjacent ones joined), `message` and `clear`;
 *   `changed` says that something else happened, which the conversation's state tells.
 */
export function slimEvents(entries) {
  const events = []
  let changed = false
  for (const { event } of entries) {
    const last = events.at(-1)
    if (event.type === 'delta') {
      if (last?.type === 'delta' && last.block === event.block) last.text += event.text
      else events.push({ type: 'delta', block: event.block, text: event.text })
    } else if (event.type === 'message') events.push({ type: 'message', message: slimRow(event.message) })
    else {
      changed = true
      if (clears(event)) events.push({ type: 'clear' })
    }
  }
  return { events, changed }
}

/** Work that is not over (partners/core/groups/store.js). */
const OPEN_WORK = new Set(['pending', 'running', 'waiting'])

/** @returns {object} A piece of work as a group shows it: what it was told and what came of it stand in the messages. */
const slimWork = ({ request, result, ...work }) => work

/** @returns {object | null} The task a group is for: who leads it, what it asks and, when that is a look at it, what it came to. */
const slimTask = task => task && {
  id: task.id, title: task.title, owner: task.owner, ask: task.ask ?? null,
  ...(task.ask?.kind === 'review' && task.ask.taskId === task.id && task.result && { result: { text: task.result.text, files: (task.result.files ?? []).map(({ name }) => ({ name })) } }),
}

/** What a task asks by itself; whatever else it waits for, its work asks. */
const TASK_ASKS = new Set(['review', 'returns', 'interrupted', 'question'])

/**
 * What a group waits for from the user, the first of it: `kind` is what is asked, `by` the partner who asks, null when nobody alone does.
 * @param {object} page A `groups/open` answer.
 * @returns {{ kind: string, by: string | null } | null}
 */
export function waitOf({ work, asking, task }) {
  for (const { partnerId, attention } of [...work].sort((a, b) => a.createdAt - b.createdAt)) {
    if (!attention) continue
    const [interaction] = attention.interactions
    const kind = interaction?.kind ?? (attention.plan ? 'plan' : attention.requests?.length ? 'request' : attention.held ? 'held' : null)
    if (kind) return { kind, by: partnerId }
  }
  if (TASK_ASKS.has(task?.ask?.kind)) return { kind: task.ask.kind, by: task.ask.taskId === task.id ? task.owner?.id ?? null : null }
  return asking ? { kind: 'asking', by: null } : null
}

/** @returns {object} A group of the list, with the beginning of what was said last. */
export function slimGroup({ last, ...group }, waits) {
  if (!last) return { ...group, waits, last: null }
  const { text = '', images = [], files = [] } = last.content
  const names = [...images, ...files].map(row => row.conversation?.title ?? row.name ?? '')
  return { ...group, waits, last: { id: last.id, seq: last.seq, author: last.author, createdAt: last.createdAt, text: cutText(text, PREVIEW), names } }
}

/** @returns {object} A `groups/open` answer, whole or an older page, with the work that is under way or was begun by its messages. */
export function slimGroupPage({ messages, work, task, ...page }) {
  const shown = new Set(messages.map(row => row.id))
  return { ...page, messages, work: work.filter(row => OPEN_WORK.has(row.state) || shown.has(row.messageId)).map(slimWork), ...(task !== undefined && { task: slimTask(task) }) }
}

/** @returns {object[]} Events of `groups/events` as a phone gets them. */
export const slimGroupEvents = entries => entries.map(({ event }) => event.type === 'work' ? { ...event, work: slimWork(event.work) }
  : event.type === 'task' ? { ...event, task: slimTask(event.task) } : event)

/** Notices that set a partner to something (partners/core/partners/registry.js). */
const STARTS = new Set(['work', 'request-answer', 'conversation-opened', 'schedule-fired'])

/**
 * @param {object[]} rows Messages of the conversation the work is done in, first to last.
 * @param {{ id: string, own: boolean, tasks?: object[] }} work `own` says that the conversation is the work's alone; `tasks` is
 *   what is under way there, whose steps are no messages yet.
 * @returns {{ steps: object[], whole: boolean }} What was done for it, however often it was taken up; `whole` says that its beginning is among the rows.
 */
export function workSteps(rows, { id, own, tasks = [] }) {
  const steps = []
  // Where a quick model talks beside the work, the rows of the work name it.
  const named = new Set()
  let whole = false
  let on = false
  for (const row of rows) {
    const { kind, group, again, work, steer } = row.content
    if (row.role === 'notice' && kind === 'group-work') {
      const mine = group.workId === id
      if (mine && work) named.add(work)
      if (mine && !again) whole = true
      on = mine && !work
    } else if (work) { if (named.has(work)) steps.push(row) }
    else if (row.role === 'user') on &&= own || Boolean(steer)
    else if (row.role === 'notice' && STARTS.has(kind)) on = false
    else if (on) steps.push(row)
  }
  for (const task of tasks) if (named.has(task.id)) steps.push(...(task.steps ?? []).filter(step => !steps.some(row => row.id === step.id)))
  return { steps, whole }
}
