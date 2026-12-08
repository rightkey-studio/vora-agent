import { authorize } from './actor.js'
import { boolean, closedObject, fail, id, isDate, isObject, json, oneOf, patchObject, text, version } from './validate.js'

const FIELD_KINDS = ['text', 'number', 'date', 'select', 'boolean', 'url']

function mapSpace(row) {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    brief: row.brief,
    nextSeq: row.next_seq,
    archivedAt: row.archived_at,
    version: row.version,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function mapType(row) {
  return {
    id: row.id,
    name: row.name,
    base: row.base,
    builtin: row.builtin === 1,
    enabled: row.enabled === 1,
    requireVerification: row.require_verification === 1,
    fields: JSON.parse(row.fields_json),
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapResolution(row) {
  return {
    id: row.id,
    label: row.label,
    outcome: row.outcome,
    appliesTo: row.applies_to,
    builtin: row.builtin === 1,
    archivedAt: row.archived_at,
    version: row.version,
  }
}

function mapTag(row) {
  return { id: row.id, label: row.label, archivedAt: row.archived_at, version: row.version }
}

function mapExecutor(row) {
  return { id: row.id, label: row.label, builtin: row.builtin === 1, archivedAt: row.archived_at, version: row.version }
}

export function findSpace(wb, spaceId, { active = false } = {}) {
  const row = wb.store.one('SELECT * FROM spaces WHERE id = ?', spaceId)
  if (row === undefined) fail('not-found', `找不到空间 ${spaceId}`)
  if (active && row.archived_at !== null) fail('conflict', `空间 ${row.key} 已归档`)
  return mapSpace(row)
}

export function findType(wb, typeId) {
  const row = wb.store.one('SELECT * FROM work_item_types WHERE id = ?', typeId)
  if (row === undefined) fail('not-found', `找不到工作项类型 ${typeId}`, { missingDefinition: 'type' })
  return mapType(row)
}

export function findResolution(wb, resolutionId) {
  const row = wb.store.one('SELECT * FROM resolutions WHERE id = ?', resolutionId)
  if (row === undefined) fail('not-found', `找不到结局 ${resolutionId}`, { missingDefinition: 'resolution' })
  return mapResolution(row)
}

// An archived executor stays on the items it already has, like a tag, but
// takes no new work.
export function findExecutor(wb, executorId, { assignable = false } = {}) {
  const row = wb.store.one('SELECT * FROM executors WHERE id = ?', executorId)
  if (row === undefined) fail('not-found', `找不到执行者 ${executorId}`, { missingDefinition: 'executor' })
  if (assignable && row.archived_at !== null) fail('conflict', `执行者「${row.label}」已归档`)
  return mapExecutor(row)
}

function lockRow(wb, table, rowId, expectedVersion, label) {
  const row = wb.store.one(`SELECT * FROM ${table} WHERE id = ?`, rowId)
  if (row === undefined) fail('not-found', `找不到${label} ${rowId}`)
  if (row.version !== expectedVersion) fail('conflict', `${label}已被其他操作修改`, { expectedVersion, actualVersion: row.version })
  return row
}

function spaceKey(value) {
  const key = text(value, 'key', { required: true, max: 10 }).toUpperCase()
  if (!/^[A-Z][A-Z0-9]{1,9}$/.test(key)) fail('bad-request', 'key 必须是 2 到 10 位、以字母开头的字母或数字', { field: 'key' })
  return key
}

export function createSpace(wb, input, actorValue) {
  closedObject(input, ['key', 'name', 'brief'], 'createSpace')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '新建空间')
  const key = spaceKey(input.key)
  const name = text(input.name, 'name', { required: true, max: 100 })
  const brief = text(input.brief, 'brief', { max: 2_000 })
  const spaceId = wb.id()
  const now = wb.now()
  return wb.store.transaction(() => {
    if (wb.store.one('SELECT 1 FROM spaces WHERE key = ?', key)) fail('conflict', `空间 key ${key} 已存在`, { field: 'key' })
    wb.store.run('INSERT INTO spaces (id, key, name, brief, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', spaceId, key, name, brief, actor.label, now, now)
    const space = findSpace(wb, spaceId)
    wb.audit('space', spaceId, 'create', actor, undefined, space, now)
    return { space, cursor: wb.commit('space', spaceId, 'create', now) }
  })
}

// The key is part of every display number and alias, so it never changes.
export function updateSpace(wb, input, actorValue) {
  closedObject(input, ['spaceId', 'expectedVersion', 'patch'], 'updateSpace')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '修改空间')
  const spaceId = id(input.spaceId, 'spaceId')
  const expectedVersion = version(input.expectedVersion)
  const patch = patchObject(input.patch, ['name', 'brief'])
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = mapSpace(lockRow(wb, 'spaces', spaceId, expectedVersion, '空间'))
    const name = patch.name === undefined ? before.name : text(patch.name, 'name', { required: true, max: 100 })
    const brief = patch.brief === undefined ? before.brief : text(patch.brief, 'brief', { max: 2_000 })
    wb.store.run('UPDATE spaces SET name = ?, brief = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?', name, brief, now, spaceId, expectedVersion)
    const space = findSpace(wb, spaceId)
    wb.audit('space', spaceId, 'update', actor, before, space, now)
    return { space, cursor: wb.commit('space', spaceId, 'update', now) }
  })
}

