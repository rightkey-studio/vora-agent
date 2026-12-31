import { codexProgram, stubProgram } from './program-stub.mjs'
import { codexLoginCommand } from '../packages/partners/core/codex/discovery.js'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCheckEnvironment } from './isolated-environment.mjs'

// Codex beside DSH, against the scripted app-server
// (scripts/codex-app-server-stub.mjs); the real Codex is never started.
// The engine alone: the user's /compact runs Codex's own thread compaction
// (done, failed, stopped, never started), a turn's files are written into the
// partner's workspace and named as Cindy's referenced paths, a planted link is
// refused, and a signed-out Codex offers no models but says how to sign in to
// the program that was found (its desktop app, or its login command by full path).
// On a real Web Host (DSH engine, model stub) with the partner runtime looking
// for Codex at one location: Codex missing is listed with the reason and
// cannot be chosen; installed meanwhile, it is found on the next read of the
// model list; choosing a model of the other engine only registers the switch,
// and choosing the running engine again cancels it without touching the
// session (its work mode kept); the next message makes the switch (DSH to
// Codex and back), with an expandable agent_switch row naming the model that
// answers from then on and the handoff in front of that message on the new
// engine only; while a switch waits, the settings go by the engine the next
// message goes to (a work mode chosen then is part of the switch, the
// quick model is that engine's); a switch that fails keeps the message
// queued and is made on resume;
// Vora stays on DSH and her product contracts refuse another engine; a Codex
// session (no partner) runs in a registered project without partner identity
// or tools, stays on Codex, and leaves the project untouched.
const script = fileURLToPath(import.meta.url)
function stubLog(path, { keep = false } = {}) {
  if (!keep) writeFileSync(path, '')
  const entries = () => readFileSync(path, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
  const received = () => entries().filter(entry => entry.received).map(entry => entry.received)
  return {
    entries,
    requests: method => received().filter(message => message.method === method),
    spawned: () => entries().filter(entry => entry.spawn).map(entry => entry.spawn),
  }
}

// Antigravity is not installed in this check either; its own check covers how it is listed.
const codexFailures = model => model.catalog.failures.filter(failure => failure.engine === 'codex')
const alive = pid => { try { process.kill(pid, 0); return true } catch (error) { return error.code !== 'ESRCH' } }
const until = async (condition, what, timeoutMs = 10_000) => {
  const deadline = Date.now() + timeoutMs
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`)
    await new Promise(resolveWait => setTimeout(resolveWait, 10))
  }
}

if (process.argv[2] === 'host') await host(process.argv[3])
else {
  await engineAlone()
  const isolation = createCheckEnvironment('check-partner-codex-switch')
  try {
    const child = spawnSync(process.execPath, [script, 'host', isolation.root], { stdio: 'inherit', env: process.env, timeout: 300_000 })
    assert.equal(child.status, 0, 'host phase failed')
    // The Host's shutdown stopped Codex with it.
    for (const pid of stubLog(join(isolation.root, 'stub.log'), { keep: true }).spawned()) await until(() => !alive(pid), `stub ${pid} to exit`)
  } finally { isolation.remove() }
  console.log('partner codex switch passed: /compact as Codex\'s own thread compaction in place (done, failed, stopped, not started, nothing to compact on a new thread) with the next turn unaffected, files written byte for byte into the workspace and named in the turn as Cindy\'s referenced paths, a planted link refused, a signed-out Codex listed with how to sign in to the program found; on a Web Host Codex missing listed with the reason and refused, found once installed, a model of the other engine registered without cost and cancelled by choosing the running engine again with the work mode kept, switched by the next message from DSH to Codex and back with an expandable agent_switch row naming the answering model and the handoff in front of that message only, settings going by the waiting switch\'s engine, a failed switch keeping the message queued until resumed, Vora on DSH and her product contracts refusing another engine, the Settings · Model engines row naming the program, the account and the partners on Codex, a disconnect that stops Codex, takes its models away and refuses its partners until restored, and no process left; a project task started on Codex with no partner identity or tools, offered every engine\'s models, a title from the first line, its files beside it and none in the project, switched to DSH (project instructions, no partner identity) and back with a handoff each way, deleted with its timeline, and a dialogue task on DSH in a directory of its own that goes with it')
}

async function engineAlone() {
  const isolation = createCheckEnvironment('check-partner-codex-switch-engine')
  const log = stubLog(join(isolation.root, 'stub.log'))
  const compactMode = join(isolation.root, 'compact-mode')
  const program = codexProgram(isolation.root)
  const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
  const { PartnerConductor, PARTNER_ENGINE_FILES } = await import('../packages/partners/core/engine/conductor.js')
  const { CodexEngine, CODEX_ENGINE_ID } = await import('../packages/partners/core/codex/engine.js')
  const { referencedFilesText } = await import('../packages/partners/core/engine/turn-input.js')
  const { codexApp, codexSignIn } = await import('../packages/partners/core/codex/discovery.js')
  const env = { ...process.env, CODEX_STUB_MODE: 'ready', CODEX_STUB_LOG: join(isolation.root, 'stub.log'), CODEX_STUB_COMPACT: compactMode }
  const engine = new CodexEngine({ binaryPath: program, env, timeouts: { turn: 800, control: 800 } })
  const registry = new PartnerRegistry(join(isolation.dataHome, 'assistant'))
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: CODEX_ENGINE_ID }, rules: () => ({ partnerPersona: '', partnerMemory: '', mainRules: '' }), report: () => {} })
  try {
    const partner = registry.create({ name: 'hx-test-压', capabilities: { models: [{ engine: CODEX_ENGINE_ID, provider: 'codex', model: 'gpt-5.5-codex' }] } })
    const events = []
    conductor.subscribe(partner.id, event => events.push(event))
    const rows = () => registry.messages(registry.get(partner.id).canonicalSessionId)
    const turnOf = async (text, extra = {}) => {
      const ended = events.filter(event => event.type === 'turn-end').length
      await conductor.send(partner.id, { text, ...extra })
      await until(() => events.filter(event => event.type === 'turn-end').length > ended, `the turn of ${text}`)
      await until(() => !conductor.activity(partner.id).running, 'idle')
      return events.filter(event => event.type === 'turn-end').at(-1)
    }

    // Nothing to compact yet: no native session, then a thread that never had a turn.
    assert.deepEqual(await conductor.compact(partner.id), { compacted: false })
    await conductor.open(partner.id)
    assert.deepEqual(await conductor.compact(partner.id), { compacted: false }, 'a thread without a turn has nothing to compact')
    assert.equal(log.requests('thread/compact/start').length, 0)
    assert.equal((await turnOf('第一句')).outcome, 'completed')

    // D-204: Codex compacts its own thread in place; only the host's note reaches the timeline.
    const threadId = registry.session(registry.get(partner.id).canonicalSessionId).engineSessionId
    const before = rows().length
    assert.deepEqual(await conductor.compact(partner.id), { compacted: true })
    assert.deepEqual(log.requests('thread/compact/start').map(message => message.params), [{ threadId }])
    assert.deepEqual(rows().slice(before).map(row => [row.role, row.content.kind]), [['notice', 'compacted']], 'the compaction turn writes nothing of its own')
    assert.equal(registry.session(registry.get(partner.id).canonicalSessionId).engineSessionId, threadId, 'the same thread after compaction')
    assert.equal((await turnOf('压缩之后 [plain]')).outcome, 'completed', 'the next turn is not taken for an orphan of the compaction')
    assert.equal(rows().at(-1).content.text, '收到：压缩之后 [plain]')

    writeFileSync(compactMode, 'fail')
    const afterFail = rows().length
    await assert.rejects(conductor.compact(partner.id), error => error.code === 'compaction-failed' && error.message.includes('compaction failed upstream'))
    assert.equal(rows().length, afterFail, 'a failed compaction notes nothing')

    // A stop ends a compaction like a stopped turn: Codex is asked to interrupt its turn.
    writeFileSync(compactMode, 'hang')
    const hanging = conductor.compact(partner.id)
    await until(() => log.entries().some(entry => entry.compact?.behavior === 'hang') && conductor.activity(partner.id).running, 'the compaction running')
    await conductor.interrupt(partner.id)
    assert.deepEqual(await hanging, { compacted: false, stopped: true })
    assert.equal(rows().at(-1).content.kind, 'interrupted')
    assert.equal(log.requests('turn/interrupt').length, 1, 'the compaction turn is interrupted in Codex')
    assert.equal(conductor.queue(partner.id).reason, 'stopped')
    await conductor.resumeQueue(partner.id)

    // A compaction Codex accepts but never starts fails within the turn limit.
    writeFileSync(compactMode, 'silent')
    await assert.rejects(conductor.compact(partner.id), error => error.code === 'compaction-failed' && error.message.includes('ChatGPT 没有开始压缩'))
    writeFileSync(compactMode, 'ok')
    assert.equal((await turnOf('再来 [plain]')).outcome, 'completed')

    // D-204: a file is written into the workspace under its own name and named in the turn (Cindy's referenced paths).
    const bytes = Buffer.from('hx 笔记：第一行\n第二行\n')
    const sent = await turnOf('看看这个 [plain]', { files: [{ name: '../hx 笔记.txt', data: bytes.toString('base64') }] })
    assert.equal(sent.outcome, 'completed')
    const workspace = registry.home(partner.id).workspace
    const staged = join(workspace, PARTNER_ENGINE_FILES, createHash('sha256').update(bytes).digest('hex').slice(0, 16), '_hx 笔记.txt')
    assert.deepEqual(readFileSync(staged), bytes, 'the file byte for byte, its name one path segment')
    const fileTurn = log.requests('turn/start').at(-1)
    assert.deepEqual(fileTurn.params.input.slice(1), [{ type: 'text', text: referencedFilesText([{ name: '_hx 笔记.txt', path: staged }], '看看这个 [plain]', 'Codex'), text_elements: [] }])
    assert.equal(referencedFilesText([{ name: 'a.txt', path: '/w/a.txt' }], '读一下', 'Codex'), '# Files mentioned by the user:\n\n## a.txt: /w/a.txt\n\n## My request for Codex:\n读一下')
    assert.equal(rows().filter(row => row.role === 'user').at(-1).content.text, '看看这个 [plain]', 'the timeline keeps the user\'s words')

    // A link planted where files go is refused; nothing is written through it.
    const elsewhere = join(isolation.root, 'elsewhere')
    mkdirSync(elsewhere)
    rmSync(join(workspace, PARTNER_ENGINE_FILES), { recursive: true })
    symlinkSync(elsewhere, join(workspace, PARTNER_ENGINE_FILES), process.platform === 'win32' ? 'junction' : 'dir')
    await conductor.send(partner.id, { text: '再看一个', files: [{ name: 'b.txt', data: Buffer.from('b').toString('base64') }] })
    await until(() => rows().at(-1).content.kind === 'send-failed', 'the refused file')
    assert.match(rows().at(-1).content.message, /不是普通目录/)
    assert.deepEqual(readdirSync(elsewhere), [])
    assert.equal(conductor.queue(partner.id).inputs.length, 1, 'the message stays queued')
    unlinkSync(join(workspace, PARTNER_ENGINE_FILES))
    const ended = events.filter(event => event.type === 'turn-end').length
    await conductor.resumeQueue(partner.id)
    await until(() => events.filter(event => event.type === 'turn-end').length > ended, 'the resumed file turn')

    // Signed out: no models, and how to sign in to the Codex that was found, by its full path:
    // the one a desktop app ships is not on the terminal's PATH.
    const signedOut = new CodexEngine({ binaryPath: program, env: { ...env, CODEX_STUB_MODE: 'signed-out' } })
    assert.deepEqual(await signedOut.catalog(), { sources: [], fallback: null, failures: [{ id: 'codex', name: 'ChatGPT', code: 'signed-out', message: `ChatGPT 还没有登录。在终端运行 ${codexLoginCommand(program)} 后再试`, action: `在终端运行 ${codexLoginCommand(program)} 后再打开` }] })
    assert.deepEqual(await signedOut.account(), { account: null, requiresOpenaiAuth: true }, 'the Settings · Model engines row reads nobody signed in')
    assert.deepEqual(codexApp('/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex'), { name: 'ChatGPT', bundle: '/Applications/ChatGPT.app' })
    assert.equal(codexApp('/usr/local/bin/codex'), null)
    assert.equal(codexLoginCommand("/Users/hx a/codex"), "'/Users/hx a/codex' login")
    await signedOut.shutdown()
    assert.equal(codexSignIn('/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex'), '在 ChatGPT 桌面版里登录，或在终端运行 /Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex login')
    assert.equal(codexSignIn('/Applications/Codex.app/Contents/Resources/codex'), '在 Codex 桌面版里登录，或在终端运行 /Applications/Codex.app/Contents/Resources/codex login')
    assert.equal(codexSignIn("/Users/hx a/it's/codex"), "在终端运行 '/Users/hx a/it'\\''s/codex' login", 'a path the shell would split is quoted')
  } finally {
    await conductor.close()
    await engine.shutdown()
    registry.close()
    for (const pid of log.spawned()) await until(() => !alive(pid), `stub ${pid} to exit`)
    isolation.remove()
  }
}

async function host(root) {
  const { startPartnerHost } = await import('./partner-host.mjs')
  const { createPartnerRpc } = await import('../packages/partners/partner-rpc.js')
  const { CODEX_DISCONNECTED_MESSAGE, CODEX_MISSING_MESSAGE } = await import('../packages/partners/runtime.mjs')
  const bin = join(root, 'codex-bin')
  mkdirSync(bin)
  const log = stubLog(join(root, 'stub.log'))
  const location = join(bin, process.platform === 'win32' ? 'codex.exe' : 'codex')
  const runtime = await startPartnerHost({
    codex: { searchPath: false, appLocations: [location], env: { CODEX_STUB_MODE: 'ready', CODEX_STUB_LOG: join(root, 'stub.log'), DSH_RUNTIME_ROOT: process.env.DSH_RUNTIME_ROOT } },
  })
  const { ctx, registry, conductor, feed, settings, engines, requests } = runtime
  const rpc = createPartnerRpc({ registry, conductor, feed, settings, engines })
  try {
    const partner = registry.create({ name: 'hx-test-换' })
    const sessionId = () => registry.get(partner.id).canonicalSessionId
    const rows = () => registry.messages(sessionId())
    const events = []
    conductor.subscribe(partner.id, event => events.push(event))
    const ends = () => events.filter(event => event.type === 'turn-end').length
    const turnOf = async text => {
      const ended = ends()
      await rpc('partners/send', { chatId: partner.id, clientId: `hx-${ends()}-${text.length}`, text })
      await until(() => ends() > ended, `the turn of ${text}`, 30_000)
      await until(() => !conductor.activity(partner.id).running, 'idle')
    }

    // Codex missing: listed with the reason, its models cannot be chosen, DSH works as before.
    const missingStatus = await rpc('partners/engines', {})
    assert.deepEqual(missingStatus.codex, { state: 'missing', program: null, account: null, ownConfig: false, partners: [] }, 'the Settings · Model engines row: Codex not found')
    assert.equal(missingStatus.dsh.state, 'connected')
    await assert.rejects(rpc('partners/engines', { partnerId: partner.id }), { code: 'bad-request' })
    let model = await rpc('partners/model', { chatId: partner.id })
    assert.equal(model.route.engine, 'dsh')
    assert.deepEqual([model.engine, model.pending], ['dsh', false])
    assert.ok(model.catalog.sources.some(source => source.engine === 'dsh' && source.id === 'hx-stub'), 'the DSH sources, by engine')
    assert.deepEqual(codexFailures(model), [{ engine: 'codex', id: 'codex', name: 'ChatGPT', code: 'missing', message: CODEX_MISSING_MESSAGE, action: '安装 ChatGPT 桌面版或 Codex 命令行工具后再打开' }])
    await assert.rejects(rpc('partners/model/set', { chatId: partner.id, engine: 'codex', provider: 'codex', model: 'gpt-5.5-codex' }), error => error.code === 'engine-unavailable' && error.message === CODEX_MISSING_MESSAGE)
    await turnOf('hx 第一句，在 DSH 上')
    assert.equal(rows().at(-1).engine, 'dsh')
    assert.equal(log.spawned().length, 0, 'nothing of Codex started')

    // Installed meanwhile: found on the next read of the model list.
    codexProgram(bin)
    model = await rpc('partners/model', { chatId: partner.id })
    assert.deepEqual(codexFailures(model), [])
    assert.deepEqual(model.catalog.sources.find(source => source.engine === 'codex'), { engine: 'codex', id: 'codex', name: 'ChatGPT', fallback: 'gpt-5.5-codex', models: [{ id: 'gpt-5.5-codex', name: 'GPT-5.5 Codex', description: '默认模型' }, { id: 'gpt-5.5-mini', name: 'GPT-5.5 Mini', description: '更快' }, { id: 'gpt-5.4', name: 'gpt-5.4', description: '上一代' }] })
    assert.deepEqual((await rpc('partners/model/describe', { chatId: partner.id, engine: 'codex', provider: 'codex', model: 'gpt-5.5-codex' })).efforts.map(row => row.id), ['low', 'medium', 'high'])

    // A DSH work mode other than the default, which choosing back and forth must keep.
    const otherMode = model.workModes.find(mode => mode.id !== 'standard')
    assert.ok(otherMode, `another work mode exists: ${JSON.stringify(model.workModes)}`)
    await rpc('partners/work-mode/set', { partnerId: partner.id, preset: otherMode.id })
    const dshModel = model.catalog.sources.find(source => source.engine === 'dsh' && source.id === 'hx-stub').models.find(row => row.id === 'hx-stub-model')

    // Choosing back and forth only registers the switch: no row, no thread, the session stays on DSH.
    // Choosing the running engine again is Cindy's same-engine no-op: it cancels the switch and
    // keeps the session as it was, its work mode and native session included.
    const dshRoute = registry.session(sessionId()).route
    assert.equal(dshRoute.preset, otherMode.id)
    const dshNativeBefore = registry.session(sessionId()).engineSessionId
    const rowsBefore = rows().length
    let view = await rpc('partners/model/set', { chatId: partner.id, engine: 'codex', provider: 'codex', model: 'gpt-5.5-mini' })
    assert.deepEqual(view, { route: { engine: 'codex', provider: 'codex', model: 'gpt-5.5-mini' }, engine: 'dsh', pending: true })
    view = await rpc('partners/model/set', { chatId: partner.id, engine: 'dsh', provider: dshRoute.provider ?? 'hx-stub', model: dshRoute.model ?? 'hx-stub-model' })
    assert.equal(view.pending, false, 'choosing the running engine again cancels the switch')
    assert.deepEqual([registry.session(sessionId()).route.preset, view.route.preset], [otherMode.id, otherMode.id], 'cancelling keeps the work mode')
    assert.equal(registry.session(sessionId()).engineSessionId, dshNativeBefore, 'cancelling rebuilds nothing')
    assert.deepEqual(rows().slice(rowsBefore).filter(row => row.role === 'agent_switch'), [], 'cancelling leaves no switch or rebuild row')
    view = await rpc('partners/model/set', { chatId: partner.id, engine: 'codex', provider: 'codex', model: 'gpt-5.5-codex', reasoningEffort: 'high' })
    assert.deepEqual(view, { route: { engine: 'codex', provider: 'codex', model: 'gpt-5.5-codex', reasoningEffort: 'high' }, engine: 'dsh', pending: true })
    assert.deepEqual(rows().slice(rowsBefore).filter(row => row.role === 'agent_switch'), [])
    // What Vora asks for itself, a name (title.js) or the profile (profile-study.js), runs on a thread that is not kept.
    const keptThreads = () => log.requests('thread/start').filter(message => !message.params.ephemeral)
    assert.equal(keptThreads().length, 0, 'no Codex thread before the next message')
    assert.equal(registry.session(sessionId()).engine, 'dsh')
    assert.equal(conductor.engineStatus(partner.id).id, 'codex', 'the next message goes to Codex')

    // A switch that fails keeps the message queued; resuming makes it.
    await conductor.engines.get('codex').host.shutdown('hx: the catalog process goes')
    const failure = join(bin, 'fail.mjs')
    writeFileSync(failure, 'process.exit(9)')
    stubProgram(bin, 'codex', failure)
    const dshNative = registry.session(sessionId()).engineSessionId
    await rpc('partners/send', { chatId: partner.id, clientId: 'hx-switch-1', text: 'hx 第二句 [plain]' })
    await until(() => rows().at(-1)?.content.kind === 'switch-failed', 'the failed switch')
    assert.equal(rows().at(-1).content.engine, 'codex')
    assert.deepEqual(conductor.queue(partner.id).inputs.map(input => input.clientId), ['hx-switch-1'])
    assert.equal(conductor.queue(partner.id).reason, 'delivery-failed')
    assert.equal(registry.session(sessionId()).engineSessionId, dshNative, 'the session still records its DSH handle')
    codexProgram(bin)
    const ended = ends()
    const catalogReads = log.requests('model/list').length
    await rpc('partners/queue/resume', { chatId: partner.id })
    await until(() => ends() > ended, 'the switched turn', 30_000)
    await until(() => !conductor.activity(partner.id).running, 'idle')

    // AC2 · DSH → Codex: one expandable agent_switch row, the handoff in front of this message only.
    const toCodex = rows().filter(row => row.role === 'agent_switch' && row.content.reason === 'engine-switch')
    assert.equal(toCodex.length, 1)
    const [switchRow] = toCodex
    assert.deepEqual([switchRow.content.reason, switchRow.content.fromEngine, switchRow.content.route.engine, switchRow.content.fromEngineSessionId], ['engine-switch', 'dsh', 'codex', dshNative])
    assert.equal(switchRow.content.modelName, 'GPT-5.5 Codex', 'the row names the model that answers from now on (U-035)')
    assert.equal(log.requests('model/list').length, catalogReads, 'by the name it was chosen by, without reading the catalog again (B-010)')
    assert.match(switchRow.content.handoff, /^\[交接\] 用户更换了执行引擎/)
    assert.ok(switchRow.content.handoff.includes('hx 第一句，在 DSH 上'), 'the handoff carries the DSH conversation')
    const session = registry.session(sessionId())
    assert.deepEqual([session.engine, session.engineSessionId === switchRow.content.toEngineSessionId, session.route], ['codex', true, { engine: 'codex', provider: 'codex', model: 'gpt-5.5-codex', reasoningEffort: 'high' }])
    const [firstCodexTurn] = log.requests('turn/start')
    assert.equal(firstCodexTurn.params.input[0].text, switchRow.content.handoff, 'the handoff leads the first Codex input')
    assert.match(firstCodexTurn.params.input[1].text, /^<current-time /)
    assert.equal(firstCodexTurn.params.input[2].text, 'hx 第二句 [plain]')
    assert.deepEqual([firstCodexTurn.params.model, firstCodexTurn.params.effort], ['gpt-5.5-codex', 'high'])
    const user = rows().filter(row => row.role === 'user').at(-1)
    assert.deepEqual([user.content.text, user.engine], ['hx 第二句 [plain]', 'codex'], 'the timeline keeps the user\'s own words')
    assert.deepEqual([rows().at(-1).role, rows().at(-1).content.text, rows().at(-1).engine], ['assistant', '收到：hx 第二句 [plain]', 'codex'])
    await turnOf('hx 第三句 [plain]')
    assert.equal(log.requests('turn/start').at(-1).params.input.length, 2, 'the next Codex turn has no handoff')

    // AC2 · Codex → DSH, starting in DSH's default work mode (D-205).
    const codexThread = registry.session(sessionId()).engineSessionId
    view = await rpc('partners/model/set', { chatId: partner.id, engine: 'dsh', provider: 'hx-stub', model: 'hx-stub-model' })
    assert.deepEqual(view, { route: { engine: 'dsh', preset: 'standard', provider: 'hx-stub', model: 'hx-stub-model' }, engine: 'codex', pending: true })
    // While the switch waits, every settings page goes by the engine the next message goes to, as the
    // picker does: a work mode chosen then is part of the switch, and nothing is rebuilt.
    const waitingRows = rows().length
    assert.deepEqual((await rpc('partners/model', { chatId: partner.id })).workModes.map(mode => mode.id), model.workModes.map(mode => mode.id), 'the work modes of DSH')
    view = await rpc('partners/work-mode/set', { partnerId: partner.id, preset: otherMode.id })
    assert.deepEqual(view, { route: { engine: 'dsh', preset: otherMode.id, provider: 'hx-stub', model: 'hx-stub-model' }, engine: 'codex', pending: true })
    assert.deepEqual([registry.session(sessionId()).engineSessionId, registry.session(sessionId()).route.engine, rows().length], [codexThread, 'codex', waitingRows], 'the Codex session is left as it is')
    const quick = await rpc('partners/quick-model', { partnerId: partner.id })
    assert.deepEqual([quick.route.engine, quick.available, quick.catalog.sources.map(source => source.id)], ['dsh', true, model.catalog.sources.map(source => source.id)], 'the quick model of DSH, any engine to choose from')
    const asked = requests.length
    await turnOf('hx 第四句，回到 DSH')
    const back = rows().filter(row => row.role === 'agent_switch').at(-1)
    assert.deepEqual([back.content.reason, back.content.fromEngine, back.content.route.engine, back.content.fromEngineSessionId], ['engine-switch', 'codex', 'dsh', codexThread])
    assert.deepEqual([back.content.route.preset, back.content.modelName], [otherMode.id, dshModel.name], 'DSH starts in the work mode chosen while the switch waited, and the row names its model')
    assert.ok(back.content.handoff.includes('收到：hx 第三句 [plain]'), 'the handoff carries the Codex conversation')
    const dshInput = requests.slice(asked).map(record => record.input)
    assert.ok(dshInput[0].includes(back.content.handoff.slice(0, 40)), 'the handoff reaches the DSH model with this message')
    assert.ok(dshInput[0].indexOf('[交接]') < dshInput[0].lastIndexOf('hx 第四句，回到 DSH'), 'the handoff comes before the message')
    assert.deepEqual(log.requests('thread/unsubscribe').map(message => message.params.threadId), [codexThread], 'the Codex thread is let go')
    assert.deepEqual([rows().at(-1).engine, registry.session(sessionId()).engine], ['dsh', 'dsh'])
    const later = requests.length
    await turnOf('hx 第五句')
    // DSH keeps the handoff in its own history; it is not given again.
    for (const record of requests.slice(later)) assert.equal(record.input.split(back.content.handoff.slice(0, 40)).length - 1, 1, 'the handoff goes once')

    // Vora starts on DSH and can be moved like anyone.
    const eva = registry.getDefault()
    assert.equal(conductor.routeFor(registry.session(eva.canonicalSessionId)).engine, 'dsh', 'Vora starts on DSH')
    await rpc('partners/model/set', { chatId: eva.id, engine: 'codex', provider: 'codex', model: 'gpt-5.5-mini' })
    const { engine: evaEngine, model: evaModel } = conductor.nextRoute(registry.session(eva.canonicalSessionId))
    assert.deepEqual([evaEngine, evaModel], ['codex', 'gpt-5.5-mini'])
    assert.ok(log.spawned().length > 0, 'Codex ran')

    // The Settings · Model engines row: where Codex comes from and who is signed in; disconnecting keeps Codex's own sign-in,
    // takes its models away, survives finding Codex again, and restoring brings them back.
    const connectionFile = join(registry.root, 'codex-connection.json')
    let status = await rpc('partners/engines', {})
    assert.deepEqual(status.codex, { state: 'connected', program: { path: location, app: null, loginCommand: codexLoginCommand(location) }, account: { type: 'chatgpt', email: 'stub@example.invalid', plan: 'plus' }, usage: { primary: { usedPercent: 12, minutes: 300, resetsAt: 1900000000 }, secondary: { usedPercent: 40, minutes: 10080, resetsAt: 1900500000 } }, ownConfig: false, partners: ['Vora'] }, 'Vora, never started, runs on the engine she was given')
    assert.ok(status.dsh.sources >= 1 && status.dsh.models >= status.dsh.sources && status.dsh.partners.includes('hx-test-换'), `DSH counts its own sources: ${JSON.stringify(status.dsh)}`)
    await assert.rejects(rpc('partners/engines/codex/open-app', {}), { code: 'app-unavailable' })
    await rpc('partners/model/set', { chatId: partner.id, engine: 'codex', provider: 'codex', model: 'gpt-5.5-mini' })
    await turnOf('hx 第六句，换到 Codex')
    assert.deepEqual((await rpc('partners/engines', {})).codex.partners.sort(), ['Vora', 'hx-test-换'].sort(), 'the partners on Codex are named')
    // The user's own Codex setup is left out until the user keeps it (KB-251); the choice outlives a restart.
    assert.equal(keptThreads().at(-1).params.config['features.plugins'], false, 'a partner thread leaves the user’s plugins out by default')
    await assert.rejects(rpc('partners/engines/codex/own-config', { enabled: 'yes' }), { code: 'bad-request' })
    assert.equal((await rpc('partners/engines/codex/own-config', { enabled: true })).codex.ownConfig, true)
    assert.equal(JSON.parse(readFileSync(connectionFile, 'utf8')).ownConfig, true)
    await turnOf('hx 第七句，沿用我的配置')
    assert.ok(!('features.plugins' in log.requests('thread/resume').at(-1).params.config), 'the open thread is loaded again with the user’s setup')
    assert.equal((await rpc('partners/engines/codex/own-config', { enabled: false })).codex.ownConfig, false)
    const codexProcesses = log.spawned()
    status = await rpc('partners/engines/codex/disconnect', {})
    assert.deepEqual([status.codex.state, status.codex.program?.path, status.codex.account], ['disconnected', location, null])
    assert.deepEqual(JSON.parse(readFileSync(connectionFile, 'utf8')), { disconnected: true, ownConfig: false })
    for (const pid of codexProcesses) await until(() => !alive(pid), `Codex ${pid} to stop on disconnect`)
    model = await rpc('partners/model', { chatId: partner.id })
    assert.equal(model.catalog.sources.some(source => source.engine === 'codex'), false, 'no Codex model while disconnected')
    assert.deepEqual(codexFailures(model), [{ engine: 'codex', id: 'codex', name: 'ChatGPT', code: 'disconnected', message: CODEX_DISCONNECTED_MESSAGE, action: '在设置的「模型引擎」里恢复' }])
    await assert.rejects(rpc('partners/model/set', { chatId: eva.id, engine: 'codex', provider: 'codex', model: 'gpt-5.5-codex' }), error => error.code === 'engine-unavailable' && error.message === CODEX_DISCONNECTED_MESSAGE)
    await assert.rejects(rpc('partners/send', { chatId: partner.id, clientId: 'hx-disconnected', text: 'hx 断开后的一句' }), error => error.code === 'engine-unavailable' && error.message === CODEX_DISCONNECTED_MESSAGE, 'the partner on Codex says why it cannot answer')
    assert.equal(log.spawned().length, codexProcesses.length, 'nothing of Codex started while disconnected')
    status = await rpc('partners/engines/codex/restore', {})
    assert.deepEqual([status.codex.state, status.codex.account?.email], ['connected', 'stub@example.invalid'])
    assert.deepEqual(JSON.parse(readFileSync(connectionFile, 'utf8')), { disconnected: false, ownConfig: false }, 'restoring keeps the other choice')
    assert.ok((await rpc('partners/model', { chatId: partner.id })).catalog.sources.some(source => source.engine === 'codex'), 'Codex models back after restoring')

    // A project task: no partner, in a registered project, started on Codex as the new conversation asked. Its thread
    // has no partner identity or tools, its title comes from the first words, and its files and timeline go when it is
    // deleted; the project is never written to (partners-plan §4.3).
    const projectDir = join(root, 'hx-codex-project')
    mkdirSync(projectDir)
    writeFileSync(join(projectDir, 'README.md'), 'hx 项目说明')
    writeFileSync(join(projectDir, 'AGENTS.md'), 'hx-项目规则：回答前先读 README。')
    await ctx.get('workspaceRegistry').create(projectDir, 'hx-码项目')
    const project = conductor.projects.list().find(row => row.name === 'hx-码项目')
    const projectBefore = readdirSync(projectDir)
    await assert.rejects(rpc('projects/create', { name: 'hx-unreg', folders: [join(root, 'hx-unregistered')] }), { code: 'access-denied' })
    const createdProject = await rpc('projects/create', { name: 'hx-码项目', folders: [project.path] })
    await assert.rejects(rpc('tasks/draft', { projectId: 'missing-id' }), { code: 'not-found' })
    await assert.rejects(rpc('tasks/draft', { projectId: createdProject.id, partnerId: partner.id }), { code: 'bad-request' })
    const task = await rpc('tasks/draft', { projectId: createdProject.id, engine: 'codex' })
    assert.deepEqual([task.kind, task.title, task.project, task.engine, task.running], ['project', '', { id: createdProject.id, name: 'hx-码项目', folders: [{ name: 'hx-码项目', path: project.path }] }, { id: 'codex', available: true }, false])
    assert.equal((await rpc('tasks/draft', { projectId: createdProject.id })).id, task.id, 'the project keeps one draft')
    assert.deepEqual((await rpc('tasks/list', {})).tasks, [], 'a draft is not listed before its first message')
    assert.ok(!(await rpc('partners/list', {})).partners.some(row => row.id === task.id), 'a task is not on the roster')
    await assert.rejects(rpc('partners/profile', { partnerId: task.id }), { code: 'not-found' })
    assert.deepEqual((await rpc('partners/folders', { chatId: task.id })).folders, [{ name: 'hx-码项目', path: project.path, project: 'hx-码项目', base: './' }])
    // One model picker for every engine (D11): the task's model list offers DSH's models beside Codex's.
    const taskModel = await rpc('partners/model', { chatId: task.id })
    assert.deepEqual([...new Set(taskModel.catalog.sources.map(source => source.engine))].sort(), ['codex', 'dsh'])
    const taskEvents = []
    conductor.subscribe(task.id, event => taskEvents.push(event))
    const taskEnds = () => taskEvents.filter(event => event.type === 'turn-end').length
    const taskTurn = async (clientId, text, files) => {
      const ended = taskEnds()
      await rpc('partners/send', { chatId: task.id, clientId, text, ...(files ? { files } : {}) })
      await until(() => taskEnds() > ended, `the task turn ${clientId}`, 30_000)
      await until(() => !conductor.activity(task.id).running, 'the task idle')
    }
    const threadsBefore = keptThreads().length
    await taskTurn('hx-task-1', 'hx 看看 @./README.md 写了什么\n第二行', [{ name: 'hx-附件.txt', mediaType: 'text/plain', data: Buffer.from('hx 附件内容').toString('base64') }])
    assert.equal(keptThreads().length, threadsBefore + 1)
    const taskThread = keptThreads().at(-1).params
    assert.equal(taskThread.cwd, project.path, 'Codex works in the project')
    assert.ok(taskThread.developerInstructions?.includes('<project name="hx-码项目">'), 'project folders prompt is provided')
    assert.ok(!Object.keys(taskThread.config ?? {}).some(key => key.startsWith('mcp_servers.vora_partner')), 'no partner tools mounted')
    assert.deepEqual((await rpc('tasks/list', {})).tasks.map(row => row.id), [task.id], 'listed from its first message')
    assert.notEqual((await rpc('tasks/draft', { projectId: createdProject.id })).id, task.id, 'a written task is no longer the draft')
    const chat = await rpc('partners/chat', { chatId: task.id })
    assert.equal(chat.partner, undefined)
    assert.deepEqual([chat.task.id, chat.task.kind, chat.task.title], [task.id, 'project', 'hx 看看 @./README.md 写了什么'], 'the first line names the task')
    assert.ok(chat.messages.some(row => row.role === 'assistant'), 'Codex answered in the timeline')
    assert.deepEqual(readdirSync(projectDir), projectBefore, 'the attachment went beside the task, not into the project')
    const taskFiles = join(registry.root, 'tasks', task.id)
    assert.ok(readdirSync(taskFiles).length > 0, 'the task keeps its files in its own directory')

    // Choosing a DSH model waits for the next message, then the task moves to DSH with a handoff: a task's DSH agent
    // has the global and project instructions and no partner identity, and the parked Codex thread is let go.
    let taskView = await rpc('partners/model/set', { chatId: task.id, engine: 'dsh', provider: 'hx-stub', model: 'hx-stub-model' })
    assert.deepEqual([taskView.engine, taskView.pending, taskView.route.engine], ['codex', true, 'dsh'])
    const askedBefore = requests.length
    await taskTurn('hx-task-2', 'hx 到 DSH 上继续')
    const toDsh = registry.messages(task.id).filter(row => row.role === 'agent_switch').at(-1)
    assert.equal(toDsh.content.reason, 'engine-switch')
    assert.ok(toDsh.content.handoff.includes('hx 看看'), 'the handoff carries the Codex part of the task')
    assert.ok(toDsh.content.handoff.includes('这个任务换了新的引擎上下文') && toDsh.content.handoff.includes('### 助手') && !/history_search|主任务|伙伴/.test(toDsh.content.handoff), 'a task\'s handoff names no partner, main task or partner tool')
    const dshRecord = requests.slice(askedBefore)[0]
    assert.equal(dshRecord.partner, null, 'a task is no partner on DSH')
    assert.ok(dshRecord.input.includes('hx-项目规则'), 'the project instructions reach the task on DSH')
    assert.ok(dshRecord.input.includes('[交接]'), 'the handoff reaches DSH with the message')
    taskView = await rpc('partners/model', { chatId: task.id })
    assert.deepEqual([taskView.engine, taskView.pending], ['dsh', false])
    // And back to Codex the same way: a new thread with the handoff, the DSH part carried over.
    await rpc('partners/model/set', { chatId: task.id, engine: 'codex', provider: 'codex', model: 'gpt-5.5-codex' })
    const threadsBack = keptThreads().length
    const turnsBack = log.requests('turn/start').length
    await taskTurn('hx-task-3', 'hx 回到 Codex')
    assert.equal(keptThreads().length, threadsBack + 1, 'switching back starts a new Codex thread')
    assert.ok(log.requests('turn/start').slice(turnsBack).some(turn => turn.params.input[0].text.startsWith('[交接]')))
    assert.equal(registry.messages(task.id).filter(row => row.role === 'agent_switch').length, 2)

    // Given to a partner, the task is that partner's work in this project: its identity and tools beside the project's
    // own instructions, on either engine, and one row for the change.
    await rpc('tasks/assign', { sessionId: task.id, partnerId: partner.id })
    await rpc('partners/model/set', { chatId: task.id, engine: 'dsh', provider: 'hx-stub', model: 'hx-stub-model' })
    const askedPartner = requests.length
    await taskTurn('hx-task-4', 'hx 你来接着看')
    const partnerRecord = requests.slice(askedPartner)[0]
    assert.equal(partnerRecord.partner, registry.get(partner.id).name)
    assert.ok(partnerRecord.system.includes('<project name="hx-码项目">') && !partnerRecord.system.includes('<linked-projects>'), 'the task\'s project is the only one it is told of')
    assert.ok(partnerRecord.input.includes('hx-项目规则'), 'the project instructions stay for the partner that works in it')
    assert.match(partnerRecord.input, /\[交接\] 现在由你接着做/)
    await rpc('partners/model/set', { chatId: task.id, engine: 'codex', provider: 'codex', model: 'gpt-5.5-codex' })
    await taskTurn('hx-task-5', 'hx 换到 Codex 接着看')
    const partnerThread = keptThreads().at(-1).params
    assert.equal(partnerThread.cwd, project.path)
    assert.ok(partnerThread.developerInstructions.includes('<project name="hx-码项目">'))
    assert.ok(Object.keys(partnerThread.config).some(key => key.startsWith('mcp_servers.vora_partner')), 'the partner has its own tools in the project')
    assert.deepEqual(registry.messages(task.id).filter(row => row.role === 'agent_switch').map(row => row.content.reason), ['engine-switch', 'engine-switch', 'partner-change', 'engine-switch'])

    assert.equal((await rpc('tasks/rename', { sessionId: task.id, title: '  hx 读 README  ' })).title, 'hx 读 README')
    await assert.rejects(rpc('tasks/rename', { sessionId: partner.canonicalSessionId ?? sessionId(), title: 'x' }), { code: 'not-found' })
    await rpc('tasks/delete', { sessionId: task.id })
    assert.deepEqual((await rpc('tasks/list', {})).tasks, [])
    assert.equal(registry.messages(task.id).length, 0)
    assert.throws(() => readdirSync(taskFiles), { code: 'ENOENT' })
    assert.deepEqual(readdirSync(projectDir), projectBefore, 'deleting the task leaves the project as it was')

    // A dialogue task: no folder, on DSH, working in a directory of the plugin's own that goes with it. Codex, the
    // last engine chosen above, is what it would start on.
    assert.equal((await rpc('tasks/draft', {})).engine.id, 'codex')
    const dialogue = await rpc('tasks/draft', { engine: 'dsh' })
    assert.deepEqual([dialogue.kind, dialogue.project, dialogue.engine.id], ['dialogue', null, 'dsh'])
    const dialogueEvents = []
    conductor.subscribe(dialogue.id, event => dialogueEvents.push(event))
    const askedDialogue = requests.length
    await rpc('partners/send', { chatId: dialogue.id, clientId: 'hx-dialogue-1', text: 'hx 随便聊聊' })
    await until(() => dialogueEvents.some(event => event.type === 'turn-end'), 'the dialogue turn', 30_000)
    await until(() => !conductor.activity(dialogue.id).running, 'the dialogue idle')
    assert.equal(requests.slice(askedDialogue)[0].partner, null)
    assert.ok(!requests.slice(askedDialogue)[0].input.includes('hx-项目规则'), 'a dialogue has no project')
    const dialogueDir = registry.taskWorkingDir(dialogue.id)
    assert.ok(dialogueDir.startsWith(join(registry.root, 'dialogues') + sep))
    assert.deepEqual((await rpc('tasks/list', {})).tasks.map(row => [row.id, row.kind]), [[dialogue.id, 'dialogue']])
    await rpc('tasks/delete', { sessionId: dialogue.id })
    assert.equal(existsSync(dialogueDir), false, 'deleting a dialogue takes its directory')
  } catch (error) {
    console.error(error)
    await runtime.stop(1)
  }
  await runtime.stop(0)
}
