import { authorize } from './actor.js'
import { findSpace } from './definitions.js'
import { itemSummaries } from './items.js'
import { readSettings } from './settings.js'
import { closedObject, date, fail, id, json, oneOf, patchObject, stringList, text, version } from './validate.js'

const STATUSES = ['planned', 'active', 'paused', 'done', 'dropped']
const LIVE = ['planned', 'active', 'paused']

function assertTargetDate(wb, targetDate) {
  if (targetDate === null && readSettings(wb).requireProjectTargetDate) fail('bad-request', '项目目标日已设为必填：填写项目计划完成的日期', { requiredField: 'targetDate' })
}

export function mapProject(row) {
  return {
    id: row.id,
    spaceId: row.space_id,
    title: row.title,
    outcome: row.outcome,
    doneWhen: JSON.parse(row.done_when_json),
    status: row.status,
    targetDate: row.target_date,
    version: row.version,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function projectView(wb, row) {
  const counts = wb.store.one("SELECT COUNT(*) AS total, COALESCE(SUM(status = 'done'), 0) AS done FROM work_items WHERE project_id = ? AND deleted_at IS NULL", row.id)
  return { ...mapProject(row), progress: { total: Number(counts.total), done: Number(counts.done), open: Number(counts.total) - Number(counts.done) } }
}

function lockProject(wb, projectId, expectedVersion) {
  const row = wb.store.one('SELECT * FROM projects WHERE id = ?', projectId)
  if (row === undefined) fail('not-found', `找不到项目 ${projectId}`)
  if (row.version !== expectedVersion) fail('conflict', `项目「${row.title}」已被其他操作修改`, { expectedVersion, actualVersion: row.version })
  return row
}

// Informational only: Vora must ask which project to pause, writes never block.
function activeLimit(wb) {
  const active = Number(wb.store.one("SELECT COUNT(*) AS count FROM projects WHERE status = 'active'").count)
  const limit = readSettings(wb).activeProjectLimit
  return { active, limit, exceeded: active > limit }
}

const FIELDS = {
  title: (value) => text(value, 'title', { required: true, max: 200 }),
  outcome: (value) => text(value, 'outcome', { max: 2_000 }),
  doneWhen: (value) => stringList(value, 'doneWhen', { max: 20, itemMax: 500 }),
  targetDate: (value) => date(value, 'targetDate'),
}

export function createProjectInTransaction(wb, input, actor, now) {
  closedObject(input, ['spaceId', 'title', 'outcome', 'doneWhen', 'status', 'targetDate'], 'createProject')
  const space = findSpace(wb, id(input.spaceId, 'spaceId'), { active: true })
  const title = FIELDS.title(input.title)
  const outcome = FIELDS.outcome(input.outcome)
  const doneWhen = FIELDS.doneWhen(input.doneWhen)
  const targetDate = FIELDS.targetDate(input.targetDate)
  assertTargetDate(wb, targetDate)
  const status = input.status === undefined ? 'planned' : oneOf(input.status, LIVE, 'status')
  const projectId = wb.id()
  wb.store.run('INSERT INTO projects (id, space_id, title, outcome, done_when_json, status, target_date, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', projectId, space.id, title, outcome, json(doneWhen), status, targetDate, actor.label, now, now)
  const project = mapProject(wb.store.one('SELECT * FROM projects WHERE id = ?', projectId))
  wb.audit('project', projectId, 'create', actor, undefined, project, now)
  wb.commit('project', projectId, 'create', now)
  return projectId
}

export function createProject(wb, input, actorValue) {
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '新建项目')
  const now = wb.now()
  return wb.store.transaction(() => {
    const projectId = createProjectInTransaction(wb, input, actor, now)
    return { project: projectView(wb, wb.store.one('SELECT * FROM projects WHERE id = ?', projectId)), activeLimit: activeLimit(wb), cursor: wb.latestCursor() }
  })
}

export function updateProject(wb, input, actorValue) {
  closedObject(input, ['projectId', 'expectedVersion', 'patch'], 'updateProject')
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '修改项目')
  const projectId = id(input.projectId, 'projectId')
  const expectedVersion = version(input.expectedVersion)
  const patch = patchObject(input.patch, Object.keys(FIELDS))
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = mapProject(lockProject(wb, projectId, expectedVersion))
    const next = { ...before }
    for (const [key, value] of Object.entries(patch)) next[key] = FIELDS[key](value)
    if (patch.targetDate !== undefined) assertTargetDate(wb, next.targetDate)
    wb.store.run('UPDATE projects SET title = ?, outcome = ?, done_when_json = ?, target_date = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?', next.title, next.outcome, json(next.doneWhen), next.targetDate, now, projectId, expectedVersion)
    const row = wb.store.one('SELECT * FROM projects WHERE id = ?', projectId)
    wb.audit('project', projectId, 'update', actor, before, mapProject(row), now)
    wb.commit('project', projectId, 'update', now)
    return { project: projectView(wb, row), cursor: wb.latestCursor() }
  })
}

