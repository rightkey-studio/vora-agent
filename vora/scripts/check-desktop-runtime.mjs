import assert from 'node:assert/strict'
import fs from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { startFixture, pluginNames } from './desktop/fixture.mjs'
import { desktopRuntimeOf, desktopVersion } from './desktop/runtime.mjs'
import { STUB_MODEL, STUB_PROVIDER, createPartnerModelStub } from './partner-model-stub.mjs'
import { DesktopVision } from '../packages/dsh-agent-desktop/dsh/vision.js'
import { queueFiles, queueManifest } from './patch-dsh-queue.mjs'

// The plugins on an official Desktop runtime without patches: every plugin
// active, the partner engine on DSH's interfaces, the page and the partner
// chat served by the Host with a partner turn answered end to end (model
// stub), Eva's main task with product and desktop tools and her queue.
//   check-desktop-runtime.mjs <App.app>          the verified release only
//   check-desktop-runtime.mjs <App.app> --gate   whatever release the application ships (scripts/upgrade-gate.mjs)
//   ... --withhold <service>                     the Assistant's Loader entry does not see that Host service
const [app, ...flags] = process.argv.slice(2)
const gate = flags.includes('--gate')
const withheld = flags.includes('--withhold') ? flags[flags.indexOf('--withhold') + 1] : null
if (flags.includes('--withhold') && !/^[A-Za-z][\w.-]*$/.test(withheld ?? '')) throw Error('--withhold names one Host service')
const shipped = desktopRuntimeOf(app).version
const home = await mkdtemp(join(tmpdir(), 'dsh-desktop-check-'))
// Every model request of the partner turn goes to the stub; no provider is configured.
fs.writeFileSync(join(home, 'settings.yaml'), `agent-default-model:\n  provider: ${STUB_PROVIDER}\n  model: ${STUB_MODEL}\n`)
const application = await startFixture(app, home, 19389, {
  ...(gate ? { version: null } : {}),
  ...(withheld ? { entries: [{ id: 'dsh-assistant', isolate: { [withheld]: true } }] } : {}),
})
try {
  const ctx = application.ctx
  // Zero patches: every official package the Host loaded comes from the signed application archive.
  assert.equal(fs.existsSync(join(application.profile, 'runtime-overrides')), false, 'the profile has no runtime-overrides')
  const requireProfile = createRequire(join(application.profile, 'package.json'))
  for (const name of ['@deepseek-ai/dsh-agent-loop', '@deepseek-ai/dsh-api-session-controller', '@deepseek-ai/dsh-client-ui-chat', '@deepseek-ai/dsh-client-ui-conversation', '@deepseek-ai/dsh-client-ui-user-questions', '@deepseek-ai/dsh-session-format-v3-to-v4', '@deepseek-ai/dsh-session-persistence-jsonl', '@deepseek-ai/dsh-session-format-catalog']) {
    let resolved
    try { resolved = fs.realpathSync(requireProfile.resolve(name)) } catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error }
    if (resolved !== undefined) assert.ok(resolved.startsWith(application.runtime + '/'), `${name} resolves inside the application, not ${resolved}`)
  }
  // The source patch D-091 keeps is not applied, and still matches the package this application ships.
  // It is written for the verified release only; a new one says so instead (the upgrade gate reports it).
  let queuePatchNote
  try {
    const [queuePatch] = queueFiles(join(application.runtime, 'node_modules/@deepseek-ai/dsh-agent-loop'), queueManifest(shipped))
    assert.notEqual(queuePatch.source, queuePatch.output, 'the application ships the official dsh-agent-loop')
    queuePatchNote = 'the kept queue patch unapplied and matching the shipped dsh-agent-loop'
  } catch (error) {
    if (shipped === desktopVersion) throw error
    queuePatchNote = `the optional queue patch does not fit DSH ${shipped} (${error.message})`
  }
  const entries = (await ctx.pluginInventory.list()).entries
  const inactive = pluginNames.filter(name => !entries.some(row => row.moduleName === name && row.fiberPhase === 'active'))
  assert.deepEqual(inactive, [], `every plugin is active on DSH ${shipped}`)
  // The partner engine runs on the DSH interfaces it calls (partner-engine.js DSH_ENGINE_INTERFACES).
  const partners = ctx.get('assistantPartners')
  const engine = partners.conductor.engineStatus(partners.registry.getDefault().id)
  assert.ok(engine.available && partners.dsh, `the partner engine runs on DSH ${shipped}: ${engine.message ?? ''}`)
  assert.ok(entries.some(row => row.moduleName === '@dsh-plugins/dsh-remote' && row.fiberPhase === 'active'))
  // Desktop hands its window exactly this table, for its own browser Peer, once the Host is ready; the Vora entry stage must be in it.
  assert.ok(ctx.webServer.collectIndexInjections(ctx.connection.browserPeer).some(row => row.kind === 'html' && row.html.includes('id="vora-gate-boot"')), 'Desktop boot injections must carry the Vora entry stage')
  const origin = 'http://127.0.0.1:19389'
  const admission = await fetch(ctx.connection.authenticatedUrl(origin + '/'), { redirect: 'manual' })
  const cookie = admission.headers.get('set-cookie')?.split(';')[0]
  assert.ok(cookie, 'Desktop fixture must admit its own browser')
  const contentResponse = await fetch(origin + '/dsh-content/social/status', { method: 'POST', headers: { 'content-type': 'application/json', origin, cookie },
    body: JSON.stringify({ type: 'client-request', rpcId: 'desktop-content-check', method: 'social/status', payload: {} }) })
  assert.equal(contentResponse.status, 200, 'the Loader-mounted content RPC must be registered')
  const contentStatus = (await contentResponse.json()).result
  assert.equal(contentStatus.ok, true)
  assert.ok(contentStatus.value.every(row => row.state === 'disconnected' && row.auth === null))
  // Opening the app: the page, then a partner's chat over the Host's own RPC, and one turn answered.
  const page = await fetch(origin + '/', { headers: { cookie } })
  assert.equal(page.status, 200, 'the Host serves the page')
  assert.match(page.headers.get('content-type') ?? '', /text\/html/)
  const partnerRpc = async (method, payload) => {
    const response = await fetch(origin + '/dsh-assistant/' + method, { method: 'POST', headers: { 'content-type': 'application/json', origin, cookie },
      body: JSON.stringify({ type: 'client-request', rpcId: 'desktop-partner-check', method, payload }) })
    assert.equal(response.status, 200, `${method} is served`)
    const { result } = await response.json()
    assert.equal(result.ok, true, `${method}: ${result.error?.message}`)
    return result.value
  }
  const { LlmAdapter } = await import(pathToFileURL(createRequire(join(application.runtime, 'node_modules/@deepseek-ai/dsh/package.json')).resolve('@deepseek-ai/dsh-llm')))
  const stub = createPartnerModelStub(LlmAdapter)
  await ctx.plugin({ inject: ['llm'], apply(scope) { scope.llm.registerAdapter([STUB_PROVIDER], stub.adapter) } })
  // The configured default model resolves once its adapter is registered.
  for (const started = Date.now(); ctx.get('agentDefaultModel').currentSelection()?.provider !== STUB_PROVIDER; await new Promise(resolve => setTimeout(resolve, 20)))
    assert.ok(Date.now() - started < 10_000, `the default model is the stub: ${JSON.stringify(ctx.get('agentDefaultModel').currentSelection())}`)
  const tester = partners.registry.create({ name: 'hx-test-门禁' })
  assert.ok((await partnerRpc('partners/list', {})).partners.some(row => row.id === tester.id && row.engine.available))
  await partnerRpc('partners/send', { partnerId: tester.id, clientId: 'desktop-partner-turn', text: 'hx 门禁的一轮' })
  let rows = []
  for (const started = Date.now(); !rows.some(row => row.role === 'assistant' || row.role === 'error') && Date.now() - started < 30_000; await new Promise(resolve => setTimeout(resolve, 50)))
    rows = (await partnerRpc('partners/chat', { partnerId: tester.id })).messages
  assert.match(rows.find(row => row.role === 'assistant')?.content.text ?? '', /hx 门禁的一轮/, `the stub answered the partner through the DSH engine: ${JSON.stringify(rows.map(row => [row.role, row.content]))}`)
  // The capability page lists the shared skills through Desktop's preset scope lease.
  assert.ok(Array.isArray((await partnerRpc('partners/skills', { partnerId: tester.id })).skills), 'the partner skills are listed on Desktop')
  const permissionRpc = async (method, payload, requestOrigin = origin) => {
    const response = await fetch(origin + '/dsh-agent-desktop-permissions/' + method, { method: 'POST', headers: { 'content-type': 'application/json', origin: requestOrigin, cookie },
      body: JSON.stringify({ type: 'client-request', rpcId: 'desktop-permission-check', method, payload }) })
    if (response.status !== 200) return { status: response.status }
    return (await response.json()).result
  }
  const desktopPermissions = await permissionRpc('state', {})
  assert.equal(desktopPermissions.ok, true); assert.equal(desktopPermissions.value.visible, false)
  assert.equal(desktopPermissions.value.permissions, null, 'startup must not request or inspect permissions')
  assert.equal((await permissionRpc('request', { kind: 'microphone' })).ok, false)
  assert.equal((await permissionRpc('request', { kind: 'accessibility' }, 'https://evil.invalid')).status, 403)
  // The main assistant is Eva's canonical session (assistantMain), on the base work mode.
  const assistantMain = ctx.get('assistantMain')
  const main = await assistantMain.resolveExisting(), agent = main.agent
  for (const old of ['music_status', 'music_play', 'douyin_open', 'douyin_status', 'dsh_plugins_read_image']) assert.equal(ctx.tools.get(old, agent), undefined)
  const desktopTool = ctx.tools.get('agent_desktop', agent), desktopHelp = ctx.tools.get('agent_desktop_help', agent)
  assert.ok(desktopTool); assert.ok(desktopHelp)
  assert.ok(ctx.tools.get('agent_desktop_authorize', agent)); assert.ok(ctx.tools.get('agent_desktop_look', agent))
  assert.ok(ctx.tools.get('read_image', agent), 'official native image reading survives removal of Vision')
  assert.equal(ctx.get('imageInputAdapter', false), undefined)
  const exec = { agent, signal: new AbortController().signal }
  const preparedVision = await new DesktopVision(ctx).resolve(agent, exec.signal)
  assert.ok(preparedVision.call.inputModalities.includes('image'))
  assert.deepEqual(preparedVision.provider, { provider: preparedVision.call.config.provider, model: preparedVision.call.config.model })
  const nativeVersion = await desktopTool.execute({ command: 'version' }, exec)
  assert.equal(nativeVersion.data.results[0].data.version, '0.9.4')
  const nativeHelp = await desktopHelp.execute({ topic: 'observation' }, exec)
  assert.ok(nativeHelp.content.length > 100)
  const windows = await desktopTool.execute({ command: 'list-windows', args: {} }, exec)
  const windowList = windows.data?.results?.[0] ?? windows
  if (windowList.error?.code === 'PERM_DENIED') {
    const guide = await permissionRpc('state', {})
    assert.equal(guide.value.visible, true); assert.deepEqual(guide.value.required, ['accessibility'])
  } else {
    assert.equal(windowList.ok, true, windowList.error?.code)
    const window = windowList.data.filter(item => item.app_name === 'DeepSeek Harness').toSorted((a, b) => b.bounds.width * b.bounds.height - a.bounds.width * a.bounds.height)[0]
    assert.ok(window, 'native Desktop acceptance requires an open application window')
    const snapshot = await desktopTool.execute({ command: 'snapshot', args: { window_id: window.id } }, exec)
    const entry = snapshot.data?.results?.[0] ?? snapshot
    if (entry.error?.code === 'PERM_DENIED') {
      const guide = await permissionRpc('state', {})
      assert.equal(guide.value.visible, true); assert.deepEqual(guide.value.required, ['accessibility'])
    } else if (!entry.ok) {
      assert.equal(typeof entry.error?.code, 'string')
      assert.equal(typeof entry.error?.disposition?.delivery, 'string')
      assert.equal((await permissionRpc('state', {})).value.visible, false, 'unsupported AX observations must not masquerade as missing permissions')
      console.log('Native Desktop observation boundary: ' + entry.error.code + ' / ' + entry.error.disposition.delivery)
    } else assert.ok(entry.data)
  }
  assert.equal(agent.session.header.version, 4)
  assert.equal((await assistantMain.resolveExisting()).sessionId, main.sessionId)
  assert.equal(ctx.sessionProjections.stateOf(agent.session, 'agentPreset'), 'standard')
  assert.ok(!agent.session.snapshotEvents().some(event => event.type === 'agent/error'))
  // Eva's queue on the official agent loop: an input sent while a turn runs
  // waits in her queue, not in the Agent's inbox; a stop holds it and an
  // explicit resume sends it.
  const { registry, conductor } = ctx.get('assistantPartners')
  const eva = registry.getDefault()
  const executed = []
  agent.step = async decision => {
    for (const row of decision.messages) { agent.session.append('user/message', row, { surfaceOp: 'append' }); if (row.source.kind === 'user') executed.push(row.id) }
    if (executed.at(-1) === 'hold') await new Promise((_resolve, reject) => { agent.phase.abort.signal.addEventListener('abort', () => reject(agent.phase.abort.signal.reason), { once: true }) })
    return { kind: 'completed' }
  }
  const send = clientId => conductor.send(eva.id, { clientId, text: clientId })
  await send('hold')
  while (!executed.includes('hold')) await new Promise(resolve => setTimeout(resolve, 1))
  await send('next')
  assert.deepEqual(conductor.queue(eva.id).inputs.map(input => input.clientId), ['next'])
  assert.equal(agent.inbox.hasPending, false, 'queued work waits with Eva, not in the official inbox')
  assert.deepEqual(await conductor.interrupt(eva.id), { interrupted: true })
  await agent.whenIdle()
  assert.deepEqual([executed, conductor.queue(eva.id).paused, conductor.queue(eva.id).reason], [['hold'], true, 'stopped'])
  await conductor.resumeQueue(eva.id)
  while (!executed.includes('next')) await new Promise(resolve => setTimeout(resolve, 1))
  await agent.whenIdle()
  assert.deepEqual(executed, ['hold', 'next'])
  assert.deepEqual(conductor.queue(eva.id).inputs, [])
  console.log(`Desktop ${shipped} without patches: no runtime-overrides (${queuePatchNote}), all configured plugins active, the partner engine on DSH's interfaces, the page and a partner's chat served with a turn answered, Eva's canonical session on the base work mode, product and desktop tools, and her queue holding an input across a stop until resumed passed`)
} finally { await application.shutdown.shutdown(0); fs.rmSync(home, { recursive: true, force: true }) }
