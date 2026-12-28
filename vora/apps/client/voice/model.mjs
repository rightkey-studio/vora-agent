/** What voice input is recognized with: the user's choice on this computer, and the model the recognizer here needs, which the Host keeps. */
import { useSyncExternalStore } from 'react'

const CHOSEN = 'vora.recognizer'
/** @returns {'local' | 'moss'} */
export const chosenRecognizer = () => localStorage.getItem(CHOSEN) === 'moss' ? 'moss' : 'local'
/** @param {'local' | 'moss'} id */
export const chooseRecognizer = id => localStorage.setItem(CHOSEN, id)

const listeners = new Set()
let state = { asking: false, model: null, failed: false }, following = false
const set = patch => { state = { ...state, ...patch }; listeners.forEach(notify => notify()) }
/** @returns {{ asking: boolean, model: import('../../../packages/client-api/voice.d.mts').SpeechModel | null, failed: boolean }} `model` is null until it was read; `failed` when the last request about it did not get through. */
export const useModelState = () => useSyncExternalStore(notify => { listeners.add(notify); return () => listeners.delete(notify) }, () => state)

/** @param {boolean} asking Whether the dialog that downloads the model is open. */
export const askForModel = (asking = true) => set({ asking })

async function request(operation) {
  try {
    const model = await window.vora.request(operation, {})
    set({ model, failed: false })
    return model
  } catch (error) {
    set({ failed: true })
    throw error
  }
}
/** Reads how it stands and hears of every change from then on. */
export function readModel() {
  if (!following) {
    following = true
    window.vora.subscribe(event => {
      if (event.type === 'voice.model') set({ model: event.model, failed: false })
      // A Host that was started again has no download under way.
      if (event.type === 'host.status' && event.state === 'ready') void request('voice/model').catch(() => {})
    })
  }
  return request('voice/model')
}
export const downloadModel = () => request('voice/model/download').catch(() => {})
/** Also ends a download under way and drops what it brought. */
export const removeModel = () => request('voice/model/remove').catch(() => {})