// Never cascades into items: dropping needs a decision per open item instead.
export function setProjectStatus(wb, input, actorValue) {
  closedObject(input, ['projectId', 'expectedVersion', 'status', 'dispositions'], 'setProjectStatus')
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '修改项目状态')
  const projectId = id(input.projectId, 'projectId')
  const expectedVersion = version(input.expectedVersion)
  const status = oneOf(input.status, STATUSES, 'status')
  if (status !== 'dropped' && input.dispositions !== undefined) fail('bad-request', '只有放弃项目时才需要 dispositions')
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = mapProject(lockProject(wb, projectId, expectedVersion))
    if (before.status === status) fail('conflict', `项目已经是 ${status}`)
    if (LIVE.includes(status) && findSpace(wb, before.spaceId).archivedAt !== null) fail('conflict', '空间已归档，不能重新开启其中的项目')
    const open = wb.store.all(`SELECT w.id, w.version, s.key || '-' || w.seq AS key, w.title FROM work_items w JOIN spaces s ON s.id = w.space_id WHERE w.project_id = ? AND w.status <> 'done' AND w.deleted_at IS NULL ORDER BY w.seq`, projectId)
    if (status === 'done' && open.length > 0) {
      fail('conflict', `项目还有 ${open.length} 个未结束的工作项：${open.map((row) => row.key).join('、')}`, { openItems: open.map((row) => row.key) })
    }
    if (status === 'dropped') {
      const dispositions = input.dispositions ?? []
      if (!Array.isArray(dispositions)) fail('bad-request', 'dispositions 必须是数组')
      const decided = new Map()
      for (const [index, entry] of dispositions.entries()) {
        closedObject(entry, ['itemId', 'expectedVersion', 'action', 'projectId'], `dispositions[${index}]`)
        const itemId = id(entry.itemId, `dispositions[${index}].itemId`)
        const action = oneOf(entry.action, ['move', 'detach'], `dispositions[${index}].action`)
        if (decided.has(itemId)) fail('bad-request', `工作项 ${itemId} 的去向重复`)
        if (action === 'move' && entry.projectId === projectId) fail('bad-request', '不能把工作项移回正在放弃的项目')
        if (action === 'detach' && entry.projectId !== undefined) fail('bad-request', 'detach 不带 projectId')
        decided.set(itemId, { ...entry, projectId: action === 'move' ? id(entry.projectId, `dispositions[${index}].projectId`) : null })
      }
      const missing = open.filter((row) => !decided.has(row.id))
      if (missing.length > 0) fail('bad-request', `放弃项目前须逐项决定去向：${missing.map((row) => row.key).join('、')}`, { undecided: missing.map((row) => row.key) })
      const extra = [...decided.keys()].filter((itemId) => !open.some((row) => row.id === itemId))
      if (extra.length > 0) fail('bad-request', `这些工作项不是项目里未结束的项：${extra.join('、')}`)
      for (const [itemId, entry] of decided) wb.updateItem({ itemId, expectedVersion: entry.expectedVersion, patch: { projectId: entry.projectId } }, actorValue)
    }
    wb.store.run('UPDATE projects SET status = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?', status, now, projectId, expectedVersion)
    const row = wb.store.one('SELECT * FROM projects WHERE id = ?', projectId)
    wb.audit('project', projectId, 'status', actor, before, mapProject(row), now)
    wb.commit('project', projectId, 'status', now)
    return { project: projectView(wb, row), activeLimit: activeLimit(wb), cursor: wb.latestCursor() }
  })
}

export function listProjects(wb, input = {}) {
  closedObject(input, ['spaceId', 'statuses'], 'listProjects')
  const clauses = []
  const params = []
  if (input.spaceId !== undefined) {
    clauses.push('space_id = ?')
    params.push(id(input.spaceId, 'spaceId'))
  }
  const statuses = input.statuses === undefined ? LIVE : stringList(input.statuses, 'statuses', { max: 5 }).map((status) => oneOf(status, STATUSES, 'statuses[]'))
  clauses.push(`status IN (${statuses.map(() => '?').join(', ')})`)
  params.push(...statuses)
  return {
    projects: wb.store.all(`SELECT * FROM projects WHERE ${clauses.join(' AND ')} ORDER BY updated_at DESC, id`, ...params).map((row) => projectView(wb, row)),
    activeLimit: activeLimit(wb),
    cursor: wb.latestCursor(),
  }
}

export function getProject(wb, input) {
  closedObject(input, ['projectId'], 'getProject')
  const projectId = id(input.projectId, 'projectId')
  const row = wb.store.one('SELECT * FROM projects WHERE id = ?', projectId)
  if (row === undefined) fail('not-found', `找不到项目 ${projectId}`)
  return { project: projectView(wb, row), items: itemSummaries(wb, 'w.project_id = ? AND w.deleted_at IS NULL', [projectId]), cursor: wb.latestCursor() }
}
