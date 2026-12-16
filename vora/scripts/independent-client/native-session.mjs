import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createPartnerModelStub, STUB_MODEL, STUB_PROVIDER } from '../partner-model-stub.mjs'

const digest = value => createHash('sha256').update(value).digest('hex')
const read = path => JSON.parse(fs.readFileSync(path, 'utf8'))
const write = (path, data) => fs.writeFileSync(path, JSON.stringify(data), { flag: 'wx', mode: 0o600 })
function checksum(root) {
  return digest(JSON.stringify(fs.readdirSync(root, { recursive: true }).sort().map(name => {
    const file = join(root, name)
    const stat = fs.lstatSync(file)
    assert.ok(stat.isDirectory() || stat.isFile(), name)
    return [name, stat.isFile() ? digest(fs.readFileSync(file)) : null]
  })))
}

// Run the installed Host twice with no inherited provider settings or desktop data.
function restore(app) {
  assert.equal(process.platform, 'darwin', 'Run the signed macOS baseline on macOS')
  const root = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), 'vora-native-')))
  const home = join(root, 'live')
  const source = join(root, 'snapshot')
  const dsh = join(home, '.dsh')
  const run = mode => {
    const rules = '(version 1)(allow default)(deny file-write*)(allow file-write* (subpath (param "LIVE")) (literal "/dev/null"))'
    const child = spawnSync('/usr/bin/sandbox-exec', ['-D', 'LIVE=' + home, '-p', rules,
      join(app, 'Contents/MacOS/Vora Agent'), import.meta.filename, mode, app], {
      cwd: home, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8', timeout: 60000, killSignal: 'SIGKILL',
      env: { PATH: '/usr/bin:/bin', HOME: home, USERPROFILE: home, TMPDIR: home, CODEX_HOME: join(home, '.codex'),
        ELECTRON_RUN_AS_NODE: '1', DSH_HOME: dsh, DSH_PLUGINS_HOME: join(dsh, 'plugins'), DSH_VORA_PROVIDER: 'mock' },
    })
    if (child.error) throw child.error
    if (child.status) console.error(child.stderr.replace(/token=[^\s]+/g, 'token=***'))
    assert.equal(child.status, 0, mode + ' ' + child.signal)
  }
  try {
    fs.mkdirSync(home)
    run('seed')
    fs.renameSync(home, source)
    const before = checksum(source)
    fs.cpSync(source, home, { recursive: true })
    assert.equal(checksum(home), before)
    run('resume')
    assert.equal(checksum(source), before)
    const result = read(join(home, 'verified.json'))
    assert.equal(result.continued, true)
    console.log(result)
  } finally {
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 })
  }
}

