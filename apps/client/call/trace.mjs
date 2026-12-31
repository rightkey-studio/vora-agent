/** What a call sends and hears, event by event: shown while it goes on, and handed to the Host to keep. */
import { useSyncExternalStore } from 'react'

const FLUSH = 1000, BATCH = 500
// Every word of a sentence under way, and what the library says to itself.
const PASSING = /^(?:(?:in|out)put\.transcript\.updated|rtc\..*)$/u

/**
 * @param {{ request: Function, clock?: () => number, every?: number }} options `clock` counts milliseconds.
 * @returns {object} The latest call, for as long as the app is open: `getSnapshot()` is null or `{ call, entries, live }`, `call` being all it was told at the start.
 */
export function createTraces({ request, clock = () => performance.now(), every = FLUSH }) {
  const listeners = new Set()
  let shown = null
  const set = next => { shown = next; listeners.forEach(notify => notify()) }
  return {
    getSnapshot: () => shown,
    subscribe(notify) { listeners.add(notify); return () => listeners.delete(notify) },
    /** @param {object} call What the Host said the call was told. @returns {{ add: (from: 'moss' | 'app', event: object) => void, close: () => void }} */
    begin(call) {
      const start = clock()
      let waiting = [], timer = null
      const mine = () => shown?.call.id === call.id
      function flush() {
        clearTimeout(timer)
        timer = null
        while (waiting.length) request('voice/call/log', { callId: call.id, entries: waiting.splice(0, BATCH) }).catch(({ code }) => console.warn('call: part of it is not logged:', code))
      }
      set({ call, entries: [], live: true })
      return {
        add(from, { action, data, ...rest }) {
          if (typeof action !== 'string' || PASSING.test(action)) return
          // The library adds what it needs itself to an event it hands on; what MOSS said is `data`.
          const entry = { at: Math.max(0, Math.round(clock() - start)), from, event: from === 'moss' ? { action, data: data ?? {} } : { action, ...(data && { data }), ...rest } }
          waiting.push(entry)
          timer ??= setTimeout(flush, every)
          if (mine()) set({ ...shown, entries: [...shown.entries, entry] })
        },
        close() {
          flush()
          if (mine()) set({ ...shown, live: false })
        },
      }
    },
  }
}

export const traces = createTraces({ request: (operation, payload) => window.vora.request(operation, payload) })
export const useTrace = () => useSyncExternalStore(traces.subscribe, traces.getSnapshot)

const watching = new Set()
let open = null
/** @param {string | null} id The call whose details are open, from its card or from the list of calls. */
export function showCall(id) { open = id; watching.forEach(notify => notify()) }
export const useShownCall = () => useSyncExternalStore(notify => { watching.add(notify); return () => watching.delete(notify) }, () => open)
