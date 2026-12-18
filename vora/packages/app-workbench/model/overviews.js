import { ensureCurrentCycle } from './cycles.js'
import { boolean, closedObject, date, fail, id, isObject, json, oneOf, optionalText, text } from './validate.js'
import { daysBetween } from './work-date.js'

const KINDS = ['motto', 'advice']
// A generation that has not finished by then was abandoned (crash or restart).
const STALE_GENERATION = 10 * 60 * 1000
const ADVICE_ITEM_LIMIT = 80
const ADVICE_POOL_LIMIT = 40

function mapOverview(row) {
  if (row === undefined) return null
  return {
    date: row.date,
    kind: row.kind,
    status: row.status,
    payload: JSON.parse(row.payload_json),
    promptVersion: row.prompt_version,
    model: row.model,
    generatedAt: row.generated_at,
    error: row.error,
    version: row.version,
    updatedAt: row.updated_at,
  }
}

function overviewKey(input, name) {
  return { kind: oneOf(input.kind, KINDS, `${name}.kind`), date: date(input.date, `${name}.date`) ?? fail('bad-request', `${name}.date 不能为空`) }
}

function readRow(wb, { kind, date: day }) {
  return wb.store.one('SELECT * FROM daily_overviews WHERE date = ? AND kind = ?', day, kind)
}

export function getOverview(wb, input) {
  closedObject(input, ['kind', 'date'], 'getOverview')
  return mapOverview(readRow(wb, overviewKey(input, 'getOverview')))
}

// One generation per (date, kind) at a time. Without `regenerate`, a finished
// row (ready or failed) is final for that day.
export function claimOverview(wb, input) {
  closedObject(input, ['kind', 'date', 'promptVersion', 'regenerate'], 'claimOverview')
  const key = overviewKey(input, 'claimOverview')
  const promptVersion = text(input.promptVersion, 'promptVersion', { required: true, max: 100 })
  const regenerate = input.regenerate === undefined ? false : boolean(input.regenerate, 'regenerate')
  const now = wb.now()
  return wb.store.transaction(() => {
    const existing = readRow(wb, key)
    if (existing !== undefined) {
      const running = existing.status === 'generating' && existing.generation_started_at > now - STALE_GENERATION
      if (running || (existing.status !== 'generating' && !regenerate)) return { claimed: false, overview: mapOverview(existing) }
    }
    const generationId = wb.id()
    wb.store.run(
      `INSERT INTO daily_overviews (date, kind, version, status, payload_json, prompt_version, generation_id, generation_started_at, created_at, updated_at)
       VALUES (?, ?, 1, 'generating', '{}', ?, ?, ?, ?, ?)
       ON CONFLICT(date, kind) DO UPDATE SET version = version + 1, status = 'generating', prompt_version = excluded.prompt_version, error = NULL,
         generation_id = excluded.generation_id, generation_started_at = excluded.generation_started_at, updated_at = excluded.updated_at`,
      key.date, key.kind, promptVersion, generationId, now, now, now,
    )
    wb.commit('overview', `${key.date}:${key.kind}`, 'generating', now)
    return { claimed: true, generationId, overview: mapOverview(readRow(wb, key)) }
  })
}

function settle(wb, input, name, changes) {
  const key = overviewKey(input, name)
  const generationId = id(input.generationId, `${name}.generationId`)
  const now = wb.now()
  return wb.store.transaction(() => {
    const row = readRow(wb, key)
    if (row === undefined || row.generation_id !== generationId) fail('conflict', '这次生成已失效')
    const assignments = Object.keys(changes).map((column) => `${column} = ?`)
    wb.store.run(`UPDATE daily_overviews SET ${[...assignments, 'generation_id = NULL', 'generation_started_at = NULL', 'updated_at = ?'].join(', ')} WHERE date = ? AND kind = ? AND generation_id = ?`, ...Object.values(changes), now, key.date, key.kind, generationId)
    wb.commit('overview', `${key.date}:${key.kind}`, changes.status, now)
    return mapOverview(readRow(wb, key))
  })
}

export function finishOverview(wb, input) {
  closedObject(input, ['kind', 'date', 'generationId', 'payload', 'model'], 'finishOverview')
  if (!isObject(input.payload)) fail('bad-request', 'payload 必须是对象')
  const model = text(input.model, 'model', { required: true, max: 500 })
  return settle(wb, input, 'finishOverview', { status: 'ready', payload_json: json(input.payload), model, generated_at: wb.now(), error: null })
}

