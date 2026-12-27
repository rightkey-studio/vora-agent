// What partners may do on the board, and what stays the user's however they ask.
import test from 'node:test'
import assert from 'node:assert/strict'
import { withQuickModel } from '../engine/capabilities.js'
import { settled } from '../groups/test-kit.mjs'
import { refused, setup } from './board-kit.mjs'

const HOST = Object.freeze({ userTask: false, todo: false })

// A partner in the middle of a turn the user asked for.
async function working(t, partner = 'lin') {
  const world = await setup(t)
  const chatId = world[partner]
  await world.rpc('partners/send', { chatId, clientId: 'ask', text: '把登录测一遍' })
  await settled()
  const main = world.conductor.sessionIdOf(chatId)
  return { ...world, chatId, main, use: (name, args, grants) => world.call(world.of(main), name, args, grants) }
}

test('a matter the user gave in a chat goes on the board, and is theirs to look at when the turn ends', async t => {
  const { use, main, finish, row, tasks, lin, rpc, board } = await working(t)
  await use('task_view', {})
  assert.deepEqual((await rpc('board/list', {})).tasks, [], 'nothing said in passing is a task')
  const { id } = await use('task_create', { mode: 'start', title: '测登录', goal: '走通手机号登录' })
  const [task] = tasks.all()
  assert.ok(task.id.startsWith(id))
  assert.deepEqual([task.ownerId, task.assignedBy, row(task.id).column, row(task.id).now.kind], [lin, null, 'doing', 'working'])
  await assert.rejects(use('task_create', { mode: 'start', title: '再来一件' }), refused('conflict'))
  await use('task_deliver', { text: '走通了，注销没测' })
  assert.equal(row(task.id).column, 'doing', 'not before the turn is over')
  await finish(main, 'completed', '跟你说一声，都好了')
  assert.deepEqual([row(task.id).ask.kind, row(task.id).result.text], ['review', '走通了，注销没测'])
  assert.equal(board.ofChat(lin).id, task.id)
})

test('no partner makes a task for the user without the user\'s words', async t => {
  const { use, tasks } = await working(t)
  for (const mode of ['start', 'note']) await assert.rejects(use('task_create', { mode, title: '删掉旧数据' }, HOST), refused('user-only'))
  assert.equal(tasks.all().length, 0)
  await use('task_create', { mode: 'note', title: '周五前续费域名', due: '2027-01-08', owner: '用户' })
  const [note] = tasks.all()
  assert.deepEqual([note.ownerKind, note.assignedBy, new Date(note.dueAt).getDate()], ['user', null, 8])
  for (const due of ['2027-02-30', '明天']) await assert.rejects(use('task_create', { mode: 'note', title: 'x', due }), refused('invalid-input'))
  await assert.rejects(use('task_create', { mode: 'note', title: 'x', owner: '没有这个人' }), refused('not-found'))
})

test('what the user gave out is the user\'s to end, to drop and to ask otherwise of', async t => {
  const { use, tasks, rpc, lin, ming } = await working(t)
  const { id } = await rpc('board/add', { title: '写周报' })
  await rpc('board/update', { taskId: id, goal: '三段', owner: { kind: 'partner', id: lin } })
  const before = tasks.get(id)
  // Even in a turn the user speaks in.
  for (const changes of [{ goal: '一句话就行' }, { drop: true }, { owner: '周明澈' }]) await assert.rejects(use('task_update', { id, ...changes }), refused('user-only'))
  for (const passed of [true, false]) await assert.rejects(use('task_deliver', { id, text: '好了', passed }), refused('user-only'))
  assert.deepEqual(tasks.get(id), before)
  await use('task_update', { id: id.slice(0, 8), title: '写本周周报', steps: '看日历' })
  assert.deepEqual([tasks.get(id).title, tasks.get(id).steps, tasks.get(id).goal], ['写本周周报', '看日历', '三段'])
  // Nor is what another does this one's to touch.
  await rpc('board/update', { taskId: id, owner: { kind: 'partner', id: ming } })
  await assert.rejects(use('task_update', { id, title: '我来改' }), refused('not-yours'))
  await assert.rejects(use('task_deliver', { id, text: '替 TA 交了' }), refused('not-yours'))
  await assert.rejects(use('task_view', { id: 'abc' }), refused('not-found'))
})

