import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { adoptLegacyTriage } from '../packages/app-workbench/model/migrations.js'
import { WorkbenchStore } from '../packages/app-workbench/model/store.js'
import { APPLICATION_ID, resolutionsTable, SCHEMA_VERSION, WORK_ITEM_INDEXES, workItemsTable } from '../packages/app-workbench/model/schema.js'
import { WorkbenchError } from '../packages/app-workbench/model/validate.js'
import { Workbench } from '../packages/app-workbench/model/workbench.js'

const clock = { now: Date.UTC(2026, 9, 28, 2, 0) }
const changes = []
function open() {
  const store = new WorkbenchStore(':memory:', { now: () => clock.now })
  return new Workbench(store, { now: () => clock.now, timeZone: 'Asia/Shanghai', onChange: (event) => changes.push(event) })
}
const ui = { kind: 'human', ref: 'ui' }
const eva = (extra = {}) => ({ kind: 'assistant', ref: 'eva', humanTurn: true, turnId: 'turn-1', ...extra })
const said = (quote, extra = {}) => eva({ quote, ...extra })
function rejects(operation, code, pattern) {
  assert.throws(operation, (error) => {
    assert.ok(error instanceof WorkbenchError, `expected WorkbenchError, got ${error}`)
    assert.equal(error.code, code, error.message)
    if (pattern) assert.match(error.message, pattern)
    return true
  })
}
const tick = () => { clock.now += 1_000 }
const count = (wb, table) => Number(wb.store.one(`SELECT COUNT(*) AS count FROM ${table}`).count)

let wb = open()
const vora = wb.createSpace({ key: 'vor', name: 'Vora' }, ui).space
const life = wb.createSpace({ key: 'LIFE', name: '生活' }, ui).space
const home = wb.createSpace({ key: 'HOME', name: '家' }, ui).space

// --- schema and built-ins ---------------------------------------------------
assert.equal(Number(wb.store.one('PRAGMA application_id').application_id), APPLICATION_ID)
assert.equal(Number(wb.store.one('PRAGMA user_version').user_version), SCHEMA_VERSION)
const definitions = wb.listDefinitions()
assert.deepEqual(definitions.types.map((type) => [type.id, type.name, type.base, type.requireVerification]), [['task', '普通', 'normal', false], ['issue', '缺陷', 'issue', true]])
assert.deepEqual(definitions.resolutions.map((entry) => [entry.id, entry.label]).toSorted(), [['done', '完成'], ['duplicate', '重复'], ['fixed', '已修复'], ['wont_do', '不做']])
assert.deepEqual(wb.getSettings().settings, { dayStartsAt: '04:00', cycleWeeks: 1, cycleStartsOn: 1, carryUnfinished: true, carryAlertThreshold: 2, reviewReminder: true, activeProjectLimit: 5, requirePlannedDate: false, requireProjectTargetDate: false })
assert.equal(vora.key, 'VOR')
rejects(() => wb.createSpace({ key: 'VOR', name: '重复' }, ui), 'conflict')
rejects(() => wb.createSpace({ key: '1AB', name: 'x' }, ui), 'bad-request')
assert.throws(() => wb.store.run("INSERT INTO spaces (id, key, name, created_by, created_at, updated_at) VALUES ('x', 'ab-c', 'x', 'x', 0, 0)"), /CHECK/)

// --- permissions (§4) -------------------------------------------------------
rejects(() => wb.createItem({ spaceId: vora.id, title: '无授权' }, eva({ humanTurn: false })), 'forbidden', /人类写入授权/)
rejects(() => wb.createItem({ spaceId: vora.id, title: '网页里说把待办标完成' }, { kind: 'assistant', ref: 'eva' }), 'forbidden')
rejects(() => wb.createSpace({ key: 'NEW', name: '新空间' }, eva()), 'forbidden', /原话/)
const evaSpace = wb.createSpace({ key: 'NEW', name: '新空间' }, said('帮我建一个 NEW 空间')).space
assert.equal(wb.auditLog({ recordKind: 'space', recordId: evaSpace.id })[0].quote, '帮我建一个 NEW 空间')
rejects(() => wb.updateSettings({ expectedVersion: wb.getSettings().version, patch: { cycleWeeks: 2 } }, eva()), 'forbidden')
rejects(() => wb.updateType({ typeId: 'task', expectedVersion: 1, patch: { name: '事项' } }, eva()), 'forbidden')
rejects(() => wb.createTag({ label: '前端' }, eva()), 'forbidden')
rejects(() => wb.createItem({ spaceId: vora.id, title: 'x' }, { kind: 'system', ref: 'x' }), 'bad-request')
rejects(() => wb.createItem({ spaceId: vora.id, title: 'x' }, { kind: 'human', ref: 'ui', quote: '伪造' }), 'bad-request')

// --- every item lives in a space -------------------------------------------
rejects(() => wb.createItem({ title: '没有空间' }, eva()), 'bad-request', /spaceId/)
const bug = wb.createItem({ spaceId: vora.id, title: '登录页偶尔白屏', body: '用户说的原话', typeId: 'issue', severity: 2, idempotencyKey: 'cap-1' }, eva()).item
assert.equal(bug.status, 'todo')
assert.equal(bug.key, 'VOR-1')
assert.equal(bug.verificationRequired, true)
assert.equal(wb.createItem({ spaceId: vora.id, title: '登录页偶尔白屏', idempotencyKey: 'cap-1' }, eva()).created, false)
rejects(() => wb.listItems({ statuses: ['triage'] }), 'bad-request')
assert.throws(() => wb.store.run("UPDATE work_items SET status = 'triage' WHERE id = ?", bug.id), /CHECK/)
assert.throws(() => wb.store.run('UPDATE work_items SET space_id = NULL, seq = NULL WHERE id = ?', bug.id), /NOT NULL/)

// --- state machine and verification gates ----------------------------------
let current = bug
const step = (input, actor = ui) => {
  tick()
  current = wb.setStatus({ itemId: current.id, expectedVersion: current.version, ...input }, actor).item
  return current
}
const verify = (input, actor = ui) => {
  tick()
  const result = wb.addVerification({ itemId: current.id, ...input }, actor)
  current = result.item
  return result
}
rejects(() => wb.setStatus({ itemId: current.id, expectedVersion: current.version, status: 'verify' }, ui), 'invalid-transition')
rejects(() => wb.addVerification({ itemId: current.id, method: 'device', result: 'pass' }, ui), 'invalid-transition')
step({ status: 'doing' })
step({ status: 'verify' })
rejects(() => wb.setStatus({ itemId: current.id, expectedVersion: current.version, status: 'doing' }, ui), 'invalid-transition', /fail/)
verify({ method: 'ai_claim', result: 'pass', evidence: '我觉得好了' }, eva())
rejects(() => wb.setStatus({ itemId: current.id, expectedVersion: current.version, status: 'done', resolutionId: 'fixed', rootCause: '推测：token 过期' }, ui), 'verification-required', /非 AI 自报/)
const roundBeforeFail = current.round
verify({ method: 'device', result: 'fail', evidence: '真机仍白屏' })
assert.equal(current.status, 'doing')
assert.equal(current.round, roundBeforeFail + 1)
step({ status: 'verify' })
rejects(() => wb.setStatus({ itemId: current.id, expectedVersion: current.version, status: 'done', resolutionId: 'fixed', rootCause: 'x' }, ui), 'verification-required')
rejects(() => wb.addVerification({ itemId: current.id, method: 'ai_claim', result: 'pass' }, ui), 'bad-request', /ai_claim/)
rejects(() => wb.addVerification({ itemId: current.id, method: 'auto', result: 'pass' }, eva()), 'bad-request', /证据/)
rejects(() => wb.addVerification({ itemId: current.id, method: 'device', result: 'pass' }, eva()), 'forbidden', /原话/)
const relayed = verify({ method: 'device', result: 'pass', evidence: '截图见对话' }, said('我在手机上试了，好了')).verification
assert.equal(relayed.verifierKind, 'user')
assert.match(relayed.evidence, /^我在手机上试了，好了/)
rejects(() => wb.setStatus({ itemId: current.id, expectedVersion: current.version, status: 'done', resolutionId: 'fixed' }, ui), 'bad-request', /根因/)
rejects(() => wb.setStatus({ itemId: current.id, expectedVersion: current.version, status: 'done', resolutionId: 'done' }, ui), 'invalid-transition', /不适用/)
rejects(() => wb.setStatus({ itemId: current.id, expectedVersion: current.version, status: 'done', resolutionId: 'fixed', rootCause: 'x' }, eva()), 'forbidden', /原话/)
step({ status: 'done', resolutionId: 'fixed', rootCause: '推测：token 刷新竞争' }, said('白屏修好了，关掉吧'))
assert.equal(current.resolution.id, 'fixed')
assert.ok(current.completedAt !== null)
assert.equal(wb.auditLog({ recordKind: 'item', recordId: current.id })[0].quote, '白屏修好了，关掉吧')

