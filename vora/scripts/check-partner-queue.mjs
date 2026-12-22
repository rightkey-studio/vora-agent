import assert from 'node:assert/strict'
import { join } from 'node:path'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { scriptedEngine } from './partner-scripted-engine.mjs'

// The input queue and failure recovery are the partner conductor's, not the
// engine's (partners-plan §10.1): what the queue patches of the DSH agent loop
// and session controller used to provide is checked here on the conductor.
// A Host restart is a new registry and conductor on the same store.
const isolation = createCheckEnvironment('check-partner-queue')
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg=='
const settle = () => new Promise(resolve => setTimeout(resolve, 0))
async function until(predicate, label) {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > 5000) throw Error(`timed out waiting for ${label}`)
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}

try {
  const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
  const { PartnerConductor } = await import('../packages/partners/core/engine/conductor.js')
  const root = join(isolation.pluginsHome, 'assistant')
  const engine = scriptedEngine()
  const boot = () => {
    const registry = new PartnerRegistry(root)
    return { registry, conductor: new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: '', partnerMemory: '' }), report: () => {} }) }
  }
  let { registry, conductor } = boot()
  const handleOf = partner => engine.handles.find(handle => handle.spec.partnerId === partner.id)
  const sent = partner => handleOf(partner)?.sent.map(input => input.clientId) ?? []
  const waiting = partner => conductor.queue(partner.id).inputs.map(input => input.clientId)
  const send = (partner, clientId) => conductor.send(partner.id, { text: clientId, clientId })

  // A failed turn lets exactly the next queued input go, once, in order.
  const a = registry.create({ name: 'hx-test-失败后续' })
  for (const id of ['a1', 'a2', 'a3']) await send(a, id)
  assert.deepEqual([sent(a), waiting(a)], [['a1'], ['a2', 'a3']])
  handleOf(a).finish('error')
  assert.deepEqual([sent(a), waiting(a)], [['a1', 'a2'], ['a3']], 'the next input is taken after a failed turn')
  handleOf(a).finish('completed')
  assert.deepEqual([sent(a), waiting(a)], [['a1', 'a2', 'a3'], []])
  assert.equal(registry.messages(a.canonicalSessionId).filter(row => row.role === 'error').length, 1, 'the failure is in the timeline, the failed input is not sent again')

  // Three failed turns in a row hold the queue instead of feeding it the same failure; a success in between resets the count.
  const b = registry.create({ name: 'hx-test-连续失败' })
  for (const id of ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7']) await send(b, id)
  handleOf(b).finish('error'); handleOf(b).finish('completed'); handleOf(b).finish('error'); handleOf(b).finish('error')
  assert.equal(conductor.queue(b.id).paused, false, 'a success between failures resets the count')
  handleOf(b).finish('error')
  assert.deepEqual([sent(b), waiting(b)], [['b1', 'b2', 'b3', 'b4', 'b5'], ['b6', 'b7']])
  assert.deepEqual([conductor.queue(b.id).paused, conductor.queue(b.id).reason], [true, 'consecutive-errors'])
  await send(b, 'b8')
  assert.deepEqual(sent(b).length, 5, 'new input waits behind a held queue')
  const resumed = await conductor.resumeQueue(b.id)
  assert.deepEqual([resumed.paused, resumed.reason, sent(b).at(-1), waiting(b)], [false, null, 'b6', ['b7', 'b8']], 'an explicit resume sends the oldest waiting input')
  handleOf(b).finish('error')
  assert.deepEqual([conductor.queue(b.id).paused, sent(b).length], [true, 6], 'a resumed queue that fails again holds again')
  assert.equal((await conductor.resumeQueue(b.id)).paused, false)
  handleOf(b).finish('completed'); handleOf(b).finish('completed')
  assert.deepEqual([sent(b), waiting(b)], [['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8'], []])

  // Cancelling: a queued input is withdrawn and never sent; stopping the running turn ends it and holds what waits.
  const c = registry.create({ name: 'hx-test-取消' })
  for (const id of ['c1', 'c2', 'c3']) await send(c, id)
  const [c2] = conductor.queue(c.id).inputs
  assert.deepEqual(conductor.removeQueued(c.id, c2.id), { removed: true })
  assert.deepEqual(await conductor.interrupt(c.id), { interrupted: true })
  assert.deepEqual([handleOf(c).interrupts, conductor.queue(c.id).paused, conductor.queue(c.id).reason, waiting(c)], [1, true, 'stopped', ['c3']])
  assert.equal(registry.messages(c.canonicalSessionId).at(-1).content.kind, 'interrupted', 'the stopped turn is marked in the timeline')
  await settle()
  assert.deepEqual(sent(c), ['c1'], 'nothing goes after a stop by itself')
  assert.deepEqual(await conductor.interrupt(c.id), { interrupted: false }, 'stopping an idle partner does nothing')
  // A turn another plugin opened on the engine directly (a maintenance notice) is stopped like any other.
  handleOf(c).running = true
  assert.deepEqual(await conductor.interrupt(c.id), { interrupted: true }, 'a running engine turn the conductor did not dispatch is stopped too')
  assert.equal(handleOf(c).interrupts, 2)
  await conductor.resumeQueue(c.id)
  handleOf(c).finish()
  assert.deepEqual(sent(c), ['c1', 'c3'], 'the withdrawn input never reaches the engine')

  // Editing a queued input (with an image), deleting another and continuing.
  const d = registry.create({ name: 'hx-test-编辑' })
  for (const id of ['d1', 'd2', 'd3', 'd4']) await send(d, id)
  await conductor.interrupt(d.id)
  const [d2, d3] = conductor.queue(d.id).inputs
  conductor.holdQueued(d.id, d2.id)
  conductor.editQueued(d.id, d2.id, { text: 'd2 改过', images: [{ mediaType: 'image/png', data: PNG, name: 'p.png' }] })
  conductor.removeQueued(d.id, d3.id)
  await conductor.resumeQueue(d.id)
  await until(() => sent(d).length === 2, 'the edited input')
  const delivered = handleOf(d).sent.at(-1)
  assert.deepEqual([delivered.clientId, delivered.text, delivered.staged.images], ['d2', 'd2 改过', [{ staged: 'image/png', bytes: PNG.length }]])
  assert.equal(registry.findMessage(d.canonicalSessionId, 'd2').content.images.length, 1, 'the timeline keeps the edited image')
  handleOf(d).finish()
  assert.deepEqual([sent(d), waiting(d)], [['d1', 'd2', 'd4'], []], 'the deleted input is never sent')

  // Steering a queued input into the running turn: only that one goes, ahead of
  // the others. It waits in the queue, marked, until the model reads it, and is a message of the timeline from then on.
  const steering = partner => conductor.queue(partner.id).inputs.filter(input => input.steering).map(input => input.clientId)
  const queued = (partner, clientId) => conductor.queue(partner.id).inputs.find(input => input.clientId === clientId).id
  const users = partner => registry.messages(partner.canonicalSessionId).filter(row => row.role === 'user').map(row => [row.clientId, row.content.steer === true])
  const steers = scriptedEngine({ steer: true })
  steers.id = 'hx-steering'
  conductor.attachEngine(steers)
  const steerable = name => registry.create({ name, capabilities: { models: [{ engine: steers.id, provider: 'hx-source', model: 'hx-model-a' }] } })
  const live = partner => steers.handles.find(handle => handle.spec.partnerId === partner.id)
  assert.equal(conductor.queue(d.id).steerable, false)
  const s = steerable('hx-test-插话')
  for (const id of ['s1', 's2', 's3', 's4']) await send(s, id)
  assert.equal(conductor.queue(s.id).steerable, true)
  const s3 = queued(s, 's3')
  assert.deepEqual(await conductor.steerQueued(s.id, s3), { steering: true })
  assert.deepEqual([live(s).steered.map(input => input.clientId), waiting(s), steering(s), users(s)], [['s3'], ['s2', 's3', 's4'], ['s3'], [['s1', false]]])
  assert.deepEqual(await conductor.steerQueued(s.id, s3), { steering: true }, 'a second click sends nothing again')
  assert.equal(live(s).steered.length, 1)
  assert.throws(() => conductor.holdQueued(s.id, s3), { code: 'input-sent' })
  assert.throws(() => conductor.editQueued(s.id, s3, { text: '改' }), { code: 'input-sent' })
  assert.deepEqual(conductor.removeQueued(s.id, s3), { removed: false }, 'an input on its way is neither edited nor deleted')
  live(s).emit({ type: 'message', clientId: 'hx-said', role: 'assistant', content: { text: '先说这句' } })
  live(s).read()
  assert.deepEqual([waiting(s), steering(s), users(s)], [['s2', 's4'], [], [['s1', false], ['s3', true]]])
  assert.deepEqual([registry.messages(s.canonicalSessionId).at(-1).id, registry.messages(s.canonicalSessionId).at(-2).content.text], [s3, '先说这句'], 'it stands after what the model said before reading it')
  live(s).finish()
  assert.deepEqual([live(s).sent.map(input => input.clientId), waiting(s)], [['s1', 's2'], ['s4']], 'the others keep their order and a read input is not sent again')
  await assert.rejects(conductor.steerQueued(s.id, s3), { code: 'input-sent' })
  live(s).finish(); live(s).finish()

  // A turn that ends before it reads the input: completed, it goes next as usual; stopped, it stays and the queue holds.
  await send(s, 's5')
  await conductor.steer(s.id, { text: 's6', clientId: 's6' })
  assert.deepEqual([waiting(s), steering(s)], [['s6'], ['s6']], 'an input steered from the composer takes the same way')
  assert.deepEqual(await conductor.steer(s.id, { text: 's6', clientId: 's6' }), { clientId: 's6', duplicate: true })
  live(s).finish()
  assert.deepEqual([live(s).sent.at(-1).clientId, waiting(s), users(s).at(-1)], ['s6', [], ['s6', false]])
  await conductor.steer(s.id, { text: 's7', clientId: 's7' })
  await conductor.interrupt(s.id)
  await settle()
  assert.deepEqual([waiting(s), steering(s), conductor.queue(s.id).paused, live(s).sent.at(-1).clientId], [['s7'], [], true, 's6'], 'a stop loses no steered input')
  await assert.rejects(conductor.steerQueued(s.id, queued(s, 's7')), { code: 'steer-unavailable' })
  await conductor.resumeQueue(s.id)
  assert.equal(live(s).sent.at(-1).clientId, 's7')

  // Refused by the engine: back in its place, with the reason. Several at once, one with an image, arrive in the order they were steered.
  for (const id of ['s8', 's9']) await send(s, id)
  live(s).refusal = Error('正在压缩上下文')
  await assert.rejects(conductor.steerQueued(s.id, queued(s, 's8')), error => error.code === 'steer-refused' && error.message.includes('正在压缩上下文'))
  assert.deepEqual([waiting(s), steering(s)], [['s8', 's9'], []])
  live(s).refusal = null
  await conductor.send(s.id, { text: 's10', clientId: 's10', images: [{ mediaType: 'image/png', data: PNG }] })
  await Promise.all([conductor.steerQueued(s.id, queued(s, 's10')), conductor.steerQueued(s.id, queued(s, 's8'))])
  assert.deepEqual(live(s).steered.slice(-2).map(input => [input.clientId, input.staged?.images.length ?? 0]), [['s10', 1], ['s8', 0]])
  // One being edited is not steered.
  conductor.holdQueued(s.id, queued(s, 's9'))
  await assert.rejects(conductor.steerQueued(s.id, queued(s, 's9')), { code: 'input-held' })
  conductor.releaseQueued(s.id, queued(s, 's9'))
  // The turn ends while an image is still being staged: the input goes on as the next turn, not into a finished one.
  live(s).read()
  await conductor.send(s.id, { text: 's11', clientId: 's11', images: [{ mediaType: 'image/png', data: PNG }] })
  conductor.removeQueued(s.id, queued(s, 's9'))
  const stage = Promise.withResolvers()
  const { stage: staging } = steers
  steers.stage = images => stage.promise.then(() => staging(images))
  const late = conductor.steerQueued(s.id, queued(s, 's11'))
  await settle()
  live(s).finish()
  stage.resolve()
  assert.deepEqual(await late, { steering: false })
  await until(() => live(s).sent.at(-1).clientId === 's11', 'the input whose turn ended first')
  assert.ok(!live(s).steered.some(input => input.clientId === 's11'))
  assert.deepEqual(users(s).filter(([id]) => id === 's11'), [['s11', false]])
  live(s).finish()
  // An engine that takes no input into a running turn: it queues.
  handleOf(d).finish()
  await send(d, 'd5')
  await conductor.steer(d.id, { text: 'd6', clientId: 'd6' })
  assert.deepEqual(waiting(d), ['d6'])
  await assert.rejects(conductor.steerQueued(d.id, queued(d, 'd6')), { code: 'steer-unavailable' })
  handleOf(d).finish(); handleOf(d).finish()

  // A Host restart: inputs that were still waiting are kept, go nowhere by
  // themselves (nor when the session opens or another input arrives), and an
  // explicit resume sends them in order (KB-090). A queue that was empty is not held.
  const f = registry.create({ name: 'hx-test-重启' })
  for (const id of ['f1', 'f2', 'f3']) await send(f, id)
  assert.deepEqual([sent(f), waiting(f), conductor.queue(f.id).paused], [['f1'], ['f2', 'f3'], false])
  await conductor.close()
  registry.close()
  const before = engine.handles.length
  ;({ registry, conductor } = boot())
  assert.deepEqual([conductor.queue(f.id).paused, conductor.queue(f.id).reason, waiting(f)], [true, 'host-restart', ['f2', 'f3']])
  assert.deepEqual([conductor.queue(a.id).paused, conductor.queue(a.id).reason], [false, null], 'an empty queue is not held')
  await conductor.open(f.id)
  const restarted = engine.handles.slice(before).find(handle => handle.spec.partnerId === f.id)
  await send(f, 'f4')
  await settle()
  assert.deepEqual([restarted.sent, waiting(f)], [[], ['f2', 'f3', 'f4']], 'neither opening the session nor a new input sends what waited')
  assert.equal((await conductor.resumeQueue(f.id)).paused, false)
  restarted.finish(); restarted.finish()
  assert.deepEqual(restarted.sent.map(input => input.clientId), ['f2', 'f3', 'f4'])
  await conductor.close()
  registry.close()
  console.log('partner queue passed: a failed turn lets exactly the next input go, three failures in a row hold the queue (a success resets the count, a resumed queue that fails again holds again), a withdrawn input is never sent and a stop holds what waits, a queued input edited with an image and another deleted before continuing, a queued input steered into the running turn (read once and in order, refused, stopped, outrun by the turn’s end, being edited, with an image, on an engine that cannot), and a Host restart keeping waiting inputs held until an explicit resume')
} finally { isolation.remove() }