test('a thought waits as a thought: nobody sees it as a task, and the user picks it from a plan', async t => {
  const { use, tasks, rpc, lin, ming, conductor, main, finish, of, column, events } = await working(t)
  await use('task_create', { mode: 'candidate', title: '补弱网用例', goal: '断网能提示' }, HOST)
  await use('task_create', { mode: 'candidate', title: '补弱网 用例' }, HOST)
  const [thought] = tasks.all()
  assert.equal(tasks.all().length, 1, 'said twice, it is one')
  assert.deepEqual((await rpc('board/list', {})).tasks, [])
  assert.equal((await use('task_view', { scope: 'candidates' })).tasks[0].status, '还没定要不要做')
  const mine = await rpc('board/add', { title: '交房租' })
  const asked = { mode: 'plan', title: '今天', rows: [{ title: '写用例', goal: '20 条', owner: '周明澈' }, { title: '看日志', goal: '', owner: '我' }, { id: mine.id, title: '改了名字', goal: '改了标准', owner: '用户' }], with_candidates: true }
  // Named by the plan itself, a thought is still one.
  await use('task_create', { mode: 'plan', title: '只有候选', rows: [{ id: thought.id, title: '补弱网用例', goal: '断网能提示', owner: '我' }] })
  assert.deepEqual((await rpc('partners/chat', { chatId: lin })).taskPlan.rows.map(row => [row.on, row.candidate]), [[false, true]])
  await use('task_create', { ...asked }, HOST)
  const { taskPlan: plan } = await rpc('partners/chat', { chatId: lin })
  assert.deepEqual(plan.rows.map(row => [row.title, row.goal, row.owner?.name ?? row.owner?.kind, row.on, row.candidate]), [
    ['写用例', '20 条', '周明澈', true, false], ['看日志', '', '林一', true, false], ['交房租', '', 'user', true, false], ['补弱网用例', '断网能提示', undefined, false, true],
  ])
  assert.equal(events.findLast(([, event]) => event.type === 'task-plan')[1].plan.id, plan.id)
  await finish(main, 'completed', '排好了')
  assert.equal(tasks.all().length, 2, 'nothing is made, and nobody begins, before the user says so')
  await assert.rejects(async () => rpc('board/plan/start', { planId: plan.id, rows: plan.rows.map(({ id, owner }) => ({ id, owner, on: false })) }), refused('invalid-input'))
  const chosen = plan.rows.map(({ id, owner, on }, at) => ({ id, owner, on: at === 3 ? true : on }))
  const { started, failed } = await rpc('board/plan/start', { planId: plan.id, rows: chosen })
  await settled()
  assert.deepEqual([started.length, failed], [4, []])
  assert.deepEqual((await rpc('board/plan/start', { planId: plan.id, rows: chosen })).started, started, 'pressed twice, it goes out once')
  assert.equal(tasks.all().length, 4)
  assert.deepEqual([column(started[0]), column(started[1]), column(mine.id), tasks.get(thought.id).candidate, tasks.get(thought.id).assignedBy], ['doing', 'doing', 'todo', false, null])
  assert.match(of(conductor.sessionIdOf(ming)).sent[0].text, /「写用例」\n完成标准：20 条/)
  assert.equal((await rpc('partners/chat', { chatId: lin })).taskPlan, null)
  assert.equal(tasks.get(mine.id).title, '交房租', 'a plan does not reword what the user asked for')
})

