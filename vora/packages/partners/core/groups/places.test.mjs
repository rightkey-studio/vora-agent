// The places the partners' own turns and quick models take among the requests of an account, whatever happens while they wait.
import test from 'node:test'
import assert from 'node:assert/strict'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { PartnerConductor } from '../engine/conductor.js'
import { PartnerRegistry } from '../partners/registry.js'
import { createGroups } from './index.js'
import { fakeClock, settled, temporary } from './test-kit.mjs'

const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWNgAAIAAAUAAY27m/MAAAAASUVORK5CYII='
const route = { engine: 'hx-scripted', provider: 'hx-source', model: 'hx-model-b' }
const [ONE, SECOND, OTHER] = ['hx-scripted:hx-source', 'hx-scripted:hx-second', 'hx-other:hx-source']
const MINUTE = 60_000

// A partner with an idle session, in a group; its account is limited once `limit` is called.
async function setup(t) {
  const registry = new PartnerRegistry(temporary(t))
  const clock = fakeClock()
  const engine = scriptedEngine({ steer: true })
  engine.reply = () => new Promise(() => {})
  const other = Object.assign(scriptedEngine(), { id: 'hx-other' })
  const conductor = new PartnerConductor({ registry, engines: [engine, other], defaultRoute: route, rules: () => ({ partnerPersona: 'P', partnerMemory: 'M', mainRules: 'R' }), report: () => {} })
  const groups = createGroups({ registry, conductor, clock, report: () => {} })
  t.after(async () => { await groups.close(); await conductor.close(); registry.close() })
  const [lin, ming] = ['林一', '周明澈'].map(name => registry.create({ name }).id)
  const group = groups.coordinator.create({ name: '组', members: [lin, ming], answers: 'mentioned' })
  await conductor.send(lin, { text: '你好' })
  await settled()
  const last = ({ handles } = engine) => handles.filter(handle => !handle.spec.chatOnly).at(-1)
  last().finish()
  await settled()
  let count = 0
  const say = async (text, extra = {}) => { await conductor.converse(lin, { text, ...extra }); await settled() }
  const begin = async (title, { continues, ...more } = {}) => {
    const { message } = groups.store.append(group.id, { clientId: `m${count += 1}`, text: title, authorId: null })
    const added = groups.store.addWork({ groupId: group.id, partnerId: lin, messageId: message.id, assignedBy: null, title, request: { brief: '', messageIds: [message.id], ...(continues && { continues }) }, ...more })
    await groups.coordinator.launch(added)
    await settled()
    return added.id
  }
  const limit = async ms => { const slot = await groups.limiter.acquire({ account: ONE }); slot.limited(ms); slot.release() }
  const running = account => groups.limiter.state(account).running
  return { registry, clock, engine, other, conductor, groups, lin, say, begin, limit, running, last, work: id => groups.store.getWork(id) }
}

test('a switch of engine while a message waits goes at once, on the account of the new engine', async t => {
  const { conductor, other, lin, say, limit, running, last } = await setup(t)
  await limit(10 * MINUTE)
  await say('在吗')
  assert.equal(last().sent.length, 1)
  await conductor.changeRoute(lin, { ...route, engine: other.id })
  await settled()
  assert.equal(last(other).sent.length, 1)
  assert.deepEqual([running(ONE), running(OTHER)], [0, 1])
  last(other).finish()
  await settled()
  assert.equal(running(OTHER), 0)
})

test('a switch that fails keeps no place', async t => {
  const { conductor, clock, other, lin, say, limit, running, registry } = await setup(t)
  await limit(10 * MINUTE)
  await say('在吗')
  other.start = async () => { throw new Error('起不来') }
  // Chosen while something else keeps the session from switching at once.
  registry.setPendingSwitch(conductor.sessionIdOf(lin), { ...route, engine: other.id })
  await clock.advance(16_000)
  assert.equal(conductor.queue(lin).reason, 'delivery-failed')
  assert.deepEqual([running(ONE), running(OTHER)], [0, 0])
})

test('another source on the same engine leaves the line of the old one, group work too', async t => {
  const { conductor, begin, limit, running, last } = await setup(t)
  await limit(10 * MINUTE)
  const id = await begin('测登录')
  assert.deepEqual([last().spec.sessionId, last().sent.length], [id, 0])
  await conductor.changeRoute(id, { ...route, provider: 'hx-second' })
  await settled()
  assert.deepEqual([last().spec.sessionId, last().sent.length], [id, 1])
  assert.deepEqual([running(ONE), running(SECOND)], [0, 1])
  last().finish()
  await settled()
  assert.equal(running(ONE), 0)
})

