// The tasks of the board in the partner database (docs/dsh-plugin/task-board.md).
// No row says where a task stands: that follows from the sessions and the
// groups' work. What is written here is what nothing else can tell: who gave it
// to whom, what it was to come to, that it was handed in, sent back or closed.
//
// "Task" is the board's word here. The registry's `tasks` are conversations.
import { randomUUID } from 'node:crypto'
import { PartnerError } from '../partners/errors.js'
import { GOAL_MAX, RETURNS_MAX, TITLE_MAX } from './limits.js'

const cut = (text, max) => [...text].slice(0, max).join('')
const oneLine = text => String(text ?? '').replace(/\s+/g, ' ').trim()

const toTask = row => ({
  id: row.id, parentId: row.parent_id, kind: row.kind, title: row.title, goal: row.goal, steps: row.steps,
  ownerKind: row.owner_kind, ownerId: row.owner_id, ownerName: row.owner_name, assignedBy: row.assigned_by, raisedBy: row.raised_by,
  projectId: row.project_id, groupId: row.group_id, sessionId: row.session_id, dueAt: row.due_at, source: row.source_json === null ? null : JSON.parse(row.source_json),
  candidate: row.candidate === 1, position: row.position, returns: row.returns, deliveredAt: row.delivered_at, result: row.result_json === null ? null : JSON.parse(row.result_json),
  closed: row.closed, closedAt: row.closed_at, createdAt: row.created_at, updatedAt: row.updated_at,
})

/**
 * @typedef {ReturnType<typeof toTask>} BoardRow - `assignedBy` and `raisedBy` are partners, null being the user; `closed` is null, `done` or `dropped`.
 */

export class BoardStore {
  /** @param {import('../partners/registry.js').PartnerRegistry} registry - its database and clock are used. */
  constructor(registry) {
    this.registry = registry
    this.db = registry.db
  }

  now() { return this.registry.now() }

  /** @returns {BoardRow | null} */
  find(id) {
    const row = typeof id === 'string' && this.db.one('SELECT * FROM board_tasks WHERE id = ?', id)
    return row ? toTask(row) : null
  }

  /** @returns {BoardRow} */
  get(id) {
    const task = this.find(id)
    if (!task) throw new PartnerError('not-found', '没有这件任务')
    return task
  }

  /**
   * A new task, in front of those that wait.
   * @param {{ parentId?: string | null, kind?: 'task' | 'bug', title: string, goal?: string, ownerId?: string | null, assignedBy?: string | null,
   *   raisedBy?: string | null, projectId?: string | null, groupId?: string | null, sessionId?: string | null }} task - `ownerId`: a partner.
   * @returns {BoardRow}
   */
  add({ parentId = null, kind = 'task', title, goal = '', ownerId = null, assignedBy = null, raisedBy = assignedBy, projectId = null, groupId = null, sessionId = null }) {
    const [id, now] = [randomUUID(), this.now()]
    const name = cut(oneLine(title), TITLE_MAX)
    if (!name) throw new PartnerError('invalid-task', '任务要有标题')
    const { first } = this.db.one('SELECT COALESCE(MIN(position), 0) AS first FROM board_tasks WHERE parent_id IS ?', parentId)
    this.db.run(`INSERT INTO board_tasks (id, parent_id, kind, title, goal, owner_kind, owner_id, assigned_by, raised_by, project_id, group_id, session_id, position, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, parentId, kind, name, cut(String(goal).trim(), GOAL_MAX), ownerId && 'partner', ownerId, assignedBy, raisedBy, projectId, groupId, sessionId, first - 1, now, now)
    return this.get(id)
  }

  /** The task a group was opened for, closed or not. */
  ofGroup(groupId) {
    const row = this.db.one('SELECT * FROM board_tasks WHERE group_id = ?', groupId)
    return row ? toTask(row) : null
  }

  /** How many parts a task has and how many of them are done; what was dropped or is only a thought does not count. */
  progress(taskId) {
    const { done, total } = this.db.one("SELECT COALESCE(SUM(closed = 'done'), 0) AS done, COUNT(*) AS total FROM board_tasks WHERE parent_id = ? AND candidate = 0 AND closed IS NOT 'dropped'", taskId)
    return { done: Number(done), total: Number(total) }
  }

  /** The open tasks a partner leads with a group of their own, the newest first; of one session when it is named. */
  led(partnerId, sessionId = null) {
    return this.db.all('SELECT * FROM board_tasks WHERE owner_id = ? AND group_id IS NOT NULL AND closed IS NULL AND (? IS NULL OR session_id = ?) ORDER BY created_at DESC, rowid DESC', partnerId, sessionId, sessionId).map(toTask)
  }

  // ── what its work tells ──

  /** The session its owner works on it in. */
  inSession(id, sessionId) {
    this.db.run('UPDATE board_tasks SET session_id = ?, updated_at = ? WHERE id = ?', sessionId, this.now(), id)
  }

  /** Its owner handed it in. What it gave itself is done with that. */
  delivered(id, result) {
    this.db.run('UPDATE board_tasks SET delivered_at = ?1, result_json = ?2, updated_at = ?1 WHERE id = ?3 AND closed IS NULL', this.now(), JSON.stringify({ text: result?.text ?? '', ...(result?.files?.length ? { files: result.files } : {}) }), id)
    const task = this.find(id)
    if (task?.assignedBy && task.assignedBy === task.ownerId) this.close(id)
  }

  /**
   * Whoever gave it out, or found the fault, says it is not done. One that was closed is open again.
   * @param {string} id
   * @param {{ counts: boolean }} by - `counts`: a partner sent it back. Once the user has a say the count begins again.
   * @returns {{ returns: number, over: boolean }} `over`: it came back as often as it may, and the user is to say whether to go on.
   */
  sendBack(id, { counts }) {
    const returns = counts ? Math.min(this.get(id).returns + 1, RETURNS_MAX) : 0
    this.db.run('UPDATE board_tasks SET returns = ?, delivered_at = NULL, closed = NULL, closed_at = NULL, updated_at = ? WHERE id = ?', returns, this.now(), id)
    return { returns, over: returns >= RETURNS_MAX }
  }

  close(id, end = 'done') {
    const now = this.now()
    this.db.run('UPDATE board_tasks SET closed = ?, closed_at = ?, updated_at = ? WHERE id = ? AND closed IS NULL', end, now, now, id)
  }

  /** The parts of a task that came back as often as they may. */
  stuck(parentId) {
    return this.db.all('SELECT * FROM board_tasks WHERE parent_id = ? AND closed IS NULL AND returns >= ? ORDER BY created_at, rowid', parentId, RETURNS_MAX).map(toTask)
  }
}
