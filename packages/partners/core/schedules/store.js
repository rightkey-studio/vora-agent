// The rows of the scheduled tasks and of each time they were done (`scheduled_tasks`, `scheduled_runs`). A task is on
// while it has a time to wait for.
import { randomUUID } from 'node:crypto'
import { PartnerError } from '../partners/errors.js'
import { OPEN_RUNS } from '../partners/schema.js'

/** How many of the times a task was done are kept. */
const RUNS_KEPT = 20
const COLUMNS = { title: 'title', words: 'words', rule: 'rule_json', nextAt: 'next_at' }
const RUN_COLUMNS = { state: 'state', messageId: 'message_id', result: 'result', endedAt: 'ended_at' }

/** @typedef {{ id: string, partnerId: string | null, sessionId: string | null, chatId: string, title: string, words: string, rule: import('./timing.js').Rule, nextAt: number | null, createdAt: number, updatedAt: number }} Scheduled */
/** @typedef {{ id: string, taskId: string, dueAt: number, asked: boolean, state: string, messageId: string | null, result: string, createdAt: number, endedAt: number | null }} Run - `asked`: the user had it done, whatever the time. */

const toTask = row => ({
  id: row.id, partnerId: row.partner_id, sessionId: row.session_id, chatId: row.partner_id ?? row.session_id, title: row.title, words: row.words,
  rule: JSON.parse(row.rule_json), nextAt: row.next_at, createdAt: row.created_at, updatedAt: row.updated_at,
})
const toRun = row => ({ id: row.id, taskId: row.task_id, dueAt: row.due_at, asked: row.asked === 1, state: row.state, messageId: row.message_id, result: row.result, createdAt: row.created_at, endedAt: row.ended_at })

const setting = (changes, columns) => {
  const keys = Object.keys(changes)
  return [keys.map(key => `${columns[key]} = ?`).join(', '), keys.map(key => key === 'rule' ? JSON.stringify(changes.rule) : changes[key])]
}

export class ScheduleStore {
  /** @param {import('../partners/registry.js').PartnerRegistry} registry @param {() => number} now */
  constructor(registry, now) { Object.assign(this, { registry, db: registry.db, now }) }

  /** @returns {Scheduled[]} */
  all() { return this.db.all('SELECT * FROM scheduled_tasks ORDER BY created_at, rowid').map(toTask) }

  /** @returns {Scheduled | null} */
  find(id) {
    const row = typeof id === 'string' && this.db.one('SELECT * FROM scheduled_tasks WHERE id = ?', id)
    return row ? toTask(row) : null
  }

  get(id) {
    const task = this.find(id)
    if (!task) throw new PartnerError('not-found', '没有这个定时任务')
    return task
  }

  /** @param {{ chatId: string, title: string, words: string, rule: import('./timing.js').Rule, nextAt: number }} given */
  add({ chatId, title, words, rule, nextAt }) {
    const [id, now, task] = [randomUUID(), this.now(), this.registry.isTask(chatId)]
    this.db.run('INSERT INTO scheduled_tasks (id, partner_id, session_id, title, words, rule_json, next_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, task ? null : chatId, task ? chatId : null, title, words, JSON.stringify(rule), nextAt, now, now)
    return this.get(id)
  }

  update(id, changes) {
    const [set, values] = setting(changes, COLUMNS)
    this.db.run(`UPDATE scheduled_tasks SET ${set}, updated_at = ? WHERE id = ?`, ...values, this.now(), id)
    return this.get(id)
  }

  /** @returns {object[][]} the rows as they were, for `restore`. */
  delete(id) {
    const kept = [this.db.all('SELECT * FROM scheduled_tasks WHERE id = ?', id), this.db.all('SELECT * FROM scheduled_runs WHERE task_id = ? ORDER BY created_at, rowid', id)]
    this.db.run('DELETE FROM scheduled_tasks WHERE id = ?', id)
    return kept
  }

  restore([tasks, runs]) {
    this.db.transaction(() => {
      for (const [table, rows] of [['scheduled_tasks', tasks], ['scheduled_runs', runs]]) for (const row of rows) {
        const names = Object.keys(row)
        this.db.run(`INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`, ...Object.values(row))
      }
    })
  }

  /** @returns {Run[]} the newest first. */
  runs(taskId, limit = RUNS_KEPT) { return this.db.all('SELECT * FROM scheduled_runs WHERE task_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?', taskId, limit).map(toRun) }

  /** @returns {Run[]} those that are not over. */
  openRuns() { return this.db.all(`SELECT * FROM scheduled_runs WHERE state IN (${OPEN_RUNS.map(() => '?').join(', ')}) ORDER BY created_at, rowid`, ...OPEN_RUNS).map(toRun) }

  /** @returns {Run | null} */
  run(id) {
    const row = this.db.one('SELECT * FROM scheduled_runs WHERE id = ?', id)
    return row ? toRun(row) : null
  }

  addRun({ id, taskId, dueAt, asked }) {
    this.db.run('INSERT INTO scheduled_runs (id, task_id, due_at, asked, created_at) VALUES (?, ?, ?, ?, ?)', id, taskId, dueAt, Number(asked), this.now())
    this.db.run('DELETE FROM scheduled_runs WHERE task_id = ?1 AND id NOT IN (SELECT id FROM scheduled_runs WHERE task_id = ?1 ORDER BY created_at DESC, rowid DESC LIMIT ?2)', taskId, RUNS_KEPT)
    return this.run(id)
  }

  updateRun(id, changes) {
    const [set, values] = setting(changes, RUN_COLUMNS)
    this.db.run(`UPDATE scheduled_runs SET ${set} WHERE id = ?`, ...values, id)
  }

  deleteRun(id) { this.db.run('DELETE FROM scheduled_runs WHERE id = ?', id) }
}
