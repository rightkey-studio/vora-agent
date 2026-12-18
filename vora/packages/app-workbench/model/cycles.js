import { authorize, SYSTEM_ACTOR } from './actor.js'
import { readSettings } from './settings.js'
import { closedObject, fail, id, integer, json, oneOf, optionalText, version } from './validate.js'
import { addDays, daysBetween, weekdayOnOrAfter, weekdayOnOrBefore } from './work-date.js'

function mapCycle(row) {
  return {
    id: row.id,
    number: row.number,
    startDate: row.start_date,
    endDate: row.end_date,
    goal: row.goal,
    snapshot: row.snapshot_json === null ? null : JSON.parse(row.snapshot_json),
    closedAt: row.closed_at,
    reviewedAt: row.reviewed_at,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function openCycleRow(wb) {
  return wb.store.one('SELECT * FROM cycles WHERE closed_at IS NULL')
}

// Created-during counts by work date, so an item captured at 01:00 on the
// first morning belongs to the cycle that day ends.
function createdDuring(wb, cycle) {
  const from = Date.parse(`${cycle.start_date}T00:00:00Z`) - 2 * 86_400_000
  return wb.store.all('SELECT created_at FROM work_items WHERE created_at >= ? AND deleted_at IS NULL', from)
    .filter((row) => { const day = wb.workDate(row.created_at); return day >= cycle.start_date && day <= cycle.end_date }).length
}

// Achieved follows the resolution's outcome, so 不做 and 重复 close an item
// without counting as done, and a custom resolution counts by its own outcome.
function cycleStats(wb, cycle, settings) {
  const rows = wb.store.all(
    `SELECT w.status, w.resolution_id, w.space_id, s.name AS space_name, r.outcome
     FROM work_items w JOIN spaces s ON s.id = w.space_id LEFT JOIN resolutions r ON r.id = w.resolution_id
     WHERE w.cycle_id = ? AND w.deleted_at IS NULL`, cycle.id,
  )
  const resolutions = {}
  const spaces = new Map()
  let achieved = 0
  for (const row of rows) {
    if (row.resolution_id !== null) resolutions[row.resolution_id] = (resolutions[row.resolution_id] ?? 0) + 1
    const space = spaces.get(row.space_id) ?? { spaceId: row.space_id, name: row.space_name, planned: 0, achieved: 0 }
    space.planned += 1
    if (row.status === 'done' && row.outcome === 'achieved') {
      space.achieved += 1
      achieved += 1
    }
    spaces.set(row.space_id, space)
  }
  return {
    planned: rows.length,
    achieved,
    unfinished: rows.filter((row) => row.status !== 'done').length,
    resolutions,
    carryUnfinished: settings.carryUnfinished,
    bySpace: [...spaces.values()].toSorted((left, right) => right.achieved - left.achieved || left.name.localeCompare(right.name)),
    createdDuring: createdDuring(wb, cycle),
  }
}

function adoptPlanned(wb, cycle, now) {
  const rows = wb.store.all("SELECT id FROM work_items WHERE planned_date BETWEEN ? AND ? AND status <> 'done' AND deleted_at IS NULL AND cycle_id IS NOT ?", cycle.start_date, cycle.end_date, cycle.id)
  for (const row of rows) wb.store.run('UPDATE work_items SET cycle_id = ?, version = version + 1, updated_at = ?, updated_by = ? WHERE id = ?', cycle.id, now, SYSTEM_ACTOR.label, row.id)
  return rows.map((row) => row.id)
}

// Re-reads the open cycle under the write lock so concurrent callers switch
// once. Missed periods are not materialised; carried items count +1 however
// many passed. A changed start weekday stretches the next cycle up to it.
function rollover(wb, today) {
  const now = wb.now()
  const open = openCycleRow(wb)
  if (open !== undefined && open.end_date >= today) return { cycle: open, changed: false }
  const settings = readSettings(wb)
  const length = settings.cycleWeeks * 7
  let start
  let end
  let number
  let carried = []
  let closed = null
  if (open === undefined) {
    if (wb.store.one('SELECT 1 FROM cycles')) fail('integrity', '周期数据缺少进行中的周期')
    start = weekdayOnOrBefore(today, settings.cycleStartsOn)
    end = addDays(start, length - 1)
    number = 1
  } else {
    const first = addDays(open.end_date, 1)
    const anchor = weekdayOnOrAfter(first, settings.cycleStartsOn)
    const skipped = Math.floor(daysBetween(anchor, today) / length)
    start = skipped > 0 ? addDays(anchor, skipped * length) : first
    end = addDays(anchor, Math.max(skipped, 0) * length + length - 1)
    number = open.number + 1
    const frozen = cycleStats(wb, open, settings)
    wb.store.run('UPDATE cycles SET closed_at = ?, snapshot_json = ?, version = version + 1, updated_at = ? WHERE id = ? AND closed_at IS NULL', now, json(frozen), now, open.id)
    wb.store.run('DELETE FROM cycle_drafts WHERE cycle_id = ?', open.id)
    closed = mapCycle(wb.store.one('SELECT * FROM cycles WHERE id = ?', open.id))
  }
  const cycleId = wb.id()
  wb.store.run('INSERT INTO cycles (id, number, start_date, end_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', cycleId, number, start, end, now, now)
  const cycle = wb.store.one('SELECT * FROM cycles WHERE id = ?', cycleId)
  if (open !== undefined && settings.carryUnfinished) {
    carried = wb.store.all("SELECT id FROM work_items WHERE cycle_id = ? AND status <> 'done' AND deleted_at IS NULL", open.id).map((row) => row.id)
    for (const itemId of carried) {
      wb.store.run('UPDATE work_items SET cycle_id = ?, carry_count = carry_count + 1, version = version + 1, updated_at = ?, updated_by = ? WHERE id = ?', cycleId, now, SYSTEM_ACTOR.label, itemId)
    }
  }
  const adopted = adoptPlanned(wb, cycle, now)
  const changedItems = [...new Set([...carried, ...adopted])]
  wb.audit('cycle', cycleId, 'rollover', SYSTEM_ACTOR, closed, { cycle: mapCycle(cycle), carried, adopted }, now)
  if (closed !== null) wb.commit('cycle', closed.id, 'close', now)
  wb.commit('cycle', cycleId, 'open', now)
  for (const itemId of changedItems) wb.commit('item', itemId, 'cycle', now)
  return { cycle, changed: true }
}

export function ensureCurrentCycle(wb) {
  const today = wb.workDate()
  const open = openCycleRow(wb)
  if (open !== undefined && open.end_date >= today) return mapCycle(open)
  return mapCycle(wb.store.transaction(() => rollover(wb, today)).cycle)
}

// A planned date inside the current cycle forces membership; a later date
// leaves the item out until the rollover that reaches it adopts it.
export function cycleForPlan(cycle, { plannedDate, someday, currentCycleId, requestedCycleId }) {
  if (requestedCycleId !== undefined && requestedCycleId !== null && requestedCycleId !== cycle.id) fail('bad-request', '只能把工作项加入进行中的周期')
  if (someday) {
    if (requestedCycleId) fail('bad-request', '「将来也许」的工作项不属于任何周期')
    return null
  }
  if (plannedDate !== null && plannedDate >= cycle.startDate && plannedDate <= cycle.endDate) {
    if (requestedCycleId === null) fail('bad-request', '计划日期在本期内的工作项必须属于本期')
    return cycle.id
  }
  if (plannedDate !== null && plannedDate > cycle.endDate) {
    if (requestedCycleId) fail('bad-request', '计划日期在本期之后的工作项不能加入本期')
    return null
  }
  return requestedCycleId === undefined ? currentCycleId : requestedCycleId
}

const STALE_DAYS = 14
const STALE_AFTER = STALE_DAYS * 24 * 60 * 60 * 1000

// Priority 0 means "none" and sorts after 4.
function priorityRank(priority) {
  return priority === 0 ? 5 : priority
}

// Active projects with nothing in progress and nothing planned this cycle.
function stalledProjects(wb, cycleId) {
  return wb.store.all(
    `SELECT p.id, p.title, p.version, s.name AS space_name,
       (SELECT COUNT(*) FROM work_items w WHERE w.project_id = p.id AND w.status <> 'done' AND w.deleted_at IS NULL) AS open_count
     FROM projects p JOIN spaces s ON s.id = p.space_id
     WHERE p.status = 'active' AND s.archived_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM work_items w WHERE w.project_id = p.id AND w.deleted_at IS NULL AND (w.status = 'doing' OR (w.cycle_id = ? AND w.status <> 'done')))
     ORDER BY s.key, p.title`,
    cycleId,
  ).map((row) => ({ id: row.id, title: row.title, version: row.version, spaceName: row.space_name, openCount: Number(row.open_count) }))
}

// Cycle N is confirmed once the review of N-1 is closed; the first cycle has
// nothing to review.
function awaitingConfirmation(wb, row) {
  if (row.closed_at !== null) return false
  const previous = wb.store.one('SELECT reviewed_at FROM cycles WHERE number = ?', row.number - 1)
  return previous !== undefined && previous.reviewed_at === null
}

export function getCycle(wb, input = {}) {
  closedObject(input, ['number'], 'getCycle')
  const current = ensureCurrentCycle(wb)
  const row = input.number === undefined ? wb.store.one('SELECT * FROM cycles WHERE id = ?', current.id) : wb.store.one('SELECT * FROM cycles WHERE number = ?', input.number)
  if (row === undefined) fail('not-found', `找不到第 ${input.number} 期`)
  const settings = readSettings(wb)
  const items = wb.itemSummaries('w.cycle_id = ? AND w.deleted_at IS NULL', [row.id])
  const ordered = items.toSorted((left, right) => Number(right.carryCount >= settings.carryAlertThreshold) - Number(left.carryCount >= settings.carryAlertThreshold) || right.carryCount - left.carryCount || priorityRank(left.priority) - priorityRank(right.priority) || left.createdAt - right.createdAt || left.id.localeCompare(right.id))
  const previous = wb.store.one('SELECT * FROM cycles WHERE number = ?', row.number - 1)
  const awaiting = awaitingConfirmation(wb, row)
  const draft = awaiting ? wb.store.one('SELECT * FROM cycle_drafts WHERE cycle_id = ? AND cycle_version = ?', row.id, row.version) : undefined
  return {
    cycle: mapCycle(row),
    current: row.id === current.id,
    previous: previous === undefined ? null : mapCycle(previous),
    stats: row.snapshot_json === null ? cycleStats(wb, row, settings) : JSON.parse(row.snapshot_json),
    awaitingConfirmation: awaiting,
    stalledProjects: awaiting ? stalledProjects(wb, row.id) : [],
    draft: draft === undefined ? null : mapDraft(draft),
    items: ordered,
    carryAlertThreshold: settings.carryAlertThreshold,
    cursor: wb.latestCursor(),
  }
}

const DECISIONS = ['keep', 'someday', 'drop', 'remove']
const MAX_DECISIONS = 200
const MAX_GOAL = 2_000

function decisionList(value) {
  const decisions = value ?? []
  if (!Array.isArray(decisions) || decisions.length > MAX_DECISIONS) fail('bad-request', `decisions 必须是最多 ${MAX_DECISIONS} 项的数组`)
  const decided = new Set()
  return decisions.map((entry, index) => {
    closedObject(entry, ['itemId', 'expectedVersion', 'action'], `decisions[${index}]`)
    const itemId = id(entry.itemId, `decisions[${index}].itemId`)
    if (decided.has(itemId)) fail('bad-request', `decisions[${index}] 与前面的决定重复`)
    decided.add(itemId)
    return { itemId, expectedVersion: version(entry.expectedVersion, `decisions[${index}].expectedVersion`), action: oneOf(entry.action, DECISIONS, `decisions[${index}].action`) }
  })
}

function mapDraft(row) {
  return { cycleId: row.cycle_id, goal: row.goal, decisions: JSON.parse(row.decisions_json), revision: row.revision, updatedAt: row.updated_at }
}

// The cycle row is re-read under the write lock; a cycle confirmed or closed
// meanwhile has no draft to keep.
function confirmableCycle(wb, cycleId, expectedVersion) {
  const row = wb.store.one('SELECT * FROM cycles WHERE id = ?', cycleId)
  if (row === undefined) fail('not-found', `找不到周期 ${cycleId}`)
  if (row.closed_at !== null) fail('conflict', `第 ${row.number} 期已结束，只能确认进行中的周期`)
  if (row.version !== expectedVersion) fail('conflict', '周期已被其他操作修改', { expectedVersion, actualVersion: row.version })
  if (!awaitingConfirmation(wb, row)) fail('conflict', `第 ${row.number} 期没有待确认的计划`)
  return row
}

// Saving only replaces the draft; items and the cycle stay untouched until the
// confirmation, which re-checks every decision against its version. The
// revision keeps two open pages from silently overwriting each other.
export function saveCycleDraft(wb, input, actorValue) {
  closedObject(input, ['cycleId', 'expectedVersion', 'expectedRevision', 'goal', 'decisions'], 'saveCycleDraft')
  const actor = wb.actor(actorValue)
  if (actor.kind !== 'human') fail('forbidden', '回顾草稿只能由用户在界面上保存')
  const cycleId = id(input.cycleId, 'cycleId')
  const expectedVersion = version(input.expectedVersion)
  const expectedRevision = integer(input.expectedRevision, 'expectedRevision', { min: 0 })
  if (typeof input.goal !== 'string' || input.goal.length > MAX_GOAL) fail('bad-request', `goal 必须是最多 ${MAX_GOAL} 个字符的字符串`)
  const decisions = decisionList(input.decisions)
  ensureCurrentCycle(wb)
  const now = wb.now()
  return wb.store.transaction(() => {
    confirmableCycle(wb, cycleId, expectedVersion)
    const current = wb.store.one('SELECT * FROM cycle_drafts WHERE cycle_id = ? AND cycle_version = ?', cycleId, expectedVersion)
    const revision = current?.revision ?? 0
    if (revision !== expectedRevision) fail('conflict', '回顾草稿已在别处更新', { expectedRevision, actualRevision: revision, draft: current === undefined ? null : mapDraft(current) })
    wb.store.run(
      `INSERT INTO cycle_drafts (cycle_id, cycle_version, goal, decisions_json, revision, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (cycle_id) DO UPDATE SET cycle_version = excluded.cycle_version, goal = excluded.goal, decisions_json = excluded.decisions_json, revision = excluded.revision, updated_at = excluded.updated_at`,
      cycleId, expectedVersion, input.goal, json(decisions), revision + 1, now,
    )
    return { draft: mapDraft(wb.store.one('SELECT * FROM cycle_drafts WHERE cycle_id = ?', cycleId)) }
  })
}

function applyDecision(wb, cycleId, entry, actorValue) {
  const { action, expectedVersion } = entry
  const item = wb.getItem({ itemId: entry.itemId }).item
  if (item.cycleId !== cycleId || item.status === 'done') fail('bad-request', `${item.key} 不是本期未结束的工作项`)
  if (item.version !== expectedVersion) fail('conflict', `工作项 ${item.key} 已被其他操作修改`, { expectedVersion, actualVersion: item.version })
  if (action === 'someday') wb.updateItem({ itemId: item.id, expectedVersion, patch: { someday: true, plannedDate: null } }, actorValue)
  // Leaving the cycle drops a planned date inside it, which would pull it back.
  if (action === 'remove') wb.updateItem({ itemId: item.id, expectedVersion, patch: { cycleId: null, plannedDate: null } }, actorValue)
  if (action === 'drop') wb.setStatus({ itemId: item.id, expectedVersion, status: 'done', resolutionId: 'wont_do' }, actorValue)
  return { itemId: item.id, key: item.key, action }
}

// The switch never waits for this; confirming cycle N closes the review of
// N-1 and applies every carry decision in one transaction.
export function confirmCyclePlan(wb, input, actorValue) {
  closedObject(input, ['cycleId', 'expectedVersion', 'goal', 'decisions'], 'confirmCyclePlan')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '确认周期计划')
  const cycleId = id(input.cycleId, 'cycleId')
  const expectedVersion = version(input.expectedVersion)
  const goal = optionalText(input.goal, 'goal', MAX_GOAL)
  const decisions = decisionList(input.decisions)
  ensureCurrentCycle(wb)
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = confirmableCycle(wb, cycleId, expectedVersion)
    const applied = decisions.map((entry) => applyDecision(wb, cycleId, entry, actorValue))
    wb.store.run('UPDATE cycles SET goal = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?', goal, now, cycleId, expectedVersion)
    wb.store.run('DELETE FROM cycle_drafts WHERE cycle_id = ?', cycleId)
    const previous = wb.store.one('SELECT * FROM cycles WHERE number = ?', before.number - 1)
    wb.store.run('UPDATE cycles SET reviewed_at = ?, version = version + 1, updated_at = ? WHERE id = ?', now, now, previous.id)
    wb.commit('cycle', previous.id, 'review', now)
    const cycle = mapCycle(wb.store.one('SELECT * FROM cycles WHERE id = ?', cycleId))
    wb.audit('cycle', cycleId, 'confirm-plan', actor, mapCycle(before), { ...cycle, decisions: applied }, now)
    return { cycle, decisions: applied, cursor: wb.commit('cycle', cycleId, 'confirm-plan', now) }
  })
}

export function today(wb) {
  const cycle = ensureCurrentCycle(wb)
  const date = wb.workDate()
  const { dayStartsAt, reviewReminder } = readSettings(wb)
  return {
    date,
    dayStartsAt,
    cycle,
    reviewDue: reviewReminder && date === cycle.endDate,
    planned: wb.itemSummaries('w.planned_date = ? AND w.deleted_at IS NULL', [date]),
    overdue: wb.itemSummaries("w.planned_date < ? AND w.status <> 'done' AND w.deleted_at IS NULL", [date]),
    awaitingReview: wb.itemSummaries("w.status = 'verify' AND w.deleted_at IS NULL", []),
    // 「将来也许」is parked on purpose, so it never counts as stalled.
    stale: wb.itemSummaries("w.status IN ('todo', 'doing') AND w.someday = 0 AND w.last_touched_at < ? AND w.deleted_at IS NULL", [wb.now() - STALE_AFTER]),
    staleDays: STALE_DAYS,
    cursor: wb.latestCursor(),
  }
}
