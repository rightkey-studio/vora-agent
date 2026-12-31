// A conversation whose engine session cannot be opened keeps what the user sends; one that another program holds can go on
// in a new conversation.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PartnerRegistry } from '../partners/registry.js'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { HANDOFF_BUDGET } from './handoff.js'
import { PartnerConductor } from './conductor.js'
import { EngineError } from './interface.js'

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'opening-'))
  const registry = new PartnerRegistry(dir)
  const engine = scriptedEngine()
  const create = () => new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, projects: { list: () => [] }, report() {} })
  let conductor = create()
  t.after(async () => { await conductor.close(); registry.close(); rmSync(dir, { recursive: true, force: true }) })
  return { registry, engine, get conductor() { return conductor }, async restart() { await conductor.close(); conductor = create() } }
}

// A dialogue with one answered turn whose engine session another program then takes.
async function heldTask(t, { title = '调整头像' } = {}) {
  const world = setup(t)
  const { registry, engine } = world
  const { id } = registry.createTask({ kind: 'dialogue', title, route: { engine: engine.id, provider: 'hx-source', model: 'hx-model-b', permission: 'auto' } })
  registry.appendMessage(id, { role: 'user', source: 'user', content: { text: '定稿选 A' } })
  registry.appendMessage(id, { role: 'assistant', source: 'hx', content: { text: '好，按 A 做' } })
  registry.setEngineHandle(id, { engine: engine.id, engineSessionId: 'native-1' })
  engine.resume = async () => { throw new EngineError('thread-in-use', '还在用') }
  engine.record = async nativeId => `/records/${nativeId}.jsonl`
  return { ...world, id, world }
}
const settle = () => new Promise(resolve => setImmediate(resolve))
const kinds = rows => rows.map(row => [row.role, row.content.kind ?? row.content.reason ?? row.content.text])

test('a message sent while the session cannot be opened waits, with the reason, and goes once it can', async t => {
  const { conductor, engine, registry } = setup(t)
  const { id } = registry.create({ name: '林舟' })
  const { start } = engine
  engine.start = async () => { throw new EngineError('engine-broken', '打不开') }
  assert.deepEqual(await conductor.send(id, { text: '接着做', clientId: 'c1' }), { clientId: 'c1', duplicate: false })
  const held = conductor.queue(id)
  assert.deepEqual([held.paused, held.reason, held.inputs.map(input => input.clientId)], [true, 'delivery-failed', ['c1']])
  assert.deepEqual(registry.messages(conductor.sessionIdOf(id)).map(row => [row.role, row.content.kind, row.content.message]), [['error', 'send-failed', '打不开']])
  await assert.rejects(conductor.resumeQueue(id), { code: 'engine-broken' })
  assert.equal(conductor.queue(id).inputs.length, 1)

  engine.start = start
  await conductor.resumeQueue(id)
  assert.deepEqual(engine.handles.flatMap(handle => handle.sent.map(input => input.clientId)), ['c1'])
  assert.deepEqual([conductor.queue(id).paused, conductor.queue(id).inputs], [false, []])
})

test('a voice task is told at once, since its call waits for the turn', async t => {
  const { conductor, engine, registry } = setup(t)
  engine.start = async () => { throw new EngineError('thread-in-use', '还在用') }
  await assert.rejects(conductor.send(registry.create({ name: '林舟' }).id, { text: '查一下', voice: true, clientId: 'voice:1' }), { code: 'thread-in-use' })
})

test('a session another program holds shows as the reason its queue waits, also after a restart', async t => {
  const { id, registry, world } = await heldTask(t)
  await world.conductor.send(id, { text: '接着做', clientId: 'c1' })
  assert.equal(world.conductor.queue(id).reason, 'thread-in-use')
  assert.equal(registry.messages(id).length, 2, 'the queue says it; the timeline does not repeat it')

  await world.restart()
  assert.deepEqual([world.conductor.queue(id).paused, world.conductor.queue(id).reason], [true, null])
  assert.equal((await world.conductor.resumeQueue(id)).reason, 'thread-in-use', 'trying shows what is wrong')
  await assert.rejects(world.conductor.resumeQueue(id), { code: 'thread-in-use' }, 'trying again says it still is')
  assert.equal(world.conductor.queue(id).inputs.length, 1)
})