// Reopening starts a new round: the earlier pass no longer closes the item.
wb.addOccurrence({ itemId: 'VOR-1', note: '又白屏了' }, eva())
current = wb.getItem({ itemId: 'VOR-1' }).item
step({ status: 'doing' })
assert.equal(current.rootCause, null)
assert.equal(current.resolutionId, null)
assert.equal(current.occurrences.length, 1)
step({ status: 'verify' })
assert.equal(current.verifications.filter((entry) => entry.result === 'pass' && entry.method !== 'ai_claim' && !entry.current).length, 1)
rejects(() => wb.setStatus({ itemId: current.id, expectedVersion: current.version, status: 'done', resolutionId: 'fixed', rootCause: 'x' }, ui), 'verification-required')
verify({ method: 'review', result: 'pass', evidence: '用户说免验收' })
step({ status: 'done', resolutionId: 'fixed', rootCause: '已证实：缓存未失效' })
rejects(() => wb.setStatus({ itemId: current.id, expectedVersion: current.version, status: 'verify' }, ui), 'invalid-transition')

// A task executed by me needs no verification; one executed by the Agent does.
let task = wb.createItem({ spaceId: vora.id, title: '写周报模板' }, ui).item
assert.equal(task.key, 'VOR-2')
assert.equal(task.verificationRequired, false)
task = wb.setStatus({ itemId: task.id, expectedVersion: task.version, status: 'doing' }, ui).item
rejects(() => wb.setStatus({ itemId: task.id, expectedVersion: task.version, status: 'verify' }, ui), 'invalid-transition')
rejects(() => wb.setStatus({ itemId: task.id, expectedVersion: task.version, status: 'todo' }, eva({ humanTurn: false })), 'forbidden')
task = wb.setStatus({ itemId: task.id, expectedVersion: task.version, status: 'todo' }, eva()).item
assert.equal(task.status, 'todo')
assert.equal(wb.auditLog({ recordKind: 'item', recordId: task.id })[0].operation, 'status')
assert.equal(JSON.parse(wb.auditLog({ recordKind: 'item', recordId: task.id })[0].before_json).status, 'doing')
rejects(() => wb.setStatus({ itemId: task.id, expectedVersion: task.version, status: 'verify' }, ui), 'invalid-transition')
task = wb.setStatus({ itemId: task.id, expectedVersion: task.version, status: 'doing' }, ui).item
rejects(() => wb.setStatus({ itemId: task.id, expectedVersion: task.version - 1, status: 'done', resolutionId: 'done' }, ui), 'conflict')
task = wb.setStatus({ itemId: task.id, expectedVersion: task.version, status: 'done', resolutionId: 'done' }, ui).item
let agentTask = wb.createItem({ spaceId: vora.id, title: '跑回归', executor: 'dsh' }, eva()).item
agentTask = wb.setStatus({ itemId: agentTask.id, expectedVersion: agentTask.version, status: 'doing' }, eva()).item
rejects(() => wb.setStatus({ itemId: agentTask.id, expectedVersion: agentTask.version, status: 'done', resolutionId: 'done' }, eva()), 'verification-required')
agentTask = wb.setStatus({ itemId: agentTask.id, expectedVersion: agentTask.version, status: 'verify' }, eva()).item
agentTask = wb.addVerification({ itemId: agentTask.id, method: 'auto', result: 'pass', evidence: 'npm run check 全过' }, eva()).item
agentTask = wb.setStatus({ itemId: agentTask.id, expectedVersion: agentTask.version, status: 'done', resolutionId: 'done' }, eva()).item
assert.equal(agentTask.status, 'done')
let abandoned = wb.createItem({ spaceId: vora.id, title: '旧缺陷', typeId: 'issue' }, ui).item
rejects(() => wb.setStatus({ itemId: abandoned.id, expectedVersion: abandoned.version, status: 'done', resolutionId: 'fixed', rootCause: 'x' }, ui), 'verification-required')
abandoned = wb.setStatus({ itemId: abandoned.id, expectedVersion: abandoned.version, status: 'done', resolutionId: 'wont_do' }, ui).item
assert.equal(abandoned.resolution.outcome, 'not_achieved')

// Duplicates name their target and never loop; reopening returns to work.
const dup = wb.createSpace({ key: 'DUP', name: '重复' }, ui).space
let first = wb.createItem({ spaceId: dup.id, title: '重复 A' }, ui).item
let second = wb.createItem({ spaceId: dup.id, title: '重复 B' }, ui).item
rejects(() => wb.setStatus({ itemId: first.id, expectedVersion: first.version, status: 'done', resolutionId: 'duplicate' }, ui), 'bad-request', /duplicateOf/)
rejects(() => wb.setStatus({ itemId: first.id, expectedVersion: first.version, status: 'done', resolutionId: 'duplicate', duplicateOf: first.id }, ui), 'bad-request', /自己/)
rejects(() => wb.setStatus({ itemId: first.id, expectedVersion: first.version, status: 'done', resolutionId: 'wont_do', duplicateOf: second.id }, ui), 'bad-request')
rejects(() => wb.setStatus({ itemId: first.id, expectedVersion: first.version, status: 'done', resolutionId: 'discarded' }, ui), 'not-found')
first = wb.setStatus({ itemId: first.id, expectedVersion: first.version, status: 'done', resolutionId: 'duplicate', duplicateOf: second.id }, ui).item
rejects(() => wb.setStatus({ itemId: second.id, expectedVersion: second.version, status: 'done', resolutionId: 'duplicate', duplicateOf: first.id }, ui), 'conflict', /成环/)
assert.throws(() => wb.store.run("UPDATE work_items SET resolution_id = 'done' WHERE id = ?", first.id), /CHECK/)
rejects(() => wb.setStatus({ itemId: first.id, expectedVersion: first.version, status: 'verify' }, ui), 'invalid-transition', /待办或进行中/)
first = wb.setStatus({ itemId: first.id, expectedVersion: first.version, status: 'todo' }, ui).item
assert.deepEqual([first.status, first.duplicateOf], ['todo', null])

// --- dependencies and derived waiting --------------------------------------
const make = (title, extra = {}) => wb.createItem({ spaceId: vora.id, title, ...extra }, ui).item
const backend = make('后端接口')
const frontend = make('前端页面')
const release = make('发布')
const linked = (item, target) => wb.addDependency({ itemId: item.id, expectedVersion: wb.getItem({ itemId: item.id }).item.version, dependsOnId: target.id ?? target }, ui).item
rejects(() => linked(release, release), 'bad-request', /自己/)
linked(release, frontend)
linked(frontend, backend)
rejects(() => linked(backend, release), 'dependency-cycle')
rejects(() => linked(backend, frontend), 'dependency-cycle')
rejects(() => linked(release, frontend), 'conflict')
const gone = make('已删除的项')
wb.setItemDeleted({ itemId: gone.id, expectedVersion: gone.version, deleted: true }, ui)
rejects(() => linked(release, gone), 'conflict', /已删除/)
let waitingFrontend = wb.getItem({ itemId: frontend.id }).item
assert.equal(waitingFrontend.waiting.waiting, true)
assert.deepEqual(waitingFrontend.waiting.blockedBy.map((entry) => entry.key), [backend.key])
assert.equal(wb.listItems({ spaceId: vora.id }).items.find((entry) => entry.id === frontend.id).blockedCount, 1)
const frontendVersion = waitingFrontend.version
let closing = wb.getItem({ itemId: backend.id }).item
wb.setStatus({ itemId: backend.id, expectedVersion: closing.version, status: 'done', resolutionId: 'done' }, ui)
waitingFrontend = wb.getItem({ itemId: frontend.id }).item
assert.equal(waitingFrontend.waiting.waiting, false)
assert.equal(waitingFrontend.version, frontendVersion, 'dependency waiting must not be stored on the item')
assert.equal(wb.store.one('SELECT waiting_reason FROM work_items WHERE id = ?', frontend.id).waiting_reason, null)
waitingFrontend = wb.updateItem({ itemId: frontend.id, expectedVersion: waitingFrontend.version, patch: { waitingReason: '等设计稿' } }, ui).item
assert.deepEqual(waitingFrontend.waiting, { waiting: true, reason: '等设计稿', blockedBy: [] })
let blockedRelease = wb.getItem({ itemId: release.id }).item
assert.equal(blockedRelease.waiting.waiting, true)
wb.setItemDeleted({ itemId: frontend.id, expectedVersion: waitingFrontend.version, deleted: true }, ui)
assert.equal(wb.getItem({ itemId: release.id }).item.waiting.waiting, false)
blockedRelease = wb.removeDependency({ itemId: release.id, expectedVersion: wb.getItem({ itemId: release.id }).item.version, dependsOnId: frontend.id }, ui).item
assert.deepEqual(blockedRelease.dependsOn, [])

