// Plans: what the timeline keeps of one, its file, and the user letting it go ahead.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { PartnerRegistry } from '../partners/registry.js'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { buildHandoff } from './handoff.js'
import { PartnerConductor } from './conductor.js'
import { planFacts, writePlan } from './plan.js'
import { PartnerSettings } from './settings.js'

const settled = () => new Promise(resolve => setTimeout(resolve, 20))
const folder = t => { const path = mkdtempSync(join(tmpdir(), 'vora-plan-')); t.after(() => rmSync(path, { recursive: true, force: true, maxRetries: 5 })); return path }

test('a plan goes by its first heading and its first paragraph, in plain words', () => {
  assert.deepEqual(planFacts('# 给 `greet.js` 加**英文**\n\n## 目标\n\n在 [greet.js](file:///a) 里\n加一个函数。\n\n- 一步'), { title: '给 greet.js 加英文', summary: '在 greet.js 里 加一个函数。' })
  assert.deepEqual(planFacts('# 计划：问候\n## 目标\n写两个文件：\n\n- a.js'), { title: '问候', summary: '写两个文件' })
  assert.deepEqual(planFacts('- 只有步骤'), { title: '计划', summary: '' })
})

test('a plan file has a name every system takes, and another plan does not replace it', t => {
  const plans = join(folder(t), 'plans')
  const first = writePlan(plans, { text: '# a', title: '前端/后端: "改"？' })
  assert.equal(basename(first), '前端 后端 改 ？.md')
  assert.equal(basename(writePlan(plans, { text: '# b', title: '前端/后端: "改"？' })), '前端 后端 改 ？ 2.md')
  assert.equal(writePlan(plans, { text: '# c', title: '改名' }, first), first)
  assert.equal(readFileSync(first, 'utf8'), '# c\n')
  assert.equal(basename(writePlan(plans, { text: 'x', title: 'CON' })), '计划.md')
  assert.equal(readdirSync(plans).length, 3)
})

function setup(t) {
  const registry = new PartnerRegistry(folder(t))
  const planner = scriptedEngine()
  const other = { ...scriptedEngine(), id: 'hx-other' }
  const plain = { ...scriptedEngine(), id: 'hx-plain' }
  plain.capabilities = { ...plain.capabilities, plan: false }
  const conductor = new PartnerConductor({ registry, engines: [planner, other, plain], defaultRoute: { engine: planner.id }, rules: () => ({}), report: error => { throw error } })
  const memory = { read: () => ({ favorites: [], recents: [], model: null, permission: null }), noteChosen() {}, noteModel() {}, notePermission() {}, setFavorite() {} }
  const settings = new PartnerSettings({ registry, conductor, picks: memory, defaultChoice: { read: () => null, write() {} }, lastChoice: memory })
  t.after(async () => { await conductor.close(); registry.close() })
  const task = registry.createTask({ kind: 'dialogue', route: { engine: planner.id, permission: 'full' } })
  const handle = () => planner.handles.at(-1)
  const plan = text => { handle().emit({ type: 'message', clientId: `plan:${text}`, role: 'plan', content: { text } }); handle().finish(); return registry.openPlan(task.id) }
  return { registry, conductor, settings, planner, other, task, handle, plan }
}

test('a changed plan goes to the same file; letting it go ahead turns plan mode off and hands it over whole', async t => {
  const { registry, conductor, settings, task, handle, plan } = setup(t)
  assert.deepEqual(settings.plan(task.id), { on: false, engine: 'hx-scripted', supported: true })
  await settings.setPlan(task.id, true)
  await conductor.send(task.id, { text: '加英文' })
  assert.equal(handle().spec.currentRoute().plan, true)
  assert.equal(handle().spec.currentRoute().permission, 'full', 'the permission mode is kept for the work')
  const first = plan('# 加英文\n\n加一个函数。')
  assert.deepEqual([first.content.title, first.content.summary, basename(first.content.path)], ['加英文', '加一个函数。', '加英文.md'])
  await conductor.send(task.id, { text: '再加测试' })
  await assert.rejects(conductor.startPlan(task.id, first.id), { code: 'busy' })
  const second = plan('# 加英文和测试\n\n两处。')
  assert.equal(second.content.path, first.content.path)
  assert.match(readFileSync(first.content.path, 'utf8'), /^# 加英文和测试/)
  await assert.rejects(conductor.startPlan(task.id, first.id), { code: 'plan-changed' })

  await conductor.startPlan(task.id, second.id)
  await settled()
  assert.equal(settings.plan(task.id).on, false)
  assert.equal(handle().spec.currentRoute().plan, false)
  assert.match(handle().sent.at(-1).text, /批准[\s\S]*<approved-plan>\n# 加英文和测试\n\n两处。\n<\/approved-plan>/)
  const approval = registry.messages(task.id).at(-1)
  assert.deepEqual([approval.role, approval.content], ['notice', { kind: 'plan-approved', planId: second.id }])
  assert.equal(registry.openPlan(task.id), null)
  handle().finish()
  await assert.rejects(conductor.startPlan(task.id, second.id), { code: 'plan-changed' })

  const { text } = buildHandoff(registry.messages(task.id), { reason: 'engine-switch' })
  assert.match(text, /给出的计划\n# 加英文和测试/)
  assert.match(text, /用户批准了上面的计划/)

  await settings.setPlan(task.id, true)
  await conductor.send(task.id, { text: '再来一个' })
  assert.notEqual(plan('# 加英文\n\n另一件事。').content.path, first.content.path, 'an approved plan keeps its file')
})

test('plan mode stays with the conversation on another engine that has one, and ends on one that has none', async t => {
  const { conductor, settings, task, handle, plan } = setup(t)
  const events = []
  conductor.subscribe(task.id, event => { if (event.type === 'plan') events.push(settings.plan(task.id)) })
  await settings.setPlan(task.id, true)
  await conductor.send(task.id, { text: '一' })
  plan('# 甲')
  await settings.setModel(task.id, { engine: 'hx-other', provider: 'hx-source', model: 'hx-model-a' })
  assert.deepEqual(settings.plan(task.id), { on: true, engine: 'hx-other', supported: true })
  await settings.setPermission(task.id, 'ask')
  assert.equal(settings.plan(task.id).on, true)
  await settings.setModel(task.id, { engine: 'hx-plain', provider: 'hx-source', model: 'hx-model-a' })
  assert.deepEqual(settings.plan(task.id), { on: false, engine: 'hx-plain', supported: false })
  await assert.rejects(settings.setPlan(task.id, true), { code: 'plan-unsupported' })
  assert.deepEqual(events.map(({ on, engine }) => [on, engine]), [[true, 'hx-scripted'], [true, 'hx-other'], [false, 'hx-plain']])
  assert.ok(handle())
})

test('a partner’s own chat has no plan mode', async t => {
  const { registry, settings } = setup(t)
  const partner = registry.create({ name: '林舟' })
  await assert.rejects(settings.setPlan(partner.id, true), { code: 'plan-unsupported' })
})
