// The list of steps an agent keeps while it works, read from the calls that write
// it, whichever engine they came from.

/** @returns {object} A call's arguments, or an empty object when they are not a JSON object. */
export function toolArguments(step) {
  let args = step.use?.content.arguments
  if (typeof args === 'string') {
    try { args = JSON.parse(args) } catch (error) { return {} } // Models can send invalid JSON; the raw text stays in the detail.
  }
  return args && typeof args === 'object' && !Array.isArray(args) ? args : {}
}

// Codex, OpenCode and Antigravity write `update_plan` (their translators name it so); DSH has a tool of its own.
const LISTS = { update_plan: args => args.plan, todo_write: args => args.todos }
const STATES = { pending: 'todo', in_progress: 'doing', inProgress: 'doing', completed: 'done', cancelled: 'dropped', failed: 'failed' }

/**
 * @param {{ use?: object, result?: object }} step A tool call of the timeline.
 * @returns {{ text: string, state: 'todo' | 'doing' | 'done' | 'dropped' | 'failed' }[] | null} The whole list the call wrote, or null for any other call and for one refused.
 */
export function listOf(step) {
  const name = step.use?.content.name
  if (!Object.hasOwn(LISTS, name) || step.result?.content.isError) return null
  const rows = LISTS[name](toolArguments(step))
  if (!Array.isArray(rows)) return null
  return rows.map(row => ({ text: String(row?.step ?? row?.content ?? '').trim(), state: STATES[row?.status] ?? 'todo' })).filter(row => row.text)
}

/** @returns {{ done: number, total: number }} Steps finished, of those not given up. */
export function countOf(steps) {
  const kept = steps.filter(step => step.state !== 'dropped')
  return { done: kept.filter(step => step.state === 'done').length, total: kept.length }
}

const refused = rows => new Set(rows.filter(row => row.role === 'tool_result' && row.content.isError).map(row => row.toolUseId))
const written = (row, failed) => row.role === 'tool_use' && !failed.has(row.toolUseId) ? listOf({ use: row }) : null
/** The list, or null: one step is no list. */
export const worth = steps => steps?.length > 1 ? steps : null

/** @returns {object[] | null} The latest list among a background task's rows. */
export function taskList(rows) {
  const failed = refused(rows)
  return worth(rows.map(row => written(row, failed)).findLast(Boolean))
}
