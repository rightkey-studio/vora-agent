import { SYSTEM_ACTOR } from './actor.js'
import { CYCLE_DRAFTS, EXECUTORS, resolutionsTable, SEEDED_EXECUTORS, STARTED_AT, WORK_ITEM_INDEXES, workItemsTable } from './schema.js'
import { json } from './validate.js'

const INBOX = { key: 'INBOX', name: '收集箱', brief: '取消待分拣时，原待分拣项移到这里。' }

function inboxKey(spaces) {
  const taken = new Set(spaces.map((space) => space.key))
  for (let suffix = 1; ; suffix += 1) {
    const key = suffix === 1 ? INBOX.key : `${INBOX.key}${suffix}`
    if (!taken.has(key)) return key
  }
}

function auditRow(id, recordKind, recordId, operation, before, after, now) {
  return {
    id, record_kind: recordKind, record_id: recordId, operation, actor_kind: SYSTEM_ACTOR.kind, actor_ref: SYSTEM_ACTOR.ref, quote: null,
    source_json: json(SYSTEM_ACTOR.source), before_json: before === null ? null : json(before), after_json: json(after), created_at: now,
  }
}

// Before version 4 an item could wait in triage without a space. Every such
// item moves into one space of its own and keeps its history: open ones
// become「将来也许」to-dos, and「丢弃」becomes「不做」. The space stays active
// only while it holds open items. Rows use database column names, so the same
// step upgrades a database and an older export.
export function adoptLegacyTriage({ spaces, workItems, resolutions }, { now, id }) {
  const legacy = workItems.filter((row) => row.space_id === null).toSorted((left, right) => left.created_at - right.created_at || left.id.localeCompare(right.id))
  const kept = resolutions.filter((row) => row.id !== 'discarded')
  if (legacy.length === 0) return { space: null, workItems, resolutions: kept, auditEvents: [] }
  const hasOpen = legacy.some((row) => row.status === 'triage' && row.deleted_at === null)
  const space = {
    id: id(), key: inboxKey(spaces), name: INBOX.name, brief: INBOX.brief, next_seq: legacy.length + 1, archived_at: hasOpen ? null : now,
    version: 1, created_by: SYSTEM_ACTOR.label, created_at: now, updated_at: now,
  }
  const auditEvents = [auditRow(id(), 'space', space.id, 'create', null, { key: space.key, name: space.name, archivedAt: space.archived_at }, now)]
  const adopted = new Map(legacy.map((row, index) => {
    const open = row.status === 'triage'
    const next = {
      ...row, space_id: space.id, seq: index + 1, status: open ? 'todo' : row.status, someday: open ? 1 : row.someday,
      resolution_id: row.resolution_id === 'discarded' ? 'wont_do' : row.resolution_id, version: row.version + 1, updated_by: SYSTEM_ACTOR.label, updated_at: now,
    }
    const view = (item) => ({ spaceId: item.space_id, key: item.space_id === null ? null : `${space.key}-${item.seq}`, status: item.status, resolutionId: item.resolution_id, someday: item.someday === 1 })
    auditEvents.push(auditRow(id(), 'item', row.id, 'adopt-triage', view(row), view(next), now))
    return [row.id, next]
  }))
  return { space, workItems: workItems.map((row) => adopted.get(row.id) ?? row), resolutions: kept, auditEvents }
}

export function seededExecutorRows(now) {
  return SEEDED_EXECUTORS.map((executor) => ({ id: executor.id, label: executor.label, builtin: executor.builtin ? 1 : 0, archived_at: null, version: 1, created_at: now, updated_at: now }))
}

// Before version 5 the executor was「我」or an unnamed「agent」, which in
// practice meant work done outside DSH, so those items move to「外部 Agent」.
export function adoptLegacyExecutors({ workItems }, { now, id }) {
  const auditEvents = []
  const adopted = workItems.map((row) => {
    if (row.executor !== 'agent') return row
    auditEvents.push(auditRow(id(), 'item', row.id, 'adopt-executor', { executor: 'agent' }, { executor: 'external' }, now))
    return { ...row, executor: 'external', version: row.version + 1, updated_by: SYSTEM_ACTOR.label, updated_at: now }
  })
  return { executors: seededExecutorRows(now), workItems: adopted, auditEvents }
}

