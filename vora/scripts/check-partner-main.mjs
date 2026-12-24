import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCheckEnvironment } from './isolated-environment.mjs'

// What Vora's main task holds for the built-in Apps (apps/host/app-capabilities.mjs):
// every step of hers and of other partners carries the clock, in the zone of
// the browser the input was typed in; an App's tools run only in a running turn
// of a partner that has the App on, a turn sent from an App page included; the main
// rules (main.rules) reach Vora's canonical session only and none of them is
// about voice (A-123); Apps take her model without opening her session. A real
// Web Host with a model stub and the shipped workbench App.
const script = fileURLToPath(import.meta.url)

if (process.argv[2] === 'host') await host()
else {
  const isolation = createCheckEnvironment('check-partner-main')
  try {
    const child = spawnSync(process.execPath, [script, 'host'], { stdio: 'inherit', env: process.env, timeout: 300_000 })
    assert.equal(child.status, 0, 'host phase failed')
    console.log('partner main passed: Vora\'s canonical session runs on a DSH Agent and a rebuild gives her a new one, tools following; the handoff in her first turn, each delivered input one message event; one clock reading on every step of Vora and another partner, in the browser zone the App page sends (invalid zones refused) and in the Host zone with the ask-to-clarify policy for an input without one; workbench tools for every partner whose App is on, in its own running turn only, refused once switched off, for a project session and an idle partner; main.rules in Vora\'s requests only, none about voice, user rewrites on the next request; her model route while paused; the context preview of her session with the clock as read-only runtime context and her last reading, and its usage')
  } finally { isolation.remove() }
}

