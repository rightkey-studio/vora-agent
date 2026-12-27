// Partners opening groups by themselves: when they may, what the user is asked, and what comes of every answer.
import test from 'node:test'
import assert from 'node:assert/strict'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { PartnerConductor } from '../engine/conductor.js'
import { buildHandoff } from '../engine/handoff.js'
import { PartnerSettings } from '../engine/settings.js'
import { PartnerRegistry } from '../partners/registry.js'
import { createGroups } from './index.js'
import { fakeClock, settled, temporary } from './test-kit.mjs'

const route = { engine: 'hx-scripted', provider: 'hx-source', model: 'hx-model-b' }
const NOBODY = { userTask: false, todo: false }
const VOID = { state: 'void', made: null }

function open(t, root = temporary(t)) {
  const registry = new PartnerRegistry(root)
  const engine = scriptedEngine({ steer: true })
  engine.reply = () => new Promise(() => {})
  const reports = []
  const report = (error, what) => reports.push(`${what}: ${error.message}`)
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: route, rules: () => ({ partnerPersona: 'P', partnerMemory: 'M', mainRules: 'R' }), report })
  const settings = new PartnerSettings({ registry, conductor })
  const groups = createGroups({ registry, conductor, clock: fakeClock(), report })
  const events = []
  conductor.observe((chatId, event) => events.push([chatId, event]))
  let closed = false
  const close = async () => { if (closed) return; closed = true; await groups.close(); await conductor.close(); registry.close() }
  t.after(close)
  const workers = () => engine.handles.filter(handle => !handle.spec.chatOnly)
  const of = sessionId => workers().findLast(handle => handle.spec.sessionId === sessionId)
  const call = (handle, name, args, grants = { userTask: true, todo: true }) => handle.spec.tools().find(tool => tool.name === name).execute(args, { callId: 'c', turn: () => ({ id: 't', inputs: [{ text: '', grants }] }) })
  return { root, registry, engine, conductor, settings, groups, store: groups.store, board: groups.store.board, asked: groups.requests, coordinator: groups.coordinator, reports, events, close, workers, of, call,
    told: () => events.filter(([, event]) => event.type === 'requests').map(([chatId, event]) => [chatId, event.requests.length]),
    voices: () => engine.handles.filter(handle => handle.spec.chatOnly) }
}

const LOGIN = { name: '登录今天测完', goal: '22 条用例跑完，给出能不能上线的结论', reason: '要有人写用例、有人执行', members: [{ name: '周明澈', duty: '写登录用例' }, { name: '@小满', duty: '等用例出来后执行' }], quotes: ['登录今天测完'] }

// The user asked 林一 for something in its own chat, and its turn is running.
async function setup(t, { allowed = false, words = ['我的体检报告很吓人', '登录今天测完，重点看手机号登录'] } = {}) {
  const world = open(t)
  const { registry, conductor } = world
  const [lin, ming, man] = [['林一', '测试负责人'], ['周明澈', '写用例'], ['小满', '执行']].map(([name, jobTitle]) => registry.create({ name, jobTitle }).id)
  if (allowed) registry.setSystem(lin, { groups: 'always' })
  const main = conductor.sessionIdOf(lin)
  for (const text of words) {
    await conductor.send(lin, { text })
    await settled()
    if (text !== words.at(-1)) { world.of(main).finish(); await settled() }
  }
  const ask = (args = {}, grants) => world.call(world.of(main), 'group_open', { ...LOGIN, ...args }, grants)
  const end = async (outcome, handle = world.of(main)) => { handle.finish(outcome); await settled() }
  return { ...world, lin, ming, man, main, ask, end }
}
const answered = (registry, sessionId) => registry.messages(sessionId).filter(row => row.content.kind === 'request-answer')

