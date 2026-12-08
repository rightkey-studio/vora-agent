import { authorize } from './actor.js'
import { findResolution, findSpace, findType } from './definitions.js'
import { findItem, itemDetail, lockItem, resolveItemId, updateItemState, verificationRequired } from './items.js'
import { HUMAN_EXECUTOR } from './schema.js'
import { closedObject, fail, oneOf, optionalText, text, timestamp, version } from './validate.js'

const STATUSES = ['todo', 'doing', 'verify', 'done']

// Every fail and every reopen starts a new round, so older passes never count.
function hasCurrentPass(wb, item) {
  return wb.store.one("SELECT 1 FROM verifications WHERE item_id = ? AND round = ? AND result = 'pass' AND method <> 'ai_claim'", item.id, item.round) !== undefined
}

function assertDuplicateTarget(wb, item, ref) {
  const targetId = resolveItemId(wb, ref)
  if (targetId === item.id) fail('bad-request', '工作项不能重复于自己')
  const target = findItem(wb, targetId, { includeDeleted: true })
  if (target.deletedAt !== null) fail('conflict', `重复目标 ${target.key} 已删除`)
  for (let cursor = target, depth = 0; cursor.duplicateOf !== null; depth += 1) {
    if (cursor.duplicateOf === item.id || depth > 1_000) fail('conflict', '重复关系不能成环')
    cursor = findItem(wb, cursor.duplicateOf, { includeDeleted: true })
  }
  return targetId
}

function closeChanges(wb, before, type, input, actor, now) {
  if (before.status === 'done') fail('invalid-transition', `工作项 ${before.key} 已结束`)
  if (input.resolutionId === undefined) fail('bad-request', '关闭工作项必须指定结局')
  const resolution = findResolution(wb, text(input.resolutionId, 'resolutionId', { required: true, max: 100 }))
  if (resolution.archivedAt !== null) fail('conflict', `结局「${resolution.label}」已归档`)
  if (!['work', 'any', type.base].includes(resolution.appliesTo)) fail('invalid-transition', `结局「${resolution.label}」不适用于类型「${type.name}」`)
  if (resolution.id !== 'duplicate' && input.duplicateOf !== undefined) fail('bad-request', '只有「重复」结局可以指定 duplicateOf')
  const duplicateOf = resolution.id === 'duplicate' ? assertDuplicateTarget(wb, before, input.duplicateOf ?? fail('bad-request', '「重复」结局必须指定 duplicateOf')) : null
  const rootCause = input.rootCause === undefined ? before.rootCause : optionalText(input.rootCause, 'rootCause', 5_000)
  if (rootCause !== null && type.base !== 'issue') fail('bad-request', '根因只属于缺陷类工作项')
  if (resolution.id === 'fixed' && rootCause === null) fail('bad-request', '缺陷以「已修复」关闭时必须填写根因')
  if (resolution.outcome === 'achieved' && verificationRequired(before, type)) {
    if (before.status !== 'verify') fail('verification-required', '这个工作项需要验证：先进入验证阶段，再凭通过记录关闭')
    if (!hasCurrentPass(wb, before)) fail('verification-required', '关闭需要本轮至少一条非 AI 自报的通过记录')
  }
  if (before.executor === HUMAN_EXECUTOR) authorize(actor, 'quoted', '把「我」执行的工作项标为结束')
  return { status: 'done', resolutionId: resolution.id, duplicateOf, rootCause, completedAt: now }
}

function assertCanBeOpen(wb, item) {
  if (findSpace(wb, item.spaceId).archivedAt !== null) fail('conflict', '空间已归档，不能重新打开其中的工作项')
  const project = item.projectId === null ? undefined : wb.store.one('SELECT title, status FROM projects WHERE id = ?', item.projectId)
  if (project !== undefined && ['done', 'dropped'].includes(project.status)) fail('conflict', `项目「${project.title}」已结束，不能重新打开其中的工作项`)
}

// The first move into doing is the start; pausing back to todo or reopening
// keeps it, so the start always means when the work first began.
function startedAt(before, status, now) {
  return before.startedAt ?? (status === 'doing' ? now : null)
}

function moveChanges(wb, before, type, status, now) {
  const from = before.status
  if (from === 'done') {
    if (!['todo', 'doing'].includes(status)) fail('invalid-transition', '重新打开只能回到待办或进行中')
    assertCanBeOpen(wb, before)
    // A new "fixed" must state its own root cause.
    return { status, startedAt: startedAt(before, status, now), resolutionId: null, duplicateOf: null, completedAt: null, rootCause: null, round: before.round + 1 }
  }
  if ((from === 'todo' && status === 'doing') || (from === 'doing' && status === 'todo')) return { status, startedAt: startedAt(before, status, now) }
  if (from === 'doing' && status === 'verify') {
    if (!verificationRequired(before, type)) fail('invalid-transition', '只有要求验证的类型或由 Agent 执行的工作项进入验证阶段')
    return { status }
  }
  if (from === 'verify' && status === 'doing') fail('invalid-transition', '验证不通过请写入一条 result = fail 的验证记录，工作项会自动回到进行中')
  fail('invalid-transition', `不能从 ${from} 变为 ${status}`)
}

