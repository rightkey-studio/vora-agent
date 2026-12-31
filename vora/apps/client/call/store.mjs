/** The one call there can be, for every place it is made from, shown in or ended from. */
import { useSyncExternalStore } from 'react'
import { dial } from './line.mjs'

/**
 * @param {typeof dial} connect The line it runs over.
 * @returns {object} `getSnapshot()` is null without a call, else `{ partner, state, id, muted, speaking, since, reason }`: `state` is `calling`, `talking` or `failed`, `id` names it once it is answered, `speaking` is whether the partner is, and `since` when it was answered.
 */
export function createCalls(connect) {
  const listeners = new Set()
  let call = null, line = null
  const set = next => { call = next; listeners.forEach(notify => notify()) }
  function hangUp() {
    line?.end()
    line = null
    if (call) set(null)
  }
  return {
    getSnapshot: () => call,
    subscribe(notify) { listeners.add(notify); return () => listeners.delete(notify) },
    hangUp,
    /** @param {object} partner Who is called. A call with somebody else ends first. */
    start(partner) {
      hangUp()
      set({ partner, state: 'calling', id: null, muted: false, speaking: false, since: null, reason: null })
      line = connect(partner.id, ({ state, id = null, speaking, reason = null }) => {
        if (speaking !== undefined) return set({ ...call, speaking })
        if (state === 'over') return hangUp()
        if (state === 'failed') { line?.end(); line = null }
        set({ ...call, state, id: id ?? call.id, reason, speaking: call.speaking && state === 'talking', since: state === 'talking' ? Date.now() : null })
      })
    },
    mute(muted) {
      if (!line) return
      line.mute(muted)
      set({ ...call, muted })
    },
    /** @returns {number} How loud the one is who speaks now, 0 to 1. */
    level: () => line?.level() ?? 0,
    /** Stops the partner talking. */
    interrupt() { line?.interrupt() },
    /** Brings the call under way, if there is one, to changed settings. */
    tune(settings, events) { line?.tune(settings, events) },
    /** @returns {boolean} Whether the event went out. Throws what the SDK does not let through. */
    send: event => line?.send(event) ?? false,
  }
}

export const calls = createCalls(dial)
export const useCall = (store = calls) => useSyncExternalStore(store.subscribe, store.getSnapshot)
/** Whether a call is on the line: one that failed only waits to be read. */
export const onLine = call => Boolean(call) && call.state !== 'failed'
