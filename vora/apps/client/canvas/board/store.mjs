/** What is on screen around an open canvas and never saved: the tool in hand, a link being dragged, an open menu. */

/** @returns A store whose `set` merges; each reader subscribes to the part it shows. */
export function createStore(initial) {
  let state = initial
  const listeners = new Set()
  return {
    get: () => state,
    set(patch) {
      const next = typeof patch === 'function' ? patch(state) : patch
      if (!next || Object.keys(next).every(key => Object.is(next[key], state[key]))) return
      state = { ...state, ...next }
      for (const listener of listeners) listener()
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
  }
}

/**
 * How this user likes canvases, kept on this computer.
 * @typedef {{ snap: boolean, sizing: 'uniform' | 'resolution', tidyMode: 'keep' | 'relayout', records: 'grid' | 'list' }} Preferences
 */
const PREFERENCES = 'canvasBoard'
const usual = { snap: false, sizing: 'uniform', tidyMode: 'keep', records: 'grid' }

/** @returns The preferences as a store that writes what is set. */
export function createPreferences(storage = globalThis.localStorage) {
  let kept = {}
  try { kept = JSON.parse(storage.getItem(PREFERENCES)) ?? {} } catch { /* SyntaxError: the usual ones then. */ }
  const store = createStore({
    records: kept.records === 'list' ? 'list' : usual.records, snap: kept.snap === true, sizing: kept.sizing === 'resolution' ? 'resolution' : usual.sizing, tidyMode: kept.tidyMode === 'relayout' ? 'relayout' : usual.tidyMode,
  })
  return { ...store, set(patch) {
    store.set(patch)
    try { storage.setItem(PREFERENCES, JSON.stringify(store.get())) } catch { /* QuotaExceededError: it lasts until the window closes. */ }
  } }
}
