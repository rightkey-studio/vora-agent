import { authorize } from './actor.js'
import { assertFieldsBelong, mapType } from './definitions.js'
import { reindexItem } from './items.js'
import { adoptLegacyExecutors, adoptLegacyTriage, renamePlainType } from './migrations.js'
import { BUILTIN_RESOLUTIONS, BUILTIN_TYPES, DERIVE_STARTED_AT, SCHEMA_VERSION, SEEDED_EXECUTORS } from './schema.js'
import { validateSetting } from './settings.js'
import { closedObject, fail, isDate, isObject, json } from './validate.js'

const EXPORT_FORMAT = 'dsh-workbench'
const EXPORT_FORMAT_VERSION = 1
const MAX_IMPORT_BYTES = 50_000_000

// Drafts are unsubmitted and change events are a local cursor: none travels.
const TABLES = [
  ['settings', 'settings'],
  ['workItemTypes', 'work_item_types'],
  ['resolutions', 'resolutions'],
  ['tags', 'tags'],
  ['executors', 'executors'],
  ['spaces', 'spaces'],
  ['projects', 'projects'],
  ['cycles', 'cycles'],
  ['workItems', 'work_items'],
  ['workItemAliases', 'work_item_aliases'],
  ['itemTags', 'item_tags'],
  ['checklistItems', 'checklist_items'],
  ['dependencies', 'dependencies'],
  ['verifications', 'verifications'],
  ['occurrences', 'occurrences'],
  ['dailyOverviews', 'daily_overviews'],
  ['auditEvents', 'audit_events'],
]
const SEEDED = ['settings', 'work_item_types', 'resolutions', 'executors']
const OCCUPANCY = ['spaces', 'work_items', 'projects', 'tags', 'cycles', 'plan_drafts', 'daily_overviews', 'audit_events']
// Version 2 only added cycle drafts, which do not travel; version 3 added the
// start time, which older exports lack and the import derives; version 4
// retired triage, which older exports may still hold and the import adopts;
// version 5 named the executors, which the import seeds for older exports;
// version 6 renamed the ordinary type, which the import does for older exports.
const IMPORTABLE_SCHEMA_VERSIONS = [1, 2, 3, 4, 5, SCHEMA_VERSION]
const ADDED_COLUMNS = { work_items: [['started_at', 3]] }
const ADDED_TABLES = { executors: 5 }

function exportedTables(schemaVersion) {
  return TABLES.filter(([name]) => schemaVersion >= (ADDED_TABLES[name] ?? 0))
}

function importedColumns(wb, table, schemaVersion) {
  const added = (ADDED_COLUMNS[table] ?? []).filter(([, since]) => schemaVersion < since).map(([column]) => column)
  return columns(wb, table).filter((column) => !added.includes(column))
}

function columns(wb, table) {
  return wb.store.all(`SELECT name FROM pragma_table_info('${table}') ORDER BY cid`).map((row) => row.name)
}

export function exportData(wb) {
  const data = Object.fromEntries(TABLES.map(([name, table]) => [name, wb.store.all(`SELECT * FROM ${table} ORDER BY rowid`).map((row) => ({ ...row }))]))
  return { format: EXPORT_FORMAT, formatVersion: EXPORT_FORMAT_VERSION, schemaVersion: SCHEMA_VERSION, exportedAt: wb.now(), data }
}

function check(condition, message) {
  if (!condition) fail('bad-import', `导入数据无效：${message}`)
}

