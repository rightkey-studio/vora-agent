// A partner's own chat begun anew, and its older history summed up while nobody waits for it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { PartnerRegistry } from '../partners/registry.js'
import { createPartnerRpc } from '../../partner-rpc.js'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { createGroups } from '../groups/index.js'
import { settled, temporary } from '../groups/test-kit.mjs'
import { withQuickModel } from './capabilities.js'
import { PartnerConductor } from './conductor.js'
import { PartnerFeed } from './feed.js'
import { EngineError } from './interface.js'

const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

async function setup(t, { idleCompaction, steer = true, start = true } = {}) {
  const registry = new PartnerRegistry(temporary(t, 'clear-'))
  const engine = scriptedEngine({ steer })
  engine.capabilities.nativeCompaction = true
  const reports = []
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: 'P', partnerMemory: 'M', mainRules: 'R' }), report: error => reports.push(error.message), idleCompaction })
  const feed = new PartnerFeed(conductor)
  const rpc = createPartnerRpc({ registry, conductor, feed, settings: { plan: () => null }, suggestions: {}, engines: {} })
  t.after(async () => { feed.close(); await conductor.close(); registry.close() })
  const { id } = registry.create({ name: '林舟' })
  const events = []
  conductor.subscribe(id, event => events.push(event.type))
  const main = () => engine.handles.findLast(handle => !handle.spec.chatOnly)
  let count = 0
  const world = {
    registry, engine, conductor, feed, rpc, id, reports, events, main,
    say: async (text, extra) => { await rpc('partners/send', { chatId: id, clientId: `c${count += 1}`, text, ...extra }); await settled() },
    reply: async text => { main().emit({ type: 'message', role: 'assistant', clientId: `r${count += 1}`, content: { text }, model: 'm' }); main().finish(); await settled() },
    chat: () => rpc('partners/chat', { chatId: id }),
    use: (name, call = {}) => main().spec.tools().find(tool => tool.name === name).execute({}, call),
    // The engine's own compaction, ended by hand or by a stop.
    compaction() {
      const handle = main(), done = Promise.withResolvers()
      handle.compact = () => { handle.running = true; return done.promise.finally(() => { handle.running = false }) }
      handle.interrupt = () => { handle.interrupts += 1; if (!done.held) done.reject(new EngineError('compaction-cancelled', '已停止压缩')) }
      return done
    },
  }
  if (start) { await world.say('你好'); await world.reply('在的') }
  return world
}
const said = chat => chat.messages.map(row => row.content.text ?? row.content.kind)

test('a cleared chat is empty, and what is said next goes to an engine session that knows nothing of it', async t => {
  const { registry, engine, conductor, feed, rpc, id, say, reply, chat, main } = await setup(t)
  await say('看图', { images: [{ mediaType: 'image/png', data: PIXEL }], files: [{ name: 'a.txt', data: 'aGk=' }] })
  await reply('看到了')
  registry.memory(id).write({ type: 'user', name: 'tea', title: '爱喝茶', body: '爱喝茶' })
  const { root } = registry.home(id)
  const before = await chat()
  const old = main()
  let closed = false
  old.close = async () => { closed = true }
  assert.ok(existsSync(join(root, 'contexts.jsonl')))

  assert.deepEqual(await rpc('partners/clear', { chatId: id }), { cleared: true })
  const after = await chat()
  assert.deepEqual([after.messages, after.queue.inputs, after.hasMore, after.partner.preview], [[], [], false, null])
  assert.ok(after.cleared > before.messages.at(-1).seq)
  assert.ok(closed)
  assert.deepEqual([readdirSync(join(root, 'attachments')), readdirSync(join(root, 'files')), existsSync(join(root, 'contexts.jsonl'))], [[], [], false])
  assert.equal(registry.memory(id).list().length, 1)
  assert.deepEqual(await feed.wait(id, before.cursor), { reset: true }, 'a client that missed it loads the chat again')

  await say('重新开始')
  assert.notEqual(main(), old)
  assert.deepEqual([main().sent.map(input => input.text), main().primed], [['重新开始'], []])
  await reply('好')
  const { messages, cleared } = await chat()
  assert.deepEqual(messages.map(row => row.content.text), ['重新开始', '好'])
  assert.ok(messages.every(row => row.seq > cleared), 'a position never names another message')
  assert.deepEqual((await rpc('partners/chat', { chatId: id, beforeSeq: messages[0].seq })).messages, [])

  await conductor.clear(id)
  assert.equal(registry.messages(conductor.sessionIdOf(id)).length, 1)
  assert.equal(engine.handles.length, 2)
})

