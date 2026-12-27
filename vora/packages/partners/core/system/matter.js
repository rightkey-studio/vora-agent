// What the system abilities have in common of the matter they are used for: what the user said of it, and names as people write them.
import { SAID_MAX, SAID_WINDOW } from '../board/limits.js'
import { messageText } from '../engine/quick.js'

export const packed = text => text.replace(/\s+/g, '')
export const alike = text => packed(text).toLowerCase()
export const named = rows => rows.map(row => `「${row.name}」`).join('、')

/**
 * The user's own messages of a matter, word for word: those the quotes are found in, else the last one. A quote the user never said brings nothing.
 * @param {import('../partners/registry.js').PartnerRegistry} registry
 * @param {string} sessionId
 * @param {string[]} quotes
 * @returns {{ id: string, text: string }[]}
 */
export function saidOf(registry, sessionId, quotes) {
  const spoken = registry.wordsOfUser(sessionId, SAID_WINDOW).map(message => ({ id: message.id, text: messageText(message.content) })).filter(row => row.text.trim())
  const wanted = quotes.map(packed).filter(Boolean)
  const found = spoken.filter(row => wanted.some(quote => packed(row.text).includes(quote) && (quote.length >= 4 || packed(row.text) === quote)))
  return found.length ? found.slice(-SAID_MAX) : spoken.slice(-1)
}