export function failOverview(wb, input) {
  closedObject(input, ['kind', 'date', 'generationId', 'error'], 'failOverview')
  const error = optionalText(input.error, 'error', 2_000) ?? '生成失败'
  return settle(wb, input, 'failOverview', { status: 'failed', error })
}

function cycleBrief(cycle) {
  return { number: cycle.number, startDate: cycle.startDate, endDate: cycle.endDate, goal: cycle.goal }
}

export function mottoSource(wb) {
  const cycle = ensureCurrentCycle(wb)
  const today = wb.workDate()
  const planned = Number(wb.store.one("SELECT COUNT(*) AS count FROM work_items WHERE planned_date = ? AND status <> 'done' AND deleted_at IS NULL", today).count)
  return { date: today, cycle: cycleBrief(cycle), plannedToday: planned }
}

const ADVICE_SELECT = `SELECT w.*, s.key AS space_key, t.name AS type_name, p.title AS project_title, p.status AS project_status, e.label AS executor_label,
    (SELECT COUNT(*) FROM dependencies d JOIN work_items b ON b.id = d.item_id WHERE d.depends_on_id = w.id AND b.status <> 'done' AND b.deleted_at IS NULL) AS blocks_count
  FROM work_items w
  JOIN spaces s ON s.id = w.space_id JOIN work_item_types t ON t.id = w.type_id JOIN executors e ON e.id = w.executor LEFT JOIN projects p ON p.id = w.project_id
  WHERE w.deleted_at IS NULL AND w.status IN ('todo', 'doing', 'verify') AND w.someday = 0`
// Written to be NULL-free, so NOT selects exactly the open work it leaves out.
const COMMITTED = "(w.cycle_id IS ? OR COALESCE(w.planned_date <= ?, 0) OR w.status IN ('doing', 'verify'))"

// The model needs staleness, carry-over and blocking facts to stop
// recommending the same old item every day. Committed work comes first; the
// pool is everything else still open, so a day with little planned can still
// pick something worth starting. 「将来也许」stays out on purpose.
export function adviceSource(wb) {
  const cycle = ensureCurrentCycle(wb)
  const today = wb.workDate()
  const committed = wb.store.all(
    `${ADVICE_SELECT} AND ${COMMITTED}
     ORDER BY w.planned_date = ? DESC, w.status = 'doing' DESC, w.carry_count DESC, CASE w.priority WHEN 0 THEN 5 ELSE w.priority END, w.created_at
     LIMIT ?`,
    cycle.id, today, today, ADVICE_ITEM_LIMIT,
  )
  const pool = wb.store.all(
    `${ADVICE_SELECT} AND NOT ${COMMITTED}
     ORDER BY CASE w.priority WHEN 0 THEN 5 ELSE w.priority END, p.status = 'active' DESC, blocks_count DESC, w.last_touched_at DESC, w.created_at
     LIMIT ?`,
    cycle.id, today, ADVICE_POOL_LIMIT,
  )
  const keyOf = (row) => `${row.space_key}-${row.seq}`
  const openKeys = (sql, itemId) => wb.store.all(sql, itemId).map(keyOf)
  const brief = (row) => ({
    key: keyOf(row),
    title: row.title,
    type: row.type_name,
    status: row.status,
    priority: row.priority,
    executor: row.executor_label,
    project: row.project_title,
    plannedDate: row.planned_date,
    dueDate: row.due_at === null ? null : wb.workDate(row.due_at),
    carryCount: row.carry_count,
    lastTouchedDate: wb.workDate(row.last_touched_at),
    daysSinceTouched: daysBetween(wb.workDate(row.last_touched_at), today),
    waitingReason: row.waiting_reason,
    blockedBy: openKeys(`SELECT s.key AS space_key, b.seq FROM dependencies d JOIN work_items b ON b.id = d.depends_on_id JOIN spaces s ON s.id = b.space_id WHERE d.item_id = ? AND b.status <> 'done' AND b.deleted_at IS NULL ORDER BY b.seq`, row.id),
    blocks: openKeys(`SELECT s.key AS space_key, b.seq FROM dependencies d JOIN work_items b ON b.id = d.item_id JOIN spaces s ON s.id = b.space_id WHERE d.depends_on_id = ? AND b.status <> 'done' AND b.deleted_at IS NULL ORDER BY b.seq`, row.id),
  })
  return { date: today, cycle: cycleBrief(cycle), items: committed.map(brief), pool: pool.map(brief) }
}