export function setSpaceArchived(wb, input, actorValue) {
  closedObject(input, ['spaceId', 'expectedVersion', 'archived'], 'setSpaceArchived')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '归档或恢复空间')
  const spaceId = id(input.spaceId, 'spaceId')
  const expectedVersion = version(input.expectedVersion)
  const archived = boolean(input.archived, 'archived')
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = mapSpace(lockRow(wb, 'spaces', spaceId, expectedVersion, '空间'))
    if ((before.archivedAt !== null) === archived) fail('conflict', archived ? '空间已归档' : '空间未归档')
    if (archived) {
      const open = Number(wb.store.one("SELECT COUNT(*) AS count FROM work_items WHERE space_id = ? AND status <> 'done' AND deleted_at IS NULL", spaceId).count)
      const live = Number(wb.store.one("SELECT COUNT(*) AS count FROM projects WHERE space_id = ? AND status IN ('planned', 'active', 'paused')", spaceId).count)
      if (open > 0 || live > 0) fail('conflict', `空间还有 ${open} 个未结束的工作项和 ${live} 个未结束的项目，不能归档`, { openItems: open, liveProjects: live })
    }
    wb.store.run('UPDATE spaces SET archived_at = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?', archived ? now : null, now, spaceId, expectedVersion)
    const space = findSpace(wb, spaceId)
    const operation = archived ? 'archive' : 'restore'
    wb.audit('space', spaceId, operation, actor, before, space, now)
    return { space, cursor: wb.commit('space', spaceId, operation, now) }
  })
}

function normalizeField(value, index) {
  const name = `fields[${index}]`
  closedObject(value, ['key', 'label', 'kind', 'required', 'options', 'hidden'], name)
  const key = text(value.key, `${name}.key`, { required: true, max: 40 })
  if (!/^[a-z][a-zA-Z0-9]{0,39}$/.test(key)) fail('bad-request', `${name}.key 必须以小写字母开头，只含字母和数字`)
  const field = {
    key,
    label: text(value.label, `${name}.label`, { required: true, max: 40 }),
    kind: oneOf(value.kind, FIELD_KINDS, `${name}.kind`),
    required: value.required === undefined ? false : boolean(value.required, `${name}.required`),
    hidden: value.hidden === undefined ? false : boolean(value.hidden, `${name}.hidden`),
  }
  if (field.kind === 'select') {
    if (!Array.isArray(value.options) || value.options.length === 0 || value.options.length > 50) fail('bad-request', `${name}.options 必须是 1 到 50 个选项`)
    field.options = [...new Set(value.options.map((option, optionIndex) => text(option, `${name}.options[${optionIndex}]`, { required: true, max: 40 })))]
  } else if (value.options !== undefined) {
    fail('bad-request', `${name} 只有 select 字段可以有 options`)
  }
  return field
}

