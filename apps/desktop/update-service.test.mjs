/** Update scheduling, minimum versions, withdrawal, launch-time install and manual fallbacks. */
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { PRODUCT_RELEASES_URL } from '../../independent/brand.mjs'
import { createUpdateService, DOWNLOAD_RETRY_DELAYS_MS, FIRST_CHECK_DELAY_MS, NUDGE_INTERVAL_MS, NUDGE_RETRY_MS, updateView } from './update-service.mjs'
import { parseUpdateManifest, signUpdateManifest } from './update-manifest.mjs'
import { createDesktopUpdater, MAX_INSTALL_FAILURES } from './updater.mjs'

const { publicKey, privateKey } = generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } })

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'vora-update-service-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function release(version, { minimumVersion = '0.1.0' } = {}) {
  const payload = Buffer.from(`vora-agent ${version} payload `.repeat(64))
  const artifact = `vora-agent-${version}-mac-arm64-update.zip`
  const file = { url: artifact, sha256: createHash('sha256').update(payload).digest('hex'), size: payload.length }
  return { version, payload, artifact, text: JSON.stringify(signUpdateManifest({ version, minimumVersion, releasedAt: '2026-12-18T08:00:00.000Z', package: file, installer: file }, privateKey)) }
}

/** A feed whose offered release the test swaps; downloads can be held open to model a slow network. */
function feed(initial) {
  const state = { current: initial, hold: null, releases: new Map([[initial.version, initial]]) }
  return {
    offer(next) { state.current = next; state.releases.set(next.version, next) },
    holdDownloads() {
      let resume
      state.hold = new Promise(resolve => { resume = resolve })
      return () => { state.hold = null; resume() }
    },
    async fetchStream(url) {
      if (url.endsWith('/manifest-darwin-arm64.json')) return Readable.from([Buffer.from(state.current.text)])
      const item = [...state.releases.values()].find(entry => url.endsWith('/' + entry.artifact))
      if (!item) throw new Error('unexpected ' + url)
      // Like a socket, the stream can be destroyed while it waits for more bytes.
      const stream = new Readable({ read() {} })
      const finish = () => { if (!stream.destroyed) { stream.push(item.payload.subarray(16)); stream.push(null) } }
      stream.push(item.payload.subarray(0, 16))
      if (state.hold) void state.hold.then(finish)
      else finish()
      return stream
    },
  }
}

function updater(t, source, options = {}) {
  return createDesktopUpdater({
    currentVersion: '0.1.9', platform: 'darwin', arch: 'arm64', publicKey,
    stagingDir: options.stagingDir ?? tempDir(t), feedUrl: 'https://updates.example.com/',
    fetchStream: source.fetchStream, applyInstall: async () => {}, ...options,
  })
}

function manualTimers() {
  const pending = []
  return {
    pending,
    setTimeout: (fn, ms) => { const timer = { fn, ms }; pending.push(timer); return timer },
    clearTimeout: timer => { const index = pending.indexOf(timer); if (index >= 0) pending.splice(index, 1) },
    setInterval: (fn, ms) => ({ fn, ms, interval: true }),
    clearInterval: () => {},
  }
}

test('the feed names a minimumVersion no newer than its version', () => {
  assert.equal(parseUpdateManifest(release('0.2.0', { minimumVersion: '0.1.9' }).text).minimumVersion, '0.1.9')
  assert.throws(() => parseUpdateManifest(release('0.2.0', { minimumVersion: undefined }).text.replace('"minimumVersion":"0.1.0",', '')), /invalid minimumVersion/)
  assert.throws(() => parseUpdateManifest(release('0.2.0', { minimumVersion: '0.3.0' }).text), /invalid minimumVersion/)
  assert.throws(() => parseUpdateManifest(release('0.2.0', { minimumVersion: 'soon' }).text), /invalid minimumVersion/)
})

