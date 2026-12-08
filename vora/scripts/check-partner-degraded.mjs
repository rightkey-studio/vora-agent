import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createCheckEnvironment } from './isolated-environment.mjs'

// A DSH without an interface the partner engine calls (partners-plan §10.3):
// the partner runtime still opens every partner's store, the DSH engine is off
// and says which interface is missing, input is refused instead of queued,
// assistantMain reports the engine as unavailable, and the engine joins once
// the interface is there and leaves when it goes. A real Web Host with a model
// stub; the missing service is withheld from the runtime by Cordis isolation.
const script = fileURLToPath(import.meta.url)

if (process.argv[2] === 'host') await host()
else {
  const { DSH_ENGINE_INTERFACES, missingDshInterfaces, dshUnavailableMessage } = await import('../packages/dsh-assistant/dsh/partner-engine.js')
  // The contract read from service lookups: a missing service by name, a missing method as service.method.
  // `a|b` takes either: the first name here, the second on the Web line below.
  const complete = Object.fromEntries(Object.entries(DSH_ENGINE_INTERFACES).map(([name, methods]) => [name, Object.fromEntries(methods.map(method => [method.split('|')[0], () => {}]))]))
  assert.deepEqual(missingDshInterfaces(name => complete[name]), [])
  const web = { ...complete, agentPresets: { mount() {}, resolve() {}, list() {}, standingKeyFor() {} } }
  assert.deepEqual(missingDshInterfaces(name => web[name]), [])
  const neither = { ...complete, agentPresets: { mount() {}, resolve() {}, list() {} } }
  assert.deepEqual(missingDshInterfaces(name => neither[name]), ['agentPresets.acquireScope|standingKeyFor'])
  const { sessionProjections: _withheld, ...withoutService } = complete
  assert.deepEqual(missingDshInterfaces(name => withoutService[name]), ['sessionProjections'])
  const renamed = { ...complete, agents: { create() {}, get() {}, currentInitiator() {}, resumeSession() {} }, loader: { ...complete.loader, unwrapExports: 'not a function' } }
  assert.deepEqual(missingDshInterfaces(name => renamed[name]), ['agents.resume', 'loader.unwrapExports'])
  assert.match(dshUnavailableMessage(['agents.resume', 'loader.unwrapExports']), /^DSH 引擎不可用：当前 DSH 缺少伙伴需要的接口（agents\.resume、loader\.unwrapExports）/)
  assert.match(dshUnavailableMessage([]), /^DSH 引擎没有启动/)

  const isolation = createCheckEnvironment('check-partner-degraded')
  try {
    const child = spawnSync(process.execPath, [script, 'host'], { stdio: 'inherit', env: process.env, timeout: 300_000 })
    assert.equal(child.status, 0, 'host phase failed')
    console.log('partner degraded passed: the engine contract names missing services and methods; on a Host without sessionProjections the partner store, timeline and summaries stay, the DSH engine is off with the missing interface named, sends and assistantMain are refused with nothing queued, the model route still answers; the engine joins when the service is provided, answers a turn, and leaves when it is withdrawn, the timeline kept')
  } finally { isolation.remove() }
}

