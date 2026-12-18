import { authorize } from './actor.js'
import { createItemInTransaction, findItem } from './items.js'
import { addChecklistItemInTransaction, addDependencyInTransaction } from './links.js'
import { createProjectInTransaction } from './projects.js'
import { HUMAN_EXECUTOR } from './schema.js'
import { canonical, closedObject, fail, id, isObject, json, text } from './validate.js'

const DRAFT_LIFETIME = 24 * 60 * 60 * 1000
const DRY_RUN = Symbol('plan dry run')

function mapDraft(row) {
  return {
    id: row.id,
    payload: JSON.parse(row.payload_json),
    preview: row.preview,
    status: row.status,
    proposedBy: row.proposed_by,
    result: row.result_json === null ? null : JSON.parse(row.result_json),
    expiresAt: row.expires_at,
    version: row.version,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
  }
}

function ref(value, name) {
  const result = text(value, name, { required: true, max: 40 })
  if (!/^[a-z][a-z0-9-]{0,39}$/.test(result)) fail('bad-request', `${name} 只能含小写字母、数字和连字符`)
  return result
}

function normalizePlan(value) {
  closedObject(value, ['projects', 'items'], 'plan')
  const projects = value.projects ?? []
  const items = value.items ?? []
  if (!Array.isArray(projects) || projects.length > 10) fail('bad-request', 'plan.projects 最多 10 个')
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) fail('bad-request', 'plan.items 必须有 1 到 50 个工作项')
  const refs = new Set()
  const claim = (entryRef, name) => {
    if (refs.has(entryRef)) fail('bad-request', `${name} 重复：${entryRef}`)
    refs.add(entryRef)
  }
  const normalizedProjects = projects.map((entry, index) => {
    if (!isObject(entry)) fail('bad-request', `plan.projects[${index}] 必须是对象`)
    const { ref: projectRef, ...project } = entry
    claim(ref(projectRef, `plan.projects[${index}].ref`), 'ref')
    return { ref: projectRef, project }
  })
  const normalizedItems = items.map((entry, index) => {
    if (!isObject(entry)) fail('bad-request', `plan.items[${index}] 必须是对象`)
    const { ref: itemRef, projectRef, checklist = [], dependsOn = [], ...item } = entry
    if (itemRef !== undefined) claim(ref(itemRef, `plan.items[${index}].ref`), 'ref')
    if (projectRef !== undefined && !normalizedProjects.some((project) => project.ref === projectRef)) fail('bad-request', `plan.items[${index}].projectRef 不在计划里：${projectRef}`)
    if (projectRef !== undefined && item.projectId !== undefined) fail('bad-request', `plan.items[${index}] 不能同时有 projectRef 和 projectId`)
    if (!Array.isArray(checklist) || checklist.length > 20) fail('bad-request', `plan.items[${index}].checklist 最多 20 步`)
    if (!Array.isArray(dependsOn) || dependsOn.length > 20) fail('bad-request', `plan.items[${index}].dependsOn 最多 20 个`)
    return { ref: itemRef ?? null, projectRef: projectRef ?? null, checklist, dependsOn, item }
  })
  return canonical({ projects: normalizedProjects, items: normalizedItems })
}

function applyPlan(wb, plan, actor, now) {
  const created = new Map()
  const projectIds = plan.projects.map((entry) => {
    const projectId = createProjectInTransaction(wb, entry.project, actor, now)
    created.set(entry.ref, projectId)
    return projectId
  })
  const itemIds = plan.items.map((entry) => {
    const input = entry.projectRef === null ? entry.item : { ...entry.item, projectId: created.get(entry.projectRef) }
    const { itemId } = createItemInTransaction(wb, input, actor, now)
    if (entry.ref !== null) created.set(entry.ref, itemId)
    for (const step of entry.checklist) addChecklistItemInTransaction(wb, itemId, step, actor, now)
    return itemId
  })
  plan.items.forEach((entry, index) => {
    for (const target of entry.dependsOn) addDependencyInTransaction(wb, itemIds[index], created.get(target) ?? target, actor, now)
  })
  return { projectIds, itemIds, itemKeys: itemIds.map((itemId) => findItem(wb, itemId).key) }
}

function preview(wb, plan) {
  const spaceKey = (spaceId) => wb.store.one('SELECT key FROM spaces WHERE id = ?', spaceId)?.key ?? spaceId
  const lines = []
  for (const entry of plan.projects) lines.push(`项目「${entry.project.title}」· 空间 ${spaceKey(entry.project.spaceId)}`)
  for (const entry of plan.items) {
    const details = [`空间 ${spaceKey(entry.item.spaceId)}`]
    if (entry.projectRef !== null) details.push(`项目「${plan.projects.find((project) => project.ref === entry.projectRef).project.title}」`)
    if (entry.item.plannedDate !== undefined) details.push(`计划 ${entry.item.plannedDate}`)
    if (entry.item.executor !== undefined && entry.item.executor !== HUMAN_EXECUTOR) details.push(`${wb.store.one('SELECT label FROM executors WHERE id = ?', entry.item.executor).label} 执行`)
    if (entry.dependsOn.length > 0) details.push(`依赖 ${entry.dependsOn.join('、')}`)
    lines.push(`- ${entry.item.title}（${details.join(' · ')}）`)
    for (const step of entry.checklist) lines.push(`  - [ ] ${step}`)
  }
  return lines.join('\n')
}

