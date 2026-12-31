/** Whether there is a MOSS key, and asking the user for one. The key itself only passes through here on its way to the Host. */
import { useSyncExternalStore } from 'react'

const listeners = new Set()
let state = { asking: false, configured: null, changes: 0 }
const set = patch => { state = { ...state, ...patch }; listeners.forEach(notify => notify()) }
export const useKeyState = () => useSyncExternalStore(notify => { listeners.add(notify); return () => listeners.delete(notify) }, () => state)

/** @param {boolean} asking Whether the dialog that takes a key is open. */
export const askForKey = (asking = true) => set({ asking })
/** @returns {Promise<boolean>} Whether there is a key. Rejects when the Host does not answer. */
export async function readKey() {
  const { configured } = await window.vora.request('voice/get')
  set({ configured })
  return configured
}
/** @param {string | null} key Null removes it. */
export async function saveKey(key) {
  const { configured } = await window.vora.request('voice/key', { key })
  set({ configured, changes: state.changes + 1 })
}
/** @returns {boolean | null} Whether there is a key; null until it was read. */
export const useKey = () => useKeyState().configured
