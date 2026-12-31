// Partners opening a conversation of their own: when they may, what the user is asked, and where the matter goes on.
import test from 'node:test'
import assert from 'node:assert/strict'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { PartnerConductor } from '../engine/conductor.js'
import { buildHandoff } from '../engine/handoff.js'
import { createGroups } from '../groups/index.js'
import { fakeClock, settled, temporary } from '../groups/test-kit.mjs'
import { PartnerRegistry } from '../partners/registry.js'
import { conversationLink } from './link.js'

const route = { engine: 'hx-scripted', provider: 'hx-source', model: 'hx-model-b' }
const NOBODY = { userTask: false, todo: false }
const USER = { userTask: true, todo: true }
const WANTED = { title: '登录页回归测试', goal: '登录的 22 条用例跑完', reason: '要跑很久，和这里聊的不相干', project: '官网', quotes: ['登录页你单独开个对话'] }

async function setup(t, { allowed = false, linked = true, root = temporary(t) } = {}) {
  const registry = new PartnerRegistry(root)
  const engine = scriptedEngine({ steer: true })
  engine.reply = () => new Promise(() => {})
  const reports = []
  const report = (error, what) => reports.push(`${what}: ${error.message}`)
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: route, rules: () => ({ partnerPersona: 'P', partnerMemory: 'M', mainRules: 'R' }), report })
  const groups = createGroups({ registry, conductor, clock: fakeClock(), report })
  let closed = false
  const close = async () => { if (closed) return; closed = true; await groups.close(); await conductor.close(); registry.close() }
  t.after(close)
  const lin = registry.create({ name: '林舟' }).id
  const site = registry.createProject({ name: '官网', folders: [temporary(t)], partners: linked ? [lin] : [] }).id
  const shop = registry.createProject({ name: '商城', folders: [temporary(t)], partners: [] }).id
  if (allowed) registry.setSystem(lin, { conversations: 'always' })
  const main = conductor.sessionIdOf(lin)
  const of = sessionId => engine.handles.findLast(handle => handle.spec.sessionId === sessionId)
  const names = sessionId => of(sessionId).spec.tools().map(tool => tool.name)
  const ask = (args = {}, { grants = USER, at = main } = {}) => of(at).spec.tools().find(tool => tool.name === 'conversation_open').execute({ ...WANTED, ...args }, { callId: 'c', turn: () => ({ id: 't', inputs: [{ text: '', grants }] }) })
  const say = async (text, chatId = lin) => { await conductor.send(chatId, { text }); await settled() }
  const end = async (sessionId = main, outcome) => { of(sessionId).finish(outcome); await settled() }
  for (const text of ['我周末要去体检', '登录页你单独开个对话测，用例都跑完']) {
    await say(text)
    if (text.startsWith('我')) await end()
  }
  return { registry, engine, conductor, groups, requests: groups.requests, reports, lin, site, shop, main, of, names, ask, say, end, close }
}
const conversations = registry => registry.tasks()
const opened = (registry, id) => registry.messages(id).filter(row => row.content.kind === 'conversation-opened')

