import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { alive, piProgram, programLog, until } from './program-stub.mjs'

// The Pi engine behind the partner conductor, against the scripted `pi` (pi-stub.mjs); the real one is never started.
// Each session has a process of its own, which gets the user's keys and the partner's tools through Vora's extension;
// what a partner is told is read again each turn; a tool call runs only once Vora allowed it; steers, stops,
// compaction, failures, other keys and an idle session each end as the interface promises, with no process left.
const isolation = createCheckEnvironment('check-partner-pi-engine')
const logPath = join(isolation.root, 'stub.log')
const log = programLog(logPath)
const dataDir = join(isolation.root, 'pi-data')
const env = { ...process.env, VORA_STUB_LOG: logPath, PI_MINE: 'hx-mine' }
const model = (id, extra = {}) => ({ id, name: id, contextWindow: 128_000, maxTokens: 8192, input: ['text'], ...extra })
const mine = { id: 'mine', name: 'Mine', key: '!hx$1', api: 'openai-completions', url: 'https://m.test/v1', models: [model('m1'), model('m1-flash')] }
const official = { id: 'deepseek-official', name: 'DeepSeek', key: 'hx-official', catalog: 'deepseek' }

let conductor = null
let engine = null
let registry = null
try {
  const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
  const { PartnerConductor } = await import('../packages/partners/core/engine/conductor.js')
  const { assertEngine } = await import('../packages/partners/core/engine/interface.js')
  const { PiEngine } = await import('../packages/partners/core/pi/engine.js')

  let keys = []
  const options = { binaryPath: piProgram(isolation.root), dataDir, env, keys: async () => keys, timeouts: { control: 700 } }
  engine = new PiEngine(options)
  assertEngine(engine)

  // ── models: those of the keys given to it ──
  assert.deepEqual(await engine.catalog(), { sources: [], fallback: null, failures: [] })
  assert.equal(log.spawned().length, 0, 'without a key nothing is started')
  keys = [mine, official]
  assert.deepEqual(await engine.catalog(), {
    sources: [
      { id: 'mine', name: 'Mine', models: [{ id: 'm1', name: 'm1' }, { id: 'm1-flash', name: 'm1-flash' }] },
      { id: 'deepseek-official', name: 'DeepSeek', models: [{ id: 'deepseek-flash', name: 'DeepSeek Flash' }, { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro' }] },
    ],
    fallback: { provider: 'mine', model: 'm1' }, small: { provider: 'mine', model: 'm1-flash' }, failures: [],
  })
  const named = efforts => efforts.map(id => ({ id, name: id }))
  assert.deepEqual(await engine.describeModel({ provider: 'mine', model: 'm1' }), { efforts: [] })
  assert.deepEqual(await engine.describeModel({ provider: 'deepseek-official', model: 'deepseek-flash' }), { efforts: named(['off', 'low', 'high', 'max']), defaultEffort: 'high' })
  const [first] = log.spawned()
  assert.deepEqual([first.agentDir, first.mine], [join(dataDir, 'agent'), null], 'apart from the user’s own Pi')
  const loaded = () => log.entries().filter(entry => entry.loaded).map(entry => entry.loaded)
  assert.deepEqual(loaded()[0].providers['vora-mine'].apiKey, '$!hx$$1', 'the key is no command and names no variable')
  assert.deepEqual(loaded()[0].providers.deepseek, { apiKey: 'hx-official' })
  assert.deepEqual(loaded()[0].setupLeft, [], 'nothing Pi starts gets the keys')
  assert.ok(!log.spawned().some(row => row.args.join(' ').includes('hx-official')))

  const bare = new PiEngine({ ...options, dataDir: join(isolation.root, 'bare'), env: { ...env, VORA_STUB_BARE: '1' } })
  assert.match((await bare.catalog()).failures[0].message, /没有加载 Vora 的扩展/, 'a Pi that would ask nothing is not used')
  await bare.shutdown()

  registry = new PartnerRegistry(join(isolation.pluginsHome, 'assistant'))
  const route = { engine: 'pi', provider: 'deepseek-official', model: 'deepseek-v4-pro', reasoningEffort: 'max' }
  const partner = registry.create({ name: 'hx-test-引', soul: 'hx-SOUL：说话简短。\n', capabilities: { models: [route] } })
  conductor = new PartnerConductor({
    registry, engines: [engine], defaultRoute: { engine: 'pi' },
    rules: () => ({ partnerPersona: 'hx-人设规则', partnerMemory: 'hx-记忆规则', mainRules: '' }), report: () => {},
  })
  const events = []
  conductor.subscribe(partner.id, event => events.push(event))
  const ends = () => events.filter(event => event.type === 'turn-end')
  const sessionId = partner.canonicalSessionId
  const rows = () => registry.messages(sessionId)
  const idle = () => until(() => !conductor.activity(partner.id).running, 'idle')
  const pending = () => conductor.pendingInteractions(partner.id)
  const start = async text => {
    const ended = ends().length
    await conductor.send(partner.id, { text, timeZone: 'Asia/Shanghai' })
    return async () => {
      await until(() => ends().length > ended, `the turn of ${text}`)
      await idle()
      return ends().at(-1)
    }
  }
  const turnOf = async text => (await start(text))()
  const newRows = async run => { const before = rows().length; await run(); return rows().slice(before) }
  const turns = () => log.entries().filter(entry => entry.turn).map(entry => entry.turn)
  const answer = async (toolName, decision) => {
    await until(() => pending().length === 1, `the approval of ${toolName}`)
    assert.equal(pending()[0].toolName, toolName)
    await conductor.respond(partner.id, pending()[0].id, { decision })
  }
  const speaking = async run => { const seen = events.length; const done = await run(); await until(() => events.slice(seen).some(event => event.type === 'delta'), 'the first words'); return done }

  // ── a session and its first turn ──
  assert.equal((await turnOf('你好')).outcome, 'completed')
  assert.deepEqual([turns()[0].model, turns()[0].level], ['deepseek/deepseek-v4-pro', 'max'])
  for (const part of ['hx-人设规则', 'hx-SOUL：说话简短', 'hx-记忆规则']) assert.ok(turns()[0].partner.includes(part), `the session is told ${part}`)
  assert.match(turns()[0].message, /^<current-time time-zone="Asia\/Shanghai">[\s\S]*\n\n你好$/)
  assert.equal(rows().at(-1).content.text, '收到：你好')
  assert.deepEqual(rows().at(-1).content.usage, { inputTokens: 100, cacheReadTokens: 30, outputTokens: 20 })
  const session = log.spawned().at(-1)
  assert.equal(session.cwd, registry.home(partner.id).workspace)
  assert.equal(registry.session(sessionId).engineSessionId, session.args[session.args.indexOf('--session-id') + 1])
  assert.ok(session.args.includes('--no-extensions') && session.args.includes('--no-approve') && session.args.includes('builtin:mcp'))
  assert.equal(loaded().at(-1).mcp.exposure, 'direct')
  registry.update(partner.id, { soul: 'hx-SOUL 改过。\n' })
  await turnOf('再说')
  assert.ok(turns().at(-1).partner.includes('hx-SOUL 改过'))
  assert.equal(log.spawned().at(-1).pid, session.pid, 'in the same process')

  // ── its own folder and the partner's tools unasked, anything else asked ──
  const work = await newRows(async () => {
    const done = await start('[tools] 都来一遍')
    await answer('read', 'reject')
    await answer('exec', 'allow')
    assert.equal((await done()).outcome, 'completed')
  })
  assert.deepEqual(work.map(row => [row.role, row.content.name ?? null]), [
    ['user', null], ['thinking', null], ['assistant', null], ['tool_use', 'read'], ['tool_result', null], ['tool_use', 'file_change'], ['tool_result', null],
    ['tool_use', 'read'], ['approval', null], ['tool_result', null], ['tool_use', 'exec'], ['approval', null], ['tool_result', null], ['tool_use', 'memory_list'], ['tool_result', null], ['assistant', null],
  ])
  const results = work.filter(row => row.role === 'tool_result').map(row => row.content)
  assert.deepEqual([results[2].isError, results[3].text], [true, 'a\u2028b'])
  assert.match(results[4].text, /"entries"/)
  assert.equal(work.at(-1).content.usage.inputTokens, 200, 'every request of the turn counts')
  let done = await start('[bash] 停')
  await until(() => pending().length === 1, 'the approval')
  await conductor.interrupt(partner.id)
  assert.equal((await done()).outcome, 'interrupted')
  assert.equal(pending().length, 0)

  // ── steers: read in the turn, and one that came too late for it ──
  for (const mark of ['[slow]', '[slow][late]']) {
    done = await speaking(() => start(`${mark} 一`))
    await conductor.send(partner.id, { text: '插一句' })
    await conductor.steerQueued(partner.id, registry.queue(sessionId).inputs[0].id)
    assert.equal((await done()).outcome, 'completed')
    assert.deepEqual(rows().slice(-3).map(row => row.content.text), ['慢慢来', '插一句', mark === '[slow]' ? '收到插话' : '收到：插一句'])
    assert.equal(registry.queue(sessionId).inputs.length, 0)
  }
  done = await speaking(() => start('[slow] 停'))
  await conductor.interrupt(partner.id)
  assert.equal((await done()).outcome, 'interrupted')
  assert.deepEqual(log.entries().filter(entry => ['clear_queue', 'abort'].includes(entry.received?.type)).slice(-2).map(entry => entry.received.type), ['clear_queue', 'abort'])

  // ── failures ──
  assert.equal((await turnOf('[key] 一')).error.code, 'INVALID_CREDENTIAL')
  assert.equal((await turnOf('[long] 一')).error.code, 'pi-max-tokens')
  assert.equal((await turnOf('[die] 一')).outcome, 'error')
  assert.equal((await turnOf('还在吗')).outcome, 'completed')
  assert.notEqual(log.spawned().at(-1).pid, session.pid)
  assert.equal(log.spawned().at(-1).args.join(' '), session.args.join(' '), 'the same session')

  // ── other keys: a new process with them, and a key taken away ──
  keys = [mine, { ...official, key: 'hx-new' }]
  engine.renew()
  await turnOf('换了密钥')
  assert.equal(loaded().at(-1).providers.deepseek.apiKey, 'hx-new')
  keys = [mine]
  engine.renew()
  assert.equal((await turnOf('没有密钥')).error.code, 'model-unavailable')

  // ── a list kept from before the keys changed ──
  const later = new PiEngine({ ...options, keys: async () => [official] })
  assert.deepEqual((await later.catalog()).sources.map(source => source.id), ['deepseek-official'])
  await later.shutdown()

  // ── one answer aside ──
  engine.forgetModels()
  const ask = (prompt, signal = new AbortController().signal) => engine.completeText({ route: { provider: 'mine', model: 'm1-flash' }, system: 'hx-SYSTEM', prompt, signal })
  assert.equal(await ask('起个名'), '收到：起个名')
  assert.deepEqual([turns().at(-1).system, turns().at(-1).partner, turns().at(-1).model], ['hx-SYSTEM', null, 'vora-mine/m1-flash'])
  assert.ok(log.spawned().at(-1).args.includes('--no-tools'))
  await assert.rejects(ask('[key] x'), { code: 'INVALID_CREDENTIAL' })
  const stop = new AbortController()
  const stopped = assert.rejects(ask('[slow] x', stop.signal), { name: 'AbortError' })
  setTimeout(() => stop.abort(), 300)
  await stopped

  await conductor.close()
  await engine.shutdown()
  for (const row of log.spawned()) await until(() => !alive(row.pid), `pi ${row.pid} to exit`)
  assert.deepEqual(existsSync(join(dataDir, 'instructions')) ? readdirSync(join(dataDir, 'instructions')) : [], [])
  console.log('check-partner-pi-engine: ok')
} finally {
  await conductor?.close()
  await engine?.shutdown()
  registry?.close()
  isolation.remove()
}
