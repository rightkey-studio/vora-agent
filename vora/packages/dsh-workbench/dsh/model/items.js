import { authorize } from './actor.js'
import { cycleForPlan, ensureCurrentCycle } from './cycles.js'
import { assertFieldsBelong, assertRequiredFields, findExecutor, findSpace, findType, patchFields, splitFields } from './definitions.js'
import { HUMAN_EXECUTOR } from './schema.js'
import { readSettings } from './settings.js'
import {
  boolean, canonical, closedObject, date, fail, id, integer, isObject, json, MAX_TITLE, oneOf, optionalText, stringList, text, timestamp, version,
} from './validate.js'

const ITEM_SELECT = 'SELECT w.*, s.key AS space_key FROM work_items w JOIN spaces s ON s.id = w.space_id'
const KEY_PATTERN = /^([A-Za-z][A-Za-z0-9]{1,9})-(\d{1,9})$/

const ATTRIBUTES = {
  title: (value) => text(value, 'title', { required: true, max: MAX_TITLE }),
  body: (value) => text(value, 'body'),
  spaceId: (value) => id(value, 'spaceId'),
  projectId: (value) => (value === null ? null : id(value, 'projectId')),
  typeId: (value) => id(value, 'typeId'),
  priority: (value) => integer(value, 'priority', { min: 0, max: 4 }),
  severity: (value) => (value === null ? null : integer(value, 'severity', { min: 1, max: 4 })),
  executor: (value) => id(value, 'executor'),
  doneWhen: (value) => text(value, 'doneWhen', { max: 2_000 }),
  waitingReason: (value) => optionalText(value, 'waitingReason', 500),
  rootCause: (value) => optionalText(value, 'rootCause', 5_000),
  someday: (value) => boolean(value, 'someday'),
  plannedDate: (value) => date(value, 'plannedDate'),
  dueAt: (value) => timestamp(value, 'dueAt'),
  cycleId: (value) => (value === null ? null : id(value, 'cycleId')),
}
const PLANNING = ['plannedDate', 'cycleId', 'someday']
const ITEM_KEYS = [...Object.keys(ATTRIBUTES), 'fields', 'tags']

const COLUMNS = [
  ['spaceId', 'space_id'], ['seq', 'seq'], ['projectId', 'project_id'], ['typeId', 'type_id'], ['title', 'title'], ['body', 'body'],
  ['fields', 'fields_json', json], ['status', 'status'], ['resolutionId', 'resolution_id'], ['duplicateOf', 'duplicate_of'],
  ['severity', 'severity'], ['priority', 'priority'], ['executor', 'executor'], ['doneWhen', 'done_when'],
  ['waitingReason', 'waiting_reason'], ['rootCause', 'root_cause'], ['someday', 'someday', (value) => (value ? 1 : 0)],
  ['cycleId', 'cycle_id'], ['plannedDate', 'planned_date'], ['dueAt', 'due_at'], ['carryCount', 'carry_count'], ['round', 'round'],
  ['startedAt', 'started_at'], ['completedAt', 'completed_at'], ['deletedAt', 'deleted_at'],
]

function mapItem(row) {
  return {
    id: row.id,
    key: `${row.space_key}-${row.seq}`,
    spaceId: row.space_id,
    seq: row.seq,
    projectId: row.project_id,
    typeId: row.type_id,
    title: row.title,
    body: row.body,
    fields: JSON.parse(row.fields_json),
    status: row.status,
    resolutionId: row.resolution_id,
    duplicateOf: row.duplicate_of,
    severity: row.severity,
    priority: row.priority,
    executor: row.executor,
    doneWhen: row.done_when,
    waitingReason: row.waiting_reason,
    rootCause: row.root_cause,
    someday: row.someday === 1,
    cycleId: row.cycle_id,
    plannedDate: row.planned_date,
    dueAt: row.due_at,
    carryCount: row.carry_count,
    round: row.round,
    lastTouchedAt: row.last_touched_at,
    source: JSON.parse(row.source_json),
    idempotencyKey: row.idempotency_key,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    deletedAt: row.deleted_at,
  }
}

