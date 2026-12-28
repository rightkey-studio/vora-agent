import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { AppServerClient, AppServerRequestTimeoutError } from '../packages/partners/core/codex/app-server/client.js'
import { AppServerHost, NOTIFICATIONS_TO_OPT_OUT, listCodexModels } from '../packages/partners/core/codex/app-server/host.js'
import { createStdioTransport } from '../packages/partners/core/engine/stdio-transport.js'
import { CODEX_APP_LOCATIONS, CODEX_CLIENT_INFO, findCodex, probeCodex } from '../packages/partners/core/codex/discovery.js'

// The Codex app-server client and the lookup of the local Codex, driven
// against a scripted app-server (scripts/codex-app-server-stub.mjs); the real
// Codex is never started. Lookup order follows spec T-3: PATH, then the
// desktop app locations; nothing found is a state, not an error.
const root = realpathSync(mkdtempSync(join(tmpdir(), 'check-partner-codex-client-')))
const stub = resolve(import.meta.dirname, 'codex-app-server-stub.mjs')
const log = join(root, 'stub.log')
const executable = (path, body) => { writeFileSync(path, body); chmodSync(path, 0o755); return path }
const program = directory => {
  mkdirSync(directory, { recursive: true })
  return executable(join(directory, 'codex'), `#!/bin/sh\nexec "${process.execPath}" "${stub}" "$@"\n`)
}
const entries = () => readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
const received = () => entries().filter(entry => entry.received).map(entry => entry.received)
const spawned = () => entries().filter(entry => entry.spawn).map(entry => entry.spawn)
const alive = pid => { try { process.kill(pid, 0); return true } catch (error) { return error.code !== 'ESRCH' } }
const resetLog = () => writeFileSync(log, '')

