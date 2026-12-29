/** Who may open a canvas by its link, as the sharing panel shows it. */
import { createStore } from './store.mjs'

/**
 * @param {object} options
 * @param {string} options.canvasId
 * @param {(operation: string, payload: object) => Promise<any>} options.request
 * @param {() => void} options.failed Told when a change was not taken; what is shown goes back.
 * @returns A store whose `share` is null until read.
 */
export function createSharing({ canvasId, request, failed }) {
  const store = createStore({ share: null })
  let stored = null
  let wanted = null
  return {
    get: store.get, subscribe: store.subscribe,
    async read() {
      try {
        const { share } = await request('canvas/share/read', { canvasId })
        if (wanted) return
        stored = share
        store.set({ share })
      } catch { /* What was read before stays; without it there is nothing to change. */ }
    },
    /** Shown at once and written one at a time, the latest last. @param {{ on?: boolean, prompt?: boolean, download?: boolean, clone?: boolean }} patch */
    async change(patch) {
      const writing = wanted !== null
      wanted = { ...(wanted ?? stored), ...patch }
      store.set({ share: wanted })
      if (writing) return
      try {
        for (let sent = null; sent !== wanted;) {
          sent = wanted
          const { on, prompt, download, clone } = sent
          const { share } = await request('canvas/share/set', { canvasId, on, prompt, download, clone })
          stored = { ...stored, ...share }
        }
      } catch { failed() }
      wanted = null
      store.set({ share: stored })
    },
  }
}
