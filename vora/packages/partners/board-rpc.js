import { PartnerError } from './core/partners/errors.js'
import { fields, flag, text } from './rpc-fields.js'

// The board's Connection RPC endpoints: what the user sees of the tasks, and what
// only the user does to them. A client reads the board with `board/list` and
// follows it by long polling `board/events`, as it does a chat.
export const BOARD_ENDPOINTS = ['board/list', 'board/events', 'board/add', 'board/update', 'board/move', 'board/open', 'board/start', 'board/accept', 'board/return', 'board/carry-on', 'board/drop', 'board/reopen', 'board/delete', 'board/plan/start', 'board/plan/dismiss']

const optionalId = (value, label) => (value === null ? null : text(value, label))
const dueAt = value => {
  if (value !== null && (!Number.isSafeInteger(value) || value <= 0)) throw new PartnerError('bad-request', '截止时间无效')
  return value
}
function owner(value) {
  if (value === null) return null
  const { kind, id } = fields('owner', value, ['kind'], ['id', 'name'])
  if (kind === 'user') return { kind }
  if (kind !== 'partner') throw new PartnerError('bad-request', '负责人无效')
  return { kind, id: text(id, '伙伴编号') }
}

/**
 * @param {{ board: import('./core/board/board.js').TaskBoard }} partners
 * @returns {Record<string, (payload: object, signal?: AbortSignal) => unknown>} by endpoint.
 */
export function boardHandlers({ board }) {
  const taskOf = (endpoint, payload, required = [], optional = []) => {
    const given = fields(endpoint, payload, ['taskId', ...required], optional)
    return { ...given, taskId: text(given.taskId, 'taskId ') }
  }
  // Those that take a task and nothing else.
  const plain = (name, run) => ({ [`board/${name}`]: payload => run(taskOf(`board/${name}`, payload).taskId) })
  return {
    // The cursor is read with the tasks, in the same tick, so no event falls between the two.
    'board/list': payload => {
      fields('board/list', payload, [])
      const tasks = board.list()
      return { tasks, cursor: board.watch().cursor }
    },
    'board/events': (payload, signal) => board.wait(fields('board/events', payload, ['cursor']).cursor, signal),
    'board/add': payload => {
      const { title, projectId = null, dueAt: due = null } = fields('board/add', payload, ['title'], ['projectId', 'dueAt'])
      return board.add({ title: text(title, '标题'), projectId: optionalId(projectId, 'projectId '), dueAt: dueAt(due) })
    },
    'board/update': payload => {
      const { taskId, ...given } = taskOf('board/update', payload, [], ['title', 'goal', 'owner', 'projectId', 'dueAt'])
      if (given.title !== undefined) text(given.title, '标题')
      if (given.goal !== undefined && typeof given.goal !== 'string') throw new PartnerError('bad-request', '完成标准必须是文字')
      return board.update(taskId, {
        ...given, ...(given.owner !== undefined && { owner: owner(given.owner) }),
        ...(given.projectId !== undefined && { projectId: optionalId(given.projectId, 'projectId ') }), ...(given.dueAt !== undefined && { dueAt: dueAt(given.dueAt) }),
      })
    },
    'board/move': payload => {
      const { taskId, beforeId } = taskOf('board/move', payload, ['beforeId'])
      return board.move(taskId, optionalId(beforeId, 'beforeId '))
    },
    ...plain('open', id => board.open(id)),
    ...plain('start', id => board.start(id)),
    ...plain('accept', id => board.accept(id)),
    'board/return': payload => {
      const { taskId, text: words } = taskOf('board/return', payload, ['text'])
      return board.return(taskId, text(words, '哪里不对'))
    },
    ...plain('carry-on', id => board.carryOn(id)),
    ...plain('drop', id => board.drop(id)),
    ...plain('reopen', id => board.reopen(id)),
    ...plain('delete', async id => {
      await board.delete(id)
      return {}
    }),
    'board/plan/start': payload => {
      const { planId, rows } = fields('board/plan/start', payload, ['planId', 'rows'])
      if (!Array.isArray(rows)) throw new PartnerError('bad-request', 'rows 必须是数组')
      return board.plans.start(text(planId, 'planId '), rows.map(row => {
        const line = fields('board/plan/start', row, ['id', 'on', 'owner'])
        return { id: text(line.id, 'id '), on: flag(line.on, 'on '), owner: owner(line.owner) }
      }))
    },
    'board/plan/dismiss': payload => {
      board.plans.dismiss(text(fields('board/plan/dismiss', payload, ['planId']).planId, 'planId '))
      return {}
    },
  }
}
