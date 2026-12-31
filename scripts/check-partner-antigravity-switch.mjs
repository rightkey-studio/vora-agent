import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { programLog, agyProgram, alive, until, stubPath } from './program-stub.mjs'
import { createCheckEnvironment } from './isolated-environment.mjs'

// Antigravity beside DSH on a real Web Host, against the scripted `agy`: not
// installed it is listed with the reason and refused; installed meanwhile it is
// found, chosen, and takes over with the next message and the handoff, and back;
// signed out it says so; the settings row disconnects and restores it and keeps
// or leaves out the user's own setup; a project task runs on it without partner
// identity or tools; and no process is left.
const script = fileURLToPath(import.meta.url)
if (process.argv[2] === 'host') await host(process.argv[3])
else {
  const isolation = createCheckEnvironment('check-partner-antigravity-switch')
  try {
    const child = spawnSync(process.execPath, [script, 'host', isolation.root], { stdio: 'inherit', env: process.env, timeout: 120_000 })
    assert.equal(child.status, 0, 'host phase failed')
    for (const { pid } of programLog(join(isolation.root, 'stub.log'), { keep: true }).spawned()) await until(() => !alive(pid), `agy ${pid} to exit`)
  } finally { isolation.remove() }
  console.log('check-partner-antigravity-switch: ok')
}

