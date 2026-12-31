/**
 * The cleared screen of a partner's chat. What was said up to there is out of sight on this computer until it is asked for; the Host, the
 * partner's context and the search still have all of it.
 */
import { useSyncExternalStore } from 'react'

const keyOf = id => 'screen:' + id
const watchers = new Set()
const tell = () => { for (const watcher of watchers) watcher() }
const subscribe = watcher => { watchers.add(watcher); return () => watchers.delete(watcher) }

/** @returns {number} The position (`seq`) of the last message out of sight, 0 for none. */
export const screenStart = id => Number(localStorage.getItem(keyOf(id)))
export const useScreenStart = id => useSyncExternalStore(subscribe, () => screenStart(id))

export function clearScreen(id, seq) {
  localStorage.setItem(keyOf(id), seq)
  tell()
}
/** Everything is in sight again. */
export function restoreScreen(id) {
  localStorage.removeItem(keyOf(id))
  tell()
}

/** @returns {object} The chat as the screen shows it; `hidden` says that some of it is out of sight, which counts as earlier messages. */
export const onScreen = (chat, start) => chat?.messages[0]?.seq <= start ? { ...chat, messages: chat.messages.filter(row => row.seq > start), hasMore: true, hidden: true } : chat