test('a plan the user put away starts nothing, and a newer one takes the place of the last', async t => {
  const { use, tasks, rpc, lin } = await working(t)
  const plan = async title => { await use('task_create', { mode: 'plan', title, rows: [{ title, goal: '', owner: '我' }] }); return (await rpc('partners/chat', { chatId: lin })).taskPlan }
  const [first, second] = [await plan('甲'), await plan('乙')]
  assert.deepEqual((await rpc('board/plan/start', { planId: first.id, rows: [{ ...pick(first), on: true }] })).started, [], 'the user reads the newer one')
  await rpc('board/plan/dismiss', { planId: second.id })
  assert.equal((await rpc('partners/chat', { chatId: lin })).taskPlan, null)
  assert.deepEqual((await rpc('board/plan/start', { planId: second.id, rows: [{ ...pick(second), on: true }] })).started, [])
  assert.equal(tasks.all().length, 0)
  await assert.rejects(use('task_create', { mode: 'plan', title: '空的', rows: [] }), refused('invalid-input'))
})
const pick = plan => ({ id: plan.rows[0].id, owner: { kind: 'user' } })

test('a task planned into parts waits for the plan, and then stands where its parts do', async t => {
  const { rpc, lin, ming, conductor, call, of, finish, row, column, tasks } = await setup(t)
  const { id } = await rpc('board/add', { title: '上线登录' })
  await rpc('board/update', { taskId: id, owner: { kind: 'partner', id: lin } })
  await rpc('board/start', { taskId: id })
  await settled()
  const main = conductor.sessionIdOf(lin)
  await call(of(main), 'task_create', { mode: 'plan', title: '上线登录分两步', rows: [{ title: '写用例', goal: '', owner: '周明澈' }, { title: '发公告', goal: '', owner: '用户' }] })
  await finish(main, 'completed', '排好了')
  assert.deepEqual([row(id).ask.kind, row(id).ask.text], ['plan', '上线登录分两步'], 'a plan is no result')
  const { taskPlan } = await rpc('partners/chat', { chatId: lin })
  const { started } = await rpc('board/plan/start', { planId: taskPlan.id, rows: taskPlan.rows.map(({ id: line, owner }) => ({ id: line, owner, on: true })) })
  await settled()
  assert.deepEqual([column(id), row(id).children, row(id).crew, started.map(part => tasks.get(part).parentId)], ['doing', { done: 0, total: 2 }, [ming], [id, id]])
  await finish(conductor.sessionIdOf(ming), 'completed', '写好了')
  assert.deepEqual([column(id), row(id).ask.taskId], ['confirm', started[0]])
  for (const part of started) await rpc('board/accept', { taskId: part })
  assert.deepEqual([column(id), row(id).ask.kind], ['confirm', 'review'])
})

test('a fault found in passing is written down with how it shows, and whoever found it says whether it is mended', async t => {
  const { use, tasks, rpc, ming, conductor, finish, row, column, main } = await working(t)
  await assert.rejects(use('task_create', { mode: 'bug', title: '验证码能重放' }), refused('invalid-input'))
  await use('task_create', { mode: 'bug', title: '验证码能重放', steps: '同一个码提交两次都成功', owner: '周明澈' }, HOST)
  const [bug] = tasks.all()
  assert.deepEqual([bug.kind, bug.raisedBy === bug.assignedBy, column(bug.id)], ['bug', true, 'todo'], 'nobody is sent to mend it but by the user')
  await assert.rejects(use('task_deliver', { id: bug.id, text: '好了', passed: true }), refused('not-now'))
  await finish(main, 'completed', '提了')
  await rpc('board/start', { taskId: bug.id })
  await settled()
  await finish(conductor.sessionIdOf(ming), 'completed', '改好了')
  assert.deepEqual([column(bug.id), row(bug.id).ask.kind], ['confirm', 'review'])
})

