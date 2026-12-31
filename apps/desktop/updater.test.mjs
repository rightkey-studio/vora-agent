/** Unit tests for the independent desktop updater and its update manifest. */
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { windowsInstallBlocker } from './windows-install.mjs'
import { MAX_CHANGES, MAX_MEDIA_BYTES, parseUpdateManifest, signUpdateManifest, updateManifestName, verifyUpdateManifest } from './update-manifest.mjs'
import {
  createDesktopUpdater,
  createUpdateLock,
  defaultFetchStream,
} from './updater.mjs'

const { publicKey, privateKey } = generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } })

function writeFile(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, typeof content === 'string' || Buffer.isBuffer(content) ? content : JSON.stringify(content, null, 2) + '\n')
}

function makeTempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }))
  return dir
}

function makeManifest(version, artifact, payload, { overrideSha256, overrideSize, minimumVersion = '0.1.7', extra = {} } = {}) {
  const file = {
    url: artifact,
    sha256: overrideSha256 ?? createHash('sha256').update(payload).digest('hex'),
    size: overrideSize ?? payload.length,
  }
  return JSON.stringify(signUpdateManifest({ version, minimumVersion, releasedAt: '2026-12-18T08:00:00.000Z', package: file, installer: file, ...extra }, privateKey), null, 2)
}

test('update manifests are named per platform and architecture and validated field by field', () => {
  assert.equal(updateManifestName('darwin', 'arm64'), 'manifest-darwin-arm64.json')
  assert.equal(updateManifestName('win32', 'x64'), 'manifest-win32-x64.json')
  assert.throws(() => updateManifestName('linux', 'x64'), /no manifest for linux-x64/)
  const payload = Buffer.from('installer-payload-bytes')
  const text = makeManifest('0.2.0', 'vora-agent-0.2.0-mac-arm64.zip', payload)
  const parsed = parseUpdateManifest(text)
  assert.deepEqual([parsed.version, parsed.minimumVersion, parsed.package.url, parsed.package.size], ['0.2.0', '0.1.7', 'vora-agent-0.2.0-mac-arm64.zip', payload.length])
  const doc = JSON.parse(text)
  const broken = patch => JSON.stringify({ ...doc, ...patch })
  assert.throws(() => parseUpdateManifest('not json'), /not JSON/)
  assert.throws(() => parseUpdateManifest('[]'), /not a JSON object/)
  assert.throws(() => parseUpdateManifest(broken({ version: 'bad' })), /invalid version/)
  assert.throws(() => parseUpdateManifest(broken({ minimumVersion: undefined })), /invalid minimumVersion/)
  assert.throws(() => parseUpdateManifest(broken({ minimumVersion: '0.3.0' })), /invalid minimumVersion/)
  assert.throws(() => parseUpdateManifest(broken({ releasedAt: 'yesterday' })), /invalid releasedAt/)
  assert.throws(() => parseUpdateManifest(broken({ package: { ...doc.package, sha256: 'ABC' } })), /package\.sha256/)
  assert.throws(() => parseUpdateManifest(broken({ installer: { ...doc.installer, size: 0 } })), /installer\.size/)
  assert.throws(() => parseUpdateManifest(broken({ installer: undefined })), /installer must be an object/)
})

test('a manifest is followed only with our signature over its exact content', async t => {
  const payload = Buffer.from('package')
  const text = makeManifest('0.2.0', 'vora.zip', payload)
  assert.doesNotThrow(() => verifyUpdateManifest(text, publicKey))
  const doc = JSON.parse(text)
  const { signature, ...unsigned } = doc
  assert.throws(() => verifyUpdateManifest(JSON.stringify(unsigned), publicKey), /invalid signature/)
  const evil = JSON.stringify({ ...doc, package: { ...doc.package, url: 'https://evil.example.com/vora.zip' } })
  assert.throws(() => verifyUpdateManifest(evil, publicKey), /invalid signature/)
  const other = generateKeyPairSync('ed25519').privateKey
  assert.throws(() => verifyUpdateManifest(JSON.stringify(signUpdateManifest(unsigned, other)), publicKey), /invalid signature/)

  for (const served of [evil, JSON.stringify(unsigned)]) {
    const stagingDir = makeTempDir(t, 'vora-updater-forged-')
    const updater = createDesktopUpdater({ currentVersion: '0.1.8', platform: 'darwin', arch: 'arm64', stagingDir, publicKey,
      feedUrl: 'https://updates.example.com/', fetchStream: async () => Readable.from([Buffer.from(served)]) })
    const checked = await updater.checkForUpdates()
    assert.equal(checked.errorCode, 'CHECK_FAILED')
    assert.equal(checked.availableVersion, null)
    assert.equal(existsSync(join(stagingDir, 'feed.json')), false, 'a forged minimumVersion is not remembered')
  }
})

