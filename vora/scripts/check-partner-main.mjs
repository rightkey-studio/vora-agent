import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCheckEnvironment } from './isolated-environment.mjs'

// The contracts other plugins hold with the Assistant once Eva is a partner
// (partners-plan §9, A-110): assistantMain resolves Eva's canonical session;
// every step of hers and of other partners carries the clock the Main had, in
// the zone of the browser the input was typed in (the chat, the companion);
// product tools run only in a running turn of Eva's canonical session, a turn
// the product page's companion opens included; the Main's rules (main.rules)
// reach Eva's canonical session only and none of them is about voice (A-123);
// other plugins take her model and run maintenance only through her; the
// retired Main's sessions are hidden and refuse turns. A real Web Host with a
// model stub; the maintenance executor and the workbench plugin are the
// shipped modules (health and news share the same check and are covered by
// their own checks with a stand-in assistantMain). Call's delegation is not
// part of the first period (A-123).
const script = fileURLToPath(import.meta.url)

if (process.argv[2] === 'host') await host()
else {
  const isolation = createCheckEnvironment('check-partner-main')
  try {
    const child = spawnSync(process.execPath, [script, 'host'], { stdio: 'inherit', env: process.env, timeout: 300_000 })
    assert.equal(child.status, 0, 'host phase failed')
    console.log('partner main passed: assistantMain resolves Eva\'s canonical session and its DSH Agent with SOUL and USER.md, refuses while Eva is paused, follows a rebuild with a new Agent and generation; the handoff in her first turn, each delivered input one message event; one clock reading on every step of Eva and another partner, in the browser zone the companion sends (invalid zones refused) and in the Host zone with the ask-to-clarify policy for an input without one; workbench tools only for a running turn of Eva\'s canonical session (the companion\'s turn included), refused for other partners, a project session and an idle Eva; main.rules in Eva\'s requests only, none about voice, user rewrites on the next request; her model route while paused; the context preview of her session with the clock as read-only runtime context and her last reading; the retired endpoints gone and the retired Main hidden and refusing turns; maintenance for her main task only')
  } finally { isolation.remove() }
}

