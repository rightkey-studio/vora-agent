/** Tells the desktop which chats are on the page, so the companion stays quiet about the one the user is in. */
import { useEffect } from 'react'

const shown = new Map()
let told = null

function tell() {
  const chatIds = [...new Set(shown.values())], now = JSON.stringify(chatIds)
  if (now === told) return
  told = now
  window.vora.request('desktop/companion/sight', { chatIds }).catch(error => console.error('companion: what is in sight was not told', error.code))
}

/**
 * @param {string | null} chatId
 * @param {boolean} visible Whether the user sees it here; the same chat may be shown in another place as well.
 */
export function useSight(chatId, visible) {
  useEffect(() => {
    const place = {}
    if (chatId && visible) shown.set(place, chatId)
    tell()
    return () => {
      shown.delete(place)
      // The next chat of this place comes in the same turn.
      queueMicrotask(tell)
    }
  }, [chatId, visible])
}