const entry = version => ({ version, date: '2026-12-25', time: '10:00:00', summary: `${version} 的亮点`,
  sections: [{ emoji: '🎨', title: '标题', authors: ['castle-x'], detail: '详情。' }] })

test('a manifest carries validated changelog entries and one bounded highlight clip', () => {
  const payload = Buffer.from('package')
  const clip = { url: 'highlight.mp4', sha256: 'a'.repeat(64), size: 10, type: 'video/mp4' }
  const parsed = extra => parseUpdateManifest(makeManifest('0.2.0', 'vora.zip', payload, { extra }))
  assert.deepEqual([parsed({}).changes, parsed({}).media], [[], null])
  assert.deepEqual(parsed({ changes: [entry('0.2.0')] }).changes, [{ ...entry('0.2.0'), format: 2 }])
  assert.throws(() => parsed({ changes: Array.from({ length: MAX_CHANGES + 1 }, () => entry('0.2.0')) }), /at most/)
  assert.throws(() => parsed({ changes: [{ ...entry('0.2.0'), sections: [{ title: 'x' }] }] }), /invalid changes entry/)
  assert.deepEqual(parsed({ media: clip }).media, clip)
  assert.throws(() => parsed({ media: { ...clip, type: 'text/html' } }), /invalid media\.type/)
  assert.throws(() => parsed({ media: { ...clip, size: MAX_MEDIA_BYTES + 1 } }), /media\.size/)
})

test('the state carries the entries newer than this version, and the clip once it is staged; a broken clip is skipped', async t => {
  const payload = Buffer.from('package')
  const clip = Buffer.from('clip-bytes')
  const media = { url: 'highlight.mp4', sha256: createHash('sha256').update(clip).digest('hex'), size: clip.length, type: 'video/mp4' }
  const feed = makeManifest('0.2.0', 'vora.zip', payload, { extra: { changes: ['0.2.0', '0.1.9', '0.1.8'].map(entry), media } })
  for (const [served, expected] of [[clip, true], [Buffer.from('other-byte'), false], [Buffer.concat([clip, clip]), false], [null, false]]) {
    const stagingDir = makeTempDir(t, 'vora-updater-media-')
    const make = () => createDesktopUpdater({ currentVersion: '0.1.8', platform: 'darwin', arch: 'arm64', stagingDir, publicKey,
      feedUrl: 'https://updates.example.com/', fetchStream: async url => {
        if (url.endsWith('.json')) return Readable.from([Buffer.from(feed)])
        if (url.endsWith('.zip')) return Readable.from([payload])
        if (served === null) throw new Error('404')
        return Readable.from([served])
      } })
    const updater = make()
    const checked = await updater.checkForUpdates()
    assert.deepEqual(checked.changes.map(item => item.version), ['0.2.0', '0.1.9'])
    assert.equal(checked.media, null)
    const done = await updater.downloadUpdate()
    assert.equal(done.phase, 'verified')
    assert.equal(done.media !== null, expected)
    if (expected) {
      assert.deepEqual(readFileSync(done.media.path), clip)
      assert.deepEqual((await make().checkForUpdates()).media, done.media, 'a later run finds the staged clip')
    }
  }
})

