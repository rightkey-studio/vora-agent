/** The models that work with speech on this computer, which the Host keeps, and what the user recognizes voice input with. */
import { useSyncExternalStore } from 'react'

const CHOSEN = 'vora.recognizer'
/** @returns {'local' | 'moss'} */
export const chosenRecognizer = () => localStorage.getItem(CHOSEN) === 'moss' ? 'moss' : 'local'
/** @param {'local' | 'moss'} id */
export const chooseRecognizer = id => localStorage.setItem(CHOSEN, id)

/**
 * @param {string} operation Asks the Host how the model stands; with `/download` and `/remove` it changes that.
 * @param {string} type The event that tells of every change.
 */
function createModelStore(operation, type) {
  const listeners = new Set()
  let state = { asking: false, model: null, failed: false }, following = false
  const set = patch => { state = { ...state, ...patch }; listeners.forEach(notify => notify()) }
  const subscribe = notify => { listeners.add(notify); return () => listeners.delete(notify) }
  async function request(change = '', payload = {}) {
    try {
      const model = await window.vora.request(operation + change, payload)
      set({ model, failed: false })
      return model
    } catch (error) {
      set({ failed: true })
      throw error
    }
  }
  return {
    /** @returns {{ asking: boolean, model: import('../../../packages/client-api/voice.d.mts').SpeechModel | null, failed: boolean }} `model` is null until it was read; `failed` when the last request about it did not get through. */
    use: () => useSyncExternalStore(subscribe, () => state),
    /** @param {boolean} asking Whether the dialog that downloads the model is open. */
    ask: (asking = true) => set({ asking }),
    /** Reads how it stands and hears of every change from then on. */
    read() {
      if (!following) {
        following = true
        window.vora.subscribe(event => {
          if (event.type === type) set({ model: event.model, failed: false })
          // A Host that was started again tells how far it goes on from.
          if (event.type === 'host.status' && event.state === 'ready') void request().catch(() => {})
        })
      }
      return request()
    },
    /** @param {{ first?: boolean }} [options] `first` puts it before the other model: the user waits for it. */
    download: ({ first = false } = {}) => request('/download', first ? { first } : {}).catch(() => {}),
    /** Also ends a download under way and drops what it brought. */
    remove: () => request('/remove').catch(() => {}),
  }
}

/** What voice input is recognized with. */
export const recognizer = createModelStore('voice/model', 'voice.model')
/** What says the partners' voice messages. */
export const speech = createModelStore('voice/speech', 'voice.speech')
