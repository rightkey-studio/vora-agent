// Partners making a project or another partner: what the user is asked, what only the user gives, and what comes of it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { PartnerConductor } from '../engine/conductor.js'
import { PartnerSettings } from '../engine/settings.js'
import { createGroups } from '../groups/index.js'
import { fakeClock, settled, temporary } from '../groups/test-kit.mjs'
import { DEFAULT_SOUL } from './home.js'
import { PartnerRegistry } from './registry.js'

const route = { engine: 'hx-scripted', provider: 'hx-source', model: 'hx-model-b' }
const NOBODY = { userTask: false, todo: false }
const USER = { userTask: true, todo: true }
const PROJECT = { name: '新官网', reason: '是一件要做几个月的事', quotes: ['给新官网建个项目'] }
const PARTNER = { name: '程骁', job_title: '测试工程师', duties: '回归测试和提 Bug', personality: '说话直接，先说结论', avatar: 'kai', voice: 'dylan', reason: '每周都要测', quotes: ['再给我建一个测试'] }

async function setup(t, system = {}) {
  const registry = new PartnerRegistry(temporary(t)), engine = scriptedEngine({ steer: true })
  engine.reply = () => new Promise(() => {})
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: route, rules: () => ({ partnerPersona: 'P', partnerMemory: 'M', mainRules: 'R' }), report: error => { throw error } })
  const settings = new PartnerSettings({ registry, conductor })
  const groups = createGroups({ registry, conductor, clock: fakeClock(), report: error => { throw error } })
  t.after(async () => { await groups.close(); await conductor.close(); registry.close() })
  const lin = registry.create({ name: '林舟', avatar: 'gallery:mochi' }).id, qiao = registry.create({ name: '老乔' }).id
  const site = registry.createProject({ name: '官网', folders: [temporary(t)], partners: [lin] }).id
  registry.createProject({ name: '商城', partners: [] })
  registry.setSystem(lin, system)
  const main = conductor.sessionIdOf(lin), handle = () => engine.handles.findLast(row => row.spec.sessionId === main)
  await conductor.send(lin, { text: '给新官网建个项目，再给我建一个测试' })
  await settled()
  const use = (name, args, grants = USER) => handle().spec.tools().find(tool => tool.name === name).execute(args, { callId: 'c', turn: () => ({ id: 't', inputs: [{ text: '', grants }] }) })
  return { registry, conductor, settings, requests: groups.requests, lin, qiao, site, main, handle, use, folder: () => temporary(t) }
}
const answers = (registry, id) => registry.messages(id).filter(row => row.content.kind === 'request-answer').map(row => row.content)

test('a project is made on the user’s yes, with the folders only the user gives', async t => {
  const { registry, requests, lin, qiao, main, handle, use, folder } = await setup(t)
  const result = await use('project_create', { ...PROJECT, partners: ['老乔'] })
  assert.deepEqual([result.created, result.waiting, registry.projects().length], [false, true, 2])
  const [request] = requests.requestsOf(lin)
  assert.deepEqual({ ...request, id: 0, createdAt: 0 }, { id: 0, createdAt: 0, ability: 'projects', partnerId: lin, chatId: lin, name: '新官网', reason: PROJECT.reason, members: [{ id: lin, name: '林舟' }, { id: qiao, name: '老乔' }].sort((a, b) => registry.list().findIndex(p => p.id === a.id) - registry.list().findIndex(p => p.id === b.id)) })
  handle().finish()
  await settled()
  const chosen = folder(), { state, made } = requests.answer(request.id, 'once', { folders: [chosen] })
  await settled()
  assert.deepEqual([state, made.kind], ['granted', 'project'])
  assert.deepEqual([registry.project(made.id).name, registry.project(made.id).folders], ['新官网', [chosen]])
  assert.deepEqual(registry.projectPartners(made.id).map(partner => partner.id).sort(), [lin, qiao].sort())
  assert.equal(registry.get(lin).system.projects, 'ask', 'once is once')
  assert.match(answers(registry, main).at(-1).text, /选了文件夹/u)
  assert.deepEqual(requests.answer(request.id, 'once', { folders: [folder()] }), { state, made }, 'answered again it stays what it was')
})

test('no tool takes a folder, and always allowed the project begins without one', async t => {
  const { registry, handle, use } = await setup(t, { projects: 'always' })
  const tool = handle().spec.tools().find(row => row.name === 'project_create')
  assert.ok(!JSON.stringify(Object.keys((tool.parameters ?? tool.inputSchema).properties)).includes('folder'))
  const result = await use('project_create', PROJECT)
  assert.equal(result.created, true)
  assert.deepEqual(registry.projects().find(project => project.name === '新官网').folders, [])
  await assert.rejects(async () => use('project_create', { ...PROJECT, name: '商 城' }), { code: 'project-exists' })
  await assert.rejects(async () => use('project_create', { ...PROJECT, name: '另一个', partners: ['没有这人'] }), { code: 'not-found' })
})

