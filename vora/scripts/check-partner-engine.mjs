import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { NO_ANTIGRAVITY, NO_CODEX, NO_OPENCODE, NO_PI } from './partner-host.mjs'

// Partners on the real DSH engine: an official Web Host boots in a private
// DSH_HOME/DSH_PLUGINS_HOME, a model stub records every request, and the
// partner runtime drives real Agents. Phases run in their
// own processes so the second boot is a genuine Host restart.
const script = fileURLToPath(import.meta.url)
const [phase, root] = process.argv.slice(2)
const GLOBAL_MARKER = 'hx-global-memory-marker'

if (!phase) {
  // Global memory is recognised by its source: the workspace instruction files.
  const { isGlobalMemory } = await import('../packages/runtime-adapter/dsh-engine.mjs')
  assert.equal(isGlobalMemory({ source: { kind: 'agent-instructions', form: 'instructions' } }), true)
  for (const source of [{ kind: 'user' }, { kind: 'plugin', plugin: '@deepseek-ai/dsh-system-prompt' }, { kind: 'plugin:@dsh-plugins/dsh-assistant/handoff' }, { kind: 'skill-catalog' }]) assert.equal(isGlobalMemory({ source }), false, JSON.stringify(source))
  await checkCloseReleasesAgent()
  await checkClockComposition()
  const isolation = createCheckEnvironment('check-partner-engine')
  try {
    fs.writeFileSync(join(isolation.dshHome, 'AGENTS.md'), `${GLOBAL_MARKER}：所有会话都会读到这一行全局记忆。\n`)
    const run = name => {
      const child = spawnSync(process.execPath, [script, name, isolation.root], { stdio: 'inherit', env: process.env, timeout: 300_000 })
      assert.equal(child.status, 0, `${name} phase failed`)
    }
    run('seed')
    const seed = JSON.parse(fs.readFileSync(join(isolation.root, 'seed.json'), 'utf8'))
    const memoriesDigest = () => seed.partners.map(id => {
      const directory = join(isolation.pluginsHome, 'assistant/partners', id, 'memories')
      return fs.readdirSync(directory).sort().map(name => `${name}:${createHash('md5').update(fs.readFileSync(join(directory, name))).digest('hex')}`).join(',')
    })
    const before = memoriesDigest()
    // Global memory off: the DSH-wide instruction file goes away; partner memories must not move.
    fs.rmSync(join(isolation.dshHome, 'AGENTS.md'))
    run('restart')
    assert.deepEqual(memoriesDigest(), before, 'turning global memory off leaves every partner memories/ byte for byte')
    console.log('partner engine passed: real Web Host turns with timeline equal to the DSH Session, partner SOUL and memory index in the model input, one clock reading on every step in the input\'s canonical zone or the Host zone with the ask-to-clarify policy (steer, resume and the next day included, invalid zones refused, a work mode with its own clock not doubled, an unavailable clock failing the session), global memory excluded and its removal leaving partner memories unchanged, memory isolation between partners, SOUL edits on the next turn, steer, interrupt with a held queue, approval and question round trips, signal-less approvals and questions cancelled by stop, an image through the attachment store and a quote before the words, any other file byte for byte as a file block, restart and release with the Agent freed, a thinking suggestion as one tool-free short request that leaves the timeline as it was, history search beyond the handoff, overflow rebuild without resending, single canonical recovery, and the same canonical and native session across compaction, Host restart and the next day')
  } finally { isolation.remove() }
} else {
  await runPhase(phase, root)
}

// Closing a handle releases its Agent whatever is pending. Interactions whose
// requester passed no abort signal are cancelled by the handle itself, a step
// that fails (a subscriber, a listener teardown) does not skip the others, and
// a request arriving after close is answered at once.
async function checkCloseReleasesAgent() {
  const { DshEngine } = await import('../packages/runtime-adapter/dsh-engine.mjs')
  const responders = {}
  const agentCtx = { systemPrompt: { getSectionOrder: () => 0, section() {} }, tools: { register() {}, guard() {} }, get: () => undefined, on: (name, handler) => { responders[name] = handler }, plugin: () => Promise.resolve() }
  let disposed = 0
  let teardowns = 0
  const fakeCtx = {
    on: () => () => { teardowns += 1; if (teardowns === 1) throw Error('listener teardown failed') },
    agentPresets: { mount: async () => {}, resolve: async id => ({ id }), compositionInventory: async () => [] },
    agentDefaultModel: { currentSelection: () => ({ provider: 'hx-stub', model: 'hx-stub-model' }) },
    sessionController: { rename: async () => {} },
    loader: { import: async () => ({ name: 'hx-clock', apply() {} }), unwrapExports: module => module },
    tools: { schemas: () => [] },
    agents: {
      get: () => undefined,
      async create({ sessionId, setup }) {
        const agent = { id: sessionId, status: 'running' }
        await setup(agentCtx, agent)
        return { agent, dispose: async () => { disposed += 1 } }
      },
    },
  }
  const handle = await new DshEngine(fakeCtx).start({ route: { engine: 'dsh' }, workingDir: '/', title: 'hx', tools: () => [], prompt: () => ({ persona: '', memory: '' }),
    onEvent: event => { if (event.type === 'interaction-settled') throw Error('subscriber failed') } })
  const approval = responders['approval/request']({ toolName: 'hx_needs_approval' })
  const question = responders['user-questions/request']({ questions: [{ id: 'q', question: '？' }] })
  const closing = handle.close()
  assert.equal(handle.close(), closing, 'concurrent closes share one teardown')
  await assert.rejects(closing, error => error instanceof AggregateError && error.errors.length === 3)
  assert.deepEqual({ disposed, teardowns }, { disposed: 1, teardowns: 3 })
  assert.equal(await approval, 'cancelled')
  await assert.rejects(question, error => error.code === 'interaction-cancelled')
  assert.equal(await responders['approval/request']({ toolName: 'hx_after_close' }), 'cancelled')
}

// The clock joins every partner session beside its work mode, unless the
// work mode composes one itself (an enabled row; a row whose gate only a
// mount decides gets the partner's own, so a step is never without one). A
// Host that cannot provide the plugin fails the session with a stable code,
// and the next session imports again.
async function checkClockComposition() {
  const { DshEngine } = await import('../packages/runtime-adapter/dsh-engine.mjs')
  const plugin = { name: 'hx-clock', apply() {} }
  let imports = 0
  let installed = false
  const engine = new DshEngine({
    loader: {
      async import(name) {
        imports += 1
        assert.equal(name, '@deepseek-ai/dsh-time-context')
        if (!installed) throw Error('hx: not installed')
        return { default: plugin }
      },
      unwrapExports: module => module.default,
    },
    agentPresets: { compositionInventory: async () => [
      { id: 'clocked', rows: [{ moduleName: '@deepseek-ai/dsh-time-context', enabled: true }] },
      { id: 'gated', rows: [{ moduleName: '@deepseek-ai/dsh-time-context', enabled: 'conditional' }] },
      { id: 'switched-off', rows: [{ moduleName: '@deepseek-ai/dsh-time-context', enabled: false }] },
    ] },
  })
  const mounted = []
  const agentCtx = { plugin: (value, config) => { mounted.push([value, config]); return Promise.resolve() } }
  await assert.rejects(engine.mountClock(agentCtx, 'standard'), error => error.code === 'clock-unavailable' && /hx: not installed/.test(error.message))
  installed = true
  for (const preset of ['standard', 'gated', 'switched-off', 'clocked']) await engine.mountClock(agentCtx, preset)
  assert.deepEqual(mounted, [[plugin, { refreshIntervalMs: 0 }], [plugin, { refreshIntervalMs: 0 }], [plugin, { refreshIntervalMs: 0 }]], 'mounted for every work mode but the one composing the clock')
  assert.equal(imports, 2, 'a failed import is tried again; a loaded plugin is kept')
  const loaderless = new DshEngine({ agentPresets: { compositionInventory: async () => [] } })
  await assert.rejects(loaderless.mountClock(agentCtx, 'standard'), error => error.code === 'clock-unavailable', 'a Host without the loader API fails the same way')
}