test('an interrupted download continues where it stopped, also after a restart, and starts over when the server cannot', async t => {
  const payload = Buffer.from('0123456789abcdef'.repeat(8))
  const feed = makeManifest('0.2.0', 'vora.zip', payload)
  for (const ranges of [true, false]) {
    const stagingDir = makeTempDir(t, 'vora-updater-resume-')
    const offsets = []
    let cut = true
    const make = () => createDesktopUpdater({ currentVersion: '0.1.8', platform: 'darwin', arch: 'arm64', stagingDir, publicKey,
      feedUrl: 'https://updates.example.com/', fetchStream: async (url, { offset = 0 } = {}) => {
        if (url.endsWith('.json')) return Readable.from([Buffer.from(feed)])
        offsets.push(offset)
        const from = ranges ? offset : 0
        const stream = Readable.from((async function * () {
          yield payload.subarray(from, 40)
          await new Promise(resolve => setTimeout(resolve, 20))
          if (cut) throw new Error('ECONNRESET')
          yield payload.subarray(40)
        })())
        return Object.assign(stream, { statusCode: from > 0 ? 206 : 200 })
      } })
    const first = make()
    await first.checkForUpdates()
    assert.equal((await first.downloadUpdate()).errorCode, 'DOWNLOAD_INTERRUPTED')
    cut = false
    const next = make()
    await next.recover()
    await next.checkForUpdates()
    const done = await next.downloadUpdate()
    assert.equal(done.phase, 'verified')
    assert.deepEqual(offsets, [0, 40])
    assert.deepEqual(readFileSync(done.stagedFile), payload)
    assert.deepEqual(readdirSync(stagingDir).filter(file => file.endsWith('.part')), [])
  }
})

test('a partial download of a version no longer offered is dropped at the next check', async t => {
  const stagingDir = makeTempDir(t, 'vora-updater-stale-')
  const payload = Buffer.from('package')
  const stale = join(stagingDir, `incoming-${'b'.repeat(64)}.part`)
  const updater = createDesktopUpdater({ currentVersion: '0.1.8', platform: 'darwin', arch: 'arm64', stagingDir, publicKey,
    feedUrl: 'https://updates.example.com/', fetchStream: async () => Readable.from([Buffer.from(makeManifest('0.2.0', 'vora.zip', payload))]) })
  writeFile(stale, 'partial')
  await updater.recover()
  assert.equal(existsSync(stale), true)
  await updater.checkForUpdates()
  assert.equal(existsSync(stale), false)
})

test('defaultFetchStream asks for a range and refuses one that starts elsewhere', async t => {
  const { createServer } = await import('node:http')
  const body = Buffer.from('0123456789')
  let shift = 0
  const server = createServer((request, response) => {
    const start = Number(/^bytes=(\d+)-$/u.exec(request.headers.range ?? '')?.[1] ?? 0) + shift
    if (request.headers.range) response.writeHead(206, { 'content-range': `bytes ${start}-9/10` })
    response.end(body.subarray(start))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.closeAllConnections(); server.close() })
  const url = `http://127.0.0.1:${server.address().port}/file`
  const read = async options => Buffer.concat(await Array.fromAsync(await defaultFetchStream(url, options))).toString()
  assert.equal(await read(), '0123456789')
  assert.equal(await read({ offset: 4 }), '456789')
  shift = 1
  await assert.rejects(read({ offset: 4 }), /HTTP 206/)
})

test('Windows offers automatic installation only to the installed per-user copy', t => {
  const root = makeTempDir(t, 'vora-install-location-')
  const installed = join(root, 'Programs', 'Vora Agent', 'Vora Agent.exe')
  writeFile(installed, 'app')
  assert.equal(windowsInstallBlocker(installed, root), 'unsupported')
  writeFile(join(dirname(installed), 'Uninstall Vora Agent.exe'), 'uninstaller')
  assert.equal(windowsInstallBlocker(installed, root), undefined)
  const unpacked = join(root, 'win-unpacked', 'Vora Agent.exe')
  writeFile(unpacked, 'app')
  assert.equal(windowsInstallBlocker(unpacked, root), 'unsupported')
})