test('what runs and what waits ends with the chat', async t => {
  const { conductor, id, say, chat, main, events, registry } = await setup(t)
  await say('写一篇长文')
  await say('再写一篇')
  const old = main()
  events.length = 0
  await conductor.clear(id)
  assert.deepEqual(events.slice(-2), ['turn-end', 'cleared'])
  old.emit({ type: 'message', role: 'assistant', clientId: 'late', content: { text: '写好了' } })
  old.finish()
  await settled()
  const view = await chat()
  assert.deepEqual([view.messages, view.replying, view.queue.inputs, view.queue.paused], [[], false, [], false])
  await say('在吗')
  assert.deepEqual(main().sent.map(input => input.text), ['在吗'])
  assert.equal(registry.session(conductor.sessionIdOf(id)).engineSessionId, main().id)
})

test('the engine chosen for the next message still takes it after the chat was cleared', async t => {
  const { conductor, registry, id, say } = await setup(t)
  const other = Object.assign(scriptedEngine(), { id: 'hx-other' })
  conductor.attachEngine(other)
  await conductor.changeRoute(id, { engine: other.id, provider: 'hx-source', model: 'hx-model-b' })
  await conductor.clear(id)
  await say('你好')
  assert.deepEqual(other.handles.map(handle => [handle.sent.length, handle.primed]), [[1, []]])
  assert.equal(registry.session(conductor.sessionIdOf(id)).route.model, 'hx-model-b')
})

test('a quick reply under way ends with the chat', async t => {
  const { conductor, registry, engine, id, say, chat } = await setup(t)
  registry.update(id, { capabilities: capabilities => withQuickModel(capabilities, { enabled: true, route: null }) })
  await say('在吗')
  const quick = engine.handles.findLast(handle => handle.spec.chatOnly)
  assert.equal(quick.sent.length, 1)
  await conductor.clear(id)
  quick.emit({ type: 'message', role: 'assistant', clientId: 'late', content: { text: '在' } })
  quick.finish()
  await settled()
  assert.deepEqual([(await chat()).messages, (await chat()).replying], [[], false])
})

test('asked to, the partner clears it herself, once the user confirms and whatever she may do unasked', async t => {
  const { conductor, id, say, chat, use, reports } = await setup(t)
  await say('把聊天记录清空吧')
  const refused = use('chat_clear', { callId: 'call-1' })
  const [asked] = (await chat()).interactions
  assert.deepEqual([asked.kind, asked.confirm, asked.toolName], ['approval', 'clear', 'chat_clear'])
  assert.match(asked.reason, /林舟 记住的事会保留/)
  conductor.respond(id, asked.id, { decision: 'reject' })
  await assert.rejects(refused, { code: 'rejected' })
  assert.deepEqual(said(await chat()).slice(0, 3), ['你好', '在的', '把聊天记录清空吧'])

  const done = use('chat_clear', { callId: 'call-2' })
  conductor.respond(id, (await chat()).interactions[0].id, { decision: 'allow' })
  assert.deepEqual(await done, { cleared: true })
  await settled()
  const view = await chat()
  assert.deepEqual([view.messages, view.interactions, view.replying, reports], [[], [], false, []])
})