export function findItem(wb, itemId, { includeDeleted = false } = {}) {
  const row = wb.store.one(`${ITEM_SELECT} WHERE w.id = ?`, itemId)
  if (row === undefined || (!includeDeleted && row.deleted_at !== null)) fail('not-found', `找不到工作项 ${itemId}`)
  return mapItem(row)
}

export function resolveItemId(wb, ref) {
  const value = text(ref, 'itemId', { required: true, max: 100 })
  if (wb.store.one('SELECT 1 FROM work_items WHERE id = ?', value)) return value
  const match = KEY_PATTERN.exec(value)
  if (match !== null) {
    const key = `${match[1].toUpperCase()}-${Number(match[2])}`
    const current = wb.store.one('SELECT w.id FROM work_items w JOIN spaces s ON s.id = w.space_id WHERE s.key = ? AND w.seq = ?', key.split('-')[0], Number(match[2]))
    if (current !== undefined) return current.id
    const alias = wb.store.one('SELECT item_id FROM work_item_aliases WHERE key = ?', key)
    if (alias !== undefined) return alias.item_id
  }
  fail('not-found', `找不到工作项 ${value}`)
}

export function lockItem(wb, ref, expectedVersion, { includeDeleted = false } = {}) {
  const item = findItem(wb, resolveItemId(wb, ref), { includeDeleted })
  if (item.version !== expectedVersion) fail('conflict', `工作项 ${item.key} 已被其他操作修改`, { expectedVersion, actualVersion: item.version })
  return item
}

export function verificationRequired(item, type) {
  return type.requireVerification || item.executor !== HUMAN_EXECUTOR
}

function allocateSeq(wb, spaceId) {
  findSpace(wb, spaceId, { active: true })
  // Not a space edit: numbering must not conflict with renaming the space.
  return wb.store.one('UPDATE spaces SET next_seq = next_seq + 1 WHERE id = ? RETURNING next_seq - 1 AS seq', spaceId).seq
}

function normalizePatch(patch, allowed, name) {
  closedObject(patch, allowed, name)
  const result = {}
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'fields') {
      if (!isObject(value)) fail('bad-request', `${name}.fields 必须是对象`)
      result.fields = value
    } else if (key === 'tags') {
      result.tags = stringList(value, `${name}.tags`, { max: 10, itemMax: 40 })
    } else {
      result[key] = ATTRIBUTES[key](value)
    }
  }
  return result
}

// `entering` (create) checks type, required fields and cycle as new.
function nextState(wb, current, patch, { entering }) {
  const next = { ...current, ...patch }
  delete next.tags
  const typeChanged = patch.typeId !== undefined && patch.typeId !== current.typeId
  const type = findType(wb, next.typeId)
  if ((typeChanged || entering) && !type.enabled) fail('conflict', `类型「${type.name}」已停用`)
  next.fields = patch.fields === undefined ? current.fields : patchFields(type, current.fields, patch.fields)
  if (typeChanged || patch.fields !== undefined) assertFieldsBelong(type, next.fields)
  if (entering || typeChanged || patch.fields !== undefined) assertRequiredFields(type, next.fields)
  if (type.base !== 'issue' && (next.severity !== null || next.rootCause !== null)) fail('bad-request', '严重度和根因只属于缺陷类工作项')
  if (patch.spaceId !== undefined && patch.spaceId !== current.spaceId) findSpace(wb, next.spaceId, { active: true })
  if (entering || (patch.executor !== undefined && patch.executor !== current.executor)) findExecutor(wb, next.executor, { assignable: true })
  if (next.projectId !== null) {
    const project = wb.store.one('SELECT * FROM projects WHERE id = ?', next.projectId)
    if (project === undefined) fail('not-found', `找不到项目 ${next.projectId}`)
    if (project.space_id !== next.spaceId) fail('bad-request', '项目必须属于工作项所在的空间')
    if (next.projectId !== current.projectId && ['done', 'dropped'].includes(project.status)) fail('conflict', `项目「${project.title}」已结束`)
  }
  if (next.someday && next.plannedDate !== null) fail('bad-request', '「将来也许」的工作项不能有计划日期')
  // Only writes that decide the timing are checked, so turning the setting on
  // never blocks unrelated edits of items that predate it.
  if ((entering || patch.plannedDate !== undefined || patch.someday !== undefined) && next.status !== 'done' && !next.someday && next.plannedDate === null && readSettings(wb).requirePlannedDate) {
    fail('bad-request', '计划日期已设为必填：填写计划日期，或放进「将来也许」', { requiredField: 'plannedDate' })
  }
  if (entering || PLANNING.some((key) => patch[key] !== undefined)) {
    if (next.status === 'done') fail('conflict', '已结束的工作项不能重新排期')
    next.cycleId = cycleForPlan(ensureCurrentCycle(wb), { plannedDate: next.plannedDate, someday: next.someday, currentCycleId: current.cycleId, requestedCycleId: patch.cycleId })
  }
  return { next, type }
}