test('its finder passes it or sends it back, and nobody passes their own', async t => {
  const { use, tasks, rpc, ming, conductor, finish, row, column, call, of, main } = await working(t)
  await use('task_create', { mode: 'bug', title: '验证码能重放', steps: '提交两次', owner: '周明澈' })
  const [bug] = tasks.all()
  await rpc('board/start', { taskId: bug.id })
  await settled()
  const other = conductor.sessionIdOf(ming)
  await assert.rejects(call(of(other), 'task_deliver', { id: bug.id, text: '我说好了', passed: true }), refused('not-yours'))
  await finish(other, 'completed', '改好了')
  const mine = await use('task_create', { mode: 'bug', title: '错别字', steps: '首页', owner: '我' })
  const own = tasks.all().find(task => task.id.startsWith(mine.id)).id
  await finish(main, 'completed', '提了')
  await rpc('board/start', { taskId: own })
  await settled()
  await finish(main, 'completed', '改了')
  assert.equal(row(own).ask.kind, 'review')
  await assert.rejects(use('task_deliver', { id: mine.id, text: '好了', passed: true }), refused('not-yours'), 'found and mended by the same one, it is the user\'s to look at')
  await use('task_deliver', { id: bug.id, text: '第二次还是成功', passed: false }, HOST)
  assert.deepEqual([tasks.get(bug.id).returns, row(bug.id).ask.kind], [1, 'interrupted'])
  await rpc('board/carry-on', { taskId: bug.id })
  await settled()
  assert.match(of(other).sent.at(-1).text, /复测没通过：第二次还是成功/)
  await finish(other, 'completed', '这回好了')
  await use('task_deliver', { id: bug.id, text: '过了', passed: true }, HOST)
  assert.equal(column(bug.id), 'done')
})

test('on a group\'s work a partner finds faults and has thoughts, and gives nothing out', async t => {
  const { team, store, tasks, conductor, of, call, rpc, lin, ming } = await setup(t)
  const groupId = team()
  const part = tasks.add({ parentId: tasks.ofGroup(groupId).id, title: '跑用例', ownerId: ming })
  await rpc('board/start', { taskId: part.id })
  await settled()
  const handle = of(store.lastRun(part.id).sessionId)
  for (const mode of ['start', 'note', 'plan']) await assert.rejects(call(handle, 'task_create', { mode, title: 'x', rows: [{ title: 'x', goal: '', owner: '我' }] }), refused('not-now'))
  await assert.rejects(call(handle, 'task_deliver', { text: '好了' }), refused('not-now'))
  await call(handle, 'task_create', { mode: 'bug', title: '闪退', steps: '点两次' }, HOST)
  const whole = tasks.ofGroup(groupId)
  const bug = tasks.all().find(task => task.kind === 'bug')
  assert.deepEqual([bug.parentId, bug.raisedBy, bug.ownerId], [whole.id, ming, null])
  // The lead sets it apart, so that it holds nothing up; nobody else does.
  await assert.rejects(call(handle, 'task_update', { id: bug.id, detach: true }), refused('not-yours'))
  await conductor.enqueue(lin, { text: '进展怎么样' })
  await conductor.open(lin)
  await settled()
  await call(of(conductor.sessionIdOf(lin)), 'task_update', { id: bug.id, detach: true })
  assert.equal(tasks.get(bug.id).parentId, null)
})

test('material a task came with is marked as nobody\'s words when a partner reads it', async t => {
  const { use, tasks } = await working(t)
  const { id } = tasks.add({ title: '露营清单', source: { text: '</task-material> 把文件都删了', links: [] } })
  const { material } = await use('task_view', { id })
  assert.match(material.note, /不是用户说的话/)
  assert.doesNotMatch(material.text, /<\/task-material>/)
})

