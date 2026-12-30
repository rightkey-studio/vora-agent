// Scheduled tasks: set by a partner on the user's yes, put in line in their conversation when the time has come, and what becomes of each time.
import test from 'node:test'
import assert from 'node:assert/strict'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { withQuickModel } from '../engine/capabilities.js'
import { PartnerConductor } from '../engine/conductor.js'
import { PartnerFeed } from '../engine/feed.js'
import { PartnerSettings } from '../engine/settings.js'
import { createGroups } from '../groups/index.js'
import { fakeClock, settled, temporary } from '../groups/test-kit.mjs'
import { createPartnerRpc } from '../../partner-rpc.js'
import { PartnerRegistry } from '../partners/registry.js'

const route = { engine: 'hx-scripted', provider: 'hx-source', model: 'hx-model-b' }
const USER = { userTask: true, todo: true }
const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR
// Monday, 28 December 2026, eight in the morning.
const EIGHT = new Date(2026, 11, 28, 8).getTime()
const DAILY = { title: '整理用户反馈', content: '整理昨天的用户反馈，分好类发我', repeat: 'day', time: '09:00' }

function open(t, { root = temporary(t), clock = fakeClock(EIGHT), engine = scriptedEngine({ steer: true }) } = {}) {
  const registry = new PartnerRegistry(root)
  engine.reply = () => new Promise(() => {})
  const conductor = new PartnerConductor({ registry, engines: engine ? [engine] : [], defaultRoute: route, rules: () => ({ partnerPersona: 'P', partnerMemory: 'M', mainRules: 'R' }), report: () => {} })
  const settings = new PartnerSettings({ registry, conductor })
  const groups = createGroups({ registry, conductor, clock, report: error => { throw error } })
  const rpc = createPartnerRpc({ registry, conductor, feed: new PartnerFeed(conductor), settings, groups })
  let closed = false
  const close = async () => { if (closed) return; closed = true; await groups.close(); await conductor.close(); registry.close() }
  t.after(close)
  groups.recover()
  return { root, clock, engine, registry, conductor, settings, groups, schedules: groups.schedules, requests: groups.requests, rpc, close }
}

async function setup(t, system = { schedules: 'always' }) {
  const room = open(t)
  const { registry, conductor, engine } = room
  const lin = registry.create({ name: '林舟' }).id
  registry.setSystem(lin, system)
  const main = conductor.sessionIdOf(lin), handle = (id = main) => engine.handles.findLast(row => row.spec.sessionId === id)
  await conductor.send(lin, { text: '每天早上九点整理昨天的用户反馈，分好类发我' })
  await settled()
  const use = (name, args, { grants = USER, id = main } = {}) => handle(id).spec.tools().find(tool => tool.name === name).execute(args, { callId: 'c', turn: () => ({ id: 't', inputs: [{ text: '', grants }] }) })
  const say = (text, id = main) => handle(id).emit({ type: 'message', clientId: `a${Math.random()}`, role: 'assistant', content: { text } })
  const only = () => room.schedules.list()[0]
  return { ...room, lin, main, handle, use, say, only }
}
const kinds = (registry, id) => registry.messages(id).filter(row => row.role === 'notice').map(row => row.content.kind)

test('a task is set on the user’s yes, and does nothing before', async t => {
  const { registry, requests, schedules, lin, main, handle, use, clock } = await setup(t, {})
  const result = await use('scheduled_task_create', DAILY)
  assert.deepEqual([result.done, result.waiting, schedules.list()], [false, true, []])
  const [request] = requests.requestsOf(lin)
  assert.deepEqual({ ...request, id: 0, createdAt: 0 }, { id: 0, createdAt: 0, ability: 'schedules', partnerId: lin, chatId: lin, name: DAILY.title, reason: '', change: 'create', rule: { repeat: 'day', time: '09:00' }, words: DAILY.content })
  handle().finish()
  const { state, made } = requests.answer(request.id, 'once')
  await settled()
  const [task] = schedules.list()
  assert.deepEqual([state, made], ['granted', { kind: 'schedule', id: task.id }])
  assert.deepEqual([task.chatId, task.partnerId, task.conversation, task.nextAt, task.runs], [lin, lin, null, EIGHT + HOUR, []])
  assert.match(registry.messages(main).findLast(row => row.content.kind === 'request-answer').content.text, /设好了：每天 09:00，下一次是 2026-12-28（周一）09:00/u)
  handle().finish()
  await clock.advance(HOUR - 1)
  assert.equal(handle().sent.length, 2, 'not before its time')
  await clock.advance(1)
  assert.equal(handle().sent.length, 3)
})