// Callers that already replaced tags pass `tagsBefore` so the audit shows them.
function persist(wb, before, next, actor, operation, now, { touch = true, tagsBefore, extra = { before: {}, after: {} } } = {}) {
  const changed = COLUMNS.filter(([key]) => json(before[key]) !== json(next[key]))
  const assignments = changed.map(([, column]) => `${column} = ?`)
  const values = changed.map(([key, , encode]) => (encode ? encode(next[key]) : next[key]))
  const result = wb.store.run(
    `UPDATE work_items SET ${[...assignments, 'version = version + 1', 'updated_at = ?', 'updated_by = ?', ...(touch ? ['last_touched_at = ?'] : [])].join(', ')} WHERE id = ? AND version = ?`,
    ...values, now, actor.label, ...(touch ? [now] : []), before.id, before.version,
  )
  if (Number(result.changes) !== 1) fail('conflict', `工作项 ${before.key} 已被其他操作修改`)
  const after = findItem(wb, before.id, { includeDeleted: true })
  const tags = tagLabels(wb, before.id)
  reindexItem(wb, before.id)
  wb.audit('item', before.id, operation, actor, { ...before, tags: tagsBefore ?? tags, ...extra.before }, { ...after, tags, ...extra.after }, now)
  wb.commit('item', before.id, operation, now)
  return after
}

export function updateItemState(wb, before, changes, actor, operation, now, options) {
  return persist(wb, before, { ...before, ...changes }, actor, operation, now, options)
}

function insert(wb, next, actor, now, tags) {
  wb.store.run(
    `INSERT INTO work_items (id, ${COLUMNS.map(([, column]) => column).join(', ')}, last_touched_at, source_json, idempotency_key, created_by, updated_by, created_at, updated_at)
     VALUES (?, ${COLUMNS.map(() => '?').join(', ')}, ?, ?, ?, ?, ?, ?, ?)`,
    next.id, ...COLUMNS.map(([key, , encode]) => (encode ? encode(next[key]) : next[key])), now, json(next.source), next.idempotencyKey, actor.label, actor.label, now, now,
  )
  if (tags !== undefined) assignTags(wb, next.id, tags, now)
  reindexItem(wb, next.id)
  const item = findItem(wb, next.id)
  wb.audit('item', next.id, 'create', actor, undefined, { ...item, tags: tagLabels(wb, next.id) }, now)
  wb.commit('item', next.id, 'create', now)
  return item
}

