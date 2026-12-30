import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { KeyEngines } from '../packages/partners/core/engine/key-engines.js'
import { createStdioTransport } from '../packages/partners/core/engine/stdio-transport.js'
import { PI_NODE_MISSING, PI_SETUP_ENV, findPi, piEnv, piInstallCommand, piInstallLocations, probePi, startPiInstall, withNode } from '../packages/partners/core/pi/cli.js'
import { classifyPiError, describeCall } from '../packages/partners/core/pi/translator.js'
import { programAccess } from '../packages/partners/program-access.js'
import { piKind } from '../packages/partners/program-kinds.js'
import { keySources, providerKey, resolvedKeys } from '../packages/runtime-adapter/provider-keys.mjs'
import { piInstallation, programLog, stubProgram } from './program-stub.mjs'

// The local Pi as the settings row meets it, against the scripted `pi`: where it is looked for, its state, installing
// and updating it, the environment of its processes; and which of the user's keys it may run on.
const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-pi-')))
const windows = process.platform === 'win32'
process.env.HOME = process.env.USERPROFILE = root
try {
  // ── found ──
  assert.deepEqual(piInstallLocations({ platform: 'darwin', home: '/h' }), [join('/h', '.pi/agent/bin/pi'), join('/h', '.local/bin/pi'), '/opt/homebrew/bin/pi', '/usr/local/bin/pi'])
  assert.match(piInstallCommand('win32'), /install\.ps1/)
  const bin = join(root, 'bin')
  mkdirSync(bin)
  const installation = piInstallation(bin)
  const entry = installation.install()
  const program = windows ? process.execPath : entry
  const located = findPi({ env: installation.env, locations: [program] })
  assert.deepEqual(located, { found: true, path: program, args: windows ? [entry] : [] })
  assert.deepEqual(findPi({ env: { PATH: '' }, locations: [] }), { found: false })

  // ── the environment of its processes: none of the user's Pi, with a Node.js to be found ──
  const env = await piEnv({ env: { ...installation.env, PI_CODING_AGENT_DIR: '/mine', PI_MINE: '1' }, dataDir: join(root, 'data'), binaryPath: program, args: located.args, setup: { providers: [] } })
  assert.deepEqual([env.PI_CODING_AGENT_DIR, env.PI_MINE, env.PI_OFFLINE, env[PI_SETUP_ENV]], [join(root, 'data', 'agent'), undefined, '1', '{"providers":[]}'])
  assert.ok(env.PATH.split(delimiter).includes(dirname(program)))

  // ── its Node.js: one it can run on wins over an older one before it, wherever a version manager keeps it ──
  const home = join(root, 'home')
  const nodeIn = (folder, version) => {
    mkdirSync(folder, { recursive: true })
    const script = join(folder, 'version.mjs')
    writeFileSync(script, 'console.log(' + JSON.stringify('v' + version) + ')')
    stubProgram(folder, 'node', script)
    return folder
  }
  const older = nodeIn(join(root, 'older'), '20.11.1')
  const nvm = nodeIn(windows ? join(home, 'pi-node', 'current') : join(home, '.nvm', 'versions', 'node', 'v24.9.0', 'bin'), '24.9.0')
  if (!windows) nodeIn(join(home, '.nvm', 'versions', 'node', 'v9.0.0', 'bin'), '9.0.0')
  const beside = await withNode({ PATH: older }, { home, beside: [nvm] })
  assert.deepEqual([beside.version, beside.ready, beside.env.PATH.split(delimiter).slice(0, 2)], ['24.9.0', true, [nvm, older]])
  const folders = (await withNode({ PATH: older, LOCALAPPDATA: home }, { home })).env.PATH.split(delimiter)
  if (windows) assert.deepEqual(folders, [nvm, older])
  else assert.ok(folders.includes(nvm) && folders.indexOf(nvm) < folders.indexOf(join(home, '.nvm', 'versions', 'node', 'v9.0.0', 'bin')), 'the newest of a version manager first')
  const good = nodeIn(join(root, 'good'), '22.19.0')
  assert.deepEqual((({ version, ready, env }) => [version, ready, env.PATH.split(delimiter)[0]])(await withNode({ PATH: [good, older].join(delimiter) }, { home })), ['22.19.0', true, good])

  // ── calls and errors ──
  assert.deepEqual(describeCall({ name: 'edit', input: { path: 'a.txt', edits: [] } }), { name: 'file_change', arguments: { changes: [{ path: 'a.txt', kind: 'update' }] } })
  assert.deepEqual(describeCall({ name: 'mcp__vora_partner__memory_write', input: { a: 1 } }), { name: 'memory_write', arguments: { a: 1 } })
  assert.equal(classifyPiError(new Error('401 Incorrect API key provided')).code, 'INVALID_CREDENTIAL')
  assert.equal(classifyPiError(new Error('402 Insufficient Balance')).code, 'QUOTA')

  // ── a line is what ends with a line feed ──
  const lines = []
  const transport = createStdioTransport({ binaryPath: process.execPath, args: ['-e', 'process.stdout.write("a\\u2028b\\r\\nc"); setTimeout(() => process.stdout.write("d\\n\\ne"), 50)'], cwd: root, env: process.env })
  transport.onLine(line => lines.push(line))
  await new Promise(resolve => transport.onClose(resolve))
  assert.deepEqual(lines, ['a\u2028b', 'cd', '', 'e'])

  // ── its state ──
  const logPath = join(root, 'stub.log')
  const log = programLog(logPath)
  const stubEnv = { ...installation.env, VORA_STUB_LOG: logPath }
  const probe = (extra = {}) => probePi({ located, env: { ...process.env, ...stubEnv, ...extra } })
  assert.deepEqual(await probePi({ located: { found: false }, env: { PATH: good }, platform: process.platform }), { state: 'missing', command: piInstallCommand(), installable: !windows, node: { version: '22.19.0', ready: true, minimum: '22.19.0' } })
  assert.equal((await probePi({ located: { found: false }, platform: 'win32' })).installable, false)
  assert.deepEqual(await probe(), { state: 'connected', path: program, version: '1.10.0' })
  assert.equal((await probe({ VORA_STUB_VERSION: '1.9.4' })).state, 'outdated')

  // ── installing and updating through the settings row ──
  const row = options => programAccess({ kind: piKind({ env: stubEnv, locations: [program], ...options }) })
  const ended = async access => { for (;;) { const now = await access.status(); if (now.state !== 'installing' && now.state !== 'updating') return now; await new Promise(resolve => setTimeout(resolve, 10)) } }
  await assert.rejects(row().start('install'), { code: 'pi-task-refused' })
  const old = row({ env: { ...stubEnv, VORA_STUB_VERSION: '1.9.4' } })
  assert.equal((await old.start('update')).state, 'updating')
  assert.equal((await ended(old)).failure, null)
  assert.deepEqual(log.entries().filter(entry => entry.update).map(entry => entry.update), [['update', 'self']])
  const absent = row({ locations: [], env: { ...stubEnv, APPDATA: root, PATH: good }, install: options => startPiInstall({ ...options, script: async () => '#!/bin/sh\nnode >&2\nexit 1\n' }) })
  if (windows) await assert.rejects(absent.start('install'), { code: 'pi-task-refused' })
  else {
    await absent.start('install')
    assert.deepEqual((await ended(absent)).failure, { kind: 'install', message: 'v22.19.0' }, 'the installer runs on the Node.js that was found')
  }
  const refusal = piKind({ env: stubEnv }).refusal
  assert.equal(refusal('install', { state: 'missing', installable: true, node: { ready: false } }), PI_NODE_MISSING)
  assert.equal(refusal('install', { state: 'missing', installable: true, node: { ready: true } }), null)

  // ── the keys it may run on ──
  const engines = new KeyEngines(join(root, 'key-engines.json'))
  assert.deepEqual([engines.of('mine'), engines.has('pi')], ['dsh', false])
  engines.assign('mine', 'pi')
  assert.deepEqual([engines.of('mine'), engines.has('pi'), JSON.parse(readFileSync(engines.path, 'utf8'))], ['pi', true, { mine: 'pi' }])
  engines.assign('mine', 'dsh')
  assert.equal(engines.has('pi'), false)
  writeFileSync(engines.path, '[broken')
  assert.equal(engines.of('mine'), 'dsh')
  const provider = { api: 'openai-completions', baseURL: 'https://m.test/v1', models: [{ id: 'm1', input: [] }], defaultContextWindow: 9, defaultMaxTokens: 8, defaultInput: ['text'] }
  const settings = { apiKeyEnv: 'DEEPSEEK_API_KEY', baseURL: undefined }
  let launched
  const ctx = {
    get: () => launched,
    settings: { describe: () => [
      { ns: 'llm-deepseek', value: settings },
      { ns: 'llm-pi-ai', value: { providers: {
        mine: { ...provider, apiKeyEnv: providerKey('mine') }, theirs: { ...provider, apiKeyEnv: 'THEIR_KEY' }, odd: { ...provider, api: 'other', apiKeyEnv: providerKey('odd') },
      } } },
    ] },
    credentials: { resolve: async ref => (ref === providerKey('mine') ? { value: 'hx-key', source: 'file' } : undefined) },
  }
  delete process.env.DEEPSEEK_BASE_URL
  assert.deepEqual(keySources(ctx).map(source => source.id), ['deepseek-official', 'mine'], 'not one the configuration file manages, nor another protocol')
  assert.deepEqual(await resolvedKeys(ctx, keySources(ctx)), [{ id: 'mine', name: 'mine', api: provider.api, url: provider.baseURL, models: [{ id: 'm1', name: 'm1', contextWindow: 9, maxTokens: 8, input: ['text'] }], key: 'hx-key' }], 'only one whose key is there')
  settings.baseURL = 'https://inside.test/anthropic'
  assert.deepEqual(keySources(ctx).map(source => source.id), ['mine'])
  settings.baseURL = undefined
  launched = new Map([['DEEPSEEK_BASE_URL', { value: 'https://inside.test' }]])
  assert.deepEqual(keySources(ctx).map(source => source.id), ['mine'], 'a key for another endpoint is not sent to DeepSeek')
  console.log('check-partner-pi: ok')
} finally {
  rmSync(root, { recursive: true, force: true })
}