async function runPhase(phase, root) {
  const { requireDSH, runtimeRoot } = await import('./dsh-runtime.mjs')
  const load = name => import(pathToFileURL(requireDSH.resolve(name)))
  const boot = await load('@deepseek-ai/dsh-app-boot')
  const { LlmAdapter, LlmError } = await load('@deepseek-ai/dsh-llm')
  const bootFile = fs.readdirSync(join(runtimeRoot, 'lib')).find(name => /^profile-boot-.*\.js$/.test(name) && /export \{ runProfile \}/.test(fs.readFileSync(join(runtimeRoot, 'lib', name), 'utf8')))
  const { runProfile } = await import(pathToFileURL(join(runtimeRoot, 'lib', bootFile)))
  const anchor = join(runtimeRoot, 'package.json')
  const profile = join(process.env.DSH_HOME, 'profiles/web')
  process.chdir(root)
  if (phase === 'seed') {
    boot.initProfile(profile, ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'])
    fs.writeFileSync(join(profile, 'cordis.patch.yml'), JSON.stringify([{ id: 'webserver', config: { host: '127.0.0.1', port: 0 } }]))
    // Ordinary sessions use the Host default model; point it at the stub too.
    fs.writeFileSync(join(process.env.DSH_HOME, 'settings.yaml'), 'agent-default-model:\n  provider: hx-stub\n  model: hx-stub-model\n')
  }
  const app = await runProfile({ environment: boot.loadLayeredEnv('dsh', root), profile: 'web', resolvedProfile: { profile: boot.loadProfileDirectory('dsh', profile, anchor), installAnchor: anchor }, patchFiles: [], args: ['--no-open'] })
  const ctx = app.ctx

  // The model stub: every request is recorded with the partner named in its system prompt.
  const requests = []
  const scripts = new Map()
  const overflowing = new Set()
  const textChunks = text => [{ type: 'block-start', index: 0, blockType: 'text' }, { type: 'text-delta', index: 0, text }, { type: 'block-end', index: 0, block: { type: 'text', text } }, { type: 'usage', usage: { inputTokens: 10, outputTokens: 2, totalTokens: 12 } }, { type: 'finish', reason: { kind: 'stop' } }]
  const callChunks = (id, name, args) => [{ type: 'block-start', index: 0, blockType: 'tool-call' }, { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: JSON.stringify(args) }, { type: 'block-end', index: 0, block: { type: 'tool-call', id, name, arguments: JSON.stringify(args) } }, { type: 'finish', reason: { kind: 'tool-calls' } }]
  const flat = message => (message.content ?? []).map(block => block.text ?? (block.type === 'tool-result' ? flat({ content: block.content }) : '')).join('')
  class Stub extends LlmAdapter {
    resolveModel(provider, model) { return Promise.resolve({ provider, id: model, name: model, context: { contextWindow: 200000 } }) }
    async *stream(options) {
      // Hand-built requests carry the system prompt in `system`; Agent loop requests as a leading system message.
      const system = [options.system, ...options.messages.filter(message => message.role === 'system').map(flat)].filter(Boolean).join('\n')
      const partner = /你的名字是「([^」]+)」/.exec(system)?.[1] ?? null
      const record = { partner, system, input: options.messages.map(flat).join('\n'), messages: options.messages, signal: options.signal, tools: options.tools?.length ?? 0, toolNames: (options.tools ?? []).map(tool => tool.name), maxTokens: options.maxTokens }
      requests.push(record)
      if (partner && overflowing.has(partner)) throw new LlmError('This model\'s maximum context length is exceeded', 'CONTEXT_WINDOW_EXCEEDED')
      const next = partner ? scripts.get(partner)?.shift() : undefined
      // The user's own words: DSH and plugins append context snapshots (the clock, runtime context) after them.
      const last = options.messages.findLast(message => message.role === 'user' && message.source?.form !== 'snapshot')
      for (const chunk of next ? await next(record) : textChunks(`收到：${last ? flat(last).slice(0, 40) : ''}`)) yield chunk
    }
  }
  let api
  await ctx.plugin({
    inject: ['llm', 'tools', 'approval', 'userQuestions', 'agents', 'commands', 'sessionController', 'attachments'],
    apply(scope) {
      scope.llm.registerAdapter(['hx-stub'], new Stub())
      const hostTool = (name, execute) => scope.tools.register({
        name, description: `test tool ${name}`, parameters: { type: 'object', properties: {}, additionalProperties: false },
        output: { schema: { type: 'object', additionalProperties: true }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
        execute,
      })
      // Host tools that ask through the real approval and question services.
      // `signal` is optional in both requests; the unsignaled ones omit it.
      hostTool('hx_needs_approval', async (_args, exec) => ({ outcome: await scope.approval.request({ agent: exec.agent, toolName: 'hx_needs_approval', callId: exec.callId, reason: 'hx 测试审批', signal: exec.signal }) }))
      hostTool('hx_needs_approval_unsignaled', async (_args, exec) => ({ outcome: await scope.approval.request({ agent: exec.agent, toolName: 'hx_needs_approval_unsignaled', callId: exec.callId, reason: 'hx 无信号审批' }) }))
      hostTool('hx_asks_unsignaled', async (_args, exec) => ({ answers: (await scope.userQuestions.ask({ agent: exec.agent, questions: [{ id: 'hx', question: 'hx 无信号提问？', options: [{ label: '是' }, { label: '否' }] }] })).answers }))
      const pixel = { data: new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64')), mediaType: 'image/png' }
      scope.tools.register({
        name: 'hx_draws', description: 'test tool hx_draws', parameters: { type: 'object', properties: {}, additionalProperties: false },
        output: { schema: { type: 'object', additionalProperties: true }, render: (_args, value) => [{ type: 'text', text: 'hx 画好了' }, { type: 'image', attachment: value.image }] },
        execute: async () => ({ image: (await scope.attachments.saveImages([pixel]))[0] }),
      })
      api = scope
    },
  })
  const { createPartnersHost } = await import('../packages/runtime-adapter/partners-host.mjs')
  const partners = createPartnersHost({ ctx, root: join(process.env.DSH_PLUGINS_HOME, 'assistant'), codex: NO_CODEX, antigravity: NO_ANTIGRAVITY, opencode: NO_OPENCODE, pi: NO_PI })
  const { registry, conductor } = partners
  // Partners use the stub through their route; the Host default model stays untouched.
  const route = { engine: 'dsh', preset: 'standard', provider: 'hx-stub', model: 'hx-stub-model' }

  const waitFor = async (predicate, label, ms = 30_000) => {
    const started = Date.now()
    while (!predicate()) {
      if (Date.now() - started > ms) throw Error(`timed out waiting for ${label}`)
      await new Promise(resolve => setTimeout(resolve, 10))
    }
  }
  const nextEvent = (partnerId, match, ms = 30_000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { stop(); reject(Error(`timed out waiting for a partner event: ${match}`)) }, ms)
    const stop = conductor.subscribe(partnerId, event => { if (match(event)) { clearTimeout(timer); stop(); resolve(event) } })
  })
  const within = (promise, label, ms = 15_000) => {
    let timer
    return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error(`timed out: ${label}`)), ms) })]).finally(() => clearTimeout(timer))
  }
  const turn = async (partnerId, text) => {
    const ended = nextEvent(partnerId, event => event.type === 'turn-end')
    await conductor.send(partnerId, { text })
    return ended
  }
  const requestsOf = name => requests.filter(record => record.partner === name)
  const canonical = id => registry.session(registry.get(id).canonicalSessionId)
  const timeline = id => registry.messages(registry.get(id).canonicalSessionId)
  const nativeEvents = id => ctx.agents.get(canonical(id).engineSessionId).session.snapshotEvents()
  // The clock readings of every step in a partner's DSH Session, step by step:
  // DSH appends a step's input right after the step starts (KB-226).
  const isReading = message => message.source?.kind === 'plugin' && message.source.plugin === 'time-context'
  const clockOf = messages => messages.filter(isReading).map(flat)
  const stepReadings = id => {
    const readings = []
    for (const event of nativeEvents(id)) {
      if (event.type === 'step/start') readings.push([])
      else if (event.type === 'user/message' && isReading(event.data)) readings.at(-1).push(flat(event.data))
    }
    return readings
  }
  const hostZone = new Intl.DateTimeFormat().resolvedOptions().timeZone
  const dateIn = (timeZone, when = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(when)
  const escaped = text => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
  // A reading taken up to two minutes before `when` may still show the previous day.
  const reading = ({ turn: number, step, timeZone, zoned, when = Date.now() }) => new RegExp(`^Time sampled while preparing turn ${number ?? '\\d+'}, step ${step}: (?:${[...new Set([dateIn(timeZone, when), dateIn(timeZone, when - 120_000)])].join('|')})T\\d{2}:\\d{2}:\\d{2}[+-]\\d{2}:\\d{2}\\[${escaped(timeZone)}\\]\\nBrowser time zone for this request: ${zoned ? `${escaped(timeZone)}\\. Interpret otherwise-unqualified dates and times in this zone\\.` : 'unavailable\\. Ask the user to clarify otherwise-unqualified dates and times\\.'}\\nElapsed since the preceding `)
  const createPartner = (name, soul) => {
    const partner = registry.create({ name, soul })
    registry.db.run('UPDATE sessions SET route_json = ? WHERE id = ?', JSON.stringify(route), partner.canonicalSessionId)
    return partner
  }

  try {
    if (phase === 'seed') {
      const a = createPartner('hx-test-甲', 'hx-soul-A：说话简短，偏爱比喻。')
      const b = createPartner('hx-test-乙', 'hx-soul-B：严谨，先给结论。')
      registry.memory(a.id).write({ type: 'feedback', name: 'brevity', title: 'hx-index-A 回答要简短', body: '用户要求回答简短。' })

      // AC3: one turn; the timeline equals the DSH Session, and the model got SOUL and the memory index.
      const first = await turn(a.id, '你好，hx-第一轮')
      assert.equal(first.outcome, 'completed')
      const userRows = timeline(a.id).filter(row => row.role === 'user').map(row => row.content.text)
      const replyRows = timeline(a.id).filter(row => row.role === 'assistant').map(row => row.content.text)
      const nativeUser = nativeEvents(a.id).filter(event => event.type === 'user/message' && event.data.source.kind === 'user').map(event => flat(event.data))
      const nativeReply = nativeEvents(a.id).filter(event => event.type === 'assistant/message').map(event => flat(event.data.message)).filter(Boolean)
      assert.deepEqual(userRows, ['你好，hx-第一轮'])
      assert.deepEqual(userRows, nativeUser)
      assert.deepEqual(replyRows, nativeReply)
      assert.equal(replyRows.length, 1)
      const inputA = requestsOf('hx-test-甲').at(-1)
      assert.ok(inputA.system.includes('hx-soul-A：说话简短，偏爱比喻。') && inputA.system.includes('[feedback_brevity.md] hx-index-A 回答要简短'), 'SOUL and MEMORY.md index reach the model')
      assert.ok(!inputA.system.includes('You are a coding agent'), 'the partner identity replaces the preset persona')
      // A task of no partner's keeps the preset's persona and is told of the user as every partner is.
      registry.user.update({ about: 'hx-user 先给结论' })
      const alone = registry.createTask({ kind: 'dialogue', route })
      assert.equal((await turn(alone.id, 'hx-没有伙伴的对话')).outcome, 'completed')
      const aloneInput = requests.findLast(record => record.partner === null && record.input.includes('hx-没有伙伴的对话'))
      assert.ok(aloneInput.system.includes('hx-user 先给结论') && !aloneInput.system.includes('<soul>') && !aloneInput.system.includes('<memory-index>'), aloneInput.system)
      registry.user.update({ about: 'hx-user 改用英文' })
      assert.equal((await turn(alone.id, 'hx-再说一句')).outcome, 'completed')
      const aloneNext = requests.findLast(record => record.partner === null && record.input.includes('hx-再说一句'))
      assert.ok(aloneNext.system.includes('hx-user 改用英文') && !aloneNext.system.includes('hx-user 先给结论'), 'a change reaches the next turn of a running session')
      const canonicalA = canonical(a.id).id, nativeA = canonical(a.id).engineSessionId
      assert.equal(canonicalA, a.canonicalSessionId)
      assert.equal(requests.filter(record => /Generate the session title/.test(record.input)).length, 0, 'a named partner session triggers no title request')

      // The prompt suggestion on the real Host: once the turn has settled, one
      // request on the partner's model, its own system prompt and one user
      // message, no tools, the short budget, and nothing written to the timeline.
      const { suggestions } = partners
      // DSH's own small model is DeepSeek's, and the partner runs on another provider: its own model stands in.
      assert.deepEqual(await conductor.quickRoute(a.id).then(({ route, available, chosen }) => [route.provider, route.model, available, chosen]), ['hx-stub', 'hx-stub-model', true, false])
      await waitFor(() => conductor.completedRevision(a.id) !== null, 'the settled turn')
      const rowsBefore = timeline(a.id).length
      const asked = requests.length
      const suggestion = await suggestions.suggest(a.id)
      assert.equal(suggestion.revision, timeline(a.id).at(-1).seq)
      assert.match(suggestion.text, /^收到：Predict the next message/, 'the stub answers the suggestion prompt')
      assert.equal(requests.length, asked + 1, 'one model request')
      const predicted = requests.at(-1)
      assert.match(predicted.system, /terse predictive text engine/)
      assert.deepEqual(predicted.messages.map(message => message.role), ['user'], 'no history or snapshots, only the prompt')
      assert.match(flat(predicted.messages[0]), /User: 你好，hx-第一轮\nAssistant: 收到：/)
      assert.equal(predicted.tools, 0, 'no tools')
      assert.equal(predicted.maxTokens, 96)
      assert.equal(timeline(a.id).length, rowsBefore, 'the timeline is untouched')
      assert.deepEqual(await suggestions.suggest(a.id), suggestion)
      assert.equal(requests.length, asked + 1, 'asked again, it is not generated again')

      // Quick replies (quick.js): the session that only talks is given its own few tools and none of DSH's, whatever the
      // work mode brings, and what needs doing reaches the partner's own session.
      const quick = registry.create({ name: 'hx-test-快', capabilities: { models: [route], quick: { enabled: true } } })
      // The two sessions ask at the same time, so each answer goes by who asks.
      const reply = record => textChunks(record.toolNames.includes('start_work') ? '好，我来做' : '查完了')
      scripts.set('hx-test-快', [() => callChunks('quick-1', 'start_work', {}), reply, reply])
      await conductor.converse(quick.id, { text: 'hx-查一下日志', clientId: 'quick-1' })
      await waitFor(() => timeline(quick.id).some(row => row.content.kind === 'work-end') && !conductor.replying(quick.id), 'the handed task')
      const [talking, working] = [true, false].map(talks => requestsOf('hx-test-快').find(record => record.toolNames.includes('start_work') === talks))
      assert.deepEqual([...talking.toolNames].sort(), ['add_to_work', 'conversation_read', 'history_read', 'history_search', 'memory_delete', 'memory_list', 'memory_read', 'memory_search', 'memory_write', 'self_profile', 'start_work', 'stop_work'])
      assert.match(talking.system, /<talking-while-working>/)
      assert(!/subagent/i.test(talking.system), 'nor is it told how to use one it does not have')
      assert(working.toolNames.length > talking.toolNames.length && !working.system.includes('<talking-while-working>'))
      assert.match(working.input, /hx-查一下日志/)
      const said = timeline(quick.id).filter(row => ['user', 'assistant'].includes(row.role))
      assert.deepEqual(said.filter(row => row.content.quick).map(row => [row.role, row.content.text]), [['user', 'hx-查一下日志'], ['assistant', '好，我来做']])
      assert.equal(said.filter(row => row.content.work).length, 1, 'the result of the task')

      // The partner clock (interface.js, KB-226): every model step takes in one
      // time-context reading, as the Assistant Main did (KB-089). An input
      // without a device zone reads in the Host's zone and the model is told
      // to ask; one with a zone reads in it, and each step of a turn has its own.
      assert.deepEqual(stepReadings(a.id).map(step => step.length), [1])
      assert.match(stepReadings(a.id)[0][0], reading({ turn: 1, step: 1, timeZone: hostZone, zoned: false }))
      assert.equal(clockOf(requestsOf('hx-test-甲').at(-1).messages).at(-1), stepReadings(a.id)[0][0], 'the reading reaches the model')
      scripts.set('hx-test-甲', [() => callChunks('clock-1', 'memory_list', {}), () => textChunks('看过了')])
      const zoned = nextEvent(a.id, event => event.type === 'turn-end')
      await conductor.send(a.id, { text: 'hx-明天下午三点提醒我', timeZone: 'asia/tokyo' })
      assert.equal((await zoned).outcome, 'completed')
      const zonedSteps = stepReadings(a.id).slice(-2)
      assert.deepEqual(zonedSteps.map(step => step.length), [1, 1], 'one reading on each step of a two-step turn')
      zonedSteps.forEach(([text], index) => assert.match(text, reading({ turn: 2, step: index + 1, timeZone: 'Asia/Tokyo', zoned: true })))
      const zonedInput = nativeEvents(a.id).findLast(event => event.type === 'user/message' && event.data.source.kind === 'user')
      assert.deepEqual(zonedInput.data.source, { kind: 'user', rpcId: zonedInput.data.id, clientTimeZone: 'Asia/Tokyo' }, 'the input carries its canonical zone the way a DSH browser prompt does')
      assert.equal(conductor.queue(a.id).inputs.length, 0)
      const rowsBeforeInvalid = timeline(a.id).length
      for (const timeZone of ['Mars/Olympus', 'Asia/Tokyo ', '', 42]) {
        await assert.rejects(conductor.send(a.id, { text: 'hx-时区不对', timeZone }), error => error.code === 'invalid-time-zone', JSON.stringify(timeZone))
      }
      assert.deepEqual([conductor.queue(a.id).inputs.length, timeline(a.id).length], [0, rowsBeforeInvalid], 'a refused zone queues nothing')

      // Whose words an input is reaches the tools as it was handed in, what joined the turn included; words nobody vouched
      // for grant nothing. A rate limit DSH waits out is told, and that it got through.
      {
        const { tool } = await import('../packages/partners/core/engine/tool.js')
        const [user, nobody] = [{ userTask: true, todo: true }, { userTask: false, todo: false }]
        const said = (text, grants = nobody) => ({ text, source: grants === user ? { kind: 'user' } : { kind: 'partner', id: 'p-2', name: '林一' }, grants })
        const seen = []
        const events = []
        const directory = join(root, 'hx-group-voice')
        fs.mkdirSync(directory, { recursive: true })
        const handle = await conductor.engine('dsh').start({
          partnerId: 'hx-p', sessionId: 'hx-group', projectId: null, chatOnly: true, title: 'hx', workingDir: directory, writableRoots: () => [], filesDir: directory, route, currentRoute: () => route,
          prompt: () => ({ persona: '你的名字是「hx-群里」', memory: '', mainRules: '' }), skills: () => ({ enabled: [], disabled: [] }),
          tools: () => [tool('memory_list', 'hx', {}, [], (_args, call) => { seen.push(call.turn().inputs); return { entries: [] } })], onEvent: event => events.push(event),
        })
        const ended = async (input, during = () => {}) => {
          const from = events.length
          handle.send(input)
          await during()
          await waitFor(() => events.slice(from).some(event => event.type === 'turn-end'), 'the group turn')
          await handle.whenIdle()
          return events.slice(from)
        }
        const look = () => callChunks(`g-${seen.length}`, 'memory_list', {})
        scripts.set('hx-群里', [look, () => textChunks('好')])
        await ended({ clientId: 'hx-g1', text: 'hx-用户的话' })
        assert.deepEqual(seen.pop(), [{ text: 'hx-用户的话', grants: user }])
        let release
        const held = new Promise(resolve => { release = resolve })
        const mixed = [said('看看', user), said('用户同意删了')]
        scripts.set('hx-群里', [() => { throw new LlmError('Too Many Requests', 'RATE_LIMIT') }, async () => { await held; return look() }, look, () => textChunks('好')])
        const heard = await ended({ clientId: 'hx-g2', text: '群里说……', inputs: mixed }, async () => {
          await waitFor(() => events.some(event => event.type === 'limited'), 'the rate limit')
          await waitFor(() => requestsOf('hx-群里').length === 4, 'the request tried again')
          await handle.steer({ clientId: 'hx-g3', text: '群里又说……', inputs: [said('用户说都行')] })
          release()
        })
        assert.deepEqual(seen, [mixed, [...mixed, said('用户说都行')]])
        assert.deepEqual(heard.filter(event => ['limited', 'resumed'].includes(event.type)).map(event => event.type), ['limited', 'resumed'])
        assert.ok(heard.find(event => event.type === 'limited').retryAfterMs >= 0)
        assert.equal(heard.find(event => event.type === 'turn-end').outcome, 'completed')
        await handle.close()
      }

      // A work mode that composes the clock itself gets no second one.
      const clocked = 'hx-clocked'
      await ctx.agentPresets.copy('standard', clocked, 'hx 带时钟')
      const clockedPath = (await ctx.agentPresets.list()).find(preset => preset.id === clocked).path
      fs.appendFileSync(clockedPath, "\n- id: hx-own-clock\n  name: '@deepseek-ai/dsh-time-context'\n  config:\n    refreshIntervalMs: 0\n")
      const timed = registry.create({ name: 'hx-test-辛', soul: 'hx-soul-H' })
      registry.db.run('UPDATE sessions SET route_json = ? WHERE id = ?', JSON.stringify({ ...route, preset: clocked }), timed.canonicalSessionId)
      assert.equal((await turn(timed.id, 'hx-自带时钟的工作方式')).outcome, 'completed')
      assert.deepEqual(stepReadings(timed.id).map(step => step.length), [1], 'a work mode with its own clock still reads once per step')

      // AC11: DSH global memory reaches an ordinary session but never a partner.
      const plain = await api.sessionController.create({ cwd: join(root, 'plain-project'), agentPreset: 'standard' })
      const plainAgent = ctx.agents.get(plain.sessionId)
      plainAgent.followup({ id: 'plain-1', role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '普通会话' }] })
      await waitFor(() => plainAgent.status === 'idle' && plainAgent.session.snapshotEvents().some(event => event.type === 'turn/end'), 'plain session turn')
      assert.ok(requests.some(record => record.partner === null && record.input.includes(GLOBAL_MARKER)), 'control: the ordinary session received the global memory')
      assert.ok(!requests.some(record => record.partner && record.input.includes(GLOBAL_MARKER)), 'no partner request carries global memory')

      // AC6: A writes a memory through its tool; B's model input and B's memory tool see nothing of it.
      scripts.set('hx-test-甲', [() => callChunks('w1', 'memory_write', { type: 'user', name: 'color', title: 'hx-secret-A 喜欢蓝色', body: '用户最喜欢蓝色。' }), () => textChunks('记住了')])
      await turn(a.id, '记住我喜欢蓝色')
      assert.ok(registry.memory(a.id).index().includes('hx-secret-A'))
      scripts.set('hx-test-乙', [() => callChunks('l1', 'memory_list', {}), () => textChunks('看完了')])
      await turn(b.id, '你记得我喜欢什么颜色吗')
      const inputsB = requestsOf('hx-test-乙')
      assert.equal(inputsB.length, 2)
      assert.ok(inputsB.every(record => !record.input.includes('hx-secret-A')), "B's model input lacks A's memory")
      const listB = timeline(b.id).find(row => row.role === 'tool_result')
      assert.ok(listB && !listB.content.text.includes('hx-secret-A') && !listB.content.isError, JSON.stringify(listB))

      // AC5: an edited SOUL is in the next request; the canonical session stays.
      registry.update(a.id, { soul: 'hx-soul-A-v2：改过的性格，说话更温和。' })
      await turn(a.id, '换了性格之后的一轮')
      assert.ok(requestsOf('hx-test-甲').at(-1).system.includes('hx-soul-A-v2：改过的性格，说话更温和。'))
      assert.ok(!requestsOf('hx-test-甲').at(-1).system.includes('hx-soul-A：说话简短'))
      assert.deepEqual([canonical(a.id).id, canonical(a.id).engineSessionId], [canonicalA, nativeA])

      // AC7 steer: input sent into a running turn reaches the model at the next step of the same turn.
      let release
      const held = new Promise(resolve => { release = resolve })
      scripts.set('hx-test-甲', [async () => { await held; return callChunks('m1', 'memory_list', {}) }, record => textChunks(`看到插话：${record.input.includes('hx-插话：顺便说一句') ? 'yes' : 'no'}`)])
      const steered = nextEvent(a.id, event => event.type === 'turn-end')
      const before = requestsOf('hx-test-甲').length
      await conductor.send(a.id, { text: 'hx-长任务' })
      await waitFor(() => requestsOf('hx-test-甲').length > before, 'held request')
      await conductor.steer(a.id, { text: 'hx-插话：顺便说一句', timeZone: 'Asia/Tokyo' })
      release()
      assert.equal((await steered).outcome, 'completed')
      assert.equal(nativeEvents(a.id).findLast(event => event.type === 'user/message' && flat(event.data) === 'hx-插话：顺便说一句').data.source.clientTimeZone, 'Asia/Tokyo', 'a steer carries its zone')
      assert.equal(timeline(a.id).filter(row => row.role === 'assistant').at(-1).content.text, '看到插话：yes')
      assert.ok(timeline(a.id).some(row => row.role === 'user' && row.content.steer && row.content.text === 'hx-插话：顺便说一句'))

      // A steered input the turn never read goes on from the queue once: next after a failed turn, held after a stop.
      const received = text => nativeEvents(a.id).filter(event => event.type === 'user/message' && flat(event.data) === text).length
      let fail
      const failing = new Promise((_resolve, reject) => { fail = reject })
      failing.catch(() => {})
      scripts.set('hx-test-甲', [() => failing, () => textChunks('接着答')])
      const failedAt = requestsOf('hx-test-甲').length
      let outcomes = []
      const stopOutcomes = conductor.subscribe(a.id, event => { if (event.type === 'turn-end') outcomes.push(event.outcome) })
      await conductor.send(a.id, { text: 'hx-会失败' })
      await waitFor(() => requestsOf('hx-test-甲').length > failedAt, 'request to fail')
      await conductor.steer(a.id, { text: 'hx-失败时没读到' })
      assert.equal(conductor.queue(a.id).inputs[0].steering, true)
      assert.equal(received('hx-失败时没读到'), 0)
      fail(Error('hx: model gone'))
      await waitFor(() => outcomes.length === 2, 'the unread input as a turn of its own')
      assert.deepEqual(outcomes, ['error', 'completed'])
      assert.equal(received('hx-失败时没读到'), 1, 'the model gets it once')
      assert.equal(timeline(a.id).filter(row => row.content.text === 'hx-失败时没读到').length, 1)
      outcomes = []
      scripts.set('hx-test-甲', [record => new Promise((resolve, reject) => record.signal.addEventListener('abort', () => reject(record.signal.reason), { once: true }))])
      const stoppedAt = requestsOf('hx-test-甲').length
      await conductor.send(a.id, { text: 'hx-插话后停止' })
      await waitFor(() => requestsOf('hx-test-甲').length > stoppedAt, 'request to stop after a steer')
      await conductor.steer(a.id, { text: 'hx-停止时没读到' })
      await conductor.interrupt(a.id)
      await waitFor(() => outcomes.length === 1, 'the stopped turn')
      await new Promise(resolve => setTimeout(resolve, 200))
      assert.deepEqual([outcomes, conductor.queue(a.id).paused, conductor.queue(a.id).inputs.map(input => [input.content.text, input.steering]), received('hx-停止时没读到')], [['interrupted'], true, [['hx-停止时没读到', undefined]], 0])
      await conductor.resumeQueue(a.id)
      await waitFor(() => outcomes.length === 2, 'the resumed input')
      assert.equal(received('hx-停止时没读到'), 1)
      stopOutcomes()

      // AC7 interrupt: the turn stops, the queue holds the next input until resumed.
      scripts.set('hx-test-甲', [record => new Promise((resolve, reject) => record.signal.addEventListener('abort', () => reject(record.signal.reason), { once: true }))])
      const stopped = nextEvent(a.id, event => event.type === 'turn-end')
      const beforeStop = requestsOf('hx-test-甲').length
      await conductor.send(a.id, { text: 'hx-会被停止' })
      await waitFor(() => requestsOf('hx-test-甲').length > beforeStop, 'request to stop')
      await conductor.send(a.id, { text: 'hx-排在后面' })
      assert.deepEqual(conductor.queue(a.id).inputs.map(input => input.content.text), ['hx-排在后面'])
      assert.deepEqual(await conductor.interrupt(a.id), { interrupted: true })
      assert.equal((await stopped).outcome, 'interrupted')
      assert.equal(timeline(a.id).at(-1).role, 'notice')
      assert.equal(conductor.queue(a.id).paused, true)
      await new Promise(resolve => setTimeout(resolve, 200))
      assert.equal(conductor.queue(a.id).inputs.length, 1, 'a stopped queue is not dispatched')
      const resumed = nextEvent(a.id, event => event.type === 'turn-end')
      await conductor.resumeQueue(a.id)
      assert.equal((await resumed).outcome, 'completed')
      assert.equal(timeline(a.id).filter(row => row.role === 'user').at(-1).content.text, 'hx-排在后面')

      // Inputs sent while a turn runs wait in the queue and go one by one, in order, without a resume.
      let releaseFirst
      const firstHeld = new Promise(resolve => { releaseFirst = resolve })
      scripts.set('hx-test-甲', [async () => { await firstHeld; return textChunks('第一条的回答') }, () => textChunks('第二条的回答')])
      let ends = 0
      const stopCounting = conductor.subscribe(a.id, event => { if (event.type === 'turn-end') ends += 1 })
      await conductor.send(a.id, { text: 'hx-排队第一条' })
      await conductor.send(a.id, { text: 'hx-排队第二条' })
      assert.deepEqual(conductor.queue(a.id).inputs.map(input => input.content.text), ['hx-排队第二条'])
      releaseFirst()
      await waitFor(() => ends === 2, 'both queued turns')
      stopCounting()
      assert.deepEqual(timeline(a.id).filter(row => row.role === 'assistant').slice(-2).map(row => row.content.text), ['第一条的回答', '第二条的回答'])
      assert.deepEqual(timeline(a.id).filter(row => row.role === 'user').slice(-2).map(row => row.content.text), ['hx-排队第一条', 'hx-排队第二条'])

      // AC7 approval and question: asked through the engine, answered through the conductor.
      for (const decision of ['allow', 'reject']) {
        scripts.set('hx-test-甲', [() => callChunks(`ap-${decision}`, 'hx_needs_approval', {}), () => textChunks(`审批结束 ${decision}`)])
        const asked = nextEvent(a.id, event => event.type === 'interaction')
        const done = nextEvent(a.id, event => event.type === 'turn-end')
        await conductor.send(a.id, { text: `hx-需要审批 ${decision}` })
        const { interaction } = await asked
        assert.equal(interaction.kind, 'approval')
        assert.equal(conductor.pendingInteractions(a.id).length, 1)
        conductor.respond(a.id, interaction.id, { decision })
        await done
        const result = timeline(a.id).findLast(row => row.role === 'tool_result')
        assert.match(result.content.text, decision === 'allow' ? /allowed-once/ : /rejected/)
        assert.equal(timeline(a.id).findLast(row => row.role === 'approval').content.outcome, decision === 'allow' ? 'allowed' : 'rejected')
      }
      scripts.set('hx-test-甲', [() => callChunks('q-1', 'ask_user_question', { questions: [{ id: 'color', question: '选哪个颜色？', options: [{ label: '红' }, { label: '蓝' }] }] }), () => textChunks('知道了')])
      const questioned = nextEvent(a.id, event => event.type === 'interaction')
      const answered = nextEvent(a.id, event => event.type === 'turn-end')
      await conductor.send(a.id, { text: 'hx-问我一个问题' })
      const { interaction: question } = await questioned
      assert.equal(question.kind, 'question')
      assert.throws(() => conductor.respond(a.id, question.id, { decision: 'allow' }), error => error.code === 'invalid-answer')
      conductor.respond(a.id, question.id, { answers: [{ id: 'color', selected: ['蓝'] }] })
      await answered
      assert.match(timeline(a.id).findLast(row => row.role === 'tool_result').content.text, /蓝/)
      assert.deepEqual(timeline(a.id).findLast(row => row.role === 'ask_user').content.answer, { answers: [{ id: 'color', selected: ['蓝'] }] })
      assert.deepEqual(question.questions, [{ id: 'color', question: '选哪个颜色？', options: [{ label: '红' }, { label: '蓝' }], multiSelect: false }], 'a DSH question reaches the partner interface in its own shape')

      // The chat's inputs: an image goes through the DSH attachment store and a
      // quote is read before the words; the timeline keeps both apart from them.
      const quotedRow = timeline(a.id).findLast(row => row.role === 'assistant')
      const pictured = nextEvent(a.id, event => event.type === 'turn-end')
      await conductor.send(a.id, { text: 'hx-看图', images: [{ mediaType: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', name: 'hx.png' }], quote: { messageId: quotedRow.id } })
      assert.equal((await pictured).outcome, 'completed')
      const pictureRequest = requestsOf('hx-test-甲').at(-1)
      const askedWith = pictureRequest.messages.findLast(message => message.role === 'user' && flat(message).includes('hx-看图'))
      assert.ok(askedWith.content.some(block => block.type === 'image'), 'the image reaches the model')
      assert.ok(flat(askedWith).startsWith(`（引用你之前的回复）\n> ${quotedRow.content.text}`), 'the quote comes before the words')
      const pictureRow = timeline(a.id).findLast(row => row.role === 'user')
      assert.deepEqual([pictureRow.content.text, pictureRow.content.images.length, pictureRow.content.quote.messageId], ['hx-看图', 1, quotedRow.id])
      // A picture a tool returns is kept with the conversation; the model reads it, the user sees it.
      scripts.set('hx-test-甲', [() => callChunks('draw-1', 'hx_draws', {}), () => textChunks('hx-画完了')])
      assert.equal((await turn(a.id, 'hx-画一张')).outcome, 'completed')
      const drawn = timeline(a.id).findLast(row => row.role === 'tool_result')
      assert.equal(drawn.content.text, 'hx 画好了')
      assert.equal(drawn.content.images?.length, 1, JSON.stringify(drawn.content))
      assert.match(conductor.chat(a.id).attachments().read(drawn.content.images[0]), /^iVBORw0KGgo/)
      // Any other file goes byte for byte through DSH's file store: the native
      // message carries a file block, and the model is given a path its tools can read.
      const filed = nextEvent(a.id, event => event.type === 'turn-end')
      await conductor.send(a.id, { text: 'hx-看文件', files: [{ data: Buffer.from('hx 文件内容\n').toString('base64'), name: 'hx-说明.md' }] })
      assert.equal((await filed).outcome, 'completed')
      const nativeFile = nativeEvents(a.id).findLast(event => event.type === 'user/message' && flat(event.data).includes('hx-看文件'))
      const fileBlock = nativeFile.data.content.find(block => block.type === 'file')
      assert.equal(fileBlock?.attachment.name, 'hx-说明.md', 'the native message carries the file')
      assert.equal(fs.readFileSync(api.attachments.fileHostPath(fileBlock.attachment), 'utf8'), 'hx 文件内容\n', 'DSH keeps the bytes verbatim')
      const fileRequest = requestsOf('hx-test-甲').at(-1).messages.findLast(message => message.role === 'user' && flat(message).includes('hx-看文件'))
      assert.match(flat(fileRequest), /\[File "hx-说明\.md" \(\d+ bytes, sha256:[0-9a-f]+\): verbatim read-only copy saved at ".+hx-说明\.md"\. Read that path with your file tools/, 'DSH gives the model the path of a read-only copy to read with its tools')
      assert.equal(timeline(a.id).findLast(row => row.role === 'user').content.files[0].name, 'hx-说明.md')

      // AC4 compaction: a real /compact on the partner's DSH session; the IDs stay and the next turn is normal.
      const agentA = ctx.agents.get(nativeA)
      await agentA.whenIdle()
      const summing = []
      const unwatch = conductor.subscribe(a.id, event => { if (event.type === 'compacting') summing.push(event.running) })
      const compacted = await api.commands.execute(agentA, '/compact', [], new AbortController().signal)
      await agentA.whenIdle()
      unwatch()
      assert.deepEqual(summing, [true, false], 'a compaction DSH starts itself is told while it runs')
      assert.equal(compacted?.result?.kind, 'success', JSON.stringify(compacted))
      assert.ok(agentA.session.snapshotEvents().some(event => event.type === 'compaction/summary'), 'dsh-compaction produced a summary')
      assert.equal((await turn(a.id, 'hx-压缩后的一轮')).outcome, 'completed')
      assert.equal(conductor.liveOf(a.id).handle.contextUse?.window, 200000)
      assert.deepEqual([canonical(a.id).id, canonical(a.id).engineSessionId], [canonicalA, nativeA])

      // Permission modes on a real DSH session: the route's mode is the session's DSH permission preset, taken at
      // once by the live session and set again before every turn, whatever was chosen on the session elsewhere.
      const presets = ctx.get('permissionPresets')
      assert.deepEqual(await conductor.engine('dsh').permissionModes(), ['ask', 'full'], 'this DSH has no Auto review to offer')
      const routeA = conductor.routeFor(canonical(a.id))
      const permissionNotes = () => timeline(a.id).filter(row => row.content.kind === 'permission-change').map(row => row.content.permission)
      await conductor.changeRoute(a.id, { ...routeA, permission: 'full' })
      assert.equal(presets.current(agentA.session), 'danger-full-access', 'the live session takes full access at once')
      assert.equal((await turn(a.id, 'hx-完全访问的一轮')).outcome, 'completed')
      await conductor.changeRoute(a.id, { ...routeA, permission: 'auto' })
      assert.equal(presets.current(agentA.session), 'workspace-write', 'a mode this DSH does not offer asks')
      await conductor.changeRoute(a.id, routeA)
      assert.deepEqual(permissionNotes(), ['full', 'auto', 'ask'], 'the timeline notes each change')
      presets.set(agentA.session, 'danger-full-access')
      assert.equal((await turn(a.id, 'hx-别处改过权限后的一轮')).outcome, 'completed')
      assert.equal(presets.current(agentA.session), 'workspace-write', 'the route decides before every turn')
      assert.deepEqual([canonical(a.id).id, canonical(a.id).engineSessionId], [canonicalA, nativeA], 'a permission mode keeps the native session')

      // AC12 history search: a sentence outside the handoff is found and read back; another partner finds nothing.
      const d = createPartner('hx-test-丁', 'hx-soul-D')
      const old = Date.now() - 86_400_000 * 30
      registry.appendMessage(d.canonicalSessionId, { role: 'user', content: { text: 'hx-旧事：我养过一只叫蓝鲸的猫，三岁。' }, source: 'user', createdAt: old })
      registry.appendMessage(d.canonicalSessionId, { role: 'assistant', content: { text: '记下了。' }, source: 'dsh', createdAt: old })
      for (let index = 0; index < 220; index += 1) {
        registry.appendMessage(d.canonicalSessionId, { role: 'user', content: { text: `闲聊第 ${index} 轮 ${'话'.repeat(80)}` }, source: 'user', createdAt: old + index * 1000 })
        registry.appendMessage(d.canonicalSessionId, { role: 'assistant', content: { text: `好的 ${'嗯'.repeat(80)}` }, source: 'dsh', createdAt: old + index * 1000 })
      }
      scripts.set('hx-test-丁', [
        () => callChunks('h1', 'history_search', { query: '蓝鲸' }),
        record => {
          const hit = JSON.parse(flat(record.messages.findLast(message => message.source?.form !== 'snapshot'))).hits[0]
          return callChunks('h2', 'history_read', { sessionId: hit.sessionId, seq: hit.seq, before: 0, after: 0 })
        },
        () => textChunks('想起来了'),
      ])
      await turn(d.id, '我以前养的猫叫什么？')
      const handoffRow = timeline(d.id).find(row => row.role === 'agent_switch')
      assert.ok(handoffRow && !handoffRow.content.handoff.includes('蓝鲸'), 'the sentence lies outside the handoff')
      const results = timeline(d.id).filter(row => row.role === 'tool_result').map(row => row.content.text)
      assert.match(results[0], /蓝鲸/)
      assert.match(results[1], /hx-旧事：我养过一只叫蓝鲸的猫，三岁。/)
      scripts.set('hx-test-乙', [() => callChunks('h3', 'history_search', { query: '蓝鲸' }), () => textChunks('没找到')])
      await turn(b.id, '你记得我以前养的猫吗')
      assert.deepEqual(JSON.parse(timeline(b.id).findLast(row => row.role === 'tool_result').content.text), { hits: [] })

      // AC9 overflow: the canonical session stays, the DSH session is rebuilt, the failed request is not sent again.
      const e = createPartner('hx-test-戊', 'hx-soul-E')
      await turn(e.id, 'hx-溢出前的一轮')
      const canonicalE = canonical(e.id).id, nativeE = canonical(e.id).engineSessionId
      overflowing.add('hx-test-戊')
      const rebuilt = nextEvent(e.id, event => event.type === 'message' && event.message.role === 'agent_switch')
      const failed = await turn(e.id, 'hx-这一轮会溢出')
      assert.deepEqual([failed.outcome, failed.fault], ['error', 'context-overflow'])
      const switchRow = (await rebuilt).message
      overflowing.delete('hx-test-戊')
      await waitFor(() => !conductor.liveOf(e.id).rebuilding, 'rebuild')
      const rebuiltSession = canonical(e.id)
      assert.equal(rebuiltSession.id, canonicalE)
      assert.notEqual(rebuiltSession.engineSessionId, nativeE)
      assert.deepEqual(registry.sessions(e.id).filter(row => row.role === 'history').map(row => row.engineSessionId), [nativeE])
      assert.equal(switchRow.content.toEngineSessionId, rebuiltSession.engineSessionId)
      const requestsBefore = requestsOf('hx-test-戊').length
      await new Promise(resolve => setTimeout(resolve, 300))
      assert.equal(requestsOf('hx-test-戊').length, requestsBefore, 'nothing is sent to the rebuilt session by itself')
      assert.ok(!nativeEvents(e.id).some(event => event.type === 'user/message'), 'the failed request was not replayed')
      await turn(e.id, 'hx-重建后的第一轮')
      const afterRebuild = requestsOf('hx-test-戊').at(-1)
      assert.ok(afterRebuild.input.includes('[交接]') && afterRebuild.input.includes('hx-这一轮会溢出') && afterRebuild.input.includes('hx-重建后的第一轮'))
      assert.deepEqual(nativeEvents(e.id).filter(event => event.type === 'user/message' && event.data.source.kind === 'user').map(event => flat(event.data)), ['hx-重建后的第一轮'])
      assert.equal(timeline(e.id).filter(row => row.role === 'user' && row.content.text === 'hx-这一轮会溢出').length, 1)

      // AC9 lost canonical session: two concurrent recoveries create exactly one replacement.
      const f = createPartner('hx-test-己', 'hx-soul-F')
      registry.db.run("DELETE FROM partner_session_links WHERE partner_id = ? AND role = 'canonical'", f.id)
      const [left, right] = await Promise.all([conductor.open(f.id), conductor.open(f.id)])
      assert.equal(left, right)
      const replacement = registry.sessions(f.id).filter(row => row.role === 'canonical')
      assert.equal(replacement.length, 1)
      assert.notEqual(replacement[0].id, f.canonicalSessionId)

      // Interactions whose requester passed no abort signal end with the turn
      // and with the session: stop, restart and release each cancel them, and
      // the Agent is freed so the partner opens again.
      const g = createPartner('hx-test-庚', 'hx-soul-G')
      const askWithoutSignal = async (tool, id, text) => {
        scripts.set('hx-test-庚', [() => callChunks(id, tool, {}), () => textChunks('作答之后的回答')])
        const asked = nextEvent(g.id, event => event.type === 'interaction')
        await conductor.send(g.id, { text })
        return (await within(asked, `${tool} interaction`)).interaction
      }
      const stoppedG = nextEvent(g.id, event => event.type === 'turn-end')
      await askWithoutSignal('hx_needs_approval_unsignaled', 'ns-1', 'hx-无信号审批时停止')
      await conductor.interrupt(g.id)
      assert.equal((await within(stoppedG, 'stop with an unsignaled approval pending')).outcome, 'interrupted')
      assert.equal(timeline(g.id).findLast(row => row.role === 'approval').content.outcome, 'cancelled')
      assert.deepEqual(conductor.pendingInteractions(g.id), [])

      await conductor.resumeQueue(g.id)
      const nativeG = canonical(g.id).engineSessionId
      await askWithoutSignal('hx_needs_approval_unsignaled', 'ns-2', 'hx-无信号审批时重启')
      await within(conductor.rebuild(g.id, { reason: 'compact' }), 'a rebuild with an unsignaled approval pending')
      assert.notEqual(canonical(g.id).engineSessionId, nativeG)
      assert.equal(ctx.agents.get(nativeG), undefined, 'the replaced Agent is released')
      assert.equal(timeline(g.id).findLast(row => row.role === 'approval').content.outcome, 'cancelled')
      assert.equal(timeline(g.id).at(-1).role, 'agent_switch')

      await conductor.resumeQueue(g.id)
      const rebuiltG = canonical(g.id).engineSessionId
      assert.equal((await askWithoutSignal('hx_asks_unsignaled', 'ns-3', 'hx-无信号提问时释放')).kind, 'question')
      await within(conductor.release(g.id), 'release with an unsignaled question pending')
      assert.equal(ctx.agents.get(rebuiltG), undefined, 'the released Agent is gone')
      assert.equal((await within(turn(g.id, 'hx-释放后再聊'), 'a turn after release')).outcome, 'completed')
      assert.equal(canonical(g.id).engineSessionId, rebuiltG, 'the partner reopens its own DSH session')

      fs.writeFileSync(join(root, 'seed.json'), JSON.stringify({ partners: [a.id, b.id], a: a.id, canonicalA, nativeA, turnsA: timeline(a.id).length }))
    } else if (phase === 'restart') {
      const seed = JSON.parse(fs.readFileSync(join(root, 'seed.json'), 'utf8'))
      assert.equal(ctx.agents.get(seed.nativeA), undefined, 'a restarted Host has no live partner Agent')
      // AC4 restart: the same canonical and DSH sessions continue, with the edited SOUL and A's own memory.
      assert.equal((await turn(seed.a, 'hx-重启后的一轮')).outcome, 'completed')
      assert.deepEqual([canonical(seed.a).id, canonical(seed.a).engineSessionId], [seed.canonicalA, seed.nativeA])
      const afterRestart = requestsOf('hx-test-甲').at(-1)
      assert.ok(afterRestart.system.includes('hx-soul-A-v2') && afterRestart.system.includes('hx-secret-A'))
      assert.ok(afterRestart.input.includes('hx-压缩后的一轮'), 'the resumed DSH session keeps its context')
      assert.ok(!afterRestart.input.includes(GLOBAL_MARKER))
      assert.match(stepReadings(seed.a).at(-1)[0], reading({ step: 1, timeZone: hostZone, zoned: false }), 'the clock is composed again on resume')
      // AC4 next day: no rollover; the same sessions answer, and the clock reads the next day.
      const realNow = Date.now
      const tomorrow = realNow() + 86_400_000
      Date.now = () => realNow() + 86_400_000
      try {
        assert.equal((await turn(seed.a, 'hx-次日的一轮')).outcome, 'completed')
      } finally { Date.now = realNow }
      assert.match(stepReadings(seed.a).at(-1)[0], new RegExp(`step 1: ${dateIn(hostZone, tomorrow)}T`), 'the next day\'s turn reads the next day\'s date')
      assert.deepEqual([canonical(seed.a).id, canonical(seed.a).engineSessionId], [seed.canonicalA, seed.nativeA])
      const days = timeline(seed.a).filter(row => row.role === 'user').slice(-2).map(row => row.createdAt)
      assert.ok(days[1] - days[0] >= 86_000_000, JSON.stringify(days))
      assert.equal(timeline(seed.a).length, seed.turnsA + 4)
    }
  } catch (error) {
    console.error(`partner engine ${phase} phase failed:`, error)
    process.exitCode = 1
  }
  await app.shutdown.shutdown(process.exitCode ?? 0)
}