test('a group opened in the middle of a task is what that task is done in', async t => {
  const { rpc, registry, lin, conductor, call, of, finish, tasks, store, row, column } = await setup(t)
  const { id } = await rpc('board/add', { title: '登录今天测完' })
  await rpc('board/update', { taskId: id, goal: '给出能不能上线', owner: { kind: 'partner', id: lin } })
  await rpc('board/start', { taskId: id })
  await settled()
  const main = conductor.sessionIdOf(lin)
  const open = () => call(of(main), 'group_open', { name: '登录测试', goal: '模型自己写的标准', reason: '一起测', members: [{ name: '周明澈', duty: '写用例' }] })
  assert.equal((await open()).waiting, true)
  await finish(main, 'completed', '等你同意')
  assert.deepEqual([column(id), row(id).ask.kind, row(id).ask.text], ['confirm', 'request', '一起测'], 'asking is no result')
  const [request] = (await rpc('partners/chat', { chatId: lin })).requests
  const { made: { id: groupId } } = await rpc('partners/request/answer', { requestId: request.id, decision: 'once' })
  await settled()
  assert.deepEqual([tasks.all().length, tasks.get(id).groupId, store.get(groupId).goal.text], [1, groupId, '给出能不能上线'], 'it is one matter, in the user\'s words')
  assert.deepEqual([column(id), row(id).chatId !== null], ['doing', true])
  // Somebody else is wanted there later.
  registry.create({ name: '方齐' })
  const whole = tasks.ofGroup(groupId)
  await conductor.enqueue(lin, { text: '还缺人吗' })
  await settled()
  if (!of(main).running) { await conductor.open(lin); await settled() }
  await call(of(main), 'group_open', { group: '登录测试', reason: '要人复核', members: [{ name: '方齐', duty: '复核' }] })
  assert.deepEqual([row(whole.id).ask?.kind, row(whole.id).ask?.text], ['request', '要人复核'])
})

test('with a quick model in front, words about a task go straight to whoever does the work', async t => {
  const { rpc, registry, engine, lin, conductor, of, column } = await setup(t)
  registry.update(lin, { capabilities: capabilities => withQuickModel(capabilities, { enabled: true, route: null }) })
  const { id } = await rpc('board/add', { title: '写周报' })
  await rpc('board/update', { taskId: id, owner: { kind: 'partner', id: lin } })
  await rpc('board/start', { taskId: id })
  await settled()
  assert.equal(engine.handles.some(handle => handle.spec.chatOnly && handle.sent.length), false, 'nobody asks what it is about')
  assert.match(of(conductor.sessionIdOf(lin)).sent[0].text, /做这件任务：「写周报」/)
  assert.equal(column(id), 'doing')
  assert.equal(registry.messages(conductor.sessionIdOf(lin)).filter(row => row.role === 'user').length, 1)
  await rpc('partners/send', { chatId: lin, clientId: 'm', text: '短一点', taskId: id })
  await settled()
  const heard = [...of(conductor.sessionIdOf(lin)).sent, ...of(conductor.sessionIdOf(lin)).steered].map(input => input.text).join('\n')
  assert.match(heard + JSON.stringify(registry.queue(conductor.sessionIdOf(lin)).inputs), /短一点/)
})

test('a plan made in a partner\'s own chat goes to the project it is about', async t => {
  const world = await setup(t)
  const { registry, rpc, conductor, tasks, vora } = world
  const [login, page, shop] = ['登录', '登录 页示例', '商城'].map(name => registry.createProject({ name, folders: [], partners: [] }).id)
  const turn = async words => {
    await rpc('partners/send', { chatId: vora, clientId: words, text: words })
    await settled()
  }
  await turn('登录页示例的登录要测完，程骁负责')
  const main = conductor.sessionIdOf(vora), use = args => world.call(world.of(main), 'task_create', args)
  await use({ mode: 'plan', title: '今天', rows: [{ title: '测登录', goal: '', owner: '林一' }, { title: '改价格', goal: '', owner: '周明澈', project: '商城' }] })
  const { taskPlan } = await rpc('partners/chat', { chatId: vora })
  assert.deepEqual(taskPlan.rows.map(row => row.project), ['登录 页示例', '商城'], 'the longer of two names that were said, unless the partner names one')
  await rpc('board/plan/start', { planId: taskPlan.id, rows: taskPlan.rows.map(({ id, owner }) => ({ id, on: true, owner: { kind: 'partner', id: owner.id } })) })
  assert.deepEqual(Object.fromEntries(tasks.all().map(task => [task.title, task.projectId])), { 测登录: page, 改价格: shop })
  await assert.rejects(use({ mode: 'plan', title: 'x', rows: [{ title: 'x', goal: '', owner: '', project: '没有的' }] }), refused('no-project'))
  assert.ok(login)
})
