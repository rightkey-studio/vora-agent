// Everything at once, in a random order: whatever the user does while partners talk, work and are limited, it all comes to an end
// and no request keeps its place. A failure names the seed; `GROUP_FUZZ=<seed>` runs that one, `GROUP_FUZZ=0-500` a range.
import test from 'node:test'
import assert from 'node:assert/strict'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { PartnerConductor } from '../engine/conductor.js'
import { PartnerRegistry } from '../partners/registry.js'
import { createGroups } from './index.js'
import { fakeClock, settled, temporary } from './test-kit.mjs'

const [from, to = from] = (process.env.GROUP_FUZZ ?? '1-12').split('-').map(Number)
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWNgAAIAAAUAAY27m/MAAAAASUVORK5CYII='
const EXPECTED = new Set(['stuck', 'busy', 'not-found', 'no-turn', 'already-begun', 'not-now', 'no-work', 'not-member', 'resting', 'user-only', 'partner-unavailable', 'default-partner', 'nothing-queued', 'compacting', 'compaction-failed', 'group-work'])

function randomly(seed) {
  let state = seed * 2654435761 >>> 0
  const next = () => { state = state + 0x6D2B79F5 >>> 0; let t = state; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  return { chance: share => next() < share, one: list => list[Math.floor(next() * list.length)] }
}

async function run(t, seed) {
  const { chance, one } = randomly(seed)
  const registry = new PartnerRegistry(temporary(t))
  const clock = fakeClock()
  const engine = scriptedEngine({ steer: true })
  const other = Object.assign(scriptedEngine({ steer: true }), { id: 'hx-other' })
  const both = [engine, other]
  // What goes wrong before a request: an engine that does not start, a picture it cannot take.
  let faulty = true
  const start = other.start.bind(other)
  other.start = async spec => { if (faulty && chance(0.4)) throw new Error('boom'); return start(spec) }
  for (const one of both) {
    const begin = one.start.bind(one)
    one.start = async spec => {
      const handle = await begin(spec)
      const { send } = handle
      handle.send = input => { if (faulty && chance(0.1)) throw new Error('boom'); send(input) }
      return handle
    }
  }
  for (const { capabilities } of both) capabilities.nativeCompaction = true
  for (const one of both) one.stage = async images => { await settled(); if (faulty && chance(0.4)) throw new Error('boom'); return images.map(() => ({})) }
  engine.auxiliaryDefault = { provider: 'hx-source', model: 'hx-model-b' }
  engine.reply = async () => '{}'
  const reports = []
  const conductor = new PartnerConductor({ registry, engines: both, defaultRoute: { engine: engine.id, provider: 'hx-source', model: 'hx-model-b' }, rules: () => ({ partnerPersona: 'P', partnerMemory: 'M', mainRules: 'R' }), report: error => reports.push(error) })
  const groups = createGroups({ registry, conductor, clock, report: error => reports.push(error) })
  const names = ['林一', '周明澈', '小满']
  const ids = names.map(name => registry.create({ name }).id)
  const project = registry.createProject({ name: '商城' })
  const made = [{ members: ids, answers: 'all', waitMinutes: 1 }, { members: ids.slice(0, 2), answers: 'mentioned', projectIds: [project.id] }].map(choices => groups.coordinator.create(choices).id)
  const calls = []
  let count = 0
  const handles = () => both.flatMap(({ handles }) => handles)
  const live = () => handles().filter(handle => handle.running)
  const talkers = () => live().filter(handle => handle.spec.chatOnly)
  const workers = () => live().filter(handle => !handle.spec.chatOnly)
  const word = (handle, text) => handle.emit({ type: 'message', role: 'assistant', clientId: `w${count += 1}`, content: { text } })
  const attempt = async (name, run) => {
    calls.push(name)
    try { await run() } catch (error) { if (!EXPECTED.has(error.code) && error.message !== 'boom') throw error }
  }
  const use = (handle, name, args) => attempt(name, async () => {
    const tool = handle.spec.tools().find(row => row.name === name)
    if (tool) await tool.execute(args, { callId: 'c', turn: () => ({ id: 't', inputs: handle.sent.at(-1).inputs ?? [{ text: '', grants: { userTask: true, todo: true } }] }) })
  })
  const fail = (handle, error) => {
    handle.running = false
    handle.emit({ type: 'turn-end', outcome: 'error', error })
    handle.emit({ type: 'status', running: false })
  }
  const speak = async handle => {
    if (chance(0.6)) await use(handle, 'start_work', { title: chance(0.3) ? '同一件' : `活${count += 1}`, brief: '' })
    else if (chance(0.2)) await use(handle, 'stay_silent', { reason: '没有' })
    if (!handle.running) return
    if (chance(0.1)) { fail(handle, one([{ code: 'QUOTA', message: 'quota' }, { code: 'RATE_LIMIT', message: '429' }, { message: 'boom' }])); return }
    word(handle, chance(0.3) ? `好 @${one(names)}` : '好')
    handle.finish()
  }
  const doWork = async handle => {
    if (chance(0.25)) await use(handle, 'group_wait', { partner: one(names), reason: '要结果' })
    if (!handle.running) return
    if (chance(0.15)) { fail(handle, one([{ code: 'QUOTA', message: 'quota' }, { code: 'RATE_LIMIT', message: '429' }, { message: 'boom' }])); return }
    if (chance(0.7)) await use(handle, 'group_result', one([{ outcome: 'done' }, { outcome: 'failed' }, { outcome: 'stuck', why: 'blocked' }]))
    if (!handle.running) return
    word(handle, '做完了')
    handle.finish()
  }
  const chats = () => [...ids.filter(id => registry.db.one('SELECT 1 FROM partner_profiles WHERE id = ?', id)), ...registry.tasks().map(task => task.id)]
  const steps = {
    group: () => attempt('group', () => groups.coordinator.send(one(made), { clientId: `u${count += 1}`, text: chance(0.6) ? `@${one(names)} 做一下` : '大家看看' })),
    chat: () => attempt('chat', () => conductor.converse(one(chats()), { text: '在吗', ...(chance(0.2) ? { images: [{ mediaType: 'image/png', data: PIXEL }] } : {}) })),
    route: () => attempt('route', () => conductor.changeRoute(one(chats()), { engine: one(both).id, provider: one(['hx-source', 'hx-second']), model: 'hx-model-b' })),
    compact: () => {
      const chatId = one(chats())
      const { handle } = conductor.live.get(conductor.sessionIdOf(chatId)) ?? {}
      if (handle) handle.compact = async () => { await settled(); await settled(); return { compacted: true } }
      // It ends while other things happen.
      if (handle) void attempt('compact', () => conductor.compact(chatId)).catch(error => reports.push(error))
    },
    speak: () => { const handle = one(talkers()); return handle && speak(handle) },
    work: () => { const handle = one(workers()); return handle && doWork(handle) },
    limited: () => { const handle = one(live()); if (handle) { calls.push('limited'); handle.emit({ type: 'limited', retryAfterMs: 5000 }); if (chance(0.6)) handle.emit({ type: 'resumed' }) } },
    ask: () => {
      const handle = one(workers())
      if (!handle) return
      calls.push('ask')
      if (chance(0.7)) { handle.emit({ type: 'interaction', interaction: { id: `i${count += 1}`, kind: 'approval', toolName: 'bash', reason: '' } }); return }
      const state = [...conductor.live.values()].find(state => state.handle === handle)
      if (state) void conductor.approve(state, { toolName: 'send', reason: '' }).catch(error => { if (!['interaction-cancelled', 'rejected'].includes(error.code)) reports.push(error) })
    },
    answer: () => {
      const waiting = [...conductor.live.values()].flatMap(state => [...state.asking].map(id => [state.chatId, id]))
      if (waiting.length) { calls.push('answer'); const [chatId, id] = one(waiting); conductor.respond(chatId, id, { decision: one(['allow', 'reject']) }) }
    },
    interrupt: () => attempt('interrupt', () => conductor.interrupt(one(chats()))),
    resume: () => attempt('resume', () => conductor.resumeQueue(one(chats()))),
    unqueue: () => attempt('unqueue', () => { const chatId = chats().find(id => conductor.queue(id).inputs.length); const input = chatId && one(conductor.queue(chatId).inputs); if (input) conductor.removeQueued(chatId, input.id) }),
    stopWork: () => attempt('stopWork', async () => { const [work] = groups.store.work(one(made), { states: ['pending', 'running', 'waiting'] }); if (work) await groups.work.stop(work.id) }),
    stopGroup: () => attempt('stopGroup', async () => {
      const id = one(made)
      if (chance(0.5)) groups.coordinator.stop(id); else groups.coordinator.send(id, { clientId: `u${count += 1}`, text: '都停一停' })
      await settled()
      await settled()
      if (groups.store.get(id).halt === 'stopped') assert.deepEqual(groups.store.work(id, { states: ['pending', 'running', 'waiting'] }).map(work => work.state), [], 'a stopped group works on nothing')
    }),
    carryOn: () => attempt('carryOn', () => groups.coordinator.carryOn(one(made))),
    pause: () => attempt('pause', async () => {
      const resting = ids.find(id => registry.get(id).status === 'paused')
      if (!resting && chance(0.5)) return
      const [id, paused] = resting ? [resting, false] : [one(ids), true]
      registry.setStatus(id, paused ? 'paused' : 'active')
      if (paused) await conductor.pause(id); else conductor.resume(id)
      groups.coordinator.partnerChanged(id)
    }),
    dropTask: () => attempt('dropTask', async () => { const task = one(registry.tasks()); if (task) { await conductor.release(task.id); registry.deleteTask(task.id) } }),
    members: () => attempt('members', () => groups.coordinator.update(made[0], { members: chance(0.5) ? ids : ids.slice(1) })),
    time: () => { calls.push('time'); return clock.advance(one([1000, 20_000, 120_000])) },
  }
  const weighted = ['group', 'group', 'group', 'group', 'group', 'chat', 'chat', ...Array(12).fill('speak'), ...Array(5).fill('work'), 'limited', 'route', 'route', 'compact', 'ask', 'ask', 'ask', 'answer', 'answer', 'interrupt', 'resume', 'resume', 'unqueue', 'unqueue', 'unqueue', 'stopWork', 'stopGroup', 'carryOn', 'pause', 'dropTask', 'members', 'time', 'time']
  try {
    for (let step = 0; step < 300; step += 1) {
      await steps[one(weighted)]()
      if (chance(0.7)) await settled(); else continue
      // A turn that waits for the user is not among those that ask the model.
      const counted = [...groups.limiter.accounts.values()].flatMap(({ running }) => [...running]).filter(slot => slot.lane === null).length
      assert.ok(counted <= [...conductor.live.values()].filter(state => state.slot && !state.asking.size).length, 'who waits for the user keeps no place')
    }
    // The user comes back to everything that waits, and the engines answer.
    calls.push('— end —')
    faulty = false
    for (const id of ids) if (registry.get(id).status === 'paused') { registry.setStatus(id, 'active'); conductor.resume(id); groups.coordinator.partnerChanged(id) }
    for (let round = 0, quiet = 0; round < 400 && quiet < 30; round += 1) {
      quiet = live().length ? 0 : quiet + 1
      for (const id of chats()) if (conductor.queue(id).paused) await conductor.resumeQueue(id)
      for (const id of made) if (groups.store.get(id).halt) groups.coordinator.stop(id)
      for (const handle of live()) { word(handle, '好'); handle.finish() }
      await settled()
      await clock.advance(10_000)
      await settled()
    }
    const left = made.flatMap(id => [...groups.store.reads(id).map(read => ['read', read.state, read.verdict]), ...groups.store.work(id, { states: ['pending', 'running'] }).map(work => ['work', work.state, work.title, groups.work.attentionOf(work)])])
    assert.deepEqual(left, [], 'everything came to an end')
    assert.deepEqual(chats().map(id => conductor.queue(id).inputs.length).filter(Boolean), [], 'nothing is left in line')
    for (const { running, waiting } of [...groups.limiter.accounts.values()]) assert.deepEqual([[...running ?? []].length, [...waiting ?? []].length], [0, 0], 'nobody keeps a place')
    const odd = reports.filter(error => !(EXPECTED.has(error.code) || ['QUOTA', 'RATE_LIMIT', 'voice-timeout'].includes(error.code) || /boom|quota|429|没有给出回复/.test(error.message)))
    assert.deepEqual(odd.map(error => error.stack), [])
  } catch (error) {
    error.message = `seed ${seed}: ${error.message}\nlast steps: ${calls.slice(-60).join(' ')}`
    throw error
  } finally {
    await groups.close()
    await conductor.close()
    registry.close()
  }
}

test('whatever happens in whatever order, it comes to an end', { timeout: 120_000 }, async t => {
  for (let seed = from; seed <= to; seed += 1) await run(t, seed)
})
