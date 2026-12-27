/** The scheduled tasks of the window: one list, shown beside a conversation, on a page of its own, and told of in the conversations. */
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { ApiError } from '../../../packages/client-api/index.mjs'
import { follow } from '../follow.mjs'
import { fromDsh, toDsh } from './words.mjs'

const DSH_MS = 6000
const request = (op, payload = {}) => window.vora.request(op, payload).catch(error => { throw new ApiError(error.code) })
const listeners = new Set()
let following = null
// `open` is the task whose details show, `beside` the conversation whose tasks stand next to it now.
let state = { tasks: new Map(), dsh: [], titles: new Map(), ready: false, failed: false, open: null, beside: null }

function set(change) {
  state = { ...state, ...change }
  for (const listener of listeners) listener()
}
function subscribe(listener) {
  listeners.add(listener)
  following ??= follow({
    request, name: 'schedules', fail: () => set({ failed: true }),
    load({ tasks }) {
      set({ tasks: new Map(tasks.map(task => [task.id, task])), ready: true, failed: false })
      void readDsh()
    },
    take(events) {
      const tasks = new Map(state.tasks)
      for (const event of events) event.type === 'task' ? tasks.set(event.task.id, event.task) : tasks.delete(event.taskId)
      set({ tasks })
    },
  })
  return () => {
    listeners.delete(listener)
    if (listeners.size) return
    following()
    following = null
  }
}

// Those DSH keeps tell nothing of themselves, so they are read again while somebody looks.
async function readDsh() {
  let read
  try { read = await request('automation/list') } catch { return /* DSH is not there, or not yet: what was read stays. */ }
  const { items, chats } = read
  if (JSON.stringify(items) !== JSON.stringify(state.dsh)) set({ dsh: items, titles: new Map(chats.map(({ id, title }) => [id, title])) })
}

/**
 * @param {(chatId: string) => boolean} [isPartner] Tells a partner's own chat from another conversation, for the tasks DSH keeps.
 * @returns {{ tasks: object[], ready: boolean, failed: boolean, open: string | null, beside: string | null }}
 */
export function useSchedules(isPartner = no) {
  const kept = useSyncExternalStore(subscribe, () => state)
  const tasks = useMemo(() => [...kept.tasks.values(), ...kept.dsh.flatMap(row => fromDsh(row, isPartner, kept.titles) ?? [])], [kept.tasks, kept.dsh, kept.titles, isPartner])
  return { ...kept, tasks }
}
const no = () => false

/** Keeps what DSH has up to date while a list shows it. */
export function useDshTasks(visible) {
  useEffect(() => {
    if (!visible) return
    void readDsh()
    const timer = setInterval(readDsh, DSH_MS)
    return () => clearInterval(timer)
  }, [visible])
}

const version = ({ id, updatedAt }) => ({ id, expectedUpdatedAt: updatedAt ?? null })
async function change(op, task, more) {
  const answer = await request('schedules/' + op, { taskId: task.id, ...more })
  // Told at once; the feed says the same a moment later.
  if (answer?.id) set({ tasks: new Map(state.tasks).set(answer.id, answer) })
  return answer
}
async function changeDsh(op, payload) {
  try { return await request('automation/' + op, payload) } finally { await readDsh() }
}

export const schedules = {
  set,
  turn: (task, on) => task.dsh ? changeDsh('edit', { ...version(task.dsh), patch: { active: on } }) : change('update', task, { on }),
  retime: (task, rule) => task.dsh ? changeDsh('edit', { ...version(task.dsh), patch: { timing: toDsh(rule), ...(task.nextAt === null && { active: true }) } }) : change('update', task, { rule }),
  remove: task => task.dsh ? changeDsh('delete', version(task.dsh)) : change('delete', task),
  restore: task => change('restore', task),
  /** @returns {Promise<{ chatId: string | null, messageId?: string }>} Where it is done. */
  run: task => task.dsh ? changeDsh('run', { id: task.dsh.id }).then(() => ({ chatId: task.chatId })) : change('run', task),
}

const written = new Map()
/** Puts words into the composer of a conversation, before what the user goes on to say; what was typed there stays. */
export async function writeWords(chatId, words) {
  const draft = await request('draft/get', { chatId })
  const before = written.get(chatId), typed = draft.text === before ? '' : draft.text.trimEnd()
  const text = typed && typed !== words.trimEnd() ? typed + '\n' + words : words
  written.set(chatId, text)
  if (draft.text !== text) await request('draft/save', { chatId, text, revision: draft.revision })
  window.dispatchEvent(new CustomEvent('vora:draft', { detail: chatId }))
}
