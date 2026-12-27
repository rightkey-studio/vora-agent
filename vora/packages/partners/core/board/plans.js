// The plan a partner puts before the user in a chat: a few tasks, each with a
// tick and who does it. Nothing is on the board, and nobody begins, until the
// user presses start (the RPC alone); then all that is ticked begins together.
import { randomUUID } from 'node:crypto'
import { PartnerError } from '../partners/errors.js'
import { GOAL_MAX, PLAN_ROWS, TITLE_MAX } from './limits.js'

const cut = (text, max) => [...text.replace(/\r/g, '').trim()].slice(0, max).join('')

export class BoardPlans {
  /** @param {import('./board.js').TaskBoard} board */
  constructor(board) {
    this.board = board
    this.db = board.registry.db
    this.told = new Map()
  }

  find(id) {
    const row = typeof id === 'string' && this.db.one('SELECT * FROM board_plans WHERE id = ?', id)
    if (!row) throw new PartnerError('not-found', '没有这张计划')
    return { id: row.id, sessionId: row.session_id, partnerId: row.partner_id, state: row.state, ...JSON.parse(row.content_json) }
  }

  /**
   * Puts a plan before the user in place of the one that stood there.
   * @param {{ sessionId: string, partnerId: string, title: string, rows: { title: string, goal: string, owner: object | null, on: boolean, taskId?: string, projectId?: string | null }[], thoughts: boolean, taskId?: string | null }} plan -
   *   `rows[].taskId` names a task that is there already, `taskId` the one the plan is made for, whose parts it becomes; `thoughts` adds what nobody decided on yet, unticked.
   */
  propose({ sessionId, partnerId, title, rows, thoughts, taskId = null }) {
    const { store } = this.board
    const listed = new Set(rows.map(row => row.taskId).filter(Boolean))
    const loose = thoughts ? store.all().filter(task => task.candidate && !listed.has(task.id)).map(task => ({ taskId: task.id, title: task.title, goal: task.goal, owner: this.owner(task), projectId: task.projectId })) : []
    const kept = [...rows.map(row => {
      const candidate = Boolean(row.taskId && store.get(row.taskId).candidate)
      return { ...row, on: row.on && !candidate, candidate }
    }), ...loose.map(row => ({ ...row, on: false, candidate: true }))].slice(0, PLAN_ROWS)
      .map(({ taskId = null, projectId = null, ...row }) => ({ id: randomUUID(), taskId, projectId, title: cut(row.title.replace(/\s+/g, ' '), TITLE_MAX), goal: cut(row.goal, GOAL_MAX), owner: row.owner, on: row.on, candidate: row.candidate }))
    const [id, now] = [randomUUID(), this.board.registry.now()]
    this.db.transaction(() => {
      this.db.run("UPDATE board_plans SET state = 'dismissed', updated_at = ? WHERE session_id = ? AND state = 'open'", now, sessionId)
      this.db.run('INSERT INTO board_plans (id, session_id, partner_id, content_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', id, sessionId, partnerId, JSON.stringify({ title: cut(title, TITLE_MAX), rows: kept, ...(taskId && !listed.has(taskId) && { taskId }) }), now, now)
    })
    this.tell()
    return this.find(id)
  }

  /** The open plan made for a task; the task waits for the user until it is started. */
  ofTask(taskId) {
    const row = this.db.one("SELECT id FROM board_plans WHERE state = 'open' AND json_extract(content_json, '$.taskId') = ?", taskId)
    return row ? this.find(row.id) : null
  }

  owner({ ownerKind, ownerId }) { return ownerKind === 'partner' ? { kind: 'partner', id: ownerId } : ownerKind === 'user' ? { kind: 'user' } : null }

  /** @returns {{ id: string, title: string, rows: object[] } | null} the plan a chat waits for the user on. Tasks closed meanwhile, and partners that are gone, are left out of it. */
  ofChat(chatId) {
    const { registry } = this.board
    const sessionId = registry.isTask(chatId) ? chatId : registry.get(chatId).canonicalSessionId
    const row = sessionId && this.db.one("SELECT id FROM board_plans WHERE session_id = ? AND state = 'open'", sessionId)
    if (!row) return null
    const { id, title, rows } = this.find(row.id)
    return { id, title, rows: rows.filter(line => this.stands(line)).map(({ id: lineId, title: words, goal, owner, on, candidate, projectId }) => ({ id: lineId, title: words, goal, owner: this.face(owner), on, candidate, project: this.named(projectId) })) }
  }

  stands({ taskId }) {
    const task = taskId && this.board.store.find(taskId)
    return !taskId || Boolean(task && task.closed === null)
  }