async function host() {
  const { startPartnerHost, callChunks, textChunks, flat, clockReadings, dateIn, STUB_PROVIDER, STUB_MODEL } = await import('./partner-host.mjs')
  const workbench = await import('../packages/dsh-workbench/dsh/index.js')
  const { createPartnerRpc } = await import('../packages/dsh-assistant/dsh/partner-rpc.js')
  const { createAssistantRpcHandler, HiEvaPreferences, retiredMainSessionIds } = await import('../packages/dsh-assistant/dsh/index.js')
  const { evaLiveAgent } = await import('../packages/dsh-assistant/dsh/main-partner.js')
  const { registerMaintenance } = await import('../packages/dsh-assistant/dsh/maintenance.js')
  const { readAssistantRules } = await import('../packages/dsh-assistant/dsh/context.js')
  const retiredAgent = await import('../packages/dsh-assistant/dsh/agent.js')
  const root = join(process.env.DSH_HOME, '..')
  const project = join(root, 'project')
  fs.mkdirSync(project, { recursive: true })
  // The retired Assistant Main left a state file naming its DSH Session.
  const retiredMain = 'hx-retired-main-session'
  fs.mkdirSync(join(process.env.DSH_PLUGINS_HOME, 'assistant'), { recursive: true, mode: 0o700 })
  fs.writeFileSync(join(process.env.DSH_PLUGINS_HOME, 'assistant/state.json'), JSON.stringify({ version: 1, activeSessionId: retiredMain, candidateSessionId: null, retiringSessionId: null, generation: 3 }))
  const runtime = await startPartnerHost({ workingDirectory: root, plugins: [workbench] })
  const { ctx, registry, conductor, scripts, steps, requests } = runtime
  try {
    const main = ctx.get('assistantMain')
    const eva = registry.getDefault()
    assert.equal(eva.name, 'Eva', 'the runtime gives a store without one its default partner')
    const evaHome = registry.home(eva.id)
    evaHome.memory.writeUser('hx-用户资料：喜欢猫。\n')
    // A conversation from before the partner system: Eva's first native session is built with a handoff.
    registry.appendMessage(eva.canonicalSessionId, { role: 'user', content: { text: 'hx-迁移前的问题' }, source: 'user' })
    registry.appendMessage(eva.canonicalSessionId, { role: 'assistant', content: { text: 'hx-迁移前的回答' }, source: 'dsh' })
    const other = registry.create({ name: 'hx-test-其他伙伴' })

    const binding = await main.resolveExisting()
    assert.equal(binding.canonicalSessionId, eva.canonicalSessionId)
    assert.equal(binding.partnerId, eva.id)
    assert.equal(binding.agent, ctx.agents.get(binding.sessionId), 'the binding names the DSH Agent that runs Eva\'s canonical session')
    assert.equal(registry.session(eva.canonicalSessionId).engineSessionId, binding.sessionId)
    assert.equal(binding.generation, 1)
    assert.equal(binding.persona, evaHome.readSoul().trim())
    assert.equal(binding.userProfile, 'hx-用户资料：喜欢猫。')
    const handoff = registry.pendingHandoff(eva.canonicalSessionId).content.handoff

    // Eva's first turn carries the handoff her first native session owed. An
    // input that brings no browser zone reads the clock in the Host's zone and
    // tells her to ask (KB-226), as the Main's did. Every user row reaches the
    // chat's subscribers once: the engine does not translate back what the
    // queue handed it.
    const userRowEvents = []
    const stopCounting = conductor.subscribe(eva.id, event => { if (event.type === 'message' && event.message.role === 'user') userRowEvents.push(event.message.clientId) })
    scripts.set('Eva', [() => textChunks('hx-第一轮回答')])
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
    // Product tools: Eva's canonical Agent has them, nobody else does.
    const TOOLS = ['organizer_list_definitions']
    for (const name of TOOLS) assert.ok(ctx.tools.get(name, binding.agent), `${name} is registered for Eva`)
    const otherTurn = runtime.nextEvent(other.id, event => event.type === 'turn-end')
    scripts.set('hx-test-其他伙伴', [() => callChunks('hx-other-call', 'organizer_list_definitions', {}), () => textChunks('hx-其他伙伴说完了')])
    await conductor.send(other.id, { text: 'hx-看看工作台' })
    await otherTurn
    const otherAgent = ctx.agents.get(registry.session(other.canonicalSessionId).engineSessionId)
    for (const name of TOOLS) assert.equal(ctx.tools.get(name, otherAgent), undefined, `${name} is not offered to another partner`)
    const otherResult = registry.messages(other.canonicalSessionId).find(row => row.role === 'tool_result')
    assert.equal(otherResult.content.isError, true, 'another partner calling a workbench tool is refused')
    assert.deepEqual(steps.filter(step => step.agentId === otherAgent.id).map(step => clockReadings(step.messages).length), [1, 1], 'another partner reads the clock on every step too')
    const created = await ctx.sessionController.create({ cwd: project, agentPreset: 'standard' })
    const projectAgent = ctx.agents.get(created.sessionId)
    for (const name of TOOLS) assert.equal(ctx.tools.get(name, projectAgent), undefined, `${name} is not offered to a project session`)
    const exec = agent => ({ agent, signal: new AbortController().signal, callId: 'hx-direct' })
    for (const name of TOOLS) {
      const definition = ctx.tools.get(name, binding.agent)
      const args = {}
      await assert.rejects(Promise.resolve().then(() => definition.execute(args, exec(binding.agent))), /正在进行的这一轮/, `${name} is refused outside a running turn of Eva`)
      await assert.rejects(Promise.resolve().then(() => definition.execute(args, exec(otherAgent))), /正在进行的这一轮/, `${name} is refused for another partner's Agent`)
      await assert.rejects(Promise.resolve().then(() => definition.execute(args, exec(projectAgent))), /正在进行的这一轮/, `${name} is refused for a project session`)
    }
    // A product that arrives while her Agent runs joins it in place, and leaves it when withdrawn.
    const withdrawLate = main.provideCapabilities('hx-晚到的产品', { tools: [{ name: 'hx_late_tool', description: '晚到的工具', parameters: { type: 'object', properties: {}, additionalProperties: false }, execute: () => ({ ok: true }) }] })
    assert.ok(ctx.tools.get('hx_late_tool', binding.agent), 'a late product tool is mounted on Eva\'s live Agent')
    assert.equal(ctx.tools.get('hx_late_tool', otherAgent), undefined)
    withdrawLate()
    assert.equal(ctx.tools.get('hx_late_tool', binding.agent), undefined, 'a withdrawn product tool leaves her Agent')
    assert.ok(ctx.tools.get('organizer_list_definitions', binding.agent), 'the other products stay')
    // Inside a running turn of Eva the same tools answer.
    scripts.set('Eva', [() => callChunks('hx-eva-1', 'organizer_list_definitions', {}), () => textChunks('hx-看完了')])
    const evaTurn = runtime.nextEvent(eva.id, event => event.type === 'turn-end')
    await conductor.send(eva.id, { text: 'hx-看看工作台' })
    assert.equal((await evaTurn).outcome, 'completed')
    const results = registry.messages(eva.canonicalSessionId).filter(row => row.role === 'tool_result' && row.toolUseId === 'hx-eva-1')
    assert.deepEqual(results.map(row => row.content.isError), [false], 'Eva\'s running turn uses the workbench tools')

    // The product page's companion is Eva's chat: it sends through the partner RPC, and the turn it opens uses the product tools.
    const partners = ctx.get('assistantPartners')
    const partnerRpc = createPartnerRpc(partners, { retiredSessionIds: () => retiredMainSessionIds() })
    scripts.set('Eva', [() => callChunks('hx-eva-2', 'organizer_list_definitions', {}), () => textChunks('hx-小窗里看完了')])
    const companionTurn = runtime.nextEvent(eva.id, event => event.type === 'turn-end')
    await partnerRpc('partners/send', { partnerId: eva.id, clientId: 'hx-companion-1', text: 'hx-小窗：看看工作台', timeZone: 'America/New_York' })
    assert.equal((await companionTurn).outcome, 'completed')
    // Both steps of the companion's turn read the clock in the browser's zone.
    const companionReadings = steps.filter(step => step.agentId === binding.sessionId).slice(-2).map(step => clockReadings(step.messages))
    assert.deepEqual(companionReadings.map(readings => readings.length), [1, 1])
    companionReadings.forEach(([text], index) => assert.match(text, new RegExp(`step ${index + 1}: (?:${dateIn('America/New_York')}|${dateIn('America/New_York', Date.now() - 120_000)})T.*-0[45]:00\\[America/New_York\\]\\nBrowser time zone for this request: America/New_York\\. Interpret`)))
    await assert.rejects(partnerRpc('partners/send', { partnerId: eva.id, clientId: 'hx-companion-2', text: 'hx-时区不对', timeZone: 'Mars/Olympus' }), error => error.code === 'invalid-time-zone')
    assert.equal(registry.messages(eva.canonicalSessionId).some(row => row.content.text === 'hx-时区不对'), false, 'a refused zone sends nothing')
    const companionRows = registry.messages(eva.canonicalSessionId)
    assert.ok(companionRows.some(row => row.role === 'user' && row.content.text === 'hx-小窗：看看工作台'), 'the companion message is in Eva\'s timeline')
    assert.deepEqual(companionRows.filter(row => row.role === 'tool_result' && row.toolUseId === 'hx-eva-2').map(row => row.content.isError), [false], 'the companion\'s turn uses the workbench tools')

    // The Main's rules are Eva's main task's: in her requests, in no other partner's.
    const mainRules = readAssistantRules().filter(row => row.slot === 'main.rules')
    assert.deepEqual(mainRules.map(row => row.key), ['agentRules', 'recordDestination'])
    assert.doesNotMatch(readAssistantRules().map(row => row.text).join('\n'), /语音|通话|Call/, 'no rule Eva or another partner reads is about the voice assistant (A-123)')
    const evaSystem = requests.findLast(record => record.partner === 'Eva').system
    const otherSystem = requests.findLast(record => record.partner === 'hx-test-其他伙伴').system
    for (const row of mainRules) {
      assert.ok(evaSystem.includes(row.text), `${row.key} reaches Eva's canonical session`)
      assert.ok(!otherSystem.includes(row.text), `${row.key} stays out of another partner's session`)
    }
    // A rule the user rewrote reaches her as rewritten, the next request already.
    fs.writeFileSync(join(process.env.DSH_PLUGINS_HOME, 'config.json'), JSON.stringify({ assistant: { agentRules: 'hx-用户改写的通用任务规则' } }))
    const overridden = runtime.nextEvent(eva.id, event => event.type === 'turn-end')
    await conductor.send(eva.id, { text: 'hx-规则改了吗' })
    await overridden
    const overriddenSystem = requests.findLast(record => record.partner === 'Eva').system
    assert.ok(overriddenSystem.includes('hx-用户改写的通用任务规则') && !overriddenSystem.includes(mainRules[0].text))
    fs.rmSync(join(process.env.DSH_PLUGINS_HOME, 'config.json'))

    // Her model for plugins that follow it, read without opening her session; the page's context preview reads her open session.
    assert.deepEqual(main.modelRoute(), { provider: STUB_PROVIDER, model: STUB_MODEL })
    const assistantRpc = createAssistantRpcHandler({ preferences: new HiEvaPreferences({ pinsFile: join(root, 'pins.json'), navigationFile: join(root, 'navigation.json') }), partners: () => partnerRpc, mainSession: () => evaLiveAgent(partners)?.session ?? null })
    const preview = (await assistantRpc('context/preview', {})).value
    assert.ok(preview.sent.blocks.find(block => block.id === 'system').text.includes(mainRules[1].text), 'the preview shows what Eva\'s last request was sent')
    assert.equal(preview.preview.blocks.find(block => block.key === 'recordDestination').target, 'DSH 伙伴引擎 · Eva 主任务')
    const clockPreview = preview.preview.blocks.find(block => block.id === 'timeContext')
    assert.deepEqual([clockPreview.type, clockPreview.slot, clockPreview.editable, clockPreview.key], ['runtime', 'partner.time', false, undefined], 'the clock is shown as read-only runtime context, with no setting behind it')
    assert.equal(preview.sent.blocks.find(block => block.id === 'timeContext').text, clockReadings(steps.findLast(step => step.agentId === binding.sessionId).messages)[0], 'the preview shows the reading of her last step')
    assert.ok((await assistantRpc('context/usage', {})).value.requests > 0)
    for (const endpoint of ['status', 'main/resolve', 'main/history']) assert.equal((await assistantRpc(endpoint, {})).error.code, 'bad-request', `${endpoint} is gone`)
    // The retired Main's Session stays out of engine UIs with Eva's own.
    assert.ok((await assistantRpc('partners/list', {})).value.engineSessionIds.includes(retiredMain))

    // The maintenance executor serves Eva's main task only; its jobs belong to her canonical session.
    let maintenanceTool
    await new Promise((resolve, reject) => ctx.inject(['tools', 'skills', 'webServer', 'sessions'], scope => registerMaintenance(scope, { root: join(root, 'maintenance-root'), home: join(root, 'maintenance-home'), main, mainAgent: () => evaLiveAgent(partners) }).then(() => { maintenanceTool = ctx.tools.get('plugin_maintenance', binding.agent); resolve() }, reject)))
    const evaNow = (await main.resolveExisting()).agent
    assert.deepEqual(await maintenanceTool.execute({ action: 'status' }, { agent: evaNow, signal: new AbortController().signal }), { jobs: [] })
    await assert.rejects(maintenanceTool.execute({ action: 'status' }, { agent: otherAgent, signal: new AbortController().signal }), /Eva 的主任务/)

    // A session of the retired Main's preset refuses every turn with the way to Eva.
    const sections = []
    retiredAgent.apply({ effect: register => register(), systemPrompt: { section: value => sections.push(value) } })
    assert.deepEqual(retiredAgent.inject, ['systemPrompt'])
    assert.throws(() => sections[0].text({}), error => error.message === retiredAgent.RETIRED_MAIN_MESSAGE && /HiEva/.test(error.message))

    // A rebuild gives Eva a new Agent: the binding, the generation and the tools follow it.
    await conductor.rebuild(eva.id, { reason: 'compact' })
    const rebuilt = await main.resolveExisting()
    assert.notEqual(rebuilt.sessionId, binding.sessionId)
    assert.equal(rebuilt.generation, 2)
    for (const name of TOOLS) assert.ok(ctx.tools.get(name, rebuilt.agent), `${name} follows Eva to her new Agent`)

    // A paused Eva takes no work from other plugins; plugins that only follow her model keep it.
    registry.setStatus(eva.id, 'paused')
    await assert.rejects(main.resolveExisting(), error => error.code === 'partner-unavailable')
    assert.deepEqual(main.modelRoute(), { provider: STUB_PROVIDER, model: STUB_MODEL })
    registry.setStatus(eva.id, 'active')
  } catch (error) {
    console.error('partner main host phase failed:', error)
    process.exitCode = 1
  }
  await runtime.stop()
}
