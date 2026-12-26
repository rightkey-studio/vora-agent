/** The change from one page of the stage to another, such as a group to a conversation of it: the old page fades into the new one. */
import { flushSync } from 'react-dom'
import { still } from '../../packages/ui/motion.mjs'

let turns = 0

/**
 * Applies `change`, now or on the next frame. It must read what it needs when it runs: another change may have come meanwhile.
 * @param {() => void} change Sets the state that draws the new page.
 * @param {'in' | 'out' | 'over'} [way] `in` goes to something opened from the page and `out` back, each from its side; `over` only fades.
 */
export function turnPage(change, way = 'over') {
  if (still() || document.hidden || !document.startViewTransition) return change()
  const root = document.documentElement, turn = ++turns
  root.dataset.turn = way
  const done = () => { if (turn === turns) delete root.dataset.turn }
  const { ready, finished } = document.startViewTransition(() => flushSync(change))
  ready.catch(() => { /* AbortError: a newer change took over, and this one is applied without motion. */ })
  finished.then(done, done)
}