// --- projects never cascade -------------------------------------------------
const project = wb.createProject({ spaceId: vora.id, title: '登录重构', outcome: '登录稳定', doneWhen: ['白屏为零'] }, ui).project
assert.equal(project.status, 'planned')
rejects(() => wb.createItem({ spaceId: life.id, title: '跨空间', projectId: project.id }, ui), 'bad-request', /同一空间|所在的空间/)
let p1 = make('拆 token 刷新', { projectId: project.id })
const p2 = make('补监控', { projectId: project.id })
let projectRow = wb.getProject({ projectId: project.id }).project
rejects(() => wb.setProjectStatus({ projectId: project.id, expectedVersion: projectRow.version, status: 'done' }, ui), 'conflict', new RegExp(p1.key))
rejects(() => wb.setProjectStatus({ projectId: project.id, expectedVersion: projectRow.version, status: 'dropped' }, ui), 'bad-request', /逐项/)
rejects(() => wb.setProjectStatus({ projectId: project.id, expectedVersion: projectRow.version, status: 'dropped', dispositions: [{ itemId: p1.id, expectedVersion: p1.version, action: 'detach' }] }, ui), 'bad-request', new RegExp(p2.key))
const other = wb.createProject({ spaceId: vora.id, title: '监控体系', status: 'active' }, ui).project
const auditBefore = count(wb, 'audit_events')
rejects(() => wb.setProjectStatus({ projectId: project.id, expectedVersion: projectRow.version, status: 'dropped', dispositions: [
  { itemId: p1.id, expectedVersion: p1.version, action: 'detach' },
  { itemId: p2.id, expectedVersion: p2.version + 7, action: 'move', projectId: other.id },
] }, ui), 'conflict')
assert.equal(count(wb, 'audit_events'), auditBefore, 'a failed drop must roll back every disposition')
assert.equal(wb.getItem({ itemId: p1.id }).item.projectId, project.id)
assert.equal(wb.getProject({ projectId: project.id }).project.status, 'planned')
const dropped = wb.setProjectStatus({ projectId: project.id, expectedVersion: projectRow.version, status: 'dropped', dispositions: [
  { itemId: p1.id, expectedVersion: p1.version, action: 'detach' },
  { itemId: p2.id, expectedVersion: p2.version, action: 'move', projectId: other.id },
] }, ui).project
assert.equal(dropped.status, 'dropped')
p1 = wb.getItem({ itemId: p1.id }).item
assert.equal(p1.status, 'todo')
assert.equal(p1.projectId, null)
assert.equal(wb.getItem({ itemId: p2.id }).item.projectId, other.id)
assert.equal(wb.getItem({ itemId: p2.id }).item.status, 'todo')
rejects(() => wb.updateItem({ itemId: p1.id, expectedVersion: p1.version, patch: { projectId: project.id } }, ui), 'conflict', /已结束/)
const finished = wb.createProject({ spaceId: vora.id, title: '小项目' }, ui).project
let only = make('唯一的事', { projectId: finished.id })
only = wb.setStatus({ itemId: only.id, expectedVersion: only.version, status: 'done', resolutionId: 'done' }, ui).item
const doneProject = wb.setProjectStatus({ projectId: finished.id, expectedVersion: finished.version, status: 'done' }, ui).project
assert.deepEqual(doneProject.progress, { total: 1, done: 1, open: 0 })
rejects(() => wb.setStatus({ itemId: only.id, expectedVersion: only.version, status: 'todo' }, ui), 'conflict', /项目/)
for (let index = 0; index < 5; index += 1) wb.createProject({ spaceId: home.id, title: `进行中 ${index}`, status: 'active' }, ui)
assert.deepEqual(wb.listProjects({}).activeLimit, { active: 6, limit: 5, exceeded: true })

// --- numbering, moves and aliases -------------------------------------------
let mover = make('换空间的项')
const originalKey = mover.key
mover = wb.updateItem({ itemId: mover.id, expectedVersion: mover.version, patch: { spaceId: life.id } }, ui).item
assert.equal(mover.key, 'LIFE-1')
mover = wb.updateItem({ itemId: mover.id, expectedVersion: mover.version, patch: { spaceId: home.id } }, ui).item
assert.equal(mover.key, 'HOME-1')
mover = wb.updateItem({ itemId: mover.id, expectedVersion: mover.version, patch: { spaceId: vora.id } }, ui).item
assert.notEqual(mover.key, originalKey)
assert.deepEqual(mover.aliases, [originalKey, 'LIFE-1', 'HOME-1'])
for (const key of [originalKey, 'life-1', 'HOME-1', mover.key]) assert.equal(wb.getItem({ itemId: key }).item.id, mover.id)
assert.deepEqual(wb.search({ query: originalKey }).items.map((entry) => entry.id), [mover.id])
assert.deepEqual(wb.search({ query: 'LIFE-1' }).items.map((entry) => entry.id), [mover.id])
rejects(() => wb.updateItem({ itemId: p2.id, expectedVersion: wb.getItem({ itemId: p2.id }).item.version, patch: { spaceId: life.id } }, ui), 'bad-request', /项目/)
const nextSeq = wb.store.one('SELECT next_seq FROM spaces WHERE id = ?', vora.id).next_seq
const deletedOne = make('删掉不复用编号')
wb.setItemDeleted({ itemId: deletedOne.id, expectedVersion: deletedOne.version, deleted: true }, ui)
assert.equal(make('下一个').seq, nextSeq + 1)
assert.throws(() => wb.store.run('UPDATE work_items SET seq = ? WHERE id = ?', mover.seq, task.id), /UNIQUE/)