function assignTags(wb, itemId, labels, now) {
  const current = new Set(wb.store.all('SELECT t.label FROM item_tags it JOIN tags t ON t.id = it.tag_id WHERE it.item_id = ?', itemId).map((row) => row.label.toLowerCase()))
  const rows = labels.map((label) => ({ label, row: wb.store.one('SELECT * FROM tags WHERE label = ?', label) }))
  const unknown = rows.filter((entry) => entry.row === undefined).map((entry) => entry.label)
  if (unknown.length > 0) fail('bad-request', `标签不存在：${unknown.join('、')}。只能使用已有标签`, { unknownTags: unknown, missingDefinition: 'tag' })
  const archived = rows.filter((entry) => entry.row.archived_at !== null && !current.has(entry.row.label.toLowerCase())).map((entry) => entry.label)
  if (archived.length > 0) fail('bad-request', `标签已归档：${archived.join('、')}`)
  wb.store.run('DELETE FROM item_tags WHERE item_id = ?', itemId)
  for (const entry of rows) wb.store.run('INSERT INTO item_tags (item_id, tag_id, created_at) VALUES (?, ?, ?)', itemId, entry.row.id, now)
}

function tagLabels(wb, itemId) {
  return wb.store.all('SELECT t.label FROM item_tags it JOIN tags t ON t.id = it.tag_id WHERE it.item_id = ? ORDER BY t.label', itemId).map((row) => row.label)
}

export function reindexItem(wb, itemId) {
  wb.store.run('DELETE FROM work_item_search WHERE item_id = ?', itemId)
  const item = findItem(wb, itemId, { includeDeleted: true })
  if (item.deletedAt !== null) return
  const aliases = wb.store.all('SELECT key FROM work_item_aliases WHERE item_id = ? ORDER BY created_at', itemId).map((row) => row.key)
  wb.store.run('INSERT INTO work_item_search (item_id, keys, title, body, tags) VALUES (?, ?, ?, ?, ?)', itemId, [item.key, ...aliases].filter(Boolean).join(' '), item.title, item.body, tagLabels(wb, itemId).join(' '))
}

function blankItem(now) {
  return {
    id: undefined, spaceId: null, seq: null, projectId: null, typeId: 'task', title: '', body: '', fields: {}, status: 'todo',
    resolutionId: null, duplicateOf: null, severity: null, priority: 0, executor: HUMAN_EXECUTOR, doneWhen: '', waitingReason: null,
    rootCause: null, someday: false, cycleId: null, plannedDate: null, dueAt: null, carryCount: 0, round: 1,
    startedAt: null, completedAt: null, deletedAt: null, source: {}, idempotencyKey: null, lastTouchedAt: now,
  }
}

function idempotent(wb, actor, key) {
  if (key === null) return null
  const row = wb.store.one('SELECT id FROM work_items WHERE created_by = ? AND idempotency_key = ?', actor.label, key)
  return row === undefined ? null : row.id
}

function sourceObject(value) {
  if (value === undefined) return {}
  if (!isObject(value)) fail('bad-request', 'source 必须是对象')
  const source = canonical(value)
  if (json(source).length > 10_000) fail('bad-request', 'source 不能超过 10 KB')
  return source
}

export function createItemInTransaction(wb, input, actor, now) {
  closedObject(input, [...ITEM_KEYS, 'source', 'idempotencyKey'], 'createItem')
  const patch = normalizePatch(Object.fromEntries(Object.entries(input).filter(([key]) => ITEM_KEYS.includes(key))), ITEM_KEYS, 'createItem')
  if (patch.spaceId === undefined) fail('bad-request', 'spaceId 不能为空；不确定空间时先问用户')
  if (patch.title === undefined) fail('bad-request', 'title 不能为空')
  const idempotencyKey = optionalText(input.idempotencyKey, 'idempotencyKey', 200)
  const existing = idempotent(wb, actor, idempotencyKey)
  if (existing !== null) return { itemId: existing, created: false }
  const base = { ...blankItem(now), idempotencyKey, source: { origin: sourceObject(input.source) } }
  const { next } = nextState(wb, base, patch, { entering: true })
  next.id = wb.id()
  next.seq = allocateSeq(wb, next.spaceId)
  insert(wb, next, actor, now, patch.tags)
  return { itemId: next.id, created: true }
}

