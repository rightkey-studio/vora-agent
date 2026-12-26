/** The list of steps an agent keeps while it works: read from the calls that write it, whichever engine they came from. */
import { opensTurn } from '../../../packages/partners/ui/timeline.js'
import { toolArguments } from './work-text.mjs'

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
// One step is no list.
const worth = steps => steps?.length > 1 ? steps : null

/** @returns {object[] | null} The latest list among a background task's rows. */
export function taskList(rows) {
  const failed = refused(rows)
  return worth(rows.map(row => written(row, failed)).findLast(Boolean))
}

/**
 * Each turn shows its list once, as a row of its own before the work in which it was first written, and as it last
 * stood. Work that did nothing but keep it is left out; its seqs go to the item before it.
 * @param {object[]} items Timeline items (packages/partners/ui/timeline.js).
 * @returns {object[]} The items, a list being `{ kind: 'steps', key, seqs, list }`.
 */
export function foldLists(items) {
  if (!items.some(item => item.steps?.some(listOf))) return items
  const out = []
  let kept = null
  for (const item of items) {
    if (opensTurn(item)) kept = null
    if (!item.steps?.some(listOf)) {
      out.push(item)
      continue
    }
    const steps = item.steps.filter(step => !listOf(step))
    const list = worth(item.steps.map(listOf).findLast(found => found?.length))
    const seqs = steps.length ? [...item.seqs] : item.seqs.filter(seq => !item.decisions.some(row => row.seqs.includes(seq)))
    if (kept) kept.list = list ?? kept.list
    else if (list) out.push(kept = { kind: 'steps', key: 'steps:' + item.key, seqs: steps.length ? [seqs.shift()] : seqs.splice(0), list })
    if (steps.length) out.push({ ...item, steps, seqs })
    else {
      if (seqs.length && out.length) out[out.length - 1] = Object.assign(out.at(-1) === kept ? kept : { ...out.at(-1) }, { seqs: [...out.at(-1).seqs, ...seqs] })
      out.push(...item.decisions)
    }
  }
  return out
}

/**
 * @param {object[]} items Timeline items with their lists folded.
 * @param {boolean} live Whether a turn is running.
 * @returns {object | null} The list to keep open: the running turn's, or the one the last turn was stopped or failed on.
 */
export function openList(items, live) {
  const turn = items.slice(items.findLastIndex(opensTurn) + 1)
  const found = turn.findLast(item => item.kind === 'steps')
  if (!found || live) return found ?? null
  const halted = turn.some(({ message }) => message?.content.kind === 'interrupted' || message?.content.kind === 'turn-failed')
  return halted && found.list.some(step => step.state === 'todo' || step.state === 'doing') ? found : null
}
