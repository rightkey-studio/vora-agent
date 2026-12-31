import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findOpencode, installStep, opencodeEnv, opencodeInstallCommand, opencodeInstallLocations, startOpencodeInstall } from '../packages/partners/core/opencode/cli.js'
import { probeOpencode } from '../packages/partners/core/opencode/probe.js'
import { OpencodeService, usageMeters } from '../packages/partners/core/opencode/service.js'
import { backgroundShell, classifyOpencodeError, describeCall } from '../packages/partners/core/opencode/translator.js'
import { programAccess } from '../packages/partners/program-access.js'
import { opencodeKind } from '../packages/partners/program-kinds.js'
import { alive, opencodeProgram, programLog, until } from './program-stub.mjs'

// The local OpenCode as the settings row meets it, against the scripted `opencode`: where it is looked for, its state,
// its local server (password, sign-in, plan meters, gone when unused), installing it, and one task at a time.
const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-opencode-')))
const services = []
try {
  // ── found ──
  assert.deepEqual(opencodeInstallLocations({ platform: 'darwin', home: '/h' }), [join('/h', '.opencode/bin/opencode'), '/opt/homebrew/bin/opencode', '/usr/local/bin/opencode'])
  assert.deepEqual(opencodeInstallLocations({ platform: 'win32', home: 'C:\\h', env: { APPDATA: 'C:\\a' } }), ['C:\\h\\.opencode\\bin\\opencode.exe', 'C:\\a\\npm\\node_modules\\@opencode\\cli\\bin\\opencode.exe'])
  assert.match(opencodeInstallCommand('win32'), /^npm /)
  const bin = join(root, 'bin')
  mkdirSync(bin)
  const program = opencodeProgram(bin)
  assert.deepEqual(findOpencode({ env: { PATH: '' }, locations: [program] }), { found: true, path: program })
  assert.deepEqual(findOpencode({ env: { PATH: '' }, locations: [] }), { found: false })

  // ── the environment of its processes ──
  const mine = { PATH: '/p', OPENCODE_CONFIG: 'a', OPENCODE_CONFIG_DIR: 'b', OPENCODE_CONFIG_CONTENT: 'c', OPENCODE_PASSWORD: 'd', OPENCODE_SERVER_PASSWORD: 'e' }
  const apart = opencodeEnv({ env: mine, dataDir: root, ownConfig: false, config: { default_agent: 'build' } })
  assert.deepEqual([apart.OPENCODE_CONFIG, apart.OPENCODE_CONFIG_DIR, apart.OPENCODE_PASSWORD, apart.OPENCODE_SERVER_PASSWORD, apart.OPENCODE_DISABLE_CLAUDE_CODE], [undefined, join(root, 'config'), undefined, undefined, '1'])
  assert.deepEqual(JSON.parse(apart.OPENCODE_CONFIG_CONTENT), { update: 'disable', automations: false, experimental: { todo: true }, default_agent: 'build' })
  const own = opencodeEnv({ env: mine, dataDir: root, ownConfig: true })
  assert.deepEqual([own.OPENCODE_CONFIG, own.OPENCODE_CONFIG_DIR, own.OPENCODE_PASSWORD, own.OPENCODE_DISABLE_CLAUDE_CODE], ['a', 'b', undefined, undefined])

  // ── calls and errors ──
  assert.deepEqual(describeCall({ name: 'patch', rawInput: { patchText: '*** Begin Patch\n*** Add File: a.txt\n+x\n*** Update File: b.txt\n*** Delete File: c.txt\n*** End Patch' } }), { name: 'file_change', arguments: { changes: [{ path: 'a.txt', kind: 'write', added: 1, removed: 0, diff: '+x' }, { path: 'b.txt', kind: 'update' }, { path: 'c.txt', kind: 'delete' }] } })
  assert.deepEqual(describeCall({ name: 'vora_partner_memory_write', rawInput: { a: 1 } }), { name: 'memory_write', arguments: { a: 1 } })
  assert.deepEqual(describeCall({ name: 'todowrite', rawInput: { todos: [{ content: 'a', status: 'cancelled' }] } }), { name: 'update_plan', arguments: { plan: [{ step: 'a', status: 'cancelled' }] } })
  assert.deepEqual(describeCall({ name: 'mine_lookup', rawInput: { q: 'x' } }), { name: 'mine_lookup', arguments: { q: 'x' } })
  assert.equal(backgroundShell({ sessionUpdate: 'tool_call_update', status: 'completed', rawOutput: { metadata: { status: 'running', shellID: 'sh' } } }), 'sh')
  assert.equal(classifyOpencodeError(Object.assign(new Error('x'), { rpcCode: -32003 })).code, 'QUOTA')

  // ── its state ──
  const logPath = join(root, 'stub.log')
  const log = programLog(logPath)
  const home = join(root, 'home')
  mkdirSync(home)
  const env = { ...process.env, PATH: '', OC_STUB_LOG: logPath, OC_STUB_HOME: home }
  const service = (options = {}) => { const made = new OpencodeService({ binaryPath: program, dataDir: join(root, 'data'), env, timeouts: { poll: 10, login: 20, linger: 100, settle: 400 }, ...options }); services.push(made); return made }
  const located = { found: true, path: program }
  const probe = (extra = {}, options = {}) => probeOpencode({ located, env: { ...env, ...extra }, service: service(options), locations: [program] })
  assert.deepEqual(await probeOpencode({ located: { found: false }, platform: 'darwin', service: null }), { state: 'missing', command: opencodeInstallCommand('darwin'), installable: true })
  assert.equal((await probeOpencode({ located: { found: false }, platform: 'win32', service: null })).installable, false)
  const outdated = await probe({ OC_STUB_VERSION: '1.18.3' })
  assert.deepEqual([outdated.state, outdated.installable], ['outdated', process.platform !== 'win32'])
  assert.equal((await probeOpencode({ located, env: { ...env, OC_STUB_VERSION: '1.18.3' }, service: null, locations: ['/elsewhere', program] })).installable, false, 'one the script did not install is not replaced')
  assert.deepEqual(await probe(), { state: 'connected', path: program, version: '2.6.7', account: false, names: ['Anthropic'], usage: null }, 'without what is Claude Code’s')
  writeFileSync(join(home, 'empty'), '')
  assert.equal((await probe()).state, 'signed-out')
  rmSync(join(home, 'empty'))
  const broken = await probe({}, { binaryPath: '/usr/bin/false' })
  assert.equal(broken.state, 'unavailable')
  assert.match(broken.message, /没有启动/)

  // ── its server: a password of its own, one for several requests, gone when unused ──
  const shared = service()
  const spawned = log.spawned().length
  await Promise.all([shared.models(), shared.connections()])
  assert.equal(log.spawned().length, spawned + 1)
  const { pid } = log.spawned().at(-1)
  const { url } = await shared.start()
  assert.equal((await fetch(new URL('/api/model', url))).status, 401)
  await until(() => !alive(pid), 'the unused server to end')
  assert.deepEqual(usageMeters({ go: { rolling: { percent: 12.5, resetsAt: 2_000_500 } }, budgets: [{ limit: 20, spent: 5, resetsAt: 3_000 }, { limit: 0, spent: 0, resetsAt: 0 }] }), [
    { label: '5 小时额度', usedPercent: 12.5, resetsAt: 2000 }, { label: '本月预算', usedPercent: 25, resetsAt: 3 },
  ])
  assert.deepEqual(usageMeters(null), [])

  // ── signing in through the settings row ──
  const opened = []
  const engine = { service: shared }
  let renewed = 0
  const link = { engine, disconnected: false, ownConfig: false, learned() {}, changed() { renewed++ }, async close() {} }
  const access = programAccess({ kind: opencodeKind({ env, locations: [program], openUrl: async url => { opened.push(url) } }), link })
  assert.equal((await access.status()).account, false)
  await assert.rejects(access.start('install'), { code: 'opencode-task-refused' })
  await assert.rejects(access.start('uninstall'), { code: 'invalid-argument' })
  const state = async wanted => { for (;;) { const now = await access.status(); if (wanted(now)) return now; await new Promise(resolve => setTimeout(resolve, 10)) } }
  assert.equal((await access.start('login')).state, 'signing-in')
  await state(now => now.step === '在浏览器里确认代码 HX-42')
  assert.deepEqual(opened, ['https://opencode.ai/device'])
  assert.equal((await access.cancel()).state, 'connected')
  await until(() => log.entries().some(entry => entry.request?.route.startsWith('DELETE ')), 'the attempt to be given up')
  assert.equal((await access.status()).failure, null)
  writeFileSync(join(home, 'refuse'), '')
  await access.start('login')
  assert.deepEqual((await state(now => now.state === 'connected')).failure, { kind: 'login', message: 'denied by the user' })
  rmSync(join(home, 'refuse'))
  writeFileSync(join(home, 'confirmed'), '')
  await access.start('login')
  const signedIn = await state(now => now.state === 'connected')
  assert.deepEqual([signedIn.account, signedIn.names, signedIn.usage.map(row => row.label), renewed], [true, ['OpenCode', 'Anthropic'], ['5 小时额度', '本周额度', '本月额度', '本月预算'], 1])
  await assert.rejects(access.start('login'), { code: 'opencode-task-refused' })
  await access.close()

  // ── installing ──
  assert.equal(installStep('Installing opencode version: 2.6.7'), '下载中')
  const steps = []
  const script = async () => `#!/usr/bin/env bash\necho "Installing opencode version: 2.6.7"\necho "Successfully added opencode to \\$PATH in x"\n`
  if (process.platform === 'win32') {
    assert.throws(() => startOpencodeInstall({ script }), /Windows/)
  } else {
    assert.deepEqual(await startOpencodeInstall({ env: process.env, onStep: step => steps.push(step), script }).done, { ok: true, message: null })
    assert.deepEqual(steps, ['下载安装程序', '下载中', '配置终端环境'])
  }

  for (const made of services) await made.close()
  for (const row of log.spawned()) await until(() => !alive(row.pid), `opencode ${row.pid} to exit`)
  console.log('check-partner-opencode: ok')
} finally {
  for (const made of services) await made.close()
  rmSync(root, { recursive: true, force: true })
}