test('a place that comes during a compaction is given back', async t => {
  const { conductor, engine, clock, lin, say, limit, running, last } = await setup(t)
  engine.capabilities.nativeCompaction = true
  await limit(10 * MINUTE)
  let done
  last().compact = () => new Promise(resolve => { done = resolve })
  await say('在吗')
  const compacting = conductor.compact(lin)
  await clock.advance(16_000)
  assert.equal(running(ONE), 0)
  conductor.removeQueued(lin, conductor.queue(lin).inputs[0].id)
  done({ compacted: true })
  await compacting
  await clock.advance(MINUTE)
  assert.deepEqual([running(ONE), last().sent.length], [0, 1])
})

test('a turn that ends limited pauses its account for as long as the provider says', async t => {
  const { groups, clock, say, last } = await setup(t)
  await say('在吗')
  const handle = last()
  handle.running = false
  handle.emit({ type: 'turn-end', outcome: 'error', error: { code: 'RATE_LIMIT', message: '', resetsAt: Date.now() + 4 * MINUTE } })
  await settled()
  const wait = groups.limiter.account(ONE).openAt - clock.now()
  assert.ok(wait > 3.9 * MINUTE && wait <= 4 * MINUTE, String(wait))
})

test('a quick model that ends limited pauses its account as well', async t => {
  const { conductor, engine, groups, clock, say, running } = await setup(t)
  conductor.quickActive = () => true
  await say('在吗')
  const quick = engine.handles.filter(handle => handle.spec.chatOnly).at(-1)
  assert.deepEqual([quick.sent.length, running(ONE)], [1, 1])
  quick.running = false
  quick.emit({ type: 'turn-end', outcome: 'error', error: { code: 'RATE_LIMIT', message: '429', retryAfterMs: MINUTE } })
  await settled()
  assert.deepEqual([groups.limiter.account(ONE).refusals, groups.limiter.account(ONE).openAt - clock.now(), running(ONE)], [1, MINUTE, 0])
})

test('a message withdrawn while its picture is prepared takes no group work along when that fails', async t => {
  const { conductor, engine, begin, running, last, work } = await setup(t)
  const id = await begin('测登录')
  last().finish()
  await settled()
  let fail
  engine.stage = () => new Promise((_, reject) => { fail = reject })
  await conductor.converse(id, { text: '看图', images: [{ mediaType: 'image/png', data: PIXEL }] })
  const more = await begin('测登录', { sessionId: id, continues: id })
  assert.deepEqual(conductor.removeQueued(id, conductor.queue(id).inputs[0].id), { removed: true })
  fail(new Error('图片坏了'))
  await settled()
  // The other place is of the partner that tells the group about the first.
  assert.deepEqual([work(more).state, last().sent.length, running(ONE)], ['running', 2, 2])
})

test('what the user said behind group work that failed goes on', async t => {
  const { conductor, clock, begin, limit, last, work } = await setup(t)
  await limit(1000)
  const id = await begin('测登录')
  await conductor.converse(id, { text: '再看看那个' })
  await settled()
  const handle = last()
  const { send } = handle
  handle.send = () => { handle.send = send; throw new Error('没送到') }
  await clock.advance(MINUTE)
  assert.deepEqual([work(id).state, conductor.queue(id).paused], ['failed', false])
  assert.match(handle.sent.at(-1).text, /再看看那个/)
})

test('a picture ready only after the context was rebuilt, or the chat deleted, leaves the next turn alone', async t => {
  const { conductor, registry, engine, lin, say, running, last } = await setup(t)
  const { stage } = engine
  let ready
  engine.stage = () => new Promise(resolve => { ready = resolve })
  await say('看图', { images: [{ mediaType: 'image/png', data: PIXEL }] })
  last().interrupt = () => {}
  await conductor.rebuild(lin, { reason: 'compact' })
  engine.stage = stage
  await conductor.resumeQueue(lin)
  await settled()
  assert.deepEqual([last().sent.length, running(ONE)], [1, 1])
  ready([])
  await settled()
  assert.deepEqual([last().running, running(ONE)], [true, 1])

  const task = registry.createTask({ kind: 'dialogue', title: '看图', route })
  engine.stage = () => new Promise(resolve => { ready = resolve })
  await conductor.converse(task.id, { text: '看图', images: [{ mediaType: 'image/png', data: PIXEL }] })
  await settled()
  await conductor.release(task.id)
  registry.deleteTask(task.id)
  ready([])
  await settled()
})