async function host() {
  const { startPartnerHost, callChunks, textChunks, flat, clockReadings, dateIn, STUB_PROVIDER, STUB_MODEL } = await import('./partner-host.mjs')
  const { createWorkbenchApp } = await import('../packages/app-workbench/index.mjs')
  const { createPartnerRpc } = await import('../packages/partners/partner-rpc.js')
  const { readAssistantRules } = await import('../packages/partners/context.js')
  const root = join(process.env.DSH_HOME, '..')
  const project = join(root, 'project')
  fs.mkdirSync(project, { recursive: true })
  const runtime = await startPartnerHost({ workingDirectory: root })
  const { ctx, registry, conductor, scripts, steps, requests, capabilities } = runtime
  const workbench = createWorkbenchApp({ pluginsRoot: process.env.DSH_PLUGINS_HOME, capabilities })
  try {
    const eva = registry.getDefault()
    assert.equal(eva.name, 'Vora', 'the runtime gives a store without one its default partner')
    const evaHome = registry.home(eva.id)
    registry.user.update({ about: 'hx-用户资料：喜欢猫。' })
    // A conversation from before the partner system: Vora's first native session is built with a handoff.
    registry.appendMessage(eva.canonicalSessionId, { role: 'user', content: { text: 'hx-迁移前的问题' }, source: 'user' })
    registry.appendMessage(eva.canonicalSessionId, { role: 'assistant', content: { text: 'hx-迁移前的回答' }, source: 'dsh' })
    const other = registry.create({ name: 'hx-test-其他伙伴' })

    await conductor.open(eva.id)
    const evaAgent = () => ctx.agents.get(registry.session(eva.canonicalSessionId).engineSessionId)
    const binding = { agent: evaAgent(), sessionId: evaAgent().id }
    const handoff = registry.pendingHandoff(eva.canonicalSessionId).content.handoff

    // Vora's first turn carries the handoff her first native session owed. An
    // input that brings no browser zone reads the clock in the Host's zone and
    // tells her to ask (KB-226), as the Main's did. Every user row reaches the
    // chat's subscribers once: the engine does not translate back what the
    // queue handed it.
    const userRowEvents = []
    const stopCounting = conductor.subscribe(eva.id, event => { if (event.type === 'message' && event.message.role === 'user') userRowEvents.push(event.message.clientId) })
    scripts.set('Vora', [() => textChunks('hx-第一轮回答')])
    const firstTurn = runtime.nextEvent(eva.id, event => event.type === 'turn-end')
    await conductor.send(eva.id, { clientId: 'hx-first-turn', text: 'hx-第一轮问题' })
    assert.equal((await firstTurn).outcome, 'completed')
    stopCounting()
    assert.deepEqual(userRowEvents, ['hx-first-turn'], 'the delivered input is one message event, not translated again from the Agent')
    const firstStep = steps.find(step => step.agentId === binding.sessionId)
    assert.ok(firstStep.messages.map(flat).includes(handoff), 'the first turn carries the handoff the rebuild owed')
    assert.equal(registry.pendingHandoff(eva.canonicalSessionId), null, 'the first turn settled the handoff')
    const hostZone = new Intl.DateTimeFormat().resolvedOptions().timeZone
    const [firstReading, ...extraReadings] = clockReadings(firstStep.messages)
    assert.equal(extraReadings.length, 0, 'one reading on the step')
    assert.match(firstReading, new RegExp(`^Time sampled while preparing turn 1, step 1: (?:${dateIn(hostZone)}|${dateIn(hostZone, Date.now() - 120_000)})T.*\\[${hostZone.replace('+', '\\+')}\\]\\nBrowser time zone for this request: unavailable\\. Ask the user`))
    // Product tools: every partner has them until its App is switched off; a project session never does.
    const TOOLS = ['organizer_list_definitions']
    for (const name of TOOLS) assert.ok(ctx.tools.get(name, binding.agent), `${name} is registered for Vora`)
    const otherTurn = runtime.nextEvent(other.id, event => event.type === 'turn-end')
    scripts.set('hx-test-其他伙伴', [() => callChunks('hx-other-call', 'organizer_list_definitions', {}), () => textChunks('hx-其他伙伴说完了')])
    await conductor.send(other.id, { text: 'hx-看看工作台' })
    await otherTurn
    const otherAgent = ctx.agents.get(registry.session(other.canonicalSessionId).engineSessionId)
    for (const name of TOOLS) assert.ok(ctx.tools.get(name, otherAgent), `${name} is offered to another partner`)
    const otherResults = () => registry.messages(other.canonicalSessionId).filter(row => row.role === 'tool_result').map(row => row.content.isError)
    assert.deepEqual(otherResults(), [false], 'another partner uses a workbench tool in its own turn')
    const held = ctx.tools.get(TOOLS[0], otherAgent)
    runtime.partners.settings.setApps(other.id, ['workbench'], false)
    for (const name of TOOLS) assert.equal(ctx.tools.get(name, otherAgent), undefined, `${name} leaves the live session of a partner whose App is switched off`)
    await assert.rejects(Promise.resolve().then(() => held.execute({}, { agent: otherAgent, signal: new AbortController().signal, callId: 'hx-held' })), /没有为你开启「任务」/)
    for (const name of TOOLS) assert.ok(ctx.tools.get(name, binding.agent), 'Vora keeps hers')
    runtime.partners.settings.setApps(other.id, ['workbench'], true)
    assert.deepEqual(steps.filter(step => step.agentId === otherAgent.id).map(step => clockReadings(step.messages).length), [1, 1], 'another partner reads the clock on every step too')
    const created = await ctx.sessionController.create({ cwd: project, agentPreset: 'standard' })
    const projectAgent = ctx.agents.get(created.sessionId)
    for (const name of TOOLS) assert.equal(ctx.tools.get(name, projectAgent), undefined, `${name} is not offered to a project session`)
    const exec = agent => ({ agent, signal: new AbortController().signal, callId: 'hx-direct' })
    for (const name of TOOLS) {
      const definition = ctx.tools.get(name, binding.agent)
      const args = {}
      await assert.rejects(Promise.resolve().then(() => definition.execute(args, exec(binding.agent))), /正在进行的这一轮/, `${name} is refused outside a running turn of Vora`)
      await assert.rejects(Promise.resolve().then(() => definition.execute(args, exec(otherAgent))), /正在进行的这一轮/, `${name} is refused for another partner's Agent`)
      await assert.rejects(Promise.resolve().then(() => definition.execute(args, exec(projectAgent))), /正在进行的这一轮/, `${name} is refused for a project session`)
    }
    // A product that arrives while her Agent runs joins it in place, and leaves it when withdrawn.
    const withdrawLate = capabilities.provideCapabilities('hx-晚到的产品', { tools: [{ name: 'hx_late_tool', description: '晚到的工具', parameters: { type: 'object', properties: {}, additionalProperties: false }, execute: () => ({ ok: true }) }] })
    assert.ok(ctx.tools.get('hx_late_tool', binding.agent), 'a late product tool is mounted on Vora\'s live Agent')
    assert.ok(ctx.tools.get('hx_late_tool', otherAgent), 'and on every other partner\'s')
    withdrawLate()
    assert.equal(ctx.tools.get('hx_late_tool', binding.agent), undefined, 'a withdrawn product tool leaves her Agent')
    assert.ok(ctx.tools.get('organizer_list_definitions', binding.agent), 'the other products stay')
    // Inside a running turn of Vora the same tools answer.
    scripts.set('Vora', [() => callChunks('hx-eva-1', 'organizer_list_definitions', {}), () => textChunks('hx-看完了')])
    const evaTurn = runtime.nextEvent(eva.id, event => event.type === 'turn-end')
    await conductor.send(eva.id, { text: 'hx-看看工作台' })
    assert.equal((await evaTurn).outcome, 'completed')
    const results = registry.messages(eva.canonicalSessionId).filter(row => row.role === 'tool_result' && row.toolUseId === 'hx-eva-1')
    assert.deepEqual(results.map(row => row.content.isError), [false], 'Vora\'s running turn uses the workbench tools')

    // The product page's companion is Vora's chat: it sends through the partner RPC, and the turn it opens uses the product tools.
    const partnerRpc = createPartnerRpc(runtime.partners)
    scripts.set('Vora', [() => callChunks('hx-eva-2', 'organizer_list_definitions', {}), () => textChunks('hx-小窗里看完了')])
    const companionTurn = runtime.nextEvent(eva.id, event => event.type === 'turn-end')
    await partnerRpc('partners/send', { chatId: eva.id, clientId: 'hx-companion-1', text: 'hx-小窗：看看工作台', timeZone: 'America/New_York' })
    assert.equal((await companionTurn).outcome, 'completed')
    // Both steps of the companion's turn read the clock in the browser's zone.
    const companionReadings = steps.filter(step => step.agentId === binding.sessionId).slice(-2).map(step => clockReadings(step.messages))
    assert.deepEqual(companionReadings.map(readings => readings.length), [1, 1])
    companionReadings.forEach(([text], index) => assert.match(text, new RegExp(`step ${index + 1}: (?:${dateIn('America/New_York')}|${dateIn('America/New_York', Date.now() - 120_000)})T.*-0[45]:00\\[America/New_York\\]\\nBrowser time zone for this request: America/New_York\\. Interpret`)))
    await assert.rejects(partnerRpc('partners/send', { chatId: eva.id, clientId: 'hx-companion-2', text: 'hx-时区不对', timeZone: 'Mars/Olympus' }), error => error.code === 'invalid-time-zone')
    assert.equal(registry.messages(eva.canonicalSessionId).some(row => row.content.text === 'hx-时区不对'), false, 'a refused zone sends nothing')
    const companionRows = registry.messages(eva.canonicalSessionId)
    assert.ok(companionRows.some(row => row.role === 'user' && row.content.text === 'hx-小窗：看看工作台'), 'the companion message is in Vora\'s timeline')
    assert.deepEqual(companionRows.filter(row => row.role === 'tool_result' && row.toolUseId === 'hx-eva-2').map(row => row.content.isError), [false], 'the companion\'s turn uses the workbench tools')

    // The Main's rules are Vora's main task's: in her requests, in no other partner's.
    const mainRules = readAssistantRules().filter(row => row.slot === 'main.rules')
    assert.deepEqual(mainRules.map(row => row.key), ['agentRules', 'recordDestination'])
    assert.doesNotMatch(readAssistantRules().map(row => row.text).join('\n'), /语音|通话|Call/, 'no rule Vora or another partner reads is about the voice assistant (A-123)')
    const evaSystem = requests.findLast(record => record.partner === 'Vora').system
    const otherSystem = requests.findLast(record => record.partner === 'hx-test-其他伙伴').system
    for (const row of mainRules) {
      assert.ok(evaSystem.includes(row.text), `${row.key} reaches Vora's canonical session`)
      assert.ok(!otherSystem.includes(row.text), `${row.key} stays out of another partner's session`)
    }
    // A rule the user rewrote reaches her as rewritten, the next request already.
    fs.writeFileSync(join(process.env.DSH_PLUGINS_HOME, 'config.json'), JSON.stringify({ assistant: { agentRules: 'hx-用户改写的通用任务规则' } }))
    const overridden = runtime.nextEvent(eva.id, event => event.type === 'turn-end')
    await conductor.send(eva.id, { text: 'hx-规则改了吗' })
    await overridden
    const overriddenSystem = requests.findLast(record => record.partner === 'Vora').system
    assert.ok(overriddenSystem.includes('hx-用户改写的通用任务规则') && !overriddenSystem.includes(mainRules[0].text))
    fs.rmSync(join(process.env.DSH_PLUGINS_HOME, 'config.json'))

    // Her model for plugins that follow it, read without opening her session; the page's context preview reads her open session.
    assert.deepEqual(capabilities.resolveMainModel(), { engine: 'dsh', provider: STUB_PROVIDER, model: STUB_MODEL })
    const preview = await runtime.partners.context.dispatch('context/preview')
    assert.ok(preview.sent.blocks.find(block => block.id === 'system').text.includes(mainRules[1].text), 'the preview shows what Vora\'s last request was sent')
    assert.equal(preview.preview.blocks.find(block => block.key === 'recordDestination').target, 'DSH 伙伴引擎 · Vora 主任务')
    const clockPreview = preview.preview.blocks.find(block => block.id === 'timeContext')
    assert.deepEqual([clockPreview.type, clockPreview.slot, clockPreview.editable, clockPreview.key], ['runtime', 'partner.time', false, undefined], 'the clock is shown as read-only runtime context, with no setting behind it')
    assert.equal(preview.sent.blocks.find(block => block.id === 'timeContext').text, clockReadings(steps.findLast(step => step.agentId === binding.sessionId).messages)[0], 'the preview shows the reading of her last step')
    assert.ok((await runtime.partners.context.dispatch('context/usage')).requests > 0)

    // A rebuild gives Vora a new Agent: the tools follow it.
    await conductor.rebuild(eva.id, { reason: 'compact' })
    const rebuilt = { agent: evaAgent() }
    assert.notEqual(rebuilt.agent.id, binding.sessionId)
    for (const name of TOOLS) assert.ok(ctx.tools.get(name, rebuilt.agent), `${name} follows Vora to her new Agent`)

    // A paused Vora takes no input; Apps that only follow her model keep it.
    registry.setStatus(eva.id, 'paused')
    await assert.rejects(conductor.send(eva.id, { text: 'hx-暂停时' }), error => error.code === 'partner-unavailable')
    assert.deepEqual(capabilities.resolveMainModel(), { engine: 'dsh', provider: STUB_PROVIDER, model: STUB_MODEL })
    registry.setStatus(eva.id, 'active')
  } catch (error) {
    console.error('partner main host phase failed:', error)
    process.exitCode = 1
  }
  await workbench.close()
  await runtime.stop()
}