test('a partner is made as asked for, and may do nothing by itself yet', async t => {
  const { registry, conductor, requests, lin, site, handle, use } = await setup(t)
  await use('partner_create', { ...PARTNER, projects: ['官网'] })
  const [request] = requests.requestsOf(lin)
  assert.deepEqual([request.name, request.jobTitle, request.description, request.personality, request.projectName], ['程骁', '测试工程师', '回归测试和提 Bug', '说话直接，先说结论', '官网'])
  handle().finish()
  await settled()
  const { made } = requests.answer(request.id, 'always')
  await settled()
  const partner = registry.get(made.id)
  assert.deepEqual([made.kind, partner.name, partner.jobTitle, partner.description, registry.partnerProjects(made.id).map(project => project.id)], ['partner', '程骁', '测试工程师', '回归测试和提 Bug', [site]])
  assert.deepEqual(new Set(Object.values(partner.system)), new Set(['ask']))
  assert.equal(registry.get(lin).system.partners, 'always', 'the leave is of the one who asked')
  assert.match(registry.home(made.id).readSoul(), /你是程骁，测试工程师。[^]*先说结论/u)
  assert.deepEqual([partner.avatar, conductor.speakerOf(made.id)], ['gallery:kai', 'dylan'], 'the looks and the voice the model chose')
})

test('what the user left out of a partner stays plain; a name twice, or a project it is not in, is refused', async t => {
  const { registry, use } = await setup(t, { partners: 'always' })
  await use('partner_create', { ...PARTNER, personality: undefined })
  assert.equal(registry.home(registry.list().find(partner => partner.name === '程骁').id).readSoul(), DEFAULT_SOUL)
  await assert.rejects(async () => use('partner_create', PARTNER), { code: 'duplicate-name' })
  await assert.rejects(async () => use('partner_create', { ...PARTNER, name: '阿冲', avatar: 'pip', projects: ['商城'] }), { code: 'no-project' })
  await assert.rejects(async () => use('partner_create', { ...PARTNER, name: '阿冲' }), error => error.code === 'avatar-taken' && /theo（男/u.test(error.message) && !/kai（/u.test(error.message), 'nobody else’s face')
  assert.equal(registry.list().length, 3)
})

test('what was made is led to at once, allowed or asked for, and told as it stands now', async t => {
  const { registry, requests, conductor, lin, main, handle, use } = await setup(t, { partners: 'always' })
  const told = []
  conductor.observe((chatId, event) => { if (event.message?.content.kind === 'made') told.push([chatId, event.message.content.name]) })
  const cards = () => requests.asTheyStand(registry.messages(main)).filter(row => row.content.kind === 'made').map(({ content }) => content)
  await use('partner_create', PARTNER)
  const { made: partner, ...card } = cards()[0]
  assert.deepEqual([partner.kind, card.name, card.jobTitle, card.avatar, card.gone], ['partner', '程骁', '测试工程师', registry.get(partner.id).avatar, undefined])
  await use('project_create', PROJECT)
  handle().finish()
  await settled()
  const { made } = requests.answer(requests.requestsOf(lin)[0].id, 'once')
  assert.deepEqual([cards()[1].made, told], [made, [[lin, '程骁'], [lin, '新官网']]])
  await settled()
  assert.equal(answers(registry, main).at(-1).carded, true)
  registry.updateProject(made.id, { name: '官网二期' })
  assert.equal(cards()[1].name, '官网二期')
  registry.deleteProject(made.id)
  assert.deepEqual([cards()[1].name, cards()[1].gone], ['新官网', true])
})

test('a yes carries what the user asked for on to the next one; a no does not', async t => {
  const { requests, lin, handle, use } = await setup(t)
  const answered = async decision => {
    handle().finish()
    await settled()
    requests.answer(requests.requestsOf(lin)[0].id, decision)
    await settled()
    return handle().sent.at(-1)
  }
  await use('partner_create', PARTNER)
  const yes = await answered('once')
  assert.match(yes.text, /「程骁」已经建好。[^]*还有没做完的，现在接着做/u)
  assert.equal((await use('partner_create', { ...PARTNER, name: '周礼', avatar: 'theo', voice: 'ryan' }, yes.inputs[0].grants)).waiting, true)
  const no = await answered('refuse')
  await assert.rejects(async () => use('project_create', PROJECT, no.inputs[0].grants), { code: 'user-only' })
})

test('neither goes ahead on the host’s word, after a no, or once the name is taken', async t => {
  const { registry, requests, lin, main, handle, use } = await setup(t)
  await assert.rejects(async () => use('project_create', PROJECT, NOBODY), { code: 'user-only' })
  await assert.rejects(async () => use('partner_create', PARTNER, NOBODY), { code: 'user-only' })
  await use('project_create', PROJECT)
  await assert.rejects(async () => use('project_create', { ...PROJECT, name: '第二个' }), { code: 'not-now' })
  await use('partner_create', PARTNER)
  const [project, partner] = ['projects', 'partners'].map(ability => requests.requestsOf(lin).find(row => row.ability === ability))
  assert.throws(() => requests.answer(partner.id, 'once', { folders: ['/tmp'] }), { code: 'invalid-input' })
  handle().finish()
  await settled()
  registry.createProject({ name: '新官网' })
  assert.deepEqual(requests.answer(project.id, 'once'), { state: 'void', made: null })
  assert.equal(requests.answer(partner.id, 'refuse').state, 'refused')
  await settled()
  handle().finish()
  await settled()
  assert.deepEqual(answers(registry, main).map(row => row.state), ['void', 'refused'])
  assert.equal((await use('partner_create', PARTNER)).refused, true)
  assert.equal(registry.list().length, 2)
})
