/** Whether macOS still has to be asked for the key of what is kept encrypted here, and whether the user is being told why. */
import { useSyncExternalStore } from 'react'

const listeners = new Set()
let state = { state: null, reason: null }
let postponed = false
const set = patch => { state = { ...state, ...patch }; for (const listener of listeners) listener() }

/** @returns {{ state: 'ready' | 'ask' | 'refused' | null, reason: 'phone' | 'canvas' | 'models' | null }} `state` is null until it is known; `reason` is what the explanation showing now is for. */
export const useKeychain = () => useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener) }, () => state)

/** @param {{ state: 'ready' | 'ask' | 'refused' }} view What the desktop process said last. */
export const follow = view => set({ state: view.state, ...(view.state !== 'ask' && { reason: null }) })
/** @param {'phone' | 'canvas' | 'models'} reason The user pressed the button for it. */
export function askKeychain(reason) { if (state.state === 'ask') set({ reason }) }
/** @param {'phone' | 'canvas' | 'models'} reason The user went to something that cannot work without it. Put off once, only the button brings it back. */
export function needKeychain(reason) { if (!postponed && !state.reason) askKeychain(reason) }
export function postpone() {
  postponed = true
  set({ reason: null })
}
/** Brings up the system's dialog; settles once the user has answered it. */
export const allow = async () => follow(await window.vora.request('desktop/keychain/allow'))