export function setStatus(wb, input, actorValue) {
  closedObject(input, ['itemId', 'expectedVersion', 'status', 'resolutionId', 'duplicateOf', 'rootCause'], 'setStatus')
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '修改工作项状态')
  const status = oneOf(input.status, STATUSES, 'status')
  const expectedVersion = version(input.expectedVersion)
  if (status !== 'done' && ['resolutionId', 'duplicateOf', 'rootCause'].some((key) => input[key] !== undefined)) fail('bad-request', '只有关闭时才能指定结局、重复目标或根因')
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = lockItem(wb, input.itemId, expectedVersion)
    const type = findType(wb, before.typeId)
    const changes = status === 'done' ? closeChanges(wb, before, type, input, actor, now) : moveChanges(wb, before, type, status, now)
    const operation = status === 'done' ? 'close' : before.status === 'done' ? 'reopen' : 'status'
    updateItemState(wb, before, changes, actor, operation, now)
    return { item: itemDetail(wb, before.id), cursor: wb.latestCursor() }
  })
}

export function addVerification(wb, input, actorValue) {
  closedObject(input, ['itemId', 'method', 'result', 'evidence', 'versionRef'], 'addVerification')
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '写验证记录')
  const method = oneOf(input.method, ['auto', 'device', 'review', 'ai_claim'], 'method')
  const result = oneOf(input.result, ['pass', 'fail'], 'result')
  const versionRef = optionalText(input.versionRef, 'versionRef', 200)
  let evidence = text(input.evidence, 'evidence', { max: 5_000 })
  let verifierKind
  if (actor.kind === 'human') {
    if (method === 'ai_claim') fail('bad-request', 'ai_claim 只用于 Assistant 自报')
    verifierKind = 'user'
  } else if (method === 'device' || method === 'review') {
    authorize(actor, 'quoted', '转述用户的验收结果')
    verifierKind = 'user'
    evidence = [actor.quote, evidence].filter(Boolean).join('\n\n')
  } else {
    if (method === 'auto' && evidence === '') fail('bad-request', '自动验证必须附证据')
    verifierKind = 'agent'
  }
  const now = wb.now()
  return wb.store.transaction(() => {
    const before = findItem(wb, resolveItemId(wb, input.itemId))
    if (!['doing', 'verify'].includes(before.status)) fail('invalid-transition', '只有进行中或验证中的工作项可以写验证记录')
    const verificationId = wb.id()
    wb.store.run(
      'INSERT INTO verifications (id, item_id, round, method, verifier_kind, verifier_ref, result, evidence, version_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      verificationId, before.id, before.round, method, verifierKind, actor.ref, result, evidence, versionRef, now,
    )
    const record = { id: verificationId, round: before.round, method, verifierKind, verifierRef: actor.ref, result, evidence, versionRef }
    const changes = result === 'fail' ? { round: before.round + 1, status: before.status === 'verify' ? 'doing' : before.status } : {}
    updateItemState(wb, before, changes, actor, `verification-${result}`, now, { extra: { before: {}, after: { verification: record } } })
    return { verification: record, item: itemDetail(wb, before.id), cursor: wb.latestCursor() }
  })
}

// The interface's review: a pass closes the item in the same transaction, so a
// pass is never left behind by a close that failed (for example a fix without
// a root cause). The person may state the root cause with the pass, since
// closing a fix needs one and they are often the one who knows it.
export function reviewItem(wb, input, actorValue) {
  closedObject(input, ['itemId', 'expectedVersion', 'result', 'method', 'rootCause'], 'reviewItem')
  const result = oneOf(input.result, ['pass', 'fail'], 'result')
  const method = input.method === undefined ? 'review' : oneOf(input.method, ['review', 'device'], 'method')
  if (result === 'fail' && input.rootCause !== undefined) fail('bad-request', '只有验收通过时才能填写根因')
  const expectedVersion = version(input.expectedVersion)
  return wb.store.transaction(() => {
    const before = lockItem(wb, input.itemId, expectedVersion)
    if (before.status !== 'verify') fail('invalid-transition', '只有验证中的工作项可以验收')
    const recorded = addVerification(wb, { itemId: before.id, method, result, evidence: '' }, actorValue)
    if (result === 'fail') return recorded
    const resolutionId = recorded.item.type.base === 'issue' ? 'fixed' : 'done'
    return { verification: recorded.verification, ...setStatus(wb, { itemId: before.id, expectedVersion: recorded.item.version, status: 'done', resolutionId, ...(input.rootCause === undefined ? {} : { rootCause: input.rootCause }) }, actorValue) }
  })
}

export function addOccurrence(wb, input, actorValue) {
  closedObject(input, ['itemId', 'occurredAt', 'note', 'evidence'], 'addOccurrence')
  const actor = wb.actor(actorValue)
  authorize(actor, 'write', '记录缺陷发生')
  const note = text(input.note, 'note', { required: true, max: 2_000 })
  const evidence = optionalText(input.evidence, 'evidence', 5_000)
  const now = wb.now()
  const occurredAt = timestamp(input.occurredAt, 'occurredAt') ?? now
  if (occurredAt > now) fail('bad-request', 'occurredAt 不能晚于现在')
  return wb.store.transaction(() => {
    const before = findItem(wb, resolveItemId(wb, input.itemId))
    if (findType(wb, before.typeId).base !== 'issue') fail('bad-request', '只有缺陷类工作项记录发生')
    const occurrenceId = wb.id()
    wb.store.run('INSERT INTO occurrences (id, item_id, occurred_at, note, evidence, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', occurrenceId, before.id, occurredAt, note, evidence, actor.label, now)
    const record = { id: occurrenceId, occurredAt, note, evidence }
    updateItemState(wb, before, {}, actor, 'occurrence', now, { extra: { before: {}, after: { occurrence: record } } })
    return { occurrence: record, item: itemDetail(wb, before.id), cursor: wb.latestCursor() }
  })
}
