/** What the board shows and what may be done to a task, apart from how it is read. The Host says in which column a task stands (docs/dsh-plugin/task-board.md). */

import { plain } from '../groups/state.mjs'

export const COLUMNS = ['confirm', 'doing', 'todo', 'done']
/** How many of `todo` and `done` stand there at first. */
export const SHORT = 5

/** Whether the user does it: it is ticked, not started. */
export const isMine = task => task.owner?.kind === 'user'

/** @param {Map<string, object>} tasks @param {object} event One of `board/events`. */
export function applyEvent(tasks, event) {
  const next = new Map(tasks)
  if (event.type === 'task') next.set(event.task.id, event.task)
  else if (event.type === 'removed') next.delete(event.taskId)
  else return tasks
  return next
}

const ahead = (a, b) => a.position - b.position || a.createdAt - b.createdAt
const later = (a, b) => (b.closedAt ?? b.updatedAt) - (a.closedAt ?? a.updatedAt)

/** Every task a task stands among, on show or not, first to last. */
export const orderOf = (tasks, { column, parentId }) => [...tasks.values()].filter(row => row.column === column && row.parentId === parentId).sort(ahead)

/** The parts of a task in the order they were made. */
export const partsOf = (tasks, id) => [...tasks.values()].filter(task => task.parentId === id).sort((a, b) => a.createdAt - b.createdAt)

const wordsOf = (task, nameOf) => [task.title, task.owner?.name, ...task.crew.map(nameOf), task.kind === 'bug' && 'bug'].filter(Boolean).join('\n').toLocaleLowerCase()

/**
 * The cards of each column, first to last. A task inside another stands in that one's card, or on its own when that one is not there.
 * @param {Map<string, object>} tasks
 * @param {{ projectId?: string | null, query?: string, nameOf?: (id: string) => string }} [filter] `query` finds titles, bugs and, by `nameOf`, whoever is at work.
 * @returns {Record<string, { task: object, parts: object[], within: boolean }[]>} `within`: only a part of it was found.
 */
export function columnsOf(tasks, { projectId = null, query = '', nameOf = () => '' } = {}) {
  const words = query.trim().toLocaleLowerCase()
  const columns = Object.fromEntries(COLUMNS.map(id => [id, []]))
  for (const task of tasks.values()) {
    if (task.parentId && tasks.has(task.parentId) || projectId && task.projectId !== projectId) continue
    const parts = partsOf(tasks, task.id), found = !words || wordsOf(task, nameOf).includes(words), within = !found && parts.some(part => wordsOf(part, nameOf).includes(words))
    if (found || within) columns[task.column].push({ task, parts, within })
  }
  for (const [id, rows] of Object.entries(columns)) rows.sort((a, b) => (id === 'done' ? later : ahead)(a.task, b.task))
  return columns
}

/** Whether what came back is this task itself, to be looked at. One whose part came back is not settled in its place. */
const toLookAt = task => task.column === 'confirm' && task.ask?.kind === 'review' && task.ask.taskId === task.id

/** What the user may do with a task: `start`, `finish` one of their own, `accept`, `assign`, `goal`, `drop`, `reopen` or `delete`. */
export function actionsOf(task) {
  const { column } = task
  if (column === 'done') return ['reopen', 'delete']
  return [
    ...(column === 'todo' && !isMine(task) ? ['start'] : []), ...(isMine(task) || column === 'todo' && !task.owner ? ['finish'] : []), ...(toLookAt(task) ? ['accept'] : []),
    ...(column === 'todo' ? ['assign'] : []), ...(task.children || task.groupId ? ['goal'] : []), 'drop',
  ]
}

/** What dropping a card in another column does: starting it, accepting it, or for the user's own, finishing it. Every other column follows from the work alone. */
export function moveOf(task, column) {
  const move = { doing: 'start', done: actionsOf(task).includes('finish') ? 'finish' : 'accept' }[column]
  return column !== task.column && move && actionsOf(task).includes(move) ? move : null
}

/** Where a card may be put down. What is done stands in the order it was finished. */
export const allowedFor = task => COLUMNS.filter(column => column === task.column ? column !== 'done' : moveOf(task, column))

/**
 * The task before which one is put, null for the end.
 * @param {object[]} all Every task of the column in its order, whether it is on show or not.
 * @param {string[]} shown Those on show.
 * @param {string | null} before The one on show it was dropped above; null below them all.
 */
export function placeBefore(all, shown, id, before) {
  if (before) return before
  const rest = all.filter(task => task.id !== id), last = shown.findLast(other => other !== id)
  return rest[rest.findIndex(task => task.id === last) + 1]?.id ?? null
}

/** A task as it will stand once the Host has done what was asked, so its card goes there at once. */
export function guess(tasks, id, change) {
  const task = tasks.get(id)
  if (!task) return tasks
  const next = new Map(tasks)
  if ('before' in change) {
    const column = orderOf(tasks, task).filter(row => row.id !== id)
    const at = column.findIndex(row => row.id === change.before), [above, below] = at < 0 ? [column.at(-1)] : [column[at - 1], column[at]]
    const position = above && below ? (above.position + below.position) / 2 : above ? above.position + 1 : below ? below.position - 1 : task.position
    return next.set(id, { ...task, position })
  }
  return next.set(id, { ...task, ...change, now: null, ask: null })
}

/** The line under a title: how it stands now, in the words of `t`. `nameOf` names a partner; `ago` and `due` write a time. */
export function lineOf(task, t, { nameOf, ago, due }) {
  if (task.column === 'done') return task.dropped ? t.dropped : ago(task.closedAt)
  if (task.column === 'confirm') {
    const { kind, text, taskId, title, returns } = task.ask ?? {}
    if (!kind) return ''
    return [kind === 'returns' ? t.asks.returns(returns) : t.asks[kind], taskId === task.id ? plain(text ?? '') : title].filter(Boolean).join(t.colon)
  }
  if (task.column === 'doing') {
    const { kind, text, partnerId, done, total } = task.now ?? { kind: 'working' }
    const name = partnerId && nameOf(partnerId)
    const say = kind === 'working' ? plain(text ?? '') || t.now.working : kind === 'returned' ? t.now.returned(task.returns) : ['waiting', 'reviewing'].includes(kind) ? t.now[kind](name) : t.now[kind]
    return say + (total ? ` ${done}/${total}` : '')
  }
  return [isMine(task) ? '' : task.owner?.name, task.dueAt && due(task.dueAt)].filter(Boolean).join(' · ')
}

/** The faces of a card: who leads it, then those at work on it. */
export const facesOf = task => [...new Set([task.owner?.kind === 'partner' ? task.owner.id : null, ...task.crew])].filter(Boolean).slice(0, 3)

/** The conversation a task is seen in, as the shell knows it. */
export const chatOf = ({ kind, groupId, chatId }) => kind === 'group' ? 'group:' + groupId : chatId

/** The rows of a plan as the Host takes them. */
export const beginOf = rows => rows.map(({ id, on, owner }) => ({ id, on, owner: owner?.kind === 'partner' ? { kind: 'partner', id: owner.id } : owner && { kind: owner.kind } }))
