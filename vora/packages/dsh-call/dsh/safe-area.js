import { useSyncExternalStore } from 'react'

// How much of the page lies off the screen on each side, in CSS pixels. The system
// companion's window is larger than its character and may hang over a screen edge;
// its native shell reports the hidden part here, and every floating layer keeps clear
// of it. In the Web Client the page is the viewport and nothing is hidden.
const GAP = 8
let hidden = { top: 0, right: 0, bottom: 0, left: 0 }
let padding = { top: GAP, right: GAP, bottom: GAP, left: GAP }
const listeners = new Set()

export function setHiddenEdges(next) {
  if (['top', 'right', 'bottom', 'left'].every(side => hidden[side] === next[side])) return
  hidden = { top: next.top, right: next.right, bottom: next.bottom, left: next.left }
  padding = { top: hidden.top + GAP, right: hidden.right + GAP, bottom: hidden.bottom + GAP, left: hidden.left + GAP }
  for (const listener of listeners) listener()
}

const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener) }

// The `collisionPadding` of a floating layer.
const snapshot = () => padding
export const useCollisionPadding = () => useSyncExternalStore(subscribe, snapshot, snapshot)