test('a minimumVersion above the running version is remembered, and blocks the next launch only while the feed is reachable', async t => {
  const stagingDir = tempDir(t)
  const source = feed(release('0.2.0', { minimumVersion: '0.2.0' }))
  const first = updater(t, source, { stagingDir })
  assert.equal(first.snapshot().required, false)
  await first.checkForUpdates()
  assert.equal(first.snapshot().required, true)
  assert.equal(updateView(first.snapshot(), { deferred: false, startupRequired: false }).blocking, false)

  const next = updater(t, { fetchStream: async () => { throw new Error('offline') } }, { stagingDir })
  assert.equal(next.snapshot().required, true)
  assert.equal(updateView(next.snapshot(), { deferred: false, startupRequired: true }).blocking, true)
  await next.checkForUpdates()
  const offline = updateView(next.snapshot(), { deferred: false, startupRequired: true })
  assert.equal(offline.blocking, false)
  assert.equal(offline.required, true)
})

test('a staged version the feed withdrew is dropped, and a staged one it still offers is reused after a restart', async t => {
  const stagingDir = tempDir(t)
  const source = feed(release('0.2.0'))
  const first = updater(t, source, { stagingDir })
  await first.checkForUpdates()
  assert.equal((await first.downloadUpdate()).phase, 'verified')

  const again = updater(t, source, { stagingDir })
  assert.equal(again.pendingInstall(), '0.2.0')
  assert.equal((await again.checkForUpdates()).phase, 'verified')

  source.offer(release('0.1.9'))
  const withdrawn = await updater(t, source, { stagingDir }).checkForUpdates()
  assert.equal(withdrawn.phase, 'up-to-date')
  assert.equal(withdrawn.journal.state, 'withdrawn')
  assert.equal(updater(t, source, { stagingDir }).pendingInstall(), null)
})

test('a download is installed at the next launch once, and repeated or rolled-back installs fall back to the installer', async t => {
  const stagingDir = tempDir(t)
  const source = feed(release('0.2.0'))
  let outcome
  const make = () => updater(t, source, { stagingDir, installOutcome: () => outcome })
  const first = make()
  await first.checkForUpdates()
  await first.downloadUpdate()

  const launch = make()
  const service = createUpdateService({ updater: launch, busy: async () => false, quit: () => {}, openExternal: async () => {}, emit: () => {} })
  assert.equal(await service.installPending(), true)

  outcome = { state: 'abandoned', reason: 'old-process-running' }
  const failed = make()
  assert.equal((await failed.recover()).installFailed.failures, 1)
  assert.equal(failed.pendingInstall(), null, 'a version that did not take waits for the user instead of looping at launch')
  assert.equal((await failed.checkForUpdates()).phase, 'verified')
  assert.equal(updateView(failed.snapshot(), { deferred: false, startupRequired: false }).failed, true)

  for (let attempt = 2; attempt <= MAX_INSTALL_FAILURES; attempt++) {
    await make().installUpdate()
    await make().recover()
  }
  const exhausted = await make().checkForUpdates()
  assert.equal(exhausted.phase, 'manual-required')
  assert.equal(exhausted.manualReason, 'install-failed')
  assert.equal(exhausted.manualUrl, `${PRODUCT_RELEASES_URL}v0.2.0`)

  const reinstalled = updater(t, source, { stagingDir, currentVersion: '0.2.0' })
  assert.equal((await reinstalled.recover()).installed, '0.2.0', 'an installer copy of the version clears the failures')
  assert.equal(reinstalled.snapshot().journal.failures, undefined)
})

test('one rolled-back swap is enough to fall back to the installer', async t => {
  const stagingDir = tempDir(t)
  const source = feed(release('0.2.0'))
  const make = () => updater(t, source, { stagingDir, installOutcome: () => ({ state: 'rolled-back', reason: 'exited' }) })
  const first = make()
  await first.checkForUpdates()
  await first.downloadUpdate()
  await first.installUpdate()
  await make().recover()
  const next = await make().checkForUpdates()
  assert.equal(next.phase, 'manual-required')
  assert.equal(next.manualReason, 'install-failed')
})

