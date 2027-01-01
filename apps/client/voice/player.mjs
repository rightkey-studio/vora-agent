/** The one sound that plays at a time: a voice message or the sample of a voice, wherever it was started. */
import { useSyncExternalStore } from 'react'
import { sole } from '../../../packages/ui/sole.mjs'
import { calls, onLine } from '../call/store.mjs'

const IDLE = Object.freeze({ playing: false, at: 0 })
const listeners = new Set()
// `turn` tells apart two presses on the same one: the first may still be reading its sound.
// `from` is where the sound begins, in seconds: it can be moved before the sound is there.
let state = { owner: null, ...IDLE }, sound = null, blob = null, turn = 0, from = 0
const set = next => { state = next; listeners.forEach(notify => notify()) }

/** Stops what plays, or `owner` alone; it starts from its beginning the next time. */
export function hush(owner = state.owner) {
  if (owner !== state.owner) return
  turn++
  sound?.pause()
  if (blob) URL.revokeObjectURL(blob)
  sound = blob = null
  if (state.owner !== null) set({ owner: null, ...IDLE })
}
// In a call only the partner on the line is heard.
calls.subscribe(() => { if (onLine(calls.getSnapshot())) hush() })

/**
 * Plays, pauses or goes on.
 * @param {string} owner Names the sound.
 * @param {() => Promise<string | { audio: Uint8Array, mediaType: string }>} load Answers an address or the sound itself.
 * @returns {Promise<void>} Rejects with a code of reasons.mjs when it cannot be heard.
 */
export async function toggle(owner, load) {
  if (state.owner !== owner) return begin(owner, load, { at: 0, seconds: 0 })
  if (!state.playing) return sound?.play()
  return sound ? sound.pause() : hush()
}

/**
 * Goes to a place in the sound. One that plays or is paused stays so; any other begins there.
 * @param {string} owner As in `toggle`, like `load`.
 * @param {() => Promise<string | { audio: Uint8Array, mediaType: string }>} load
 * @param {{ at: number, seconds: number }} place How far, from 0 to 1, and how long the whole sound is.
 * @returns {Promise<void>} Rejects as `toggle` does.
 */
export async function seek(owner, load, place) {
  if (state.owner !== owner) return begin(owner, load, place)
  from = place.at * place.seconds
  if (sound) sound.currentTime = from
  set({ ...state, at: place.at })
}

async function begin(owner, load, { at, seconds }) {
  if (onLine(calls.getSnapshot())) throw Object.assign(new Error('player: a call is on the line'), { code: 'voice-on-call' })
  hush()
  const mine = turn
  from = at * seconds
  set({ owner, playing: true, at })
  try {
    const source = await load()
    if (turn !== mine) return
    const address = typeof source === 'string' ? source : blob = URL.createObjectURL(new Blob([source.audio], { type: source.mediaType }))
    const own = sound = new Audio(address), live = act => () => { if (sound === own) act() }
    own.currentTime = from
    own.ontimeupdate = live(() => set({ ...state, at: own.duration ? own.currentTime / own.duration : 0 }))
    own.onplay = live(() => { sole(own); set({ ...state, playing: true }) })
    own.onpause = live(() => set({ ...state, playing: false }))
    own.onended = live(() => hush())
    await own.play()
  } catch (error) {
    // Another sound began meanwhile, or this one was stopped.
    if (turn !== mine || error.name === 'AbortError') return
    hush()
    throw error.code && typeof error.code === 'string' ? error : Object.assign(new Error('player: ' + error.message), { code: 'voice-sound' })
  }
}

/** What plays, for those who follow it outside of React. */
export const player = { subscribe(notify) { listeners.add(notify); return () => listeners.delete(notify) }, getSnapshot: () => state }

// Once it is heard it counts as such everywhere.
const message = (chatId, id) => async () => {
  const sound = await window.vora.request('voice/message/audio', { chatId, id })
  window.vora.request('voice/message/heard', { chatId, id }).catch(() => { /* It shows as not played once more. */ })
  return sound
}

/** Plays, pauses or goes on with a voice message. @returns {Promise<void>} Rejects as `toggle` does. */
export const playMessage = (chatId, id) => toggle(id, message(chatId, id))

/** Goes to a place in a voice message, as `seek` does. @returns {Promise<void>} Rejects as `toggle` does. */
export const seekMessage = (chatId, id, place) => seek(id, message(chatId, id), place)

/** @param {string} owner @returns {{ playing: boolean, at: number }} Whether this sound plays, and how far it is, from 0 to 1. */
export const usePlaying = owner => useSyncExternalStore(player.subscribe, () => state.owner === owner ? state : IDLE)