try {
  // Lookup: PATH first (relative entries, non-executable files and directories skipped), then app locations in order.
  const pathBin = join(root, 'path-bin')
  const pathProgram = program(pathBin)
  const notExecutable = join(root, 'not-executable'); mkdirSync(notExecutable); writeFileSync(join(notExecutable, 'codex'), '#!/bin/sh\n')
  const directoryNamed = join(root, 'directory-named'); mkdirSync(join(directoryNamed, 'codex'), { recursive: true })
  const appFirst = program(join(root, 'app-first'))
  const appSecond = program(join(root, 'app-second'))
  const missingApp = join(root, 'no-such-app', 'codex')
  assert.deepEqual(CODEX_APP_LOCATIONS.slice(0, 2), ['/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex', '/Applications/Codex.app/Contents/Resources/codex-cli/bin/codex'])
  const relativeDir = 'path-bin'
  process.chdir(root)
  assert.deepEqual(findCodex({ env: { PATH: [relativeDir, notExecutable, directoryNamed, pathBin].join(delimiter) }, appLocations: [appFirst] }), { found: true, path: pathProgram, source: 'path' })
  assert.deepEqual(findCodex({ env: { PATH: [relativeDir, notExecutable, directoryNamed].join(delimiter) }, appLocations: [missingApp, appFirst, appSecond] }), { found: true, path: appFirst, source: 'app' })
  assert.deepEqual(findCodex({ env: {}, appLocations: [appSecond, appFirst] }), { found: true, path: appSecond, source: 'app' })
  assert.deepEqual(findCodex({ env: { PATH: notExecutable }, appLocations: [missingApp] }), { found: false })
  assert.deepEqual(await probeCodex({ env: { PATH: '' }, appLocations: [missingApp] }), { state: 'missing' })

  const env = mode => ({ ...process.env, PATH: pathBin, CODEX_STUB_MODE: mode, CODEX_STUB_LOG: log })

  // Ready: initialize with the stable client identity, the account interface, the full catalog over two pages.
  resetLog()
  const ready = await probeCodex({ env: env('ready'), appLocations: [] })
  assert.deepEqual(ready, {
    state: 'ready', path: pathProgram, source: 'path', account: { type: 'chatgpt', planType: 'plus' },
    models: [
      { id: 'gpt-5.5-codex', name: 'GPT-5.5 Codex', description: '默认模型', isDefault: true, defaultEffort: 'medium', efforts: ['low', 'medium', 'high'] },
      { id: 'gpt-5.5-mini', name: 'GPT-5.5 Mini', description: '更快', isDefault: false, defaultEffort: 'low', efforts: ['minimal', 'low'] },
      { id: 'gpt-5.4', name: 'gpt-5.4', description: '上一代', isDefault: false, defaultEffort: 'high', efforts: ['high'] },
    ],
  }, 'hidden models are left out; the account e-mail is not passed on')
  const [initialize, ...rest] = received()
  assert.deepEqual(entries()[0].argv, ['app-server'])
  assert.equal(initialize.method, 'initialize')
  assert.deepEqual(initialize.params.clientInfo, CODEX_CLIENT_INFO)
  assert.deepEqual(initialize.params.capabilities, { experimentalApi: true, optOutNotificationMethods: [...NOTIFICATIONS_TO_OPT_OUT] })
  assert.ok(!('jsonrpc' in initialize), 'Codex JSON-RPC carries no jsonrpc field')
  assert.deepEqual(rest.map(message => [message.method, message.params]), [
    ['account/read', {}],
    ['model/list', { cursor: null, limit: 100, includeHidden: false }],
    ['model/list', { cursor: 'page-2', limit: 100, includeHidden: false }],
  ])
  assert.equal(alive(spawned()[0]), false, 'the probe process has exited')

  // Signed out: reported as a state; the catalog is not read.
  resetLog()
  assert.deepEqual(await probeCodex({ env: env('signed-out'), appLocations: [] }), { state: 'signed-out', path: pathProgram, source: 'path' })
  assert.deepEqual(received().map(message => message.method), ['initialize', 'account/read'])
  assert.equal(alive(spawned()[0]), false)

  // Timeouts: a server that never answers initialize or model/list ends as unavailable within the deadline, and its process exits.
  for (const mode of ['hang-initialize', 'hang-models']) {
    resetLog()
    const startedAt = Date.now()
    const result = await probeCodex({ env: env(mode), appLocations: [], timeoutMs: 600 })
    assert.equal(result.state, 'unavailable', mode)
    assert.match(result.error, /timed out after/, mode)
    assert.ok(Date.now() - startedAt < 5000, `${mode} returns within the deadline and the close budget`)
    assert.equal(alive(spawned()[0]), false, `${mode} process has exited`)
  }

  // A program that cannot start is unavailable, not a crash.
  const brokenBin = join(root, 'broken'); mkdirSync(brokenBin)
  const broken = executable(join(brokenBin, 'codex'), '#!/bin/sh\nexit 7\n')
  const brokenResult = await probeCodex({ env: { PATH: brokenBin }, appLocations: [] })
  assert.equal(brokenResult.state, 'unavailable')
  assert.equal(brokenResult.path, broken)
  assert.match(brokenResult.error, /closed|exit code=7/)

  // Host: concurrent callers share one process; an unexpected exit fails the pending request, and the next request starts a new process.
  resetLog()
  let mode = 'exit-on-account'
  const host = new AppServerHost({ createTransport: () => createStdioTransport({ binaryPath: pathProgram, args: ['app-server'], env: env(mode) }), clientInfo: CODEX_CLIENT_INFO })
  const [first, second] = await Promise.all([host.ensureStarted(), host.ensureStarted()])
  assert.equal(first, second)
  assert.equal(first.codexHome, '/nonexistent/codex-home')
  assert.equal(spawned().length, 1)
  await assert.rejects(host.readAccount({ timeoutMs: 5000 }), /codex app-server closed: transport failure: codex app-server transport closed: child exited \(exit code=3\)/)
  assert.equal(alive(spawned()[0]), false)
  mode = 'ready'
  assert.deepEqual(await host.readAccount({ timeoutMs: 5000 }), { account: { type: 'chatgpt', email: 'stub@example.invalid', planType: 'plus' }, requiresOpenaiAuth: true })
  assert.deepEqual((await host.readRateLimits({ timeoutMs: 5000 })).rateLimits.primary, { usedPercent: 12, windowDurationMins: 300, resetsAt: 1900000000 }, 'account/rateLimits/read: the plan\'s usage windows')
  assert.equal(spawned().length, 2, 'a new process after the exit')
  // An error response rejects with its code; the connection stays usable.
  await assert.rejects(host.request('thread/fork', {}, { timeoutMs: 5000 }), error => error.code === -32601 && /thread\/fork error -32601/.test(error.message))
  assert.equal((await host.listModels({ timeoutMs: 5000 })).length, 4)
  const lastPid = spawned()[1]
  await host.shutdown()
  assert.equal(host.hasStarted, false)
  assert.equal(alive(lastPid), false, 'shutdown leaves no process')
  assert.ok(entries().some(entry => entry.eof === lastPid), 'shutdown closes stdin first so Codex can save its history')

  // Host, when its process is gone or going, on scripted transports: `spawned` counts the starts, `exit` is a crash.
  {
    const scripted = () => {
      const transports = []
      const createTransport = () => {
        const transport = { sent: [], line: null, ended: null, closes: 0 }
        const answers = { initialize: {}, 'thread/unsubscribe': { status: 'unsubscribed' }, 'account/read': { account: null } }
        transports.push(transport)
        return Object.assign(transport, {
          onLine(handler) { transport.line = handler },
          onClose(handler) { transport.ended = handler },
          exit() { transport.ended({ reason: 'child exited (exit code=7)' }) },
          async writeLine(line) {
            const { id, method } = JSON.parse(line)
            transport.sent.push(method)
            if (answers[method]) queueMicrotask(() => transport.line(JSON.stringify({ id, result: answers[method] })))
          },
          async close() {
            await new Promise(resolve => setTimeout(resolve, 10))
            transport.closes++
          },
        })
      }
      return { transports, host: new AppServerHost({ createTransport, clientInfo: CODEX_CLIENT_INFO }) }
    }
    const settled = () => new Promise(resolve => setTimeout(resolve, 50))
    const release = host => Promise.all(['thread/unsubscribe', 'turn/interrupt'].map(method => host.request(method, { threadId: 't', turnId: 'u' }, { timeoutMs: 1000 })))

    // With a process, letting go of a thread is asked of it; without one it is done, before the first start as after a crash.
    const { host, transports } = scripted()
    assert.deepEqual(await release(host), [{}, {}])
    assert.equal(transports.length, 0, 'letting go starts no process')
    await host.ensureStarted()
    assert.deepEqual(await host.request('thread/unsubscribe', { threadId: 't' }), { status: 'unsubscribed' })
    // The process exits before it answers the interrupt, and is still being cleaned up when more is let go.
    const unanswered = host.request('turn/interrupt', { threadId: 't', turnId: 'u' })
    transports[0].exit()
    assert.equal(host.hasStarted, true, 'the exited process is still being cleaned up')
    assert.deepEqual(await Promise.all([unanswered, release(host)]), [{}, [{}, {}]])
    await settled()
    assert.deepEqual([transports.length, host.hasStarted], [1, false], 'a crash starts nothing by itself')
    // What needs a process still gets a new one, also when it is asked for during the cleanup.
    await host.readAccount({ timeoutMs: 1000 })
    transports[1].exit()
    await host.readAccount({ timeoutMs: 1000 })
    assert.equal(transports.length, 3)
    // A subscriber told of the end may ask at once: the new process waits for the old one, which is closed. The
    // connection failing again meanwhile (two lines too long, read together) does not cancel it.
    let again = null
    host.subscribeThread('t', { notify() {}, request: async () => ({}), disconnected() { again = host.readAccount({ timeoutMs: 1000 }) } })
    const tooLong = 'x'.repeat(16 * 1024 * 1024 + 1)
    for (const line of [tooLong, tooLong]) transports[2].line(line)
    await again
    assert.deepEqual(transports.map(transport => transport.closes), [1, 1, 1, 0])

    // A shutdown during the cleanup cancels the start that waits for it; a later request starts again.
    transports[3].exit()
    const cancelled = assert.rejects(host.readAccount({ timeoutMs: 1000 }), /shut down before the start/)
    await host.shutdown()
    await cancelled
    await settled()
    assert.equal(transports.length, 4, 'no process after shutdown()')
    await host.readAccount({ timeoutMs: 1000 })
    assert.equal(transports.length, 5)

    // dispose() is for good: the process running, starting or waiting to start is stopped and none starts again.
    const phases = {
      running: async ({ host }) => { await host.ensureStarted() },
      starting: async ({ host, transports }) => {
        host.readAccount().catch(() => {})
        assert.equal(transports.length, 1)
      },
      crashed: async ({ host, transports }) => {
        await host.ensureStarted()
        transports[0].exit()
        host.readAccount().catch(() => {})
      },
    }
    for (const [phase, enter] of Object.entries(phases)) {
      const ending = scripted()
      await enter(ending)
      const disposed = ending.host.dispose()
      await assert.rejects(ending.host.readAccount({ timeoutMs: 1000 }), /disposed/, phase)
      await disposed
      assert.deepEqual(await release(ending.host), [{}, {}], phase)
      await assert.rejects(ending.host.readAccount({ timeoutMs: 1000 }), /disposed/, phase)
      await settled()
      assert.deepEqual([ending.transports.map(transport => transport.closes), ending.host.hasStarted], [[1], false], phase)
    }
  }

  // Client: a server request without a handler gets METHOD_NOT_FOUND, an unhandled notification is dropped, a registered handler answers.
  for (const withHandler of [false, true]) {
    resetLog()
    const client = new AppServerClient({ createTransport: () => createStdioTransport({ binaryPath: pathProgram, args: ['app-server'], env: env('server-request') }) })
    if (withHandler) client.setRequestHandler('item/tool/call', async (params, meta) => ({ handled: params.tool, method: meta.method }))
    client.start()
    await client.initialize(CODEX_CLIENT_INFO, {}, { timeoutMs: 5000 })
    const account = await client.request('account/read', {}, { timeoutMs: 5000 })
    assert.equal(account.account.type, 'chatgpt')
    const answer = received().find(message => message.id === 'stub-request')
    if (withHandler) assert.deepEqual(answer, { id: 'stub-request', result: { handled: 'nothing', method: 'item/tool/call' } })
    else assert.deepEqual(answer, { id: 'stub-request', error: { code: -32601, message: 'no handler registered for item/tool/call' } })
    // Client-level timeout and use after close.
    await assert.rejects(client.request('model/list', { cursor: null }, { timeoutMs: 0 }), /timeoutMs must be a positive finite number/)
    await client.close()
    await assert.rejects(client.request('account/read', {}), /after close\(\)/)
    assert.equal(alive(spawned()[0]), false)
  }
  {
    resetLog()
    const client = new AppServerClient({ createTransport: () => createStdioTransport({ binaryPath: pathProgram, args: ['app-server'], env: env('hang-models') }) })
    client.start()
    await client.initialize(CODEX_CLIENT_INFO, {}, { timeoutMs: 5000 })
    await assert.rejects(client.request('model/list', { cursor: null }, { timeoutMs: 200 }), error => error instanceof AppServerRequestTimeoutError && error.method === 'model/list')
    const hanging = assert.rejects(client.request('model/list', { cursor: null }), /codex app-server closed: check closes/, 'close rejects pending requests')
    await client.close({ reason: 'check closes' })
    await hanging
  }

  // Transport: a process that ignores stdin EOF and SIGTERM is killed; close resolves only after the exit.
  resetLog()
  const stubborn = createStdioTransport({ binaryPath: pathProgram, args: ['app-server'], env: env('ignore-eof'), gracefulCloseMs: 200, forceKillGraceMs: 200, killConfirmationMs: 2000 })
  const closes = []
  stubborn.onClose(info => closes.push(info.reason))
  stubborn.onLine(() => {})
  await new Promise(resolve => setTimeout(resolve, 300))
  const stubbornPid = spawned()[0]
  await stubborn.close('check closes a stubborn server')
  assert.equal(alive(stubbornPid), false)
  assert.deepEqual(closes, ['check closes a stubborn server'])
  assert.ok(entries().some(entry => entry.sigterm === stubbornPid), 'SIGTERM came before SIGKILL')
  await assert.rejects(stubborn.writeLine('{}'), /after close/)

  // Catalog bounds: a repeated cursor or a malformed page is an error, never a partial list.
  await assert.rejects(listCodexModels(async () => ({ data: [], nextCursor: 'again' })), /cursor/)
  await assert.rejects(listCodexModels(async () => ({ nextCursor: null })), /Invalid Codex model list/)

  // The Settings · Model engines row names each usage window by its length and says when it comes back.
  const { windowLabel, resetText } = await import('../packages/partners/ui/codex-source.js')
  assert.deepEqual([300, 10080, 43200, 1440, 7, null].map(windowLabel), ['5 小时额度', '本周额度', '30 天额度', '今日额度', '用量额度', '用量额度'])
  const now = Date.UTC(2026, 11, 9, 4)
  assert.equal(resetText(null, now), null)
  assert.equal(resetText(now / 1000 - 1, now), '即将重置')
  assert.equal(resetText(now / 1000 + 3 * 3600 - 60, now), '3 小时后重置')
  assert.match(resetText(now / 1000 + 3 * 86400, now), /^星期.重置$/)
  assert.match(resetText(now / 1000 + 20 * 86400, now), /^\d+月\d+日重置$/)

  console.log('partner codex client passed: lookup order PATH then app locations with missing as a state, initialize with a stable client identity, account/read sign-in state, account/rateLimits/read usage windows named by length, paged model/list, timeouts, unexpected exit and restart, nothing started to let go of a thread or after the host is disposed, server requests, graceful and forced close without leftover processes')
} finally {
  process.chdir(import.meta.dirname)
  rmSync(root, { recursive: true, force: true })
}