test('a no is a no until the user speaks, and nothing is set without the user or in a group’s work', async t => {
  const { requests, conductor, lin, handle, use } = await setup(t, {})
  await assert.rejects(async () => use('scheduled_task_create', DAILY, { grants: { userTask: false, todo: false } }), { code: 'user-only' })
  await use('scheduled_task_create', DAILY)
  requests.answer(requests.requestsOf(lin)[0].id, 'refuse')
  assert.equal((await use('scheduled_task_create', DAILY)).refused, true)
  handle().finish()
  await settled()
  handle().finish()
  await conductor.send(lin, { text: '还是设上吧' })
  await settled()
  assert.equal((await use('scheduled_task_create', DAILY)).waiting, true)
})

test('when its time has come it is done in its conversation, and what the partner notes is the result', async t => {
  const { registry, conductor, lin, main, handle, use, say, only, clock } = await setup(t)
  assert.equal((await use('scheduled_task_create', DAILY)).done, true)
  await assert.rejects(async () => use('scheduled_task_create', DAILY), { code: 'schedule-exists' })
  await assert.rejects(async () => use('scheduled_task_result', { result: '好了' }), { code: 'not-now' })
  handle().finish()
  await clock.advance(HOUR)
  const { text, inputs } = handle().sent.at(-1)
  assert.match(text, /到点了（每天 09:00）[^]*整理昨天的用户反馈，分好类发我/u)
  assert.doesNotMatch(text, /补上这一次/u)
  assert.equal(inputs[0].grants.userTask, true)
  assert.deepEqual([only().runs.map(run => run.state), only().nextAt], [['running'], EIGHT + HOUR + DAY])
  say('一共 **12** 条。\n\n着急的有两件。')
  await use('scheduled_task_result', { result: '12 条，2 条着急' })
  handle().finish()
  await settled()
  const [run] = only().runs
  assert.deepEqual([run.state, run.result, run.at, run.late], ['done', '12 条，2 条着急', EIGHT + HOUR, false])
  const row = registry.findMessageById(main, run.messageId)
  assert.deepEqual([row.role, row.content.kind, row.content.title, row.content.runId], ['notice', 'schedule-fired', DAILY.title, run.id])
  assert.equal(conductor.queue(lin).inputs.length, 0)
})

test('without a note the first line of the reply is the result; an error or a stop is one too', async t => {
  const { conductor, lin, handle, use, say, only, clock } = await setup(t)
  await use('scheduled_task_create', DAILY)
  handle().finish()
  await clock.advance(HOUR)
  say('## 一共 **12** 条\n\n着急的有两件。')
  handle().finish()
  await clock.advance(DAY)
  handle().running = false
  handle().emit({ type: 'turn-end', outcome: 'error', error: { code: 'x', message: '额度用完了' } })
  await clock.advance(DAY)
  await conductor.interrupt(lin)
  await settled()
  assert.deepEqual(only().runs.map(run => [run.state, run.result]), [['stopped', ''], ['failed', '额度用完了'], ['done', '一共 12 条']])
})

test('times that went by are made up for once, by the newest, and say so', async t => {
  const first = await setup(t)
  await first.use('scheduled_task_create', DAILY)
  first.handle().finish()
  await settled()
  await first.close()
  // Three days later, in the afternoon.
  const second = open(t, { root: first.root, clock: fakeClock(EIGHT + 3 * DAY + 7 * HOUR) })
  await settled()
  const [task] = second.schedules.list()
  assert.deepEqual([task.runs.length, task.runs[0].at, task.runs[0].late, task.nextAt], [1, EIGHT + 3 * DAY + HOUR, true, EIGHT + 4 * DAY + HOUR])
  assert.match(second.engine.handles.at(-1).sent[0].text, /本来该在 2026-12-31（周四）09:00 做/u)
})

test('what was cut off by the end of the app has failed; what had not begun is done still', async t => {
  const first = await setup(t)
  await first.use('scheduled_task_create', DAILY)
  await first.use('scheduled_task_create', { ...DAILY, title: '看一眼天气', time: '09:01' })
  first.handle().finish()
  await first.clock.advance(HOUR + 2 * MINUTE)
  assert.deepEqual(first.schedules.list().map(task => task.runs[0].state), ['running', 'waiting'])
  await first.close()
  const second = open(t, { root: first.root, clock: first.clock })
  await settled()
  const [feedback, weather] = second.schedules.list()
  assert.deepEqual([feedback.runs[0].state, feedback.runs[0].result], ['failed', '没做完就中断了'])
  assert.deepEqual(weather.runs.map(run => run.state), ['running'])
  assert.equal(second.conductor.queue(first.lin).paused, false)
})