test('Windows verifies the signed release offline before running a staged executable', async t => {
  const stagingDir = makeTempDir(t, 'vora-installer-')
  const payload = Buffer.from('installer')
  const artifact = 'vora-agent-0.2.0-win-x64-unsigned.exe'
  const feed = makeManifest('0.2.0', artifact, payload)
  const applied = []
  const options = { currentVersion: '0.1.14', platform: 'win32', arch: 'x64', stagingDir, publicKey,
    applyInstall: ({ version }) => applied.push(version) }
  const updater = createDesktopUpdater({ ...options,
    fetchStream: async url => Readable.from([url.endsWith('.json') ? feed : payload]) })
  await updater.checkForUpdates()
  const { stagedFile } = await updater.downloadUpdate()
  const offline = createDesktopUpdater(options)
  assert.equal((await offline.recover()).purgedCorrupt, false)
  assert.equal(offline.pendingInstall(), '0.2.0')
  const path = join(stagingDir, 'staged', 'manifest.json')
  const manifest = JSON.parse(readFileSync(path, 'utf8'))
  const replaced = Buffer.from('malicious')
  writeFile(stagedFile, replaced)
  const sha256 = createHash('sha256').update(replaced).digest('hex')
  writeFile(path, { ...manifest, sha256 })
  assert.equal(offline.pendingInstall(), null)
  const forged = JSON.parse(feed)
  forged.package.sha256 = sha256
  writeFile(path, { ...manifest, sha256, signedManifest: JSON.stringify(forged) })
  assert.equal((await offline.installUpdate()).ok, false)
  assert.deepEqual(applied, [])
  assert.equal(existsSync(stagedFile), false)

  await updater.downloadUpdate()
  const retry = createDesktopUpdater(options)
  assert.equal((await retry.installUpdate()).ok, true)
  assert.deepEqual(applied, ['0.2.0'])
  assert.equal((await createDesktopUpdater({ ...options, currentVersion: '0.2.0' }).recover()).installed, '0.2.0')
})

test('Windows rejects a signed feed offering a non-executable package before downloading it', async t => {
  const feed = makeManifest('0.2.0', 'other-platform.zip', Buffer.from('zip'))
  const updater = createDesktopUpdater({
    currentVersion: '0.1.14', platform: 'win32', arch: 'x64', publicKey,
    stagingDir: makeTempDir(t, 'vora-wrong-installer-'),
    fetchStream: async url => {
      assert.ok(url.endsWith('/manifest-win32-x64.json'))
      return Readable.from([feed])
    },
  })
  await updater.checkForUpdates()
  assert.equal((await updater.downloadUpdate()).errorCode, 'INVALID_ARTIFACT_NAME')
})

test('updater verifies size, SHA-256 and signature, enforces active-task lock, and applies cleanly', async t => {
  const stagingDir = makeTempDir(t, 'vora-updater-ok-')
  const payload = Buffer.from('signed-windows-installer-payload-0.2.0')
  const artifact = 'vora-agent-0.2.0-win-x64.exe'
  const feed = makeManifest('0.2.0', artifact, payload)
  const lock = createUpdateLock()
  let appliedPayload = null

  const updater = createDesktopUpdater({
    currentVersion: '0.1.8',
    publicKey,
    platform: 'win32',
    arch: 'x64',
    stagingDir,
    feedUrl: 'https://updates.example.com/',
    lock,
    fetchStream: async url => {
      if (url.endsWith('/manifest-win32-x64.json')) return Readable.from([Buffer.from(feed)])
      if (url.endsWith('/' + artifact)) return Readable.from([payload.subarray(0, 12), payload.subarray(12)])
      throw new Error(`unexpected URL ${url}`)
    },
    verifySignature: async filePath => existsSync(filePath),
    applyInstall: async info => { appliedPayload = info },
  })

  const checked = await updater.checkForUpdates()
  assert.equal(checked.phase, 'available')
  const downloaded = await updater.downloadUpdate()
  assert.equal(downloaded.phase, 'verified')
  assert.ok(downloaded.stagedFile && existsSync(downloaded.stagedFile))

  // Active task & upload locks block cutover
  const releaseTask = lock.acquire('task', 'partner-run-1')
  const releaseUpload = lock.acquire('upload', 'attachment-2')
  const deferred = await updater.installUpdate()
  assert.equal(deferred.ok, false)
  assert.equal(deferred.status, 'deferred')
  assert.equal(deferred.reason, 'active-operations')
  assert.equal(deferred.active.length, 2)
  assert.equal(appliedPayload, null)

  // Releasing one lock is not enough; releasing both allows cutover
  releaseTask()
  releaseTask() // idempotent
  assert.equal((await updater.installUpdate()).status, 'deferred')
  releaseUpload()

  const installed = await updater.installUpdate()
  assert.equal(installed.ok, true)
  assert.equal(installed.status, 'applied')
  assert.equal(installed.version, '0.2.0')
  assert.equal(appliedPayload.version, '0.2.0')
  assert.equal(updater.snapshot().journal.state, 'applied')
})

