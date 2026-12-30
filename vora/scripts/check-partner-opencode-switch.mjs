import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { alive, opencodeProgram, programLog, until, stubPath } from './program-stub.mjs'

// OpenCode beside DSH on a real Web Host, against the scripted `opencode`: not
// installed it is listed with the reason and refused; installed meanwhile it is
// found with a source for each provider, takes over with the next message and
// the handoff, and back; the settings row disconnects and restores it and keeps
// or leaves out the user's own setup; a project task starts on the user's
// default model without partner identity or tools; and no process is left.
const script = fileURLToPath(import.meta.url)
if (process.argv[2] === 'host') await host(process.argv[3])
else {
  const isolation = createCheckEnvironment('check-partner-opencode-switch')
  try {
    const child = spawnSync(process.execPath, [script, 'host', isolation.root], { stdio: 'inherit', env: process.env, timeout: 120_000 })
    assert.equal(child.status, 0, 'host phase failed')
    for (const { pid } of programLog(join(isolation.root, 'stub.log'), { keep: true }).spawned()) await until(() => !alive(pid), `opencode ${pid} to exit`)
  } finally { isolation.remove() }
  console.log('check-partner-opencode-switch: ok')
}

async function host(root) {
  const { startPartnerHost } = await import('./partner-host.mjs')
  const { createPartnerRpc } = await import('../packages/partners/partner-rpc.js')
  const bin = join(root, 'oc-bin')
  const home = join(root, 'oc-home')
  for (const path of [bin, home]) mkdirSync(path)
  const log = programLog(join(root, 'stub.log'))
  const runtime = await startPartnerHost({ opencode: { env: { PATH: '', OC_STUB_LOG: join(root, 'stub.log'), OC_STUB_HOME: home }, locations: [stubPath(bin, 'opencode')] } })
  const { ctx, registry, conductor, feed, settings, engines } = runtime
  const rpc = createPartnerRpc({ registry, conductor, feed, settings, engines })
  try {
    const chatId = registry.create({ name: 'hx-test-引' }).id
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
    const listed = async () => (await rpc('partners/model', { chatId })).catalog
    const failures = async () => (await listed()).failures.filter(row => row.engine === 'opencode').map(row => row.code)
    const status = () => rpc('partners/engines/opencode', {})

    // Not installed, then there.
    assert.deepEqual(await failures(), ['missing'])
    const missing = await status()
    assert.deepEqual([missing.state, missing.installable], ['missing', true])
    if (process.platform === 'win32') assert.equal(missing.managed, true)
    await assert.rejects(choose('opencode', 'opencode', 'big-pickle'), error => error.code === 'engine-unavailable' && /没找到 OpenCode/.test(error.message))
    await turnOf('hx 第一句，在 DSH 上')
    opencodeProgram(bin)
    assert.deepEqual(await failures(), [])
    assert.deepEqual((await listed()).sources.filter(source => source.engine === 'opencode').map(source => [source.name, source.models.map(row => row.id)]), [['OpenCode', ['big-pickle']], ['OpenCode · Anthropic', ['claude-sonnet-5-5', 'claude-haiku-5']]])

    // DSH → OpenCode with the next message, the handoff in front of it once.
    await choose('opencode', 'anthropic', 'claude-haiku-5', { reasoningEffort: 'low' })
    await turnOf('hx 第二句')
    const there = rows().find(row => row.role === 'agent_switch')
    assert.deepEqual([there.content.fromEngine, there.content.route.engine, there.content.modelName], ['dsh', 'opencode', 'Claude Haiku'])
    const promptsOf = () => log.requests('session/prompt').map(params => params.prompt.map(block => block.text))
    assert.equal(promptsOf().at(-1)[0], there.content.handoff)
    assert.deepEqual([rows().at(-1).content.text, session().engine], ['收到：hx 第二句', 'opencode'])
    await turnOf('hx 第三句')
    assert.equal(promptsOf().at(-1).length, 2, 'the next turn has no handoff')

    // The settings row.
    const nativeId = session().engineSessionId
    const row = await status()
    assert.deepEqual([row.state, row.version, row.account, row.names, row.ownConfig, row.failure], ['connected', '2.6.7', false, ['Anthropic'], false, null])
    assert.equal((await rpc('partners/engines/opencode/own-config', { enabled: true })).ownConfig, true)
    await turnOf('hx 第四句，沿用我的配置')
    assert.equal(log.spawned().at(-1).configDir, null)
    assert.equal(session().engineSessionId, nativeId, 'the same conversation')
    assert.equal((await rpc('partners/engines/opencode/own-config', { enabled: false })).ownConfig, false)
    assert.equal((await rpc('partners/engines/opencode/disconnect', {})).state, 'disconnected')
    for (const { pid } of log.spawned()) await until(() => !alive(pid), `opencode ${pid} to stop on disconnect`)
    assert.deepEqual(await failures(), ['disconnected'])
    await assert.rejects(rpc('partners/engines/opencode/start', { task: 'login' }), { code: 'opencode-task-refused' })
    assert.deepEqual(JSON.parse(readFileSync(join(registry.root, 'opencode-connection.json'), 'utf8')), { disconnected: true, ownConfig: false })
    assert.deepEqual((await rpc('partners/engines/opencode/restore', {})).names, ['Anthropic'])
    await turnOf('hx 第五句，恢复之后')
    assert.equal(session().engineSessionId, nativeId)

    // Back to DSH, which gets what was said on OpenCode.
    await choose('dsh', 'hx-stub', 'hx-stub-model')
    await turnOf('hx 第六句，回到 DSH')
    const back = rows().filter(entry => entry.role === 'agent_switch').at(-1)
    assert.deepEqual([back.content.fromEngine, back.content.route.engine], ['opencode', 'dsh'])
    assert.ok(back.content.handoff.includes('hx 第五句，恢复之后'))

    // A project task on it takes the user's default model, provider included.
    writeFileSync(join(registry.root, 'default-model.json'), JSON.stringify({ engine: 'opencode', provider: 'opencode', model: 'big-pickle' }))
    const projectDir = join(root, 'hx-oc-project')
    mkdirSync(projectDir)
    await ctx.get('workspaceRegistry').create(projectDir, 'hx-引项目')
    const folder = conductor.projects.list().find(entry => entry.name === 'hx-引项目')
    const project = await rpc('projects/create', { name: 'hx-引项目', folders: [folder.path] })
    const task = await rpc('tasks/draft', { projectId: project.id, engine: 'opencode' })
    const taskEvents = []
    conductor.subscribe(task.id, event => taskEvents.push(event))
    await turnOf('hx 项目里的一句', task.id, taskEvents)
    const created = log.requests('session/new').at(-1)
    assert.deepEqual([created.cwd, created.mcpServers], [folder.path, []])
    assert.equal(log.requests('session/set_config_option').at(-1).value, 'opencode/big-pickle')
    assert.ok(existsSync(join(registry.root, 'opencode', 'models.json')))
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  } finally {
    await runtime.stop()
  }
}