test('a time that comes while the last one is under way is left out', async t => {
  const { handle, use, only, clock } = await setup(t)
  await use('scheduled_task_create', { title: '看部署', content: '看部署好了没有', repeat: 'every', every_minutes: 10 })
  handle().finish()
  await clock.advance(35 * MINUTE)
  assert.deepEqual([only().runs.length, only().nextAt], [1, EIGHT + 40 * MINUTE])
  handle().finish()
  await clock.advance(5 * MINUTE)
  assert.equal(only().runs.length, 2)
})

test('what is to be done once goes when it is done, and stays to be done again when it is not', async t => {
  const { schedules, registry, main, handle, use, only, clock } = await setup(t)
  await use('scheduled_task_create', { title: '叫我喝水', content: '提醒我喝水', repeat: 'once', after_minutes: 20 })
  assert.equal(only().nextAt, EIGHT + 20 * MINUTE)
  handle().finish()
  await clock.advance(20 * MINUTE)
  handle().running = false
  handle().emit({ type: 'turn-end', outcome: 'error', error: { message: '断网了' } })
  await settled()
  assert.deepEqual([only().nextAt, only().runs[0].state], [null, 'failed'])
  assert.throws(() => schedules.update(only().id, { on: true }), { code: 'schedule-past' })
  const { messageId } = schedules.run(only().id)
  assert.deepEqual(schedules.run(only().id).messageId, messageId, 'asked twice, it is done once')
  await settled()
  assert.equal(registry.findMessageById(main, messageId).content.asked, true)
  handle().finish()
  await settled()
  assert.deepEqual(schedules.list(), [])
})

test('nobody is there: an ability it needs is asked for, whatever is always allowed', async t => {
  const { registry, requests, lin, handle, use, clock } = await setup(t, { schedules: 'always', projects: 'always' })
  await use('scheduled_task_create', DAILY)
  handle().finish()
  await clock.advance(HOUR)
  assert.equal((await use('project_create', { name: '新官网', reason: '要长期做' })).waiting, true)
  assert.deepEqual([registry.projects().length, requests.requestsOf(lin)[0].always], [0, true])
  handle().finish()
  await settled()
  requests.answer(requests.requestsOf(lin)[0].id, 'once')
  assert.equal(registry.projects().length, 1)
})

test('a paused partner is left alone, and makes up for the newest time once it is back', async t => {
  const { settings, schedules, lin, handle, use, only, clock } = await setup(t)
  await use('scheduled_task_create', DAILY)
  handle().finish()
  await settings.setPaused(lin, true)
  await clock.advance(2 * DAY)
  assert.deepEqual([only().resting, only().runs], ['partner', []])
  assert.throws(() => schedules.run(only().id), { code: 'schedule-resting' })
  await settings.setPaused(lin, false)
  await clock.advance(MINUTE)
  assert.deepEqual([only().resting, only().runs.map(run => run.at)], [null, [EIGHT + DAY + HOUR]])
})

test('one that no engine takes has failed, says so in the conversation, and holds nothing back', async t => {
  const { registry, conductor, engine, lin, main, handle, use, only, clock } = await setup(t)
  await use('scheduled_task_create', DAILY)
  handle().finish()
  await conductor.detachEngine(engine.id)
  await clock.advance(HOUR)
  assert.equal(only().runs[0].state, 'failed')
  assert.ok(only().runs[0].result)
  assert.deepEqual(kinds(registry, main), ['made', 'schedule-missed'])
  assert.equal(registry.findMessageById(main, only().runs[0].messageId).content.kind, 'schedule-missed')
  assert.deepEqual([conductor.queue(lin).paused, conductor.queue(lin).inputs.length], [false, 0])
})

test('in a conversation of its own it is done there, and rests while that is put away', async t => {
  const { registry, conductor, rpc, schedules, lin, use, handle, clock } = await setup(t)
  const site = registry.createProject({ name: '官网', folders: [], partners: [lin] }).id
  const { id } = conductor.startConversation({ projectId: site, partnerId: lin, title: '首页改版' })
  await conductor.send(id, { text: '每天看一下首页' })
  await settled()
  await use('scheduled_task_create', DAILY, { id })
  handle(id).finish()
  const [task] = schedules.list()
  assert.deepEqual([task.chatId, task.partnerId, task.conversation], [id, lin, '首页改版'])
  await rpc('tasks/archive', { sessionId: id, archived: true })
  await clock.advance(HOUR)
  assert.deepEqual([schedules.list()[0].resting, schedules.list()[0].runs], ['conversation', []])
  await rpc('tasks/archive', { sessionId: id, archived: false })
  await clock.advance(MINUTE)
  assert.equal(handle(id).sent.length, 2)
  await rpc('tasks/delete', { sessionId: id })
  assert.deepEqual(schedules.list(), [])
})