async function host() {
  const { startPartnerHost, withheldScope } = await import('./partner-host.mjs')
  const { createPartnerRpc } = await import('../packages/dsh-assistant/dsh/partner-rpc.js')
  const { missingDshInterfaces } = await import('../packages/dsh-assistant/dsh/partner-engine.js')
  const runtime = await startPartnerHost({ withhold: ['sessionProjections'] })
  const { ctx, registry, conductor, feed, settings } = runtime
  try {
    // This DSH has every interface; the runtime alone is kept from one.
    assert.deepEqual(missingDshInterfaces(name => ctx.get(name)), [])
    const partners = () => ctx.get('assistantPartners')
    assert.equal(partners().dsh, null, 'no DSH engine without sessionProjections')
    const eva = registry.getDefault()
    assert.equal(eva?.name, 'Eva', 'the store opens and gets its default partner')
    const partner = registry.create({ name: 'hx-test-降级' })
    registry.appendMessage(partner.canonicalSessionId ?? registry.restoreCanonical(partner.id).session.id, { role: 'user', content: { text: 'hx-降级前的一句' }, source: 'user' })
    const sessionId = registry.get(partner.id).canonicalSessionId
    const status = conductor.engineStatus(partner.id)
    assert.equal(status.available, false)
    assert.equal(status.id, 'dsh')
    assert.match(status.message, /DSH 引擎不可用：当前 DSH 缺少伙伴需要的接口（sessionProjections）/)

    // The chat reads the store as before and shows why the engine is off.
    const rpc = createPartnerRpc({ registry, conductor, feed, settings })
    const list = await rpc('partners/list', {})
    assert.ok(list.partners.some(row => row.id === partner.id && row.engine.available === false && row.engine.message === status.message))
    const chat = await rpc('partners/chat', { partnerId: partner.id })
    assert.deepEqual(chat.messages.map(row => row.content.text), ['hx-降级前的一句'])
    assert.equal(chat.partner.engine.available, false)
    await assert.rejects(rpc('partners/send', { partnerId: partner.id, clientId: 'hx-off', text: '现在发' }), error => error.code === 'engine-unavailable' && error.message === status.message)
    assert.deepEqual(registry.queue(sessionId).inputs, [], 'a refused input is not queued')
    await assert.rejects(rpc('partners/queue/resume', { partnerId: partner.id }), error => error.code === 'engine-unavailable')

    // Other plugins see Eva's engine as unavailable; her model route needs no engine.
    const main = ctx.get('assistantMain')
    await assert.rejects(main.resolveExisting(), error => error.code === 'engine-unavailable' && /sessionProjections/.test(error.message))
    const withdraw = main.provideCapabilities('hx-产品', { tools: [] })
    assert.equal(typeof withdraw, 'function', 'products still give Eva their capabilities while her engine is off')
    withdraw()
    assert.deepEqual(main.modelRoute(), { provider: 'hx-stub', model: 'hx-stub-model' })

    // The interface arrives (an official plugin started late): the engine joins and runs a turn.
    const provider = withheldScope(ctx, 'sessionProjections').plugin({ apply(scope) { scope.provide('sessionProjections', ctx.get('sessionProjections')) } })
    await provider
    await runtime.waitFor(() => partners().dsh !== null, 'the engine to join')
    assert.deepEqual(conductor.engineStatus(partner.id), { id: 'dsh', available: true })
    const ended = runtime.nextEvent(partner.id, event => event.type === 'turn-end')
    await conductor.send(partner.id, { text: 'hx-接口回来了' })
    assert.equal((await ended).outcome, 'completed')
    assert.ok(registry.session(sessionId).engineSessionId, 'the canonical session got its DSH handle')
    const roles = () => registry.messages(sessionId).map(row => row.role)
    assert.deepEqual(roles().filter(role => role === 'user' || role === 'assistant'), ['user', 'user', 'assistant'])

    // The interface is withdrawn again: the engine leaves, its session ends, the timeline stays.
    const nativeId = registry.session(sessionId).engineSessionId
    await provider.dispose()
    await runtime.waitFor(() => partners().dsh === null, 'the engine to leave')
    assert.equal(conductor.liveOf(partner.id), null, 'the live session ended with the engine')
    assert.equal(ctx.get('agents').get(nativeId), undefined, 'its DSH Agent is closed')
    assert.equal(conductor.engineStatus(partner.id).available, false)
    assert.equal(registry.session(sessionId).engineSessionId, nativeId, 'the handle is kept for when the engine is back')
    assert.deepEqual(roles().filter(role => role === 'user' || role === 'assistant'), ['user', 'user', 'assistant'])
    await assert.rejects(conductor.send(partner.id, { text: '又没了' }), error => error.code === 'engine-unavailable')
  } catch (error) {
    console.error('partner degraded host phase failed:', error)
    process.exitCode = 1
  }
  await runtime.stop(process.exitCode ?? 0)
}