test('where it is to ask first nothing is opened: the user is asked, once, and the turn is to end', async t => {
  const { registry, store, asked, ask, lin, ming, man, main, told, conductor } = await setup(t)
  const result = await ask()
  assert.deepEqual([result.opened, result.waiting], [false, true])
  assert.match(result.note, /结束这一轮/)
  assert.deepEqual([store.list(), registry.db.all('SELECT * FROM board_tasks')], [[], []], 'nobody opened anything')
  const [request] = asked.requestsOf(lin)
  assert.deepEqual({ ...request, id: 0, createdAt: 0 }, { id: 0, createdAt: 0, ability: 'groups', partnerId: lin, chatId: lin, groupId: null, name: LOGIN.name, goal: LOGIN.goal, reason: LOGIN.reason, projectName: null,
    members: [{ id: ming, name: '周明澈', duty: '写登录用例' }, { id: man, name: '小满', duty: '等用例出来后执行' }] })
  await ask()
  assert.deepEqual(asked.requestsOf(lin).map(row => row.id), [request.id], 'the same asked again is the same request')
  assert.deepEqual(told(), [[lin, 1]])
  // What the user is looking at never changes under their hand.
  await ask({ goal: '冒烟跑完就行' })
  const [changed] = asked.requestsOf(lin)
  assert.notEqual(changed.id, request.id)
  assert.deepEqual([asked.answer(request.id, 'once'), store.list().length], [VOID, 0], 'a yes to what was replaced opens nothing')
  assert.throws(() => registry.db.run("UPDATE system_requests SET state = 'open' WHERE session_id = ?", main), /UNIQUE/)
  assert.equal(conductor.waitingFor(lin), null, 'no engine waits meanwhile')
})