const asks = id => ({ type: 'interaction', interaction: { id, kind: 'approval', toolName: 'bash', reason: '' } })

test('while an account recovers, work that waits for the user holds up nobody', async t => {
  const { conductor, clock, engine, groups, begin, limit, running, last } = await setup(t)
  await limit(1000)
  const id = await begin('测登录')
  await clock.advance(16_000)
  assert.deepEqual([last().sent.length, running(ONE), groups.limiter.state(ONE).allowed], [1, 1, 1])
  last().emit(asks('a'))
  last().emit({ type: 'interaction', interaction: { id: 'b', kind: 'question', questions: [] } })
  assert.equal(running(ONE), 0)
  const { refusals, quietFrom } = groups.limiter.account(ONE)
  // The other partner of the group answers at once.
  groups.coordinator.send(groups.store.list()[0].id, { clientId: 'now', text: '@周明澈 在吗' })
  await settled()
  const talker = engine.handles.filter(handle => handle.spec.chatOnly && handle.running).at(-1)
  assert.deepEqual([Boolean(talker), running(ONE)], [true, 1])
  conductor.respond(id, 'a', { decision: 'allow' })
  assert.equal(running(ONE), 1, 'something else still waits')
  conductor.respond(id, 'b', { answers: [] })
  assert.deepEqual([running(ONE), last().sent.length, groups.limiter.state(ONE).allowed], [2, 1, 1])
  assert.deepEqual([groups.limiter.account(ONE).refusals, groups.limiter.account(ONE).quietFrom], [refusals, quietFrom])
  talker.emit({ type: 'message', role: 'assistant', clientId: 'w', content: { text: '在' } })
  talker.finish()
  last().finish()
  await settled()
  // Only the partner that tells the group what came of it is left.
  assert.deepEqual([running(ONE), engine.handles.filter(handle => handle.running).map(handle => handle.spec.chatOnly)], [1, [true]])
})

test('whatever ends a turn that waits for the user, no place is left or given back twice', async t => {
  const { conductor, clock, other, groups, lin, say, running, last } = await setup(t)
  const held = await groups.limiter.acquire({ account: ONE })
  let own
  const wait = async () => {
    await say('在吗')
    last().emit(asks('engine'))
    own = conductor.approve(conductor.liveOf(lin), { toolName: 'send', reason: '' }).catch(error => error.code)
    assert.equal(running(ONE), 1)
  }
  await wait()
  Object.assign(groups.limiter.account(ONE), { refusals: 2, quietFrom: clock.now() })
  // The engine settles what it asked before it ends the turn.
  const { interrupt } = last()
  last().interrupt = () => { last().emit({ type: 'interaction-settled', id: 'engine', kind: 'approval', outcome: 'cancelled' }); interrupt() }
  await conductor.interrupt(lin)
  assert.equal(await own, 'interaction-cancelled')
  assert.deepEqual([running(ONE), groups.limiter.account(ONE).refusals], [1, 2], 'a stop is no answer of the account')
  await conductor.resumeQueue(lin)
  await settled()

  await wait()
  await conductor.changeRoute(lin, { ...route, engine: other.id })
  assert.equal(running(ONE), 1)
  last().finish()
  assert.equal(await own, 'interaction-cancelled')
  await say('换好了吗')
  assert.deepEqual([running(ONE), running(OTHER)], [1, 1])
  last(other).finish()
  await conductor.changeRoute(lin, route)

  await wait()
  await conductor.release(lin)
  assert.equal(await own, 'interaction-cancelled')
  assert.equal(running(ONE), 1)

  await wait()
  await conductor.detachEngine('hx-scripted')
  assert.equal(running(ONE), 1)
  held.release()
  assert.equal(running(ONE), 0)
})

test('closing gives back every place, asked or not', async t => {
  const { conductor, groups, lin, say, running, last } = await setup(t)
  await say('在吗')
  const own = conductor.approve(conductor.liveOf(lin), { toolName: 'send', reason: '' }).catch(error => error.code)
  last().emit(asks('a'))
  await groups.close()
  await conductor.close()
  assert.deepEqual([await own, running(ONE)], ['interaction-cancelled', 0])
})