export function createItem(wb, input, actorValue) {
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '新建工作项')
  const now = wb.now()
  return wb.store.transaction(() => {
    const { itemId, created } = createItemInTransaction(wb, input, actor, now)
    return { item: itemDetail(wb, itemId), created, cursor: wb.latestCursor() }
  })
}

export function updateItem(wb, input, actorValue) {
  closedObject(input, ['itemId', 'expectedVersion', 'patch'], 'updateItem')
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '修改工作项')
  const expectedVersion = version(input.expectedVersion)
  const patch = normalizePatch(input.patch, ITEM_KEYS, 'patch')
  if (Object.keys(patch).length === 0) fail('bad-request', 'patch 不能为空')
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = lockItem(wb, input.itemId, expectedVersion)
    const moving = patch.spaceId !== undefined && patch.spaceId !== before.spaceId
    if (moving && patch.projectId === undefined && before.projectId !== null) fail('bad-request', '换空间时须同时更换或清除项目')
    const { next } = nextState(wb, before, patch, { entering: false })
    if (moving) {
      wb.store.run('INSERT INTO work_item_aliases (key, item_id, created_at) VALUES (?, ?, ?)', before.key, before.id, now)
      next.seq = allocateSeq(wb, next.spaceId)
    }
    const tagsBefore = tagLabels(wb, before.id)
    if (patch.tags !== undefined) assignTags(wb, before.id, patch.tags, now)
    persist(wb, before, next, actor, moving ? 'move' : 'update', now, { tagsBefore })
    return { item: itemDetail(wb, before.id), cursor: wb.latestCursor() }
  })
}

export function setItemDeleted(wb, input, actorValue) {
  closedObject(input, ['itemId', 'expectedVersion', 'deleted'], 'setItemDeleted')
  const actor = wb.actor(actorValue)
  const deleted = boolean(input.deleted, 'deleted')
  authorize(actor, 'write', deleted ? '删除工作项' : '恢复工作项')
  const expectedVersion = version(input.expectedVersion)
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = lockItem(wb, input.itemId, expectedVersion, { includeDeleted: true })
    if ((before.deletedAt !== null) === deleted) fail('conflict', deleted ? '工作项已删除' : '工作项未删除')
    if (deleted && before.executor === HUMAN_EXECUTOR) authorize(actor, 'quoted', '删除「我」执行的工作项')
    if (!deleted && before.status !== 'done') {
      if (findSpace(wb, before.spaceId).archivedAt !== null) fail('conflict', '空间已归档，不能恢复未结束的工作项')
      const project = before.projectId === null ? undefined : wb.store.one('SELECT * FROM projects WHERE id = ?', before.projectId)
      if (project !== undefined && ['done', 'dropped'].includes(project.status)) fail('conflict', `项目「${project.title}」已结束，不能恢复未结束的工作项`)
    }
    const after = persist(wb, before, { ...before, deletedAt: deleted ? now : null }, actor, deleted ? 'delete' : 'restore', now)
    return { item: itemDetail(wb, after.id, { includeDeleted: true }), cursor: wb.latestCursor() }
  })
}

function dayEntries(value, name) {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 50) fail('bad-request', `${name} 必须是最多 50 项的数组`)
  return value.map((entry, index) => {
    closedObject(entry, ['itemId', 'expectedVersion'], `${name}[${index}]`)
    return { itemId: text(entry.itemId, `${name}[${index}].itemId`, { required: true, max: 100 }), expectedVersion: version(entry.expectedVersion, `${name}[${index}].expectedVersion`) }
  })
}