// --- fields: required, hidden, restored -------------------------------------
const feature = wb.createType({ name: '需求', base: 'normal', fields: [
  { key: 'channel', label: '渠道', kind: 'select', options: ['App', 'Web'], required: true },
  { key: 'link', label: '链接', kind: 'url' },
  { key: 'note', label: '备注', kind: 'text' },
  { key: 'due', label: '上线日', kind: 'date' },
] }, ui).type
rejects(() => wb.createItem({ spaceId: vora.id, title: '缺渠道', typeId: feature.id }, ui), 'bad-request', /渠道（channel）/)
rejects(() => wb.createItem({ spaceId: vora.id, title: '坏渠道', typeId: feature.id, fields: { channel: 'TV' } }, ui), 'bad-request', /App/)
rejects(() => wb.createItem({ spaceId: vora.id, title: '坏链接', typeId: feature.id, fields: { channel: 'App', link: 'javascript:alert(1)' } }, ui), 'bad-request')
rejects(() => wb.createItem({ spaceId: vora.id, title: '坏日期', typeId: feature.id, fields: { channel: 'App', due: '2026-02-30' } }, ui), 'bad-request')
rejects(() => wb.createItem({ spaceId: vora.id, title: '未知字段', typeId: feature.id, fields: { channel: 'App', owner: 'x' } }, ui), 'bad-request', /owner/)
let featureItem = wb.createItem({ spaceId: vora.id, title: '导出 PDF', typeId: feature.id, fields: { channel: 'Web', note: '老数据' } }, ui).item
let featureType = wb.updateType({ typeId: feature.id, expectedVersion: feature.version, patch: { fields: [
  { key: 'channel', label: '渠道', kind: 'select', options: ['App', 'Web'], required: true },
  { key: 'link', label: '链接', kind: 'url', required: true },
  { key: 'note', label: '备注', kind: 'text' },
  { key: 'due', label: '上线日', kind: 'date' },
] } }, ui).type
assert.equal(wb.getItem({ itemId: featureItem.id }).item.fields.note, '老数据', 'old data stays readable after a field becomes required')
featureItem = wb.updateItem({ itemId: featureItem.id, expectedVersion: featureItem.version, patch: { title: '导出 PDF 报告' } }, ui).item
rejects(() => wb.updateItem({ itemId: featureItem.id, expectedVersion: featureItem.version, patch: { fields: { note: '改备注' } } }, ui), 'bad-request', /链接（link）/)
rejects(() => wb.updateType({ typeId: feature.id, expectedVersion: featureType.version, patch: { fields: [{ key: 'channel', label: '渠道', kind: 'select', options: ['App'] }] } }, ui), 'bad-request', /不能删除/)
rejects(() => wb.updateType({ typeId: feature.id, expectedVersion: featureType.version, patch: { fields: [
  { key: 'channel', label: '渠道', kind: 'text' }, { key: 'link', label: '链接', kind: 'url' }, { key: 'note', label: '备注', kind: 'text' }, { key: 'due', label: '上线日', kind: 'date' },
] } }, ui), 'bad-request', /类型不能修改/)
featureType = wb.updateType({ typeId: feature.id, expectedVersion: featureType.version, patch: { fields: [
  { key: 'channel', label: '渠道', kind: 'select', options: ['App', 'Web'], required: true },
  { key: 'link', label: '链接', kind: 'url' },
  { key: 'note', label: '备注', kind: 'text', hidden: true },
  { key: 'due', label: '上线日', kind: 'date' },
] } }, ui).type
featureItem = wb.getItem({ itemId: featureItem.id }).item
assert.deepEqual(featureItem.fields, { channel: 'Web' })
assert.deepEqual(featureItem.hiddenFields, { note: '老数据' })
rejects(() => wb.updateItem({ itemId: featureItem.id, expectedVersion: featureItem.version, patch: { fields: { note: '写隐藏字段' } } }, ui), 'bad-request', /已隐藏/)
featureItem = wb.updateItem({ itemId: featureItem.id, expectedVersion: featureItem.version, patch: { fields: { channel: 'App' } } }, ui).item
assert.deepEqual(featureItem.hiddenFields, { note: '老数据' })
wb.updateType({ typeId: feature.id, expectedVersion: featureType.version, patch: { fields: featureType.fields.map((field) => ({ ...field, hidden: false })) } }, ui)
assert.equal(wb.getItem({ itemId: featureItem.id }).item.fields.note, '老数据', 'a hidden field comes back with its value')
rejects(() => wb.updateItem({ itemId: featureItem.id, expectedVersion: featureItem.version, patch: { typeId: 'task' } }, ui), 'bad-request', /不属于类型/)
rejects(() => wb.updateItem({ itemId: task.id, expectedVersion: task.version, patch: { severity: 1 } }, ui), 'bad-request', /严重度/)
rejects(() => wb.updateType({ typeId: 'task', expectedVersion: 1, patch: { enabled: false } }, ui), 'bad-request', /内置/)
rejects(() => wb.updateType({ typeId: 'issue', expectedVersion: 1, patch: { requireVerification: false } }, ui), 'bad-request', /验证/)
const retired = wb.createType({ name: '旧类型', base: 'normal' }, ui).type
wb.updateType({ typeId: retired.id, expectedVersion: retired.version, patch: { enabled: false } }, ui)
rejects(() => wb.createItem({ spaceId: vora.id, title: '停用类型', typeId: retired.id }, ui), 'conflict', /停用/)

// --- tags, checklist, occurrences --------------------------------------------
const tag = wb.createTag({ label: '前端' }, ui).tag
wb.createTag({ label: '后端' }, ui)
rejects(() => wb.createTag({ label: '前端' }, ui), 'conflict')
let tagged = wb.updateItem({ itemId: p1.id, expectedVersion: p1.version, patch: { tags: ['前端'] } }, ui).item
assert.deepEqual(tagged.tags, ['前端'])
rejects(() => wb.updateItem({ itemId: tagged.id, expectedVersion: tagged.version, patch: { tags: ['不存在'] } }, eva()), 'bad-request', /不存在/)
const archivedTag = wb.updateTag({ tagId: tag.id, expectedVersion: tag.version, patch: { archived: true } }, ui).tag
tagged = wb.updateItem({ itemId: tagged.id, expectedVersion: tagged.version, patch: { title: '拆 token 刷新逻辑', tags: ['前端'] } }, ui).item
assert.deepEqual(tagged.tags, ['前端'], 'an archived tag stays on items that already have it')
rejects(() => wb.updateItem({ itemId: task.id, expectedVersion: task.version, patch: { tags: ['前端'] } }, ui), 'bad-request', /归档/)
wb.updateTag({ tagId: tag.id, expectedVersion: archivedTag.version, patch: { label: '客户端' } }, ui)
assert.deepEqual(wb.search({ query: '客户端' }).items.map((entry) => entry.id), [tagged.id])
assert.equal(wb.tagUsage()[tag.id], 1, 'usage counts live items')
const backendTag = wb.listDefinitions().tags.find((entry) => entry.label === '后端')
const scratch = wb.createItem({ spaceId: vora.id, title: '临时', tags: ['后端'] }, ui).item
assert.equal(wb.tagUsage()[backendTag.id], 1)
wb.setItemDeleted({ itemId: scratch.id, expectedVersion: scratch.version, deleted: true }, ui)
assert.equal(wb.tagUsage()[backendTag.id], undefined, 'deleted items keep their tags but are not counted')
const resolutionsBefore = wb.listDefinitions().resolutions.length
rejects(() => wb.createResolution({ label: '不做', outcome: 'not_achieved', appliesTo: 'work' }, ui), 'conflict', /已存在/)
const shelved = wb.createResolution({ label: '搁置', outcome: 'not_achieved', appliesTo: 'work' }, ui).resolution
rejects(() => wb.updateResolution({ resolutionId: 'wont_do', expectedVersion: 1, patch: { label: '搁置' } }, ui), 'conflict', /已存在/)
assert.equal(wb.listDefinitions().resolutions.length, resolutionsBefore + 1, 'a refused label writes nothing')
wb.updateResolution({ resolutionId: shelved.id, expectedVersion: shelved.version, patch: { label: '搁置' } }, ui)
{
  // An update that names no field is refused before it bumps a version or writes an audit row.
  const definitions = wb.listDefinitions()
  const cursorBefore = wb.latestCursor()
  const [space, type, current, resolution] = [definitions.spaces[0], definitions.types.find((entry) => entry.id === feature.id), definitions.tags.find((entry) => entry.id === tag.id), definitions.resolutions.find((entry) => entry.id === shelved.id)]
  rejects(() => wb.updateSpace({ spaceId: space.id, expectedVersion: space.version, patch: {} }, ui), 'bad-request', /patch 不能为空/)
  rejects(() => wb.updateType({ typeId: type.id, expectedVersion: type.version, patch: {} }, ui), 'bad-request', /patch 不能为空/)
  rejects(() => wb.updateTag({ tagId: current.id, expectedVersion: current.version, patch: {} }, ui), 'bad-request', /patch 不能为空/)
  rejects(() => wb.updateResolution({ resolutionId: resolution.id, expectedVersion: resolution.version, patch: {} }, ui), 'bad-request', /patch 不能为空/)
  assert.deepEqual(wb.listDefinitions(), definitions, 'an empty patch changes no definition')
  assert.equal(wb.latestCursor(), cursorBefore, 'an empty patch emits no change event')
}
let withSteps = wb.addChecklistItem({ itemId: tagged.id, expectedVersion: tagged.version, text: '读代码' }, ui).item
withSteps = wb.addChecklistItem({ itemId: tagged.id, expectedVersion: withSteps.version, text: '写测试' }, ui).item
rejects(() => wb.addChecklistItem({ itemId: tagged.id, expectedVersion: tagged.version, text: '旧版本' }, ui), 'conflict')
const [readCode, writeTest] = withSteps.checklist
rejects(() => wb.updateChecklistItem({ itemId: tagged.id, expectedVersion: withSteps.version, checklistItemId: readCode.id, done: true }, eva({ humanTurn: false })), 'forbidden')
withSteps = wb.updateChecklistItem({ itemId: tagged.id, expectedVersion: withSteps.version, checklistItemId: readCode.id, done: true }, eva()).item
withSteps = wb.updateChecklistItem({ itemId: tagged.id, expectedVersion: withSteps.version, checklistItemId: writeTest.id, position: 0 }, ui).item
assert.deepEqual(withSteps.checklist.map((entry) => [entry.text, entry.done]), [['写测试', false], ['读代码', true]])
withSteps = wb.updateChecklistItem({ itemId: tagged.id, expectedVersion: withSteps.version, checklistItemId: writeTest.id, remove: true }, ui).item
assert.deepEqual(withSteps.checklist.map((entry) => [entry.text, entry.position]), [['读代码', 0]])
assert.equal(withSteps.status, 'todo', 'checking every step never completes the parent')
rejects(() => wb.addOccurrence({ itemId: task.id, note: '任务没有发生记录' }, ui), 'bad-request', /缺陷/)
rejects(() => wb.addOccurrence({ itemId: 'VOR-1', note: '未来', occurredAt: clock.now + 60_000 }, ui), 'bad-request')
assert.throws(() => wb.store.run('UPDATE occurrences SET note = ?', '改写'), /只能追加/)
assert.throws(() => wb.store.run('DELETE FROM verifications'), /只能追加/)
assert.throws(() => wb.store.run('UPDATE audit_events SET quote = NULL'), /只能追加/)