test('updater recovers cleanly from interrupted, truncated, oversized, corrupt, and bad-signature downloads', async t => {
  const stagingDir = makeTempDir(t, 'vora-updater-errors-')
  const payload = Buffer.from('0123456789abcdef'.repeat(4))
  const artifact = 'vora-agent-0.2.0-mac-arm64.zip'
  const feed = makeManifest('0.2.0', artifact, payload)
  let mode = 'interrupt'
  let sigValid = true

  const updater = createDesktopUpdater({
    currentVersion: '0.1.8',
    publicKey,
    platform: 'darwin',
    arch: 'arm64',
    stagingDir,
    feedUrl: 'https://updates.example.com/',
    fetchStream: async url => {
      if (url.endsWith('/manifest-darwin-arm64.json')) return Readable.from([Buffer.from(feed)])
      if (mode === 'interrupt') {
        return new Readable({
          read() {
            this.push(payload.subarray(0, 10))
            this.destroy(new Error('ECONNRESET'))
          },
        })
      }
      if (mode === 'truncated') return Readable.from([payload.subarray(0, 20)])
      if (mode === 'oversized') return Readable.from([payload, Buffer.from('extra-bytes')])
      if (mode === 'corrupt') return Readable.from([Buffer.from('X'.repeat(payload.length))])
      return Readable.from([payload])
    },
    verifySignature: async () => sigValid,
    applyInstall: async () => {},
  })

  await updater.checkForUpdates()

  // 1. Network interruption keeps the part for the next attempt
  let res = await updater.downloadUpdate()
  assert.equal(res.phase, 'error')
  assert.equal(res.errorCode, 'DOWNLOAD_INTERRUPTED')
  assert.equal(readdirSync(stagingDir).filter(f => f.endsWith('.part')).length, 1)

  // 2. Truncated download rejected
  mode = 'truncated'
  res = await updater.downloadUpdate()
  assert.equal(res.errorCode, 'DOWNLOAD_INTERRUPTED')

  // 3. Oversized download rejected
  mode = 'oversized'
  res = await updater.downloadUpdate()
  assert.equal(res.errorCode, 'DOWNLOAD_OVERSIZED')

  // 4. Corrupt checksum rejected
  mode = 'corrupt'
  res = await updater.downloadUpdate()
  assert.equal(res.errorCode, 'CHECKSUM_MISMATCH')

  // 5. Invalid signature rejected
  mode = 'good'
  sigValid = false
  res = await updater.downloadUpdate()
  assert.equal(res.errorCode, 'SIGNATURE_INVALID')

  // 6. Clean retry succeeds
  sigValid = true
  res = await updater.downloadUpdate()
  assert.equal(res.phase, 'verified')

  // 7. Disk corruption after staging is caught before install and auto-recovered on next download
  writeFile(res.stagedFile, Buffer.from('corrupted-on-disk'))
  const blockedInstall = await updater.installUpdate()
  assert.equal(blockedInstall.ok, false)
  assert.equal(blockedInstall.reason, 'corrupt-staged-file')

  const redownloaded = await updater.downloadUpdate()
  assert.equal(redownloaded.phase, 'verified')
})

test('updater rolls back failed installation and recovers from mid-cutover crash on startup', async t => {
  const stagingDir = makeTempDir(t, 'vora-updater-rollback-')
  const payload = Buffer.from('valid-payload-for-rollback')
  const artifact = 'vora-agent-0.2.0-win-x64.exe'
  const feed = makeManifest('0.2.0', artifact, payload)
  const rollbacks = []

  const updater = createDesktopUpdater({
    currentVersion: '0.1.8',
    publicKey,
    platform: 'win32',
    arch: 'x64',
    stagingDir,
    feedUrl: 'https://updates.example.com/',
    fetchStream: async url => Readable.from([Buffer.from(url.endsWith('.json') ? feed : payload)]),
    applyInstall: async () => { throw new Error('installer exited with code 1603') },
    rollbackInstall: async info => { rollbacks.push(info) },
  })

  await updater.checkForUpdates()
  await updater.downloadUpdate()
  const outcome = await updater.installUpdate()
  assert.equal(outcome.ok, false)
  assert.equal(outcome.status, 'rolled-back')
  assert.equal(rollbacks.length, 1)
  assert.equal(rollbacks[0].previousVersion, '0.1.8')
  assert.equal(rollbacks[0].failedVersion, '0.2.0')
  assert.equal(updater.snapshot().journal.state, 'rolled-back')

  // Simulate crash mid-cutover + leftover .part + corrupt staged file
  writeFile(join(stagingDir, 'incoming-crash.part'), 'partial')
  writeFile(join(stagingDir, 'update-journal.json'), { state: 'applying', version: '0.2.1' })
  writeFile(join(stagingDir, 'staged', artifact), 'tampered')
  const recovered = await updater.recover()
  assert.equal(recovered.cleanedPartials, 1)
  assert.equal(recovered.rolledBack, true)
  assert.equal(recovered.purgedCorrupt, true)
  assert.equal(rollbacks.length, 2)
  assert.equal(rollbacks[1].reason, 'interrupted-cutover')
})