test('only a partner’s own chat is cleared, and not while a group waits for work done in it', async t => {
  const { conductor, registry, engine, id, main, chat } = await setup(t)
  const task = registry.createTask({ kind: 'dialogue', title: '对话', route: { engine: engine.id } })
  await assert.rejects(conductor.clear(task.id), { code: 'access-denied' })
  const groups = createGroups({ registry, conductor, report: () => {} })
  t.after(() => groups.close())
  const other = registry.create({ name: '明澈' })
  const group = groups.coordinator.create({ name: '组', members: [id, other.id], answers: 'mentioned' })
  const { message } = groups.store.append(group.id, { clientId: 'm1', text: '测登录', authorId: null })
  await groups.coordinator.launch(groups.store.addWork({ groupId: group.id, partnerId: id, messageId: message.id, assignedBy: null, title: '测登录', request: { brief: '', messageIds: [message.id] } }))
  await settled()
  await assert.rejects(conductor.clear(id), { code: 'clear-group-work' })
  assert.ok((await chat()).messages.length)
  main().finish()
  await settled()
  await conductor.clear(id)
  assert.deepEqual((await chat()).messages, [])
})

test('a message sent during a compaction waits its turn and is never steered into it', async t => {
  const { conductor, id, chat, main, compaction, reports } = await setup(t)
  const done = compaction()
  const compacting = conductor.compact(id)
  await settled()
  const view = await chat()
  assert.deepEqual([view.compacting, view.queue.steerable], [true, false])
  await conductor.steer(id, { text: '你卡了！' })
  assert.equal(main().steered.length, 0)
  await assert.rejects(conductor.steerQueued(id, conductor.queue(id).inputs[0].id), { code: 'steer-unavailable' })
  done.resolve({ compacted: true })
  assert.deepEqual(await compacting, { compacted: true })
  await settled()
  assert.equal((await chat()).compacting, false)
  assert.deepEqual([main().sent.at(-1).text, reports], ['你卡了！', []])
})

test('the older history is summed up once the chat rests, and nothing of it shows', async t => {
  const { say, reply, chat, main, compaction, events } = await setup(t, { idleCompaction: { afterMs: 20, share: 0.6 } })
  const done = compaction()
  let asked = 0
  const { compact } = main()
  main().compact = () => { asked += 1; return compact() }
  main().contextUse = { used: 50, window: 100 }
  await say('一'); await reply('一')
  await wait(60)
  assert.equal(asked, 0, 'there is room')

  main().contextUse = { used: 60, window: 100 }
  await say('二'); await reply('二')
  events.length = 0
  await wait(60)
  assert.equal(asked, 1)
  const view = await chat()
  assert.deepEqual([view.compacting, view.replying, view.partner.running, events], [false, false, false, []])
  done.resolve({ compacted: true })
  await settled()
  assert.deepEqual([said(await chat()).includes('compacted'), events], [false, []])
})

test('a message stops the tidying and goes at once; while the engine is slow to stop, the chat says so', async t => {
  const { say, reply, chat, main, compaction } = await setup(t, { idleCompaction: { afterMs: 10, share: 0.6 } })
  const done = compaction()
  done.held = true
  main().contextUse = { used: 90, window: 100 }
  await say('一'); await reply('一')
  await wait(40)
  await say('在吗')
  const waiting = await chat()
  assert.deepEqual([main().interrupts, waiting.compacting, waiting.queue.paused, waiting.queue.inputs.length], [1, true, false, 1])
  await say('人呢')
  assert.equal(main().interrupts, 1)
  done.reject(new EngineError('compaction-cancelled', '已停止压缩'))
  await settled()
  const view = await chat()
  assert.deepEqual([view.compacting, main().sent.at(-1).text, said(view).includes('interrupted')], [false, '在吗', false])
})

test('an engine that makes room in the middle of a turn says so until it goes on', async t => {
  const { say, chat, main } = await setup(t)
  await say('接着说')
  main().emit({ type: 'compacting', running: true })
  assert.equal((await chat()).compacting, true)
  main().emit({ type: 'compacting', running: false })
  assert.equal((await chat()).compacting, false)
  main().emit({ type: 'compacting', running: true })
  main().finish()
  assert.equal((await chat()).compacting, false)
})
