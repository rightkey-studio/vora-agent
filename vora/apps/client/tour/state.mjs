/**
 * Which tours a new installation has been shown (docs/onboarding), and whether one is on screen. An installation that never
 * went through the first-run pages has nothing kept here and is never shown one unasked.
 */
const KEY = 'vora.tour.v1'

/** @param {{ getItem(key: string): string | null, setItem(key: string, value: string): void }} storage */
export function createTour(storage) {
  const listeners = new Set()
  let seen = null, shown = false
  try { seen = JSON.parse(storage.getItem(KEY))?.seen ?? null } catch { seen = null }
  let view
  const tell = () => { view = { due: mode => seen !== null && !seen.includes(mode), fresh: seen?.length === 0, shown }; for (const listener of listeners) listener() }
  tell()
  return {
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
    /** `due(mode)` says that the tour of a mode comes by itself and `fresh` that none was seen yet. */
    getSnapshot: () => view,
    /** Whether a new installation is in its first tour, or right before it: what the user comes to only after it waits. */
    isAhead: () => view.shown || view.fresh,
    /** The first-run pages are through: both tours come, also to who saw them before. */
    arm() { seen = []; storage.setItem(KEY, JSON.stringify({ seen })); tell() },
    begin() { shown = true; tell() },
    end(mode) {
      shown = false
      if (seen && !seen.includes(mode)) { seen = [...seen, mode]; storage.setItem(KEY, JSON.stringify({ seen })) }
      tell()
    },
  }
}

export const tour = createTour(globalThis.localStorage ?? { getItem: () => null, setItem() {} })