// The plan is rehearsed in a savepoint that is always rolled back, so errors
// surface at preview while only the draft is written.
export function proposePlan(wb, input, actorValue) {
  closedObject(input, ['plan'], 'proposePlan')
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '预览计划')
  if (actor.kind === 'assistant' && actor.turnId === null) fail('bad-request', 'Assistant 预览计划时必须带 turnId')
  const plan = normalizePlan(input.plan)
  const draftId = wb.id()
  const now = wb.now()
  return wb.store.transaction(() => {
    try {
      wb.store.transaction(() => {
        applyPlan(wb, plan, actor, now)
        throw DRY_RUN
      })
    } catch (error) {
      if (error !== DRY_RUN) throw error
    }
    const summary = preview(wb, plan)
    wb.store.run('INSERT INTO plan_drafts (id, payload_json, preview, status, proposed_by, proposed_turn, expires_at, created_at, updated_at) VALUES (?, ?, ?, \'pending\', ?, ?, ?, ?, ?)', draftId, json(plan), summary, actor.label, actor.turnId, now + DRAFT_LIFETIME, now, now)
    wb.audit('plan', draftId, 'propose', actor, undefined, { plan, preview: summary }, now)
    wb.commit('plan', draftId, 'propose', now)
    return { draft: mapDraft(wb.store.one('SELECT * FROM plan_drafts WHERE id = ?', draftId)), cursor: wb.latestCursor() }
  })
}

export function commitPlan(wb, input, actorValue) {
  closedObject(input, ['draftId'], 'commitPlan')
  const actor = wb.actor(actorValue)
  authorize(actor, 'quoted', '提交计划')
  const draftId = id(input.draftId, 'draftId')
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = wb.store.one('SELECT * FROM plan_drafts WHERE id = ?', draftId)
    if (before === undefined) fail('not-found', `找不到计划草稿 ${draftId}`)
    if (before.status === 'committed') return { draft: mapDraft(before), result: JSON.parse(before.result_json), alreadyCommitted: true, cursor: wb.latestCursor() }
    if (before.status === 'cancelled') fail('conflict', '计划草稿已取消')
    if (now > before.expires_at) fail('expired', '计划草稿已过期，请重新预览')
    if (actor.kind === 'assistant' && (actor.turnId === null || actor.turnId === before.proposed_turn)) fail('forbidden', '计划只能在用户确认后的下一轮提交')
    const result = applyPlan(wb, JSON.parse(before.payload_json), actor, now)
    wb.store.run("UPDATE plan_drafts SET status = 'committed', result_json = ?, version = version + 1, updated_at = ?, decided_at = ? WHERE id = ? AND status = 'pending'", json(result), now, now, draftId)
    wb.audit('plan', draftId, 'commit', actor, mapDraft(before), result, now)
    wb.commit('plan', draftId, 'commit', now)
    return { draft: mapDraft(wb.store.one('SELECT * FROM plan_drafts WHERE id = ?', draftId)), result, alreadyCommitted: false, cursor: wb.latestCursor() }
  })
}

export function cancelPlan(wb, input, actorValue) {
  closedObject(input, ['draftId'], 'cancelPlan')
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '取消计划')
  const draftId = id(input.draftId, 'draftId')
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = wb.store.one('SELECT * FROM plan_drafts WHERE id = ?', draftId)
    if (before === undefined) fail('not-found', `找不到计划草稿 ${draftId}`)
    if (before.status !== 'pending') fail('conflict', '只能取消待确认的计划草稿')
    wb.store.run("UPDATE plan_drafts SET status = 'cancelled', version = version + 1, updated_at = ?, decided_at = ? WHERE id = ?", now, now, draftId)
    wb.audit('plan', draftId, 'cancel', actor, mapDraft(before), undefined, now)
    wb.commit('plan', draftId, 'cancel', now)
    return { draft: mapDraft(wb.store.one('SELECT * FROM plan_drafts WHERE id = ?', draftId)), cursor: wb.latestCursor() }
  })
}

export function getPlan(wb, input) {
  closedObject(input, ['draftId'], 'getPlan')
  const row = wb.store.one('SELECT * FROM plan_drafts WHERE id = ?', id(input.draftId, 'draftId'))
  if (row === undefined) fail('not-found', `找不到计划草稿 ${input.draftId}`)
  return { draft: mapDraft(row), cursor: wb.latestCursor() }
}
