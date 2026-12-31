/** Whether the user is being heard by a voice input, wherever it is, and how loud. */
const listeners = new Set()
let level = null
const set = next => { level = next; for (const notify of listeners) notify() }

export const hearing = {
  /** @returns {(() => number) | null} How loud the user is now, 0 to 1; null while nothing listens. */
  getSnapshot: () => level,
  subscribe(notify) { listeners.add(notify); return () => listeners.delete(notify) },
  /** @param {() => number} next @returns {() => void} Ends it. */
  begin(next) {
    set(next)
    return () => { if (level === next) set(null) }
  },
}