// A day is planned whole or not at all; unchanged entries are skipped so
// re-planning does not refresh last_touched_at.
export function planDay(wb, input, actorValue) {
  closedObject(input, ['date', 'add', 'remove'], 'planDay')
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '安排计划')
  const add = dayEntries(input.add, 'add')
  const remove = dayEntries(input.remove, 'remove')
  if (add.length + remove.length === 0) fail('bad-request', 'add 和 remove 不能都为空')
  const today = wb.workDate()
  const day = input.date === undefined ? today : date(input.date, 'date') ?? fail('bad-request', 'date 必须是有效的 YYYY-MM-DD 日期')
  if (day < today) fail('bad-request', `只能安排今天（${today}）或以后的计划`)
  return wb.store.transaction(() => {
    const seen = new Set()
    for (const [entries, plannedDate] of [[add, day], [remove, null]]) {
      for (const entry of entries) {
        const itemId = resolveItemId(wb, entry.itemId)
        if (seen.has(itemId)) fail('bad-request', `工作项 ${entry.itemId} 在 add 和 remove 中重复出现`)
        seen.add(itemId)
        const current = findItem(wb, itemId).plannedDate
        if (plannedDate === null && current !== day) fail('bad-request', `工作项 ${entry.itemId} 不在 ${day} 的计划里`)
        if (current !== plannedDate) updateItem(wb, { itemId, expectedVersion: entry.expectedVersion, patch: { plannedDate } }, actorValue)
      }
    }
    return { date: day, items: itemSummaries(wb, 'w.planned_date = ? AND w.deleted_at IS NULL', [day]), cursor: wb.latestCursor() }
  })
}

function blockersOf(wb, itemId) {
  return wb.store.all(`${ITEM_SELECT} JOIN dependencies d ON d.depends_on_id = w.id WHERE d.item_id = ? AND w.status <> 'done' AND w.deleted_at IS NULL ORDER BY d.created_at`, itemId)
    .map((row) => ({ id: row.id, key: `${row.space_key}-${row.seq}`, title: row.title, status: row.status }))
}

// Dependency waiting is derived, never stored, so it cannot drift from facts.
function waitingOf(wb, item) {
  const blockedBy = blockersOf(wb, item.id)
  return { waiting: item.waitingReason !== null || blockedBy.length > 0, reason: item.waitingReason, blockedBy }
}

export function itemDetail(wb, itemId, { includeDeleted = false } = {}) {
  const item = findItem(wb, itemId, { includeDeleted })
  const type = findType(wb, item.typeId)
  const project = item.projectId === null ? null : wb.store.one('SELECT id, title, status, target_date FROM projects WHERE id = ?', item.projectId)
  const resolution = item.resolutionId === null ? null : wb.store.one('SELECT id, label, outcome FROM resolutions WHERE id = ?', item.resolutionId)
  const related = (sql) => wb.store.all(sql, item.id).map((row) => ({ id: row.id, key: `${row.space_key}-${row.seq}`, title: row.title, status: row.status, resolutionId: row.resolution_id, executor: row.executor, deleted: row.deleted_at !== null }))
  return {
    ...item,
    ...splitFields(type, item.fields),
    type: { id: type.id, name: type.name, base: type.base, fields: type.fields.filter((field) => !field.hidden).map(({ key, label, kind }) => ({ key, label, kind })) },
    verificationRequired: verificationRequired(item, type),
    project: project === undefined || project === null ? null : { id: project.id, title: project.title, status: project.status, targetDate: project.target_date },
    resolution: resolution === undefined || resolution === null ? null : { id: resolution.id, label: resolution.label, outcome: resolution.outcome },
    aliases: wb.store.all('SELECT key FROM work_item_aliases WHERE item_id = ? ORDER BY created_at', item.id).map((row) => row.key),
    tags: tagLabels(wb, item.id),
    checklist: wb.store.all('SELECT * FROM checklist_items WHERE item_id = ? ORDER BY position, created_at, id', item.id).map((row) => ({ id: row.id, text: row.text, done: row.done === 1, doneAt: row.done_at, position: row.position })),
    dependsOn: related(`${ITEM_SELECT} JOIN dependencies d ON d.depends_on_id = w.id WHERE d.item_id = ? ORDER BY d.created_at`),
    dependents: related(`${ITEM_SELECT} JOIN dependencies d ON d.item_id = w.id WHERE d.depends_on_id = ? ORDER BY d.created_at`),
    waiting: waitingOf(wb, item),
    verifications: wb.store.all('SELECT * FROM verifications WHERE item_id = ? ORDER BY created_at, rowid', item.id).map((row) => ({
      id: row.id, round: row.round, method: row.method, verifierKind: row.verifier_kind, verifierRef: row.verifier_ref, result: row.result,
      evidence: row.evidence, versionRef: row.version_ref, createdAt: row.created_at, current: row.round === item.round,
    })),
    occurrences: wb.store.all('SELECT * FROM occurrences WHERE item_id = ? ORDER BY occurred_at, created_at', item.id).map((row) => ({
      id: row.id, occurredAt: row.occurred_at, note: row.note, evidence: row.evidence, createdBy: row.created_by, createdAt: row.created_at,
    })),
  }
}