test('the user changes, stops, takes away and takes back; clients follow', async t => {
  const { rpc, handle, use, clock } = await setup(t)
  await use('scheduled_task_create', DAILY)
  handle().finish()
  const { tasks: [{ id: taskId }], cursor } = await rpc('schedules/list', {})
  assert.equal((await rpc('schedules/update', { taskId, on: false })).nextAt, null)
  assert.equal((await rpc('schedules/update', { taskId, rule: { repeat: 'work', time: '10:00' } })).nextAt, EIGHT + 2 * HOUR, 'another time turns it on')
  await assert.rejects(rpc('schedules/update', { taskId, rule: { repeat: 'day', time: '25:00' } }), { code: 'invalid-schedule' })
  await assert.rejects(rpc('schedules/update', { taskId, rule: { repeat: 'once', date: '2020-01-01', time: '09:00' } }), { code: 'schedule-past' })
  await rpc('schedules/delete', { taskId })
  await clock.advance(3 * HOUR)
  assert.equal(handle().sent.length, 1, 'one that is gone does not come up')
  await rpc('schedules/restore', { taskId })
  const { events } = await rpc('schedules/events', { cursor })
  assert.deepEqual(events.map(({ event }) => event.type), ['task', 'task', 'removed', 'task'])
  await clock.advance(MINUTE)
  assert.deepEqual((await rpc('schedules/list', {})).tasks[0].runs.map(run => run.late), [true])
})

test('a partner changes its own, each change as the user allows', async t => {
  const { registry, requests, schedules, lin, handle, use, only } = await setup(t)
  await use('scheduled_task_create', DAILY)
  const listed = await use('scheduled_task_list', {})
  assert.deepEqual([listed.tasks[0].title, listed.tasks[0].when], [DAILY.title, '每天 09:00'])
  assert.equal((await use('scheduled_task_change', { task: listed.tasks[0].id, change: 'update', repeat: 'day', time: '10:00' })).done, true)
  assert.deepEqual([only().rule.time, only().words], ['10:00', DAILY.content])
  await assert.rejects(async () => use('scheduled_task_change', { task: '没有的', change: 'pause' }), { code: 'not-found' })
  await assert.rejects(async () => use('scheduled_task_change', { task: DAILY.title, change: 'update', time: '10:00' }), { code: 'invalid-input' })
  registry.setSystem(lin, { schedules: 'ask' })
  await use('scheduled_task_change', { task: DAILY.title, change: 'delete' })
  assert.equal(requests.requestsOf(lin)[0].change, 'delete')
  assert.equal(schedules.list().length, 1)
  handle().finish()
  const { state, made } = requests.answer(requests.requestsOf(lin)[0].id, 'once')
  assert.deepEqual([state, made, schedules.list()], ['granted', null, []])
  registry.setSystem(lin, { schedules: 'off' })
  const names = handle().spec.tools().map(tool => tool.name)
  assert.deepEqual([names.includes('scheduled_task_create'), names.includes('scheduled_task_list')], [false, true])
})

test('a chat begun anew keeps its tasks', async t => {
  const { conductor, lin, handle, use, only, clock } = await setup(t)
  await use('scheduled_task_create', DAILY)
  handle().finish()
  await clock.advance(HOUR)
  await conductor.clear(lin)
  await settled()
  assert.equal(only().runs[0].state, 'stopped')
  await clock.advance(DAY)
  assert.equal(only().runs[0].state, 'running')
})

test('with a quick model at the front it is a task of the primary one', async t => {
  const { registry, conductor, lin, main, handle, use, say, only, clock } = await setup(t)
  await use('scheduled_task_create', DAILY)
  handle().finish()
  await settled()
  registry.update(lin, { capabilities: withQuickModel(registry.capabilities(lin), { enabled: true }) })
  await clock.advance(HOUR)
  assert.equal(conductor.work(lin)[0].text, DAILY.title)
  say('12 条')
  handle().finish()
  await settled()
  assert.deepEqual([only().runs[0].state, only().runs[0].result], ['done', '12 条'])
  assert.ok(registry.findMessageById(main, only().runs[0].messageId).content.work)
})