test('where it is to ask first nothing is opened, and a yes opens it in the project and begins there', async t => {
  const { registry, conductor, requests, reports, lin, site, main, of, names, ask, end } = await setup(t)
  const result = await ask()
  assert.deepEqual([result.opened, result.waiting, conversations(registry).length], [false, true, 0])
  const [request] = requests.requestsOf(lin)
  assert.deepEqual({ ...request, id: 0, createdAt: 0 }, { id: 0, createdAt: 0, ability: 'conversations', partnerId: lin, chatId: lin, name: WANTED.title, goal: WANTED.goal, reason: WANTED.reason, projectName: '官网' })
  await end()
  const { state, made } = requests.answer(request.id, 'once')
  await settled()
  assert.deepEqual([state, made.kind], ['granted', 'conversation'])
  const session = registry.session(made.id)
  assert.deepEqual([session.title, session.projectId, session.partnerId], [WANTED.title, site, lin])
  const [row] = opened(registry, made.id)
  assert.deepEqual([row.role, row.source, row.content.from, row.content.said.map(line => line.text)], ['notice', 'host', { id: lin, title: '林舟' }, ['登录页你单独开个对话测，用例都跑完']])
  // It begins by itself, on the host's word, and hears of nothing else that was said.
  const [sent] = of(made.id).sent
  assert.deepEqual(sent.inputs.map(input => [input.grants, input.source.kind]), [[NOBODY, 'host']])
  assert.ok(sent.text.includes(conversationLink(lin)) && sent.text.includes(WANTED.goal))
  assert.doesNotMatch(sent.text, /体检/)
  assert.equal(names(made.id).includes('conversation_open'), false, 'it opens no other')
  // The partner is told where it was asked; the way there is the host's card.
  assert.ok(of(main).sent.at(-1).text.includes(WANTED.title))
  assert.equal(of(main).sent.at(-1).text.includes(conversationLink(made.id)), false)
  assert.deepEqual(registry.messages(main).filter(line => line.content.kind === 'request-answer').map(({ content }) => [content.ability, content.state, content.made]), [['conversations', 'granted', made]])
  await end()
  await end(made.id)
  assert.match(buildHandoff(registry.messages(made.id), { reason: 'engine-switch' }).text, /### 宿主通知（[^\n]*\n这是你为一件事新开的对话/)
  assert.deepEqual([requests.answer(request.id, 'once').made, conversations(registry).length], [made, 1], 'pressed twice it is one')
  assert.deepEqual([conductor.waitingFor(lin), reports], [null, []])
})

test('where the user always allows it, it is opened at once, for what the user asked and nothing else', async t => {
  const { registry, lin, main, ask, end } = await setup(t, { allowed: true })
  await assert.rejects(async () => ask({}, { grants: NOBODY }), { code: 'user-only' })
  await assert.rejects(async () => ask({ project: '商城' }), { code: 'no-project' }, 'only where it works already')
  assert.deepEqual(registry.partnerProjects(lin).map(project => project.name), ['官网'])
  const result = await ask()
  assert.equal(result.opened, true)
  await settled()
  const [task] = conversations(registry)
  assert.equal(result.note.includes(conversationLink(task.id)), false, 'the card leads there')
  await assert.rejects(async () => ask({ title: '登录页 回归测试' }), { code: 'conversation-exists' })
  // Put away it is over, and the same may begin anew.
  registry.setTaskArchived(task.id, true)
  assert.equal((await ask()).opened, true)
  assert.equal(opened(registry, main).length, 0)
})

test('a no holds until the user speaks, another matter waits its turn, and leaving the project ends the request', async t => {
  const { registry, conductor, requests, lin, site, main, of, ask, say, end } = await setup(t)
  await ask()
  await assert.rejects(async () => ask({ title: '首页提速' }), { code: 'not-now' })
  await ask({ goal: '冒烟跑完就行' })
  assert.deepEqual(requests.requestsOf(lin).map(row => row.goal), ['冒烟跑完就行'], 'the same matter put otherwise takes its place')
  await end()
  requests.answer(requests.requestsOf(lin)[0].id, 'refuse')
  await settled()
  assert.match(of(main).sent.at(-1).text, /用户没有同意新建对话/)
  assert.equal((await ask()).refused, true)
  await end()
  await say('那还是开吧')
  assert.equal((await ask()).waiting, true)
  const [{ id }] = requests.requestsOf(lin)
  await conductor.leaveProject([lin], site, () => registry.setPartnerProject(lin, site, false))
  assert.deepEqual([requests.answer(id, 'once').state, conversations(registry).length], ['void', 0])
  assert.deepEqual(registry.partnerProjects(lin), [], 'a yes gives no project back')
})

test('switched off, or without a project, there is no such tool', async t => {
  const { registry, lin, main, names, of } = await setup(t)
  const { execute } = of(main).spec.tools().find(tool => tool.name === 'conversation_open')
  registry.setSystem(lin, { conversations: 'off' })
  assert.equal(names(main).includes('conversation_open'), false)
  await assert.rejects(async () => execute(WANTED, { callId: 'c', turn: () => ({ id: 't', inputs: [{ text: '', grants: USER }] }) }), { code: 'ability-off' })
  const other = await setup(t, { linked: false })
  assert.equal(other.names(other.main).includes('conversation_open'), false)
})