// Fields are hidden, never removed, so stored values survive and come back.
function normalizeFields(value, previous = []) {
  if (!Array.isArray(value) || value.length > 30) fail('bad-request', 'fields 必须是最多 30 个字段的数组')
  const fields = value.map(normalizeField)
  const keys = new Set()
  for (const field of fields) {
    if (keys.has(field.key)) fail('bad-request', `字段 ${field.key} 重复`)
    keys.add(field.key)
  }
  for (const old of previous) {
    const next = fields.find((field) => field.key === old.key)
    if (next === undefined) fail('bad-request', `字段 ${old.key} 不能删除，只能隐藏`)
    if (next.kind !== old.kind) fail('bad-request', `字段 ${old.key} 的类型不能修改`)
  }
  return fields
}

function fieldValue(field, value) {
  const name = `fields.${field.key}`
  switch (field.kind) {
    case 'text':
      return text(value, name, { required: true, max: 5_000 })
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) fail('bad-request', `${name} 必须是数字`)
      return value
    case 'date':
      if (!isDate(value)) fail('bad-request', `${name} 必须是有效的 YYYY-MM-DD 日期`)
      return value
    case 'select':
      if (!field.options.includes(value)) fail('bad-request', `${name} 必须是 ${field.options.join('、')} 之一`)
      return value
    case 'boolean':
      return boolean(value, name)
    case 'url': {
      const raw = text(value, name, { required: true, max: 2_000 })
      let url
      try {
        url = new URL(raw)
      } catch {
        fail('bad-request', `${name} 不是有效链接`)
      }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') fail('bad-request', `${name} 只支持 http 或 https 链接`)
      return url.toString()
    }
  }
}

export function patchFields(type, current, patch) {
  if (!isObject(patch)) fail('bad-request', 'fields 必须是对象')
  const result = { ...current }
  for (const [key, value] of Object.entries(patch)) {
    const field = type.fields.find((entry) => entry.key === key)
    if (field === undefined) fail('bad-request', `类型「${type.name}」没有字段 ${key}`)
    if (field.hidden) fail('bad-request', `字段 ${field.label}（${key}）已隐藏，不能写入`)
    if (value === null) delete result[key]
    else result[key] = fieldValue(field, value)
  }
  return result
}

export function assertFieldsBelong(type, fields) {
  for (const key of Object.keys(fields)) {
    if (!type.fields.some((field) => field.key === key)) fail('bad-request', `字段 ${key} 不属于类型「${type.name}」，请先清除`)
  }
}

export function assertRequiredFields(type, fields) {
  const missing = type.fields.filter((field) => field.required && !field.hidden && !Object.hasOwn(fields, field.key))
  if (missing.length > 0) {
    fail('bad-request', `类型「${type.name}」缺少必填字段：${missing.map((field) => `${field.label}（${field.key}）`).join('、')}`, { missingFields: missing.map((field) => field.key) })
  }
}

export function splitFields(type, fields) {
  const hidden = new Set(type.fields.filter((field) => field.hidden).map((field) => field.key))
  const visible = {}
  const hiddenValues = {}
  for (const [key, value] of Object.entries(fields)) (hidden.has(key) ? hiddenValues : visible)[key] = value
  return { fields: visible, hiddenFields: hiddenValues }
}