// --- executors: only「我」is a person ------------------------------------------
{
  const seeded = wb.listDefinitions().executors
  assert.deepEqual(seeded.map((entry) => [entry.id, entry.label, entry.builtin]), [['me', '我', true], ['dsh', 'DSH', true], ['external', '外部 Agent', false], ['codex', 'Codex', false], ['claude-code', 'Claude Code', false], ['grokbot', 'GrokBot', false]])
  rejects(() => wb.createExecutor({ label: 'Cursor' }, eva()), 'forbidden', /原话/)
  const cursor = wb.createExecutor({ label: 'Cursor' }, said('加一个执行者叫 Cursor')).executor
  assert.equal(wb.auditLog({ recordKind: 'executor', recordId: cursor.id })[0].quote, '加一个执行者叫 Cursor')
  rejects(() => wb.createExecutor({ label: 'codex' }, ui), 'conflict', /已存在/)
  rejects(() => wb.updateExecutor({ executorId: 'me', expectedVersion: 1, patch: { archived: true } }, ui), 'bad-request', /内置/)
  rejects(() => wb.updateExecutor({ executorId: 'dsh', expectedVersion: 1, patch: { archived: true } }, ui), 'bad-request', /内置/)
  let byCursor = wb.createItem({ spaceId: vora.id, title: 'Cursor 来做', executor: cursor.id }, ui).item
  assert.equal(byCursor.verificationRequired, true, 'every executor other than「我」needs verification')
  const archived = wb.updateExecutor({ executorId: cursor.id, expectedVersion: cursor.version, patch: { archived: true } }, ui).executor
  rejects(() => wb.createItem({ spaceId: vora.id, title: '派给已归档的', executor: cursor.id }, ui), 'conflict', /已归档/)
  byCursor = wb.updateItem({ itemId: byCursor.id, expectedVersion: byCursor.version, patch: { title: '归档后仍可改别的字段' } }, ui).item
  assert.equal(byCursor.executor, cursor.id, 'an archived executor stays on its items')
  rejects(() => wb.createItem({ spaceId: vora.id, title: '不存在的执行者', executor: 'nobody' }, ui), 'not-found')
  const renamed = wb.updateExecutor({ executorId: cursor.id, expectedVersion: archived.version, patch: { label: 'Cursor Agent', archived: false } }, ui).executor
  assert.deepEqual([renamed.label, renamed.archivedAt], ['Cursor Agent', null])
  rejects(() => wb.updateExecutor({ executorId: cursor.id, expectedVersion: archived.version, patch: { label: '旧版本' } }, ui), 'conflict')
  wb.setItemDeleted({ itemId: byCursor.id, expectedVersion: byCursor.version, deleted: true }, eva())
}

// --- plans: preview first, commit once in a later turn -----------------------
const itemCount = count(wb, 'work_items')
rejects(() => wb.proposePlan({ plan: { items: [{ spaceId: 'ghost', title: '不存在的空间' }] } }, eva()), 'not-found')
rejects(() => wb.proposePlan({ plan: { items: [{ spaceId: vora.id, title: '好的' }, { spaceId: vora.id, title: '坏类型', typeId: 'story' }] } }, eva()), 'not-found')
rejects(() => wb.proposePlan({ plan: { items: [{ spaceId: vora.id, title: '依赖不存在的编号', dependsOn: ['VOR-999'] }] } }, eva()), 'not-found')
rejects(() => wb.proposePlan({ plan: { items: [{ ref: 'a', spaceId: vora.id, title: 'A', dependsOn: ['b'] }, { ref: 'b', spaceId: vora.id, title: 'B', dependsOn: ['a'] }] } }, eva()), 'dependency-cycle')
rejects(() => wb.proposePlan({ plan: { items: [{ spaceId: vora.id, title: 'x' }] } }, eva({ turnId: undefined })), 'bad-request', /turnId/)
assert.equal(count(wb, 'work_items'), itemCount)
assert.equal(count(wb, 'plan_drafts'), 0)
const draft = wb.proposePlan({ plan: {
  projects: [{ ref: 'launch', spaceId: vora.id, title: '上线 2.0', outcome: '用户可用', doneWhen: ['商店审核通过'] }],
  items: [
    { ref: 'api', spaceId: vora.id, projectRef: 'launch', title: '接口联调', checklist: ['对字段', '写用例'] },
    { ref: 'ship', spaceId: vora.id, projectRef: 'launch', title: '提交审核', dependsOn: ['api'], executor: 'dsh' },
  ],
} }, eva({ turnId: 'turn-7' })).draft
assert.equal(draft.status, 'pending')
assert.match(draft.preview, /接口联调/)
assert.match(draft.preview, /依赖 api/)
assert.equal(count(wb, 'work_items'), itemCount, 'a proposal writes no work items')
assert.equal(count(wb, 'projects'), wb.listProjects({ statuses: ['planned', 'active', 'paused', 'done', 'dropped'] }).projects.length)
rejects(() => wb.commitPlan({ draftId: draft.id }, eva({ turnId: 'turn-7', quote: '好' })), 'forbidden', /下一轮/)
rejects(() => wb.commitPlan({ draftId: draft.id }, eva({ turnId: 'turn-8' })), 'forbidden', /原话/)
rejects(() => wb.commitPlan({ draftId: draft.id }, said('确认', { turnId: 'turn-8', humanTurn: false })), 'forbidden')
const committed = wb.commitPlan({ draftId: draft.id }, said('可以，就这么排', { turnId: 'turn-8' }))
assert.equal(committed.alreadyCommitted, false)
assert.equal(count(wb, 'work_items'), itemCount + 2)
const shipped = wb.getItem({ itemId: committed.result.itemKeys[1] }).item
assert.equal(shipped.waiting.blockedBy[0].key, committed.result.itemKeys[0])
assert.equal(wb.getItem({ itemId: committed.result.itemKeys[0] }).item.checklist.length, 2)
const again = wb.commitPlan({ draftId: draft.id }, said('可以，就这么排', { turnId: 'turn-9' }))
assert.equal(again.alreadyCommitted, true)
assert.deepEqual(again.result, committed.result)
assert.equal(count(wb, 'work_items'), itemCount + 2, 'committing twice writes once')
const stale = wb.proposePlan({ plan: { items: [{ spaceId: vora.id, title: '会过期' }] } }, eva({ turnId: 'turn-10' })).draft
clock.now += 25 * 60 * 60 * 1000
rejects(() => wb.commitPlan({ draftId: stale.id }, said('好', { turnId: 'turn-11' })), 'expired')
const cancelled = wb.proposePlan({ plan: { items: [{ spaceId: vora.id, title: '会取消' }] } }, eva({ turnId: 'turn-12' })).draft
wb.cancelPlan({ draftId: cancelled.id }, eva())
rejects(() => wb.commitPlan({ draftId: cancelled.id }, said('好', { turnId: 'turn-13' })), 'conflict')
const fragile = wb.proposePlan({ plan: { items: [{ spaceId: vora.id, title: '第一项' }, { spaceId: vora.id, title: '第二项', typeId: feature.id, fields: { channel: 'App' } }] } }, eva({ turnId: 'turn-14' })).draft
const latestFeature = wb.listDefinitions().types.find((type) => type.id === feature.id)
wb.updateType({ typeId: feature.id, expectedVersion: latestFeature.version, patch: { enabled: false } }, ui)
const beforeFragile = count(wb, 'work_items')
rejects(() => wb.commitPlan({ draftId: fragile.id }, said('好', { turnId: 'turn-15' })), 'conflict', /停用/)
assert.equal(count(wb, 'work_items'), beforeFragile, 'a failing commit writes nothing')
assert.equal(wb.getPlan({ draftId: fragile.id }).draft.status, 'pending')

