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
  const { PartnerRegistry } = await import('../packages/dsh-assistant/core/partners/registry.js')
  const { PartnerConductor } = await import('../packages/dsh-assistant/core/engine/conductor.js')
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
  console.log('partner queue passed: a failed turn lets exactly the next input go, three failures in a row hold the queue (a success resets the count, a resumed queue that fails again holds again), a withdrawn input is never sent and a stop holds what waits, a queued input edited with an image and another deleted before continuing, and a Host restart keeping waiting inputs held until an explicit resume')
} finally { isolation.remove() }
