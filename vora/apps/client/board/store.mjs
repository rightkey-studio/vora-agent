/** The one board of the window: it stands in several places, and each shows the same tasks, the same search and the same folds. */
import { useSyncExternalStore } from 'react'
import { boardSession } from './session.mjs'

const listeners = new Set()
let session = null
let state = { tasks: new Map(), ready: false, failed: false, projectId: null, query: '', open: {}, all: {}, showDone: false, last: null, scroll: 0 }

function set(change) {
  state = { ...state, ...change }
  for (const listener of listeners) listener()
}
function subscribe(listener) {
  listeners.add(listener)
  session ??= boardSession(set)
  return () => listeners.delete(listener)
}

/** Reads the tasks from the first time a board is shown until the window closes. */
export const useBoard = () => useSyncExternalStore(subscribe, () => state)
export const board = {
  set,
  /** Where the page was scrolled to, for the next place it stands in. Nothing is drawn for it. */
  keepScroll(top) { state.scroll = top },
  act: (...args) => session.act(...args),
  add: payload => session.add(payload),
}