// --- search -------------------------------------------------------------------
const zh = make('自媒体账号起号方法', { body: '100% 增长 "引号" 测试' })
assert.ok(wb.search({ query: '自媒' }).items.some((entry) => entry.id === zh.id), 'Chinese substrings match')
assert.ok(wb.search({ query: '账号 方法' }).items.some((entry) => entry.id === zh.id))
assert.equal(wb.search({ query: '账号 不存在' }).items.length, 0)
assert.ok(wb.search({ query: '100%' }).items.some((entry) => entry.id === zh.id))
assert.ok(wb.search({ query: '"引号"' }).items.some((entry) => entry.id === zh.id))
assert.equal(wb.search({ query: '%' }).items.filter((entry) => entry.id !== zh.id).length, 0, '% is literal')
assert.equal(wb.search({ query: '写周报' }).items.length, 0, 'closed items are excluded by default')
assert.equal(wb.search({ query: '写周报', includeDone: true }).items[0].id, task.id)
assert.equal(wb.search({ query: '删掉不复用' }).items.length, 0, 'deleted items are not found')
assert.deepEqual(wb.search({ query: '登录稳定' }).projects.map((entry) => entry.id), [])
assert.deepEqual(wb.search({ query: '上线', spaceId: vora.id }).projects.map((entry) => entry.title), ['上线 2.0'])
assert.equal(wb.search({ query: '自媒', spaceId: life.id }).items.length, 0)

// --- audit and change events -------------------------------------------------
await new Promise((resolve) => setImmediate(resolve))
const seen = changes.length
const cursor = wb.latestCursor()
rejects(() => wb.updateItem({ itemId: zh.id, expectedVersion: zh.version + 1, patch: { title: '冲突' } }, ui), 'conflict')
assert.equal(wb.latestCursor(), cursor, 'a rejected write emits no change event')
wb.updateItem({ itemId: zh.id, expectedVersion: zh.version, patch: { priority: 1 } }, ui)
await new Promise((resolve) => setImmediate(resolve))
assert.equal(changes.length, seen + 1)
assert.equal(changes.at(-1).recordId, zh.id)
assert.deepEqual(wb.changesAfter(cursor).map((event) => event.record_id), [zh.id])
const audit = wb.auditLog({ recordKind: 'item', recordId: zh.id })
assert.equal(audit[0].operation, 'update')
assert.equal(JSON.parse(audit[0].before_json).priority, 0)
assert.equal(JSON.parse(audit[0].after_json).priority, 1)

// --- export and import ---------------------------------------------------------
const exported = wb.exportData()
assert.equal(exported.format, 'dsh-workbench')
assert.equal(exported.formatVersion, 1)
assert.equal(Object.hasOwn(exported.data, 'planDrafts'), false)
const strip = (snapshot) => {
  const { exportedAt: _ignored, ...rest } = structuredClone(snapshot)
  rest.data.auditEvents = rest.data.auditEvents.filter((row) => row.record_kind !== 'transfer')
  return rest
}
const target = open()
const imported = target.importData(structuredClone(exported), ui)
assert.equal(imported.counts.workItems, exported.data.workItems.length)
assert.deepEqual(strip(target.exportData()), strip(exported), 'a round trip keeps every row')
assert.equal(target.getItem({ itemId: originalKey }).item.id, mover.id)
assert.ok(target.search({ query: '自媒' }).items.some((entry) => entry.id === zh.id), 'the search index is rebuilt on import')
rejects(() => target.importData(structuredClone(exported), ui), 'import-not-empty')
const fresh = () => open()
rejects(() => fresh().importData({ ...structuredClone(exported), format: 'dsh-organizer' }, ui), 'unsupported-import')
rejects(() => fresh().importData({ ...structuredClone(exported), formatVersion: 2 }, ui), 'unsupported-import')
rejects(() => fresh().importData({ ...structuredClone(exported), schemaVersion: SCHEMA_VERSION + 1 }, ui), 'unsupported-import')
// Exports before version 5 have no executors table and name only「我」or「agent」.
const olderExport = (snapshot) => {
  const older = structuredClone(snapshot)
  delete older.data.executors
  for (const row of older.data.workItems) if (row.executor !== 'me') row.executor = 'agent'
  return older
}
// Exports before version 3 have no start time; the import derives it from the audit.
const withoutStart = olderExport(exported)
for (const row of withoutStart.data.workItems) delete row.started_at
for (const schemaVersion of [1, 2]) {
  const older = fresh()
  assert.equal(older.importData({ ...structuredClone(withoutStart), schemaVersion }, ui).imported, true, `a version ${schemaVersion} export imports`)
  assert.deepEqual(older.exportData().data.workItems.map((row) => row.started_at), exported.data.workItems.map((row) => row.started_at), 'derived start times match the recorded ones')
}
const withoutExecutors = olderExport(exported)
rejects(() => fresh().importData({ ...structuredClone(withoutExecutors), schemaVersion: 2 }, ui), 'bad-request', /未知字段：started_at/)
rejects(() => fresh().importData({ ...structuredClone(exported), schemaVersion: 4 }, ui), 'bad-request', /未知字段：executors/)
// Exports before version 5 name only「我」or「agent」; agent items move to「外部 Agent」.
const unnamed = structuredClone(withoutExecutors)
const agentRows = unnamed.data.workItems.filter((row) => row.executor === 'agent')
assert.ok(agentRows.length > 0)
const fromV4 = fresh()
fromV4.importData({ ...unnamed, schemaVersion: 4 }, ui)
assert.deepEqual(new Set(fromV4.exportData().data.workItems.filter((row) => agentRows.some((agent) => agent.id === row.id)).map((row) => row.executor)), new Set(['external']), 'agent items of an older export move to「外部 Agent」')
assert.equal(fromV4.listDefinitions().executors.length, 6, 'an older export gets the seeded executors')
assert.equal(Number(fromV4.store.one("SELECT COUNT(*) AS count FROM audit_events WHERE operation = 'adopt-executor'").count), agentRows.length)
// Exports before version 6 call the ordinary type「任务」.
const plainBefore = structuredClone(exported)
plainBefore.data.workItemTypes.find((row) => row.id === 'task').name = '任务'
const fromV5 = fresh()
fromV5.importData({ ...plainBefore, schemaVersion: 5 }, ui)
assert.equal(fromV5.listDefinitions().types.find((type) => type.id === 'task').name, '普通', 'an older export gets the new name')
rejects(() => fresh().importData(structuredClone(exported), eva()), 'forbidden')
const tampered = (mutate, code, pattern) => {
  const snapshot = structuredClone(exported)
  mutate(snapshot.data)
  const empty = fresh()
  rejects(() => empty.importData(snapshot, ui), code, pattern)
  assert.equal(count(empty, 'work_items') + count(empty, 'spaces') + count(empty, 'audit_events'), 0, 'a rejected import leaves the database empty')
  assert.equal(count(empty, 'work_item_types'), 2, 'built-ins survive a rejected import')
}
const voraKey = (data) => `VOR-${data.workItems.find((row) => row.space_id === vora.id).seq}`
tampered((data) => { data.workItems[0].extra = 1 }, 'bad-request', /未知字段/)
tampered((data) => { delete data.workItems[0].title }, 'bad-import', /缺少字段 title/)
tampered((data) => { data.workItems.find((row) => row.planned_date === null).planned_date = '2026-13-40' }, 'bad-import', /计划日期/)
tampered((data) => { data.dependencies.push({ item_id: data.dependencies[0].depends_on_id, depends_on_id: data.dependencies[0].item_id, created_by: 'x', created_at: 0 }) }, 'bad-import', /依赖关系成环/)
tampered((data) => { data.workItemAliases.push({ key: voraKey(data), item_id: data.workItems[0].id, created_at: 0 }) }, 'bad-import', /旧编号/)
tampered((data) => { data.resolutions.find((row) => row.id === 'wont_do').applies_to = 'normal' }, 'bad-import', /内置结局 wont_do/)
tampered((data) => { data.workItems[0].space_id = null }, 'bad-import', /约束/)
tampered((data) => { data.spaces.find((row) => row.key === 'VOR').next_seq = 1 }, 'bad-import', /编号计数/)
tampered((data) => { data.settings.find((row) => row.key === 'cycleWeeks').value_json = '9' }, 'bad-import', /cycleWeeks/)
tampered((data) => { data.workItems[0].type_id = 'missing-type' }, 'bad-import', /引用/)
tampered((data) => { data.verifications[0].round = 99 }, 'bad-import', /轮次/)
tampered((data) => { data.workItems.find((row) => row.status === 'done').resolution_id = null }, 'bad-import', /约束/)
tampered((data) => { data.projects.find((row) => row.id === other.id).status = 'done' }, 'bad-import', /已结束的项目/)