test('updater enforces protocol/filename security, post-verify lock re-check, and zero npm deps', async t => {
  const stagingDir = makeTempDir(t, 'vora-updater-sec-')
  assert.throws(() => createDesktopUpdater({
    currentVersion: '0.1.8',
    stagingDir,
    feedUrl: 'file:///tmp/evil/',
  }), /must use http\(s\)/)

  // Reject https feed -> http artifact downgrade
  const payload = Buffer.from('downgrade-payload')
  const downgradeFeed = makeManifest('0.2.0', 'http://insecure.example.com/vora.zip', payload)
  const downgradeUpdater = createDesktopUpdater({
    currentVersion: '0.1.8',
    publicKey,
    platform: 'win32',
    arch: 'x64',
    stagingDir,
    feedUrl: 'https://updates.example.com/',
    fetchStream: async () => Readable.from([Buffer.from(downgradeFeed)]),
  })
  await downgradeUpdater.checkForUpdates()
  const dg = await downgradeUpdater.downloadUpdate()
  assert.equal(dg.phase, 'error')
  assert.equal(dg.errorCode, 'INSECURE_DOWNGRADE')

  // TOCTOU lock check after async verifySignature
  const lock = createUpdateLock()
  const feed = makeManifest('0.2.0', 'vora-agent-0.2.0-win-x64.exe', payload)
  let releaseMidVerify = null
  let applyCalled = false
  const raceUpdater = createDesktopUpdater({
    currentVersion: '0.1.8',
    publicKey,
    platform: 'win32',
    arch: 'x64',
    stagingDir,
    feedUrl: 'https://updates.example.com/',
    lock,
    fetchStream: async url => Readable.from([Buffer.from(url.endsWith('.json') ? feed : payload)]),
    verifySignature: async () => {
      if (releaseMidVerify === null && existsSync(join(stagingDir, 'staged', 'manifest.json'))) {
        releaseMidVerify = lock.acquire('task', 'started-during-verify')
      }
      return true
    },
    applyInstall: async () => { applyCalled = true },
  })
  await raceUpdater.checkForUpdates()
  await raceUpdater.downloadUpdate()
  const deferred = await raceUpdater.installUpdate()
  assert.equal(deferred.ok, false)
  assert.equal(deferred.status, 'deferred')
  assert.equal(applyCalled, false)
  releaseMidVerify?.()

  // recover() cleans orphaned staged-next-* and unsafe manifest.file
  mkdirSync(join(stagingDir, 'staged-next-orphan'), { recursive: true })
  writeFile(join(stagingDir, 'staged', 'manifest.json'), { version: '0.2.0', file: '../escape.exe', sha256: 'abc' })
  const rec = await raceUpdater.recover()
  assert.equal(rec.cleanedPartials, 1)
  assert.equal(rec.purgedCorrupt, true)
  assert.equal(existsSync(join(stagingDir, 'staged-next-orphan')), false)

  // The updater and the modules it loads run inside the packaged app: no npm imports
  for (const file of ['updater.mjs', 'update-manifest.mjs', 'rename.mjs']) {
    const src = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8')
    for (const [, spec] of src.matchAll(/^\s*import\s+.*?\s+from\s+['"]([^'"]+)['"]/gmu)) {
      assert.ok(spec.startsWith('node:') || spec.startsWith('.'), `${file} must not import npm package "${spec}"`)
    }
  }
})