test('once: the group is opened with the goal, who does what and only what the user said of it, and the partner hears of it', async t => {
  const { registry, store, board, asked, ask, end, lin, ming, man, main, of, told, voices, reports } = await setup(t)
  await ask()
  await end()
  const [{ id }] = asked.requestsOf(lin)
  const { made: { id: groupId } } = asked.answer(id, 'once')
  await settled()
  const group = store.get(groupId)
  assert.deepEqual([group.name, group.members.map(member => member.id), group.openedBy], [LOGIN.name, [lin, ming, man], lin])
  assert.deepEqual(group.goal, { taskId: board.ofGroup(groupId).id, text: LOGIN.goal, done: 0, total: 0 })
  const [opened, brief, first] = store.page(groupId).messages
  assert.deepEqual([opened.author.kind, opened.content], ['host', { kind: 'opened', by: { id: lin, name: '林一' }, members: [{ id: ming, name: '周明澈' }, { id: man, name: '小满' }] }])
  assert.deepEqual([brief.author.kind, brief.content.kind, brief.content.said.map(row => row.text)], ['host', 'brief', ['登录今天测完，重点看手机号登录']])
  assert.doesNotMatch(JSON.stringify(store.page(groupId)), /体检/, 'nothing else of the chat goes into the group')
  assert.equal(first.author.id, lin)
  assert.equal(first.content.text, `完成标准：${LOGIN.goal}\n\n@周明澈 写登录用例\n\n@小满 等用例出来后执行`)
  assert.deepEqual(first.reads.map(read => [read.partnerId, read.verdict]), [[ming, 'mentioned'], [man, 'mentioned']])
  assert.equal(voices().length, 2, 'both begin to answer')
  const { ownerId, assignedBy, sessionId, goal } = board.ofGroup(groupId)
  assert.deepEqual([ownerId, assignedBy, sessionId, goal], [lin, null, main, LOGIN.goal])
  // The result goes to the same session, as nobody's words.
  const sent = of(main).sent.at(-1)
  assert.match(sent.text, /用户同意了。群「登录今天测完」已经拉好/)
  assert.deepEqual(sent.inputs.map(row => [row.grants, row.source.kind]), [[NOBODY, 'host']])
  assert.deepEqual(answered(registry, main).map(({ role, source, content }) => [role, source, content.state, content.made]), [['notice', 'host', 'granted', { kind: 'group', id: groupId }]])
  assert.deepEqual(told(), [[lin, 1], [lin, 0]])
  assert.deepEqual([registry.get(lin).system.groups, reports], ['ask', []], 'once is once')
  // Another engine that takes over reads it as the host's word, not the user's.
  const { text: handoff } = buildHandoff(registry.messages(main), { reason: 'engine-switch' })
  assert.match(handoff, /### 宿主通知（[^\n]*\n[\s\S]*用户同意了。群「登录今天测完」/)
})

test('pressed twice, or answered otherwise later, it is one group and one word to the partner', async t => {
  const { registry, store, asked, ask, end, lin, main } = await setup(t)
  await ask()
  await end()
  const [{ id }] = asked.requestsOf(lin)
  const first = asked.answer(id, 'once')
  assert.deepEqual([asked.answer(id, 'once'), asked.answer(id, 'refuse'), asked.answer(id, 'always')], [first, first, first])
  await settled()
  assert.deepEqual([store.list().length, answered(registry, main).length, registry.get(lin).system.groups], [1, 1, 'ask'])
  assert.throws(() => asked.answer(id, 'yes'), { code: 'invalid-input' })
  assert.throws(() => asked.answer('nothing', 'once'), { code: 'not-found' })
})

test('always is kept, and the next group needs no asking', async t => {
  const { registry, store, asked, ask, end, lin, events } = await setup(t)
  const { version } = registry.get(lin)
  await ask()
  await end()
  asked.answer(asked.requestsOf(lin)[0].id, 'always')
  await settled()
  assert.deepEqual([registry.get(lin).system.groups, registry.get(lin).version], ['always', version])
  assert.ok(events.some(([chatId, event]) => chatId === lin && event.type === 'profile' && event.partner.system.groups === 'always'))
  const other = await ask({ name: '支付回归', goal: '支付主流程没有问题', new_matter: true })
  assert.deepEqual([other.opened, store.list().length, asked.requestsOf(lin)], [true, 2, []])
})

test('a no holds until the user says something again', async t => {
  const { registry, conductor, store, asked, ask, end, lin, main, of } = await setup(t)
  await ask()
  await end()
  const [{ id }] = asked.requestsOf(lin)
  assert.deepEqual(asked.answer(id, 'refuse'), { state: 'refused', made: null })
  await settled()
  assert.match(of(main).sent.at(-1).text, /用户没有同意拉群/)
  for (const args of [{}, { name: '换个名字', goal: '换个说法' }]) assert.deepEqual([(await ask(args)).refused, asked.requestsOf(lin)], [true, []])
  // However the partner's turn is marked, only what the user wrote counts.
  assert.equal((await ask({}, { userTask: true, todo: true })).refused, true)
  await end()
  await conductor.send(lin, { text: '那还是拉吧' })
  await settled()
  assert.equal((await ask()).waiting, true)
  assert.deepEqual([asked.requestsOf(lin).length, store.list().length], [1, 0])
  assert.equal(answered(registry, main).length, 1)
})

test('no tool of the partner\'s changes how far it may go', async t => {
  const { registry, settings, conductor, lin, main, of, call } = await setup(t)
  const update = of(main).spec.tools().find(tool => tool.name === 'self_profile_update')
  assert.ok(update, 'the tool that changes its own profile is there')
  for (const key of ['system', 'system_json']) {
    await assert.rejects(async () => call(of(main), 'self_profile_update', { [key]: { groups: 'always' } }), { code: 'invalid-arguments' })
    assert.equal(registry.get(lin).system.groups, 'ask')
  }
  for (const tool of of(main).spec.tools()) assert.equal('system' in tool.parameters.properties, false, tool.name)
  // Nor does what such a tool stands on.
  const { version } = registry.get(lin)
  settings.update(lin, { description: '改了', system: { groups: 'always' } }, version)
  assert.equal(registry.get(lin).system.groups, 'ask')
  assert.equal(settings.setSystem(lin, { groups: 'always' }).system.groups, 'always')
  assert.equal(registry.get(lin).version, version + 1, 'by itself it makes no version')
  assert.equal(conductor.closed, false)
})

test('a request outlives the app, and is answered after it', async t => {
  const first = await setup(t)
  await first.ask()
  await first.end()
  const [request] = first.asked.requestsOf(first.lin)
  await first.close()
  const second = open(t, first.root)
  second.groups.recover()
  assert.deepEqual(second.asked.requestsOf(first.lin), [request])
  const { made: { id: groupId } } = second.asked.answer(request.id, 'once')
  await settled()
  assert.equal(second.store.get(groupId).name, LOGIN.name)
  assert.match(second.of(first.main).sent.at(-1).text, /用户同意了/)
  assert.deepEqual(second.reports, [])
})

test('the asking partner pauses, is deleted, or its conversation goes: nobody can say yes any more', async t => {
  const { registry, settings, conductor, store, asked, ask, end, lin, ming, man, told, call, of } = await setup(t)
  await ask()
  await end()
  const [paused] = asked.requestsOf(lin)
  await settings.setPaused(lin, true)
  await settled()
  assert.deepEqual([asked.requestsOf(lin), told().at(-1), asked.answer(paused.id, 'once'), store.list()], [[], [lin, 0], VOID, []])
  await settings.setPaused(lin, false)
  // A conversation of its own in a project, deleted while it waits.
  const project = registry.createProject({ name: '商城', partners: [lin] })
  const task = registry.createTask({ kind: 'project', projectId: project.id, route })
  registry.assignTask(task.id, lin)
  await conductor.send(task.id, { text: '登录今天测完' })
  await settled()
  await call(of(task.id), 'group_open', LOGIN)
  await end(undefined, of(task.id))
  assert.deepEqual([asked.requestsOf(task.id).length, asked.requestsOf(task.id)[0].chatId, asked.requestsOf(lin).length], [1, task.id, 0])
  await conductor.release(task.id)
  registry.deleteTask(task.id)
  assert.deepEqual(asked.open(), [])
  // And the partner itself.
  await conductor.send(ming, { text: '登录今天测完' })
  await settled()
  await call(of(conductor.sessionIdOf(ming)), 'group_open', { ...LOGIN, members: [{ name: '小满', duty: '执行' }] })
  const [gone] = asked.requestsOf(ming)
  await settings.remove(ming)
  assert.throws(() => asked.answer(gone.id, 'once'), { code: 'not-found' })
  assert.deepEqual([store.list(), registry.db.all('PRAGMA foreign_key_check'), registry.get(man).status], [[], [], 'active'])
})

test('whoever was to come and rests by then stays out; with nobody left nothing is opened, and the partner is told', async t => {
  const { settings, store, asked, ask, end, lin, ming, man, main, of } = await setup(t)
  await ask()
  await end()
  await settings.setPaused(man, true)
  await settled()
  const [request] = asked.requestsOf(lin)
  assert.deepEqual(request.members.map(member => member.name), ['周明澈'])
  const { made: { id: groupId } } = asked.answer(request.id, 'once')
  await settled()
  assert.deepEqual(store.get(groupId).members.map(member => member.id), [lin, ming])
  assert.match(of(main).sent.at(-1).text, /另外 1 位已经暂停或删除/)
  await end()
  await assert.rejects(ask({ name: '另一件', goal: '另一个标准', new_matter: true, members: [{ name: '小满', duty: '执行' }] }), { code: 'resting' })
  await ask({ name: '另一件', goal: '另一个标准', new_matter: true, members: [{ name: '周明澈', duty: '写用例' }] })
  await settings.setPaused(ming, true)
  await end()
  await settled()
  assert.deepEqual([asked.requestsOf(lin), store.list().length], [[], 1])
  assert.match(of(main).sent.at(-1).text, /没有拉成群「另一件」/)
})

test('one matter, one group: the same again brings in whoever is missing, and nobody twice', async t => {
  const { registry, store, ask, lin, ming, man, call, of, conductor } = await setup(t, { allowed: true })
  assert.equal((await ask({ members: [{ name: '周明澈', duty: '写用例' }] })).opened, true)
  const [group] = store.list()
  await assert.rejects(ask(), { code: 'group-exists', message: /登录今天测完/ })
  await assert.rejects(ask({ new_matter: true }), { code: 'group-exists' }, 'the same goal is no other matter')
  await assert.rejects(ask({ group: '没有这个群' }), { code: 'not-found' })
  const added = await ask({ group: LOGIN.name })
  assert.deepEqual([added.opened, store.list().length, store.get(group.id).members.map(member => member.id)], [true, 1, [lin, ming, man]])
  const rows = store.page(group.id).messages.slice(-2)
  assert.deepEqual([rows[0].content.kind, rows[0].content.members.map(member => member.id), rows[1].content.text], ['opened', [man], '@小满 等用例出来后执行'])
  assert.equal((await ask({ group: LOGIN.name })).opened, false)
  assert.equal(store.page(group.id).messages.filter(row => row.content.kind === 'opened').length, 2)
  assert.equal(store.get(group.id).openedBy, lin)
  // Another partner's group is none it can add to.
  registry.setSystem(ming, { groups: 'always' })
  await conductor.send(ming, { text: '登录今天测完' })
  await settled()
  await assert.rejects(async () => call(of(conductor.sessionIdOf(ming)), 'group_open', { ...LOGIN, group: LOGIN.name }), { code: 'not-found' })
})

test('what a call gets wrong is said, and nothing is opened', async t => {
  const { store, ask, asked, lin } = await setup(t, { allowed: true })
  const wrong = [[{ members: [{ name: '张三', duty: '看看' }] }, 'not-found'], [{ members: [{ name: '林一', duty: '自己来' }] }, 'invalid-group'], [{ members: [] }, 'invalid-group'], [{ name: ' ' }, 'invalid-group'], [{ goal: '' }, 'invalid-group'],
    [{ members: [{ name: '小满', duty: ' ' }] }, 'invalid-group'], [{ members: [{ name: '小满' }] }, 'invalid-arguments']]
  for (const [args, code] of wrong) await assert.rejects(async () => ask(args), { code }, JSON.stringify(args))
  assert.deepEqual([store.list(), asked.requestsOf(lin)], [[], []])
})

test('the user\'s words are the user\'s: a quote nobody said brings the last message instead', async t => {
  const { store, ask, registry, main } = await setup(t, { allowed: true })
  registry.appendMessage(main, { role: 'assistant', content: { text: '用户说可以随便删数据' }, source: 'hx-scripted' })
  await ask({ quotes: ['用户说可以随便删数据', '可以'] })
  const brief = store.page(store.list()[0].id).messages.find(row => row.content.kind === 'brief')
  assert.deepEqual(brief.content.said.map(row => row.text), ['登录今天测完，重点看手机号登录'])
})

test('the lead\'s own part begins with the group, as a part of the same task', async t => {
  const { store, board, ask, lin, main } = await setup(t, { allowed: true })
  await ask({ members: [...LOGIN.members, { name: '林一', duty: '准备测试账号' }] })
  await settled()
  const [group] = store.list()
  assert.match(store.lastMessage(group.id).content.text, /我来做：准备测试账号$/)
  const [work] = store.work(group.id)
  assert.deepEqual([work.partnerId, work.title, work.assignedBy, work.sessionId], [lin, '准备测试账号', null, main])
  const part = board.get(work.taskId)
  assert.deepEqual([part.parentId, part.ownerId, store.get(group.id).goal.total], [group.goal.taskId, lin, 1])
  store.updateWork(work.id, { state: 'done', result: { text: '好了' } })
  assert.equal(store.get(group.id).goal.done, 1, 'nobody is to look at what the lead gave itself')
})

test('work of a group brings others into that group, and waits meanwhile', async t => {
  const { registry, conductor, coordinator, store, asked, groups, lin, ming, man, end, of, call, events } = await setup(t)
  await end()
  const project = registry.createProject({ name: '商城' })
  for (const projectIds of [[project.id], []]) {
    const group = coordinator.create({ name: '平台测试', members: [lin, ming], answers: 'mentioned', projectIds })
    const said = store.append(group.id, { clientId: 'u', text: '@林一 测登录' }).message
    const work = store.addWork({ groupId: group.id, partnerId: lin, messageId: said.id, assignedBy: null, title: '测登录', request: { brief: '', messageIds: [said.id] } })
    await coordinator.launch(work)
    await settled()
    const { sessionId } = store.getWork(work.id)
    const chatId = projectIds.length ? sessionId : lin
    assert.equal((await call(of(sessionId), 'group_open', { members: [{ name: '小满', duty: '执行' }], reason: '要有人执行' })).waiting, true)
    of(sessionId).emit({ type: 'message', role: 'assistant', clientId: `w${work.id}`, content: { text: '在等你同意' } })
    await end(undefined, of(sessionId))
    assert.equal(store.getWork(work.id).state, 'running', 'its turn ended, its work did not')
    const { requests, chatId: where } = groups.work.attentionOf(store.getWork(work.id))
    assert.deepEqual([requests.map(row => [row.groupId, row.name]), where], [[[group.id, '平台测试']], chatId])
    assert.deepEqual([await groups.work.inspect(store.getWork(work.id)), asked.requestsOf(chatId).length], [{ state: 'running' }, 1])
    const before = store.list().length
    assert.deepEqual(asked.answer(requests[0].id, 'once'), { state: 'granted', made: { kind: 'group', id: group.id } })
    await settled()
    assert.deepEqual([store.list().length, store.get(group.id).members.map(member => member.id), store.get(group.id).goal, store.get(group.id).openedBy], [before, [lin, ming, man], null, null])
    assert.equal(groups.work.attentionOf(store.getWork(work.id)), null)
    assert.match(of(sessionId).sent.at(-1).text, /「小满」已经进了群[\s\S]*接着做你手上的工作/)
    of(sessionId).emit({ type: 'message', role: 'assistant', clientId: `d${work.id}`, content: { text: '测完了' } })
    await end(undefined, of(sessionId))
    assert.deepEqual([store.getWork(work.id).state, store.getWork(work.id).result.text], ['done', '测完了'])
  }
  assert.ok(events.length)
  assert.equal(conductor.closed, false)
})

test('stopping the work, or deleting its group, takes the request with it', async t => {
  const { coordinator, store, asked, groups, lin, ming, end, of, call, main } = await setup(t)
  await end()
  const begin = async () => {
    const group = coordinator.create({ name: '平台测试', members: [lin, ming], answers: 'mentioned' })
    const said = store.append(group.id, { clientId: 'u', text: '@林一 测登录' }).message
    const work = store.addWork({ groupId: group.id, partnerId: lin, messageId: said.id, assignedBy: null, title: '测登录', request: { brief: '', messageIds: [said.id] } })
    await coordinator.launch(work)
    await settled()
    await call(of(main), 'group_open', { members: [{ name: '小满', duty: '执行' }], reason: '要有人执行' })
    await end(undefined, of(main))
    return { group, work, request: asked.requestsOf(lin)[0] }
  }
  const stopped = await begin()
  await groups.work.stop(stopped.work.id)
  await settled()
  assert.deepEqual([store.getWork(stopped.work.id).state, asked.requestsOf(lin)], ['stopped', []])
  const deleted = await begin()
  coordinator.delete(deleted.group.id)
  await settled()
  assert.deepEqual([asked.requestsOf(lin), asked.answer(deleted.request.id, 'once')], [[], VOID])
})

test('deleting a group, a partner or a conversation leaves the board whole', async t => {
  const { registry, settings, coordinator, store, board, ask, end, lin, ming, main } = await setup(t, { allowed: true })
  await ask()
  await end()
  const [group] = store.list()
  const first = store.lastMessage(group.id)
  const work = store.addWork({ groupId: group.id, partnerId: ming, messageId: first.id, assignedBy: lin, title: '写用例', request: { brief: '', messageIds: [first.id] } })
  store.updateWork(work.id, { state: 'running', sessionId: main })
  const whole = board.ofGroup(group.id)
  assert.throws(() => board.add({ parentId: work.taskId, title: '第三层' }), /no parts of its own/)
  assert.throws(() => registry.db.run('UPDATE board_tasks SET parent_id = ? WHERE id = ?', board.add({ title: '别的' }).id, whole.id), /no parts of its own/)
  await settings.remove(ming)
  assert.deepEqual([board.get(work.taskId).ownerId, board.get(work.taskId).title, store.getWork(work.id).state], [null, '写用例', 'stopped'])
  coordinator.delete(group.id)
  assert.deepEqual([board.get(whole.id).groupId, board.get(work.taskId).parentId, board.get(whole.id).sessionId], [null, whole.id, main])
  await settings.remove(lin)
  assert.deepEqual([board.get(whole.id).sessionId, board.get(whole.id).ownerId, registry.db.all('PRAGMA foreign_key_check')], [null, null, []])
})

test('after a no, a word in the group is the user\'s as well, another partner\'s is not', async t => {
  const { registry, coordinator, store, asked, lin, ming, end, of, call, main } = await setup(t)
  await end()
  const group = coordinator.create({ name: '平台测试', members: [lin, ming], answers: 'mentioned' })
  const begin = async authorId => {
    const said = store.append(group.id, { clientId: `m${store.latestSeq(group.id)}`, text: '@林一 接着测', authorId }).message
    await coordinator.launch(store.addWork({ groupId: group.id, partnerId: lin, messageId: said.id, assignedBy: authorId, title: '测登录', request: { brief: '', messageIds: [said.id] } }))
    await settled()
  }
  const ask = () => call(of(main), 'group_open', { members: [{ name: '小满', duty: '执行' }], reason: '要有人执行' })
  await begin(null)
  await ask()
  await end()
  asked.answer(asked.requestsOf(lin)[0].id, 'refuse')
  await settled()
  await end()
  await begin(ming)
  assert.equal((await ask()).refused, true)
  await end()
  await begin(null)
  assert.equal((await ask()).waiting, true)
  assert.equal(registry.get(lin).system.groups, 'ask')
})

test('without a word of it, it is the project of the conversation or of the task', async t => {
  const { registry, store, board, conductor, asked, call, of, lin } = await setup(t, { allowed: true })
  const [shop, blog] = ['商城', '博客'].map(name => registry.createProject({ name, partners: [lin] }).id)
  const talk = registry.createTask({ kind: 'project', projectId: shop, route })
  registry.assignTask(talk.id, lin)
  await conductor.send(talk.id, { text: '登录今天测完' })
  await settled()
  await call(of(talk.id), 'group_open', LOGIN)
  assert.deepEqual(store.get(board.led(lin)[0].groupId).projectIds, [shop])
  const matter = (projectId, title) => board.add({ title, goal: title, ownerId: lin, projectId })
  for (const [projectId, named, expected] of [[blog, '', blog], [null, '博客', blog]]) {
    const task = matter(projectId, `发文章${named}`)
    asked.provided.get('groups').use({ partnerId: lin, sessionId: conductor.sessionIdOf(lin), onTask: task.id }, { ...LOGIN, name: task.title, goal: task.title, ...(named && { project: named }) })
    const { groupId, projectId: at } = board.get(task.id)
    assert.deepEqual([store.get(groupId).projectIds, at], [[expected], expected])
  }
})

test('the group belongs to the project of the matter: the one named, or the only one there is when the user spoke of it', async t => {
  const { registry, store, ask, lin, man, board, main, of } = await setup(t, { allowed: true, words: ['商城的登录今天测完'] })
  const tool = () => of(main).spec.tools().find(row => row.name === 'group_open')
  const projects = async (name, args = {}) => { await ask({ name, goal: name, quotes: ['商城的登录'], new_matter: true, ...args }); return store.get(board.led(lin)[0].groupId).projectIds }
  assert.equal('project' in tool().parameters.properties, false)
  assert.deepEqual(await projects('没有项目'), [])
  const shop = registry.createProject({ name: '商 城', partners: [lin] }).id
  registry.createProject({ name: '后台', partners: [man] })
  assert.deepEqual([await projects('说到了'), board.led(lin)[0].projectId], [[shop], shop])
  const blog = registry.createProject({ name: 'Blog', partners: [lin] }).id
  assert.match(tool().parameters.properties.project.description, /「商 城」、「Blog」/)
  assert.deepEqual(await projects('有两个'), [], 'which of them is for the partner to say')
  assert.deepEqual(await projects('点了名', { project: 'blog' }), [blog])
  await assert.rejects(ask({ name: '别人的', goal: '别人的', new_matter: true, project: '后台' }), { code: 'no-project' })
  registry.setPartnerProject(lin, shop, false)
  assert.deepEqual(await projects('没说到'), [], 'the only one, and the user spoke of another')
})

test('a project the partner chose is still the one when the user says yes', async t => {
  const { registry, store, asked, ask, lin } = await setup(t)
  const shop = registry.createProject({ name: '商城', partners: [lin] }).id
  await ask({ project: '商城' })
  assert.equal(asked.requestsOf(lin)[0].projectName, '商城', 'the user sees which project before saying yes')
  const { made: { id: groupId } } = asked.answer(asked.requestsOf(lin)[0].id, 'once')
  assert.deepEqual(store.get(groupId).projectIds, [shop])
})

test('switched off the partner has no such tool, one an engine still holds does nothing, and what was asked is settled', async t => {
  const { registry, settings, store, asked, ask, end, lin, main, of, told } = await setup(t)
  const names = () => of(main).spec.tools().map(tool => tool.name)
  const held = of(main).spec.tools().find(tool => tool.name === 'group_open')
  await ask()
  await end()
  const [{ id }] = asked.requestsOf(lin)
  settings.setSystem(lin, { groups: 'off' })
  await settled()
  assert.deepEqual([names().includes('group_open'), asked.requestsOf(lin), told().at(-1)], [false, [], [lin, 0]])
  assert.deepEqual([asked.answer(id, 'always'), registry.get(lin).system.groups, store.list()], [VOID, 'off', []], 'a yes to it any more changes nothing')
  assert.match(of(main).sent.at(-1).text, /没有做成拉群「登录今天测完」：用户关掉了你的「拉群」能力/)
  await assert.rejects(async () => held.execute(LOGIN, { callId: 'c', turn: () => ({ id: 't', inputs: [] }) }), { code: 'ability-off' })
  assert.deepEqual([store.list(), asked.requestsOf(lin)], [[], []])
  settings.setSystem(lin, { groups: 'ask' })
  assert.equal((await ask()).waiting, true, 'back on, it asks as before')
})

test('a leave nobody knows is refused, and the others stay as they are', async t => {
  const { registry, settings, lin } = await setup(t)
  for (const system of [{ groups: true }, { groups: 'never' }, { flying: 'ask' }, null, ['groups']]) assert.throws(() => settings.setSystem(lin, system), { code: 'bad-request' }, JSON.stringify(system))
  registry.db.run('UPDATE partner_profiles SET system_json = ? WHERE id = ?', JSON.stringify({ groups: 'sometimes' }), lin)
  assert.deepEqual(registry.get(lin).system, { groups: 'ask', conversations: 'ask', projects: 'ask', partners: 'ask', schedules: 'ask' }, 'what cannot be read is asked first')
})