export function createType(wb, input, actorValue) {
  closedObject(input, ['name', 'base', 'requireVerification', 'fields'], 'createType')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '新建工作项类型')
  const name = text(input.name, 'name', { required: true, max: 40 })
  const base = oneOf(input.base, ['normal', 'issue'], 'base')
  const requireVerification = base === 'issue' ? true : input.requireVerification === undefined ? false : boolean(input.requireVerification, 'requireVerification')
  if (base === 'issue' && input.requireVerification === false) fail('bad-request', '缺陷类工作项必须要求验证')
  const fields = normalizeFields(input.fields ?? [])
  const typeId = wb.id()
  const now = wb.now()
  return wb.store.transaction(() => {
    if (wb.store.one('SELECT 1 FROM work_item_types WHERE name = ? COLLATE NOCASE', name)) fail('conflict', `类型「${name}」已存在`)
    wb.store.run('INSERT INTO work_item_types (id, name, base, builtin, enabled, require_verification, fields_json, created_at, updated_at) VALUES (?, ?, ?, 0, 1, ?, ?, ?, ?)', typeId, name, base, requireVerification ? 1 : 0, json(fields), now, now)
    const type = findType(wb, typeId)
    wb.audit('type', typeId, 'create', actor, undefined, type, now)
    return { type, cursor: wb.commit('type', typeId, 'create', now) }
  })
}

// `base` is fixed: existing items rely on its severity and verification rules.
export function updateType(wb, input, actorValue) {
  closedObject(input, ['typeId', 'expectedVersion', 'patch'], 'updateType')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '修改工作项类型')
  const typeId = id(input.typeId, 'typeId')
  const expectedVersion = version(input.expectedVersion)
  const patch = patchObject(input.patch, ['name', 'enabled', 'requireVerification', 'fields'])
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = mapType(lockRow(wb, 'work_item_types', typeId, expectedVersion, '类型'))
    const name = patch.name === undefined ? before.name : text(patch.name, 'name', { required: true, max: 40 })
    const enabled = patch.enabled === undefined ? before.enabled : boolean(patch.enabled, 'enabled')
    const requireVerification = patch.requireVerification === undefined ? before.requireVerification : boolean(patch.requireVerification, 'requireVerification')
    const fields = patch.fields === undefined ? before.fields : normalizeFields(patch.fields, before.fields)
    if (before.builtin && !enabled) fail('bad-request', '内置类型不能停用')
    if (before.base === 'issue' && !requireVerification) fail('bad-request', '缺陷类工作项必须要求验证')
    if (wb.store.one('SELECT 1 FROM work_item_types WHERE name = ? COLLATE NOCASE AND id <> ?', name, typeId)) fail('conflict', `类型「${name}」已存在`)
    wb.store.run('UPDATE work_item_types SET name = ?, enabled = ?, require_verification = ?, fields_json = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?', name, enabled ? 1 : 0, requireVerification ? 1 : 0, json(fields), now, typeId, expectedVersion)
    const type = findType(wb, typeId)
    wb.audit('type', typeId, 'update', actor, before, type, now)
    return { type, cursor: wb.commit('type', typeId, 'update', now) }
  })
}

// The label is all a person sees in the status menu, so two must never match.
function assertResolutionLabelFree(wb, label, exceptId = '') {
  if (wb.store.one('SELECT 1 FROM resolutions WHERE label = ? AND id <> ?', label, exceptId)) fail('conflict', `结局「${label}」已存在`, { field: 'label' })
}

export function createResolution(wb, input, actorValue) {
  closedObject(input, ['label', 'outcome', 'appliesTo'], 'createResolution')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '新建结局')
  const label = text(input.label, 'label', { required: true, max: 40 })
  const outcome = oneOf(input.outcome, ['achieved', 'not_achieved'], 'outcome')
  const appliesTo = oneOf(input.appliesTo, ['normal', 'issue', 'work'], 'appliesTo')
  const resolutionId = wb.id()
  const now = wb.now()
  return wb.store.transaction(() => {
    assertResolutionLabelFree(wb, label)
    wb.store.run('INSERT INTO resolutions (id, label, outcome, applies_to, builtin, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)', resolutionId, label, outcome, appliesTo, now, now)
    const resolution = findResolution(wb, resolutionId)
    wb.audit('resolution', resolutionId, 'create', actor, undefined, resolution, now)
    return { resolution, cursor: wb.commit('resolution', resolutionId, 'create', now) }
  })
}

