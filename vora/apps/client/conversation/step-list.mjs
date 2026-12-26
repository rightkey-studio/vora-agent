/** The list of steps an agent keeps while it works: read from the calls that write it, whichever engine they came from. */
import { listOf, worth } from '../../../packages/partners/core/engine/step-list.js'
import { opensTurn } from '../../../packages/partners/ui/timeline.js'

export { countOf, listOf, taskList } from '../../../packages/partners/core/engine/step-list.js'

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