test('a copy that cannot replace itself goes to the release page', async t => {
  const source = feed(release('0.2.0'))
  const checked = await updater(t, source, { installBlocker: () => 'not-in-applications' }).checkForUpdates()
  assert.equal(checked.phase, 'manual-required')
  assert.equal(checked.manualReason, 'not-in-applications')
  let opened
  const service = createUpdateService({ updater: updater(t, source, { installBlocker: () => 'unsupported' }), busy: async () => false,
    quit: () => {}, openExternal: async url => { opened = url }, emit: () => {} })
  assert.equal((await service.check()).phase, 'manual')
  assert.equal(await service.openInstaller(), true)
  assert.equal(opened, `${PRODUCT_RELEASES_URL}v0.2.0`)
})

test('the service checks after launch, downloads in the background, and switches to a newer version mid-download', async t => {
  const source = feed(release('0.2.0'))
  const timers = manualTimers()
  const views = []
  let service
  const instance = updater(t, source, { onChange: state => service.changed(state) })
  service = createUpdateService({ updater: instance, busy: async () => false, quit: () => {}, openExternal: async () => {},
    emit: view => views.push(view), timers })
  service.start()
  assert.equal(timers.pending[0].ms, FIRST_CHECK_DELAY_MS)

  const resume = source.holdDownloads()
  await service.check()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(service.view().phase, 'downloading')
  assert.equal(service.view().version, '0.2.0')

  source.offer(release('0.3.0'))
  await service.check()
  resume()
  for (let i = 0; i < 20 && service.view().phase !== 'ready'; i++) await new Promise(resolve => setTimeout(resolve, 5))
  assert.equal(service.view().phase, 'ready')
  assert.equal(service.view().version, '0.3.0')
  assert.equal(instance.snapshot().journal.version, '0.3.0')
  assert.ok(views.some(view => view.phase === 'downloading'))
  service.dispose()
})

test('coming back to the app checks again after five minutes, or a minute after a check that failed', async t => {
  const source = feed(release('0.1.9'))
  let clock = 1_000_000
  let reads = 0
  let offline = false
  const service = createUpdateService({
    updater: updater(t, { fetchStream: async url => { reads++; if (offline) throw new Error('offline'); return source.fetchStream(url) } }),
    busy: async () => false, quit: () => {}, openExternal: async () => {}, emit: () => {}, timers: manualTimers(), now: () => clock })
  const nudge = async () => { const before = reads; service.nudge(); await new Promise(resolve => setTimeout(resolve, 10)); return reads - before }
  assert.equal(await nudge(), 0, 'nothing before the service starts')
  service.start()
  clock += NUDGE_INTERVAL_MS - 1
  assert.equal(await nudge(), 0)
  clock += 1
  assert.equal(await nudge(), 1)
  assert.equal(await nudge(), 0)
  offline = true
  clock += NUDGE_INTERVAL_MS
  assert.equal(await nudge(), 1)
  clock += NUDGE_RETRY_MS - 1
  assert.equal(await nudge(), 0)
  clock += 1
  assert.equal(await nudge(), 1)
  service.dispose()
  clock += NUDGE_INTERVAL_MS
  assert.equal(await nudge(), 0, 'nothing after it stops')
})

test('a version ready to install stays on screen through later checks until the feed names another', async t => {
  const source = feed(release('0.2.0'))
  const views = []
  let service
  const instance = updater(t, source, { onChange: state => service.changed(state) })
  service = createUpdateService({ updater: instance, busy: async () => false, quit: () => {}, openExternal: async () => {},
    emit: view => views.push(view.phase), timers: manualTimers() })
  const settle = async version => { for (let i = 0; i < 50 && !(service.view().phase === 'ready' && service.view().version === version); i++) await new Promise(resolve => setTimeout(resolve, 5)) }
  await service.check()
  await settle('0.2.0')
  views.length = 0
  await service.check()
  assert.deepEqual(views, [])
  assert.equal(service.view().phase, 'ready')
  source.offer(release('0.3.0'))
  await service.check()
  await settle('0.3.0')
  assert.equal(service.view().version, '0.3.0')
  source.offer(release('0.1.9'))
  await service.check()
  assert.equal(service.view().phase, 'latest', 'a withdrawn version leaves the screen')
})

