/** Keeps the row of what is open in sight in the sidebar. */
import { useLayoutEffect, useRef } from 'react'
import { still } from '../../packages/ui/motion.mjs'

// The lists are read again after something opened, and a new conversation is only then among them.
const WAIT_MS = 3000
// What stays in sight around the row, about two more rows.
const ROOM = 72

/**
 * How far a list scrolls for a row to be in sight. A row that is there already stays where it is.
 * @param {{ top: number, bottom: number }} row
 * @param {{ top: number, bottom: number }} view
 * @returns {number}
 */
export function scrollFor(row, view) {
  if (row.top < view.top) return row.top - view.top - ROOM
  if (row.bottom > view.bottom) return row.bottom - view.bottom + ROOM
  return 0
}

/**
 * Unfolds and scrolls to the row once each time something else is opened, not on launch. What the user folds after that stays folded.
 * @param {{ current: HTMLElement | null }} view The scrolling element.
 * @param {string | null} open What is open now.
 * @param {() => boolean} unfold Opens what the row lies in; false while the lists do not have it yet.
 */
export function useRevealed(view, open, unfold) {
  const seeking = useRef({ open, until: 0 })
  useLayoutEffect(() => {
    if (seeking.current.open !== open) seeking.current = { open, until: open ? Date.now() + WAIT_MS : 0, unfolded: false }
    const now = seeking.current
    if (Date.now() > now.until) return
    now.unfolded ||= unfold()
    if (!now.unfolded) return
    const list = view.current
    const row = [...list.querySelectorAll('[aria-current=page]')].find(row => {
      const shut = row.closest('[inert], [hidden]')
      return !shut || !list.contains(shut)
    })
    if (!row) return
    now.until = 0
    const by = scrollFor(row.getBoundingClientRect(), list.getBoundingClientRect())
    if (by) list.scrollBy({ top: by, behavior: still() ? 'auto' : 'smooth' })
  })
}