  face(owner) {
    if (owner?.kind !== 'partner') return owner
    const name = this.db.one("SELECT display_name AS name FROM partner_profiles WHERE id = ? AND status != 'deleting'", owner.id)?.name
    return name === undefined ? null : { ...owner, name }
  }

  /**
   * The user starts what is ticked; pressed again, it answers with the first time.
   * @param {string} id
   * @param {{ id: string, on: boolean, owner: { kind: string, id?: string } | null }[]} rows - as the user left them.
   * @returns {Promise<{ started: string[], failed: { taskId: string, message: string }[] }>} the tasks that are the board's now, and those that could not begin and wait there.
   */
  async start(id, rows) {
    const plan = this.find(id)
    if (plan.state !== 'open') return { started: plan.started ?? [], failed: [] }
    const chosen = rows.filter(row => row.on).map(row => {
      const line = plan.rows.find(known => known.id === row.id)
      if (!line) throw new PartnerError('conflict', '计划已经更新，请看最新一版')
      return { ...line, owner: row.owner }
    }).filter(line => this.stands(line))
    if (!chosen.length) throw new PartnerError('invalid-input', '至少勾一件')
    const { board, db } = this
    const { store, registry } = board
    const matter = plan.taskId ? store.find(plan.taskId) : null
    const parentId = matter && matter.closed === null && matter.parentId === null ? matter.id : null
    const started = db.transaction(() => {
      const ids = chosen.map(({ taskId, title, goal, owner, projectId }) => {
        if (owner?.kind === 'partner') registry.get(owner.id)
        const existing = taskId && store.get(taskId)
        // One that began meanwhile stays with whoever does it; a thought the user picks is the user's from now on.
        if (existing) return board.shown(taskId).column === 'todo' || existing.candidate ? store.update(taskId, { candidate: false, owner, sessionId: null, ...(existing.candidate && { assignedBy: null }), ...(existing.projectId === null && this.named(projectId) !== null && { projectId }) }).id : taskId
        return store.add({ title, goal, parentId, ownerId: owner?.kind === 'partner' ? owner.id : null, mine: owner?.kind === 'user', projectId: this.named(projectId) === null ? this.place(plan.sessionId) : projectId }).id
      })
      db.run("UPDATE board_plans SET state = 'started', content_json = ?, updated_at = ? WHERE id = ?", JSON.stringify({ title: plan.title, rows: plan.rows, taskId: plan.taskId, started: ids }), registry.now(), id)
      return ids
    })
    const failed = []
    let here = this.here(plan)
    for (const taskId of started) {
      const task = store.get(taskId)
      if (task.ownerKind === 'user') continue
      const mine = task.ownerId === plan.partnerId && task.projectId === this.place(plan.sessionId)
      const chatId = mine ? here : null
      if (mine) here = null
      try { await board.start(taskId, { chatId }) } catch (error) {
        board.report(error, '计划里的任务没有开工')
        failed.push({ taskId, message: error?.name === 'PartnerError' ? error.message : '没有开工，请到看板里重试' })
      }
    }
    board.look()
    return { started, failed }
  }

  // The first task whoever planned it does goes on in the conversation it was planned in; the project of that conversation is where the others are done.
  here({ sessionId, partnerId }) {
    const { registry } = this.board
    return registry.isTask(sessionId) && registry.session(sessionId).partnerId === partnerId && !this.board.current(sessionId) ? sessionId : null
  }

  /** The name of a project that is still there. */
  named(projectId) {
    return projectId ? this.db.one('SELECT name FROM projects WHERE id = ? AND archived_at IS NULL', projectId)?.name ?? null : null
  }

  place(sessionId) {
    const { projectId } = this.board.registry.session(sessionId)
    return projectId && this.board.registry.project(projectId).archivedAt === null ? projectId : null
  }

  dismiss(id) {
    this.find(id)
    this.db.run("UPDATE board_plans SET state = 'dismissed', updated_at = ? WHERE id = ? AND state = 'open'", this.board.registry.now(), id)
    this.tell()
  }

  /** Tells every chat whose plan is not what it was told. */
  tell() {
    const open = this.db.all("SELECT session_id, partner_id FROM board_plans WHERE state = 'open'").map(row => this.board.registry.isTask(row.session_id) ? row.session_id : row.partner_id)
    for (const chatId of new Set([...this.told.keys(), ...open])) {
      if (!this.board.exists(chatId)) { this.told.delete(chatId); continue }
      const plan = this.ofChat(chatId)
      const key = JSON.stringify(plan)
      if (key === (this.told.get(chatId) ?? 'null')) continue
      if (plan) this.told.set(chatId, key)
      else this.told.delete(chatId)
      this.board.conductor.emit(chatId, { type: 'task-plan', plan })
    }
  }
}