export function updateResolution(wb, input, actorValue) {
  closedObject(input, ['resolutionId', 'expectedVersion', 'patch'], 'updateResolution')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '修改结局')
  const resolutionId = id(input.resolutionId, 'resolutionId')
  const expectedVersion = version(input.expectedVersion)
  const patch = patchObject(input.patch, ['label', 'archived'])
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = mapResolution(lockRow(wb, 'resolutions', resolutionId, expectedVersion, '结局'))
    const label = patch.label === undefined ? before.label : text(patch.label, 'label', { required: true, max: 40 })
    const archived = patch.archived === undefined ? before.archivedAt !== null : boolean(patch.archived, 'archived')
    if (before.builtin && archived) fail('bad-request', '内置结局不能归档')
    assertResolutionLabelFree(wb, label, resolutionId)
    const archivedAt = archived ? before.archivedAt ?? now : null
    wb.store.run('UPDATE resolutions SET label = ?, archived_at = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?', label, archivedAt, now, resolutionId, expectedVersion)
    const resolution = findResolution(wb, resolutionId)
    wb.audit('resolution', resolutionId, 'update', actor, before, resolution, now)
    return { resolution, cursor: wb.commit('resolution', resolutionId, 'update', now) }
  })
}

export function createTag(wb, input, actorValue) {
  closedObject(input, ['label'], 'createTag')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '新建标签')
  const label = text(input.label, 'label', { required: true, max: 40 })
  const tagId = wb.id()
  const now = wb.now()
  return wb.store.transaction(() => {
    if (wb.store.one('SELECT 1 FROM tags WHERE label = ?', label)) fail('conflict', `标签「${label}」已存在`)
    wb.store.run('INSERT INTO tags (id, label, created_at, updated_at) VALUES (?, ?, ?, ?)', tagId, label, now, now)
    const tag = mapTag(wb.store.one('SELECT * FROM tags WHERE id = ?', tagId))
    wb.audit('tag', tagId, 'create', actor, undefined, tag, now)
    return { tag, cursor: wb.commit('tag', tagId, 'create', now) }
  })
}

export function updateTag(wb, input, actorValue) {
  closedObject(input, ['tagId', 'expectedVersion', 'patch'], 'updateTag')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '修改标签')
  const tagId = id(input.tagId, 'tagId')
  const expectedVersion = version(input.expectedVersion)
  const patch = patchObject(input.patch, ['label', 'archived'])
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = mapTag(lockRow(wb, 'tags', tagId, expectedVersion, '标签'))
    const label = patch.label === undefined ? before.label : text(patch.label, 'label', { required: true, max: 40 })
    const archived = patch.archived === undefined ? before.archivedAt !== null : boolean(patch.archived, 'archived')
    if (wb.store.one('SELECT 1 FROM tags WHERE label = ? AND id <> ?', label, tagId)) fail('conflict', `标签「${label}」已存在`)
    wb.store.run('UPDATE tags SET label = ?, archived_at = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?', label, archived ? before.archivedAt ?? now : null, now, tagId, expectedVersion)
    if (label !== before.label) for (const row of wb.store.all('SELECT item_id FROM item_tags WHERE tag_id = ?', tagId)) wb.reindexItem(row.item_id)
    const tag = mapTag(wb.store.one('SELECT * FROM tags WHERE id = ?', tagId))
    wb.audit('tag', tagId, 'update', actor, before, tag, now)
    return { tag, cursor: wb.commit('tag', tagId, 'update', now) }
  })
}

function assertExecutorLabelFree(wb, label, exceptId = '') {
  if (wb.store.one('SELECT 1 FROM executors WHERE label = ? AND id <> ?', label, exceptId)) fail('conflict', `执行者「${label}」已存在`, { field: 'label' })
}