// Before version 6 the ordinary type was called「任务」, which is now what every
// item is called. A name the user chose, for it or for another type, stays.
export function renamePlainType({ workItemTypes }, { now, id }) {
  const plain = workItemTypes.find((row) => row.id === 'task' && row.name === '任务')
  if (plain === undefined || workItemTypes.some((row) => row.name === '普通')) return { workItemTypes, auditEvents: [] }
  const renamed = { ...plain, name: '普通', version: plain.version + 1, updated_at: now }
  return {
    workItemTypes: workItemTypes.map((row) => (row === plain ? renamed : row)),
    auditEvents: [auditRow(id(), 'type', plain.id, 'rename-plain', { name: plain.name }, { name: renamed.name }, now)],
  }
}

function insertRows(db, table, rows) {
  if (rows.length === 0) return
  const columns = db.prepare(`SELECT name FROM pragma_table_info('${table}') ORDER BY cid`).all().map((row) => row.name)
  const statement = db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
  for (const row of rows) statement.run(...columns.map((column) => row[column]))
}

// SQLite cannot alter a CHECK, so both tables are rebuilt; the store runs
// migrations with foreign keys off and verifies them afterwards.
function retireTriage(db, context) {
  const all = (table) => db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all().map((row) => ({ ...row }))
  const upgraded = adoptLegacyTriage({ spaces: all('spaces'), workItems: all('work_items'), resolutions: all('resolutions') }, context)
  if (upgraded.space !== null) insertRows(db, 'spaces', [upgraded.space])
  db.exec(resolutionsTable('resolutions_next'))
  insertRows(db, 'resolutions_next', upgraded.resolutions)
  db.exec('DROP TABLE resolutions; ALTER TABLE resolutions_next RENAME TO resolutions;')
  rebuildWorkItems(db, upgraded.workItems)
  insertRows(db, 'audit_events', upgraded.auditEvents)
  if (upgraded.space !== null) {
    const search = db.prepare('UPDATE work_item_search SET keys = ? WHERE item_id = ?')
    for (const row of upgraded.workItems.filter((item) => item.space_id === upgraded.space.id)) search.run(`${upgraded.space.key}-${row.seq}`, row.id)
  }
}

function rebuildWorkItems(db, rows) {
  db.exec(workItemsTable('work_items_next'))
  insertRows(db, 'work_items_next', rows)
  db.exec('DROP TABLE work_items; ALTER TABLE work_items_next RENAME TO work_items;')
  db.exec(WORK_ITEM_INDEXES)
}

function nameExecutors(db, context) {
  const upgraded = adoptLegacyExecutors({ workItems: db.prepare('SELECT * FROM work_items ORDER BY rowid').all().map((row) => ({ ...row })) }, context)
  db.exec(EXECUTORS)
  insertRows(db, 'executors', upgraded.executors)
  rebuildWorkItems(db, upgraded.workItems)
  insertRows(db, 'audit_events', upgraded.auditEvents)
}

function namePlainType(db, context) {
  const { workItemTypes, auditEvents } = renamePlainType({ workItemTypes: db.prepare('SELECT * FROM work_item_types ORDER BY rowid').all().map((row) => ({ ...row })) }, context)
  if (auditEvents.length === 0) return
  const { id, name, version, updated_at: updatedAt } = workItemTypes.find((row) => row.id === 'task')
  db.prepare('UPDATE work_item_types SET name = ?, version = ?, updated_at = ? WHERE id = ?').run(name, version, updatedAt, id)
  insertRows(db, 'audit_events', auditEvents)
}

// Each entry upgrades a database from the version before it.
export const MIGRATIONS = [
  [2, (db) => db.exec(CYCLE_DRAFTS)],
  [3, (db) => db.exec(STARTED_AT)],
  [4, retireTriage],
  [5, nameExecutors],
  [6, namePlainType],
]