// Rules the DDL cannot express.
function validateImported(wb) {
  check(wb.store.all('PRAGMA foreign_key_check').length === 0, '存在指向不存在记录的引用')
  for (const row of wb.store.all('SELECT key, value_json FROM settings')) {
    try {
      validateSetting(row.key, JSON.parse(row.value_json))
    } catch {
      check(false, `设置 ${row.key} 无效`)
    }
  }
  for (const builtin of BUILTIN_TYPES) {
    const row = wb.store.one('SELECT * FROM work_item_types WHERE id = ?', builtin.id)
    check(row !== undefined && row.builtin === 1 && row.base === builtin.base, `缺少内置类型 ${builtin.id}`)
  }
  check(Number(wb.store.one('SELECT COUNT(*) AS count FROM work_item_types WHERE builtin = 1').count) === BUILTIN_TYPES.length, '内置类型数量不符')
  for (const builtin of BUILTIN_RESOLUTIONS) {
    const row = wb.store.one('SELECT * FROM resolutions WHERE id = ?', builtin.id)
    check(row !== undefined && row.builtin === 1 && row.outcome === builtin.outcome && row.applies_to === builtin.appliesTo, `缺少内置结局 ${builtin.id}`)
  }
  check(Number(wb.store.one('SELECT COUNT(*) AS count FROM resolutions WHERE builtin = 1').count) === BUILTIN_RESOLUTIONS.length, '内置结局数量不符')
  const builtinExecutors = SEEDED_EXECUTORS.filter((executor) => executor.builtin)
  for (const builtin of builtinExecutors) check(wb.store.one('SELECT 1 FROM executors WHERE id = ? AND builtin = 1', builtin.id) !== undefined, `缺少内置执行者 ${builtin.id}`)
  check(Number(wb.store.one('SELECT COUNT(*) AS count FROM executors WHERE builtin = 1').count) === builtinExecutors.length, '内置执行者数量不符')
  const types = new Map(wb.store.all('SELECT * FROM work_item_types').map((row) => [row.id, mapType(row)]))
  for (const type of types.values()) {
    const keys = new Set()
    for (const field of type.fields) {
      check(isObject(field) && /^[a-z][a-zA-Z0-9]{0,39}$/.test(field.key) && !keys.has(field.key), `类型 ${type.id} 的字段定义无效`)
      check(['text', 'number', 'date', 'select', 'boolean', 'url'].includes(field.kind), `类型 ${type.id} 的字段 ${field.key} 种类无效`)
      check(field.kind !== 'select' || (Array.isArray(field.options) && field.options.length > 0), `类型 ${type.id} 的字段 ${field.key} 缺少选项`)
      keys.add(field.key)
    }
  }
  for (const row of wb.store.all('SELECT * FROM projects')) check(row.target_date === null || isDate(row.target_date), `项目 ${row.id} 的日期无效`)
  for (const row of wb.store.all('SELECT s.key, s.next_seq, MAX(w.seq) AS max_seq FROM spaces s LEFT JOIN work_items w ON w.space_id = s.id GROUP BY s.id')) {
    check(row.max_seq === null || row.next_seq > row.max_seq, `空间 ${row.key} 的编号计数落后于已有编号`)
  }
  const keys = new Set()
  for (const row of wb.store.all('SELECT w.*, s.key AS space_key, p.space_id AS project_space FROM work_items w JOIN spaces s ON s.id = w.space_id LEFT JOIN projects p ON p.id = w.project_id')) {
    const type = types.get(row.type_id)
    check(row.planned_date === null || isDate(row.planned_date), `任务 ${row.id} 的计划日期无效`)
    check(row.project_id === null || row.project_space === row.space_id, `任务 ${row.id} 的项目不在同一空间`)
    check(type.base === 'issue' || (row.severity === null && row.root_cause === null), `任务 ${row.id} 不是缺陷却有严重度或根因`)
    try {
      assertFieldsBelong(type, JSON.parse(row.fields_json))
    } catch {
      check(false, `任务 ${row.id} 有类型之外的字段`)
    }
    keys.add(`${row.space_key}-${row.seq}`)
  }
  const stranded = wb.store.one("SELECT w.id FROM work_items w LEFT JOIN projects p ON p.id = w.project_id JOIN spaces s ON s.id = w.space_id WHERE w.status <> 'done' AND w.deleted_at IS NULL AND (p.status IN ('done', 'dropped') OR s.archived_at IS NOT NULL) LIMIT 1")
  check(stranded === undefined, `未结束的任务 ${stranded?.id} 属于已结束的项目或已归档的空间`)
  for (const row of wb.store.all('SELECT * FROM work_item_aliases')) check(/^[A-Z][A-Z0-9]{1,9}-\d+$/.test(row.key) && !keys.has(row.key), `旧编号 ${row.key} 无效或与现有编号冲突`)
  for (const row of wb.store.all('SELECT v.id, v.round, w.round AS item_round FROM verifications v JOIN work_items w ON w.id = v.item_id')) check(row.round <= row.item_round, `验证记录 ${row.id} 的轮次超前`)
  const duplicates = new Map(wb.store.all('SELECT id, duplicate_of FROM work_items WHERE duplicate_of IS NOT NULL').map((row) => [row.id, row.duplicate_of]))
  for (const start of duplicates.keys()) {
    const seen = new Set()
    for (let cursor = start; cursor !== undefined; cursor = duplicates.get(cursor)) {
      check(!seen.has(cursor), '重复关系成环')
      seen.add(cursor)
    }
  }
  const edges = wb.store.all('SELECT item_id, depends_on_id FROM dependencies')
  const indegree = new Map()
  for (const edge of edges) {
    indegree.set(edge.item_id, indegree.get(edge.item_id) ?? 0)
    indegree.set(edge.depends_on_id, (indegree.get(edge.depends_on_id) ?? 0) + 1)
  }
  const queue = [...indegree].filter(([, degree]) => degree === 0).map(([node]) => node)
  let visited = 0
  while (queue.length > 0) {
    const node = queue.pop()
    visited += 1
    for (const edge of edges.filter((entry) => entry.item_id === node)) {
      indegree.set(edge.depends_on_id, indegree.get(edge.depends_on_id) - 1)
      if (indegree.get(edge.depends_on_id) === 0) queue.push(edge.depends_on_id)
    }
  }
  check(visited === indegree.size, '依赖关系成环')
  const cycles = wb.store.all('SELECT * FROM cycles ORDER BY number')
  cycles.forEach((cycle, index) => {
    check(cycle.number === index + 1 && isDate(cycle.start_date) && isDate(cycle.end_date), `第 ${cycle.number} 期编号或日期无效`)
    check(index === 0 || cycle.start_date > cycles[index - 1].end_date, `第 ${cycle.number} 期与上一期重叠`)
    check((cycle.closed_at === null) === (index === cycles.length - 1), '只有最后一期可以进行中，且最后一期必须进行中')
  })
}