test('it goes on in a new conversation that takes what waits, the history and where the full record is', async t => {
  const { id, registry, engine, world } = await heldTask(t)
  const { conductor } = world
  const data = Buffer.from('hello').toString('base64')
  await conductor.send(id, { text: '接着做', clientId: 'c1', files: [{ name: 'a.txt', data }] })
  const next = await conductor.continueInNew(id)
  await settle()

  const task = registry.task(next.id)
  assert.deepEqual([task.title, task.taskKind, task.route], ['调整头像 · 续', 'dialogue', registry.task(id).route])
  const [first] = registry.messages(next.id)
  assert.deepEqual([first.role, first.content.reason, first.content.from], ['agent_switch', 'continued', { chatId: id, title: '调整头像' }])
  for (const part of ['定稿选 A', '好，按 A 做', '/records/native-1.jsonl']) assert.ok(first.content.handoff.includes(part), part)
  assert.ok(first.content.handoff.length <= HANDOFF_BUDGET)

  await settle()
  const [handle] = engine.handles
  assert.deepEqual([handle.primed, handle.sent.map(input => input.clientId)], [[first.content.handoff], ['c1']])
  const file = registry.messages(next.id).at(-1).content.files[0]
  assert.equal(registry.taskAttachments(next.id).readFile(file).toString(), 'hello')

  assert.deepEqual([conductor.queue(id).paused, conductor.queue(id).inputs], [false, []])
  assert.deepEqual(registry.messages(id).at(-1).content, { kind: 'continued-in', chatId: next.id, title: '调整头像 · 续' })
  assert.equal(registry.task(id).engineSessionId, 'native-1', 'the original can go on once it is free')
  assert.deepEqual(registry.tasks().map(row => row.id), [next.id, id], 'the new conversation is listed first')
  await assert.rejects(conductor.continueInNew(id), { code: 'not-held' }, 'once')
})

test('a turn refused because the session was taken meanwhile is asked again there, once', async t => {
  const { id, registry, engine, world } = await heldTask(t, { title: '调整头像 · 续' })
  registry.appendMessage(id, { role: 'user', source: 'user', content: { text: '再改一下' } })
  registry.appendMessage(id, { role: 'error', source: 'hx', content: { kind: 'turn-failed', code: 'thread-in-use', message: '还在用' } })
  const next = await world.conductor.continueInNew(id)
  await settle()
  await settle()
  assert.equal(registry.task(next.id).title, '调整头像 · 续 2')
  assert.deepEqual(kinds(registry.messages(next.id)), [['agent_switch', 'continued'], ['user', '再改一下']])
  assert.ok(!engine.handles[0].primed[0].includes('再改一下'), 'the handoff does not repeat it')
})

test('the record is left out when the engine cannot name it, and nothing else may be continued this way', async t => {
  const { id, registry, engine, world } = await heldTask(t)
  engine.record = async () => { throw new Error('gone') }
  await assert.rejects(world.conductor.continueInNew(id), { code: 'not-held' })
  await assert.rejects(world.conductor.continueInNew(registry.create({ name: '林舟' }).id))
  await world.conductor.send(id, { text: '接着做', clientId: 'c1' })
  registry.renameTask(id, '长'.repeat(80))
  const next = await world.conductor.continueInNew(id)
  assert.ok(registry.messages(next.id)[0].content.handoff.includes('定稿选 A'))
  assert.match(registry.task(next.id).title, /^长+ · 续$/, 'a long name keeps the mark')
})

// Holds the next engine call of that name until `go` lets it on.
function gate(engine, name) {
  const { promise, resolve } = Promise.withResolvers()
  const run = engine[name]
  engine[name] = async (...args) => { await promise; engine[name] = run; return run(...args) }
  return resolve
}
const departing = queue => queue.inputs.map(input => [input.clientId, input.departing ?? null])

test('a message is kept at once and marked on its way while its session opens; the next one waits behind it', async t => {
  const { conductor, engine, registry } = setup(t)
  const { id } = registry.create({ name: '林舟' })
  const go = gate(engine, 'start')
  const seen = []
  conductor.subscribe(id, event => { if (event.type === 'queue') seen.push(departing(event.queue)) })
  assert.deepEqual(await conductor.converse(id, { text: '接着做', clientId: 'c1' }), { clientId: 'c1', duplicate: false })
  assert.deepEqual(seen.at(-1), [['c1', 'opening']], 'what shows the queue is told')
  await conductor.converse(id, { text: '还有', clientId: 'c2' })
  assert.deepEqual(departing(conductor.queue(id)), [['c1', 'opening'], ['c2', null]])
  assert.deepEqual([conductor.queue(id).steerable, conductor.activity(id).running, conductor.replying(id)], [false, true, true])

  go()
  await settle()
  assert.deepEqual(engine.handles[0].sent.map(input => input.clientId), ['c1'])
  assert.deepEqual(departing(conductor.queue(id)), [['c2', null]], 'a turn runs now, so the next one waits its turn')
})