test('an interrupted download continues by itself a few times, then waits for the next check', async t => {
  const source = feed(release('0.2.0'))
  let cut = true
  const timers = manualTimers()
  const service = createUpdateService({ updater: updater(t, { fetchStream: async url => {
    if (cut && !url.endsWith('.json')) throw new Error('ECONNRESET')
    return source.fetchStream(url)
  } }), busy: async () => false, quit: () => {}, openExternal: async () => {}, emit: () => {}, timers })
  const idle = () => new Promise(resolve => setTimeout(resolve, 20))
  const retry = () => timers.pending.find(timer => DOWNLOAD_RETRY_DELAYS_MS.includes(timer.ms))
  await service.check()
  await idle()
  for (const ms of DOWNLOAD_RETRY_DELAYS_MS) {
    const timer = retry()
    assert.equal(timer.ms, ms)
    timers.clearTimeout(timer)
    await timer.fn()
    await idle()
  }
  assert.equal(retry(), undefined)
  assert.equal(service.view().phase, 'error')
  cut = false
  await service.check()
  await idle()
  assert.equal(service.view().phase, 'ready')
})

test('restart waits while work is running, and quits once the swap is handed off', async t => {
  const source = feed(release('0.2.0'))
  let running = true
  let quits = 0
  const applied = []
  const instance = updater(t, source, { applyInstall: async info => { applied.push(info.version) } })
  const service = createUpdateService({ updater: instance, busy: async () => running, quit: () => { quits++ },
    openExternal: async () => {}, emit: () => {}, timers: manualTimers() })
  await instance.checkForUpdates()
  await instance.downloadUpdate()

  const held = await service.install()
  assert.equal(held.phase, 'ready')
  assert.equal(held.deferred, true)
  assert.deepEqual(applied, [])

  running = false
  const [done] = await Promise.all([service.install(), service.install()])
  assert.equal(done.phase, 'installing')
  assert.deepEqual(applied, ['0.2.0'])
  assert.equal(quits, 1)
  assert.equal((await service.install()).phase, 'installing', 'a second click does not start another swap')
  assert.equal(quits, 1)
})

test('aborting a real HTTP download that stalls mid-body settles at once and stages nothing', async t => {
  const { createServer } = await import('node:http')
  const { existsSync } = await import('node:fs')
  const item = release('0.2.0')
  const server = createServer((request, response) => {
    if (request.url.endsWith('/manifest-darwin-arm64.json')) return response.end(item.text)
    response.writeHead(200, { 'content-length': item.payload.length })
    response.write(item.payload.subarray(0, 16))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.closeAllConnections(); server.close() })
  const stagingDir = tempDir(t)
  const instance = createDesktopUpdater({ currentVersion: '0.1.9', platform: 'darwin', arch: 'arm64', publicKey, stagingDir,
    feedUrl: `http://127.0.0.1:${server.address().port}/`, applyInstall: async () => {} })
  await instance.checkForUpdates()
  const controller = new AbortController()
  const download = instance.downloadUpdate({ signal: controller.signal })
  while (instance.snapshot().received === 0) await new Promise(resolve => setTimeout(resolve, 5))
  controller.abort()
  const result = await download
  assert.equal(result.errorCode, 'DOWNLOAD_ABORTED')
  assert.equal(existsSync(join(stagingDir, 'staged')), false)
  assert.equal(updateView(result, { deferred: false, startupRequired: false }).phase, 'downloading')
})
