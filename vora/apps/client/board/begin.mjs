/** The task that the words in a conversation's composer begin once they are sent. Kept with the draft, so it is still known after a restart. */
const known = new Map()
const keyOf = chatId => 'begins:' + chatId

/** @returns {{ taskId: string, title: string, text: string } | null} `text` is what was written for the user. */
export function beginsOf(chatId) {
  if (!chatId) return null
  if (!known.has(chatId)) {
    let kept
    try { kept = JSON.parse(localStorage.getItem(keyOf(chatId))) } catch { kept = null /* SyntaxError: nothing usable is kept. */ }
    known.set(chatId, kept)
  }
  return known.get(chatId)
}

export function setBegins(chatId, begins) {
  known.set(chatId, begins)
  if (begins) localStorage.setItem(keyOf(chatId), JSON.stringify(begins))
  else localStorage.removeItem(keyOf(chatId))
}

/** The composer's words with a task written into it: what the user had typed stays, the words of another task that was not begun go. */
export function withTask(typed, before, text) {
  const own = before && typed.startsWith(before.text) ? typed.slice(before.text.length).trim() : typed.trim()
  return own ? own + '\n\n' + text : text
}

/** Writes a task that has not begun into the composer of its conversation. Sending it begins the task. */
export async function writeTask({ id, title }, chatId, text) {
  const before = beginsOf(chatId)
  if (before?.taskId === id) return
  const draft = await window.vora.request('draft/get', { chatId })
  await window.vora.request('draft/save', { chatId, text: withTask(draft.text, before, text), revision: draft.revision })
  setBegins(chatId, { taskId: id, title, text })
  window.dispatchEvent(new CustomEvent('vora:draft', { detail: chatId }))
}