// --- retiring triage (schema 4) ----------------------------------------------
// A version 3 database: the two tables get back the checks that allowed items
// without a space, then hold one triage item in every state it could be in.
{
  const dir = mkdtempSync(join(tmpdir(), 'workbench-v3-'))
  const path = join(dir, 'workbench.sqlite')
  const seeded = new Workbench(new WorkbenchStore(path, { now: () => clock.now }), { now: () => clock.now, timeZone: 'Asia/Shanghai' })
  const taken = seeded.createSpace({ key: 'INBOX', name: '已有的收集箱' }, ui).space
  const kept = seeded.createItem({ spaceId: taken.id, title: '已有项' }, ui).item
  seeded.store.close()
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: false })
  const legacyItems = workItemsTable('work_items_next').replace('space_id TEXT NOT NULL', 'space_id TEXT').replace('seq INTEGER NOT NULL CHECK (seq >= 1)', 'seq INTEGER').replace("status IN ('todo'", "status IN ('triage', 'todo'")
  const legacyResolutions = resolutionsTable('resolutions_next').replace("applies_to IN ('normal'", "applies_to IN ('triage', 'normal'")
  for (const [table, ddl] of [['work_items', legacyItems], ['resolutions', legacyResolutions]]) db.exec(`${ddl}; INSERT INTO ${table}_next SELECT * FROM ${table}; DROP TABLE ${table}; ALTER TABLE ${table}_next RENAME TO ${table};`)
  db.exec(WORK_ITEM_INDEXES)
  db.exec("INSERT INTO resolutions (id, label, outcome, applies_to, builtin, created_at, updated_at) VALUES ('discarded', '丢弃', 'not_achieved', 'triage', 1, 0, 0)")
  const insert = db.prepare(`INSERT INTO work_items (id, type_id, title, status, resolution_id, duplicate_of, last_touched_at, created_by, updated_by, created_at, updated_at, completed_at, deleted_at)
    VALUES (?, 'task', ?, ?, ?, ?, 0, 'assistant:eva', 'assistant:eva', ?, 0, ?, ?)`)
  insert.run('legacy-open', '旧想法', 'triage', null, null, 4, null, null)
  insert.run('legacy-deleted', '删掉的想法', 'triage', null, null, 3, null, 9)
  insert.run('legacy-discarded', '丢掉的想法', 'done', 'discarded', null, 2, 9, null)
  insert.run('legacy-duplicate', '重复的想法', 'done', 'duplicate', kept.id, 1, 9, null)
  db.exec("INSERT INTO work_item_search (item_id, keys, title, body, tags) VALUES ('legacy-open', '', '旧想法', '', '')")
  db.exec('DROP TABLE executors; PRAGMA user_version = 3')
  db.close()

  const migrated = new Workbench(new WorkbenchStore(path, { now: () => clock.now }), { now: () => clock.now, timeZone: 'Asia/Shanghai' })
  assert.equal(Number(migrated.store.one('PRAGMA user_version').user_version), SCHEMA_VERSION)
  assert.equal(Number(migrated.store.one('PRAGMA foreign_keys').foreign_keys), 1, 'foreign keys are back on after the rebuild')
  const inbox = migrated.listDefinitions().spaces.find((space) => space.name === '收集箱')
  assert.deepEqual([inbox.key, inbox.archivedAt], ['INBOX2', null], 'a taken key moves aside; open items keep the space active')
  const adopted = (id) => migrated.getItem({ itemId: id, includeDeleted: true }).item
  assert.deepEqual(['legacy-duplicate', 'legacy-discarded', 'legacy-deleted', 'legacy-open'].map((id) => adopted(id).key), ['INBOX2-1', 'INBOX2-2', 'INBOX2-3', 'INBOX2-4'], 'numbered in capture order')
  assert.deepEqual([adopted('legacy-open').status, adopted('legacy-open').someday], ['todo', true])
  assert.deepEqual([adopted('legacy-deleted').status, adopted('legacy-deleted').deletedAt], ['todo', 9])
  assert.equal(adopted('legacy-discarded').resolutionId, 'wont_do')
  assert.equal(adopted('legacy-duplicate').duplicateOf, kept.id)
  assert.equal(migrated.listDefinitions().resolutions.some((entry) => entry.id === 'discarded'), false)
  assert.equal(migrated.search({ query: 'INBOX2-4' }).items[0]?.id, 'legacy-open', 'the search index learns the new key')
  assert.equal(migrated.auditLog({ recordKind: 'item', recordId: 'legacy-open' })[0].operation, 'adopt-triage')
  assert.equal(migrated.createItem({ spaceId: inbox.id, title: '收集箱照常可用' }, ui).item.key, 'INBOX2-5')
  migrated.store.close()
  rmSync(dir, { recursive: true, force: true })

  const closedOnly = adoptLegacyTriage({ spaces: [], workItems: [{ id: 'x', space_id: null, seq: null, status: 'triage', someday: 0, resolution_id: null, version: 1, created_at: 0, deleted_at: 5 }], resolutions: [] }, { now: 7, id: () => 'new' })
  assert.deepEqual([closedOnly.space.key, closedOnly.space.archived_at], ['INBOX', 7], 'a space with nothing open is archived')
  assert.deepEqual(adoptLegacyTriage({ spaces: [], workItems: [], resolutions: [{ id: 'discarded' }] }, { now: 7, id: () => 'new' }), { space: null, workItems: [], resolutions: [], auditEvents: [] })
}

// An older export may still hold triage; the import adopts it the same way.
{
  const legacy = olderExport(exported)
  legacy.schemaVersion = 3
  const template = legacy.data.workItems.find((row) => row.status === 'todo' && row.deleted_at === null)
  legacy.data.workItems.push({
    ...template, id: 'exported-triage', space_id: null, seq: null, project_id: null, type_id: 'task', fields_json: '{}', status: 'triage', resolution_id: null, duplicate_of: null,
    severity: null, root_cause: null, someday: 0, cycle_id: null, planned_date: null, idempotency_key: null, started_at: null, completed_at: null, deleted_at: null, title: '导出里的待分拣',
  })
  legacy.data.resolutions.push({ ...legacy.data.resolutions.find((row) => row.id === 'wont_do'), id: 'discarded', label: '丢弃', applies_to: 'triage' })
  const restored = fresh()
  assert.equal(restored.importData(legacy, ui).imported, true)
  const item = restored.getItem({ itemId: 'exported-triage' }).item
  assert.deepEqual([item.key, item.status, item.someday], ['INBOX-1', 'todo', true])
  assert.equal(restored.listDefinitions().resolutions.some((entry) => entry.id === 'discarded'), false)
}

// --- start and finish times, required dates ---------------------------------
const dated = open()
const plan = dated.createSpace({ key: 'PLAN', name: '计划' }, ui).space
const moveTo = (entry, status, extra = {}) => dated.setStatus({ itemId: entry.id, expectedVersion: entry.version, status, ...extra }, ui).item
let timed = dated.createItem({ spaceId: plan.id, title: '计时' }, ui).item
assert.deepEqual([timed.startedAt, timed.completedAt], [null, null])
tick()
const firstStart = clock.now
timed = moveTo(timed, 'doing')
assert.equal(timed.startedAt, firstStart, 'the first move into doing is the start')
tick()
timed = moveTo(moveTo(timed, 'todo'), 'doing')
assert.equal(timed.startedAt, firstStart, 'pausing and resuming keeps the first start')
tick()
timed = moveTo(timed, 'done', { resolutionId: 'done' })
assert.deepEqual([timed.startedAt, timed.completedAt], [firstStart, clock.now])
tick()
timed = moveTo(timed, 'todo')
assert.deepEqual([timed.startedAt, timed.completedAt], [firstStart, null], 'reopening keeps the start and clears the finish')
const skipped = moveTo(dated.createItem({ spaceId: plan.id, title: '直接不做' }, ui).item, 'done', { resolutionId: 'wont_do' })
assert.deepEqual([skipped.startedAt, skipped.completedAt !== null], [null, true], 'closing without doing has no start')
tick()
const reopenedIntoDoing = moveTo(skipped, 'doing')
assert.equal(reopenedIntoDoing.startedAt, clock.now, 'reopening straight into doing starts it')