function adoptedTriage(wb, data, now) {
  const { space, workItems, resolutions, auditEvents } = adoptLegacyTriage({ spaces: data.spaces, workItems: data.workItems, resolutions: data.resolutions }, { now, id: () => wb.id() })
  return { ...data, spaces: space === null ? data.spaces : [...data.spaces, space], workItems, resolutions, auditEvents: [...data.auditEvents, ...auditEvents] }
}

function adoptedExecutors(wb, data, now) {
  const { executors, workItems, auditEvents } = adoptLegacyExecutors({ workItems: data.workItems }, { now, id: () => wb.id() })
  return { ...data, executors, workItems, auditEvents: [...data.auditEvents, ...auditEvents] }
}

function renamedPlainType(wb, data, now) {
  const { workItemTypes, auditEvents } = renamePlainType({ workItemTypes: data.workItemTypes }, { now, id: () => wb.id() })
  return { ...data, workItemTypes, auditEvents: [...data.auditEvents, ...auditEvents] }
}

// Older exports are brought to the current shape in schema order, the same
// steps an older database takes when it is opened.
function upgradedData(wb, raw, schemaVersion, now) {
  const triaged = schemaVersion < 4 ? adoptedTriage(wb, raw, now) : raw
  const named = schemaVersion < 5 ? adoptedExecutors(wb, triaged, now) : triaged
  return schemaVersion < 6 ? renamedPlainType(wb, named, now) : named
}

export function importData(wb, snapshot, actorValue) {
  const actor = wb.actor(actorValue)
  if (actor.kind !== 'human') fail('forbidden', '导入只能由用户在界面上操作')
  authorize(actor, 'write', '导入')
  closedObject(snapshot, ['format', 'formatVersion', 'schemaVersion', 'exportedAt', 'data'], 'snapshot')
  if (snapshot.format !== EXPORT_FORMAT || snapshot.formatVersion !== EXPORT_FORMAT_VERSION || !IMPORTABLE_SCHEMA_VERSIONS.includes(snapshot.schemaVersion)) {
    fail('unsupported-import', `只能导入 ${EXPORT_FORMAT} formatVersion ${EXPORT_FORMAT_VERSION} 的导出文件`)
  }
  if (json(snapshot).length > MAX_IMPORT_BYTES) fail('capacity', '导入文件不能超过 50 MB')
  const exported = exportedTables(snapshot.schemaVersion)
  const raw = closedObject(snapshot.data, exported.map(([name]) => name), 'snapshot.data')
  for (const [name] of exported) {
    if (!Array.isArray(raw[name]) || raw[name].length > 1_000_000 || !raw[name].every(isObject)) fail('bad-import', `${name} 不是有效数据集合`)
  }
  const now = wb.now()
  const data = upgradedData(wb, raw, snapshot.schemaVersion, now)
  return wb.store.transaction(() => {
    const occupied = OCCUPANCY.filter((table) => wb.store.one(`SELECT 1 FROM ${table} LIMIT 1`) !== undefined)
    if (occupied.length > 0) fail('import-not-empty', '只能在还没有内容时导入', { occupied })
    wb.store.db.exec('PRAGMA defer_foreign_keys = ON')
    for (const table of SEEDED) wb.store.run(`DELETE FROM ${table}`)
    const counts = {}
    for (const [name, table] of TABLES) {
      const rows = data[name]
      const names = importedColumns(wb, table, snapshot.schemaVersion)
      const statement = wb.store.db.prepare(`INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`)
      rows.forEach((row, index) => {
        closedObject(row, names, `${name}[${index}]`)
        const missing = names.filter((column) => !Object.hasOwn(row, column))
        if (missing.length > 0) fail('bad-import', `${name}[${index}] 缺少字段 ${missing.join(', ')}`)
        try {
          statement.run(...names.map((column) => row[column]))
        } catch (error) {
          fail('bad-import', `${name}[${index}] 不符合数据约束：${error.message}`)
        }
      })
      counts[name] = rows.length
    }
    if (snapshot.schemaVersion < 3) wb.store.db.exec(DERIVE_STARTED_AT)
    validateImported(wb)
    for (const row of wb.store.all('SELECT id FROM work_items')) reindexItem(wb, row.id)
    wb.audit('transfer', 'import', 'import', actor, undefined, { counts, sourceExportedAt: snapshot.exportedAt }, now)
    return { imported: true, counts, cursor: wb.commit('transfer', 'import', 'import', now) }
  })
}