test('a new conversation is a task as soon as its first message is sent, before its session is open', async t => {
  const { conductor, engine, registry } = setup(t)
  const go = gate(engine, 'start')
  const { id } = registry.createTask({ kind: 'dialogue', route: { engine: engine.id } })
  assert.deepEqual([registry.tasks().map(row => row.id), registry.taskDraft({ kind: 'dialogue' })?.id], [[], id])
  await conductor.converse(id, { text: '查一下', clientId: 'c1' })
  assert.deepEqual([registry.tasks().map(row => row.id), registry.taskDraft({ kind: 'dialogue' })], [[id], null], 'the next new conversation is another one')
  go()
  await settle()
  assert.deepEqual(registry.tasks().map(row => row.id), [id])
})

test('a stop while the session opens keeps the message back until the queue goes on', async t => {
  const { conductor, engine, registry } = setup(t)
  const { id } = registry.create({ name: '林舟' })
  const go = gate(engine, 'start')
  await conductor.converse(id, { text: '接着做', clientId: 'c1' })
  assert.deepEqual(await conductor.interrupt(id), { interrupted: true })
  assert.deepEqual([conductor.queue(id).paused, departing(conductor.queue(id)), conductor.activity(id).running], [true, [['c1', null]], false])
  go()
  await settle()
  assert.deepEqual(engine.handles[0].sent, [])
  await conductor.resumeQueue(id)
  assert.deepEqual(engine.handles[0].sent.map(input => input.clientId), ['c1'])
})

test('a message whose attachments the engine still takes in is on its way too', async t => {
  const { conductor, engine, registry } = setup(t)
  const { id } = registry.create({ name: '林舟' })
  await conductor.send(id, { text: '一', clientId: 'c1' })
  engine.handles[0].finish()
  const go = gate(engine, 'stageFiles')
  await conductor.converse(id, { text: '二', clientId: 'c2', files: [{ name: 'a.txt', data: Buffer.from('hello').toString('base64') }] })
  assert.deepEqual(departing(conductor.queue(id)), [['c2', 'staging']])
  go()
  await settle()
  assert.deepEqual([departing(conductor.queue(id)), engine.handles[0].sent.map(input => input.clientId)], [[], ['c1', 'c2']])
})

test('writing opens the session a conversation already has, once, and never one that is new or about to move', async t => {
  const world = setup(t)
  const { registry, engine } = world
  const { id } = registry.create({ name: '林舟' })
  world.conductor.warm(id)
  await settle()
  assert.equal(engine.handles.length, 0, 'a conversation without a session waits for its first message')
  await world.conductor.send(id, { text: '一', clientId: 'c1' })
  engine.handles[0].finish()

  await world.restart()
  const { conductor } = world
  const resumed = []
  engine.resume = async (spec, nativeId) => { resumed.push(nativeId); return engine.start(spec) }
  conductor.warm(id)
  conductor.warm(id)
  assert.deepEqual([departing(conductor.queue(id)), conductor.activity(id).running], [[], false], 'nothing shows of it')
  await conductor.send(id, { text: '二', clientId: 'c2' })
  conductor.warm(id)
  assert.deepEqual([resumed.length, engine.handles.at(-1).sent.map(input => input.clientId)], [1, ['c2']])
})

test('a session that cannot be opened early says nothing, and the message sent then says why', async t => {
  const { id, registry, world } = await heldTask(t)
  world.conductor.warm(id)
  await settle()
  assert.deepEqual([world.conductor.queue(id).paused, registry.messages(id).length], [false, 2])
  await world.conductor.send(id, { text: '接着做', clientId: 'c1' })
  assert.equal(world.conductor.queue(id).reason, 'thread-in-use')
})

test('a conversation let go while its session opens leaves none behind', async t => {
  const { conductor, engine, registry } = setup(t)
  const { id } = registry.create({ name: '林舟' })
  const go = gate(engine, 'start')
  await conductor.converse(id, { text: '接着做', clientId: 'c1' })
  const released = conductor.release(id)
  go()
  await released
  await settle()
  assert.equal(conductor.liveOf(id), null)
})
