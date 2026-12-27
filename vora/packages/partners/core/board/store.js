// The tasks of the board in the partner database (docs/dsh-plugin/task-board.md).
// No row says where a task stands: that follows from the sessions and the
// groups' work. What is written here is what nothing else can tell: who gave it
// to whom, what it was to come to, that it was handed in, sent back or closed.
//
// "Task" is the board's word here. The registry's `tasks` are conversations.
import { randomUUID } from 'node:crypto'
import { PartnerError } from '../partners/errors.js'
import { GOAL_MAX, RETURNS_MAX, STEPS_MAX, TITLE_MAX } from './limits.js'

const cut = (text, max) => [...text].slice(0, max).join('')
const oneLine = text => String(text ?? '').replace(/\s+/g, ' ').trim()

const titled = title => {
  const name = cut(oneLine(title), TITLE_MAX)
  if (!name) throw new PartnerError('invalid-task', '任务要有标题')
  return name
}
const COLUMNS = { assignedBy: 'assigned_by', projectId: 'project_id', groupId: 'group_id', sessionId: 'session_id', dueAt: 'due_at', parentId: 'parent_id', candidate: 'candidate', position: 'position' }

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

  /** @returns {BoardRow[]} by where they stand among those beside them. */
  all() { return this.db.all('SELECT * FROM board_tasks ORDER BY position, created_at, rowid').map(toTask) }

  /** @returns {BoardRow[]} the parts of a task, thoughts left out, the oldest first. */
  parts(id) { return this.db.all('SELECT * FROM board_tasks WHERE parent_id = ? AND candidate = 0 ORDER BY created_at, rowid', id).map(toTask) }

  /**
   * A new task, in front of those that wait.
   * @param {{ parentId?: string | null, kind?: 'task' | 'bug', title: string, goal?: string, steps?: string, ownerId?: string | null, mine?: boolean, assignedBy?: string | null,
   *   raisedBy?: string | null, projectId?: string | null, groupId?: string | null, sessionId?: string | null, dueAt?: number | null, source?: object | null, candidate?: boolean }} task -
   *   `ownerId`: a partner; `mine`: the user does it; `source`: where it came from, `{ text, links }`; `candidate`: a thought nobody decided on.
   * @returns {BoardRow}
   */
  add({ parentId = null, kind = 'task', title, goal = '', steps = '', ownerId = null, mine = false, assignedBy = null, raisedBy = assignedBy, projectId = null, groupId = null, sessionId = null, dueAt = null, source = null, candidate = false }) {
    const [id, now] = [randomUUID(), this.now()]
    const { first } = this.db.one('SELECT COALESCE(MIN(position), 0) AS first FROM board_tasks WHERE parent_id IS ?', parentId)
    this.db.run(`INSERT INTO board_tasks (id, parent_id, kind, title, goal, steps, owner_kind, owner_id, assigned_by, raised_by, project_id, group_id, session_id, due_at, source_json, candidate, position, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, parentId, kind, titled(title), cut(String(goal).trim(), GOAL_MAX), cut(String(steps).trim(), STEPS_MAX), ownerId ? 'partner' : mine ? 'user' : null, ownerId,
    assignedBy, raisedBy, projectId, groupId, sessionId, dueAt, source && JSON.stringify(source), candidate ? 1 : 0, first - 1, now, now)
    return this.get(id)
  }

  /**
   * Writes what a task says of itself; what is left out stays.
   * @param {string} id
   * @param {{ title?: string, goal?: string, steps?: string, owner?: { kind: 'partner', id: string } | { kind: 'user' } | null, assignedBy?: string | null, projectId?: string | null, groupId?: string,
   *   sessionId?: string | null, dueAt?: number | null, parentId?: string | null, candidate?: boolean, position?: number }} changes
   * @returns {BoardRow}
   */
  update(id, { title, goal, steps, owner, ...changes }) {
    const written = {
      ...(title !== undefined && { title: titled(title) }), ...(goal !== undefined && { goal: cut(goal.trim(), GOAL_MAX) }), ...(steps !== undefined && { steps: cut(steps.trim(), STEPS_MAX) }),
      ...(owner !== undefined && { owner_kind: owner?.kind ?? null, owner_id: owner?.kind === 'partner' ? owner.id : null }),
      ...Object.fromEntries(Object.entries(COLUMNS).filter(([key]) => changes[key] !== undefined).map(([key, column]) => [column, key === 'candidate' ? Number(changes[key]) : changes[key]])),
    }
    // Where it stands among the others says nothing of the task itself.
    if (Object.keys(written).some(column => column !== 'position')) written.updated_at = this.now()
    const columns = Object.keys(written)
    if (columns.length) this.db.run(`UPDATE board_tasks SET ${columns.map(column => `${column} = ?`).join(', ')} WHERE id = ?`, ...Object.values(written), id)
    return this.get(id)
  }

  delete(id) { this.db.run('DELETE FROM board_tasks WHERE id = ?', id) }

  /** A task with this key of its source, closed or not: the same thing sent in twice is one task. */
  ofSource(key) {
    const row = this.db.one("SELECT * FROM board_tasks WHERE json_extract(source_json, '$.key') = ? ORDER BY created_at DESC LIMIT 1", key)
    return row ? toTask(row) : null
  }

  /** @returns {BoardRow[]} the open tasks last worked on in a session, without those a group does; the newest first. */
  ofSession(sessionId) {
    return this.db.all('SELECT * FROM board_tasks WHERE session_id = ? AND group_id IS NULL AND closed IS NULL AND candidate = 0 ORDER BY updated_at DESC, rowid DESC', sessionId).map(toTask)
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
    // A fault somebody else found is for them to look at, whoever took it on.
    if (task?.assignedBy && task.assignedBy === task.ownerId && !(task.kind === 'bug' && task.raisedBy !== task.ownerId)) this.close(id)
  }

  /** What was handed in is no longer how it stands: it is being worked on again. */
  takenBack(id) {
    this.db.run('UPDATE board_tasks SET delivered_at = NULL, updated_at = ? WHERE id = ? AND delivered_at IS NOT NULL AND closed IS NULL', this.now(), id)
  }

  /** The user undoes the end of a task: it stands where it stood. What a partner was to look at is the user's to look at from now on. */
  reopen(id) {
    this.db.run('UPDATE board_tasks SET closed = NULL, closed_at = NULL, assigned_by = NULL, updated_at = ? WHERE id = ?', this.now(), id)
    return this.get(id)
  }

  /**
   * Whoever gave it out, or found the fault, says it is not done. One that was closed is open again.
   * @param {string} id
   * @param {{ count: 'more' | 'same' | 'anew' }} by - `more`: a partner sent it back; `same`: a partner has more to do on it, and nothing was wrong; `anew`: the user has a say, and the count begins again.
   * @returns {{ returns: number, over: boolean }} `over`: it came back as often as it may, and the user is to say whether to go on.
   */
  sendBack(id, { count }) {
    const before = this.get(id).returns
    const returns = { more: Math.min(before + 1, RETURNS_MAX), same: before, anew: 0 }[count]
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
