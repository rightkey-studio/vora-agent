/** What is chosen so far for each question that waits, one for every place its card stands in: a group and the conversation of the work. */
import { useEffect, useSyncExternalStore } from 'react'

/** `picked`, `own` and `skipped` are by question id; `sent` says the answer is on its way or has arrived. */
export const FRESH = Object.freeze({ at: 0, picked: {}, own: {}, skipped: {}, sent: false })

const drafts = new Map(), standing = new Map(), listeners = new Set()
const subscribe = notify => { listeners.add(notify); return () => listeners.delete(notify) }
const tell = () => listeners.forEach(notify => notify())

export const draftOf = id => drafts.get(id) ?? FRESH
export function keepDraft(id, draft) { drafts.set(id, draft); tell() }

/** The question is over. A card that still shows it keeps what was chosen until it is gone. */
export function endDraft(id) {
  if (standing.has(id)) { if (!draftOf(id).sent) keepDraft(id, { ...draftOf(id), sent: true }) }
  else drafts.delete(id)
}

/** @param {string} id The interaction. */
export function useDraft(id) {
  useEffect(() => {
    standing.set(id, (standing.get(id) ?? 0) + 1)
    return () => {
      const left = standing.get(id) - 1
      if (left) return void standing.set(id, left)
      standing.delete(id)
      if (draftOf(id).sent) drafts.delete(id)
    }
  }, [id])
  return useSyncExternalStore(subscribe, () => draftOf(id))
}