async function verify(ctx, seed, home, anchor) {
  const { LlmAdapter } = await import(pathToFileURL(createRequire(anchor).resolve('@deepseek-ai/dsh-llm')))
  const stub = createPartnerModelStub(LlmAdapter)
  await ctx.plugin({ inject: ['llm'], apply(scope) { scope.llm.registerAdapter([STUB_PROVIDER], stub.adapter) } })
  const { registry, conductor } = ctx.get('assistantPartners')
  const path = join(home, 'identity.json')
  const partner = seed ? registry.create({ name: '离线验证', soul: '只回复测试内容' }) : registry.get(read(path).id)
  const session = () => registry.session(partner.canonicalSessionId)
  const identity = () => ({ id: partner.id, canonical: partner.canonicalSessionId, engine: session().engineSessionId })
  const messages = () => registry.messages(partner.canonicalSessionId)
  if (seed) {
    const route = { engine: 'dsh', preset: 'standard', provider: STUB_PROVIDER, model: STUB_MODEL }
    registry.db.run('UPDATE sessions SET route_json = ? WHERE id = ?', JSON.stringify(route), partner.canonicalSessionId)
  } else {
    assert.deepEqual(identity(), read(path))
  }
  const bytes = Buffer.from('Vora native fixture\n')
  const ended = new Promise(resolve => {
    const stop = conductor.subscribe(partner.id, event => {
      if (event.type === 'turn-end') { stop(); resolve(event) }
    })
  })
  await conductor.send(partner.id, seed ? { text: '检查附件', files: [{ name: 'audit.md', data: bytes.toString('base64') }] } : { text: '继续任务' })
  assert.equal((await ended).outcome, 'completed')
  const agent = ctx.agents.get(session().engineSessionId)
  await agent.whenIdle()
  if (seed) {
    const compacted = await ctx.commands.execute(agent, '/compact', [], new AbortController().signal)
    await agent.whenIdle()
    assert.equal(compacted?.result?.kind, 'success', JSON.stringify(compacted))
    assert.ok(identity().engine)
    write(path, identity())
  }
  assert.deepEqual(identity(), read(path))
  await ctx.sessions.flush(agent.session)
  const events = agent.session.snapshotEvents()
  const users = events.filter(e => e.type === 'user/message' && e.data.content.some(block => block.type === 'file'))
  const summaries = events.filter(e => e.type === 'compaction/summary')
  assert.equal(summaries.length, 1)
  assert.equal(users.length, 1)
  const file = users[0].data.content.find(block => block.type === 'file').attachment
  assert.deepEqual(fs.readFileSync(ctx.attachments.fileHostPath(file)), bytes)
  const history = messages()
  const state = { summary: digest(JSON.stringify(summaries)), file: digest(bytes), history: digest(JSON.stringify(history.slice(0, 2))) }
  assert.equal(history.length, seed ? 2 : 4)
  if (seed) write(join(home, 'state.json'), state)
  else {
    assert.deepEqual(state, read(join(home, 'state.json')))
    write(join(home, 'verified.json'), { continued: true, ...state, messages: history.length })
    console.log({ messages: history.length, summaries: summaries.length, ...state })
  }
}

async function child(mode, app) {
  const home = process.cwd()
  assert.ok(['seed', 'resume'].includes(mode))
  assert.equal(process.env.DSH_HOME, join(home, '.dsh'))
  const archive = join(app, 'Contents/Resources/app.asar')
  const modules = join(archive, 'dsh/node_modules/@deepseek-ai')
  const anchor = join(modules, 'dsh/package.json')
  assert.equal(read(join(archive, 'package.json')).version, '0.1.8')
  assert.equal(read(anchor).version, '0.2.2-rc.5')
  process.env.DSH_CLIENT_VERSION = read(anchor).version
  const boot = await import(pathToFileURL(join(modules, 'dsh-app-boot/lib/index.js')))
  const { runProfile } = await import(pathToFileURL(join(modules, 'dsh/lib/profile-boot.js')))
  const profile = join(process.env.DSH_HOME, 'profiles/desktop')
  if (mode === 'seed') {
    boot.initProfile(profile, ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@dsh-plugins/dsh-assistant'])
    fs.mkdirSync(process.env.DSH_PLUGINS_HOME, { recursive: true })
    write(join(process.env.DSH_PLUGINS_HOME, 'config.json'), { assistant: { backgroundMaintenance: false, autoRecall: false } })
    fs.writeFileSync(join(profile, 'cordis.patch.yml'), JSON.stringify([{ id: 'webserver', config: { host: '127.0.0.1', port: 0 } }]))
  }
  const application = await runProfile({ environment: boot.loadLayeredEnv('dsh'), profile: 'desktop',
    resolvedProfile: { profile: boot.loadProfileDirectory('dsh', profile, anchor), installAnchor: anchor }, patchFiles: [], args: ['--no-open'] })
  try { await verify(application.ctx, mode === 'seed', home, anchor) }
  finally { await application.shutdown.shutdown(0) }
}

if (process.versions.electron) await child(process.argv[2], process.argv[3])
else restore(resolve(process.argv[2] || '/Applications/Vora Agent.app'))