export function createExecutor(wb, input, actorValue) {
  closedObject(input, ['label'], 'createExecutor')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '新建执行者')
  const label = text(input.label, 'label', { required: true, max: 40 })
  const executorId = wb.id()
  const now = wb.now()
  return wb.store.transaction(() => {
    assertExecutorLabelFree(wb, label)
    wb.store.run('INSERT INTO executors (id, label, builtin, created_at, updated_at) VALUES (?, ?, 0, ?, ?)', executorId, label, now, now)
    const executor = findExecutor(wb, executorId)
    wb.audit('executor', executorId, 'create', actor, undefined, executor, now)
    return { executor, cursor: wb.commit('executor', executorId, 'create', now) }
  })
}

export function updateExecutor(wb, input, actorValue) {
  closedObject(input, ['executorId', 'expectedVersion', 'patch'], 'updateExecutor')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '修改执行者')
  const executorId = id(input.executorId, 'executorId')
  const expectedVersion = version(input.expectedVersion)
  const patch = patchObject(input.patch, ['label', 'archived'])
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = mapExecutor(lockRow(wb, 'executors', executorId, expectedVersion, '执行者'))
    const label = patch.label === undefined ? before.label : text(patch.label, 'label', { required: true, max: 40 })
    const archived = patch.archived === undefined ? before.archivedAt !== null : boolean(patch.archived, 'archived')
    if (before.builtin && archived) fail('bad-request', '内置执行者不能归档')
    assertExecutorLabelFree(wb, label, executorId)
    wb.store.run('UPDATE executors SET label = ?, archived_at = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?', label, archived ? before.archivedAt ?? now : null, now, executorId, expectedVersion)
    const executor = findExecutor(wb, executorId)
    wb.audit('executor', executorId, 'update', actor, before, executor, now)
    return { executor, cursor: wb.commit('executor', executorId, 'update', now) }
  })
}

// Active spaces with their open work, for the space switcher.
export function spaceSummaries(wb) {
  return wb.store.all(
    `SELECT s.*, COUNT(w.id) AS open_count, COALESCE(SUM(t.base = 'issue'), 0) AS open_issue_count
     FROM spaces s
     LEFT JOIN work_items w ON w.space_id = s.id AND w.status <> 'done' AND w.deleted_at IS NULL
     LEFT JOIN work_item_types t ON t.id = w.type_id
     WHERE s.archived_at IS NULL GROUP BY s.id ORDER BY s.key`,
  ).map((row) => ({ ...mapSpace(row), openCount: Number(row.open_count), openIssueCount: Number(row.open_issue_count) }))
}

// Live items per tag; deleted items keep their tags but are not counted.
export function tagUsage(wb) {
  return Object.fromEntries(wb.store.all(
    `SELECT t.tag_id, COUNT(*) AS count FROM item_tags t JOIN work_items w ON w.id = t.item_id
     WHERE w.deleted_at IS NULL GROUP BY t.tag_id`,
  ).map((row) => [row.tag_id, Number(row.count)]))
}

// Live items per executor, as tags count theirs.
export function executorUsage(wb) {
  return Object.fromEntries(wb.store.all('SELECT executor, COUNT(*) AS count FROM work_items WHERE deleted_at IS NULL GROUP BY executor').map((row) => [row.executor, Number(row.count)]))
}

export function listDefinitions(wb) {
  return {
    spaces: wb.store.all('SELECT * FROM spaces ORDER BY archived_at IS NOT NULL, key').map(mapSpace),
    types: wb.store.all('SELECT * FROM work_item_types ORDER BY builtin DESC, name').map(mapType),
    resolutions: wb.store.all('SELECT * FROM resolutions ORDER BY builtin DESC, label').map(mapResolution),
    tags: wb.store.all('SELECT * FROM tags ORDER BY archived_at IS NOT NULL, label').map(mapTag),
    executors: wb.store.all('SELECT * FROM executors ORDER BY builtin DESC, archived_at IS NOT NULL, rowid').map(mapExecutor),
    cursor: wb.latestCursor(),
  }
}