export function getItem(wb, input) {
  closedObject(input, ['itemId', 'includeDeleted'], 'getItem')
  const includeDeleted = input.includeDeleted === undefined ? false : boolean(input.includeDeleted, 'includeDeleted')
  return { item: itemDetail(wb, resolveItemId(wb, input.itemId), { includeDeleted }), cursor: wb.latestCursor() }
}

export function itemSummaries(wb, where, params, { limit = 500, offset = 0 } = {}) {
  return wb.store.all(
    `SELECT w.*, s.key AS space_key, t.name AS type_name, t.base AS type_base, t.require_verification,
       (SELECT COUNT(*) FROM dependencies d JOIN work_items b ON b.id = d.depends_on_id WHERE d.item_id = w.id AND b.status <> 'done' AND b.deleted_at IS NULL) AS blocked_count,
       (SELECT COUNT(*) FROM occurrences o WHERE o.item_id = w.id) AS occurrence_count
     FROM work_items w JOIN spaces s ON s.id = w.space_id JOIN work_item_types t ON t.id = w.type_id
     WHERE ${where} ORDER BY w.updated_at DESC, w.id LIMIT ? OFFSET ?`,
    ...params, limit, offset,
  ).map((row) => {
    const item = mapItem(row)
    const blockedCount = Number(row.blocked_count)
    return {
      ...item,
      typeName: row.type_name,
      typeBase: row.type_base,
      verificationRequired: verificationRequired(item, { requireVerification: row.require_verification === 1 }),
      blockedCount,
      occurrenceCount: Number(row.occurrence_count),
      waiting: item.waitingReason !== null || blockedCount > 0,
    }
  })
}

export function listItems(wb, input = {}) {
  closedObject(input, ['spaceId', 'projectId', 'typeId', 'statuses', 'includeDeleted', 'limit', 'offset'], 'listItems')
  const clauses = []
  const params = []
  if (input.includeDeleted !== true) clauses.push('w.deleted_at IS NULL')
  for (const [key, column] of [['spaceId', 'w.space_id'], ['projectId', 'w.project_id'], ['typeId', 'w.type_id']]) {
    if (input[key] !== undefined) {
      clauses.push(`${column} = ?`)
      params.push(id(input[key], key))
    }
  }
  if (input.statuses !== undefined) {
    const statuses = stringList(input.statuses, 'statuses', { max: 4 })
    for (const status of statuses) oneOf(status, ['todo', 'doing', 'verify', 'done'], 'statuses[]')
    clauses.push(`w.status IN (${statuses.map(() => '?').join(', ')})`)
    params.push(...statuses)
  }
  const limit = input.limit === undefined ? 100 : integer(input.limit, 'limit', { min: 1, max: 500 })
  const offset = input.offset === undefined ? 0 : integer(input.offset, 'offset', { min: 0 })
  return { items: itemSummaries(wb, clauses.length === 0 ? '1 = 1' : clauses.join(' AND '), params, { limit, offset }), cursor: wb.latestCursor() }
}