async function host(root) {
  const { startPartnerHost } = await import('./partner-host.mjs')
  const { createPartnerRpc } = await import('../packages/partners/partner-rpc.js')
  const bin = join(root, 'agy-bin')
  mkdirSync(bin)
  const log = programLog(join(root, 'stub.log'))
  const signedOut = join(root, 'signed-out')
  const runtime = await startPartnerHost({
    antigravity: { env: { PATH: '', AGY_STUB_LOG: join(root, 'stub.log'), AGY_STUB_SIGNED_OUT: signedOut }, locations: [stubPath(bin, 'agy')], appLocations: [] },
  })
  const { ctx, registry, conductor, feed, settings, engines } = runtime
  const rpc = createPartnerRpc({ registry, conductor, feed, settings, engines })
  try {
    const partner = registry.create({ name: 'hx-test-引' })
    const chatId = partner.id
    const session = () => registry.session(registry.get(chatId).canonicalSessionId)
    const rows = () => registry.messages(registry.get(chatId).canonicalSessionId)
    const events = []
    conductor.subscribe(chatId, event => events.push(event))
    let sent = 0
    const turnOf = async (text, id = chatId, seen = events) => {
      const ended = seen.filter(event => event.type === 'turn-end').length
      await rpc('partners/send', { chatId: id, clientId: `hx-${++sent}`, text })
      await until(() => seen.filter(event => event.type === 'turn-end').length > ended, `the turn of ${text}`, 30_000)
      await until(() => !conductor.activity(id).running, 'idle')
    }
    const choose = (engine, provider, model, extra = {}) => rpc('partners/model/set', { chatId, engine, provider, model, ...extra })
    const failures = async () => (await rpc('partners/model', { chatId })).catalog.failures.filter(row => row.engine === 'antigravity').map(({ code, message, action }) => ({ code, message, action }))

    // Not installed.
    assert.deepEqual((await failures()).map(row => row.code), ['missing'])
    await assert.rejects(choose('antigravity', 'antigravity', 'gemini-4-neon'), error => error.code === 'engine-unavailable' && /没找到 Antigravity/.test(error.message))
    await turnOf('hx 第一句，在 DSH 上')

    // Installed but signed out, then signed in.
    agyProgram(bin)
    writeFileSync(signedOut, '')
    assert.deepEqual((await failures()).map(row => row.code), ['signed-out'])
    rmSync(signedOut)
    assert.deepEqual(await failures(), [])
    const catalog = (await rpc('partners/model', { chatId })).catalog
    assert.deepEqual(catalog.sources.find(source => source.engine === 'antigravity').models.map(row => row.id), ['gemini-4-neon', 'gemini-4-hydrogen', 'claude-sonnet-5-5'])
    assert.deepEqual((await rpc('partners/model/describe', { chatId, engine: 'antigravity', provider: 'antigravity', model: 'gemini-4-neon' })).efforts.map(row => row.id), ['low', 'medium', 'high', 'xhigh'])

    // DSH → Antigravity with the next message, the handoff in front of it once.
    assert.deepEqual(await choose('antigravity', 'antigravity', 'gemini-4-hydrogen', { reasoningEffort: 'low' }), { route: { engine: 'antigravity', provider: 'antigravity', model: 'gemini-4-hydrogen', reasoningEffort: 'low' }, engine: 'dsh', pending: true })
    await turnOf('hx 第二句')
    const toAgy = rows().find(row => row.role === 'agent_switch')
    assert.deepEqual([toAgy.content.fromEngine, toAgy.content.route.engine, toAgy.content.modelName], ['dsh', 'antigravity', 'Gemini Hydrogen'])
    assert.ok(toAgy.content.handoff.includes('hx 第一句，在 DSH 上'))
    const promptsOf = () => log.requests('session/prompt').map(params => params.prompt.map(block => block.text))
    assert.equal(promptsOf().at(-1)[0], toAgy.content.handoff)
    assert.deepEqual([rows().at(-1).content.text, rows().at(-1).engine, session().engine], ['收到：hx 第二句', 'antigravity', 'antigravity'])
    await turnOf('hx 第三句')
    assert.equal(promptsOf().at(-1).length, 2, 'the next turn has no handoff')

    // The settings row.
    const status = () => rpc('partners/engines/antigravity', {})
    const nativeId = session().engineSessionId
    const row = await status()
    assert.deepEqual([row.state, row.version, row.ownConfig, row.failure], ['connected', '1.6.2', false, null])
    await assert.rejects(rpc('partners/engines/antigravity/own-config', { enabled: 'yes' }), { code: 'bad-request' })
    assert.equal((await rpc('partners/engines/antigravity/own-config', { enabled: true })).ownConfig, true)
    await turnOf('hx 第四句，沿用我的配置')
    assert.ok(log.spawned().at(-1).args.some(arg => arg.startsWith('--app-data-dir=')), 'the user’s own setup, with the sessions still in Vora’s data')
    assert.equal(session().engineSessionId, nativeId, 'the same conversation')
    assert.equal((await rpc('partners/engines/antigravity/own-config', { enabled: false })).ownConfig, false)
    assert.equal((await rpc('partners/engines/antigravity/disconnect', {})).state, 'disconnected')
    for (const { pid } of log.spawned()) await until(() => !alive(pid), `agy ${pid} to stop on disconnect`)
    assert.deepEqual((await failures()).map(failure => failure.code), ['disconnected'])
    await assert.rejects(rpc('partners/send', { chatId, clientId: 'hx-away', text: '断开后的一句' }), error => error.code === 'engine-unavailable' && /已断开/.test(error.message))
    assert.deepEqual(JSON.parse(readFileSync(join(registry.root, 'antigravity-connection.json'), 'utf8')), { disconnected: true, ownConfig: false })
    assert.equal((await rpc('partners/engines/antigravity/restore', {})).state, 'connected')
    await turnOf('hx 第五句，恢复之后')
    assert.equal(session().engineSessionId, nativeId)

    // Back to DSH, which gets what was said on Antigravity.
    await choose('dsh', 'hx-stub', 'hx-stub-model')
    await turnOf('hx 第六句，回到 DSH')
    const back = rows().filter(entry => entry.role === 'agent_switch').at(-1)
    assert.deepEqual([back.content.fromEngine, back.content.route.engine], ['antigravity', 'dsh'])
    assert.ok(back.content.handoff.includes('hx 第五句，恢复之后'))

    // It can be the default of new tasks; a project task has no partner identity or tools, and leaves the project alone.
    const projectDir = join(root, 'hx-agy-project')
    mkdirSync(projectDir)
    writeFileSync(join(projectDir, 'README.md'), 'hx')
    await ctx.get('workspaceRegistry').create(projectDir, 'hx-引项目')
    const folder = conductor.projects.list().find(entry => entry.name === 'hx-引项目')
    const project = await rpc('projects/create', { name: 'hx-引项目', folders: [folder.path] })
    const task = await rpc('tasks/draft', { projectId: project.id, engine: 'antigravity' })
    const taskEvents = []
    conductor.subscribe(task.id, event => taskEvents.push(event))
    await turnOf('hx 项目里的一句', task.id, taskEvents)
    // The naming of the task (title.js) has a session of its own, away from the project.
    const [created, ...others] = log.requests('session/new').filter(request => request.cwd === folder.path)
    assert.ok(created && !others.length, 'one session in the project')
    assert.deepEqual(created.mcpServers, [])
    assert.deepEqual(readdirSync(projectDir), ['README.md'])
    assert.ok(existsSync(join(registry.root, 'antigravity', 'models.json')))
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  } finally {
    await runtime.stop()
  }
}
