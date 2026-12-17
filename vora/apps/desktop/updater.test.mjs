/** Unit tests for independent desktop auto-updater and standalone plugin updates. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import yaml from 'js-yaml'
import { PRODUCT_PREINSTALLED_BUNDLES, PRODUCT_RELEASES_URL } from '../../independent/brand.mjs'
import {
  applyStagedPluginUpdate,
  rollbackPluginUpdate,
  stagePluginUpdate,
} from './plugin-updates.mjs'
import {
  createDesktopUpdater,
  createUpdateLock,
  manualInstallerPage,
  parseChannelManifest,
} from './updater.mjs'

function writeFile(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, typeof content === 'string' || Buffer.isBuffer(content) ? content : JSON.stringify(content, null, 2) + '\n')
}

function makeTempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }))
  return dir
}

function makeBundleSources(root, version, extraText = '') {
  const sources = {}
  for (const bundle of PRODUCT_PREINSTALLED_BUNDLES) {
    const short = bundle.slice('@dsh-plugins/'.length)
    const dir = join(root, `src-${version}`, short)
    writeFile(join(dir, 'package.json'), { name: bundle, version, main: './index.js' })
    writeFile(join(dir, 'index.js'), `export const version = ${JSON.stringify(version + extraText)}\n`)
    sources[bundle] = dir
  }
  return sources
}

function makeChannelYaml(version, artifactName, payload, { overrideSha512, overrideSha256, overrideSize } = {}) {
  const sha512 = overrideSha512 ?? createHash('sha512').update(payload).digest('base64')
  const sha256 = overrideSha256 ?? createHash('sha256').update(payload).digest('hex')
  const size = overrideSize ?? payload.length
  return yaml.dump({
    version,
    path: artifactName,
    sha512,
    sha256,
    files: [{ url: artifactName, sha512, sha256, size }],
  })
}

test('manualInstallerPage redirects only unsigned macOS builds', () => {
  assert.equal(manualInstallerPage({ voraUnsigned: true }, 'darwin', '0.2.0'), `${PRODUCT_RELEASES_URL}v0.2.0`)
  assert.equal(manualInstallerPage({ voraUnsigned: false }, 'darwin', '0.2.0'), undefined)
  assert.equal(manualInstallerPage({ voraUnsigned: true }, 'win32', '0.2.0'), undefined)
  assert.equal(manualInstallerPage(null, 'darwin', '0.2.0'), undefined)
})

test('parseChannelManifest validates required fields and rejects malformed YAML', () => {
  const payload = Buffer.from('installer-payload-bytes')
  const parsed = parseChannelManifest(makeChannelYaml('0.2.0', 'vora-agent-0.2.0-mac-arm64.zip', payload))
  assert.equal(parsed.version, '0.2.0')
  assert.equal(parsed.url, 'vora-agent-0.2.0-mac-arm64.zip')
  assert.equal(parsed.size, payload.length)
  assert.throws(() => parseChannelManifest('not: [valid'), /malformed channel YAML/)
  assert.throws(() => parseChannelManifest(yaml.dump({ version: 'bad', path: 'x.zip', sha512: 'abc' })), /invalid version/)
})

test('unsigned macOS updater stops at manual-required with GitHub release URL', async t => {
  const stagingDir = makeTempDir(t, 'vora-updater-unsigned-')
  const payload = Buffer.from('dmg-bytes')
  const yml = makeChannelYaml('0.2.0', 'vora-agent-0.2.0-mac-arm64-unsigned.zip', payload)
  const updater = createDesktopUpdater({
    currentVersion: '0.1.8',
    manifest: { voraUnsigned: true },
    platform: 'darwin',
    stagingDir,
    feedUrl: 'https://updates.example.com/',
    fetchStream: async url => {
      assert.ok(url.endsWith('/nightly-mac.yml'))
      return Readable.from([Buffer.from(yml)])
    },
  })
  const state = await updater.checkForUpdates()
  assert.equal(state.phase, 'manual-required')
  assert.equal(state.manualUrl, `${PRODUCT_RELEASES_URL}v0.2.0`)
})

test('updater verifies SHA-512/SHA-256 + signature, enforces active-task lock, and applies cleanly', async t => {
  const stagingDir = makeTempDir(t, 'vora-updater-ok-')
  const payload = Buffer.from('signed-windows-installer-payload-0.2.0')
  const artifact = 'vora-agent-0.2.0-win-x64.exe'
  const yml = makeChannelYaml('0.2.0', artifact, payload)
  const lock = createUpdateLock()
  let appliedPayload = null

  const updater = createDesktopUpdater({
    currentVersion: '0.1.8',
    manifest: { voraUnsigned: false },
    platform: 'win32',
    stagingDir,
    feedUrl: 'https://updates.example.com/',
    lock,
    fetchStream: async url => {
      if (url.endsWith('/nightly.yml')) return Readable.from([Buffer.from(yml)])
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
  const yml = makeChannelYaml('0.2.0', artifact, payload)
  let mode = 'interrupt'
  let sigValid = true

  const updater = createDesktopUpdater({
    currentVersion: '0.1.8',
    manifest: { voraUnsigned: false },
    platform: 'darwin',
    stagingDir,
    feedUrl: 'https://updates.example.com/',
    fetchStream: async url => {
      if (url.endsWith('/nightly-mac.yml')) return Readable.from([Buffer.from(yml)])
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

  // 1. Network interruption cleans up .part
  let res = await updater.downloadUpdate()
  assert.equal(res.phase, 'error')
  assert.equal(res.errorCode, 'DOWNLOAD_INTERRUPTED')
  assert.equal(readdirSync(stagingDir).filter(f => f.endsWith('.part')).length, 0)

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
  const yml = makeChannelYaml('0.2.0', artifact, payload)
  const rollbacks = []

  const updater = createDesktopUpdater({
    currentVersion: '0.1.8',
    manifest: { voraUnsigned: false },
    platform: 'win32',
    stagingDir,
    feedUrl: 'https://updates.example.com/',
    fetchStream: async url => Readable.from([Buffer.from(url.endsWith('.yml') ? yml : payload)]),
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

test('plugin-updates stages, defers under active lock, applies atomically, rolls back, and cleans stale copies', t => {
  const root = makeTempDir(t, 'vora-plugin-updates-')
  const profileDir = join(root, 'profile')
  const stagingDir = join(root, 'vora-updates')
  mkdirSync(profileDir, { recursive: true })
  writeFile(join(profileDir, 'package.json'), { name: 'dsh-profile-vora', dependencies: {} })

  // Stage v0.1.9 over shell v0.1.8
  const sources19 = makeBundleSources(root, '0.1.9')
  writeFile(join(stagingDir, 'incoming-abandoned', 'junk.txt'), 'orphan')
  const staged = stagePluginUpdate(stagingDir, { version: '0.1.9', sources: sources19 })
  assert.equal(staged.version, '0.1.9')
  assert.equal(existsSync(join(stagingDir, 'incoming-abandoned')), false)

  // Active lock defers swap and keeps staged/ intact
  const lock = createUpdateLock()
  const releaseApproval = lock.acquire('approval', 'tool-write')
  const deferred = applyStagedPluginUpdate(profileDir, stagingDir, '0.1.8', { lock })
  assert.equal(deferred.kind, 'deferred')
  assert.equal(existsSync(join(stagingDir, 'staged')), true)
  releaseApproval()

  // Apply v0.1.9
  const applied = applyStagedPluginUpdate(profileDir, stagingDir, '0.1.8', { lock })
  assert.equal(applied.kind, 'applied')
  assert.equal(applied.version, '0.1.9')
  const hubPkg = JSON.parse(readFileSync(join(profileDir, 'node_modules', '@dsh-plugins', 'dsh-hub', 'package.json'), 'utf8'))
  assert.equal(hubPkg.version, '0.1.9')

  // Stage v0.1.10, tamper one file -> rejected without disturbing v0.1.9
  const sources110 = makeBundleSources(root, '0.1.10')
  stagePluginUpdate(stagingDir, { version: '0.1.10', sources: sources110 })
  writeFile(join(stagingDir, 'staged', 'dsh-hub', 'index.js'), 'tampered!')
  const rejected = applyStagedPluginUpdate(profileDir, stagingDir, '0.1.8')
  assert.equal(rejected.kind, 'rejected')
  assert.match(rejected.reason, /checksum mismatch/)
  assert.equal(JSON.parse(readFileSync(join(profileDir, 'node_modules', '@dsh-plugins', 'dsh-hub', 'package.json'), 'utf8')).version, '0.1.9')

  // Stage valid v0.1.10, simulate mid-swap rename error -> atomic rollback leaves v0.1.9 intact
  stagePluginUpdate(stagingDir, { version: '0.1.10', sources: sources110 })
  let moveCount = 0
  assert.throws(() => applyStagedPluginUpdate(profileDir, stagingDir, '0.1.8', {
    renameFn(from, to) {
      moveCount++
      if (moveCount === 5) throw Object.assign(new Error('simulated swap failure'), { code: 'EIO' })
      renameSync(from, to)
    },
  }), /simulated swap failure/)
  assert.equal(JSON.parse(readFileSync(join(profileDir, 'node_modules', '@dsh-plugins', 'dsh-hub', 'package.json'), 'utf8')).version, '0.1.9')

  // Apply v0.1.10 cleanly, then explicitly roll back to v0.1.9
  stagePluginUpdate(stagingDir, { version: '0.1.10', sources: sources110 })
  assert.equal(applyStagedPluginUpdate(profileDir, stagingDir, '0.1.8').kind, 'applied')
  assert.equal(JSON.parse(readFileSync(join(profileDir, 'node_modules', '@dsh-plugins', 'dsh-hub', 'package.json'), 'utf8')).version, '0.1.10')

  const rolled = rollbackPluginUpdate(profileDir, stagingDir)
  assert.equal(rolled.kind, 'rolled-back')
  assert.equal(rolled.restoredVersion, '0.1.9')
  assert.equal(JSON.parse(readFileSync(join(profileDir, 'node_modules', '@dsh-plugins', 'dsh-hub', 'package.json'), 'utf8')).version, '0.1.9')

  // Newer installer shell (0.1.9) removes stale plugin copies <= shellVersion
  const reverted = applyStagedPluginUpdate(profileDir, stagingDir, '0.1.9')
  assert.equal(reverted.kind, 'reverted')
  assert.equal(reverted.version, '0.1.9')
  assert.equal(existsSync(join(profileDir, 'node_modules', '@dsh-plugins', 'dsh-hub')), false)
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
  const downgradeYml = makeChannelYaml('0.2.0', 'http://insecure.example.com/vora.zip', payload)
  const downgradeUpdater = createDesktopUpdater({
    currentVersion: '0.1.8',
    manifest: { voraUnsigned: false },
    platform: 'win32',
    stagingDir,
    feedUrl: 'https://updates.example.com/',
    fetchStream: async () => Readable.from([Buffer.from(downgradeYml)]),
  })
  await downgradeUpdater.checkForUpdates()
  const dg = await downgradeUpdater.downloadUpdate()
  assert.equal(dg.phase, 'error')
  assert.equal(dg.errorCode, 'INSECURE_DOWNGRADE')

  // TOCTOU lock check after async verifySignature
  const lock = createUpdateLock()
  const yml = makeChannelYaml('0.2.0', 'vora-agent-0.2.0-win-x64.exe', payload)
  let releaseMidVerify = null
  let applyCalled = false
  const raceUpdater = createDesktopUpdater({
    currentVersion: '0.1.8',
    manifest: { voraUnsigned: false },
    platform: 'win32',
    stagingDir,
    feedUrl: 'https://updates.example.com/',
    lock,
    fetchStream: async url => Readable.from([Buffer.from(url.endsWith('.yml') ? yml : payload)]),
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
  writeFile(join(stagingDir, 'staged', 'manifest.json'), { version: '0.2.0', file: '../escape.exe', sha512: 'abc' })
  const rec = await raceUpdater.recover()
  assert.equal(rec.cleanedPartials, 1)
  assert.equal(rec.purgedCorrupt, true)
  assert.equal(existsSync(join(stagingDir, 'staged-next-orphan')), false)

  // Verify updater.mjs and plugin-updates.mjs have zero external npm imports
  for (const file of ['updater.mjs', 'plugin-updates.mjs']) {
    const src = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8')
    for (const [, spec] of src.matchAll(/^\s*import\s+.*?\s+from\s+['"]([^'"]+)['"]/gmu)) {
      assert.ok(spec.startsWith('node:') || spec.startsWith('.'), `${file} must not import npm package "${spec}"`)
    }
  }
})
