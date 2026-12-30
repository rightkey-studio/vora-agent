/** What is chosen so far for each question that waits, one for every place its card stands in: a group and the conversation of the work. Phones go by the same rules (vora-mobile). */
import { useEffect, useSyncExternalStore } from 'react'

/** `picked`, `own` and `skipped` are by question id; `sent` says the answer is on its way or has arrived. */
export const FRESH = Object.freeze({ at: 0, picked: {}, own: {}, skipped: {}, sent: false })

const BEST = /\s*[(（](?:recommended|推荐)[)）]\s*$/iu
/** Whether an engine marked the option as the one it would take. */
export const isBest = label => BEST.test(label)
/** The words of an option without that mark. An answer always repeats the label as the engine wrote it. */
export const plain = label => label.replace(BEST, '')
export const letter = index => String.fromCharCode(65 + index)

/** @returns {string[]} What the user says to a question: the options chosen and words of their own. */
export const saidOf = (draft, { id }) => [...draft.picked[id] ?? [], ...draft.own[id]?.trim() ? [draft.own[id].trim()] : []]
export const isSettled = (draft, question) => Boolean(draft.skipped[question.id] || saidOf(draft, question).length)

/** @returns {number | undefined} The question to go on with after the one at `at`: the next that is open, from the start again at the end. */
export const nextOpen = (draft, questions, at) => questions.map((_, step) => (at + 1 + step) % questions.length).find(index => index !== at && !isSettled(draft, questions[index]))

/** @returns {object} The draft after an option was pressed. Of a single choice it takes the place of any other answer. */
export function withPick(draft, { id, multiSelect }, label) {
  const { picked, own, skipped } = draft, had = picked[id] ?? []
  return { ...draft, picked: { ...picked, [id]: !multiSelect ? [label] : had.includes(label) ? had.filter(row => row !== label) : [...had, label] }, skipped: { ...skipped, [id]: false }, ...!multiSelect && { own: { ...own, [id]: '' } } }
}
export function withWords(draft, { id, multiSelect }, text) {
  const { picked, own, skipped } = draft
  return { ...draft, own: { ...own, [id]: text }, skipped: { ...skipped, [id]: false }, ...!multiSelect && text.trim() && { picked: { ...picked, [id]: [] } } }
}
export const withSkip = (draft, { id }) => ({ ...draft, skipped: { ...draft.skipped, [id]: true } })

/** @returns {{ answers: object[] }} As `partners/respond` takes them: one for each question, with nothing chosen for one that was skipped. */
export const answerOf = (draft, questions) => ({ answers: questions.map(({ id }) => ({ id, selected: draft.picked[id] ?? [], ...draft.own[id]?.trim() && { custom: draft.own[id].trim() } })) })

/** @returns {object[]} The questions, each with what was answered as `said`: the words, none for one that was skipped. */
export const repliesTo = (questions, answer) => questions.map(question => {
  const { selected = [], custom } = answer?.answers.find(row => row.id === question.id) ?? {}
  return { ...question, said: [...selected.map(plain), ...custom?.trim() ? [custom.trim()] : []] }
})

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