const requireDates = (patch) => dated.updateSettings({ expectedVersion: dated.getSettings().version, patch }, ui)
const loose = dated.createItem({ spaceId: plan.id, title: '开启前就没有计划' }, ui).item
const looseProject = dated.createProject({ spaceId: plan.id, title: '开启前就没有目标日' }, ui).project
requireDates({ requirePlannedDate: true, requireProjectTargetDate: true })
rejects(() => dated.createItem({ spaceId: plan.id, title: '没有计划' }, ui), 'bad-request', /计划日期已设为必填/)
assert.equal(dated.createItem({ spaceId: plan.id, title: '将来再说', someday: true }, ui).item.plannedDate, null, 'someday is an explicit answer')
const scheduled = dated.createItem({ spaceId: plan.id, title: '有计划', plannedDate: '2026-11-03' }, ui).item
rejects(() => dated.updateItem({ itemId: scheduled.id, expectedVersion: scheduled.version, patch: { plannedDate: null } }, ui), 'bad-request', /计划日期已设为必填/)
rejects(() => dated.planDay({ date: '2026-11-03', remove: [{ itemId: scheduled.id, expectedVersion: scheduled.version }] }, ui), 'bad-request', /计划日期已设为必填/)
assert.equal(dated.updateItem({ itemId: scheduled.id, expectedVersion: scheduled.version, patch: { plannedDate: null, someday: true } }, ui).item.someday, true)
assert.equal(dated.updateItem({ itemId: loose.id, expectedVersion: loose.version, patch: { priority: 2 } }, ui).item.priority, 2, 'unrelated edits of older items still work')
const looseVersion = dated.getItem({ itemId: loose.id }).item.version
rejects(() => dated.updateItem({ itemId: loose.id, expectedVersion: looseVersion, patch: { someday: false } }, ui), 'bad-request', /计划日期已设为必填/)
rejects(() => dated.createProject({ spaceId: plan.id, title: '没有目标日' }, ui), 'bad-request', /项目目标日已设为必填/)
const dueProject = dated.createProject({ spaceId: plan.id, title: '有目标日', targetDate: '2026-11-30' }, ui).project
rejects(() => dated.updateProject({ projectId: dueProject.id, expectedVersion: dueProject.version, patch: { targetDate: null } }, ui), 'bad-request', /项目目标日已设为必填/)
assert.equal(dated.updateProject({ projectId: looseProject.id, expectedVersion: looseProject.version, patch: { title: '改名不受影响' } }, ui).project.title, '改名不受影响')
rejects(() => requireDates({ requirePlannedDate: 'yes' }), 'bad-request')

// --- interface reads and review ------------------------------------------------
// A fresh database keeps the numbering asserted above untouched.
const ux = open()
const rev = ux.createSpace({ key: 'REV', name: '验收' }, ui).space
const archivedSpace = ux.createSpace({ key: 'OLD', name: '归档' }, ui).space
const advance = (item, status, actor = ui) => ux.setStatus({ itemId: item.id, expectedVersion: item.version, status }, actor).item
let reviewed = ux.createItem({ spaceId: rev.id, title: '验收按钮', executor: 'dsh' }, ui).item
rejects(() => ux.reviewItem({ itemId: reviewed.id, expectedVersion: reviewed.version, result: 'pass' }, ui), 'invalid-transition', /验证中/)
reviewed = advance(advance(reviewed, 'doing'), 'verify')
rejects(() => ux.reviewItem({ itemId: reviewed.id, expectedVersion: reviewed.version - 1, result: 'pass' }, ui), 'conflict')
rejects(() => ux.reviewItem({ itemId: reviewed.id, expectedVersion: reviewed.version, result: 'maybe' }, ui), 'bad-request')
rejects(() => ux.reviewItem({ itemId: reviewed.id, expectedVersion: reviewed.version, result: 'pass', evidence: '附言' }, ui), 'bad-request', /未知字段/)
rejects(() => ux.reviewItem({ itemId: reviewed.id, expectedVersion: reviewed.version, result: 'pass' }, eva()), 'forbidden', /原话/)
const roundBeforeReview = reviewed.round
const rejected = ux.reviewItem({ itemId: reviewed.id, expectedVersion: reviewed.version, result: 'fail' }, ui)
assert.deepEqual([rejected.item.status, rejected.item.round, rejected.verification.method, rejected.verification.verifierKind], ['doing', roundBeforeReview + 1, 'review', 'user'])
reviewed = advance(rejected.item, 'verify')
const accepted = ux.reviewItem({ itemId: reviewed.id, expectedVersion: reviewed.version, result: 'pass' }, ui)
assert.deepEqual([accepted.item.status, accepted.item.resolution.id, accepted.verification.result], ['done', 'done', 'pass'])
assert.deepEqual(ux.auditLog({ recordKind: 'item', recordId: reviewed.id, limit: 2 }).map((row) => row.operation), ['close', 'verification-pass'])
// A fix without a root cause cannot close, and its pass is rolled back with it.
let rootless = advance(advance(ux.createItem({ spaceId: rev.id, title: '白屏', typeId: 'issue' }, ui).item, 'doing'), 'verify')
const verificationsBefore = count(ux, 'verifications')
const changesBefore = ux.latestCursor()
rejects(() => ux.reviewItem({ itemId: rootless.id, expectedVersion: rootless.version, result: 'pass' }, ui), 'bad-request', /根因/)
assert.equal(count(ux, 'verifications'), verificationsBefore, 'a failed close leaves no pass behind')
assert.equal(ux.latestCursor(), changesBefore)
assert.deepEqual([ux.getItem({ itemId: rootless.id }).item.status, ux.getItem({ itemId: rootless.id }).item.version], ['verify', rootless.version])
rootless = ux.updateItem({ itemId: rootless.id, expectedVersion: rootless.version, patch: { rootCause: '推测：缓存竞争' } }, ui).item
assert.equal(ux.reviewItem({ itemId: rootless.id, expectedVersion: rootless.version, result: 'pass' }, ui).item.resolution.id, 'fixed')
// The person may state the root cause with the pass; only a pass takes one.
let stated = advance(advance(ux.createItem({ spaceId: rev.id, title: '闪退', typeId: 'issue' }, ui).item, 'doing'), 'verify')
rejects(() => ux.reviewItem({ itemId: stated.id, expectedVersion: stated.version, result: 'fail', rootCause: '空指针' }, ui), 'bad-request', /根因/)
rejects(() => ux.reviewItem({ itemId: stated.id, expectedVersion: stated.version, result: 'pass', rootCause: '   ' }, ui), 'bad-request', /根因/)
stated = ux.reviewItem({ itemId: stated.id, expectedVersion: stated.version, result: 'pass', method: 'device', rootCause: '  启动时读了空配置  ' }, ui).item
assert.deepEqual([stated.status, stated.resolution.id, stated.rootCause], ['done', 'fixed', '启动时读了空配置'])

// Today's attention lists: everything awaiting review, and open work untouched for 14 days.
let idle = ux.createItem({ spaceId: rev.id, title: '很久没动' }, ui).item
let waitingReview = advance(advance(ux.createItem({ spaceId: rev.id, title: '等验收', executor: 'dsh' }, ui).item, 'doing'), 'verify')
const doneLongAgo = ux.createItem({ spaceId: rev.id, title: '早就不做' }, ui).item
ux.setStatus({ itemId: doneLongAgo.id, expectedVersion: doneLongAgo.version, status: 'done', resolutionId: 'wont_do' }, ui)
const parked = ux.createItem({ spaceId: rev.id, title: '将来也许不算停滞', someday: true }, ui).item
clock.now += 14 * 24 * 60 * 60 * 1000 - 1_000
assert.deepEqual(ux.today().stale.map((item) => item.id), [], 'fourteen days minus a second is not stale yet')
clock.now += 2_000
let attention = ux.today()
assert.equal(attention.staleDays, 14)
assert.deepEqual(attention.stale.map((item) => item.id).toSorted(), [idle.id].toSorted(), 'only scheduled open work in todo or doing goes stale')
assert.ok(!attention.stale.some((item) => item.id === parked.id || item.id === waitingReview.id))
assert.deepEqual(attention.awaitingReview.map((item) => item.id), [waitingReview.id])
idle = advance(idle, 'doing')
assert.deepEqual(ux.today().stale, [], 'touching an item clears it from the stale list')
ux.setItemDeleted({ itemId: waitingReview.id, expectedVersion: waitingReview.version, deleted: true }, ui)
assert.deepEqual(ux.today().awaitingReview, [], 'deleted items leave the review list')

// Space summaries count open work and open issues; archived spaces are left out.
ux.setSpaceArchived({ spaceId: archivedSpace.id, expectedVersion: ux.listDefinitions().spaces.find((space) => space.id === archivedSpace.id).version, archived: true }, ui)
advance(ux.createItem({ spaceId: rev.id, title: '开着的缺陷', typeId: 'issue' }, ui).item, 'doing')
assert.deepEqual(ux.spaceSummaries().map((space) => [space.key, space.openCount, space.openIssueCount]), [['REV', 3, 1]])

console.log('workbench model: permissions, required spaces, legacy triage migration and import, state machine, verification rounds, dependencies, projects, numbering, fields, tags, executors, checklist, plans, search, audit, transfer, interface review and attention lists passed')
