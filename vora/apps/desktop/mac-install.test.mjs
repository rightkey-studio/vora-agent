/** Tests for the macOS whole-app swap, run against fake bundles whose executables are shell scripts. */
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import test from 'node:test'
import {
  cleanStagedBundles,
  macAppBundle,
  macInstallBlocker,
  markLaunchHealthy,
  prepareMacInstall,
  readSwapResult,
  startMacSwap,
  SWAP_SCRIPT,
} from './mac-install.mjs'
import { createDesktopUpdater } from './updater.mjs'

const BUNDLE_ID = 'studio.rightkey.vora-agent'
const APP = 'Vora Agent.app'
const darwin = process.platform === 'darwin'

function plist(version, id) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>${id}</string>
<key>CFBundleShortVersionString</key><string>${version}</string>
</dict></plist>
`
}

/** Fake bundle: `healthy` reports health then keeps running, `crash` exits, `hang` runs without reporting. */
function makeApp(path, version, behavior, healthPath, id = BUNDLE_ID) {
  mkdirSync(join(path, 'Contents', 'MacOS'), { recursive: true })
  writeFileSync(join(path, 'Contents', 'Info.plist'), plist(version, id))
  const body = {
    healthy: `printf '{"version":"${version}"}\\n' > '${healthPath}'\nsleep 20`,
    crash: 'exit 1',
    hang: 'sleep 20',
  }[behavior]
  const exe = join(path, 'Contents', 'MacOS', 'run')
  writeFileSync(exe, `#!/bin/sh\n${body}\n`)
  chmodSync(exe, 0o755)
  // What macOS runs ahead of the swap: an empty process, not the app.
  const main = join(path, 'Contents', 'MacOS', basename(path, '.app'))
  writeFileSync(main, '#!/bin/sh\n[ "$ELECTRON_RUN_AS_NODE" = 1 ] && touch "$0.scanned"\n')
  chmodSync(main, 0o755)
}

function setup(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-mac-swap-')))
  t.after(() => {
    try { execFileSync('/usr/bin/pkill', ['-f', root]) } catch {}
    rmSync(root, { recursive: true, force: true })
  })
  const apps = join(root, 'Applications')
  const updates = join(root, 'desktop-updates')
  mkdirSync(apps)
  mkdirSync(updates)
  const opener = join(root, 'open')
  writeFileSync(opener, '#!/bin/sh\n"$1/Contents/MacOS/run" >/dev/null 2>&1 &\n')
  chmodSync(opener, 0o755)
  const files = {
    healthPath: join(updates, 'healthy.json'),
    resultPath: join(updates, 'swap-result.json'),
    logPath: join(updates, 'update.log'),
  }
  return { root, apps, appPath: join(apps, APP), opener, files }
}

function zipApp(root, version, behavior, healthPath, id) {
  const src = join(root, `src-${version}-${behavior}`, APP)
  makeApp(src, version, behavior, healthPath, id)
  const zip = join(root, `update-${version}-${behavior}.zip`)
  execFileSync('/usr/bin/ditto', ['-c', '-k', '--keepParent', src, zip])
  return zip
}

function version(appPath) {
  return execFileSync('/usr/bin/plutil', ['-extract', 'CFBundleShortVersionString', 'raw', '-o', '-', join(appPath, 'Contents', 'Info.plist')], { encoding: 'utf8' }).trim()
}

async function waitFor(check, seconds = 15) {
  const end = Date.now() + seconds * 1000
  while (Date.now() < end) {
    const value = check()
    if (value) return value
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error('timed out')
}

/** Start the old app as the process the script waits for, and stop it after `ms`. */
function oldProcess(ms) {
  const child = spawn('/bin/sleep', [String(ms / 1000)], { stdio: 'ignore' })
  return child.pid
}

async function swap(env, zip, ver, options = {}) {
  const stagedApp = await prepareMacInstall({ zipPath: zip, appPath: env.appPath, version: ver, bundleId: BUNDLE_ID })
  startMacSwap({ appPath: env.appPath, stagedApp, version: ver, pid: oldProcess(300), opener: env.opener,
    exitTimeout: 5, healthTimeout: 3, ...env.files, ...options })
  return waitFor(() => readSwapResult(env.files.resultPath), 20)
}

test('macAppBundle and macInstallBlocker decide whether the app can replace itself', () => {
  assert.equal(macAppBundle('/Applications/Vora Agent.app/Contents/MacOS/Vora Agent'), '/Applications/Vora Agent.app')
  assert.equal(macAppBundle('/usr/local/bin/node'), undefined)
  const ok = () => {}
  assert.equal(macInstallBlocker(undefined), 'not-bundled')
  assert.equal(macInstallBlocker('/private/var/folders/x/AppTranslocation/1/d/Vora Agent.app', { access: ok }), 'translocated')
  assert.equal(macInstallBlocker('/Users/me/Downloads/Vora Agent.app', { home: '/Users/me', access: ok }), 'not-in-applications')
  assert.equal(macInstallBlocker('/Volumes/Vora Agent/Vora Agent.app', { access: ok }), 'not-in-applications')
  assert.equal(macInstallBlocker('/Applications/Vora Agent.app', { access: ok }), undefined)
  assert.equal(macInstallBlocker('/Users/me/Applications/Vora Agent.app', { home: '/Users/me', access: ok }), undefined)
  assert.equal(macInstallBlocker('/Applications/Vora Agent.app', { access: () => { throw new Error('EACCES') } }), 'not-writable')
})

test('startMacSwap refuses a staged bundle that is not a staging copy next to the app', t => {
  const env = setup(t)
  const spawnNever = () => { throw new Error('must not spawn') }
  for (const stagedApp of [join(env.apps, APP), join(env.root, 'elsewhere', '.vora-agent-update-1', APP), join(env.apps, 'other', APP), join(env.apps, '.vora-agent-update-1', 'Other.app')]) {
    assert.throws(() => startMacSwap({ appPath: env.appPath, stagedApp, version: '1.0.0', ...env.files, spawn: spawnNever }), /not a staging copy/)
  }
})

test('the swap script itself refuses a staged path outside the staging directory', { skip: !darwin }, t => {
  const env = setup(t)
  makeApp(env.appPath, '1.0.0', 'healthy', env.files.healthPath)
  const decoy = join(env.root, 'decoy', APP)
  makeApp(decoy, '2.0.0', 'healthy', env.files.healthPath)
  const status = (() => {
    try {
      execFileSync('/bin/sh', ['-c', SWAP_SCRIPT, 'vora-agent-swap', '1', env.appPath, decoy, '2.0.0',
        env.files.healthPath, env.files.resultPath, env.files.logPath, '1', '1', env.opener])
      return 0
    } catch (error) { return error.status }
  })()
  assert.equal(status, 2)
  assert.equal(version(env.appPath), '1.0.0')
  assert.equal(existsSync(decoy), true)
  assert.equal(existsSync(env.files.logPath), false)
})

test('prepareMacInstall rejects a wrong version, bundle id, layout or a corrupt zip and leaves nothing behind', { skip: !darwin }, async t => {
  const env = setup(t)
  makeApp(env.appPath, '1.0.0', 'healthy', env.files.healthPath)
  const prepare = (zipPath, v = '2.0.0') => prepareMacInstall({ zipPath, appPath: env.appPath, version: v, bundleId: BUNDLE_ID })
  await assert.rejects(prepare(zipApp(env.root, '2.0.1', 'healthy', env.files.healthPath)), /version 2.0.1 !== 2.0.0/)
  await assert.rejects(prepare(zipApp(env.root, '2.0.0', 'crash', env.files.healthPath, 'com.example.other')), /bundle id com.example.other/)
  const extra = join(env.root, 'two')
  makeApp(join(extra, APP), '2.0.0', 'healthy', env.files.healthPath)
  writeFileSync(join(extra, 'README'), 'x')
  execFileSync('/usr/bin/ditto', ['-c', '-k', extra, join(env.root, 'two.zip')])
  await assert.rejects(prepare(join(env.root, 'two.zip')), /must contain only/)
  writeFileSync(join(env.root, 'corrupt.zip'), 'not a zip')
  await assert.rejects(prepare(join(env.root, 'corrupt.zip')))
  assert.deepEqual(readdirSync(env.apps), [APP])

  const zip = zipApp(env.root, '2.0.0', 'healthy', env.files.healthPath)
  const staged = await prepare(zip)
  assert.ok(existsSync(join(staged, 'Contents', 'MacOS', 'Vora Agent.scanned')), 'the new version was scanned before the old window goes')
  assert.equal(await prepare(zip), staged, 'a ready extraction of the same version is reused')
  assert.equal(cleanStagedBundles(env.appPath), 1)
  assert.deepEqual(readdirSync(env.apps), [APP])
})

test('swap installs the new version, launches it, and removes the old bundle after a healthy launch', { skip: !darwin }, async t => {
  const env = setup(t)
  makeApp(env.appPath, '1.0.0', 'healthy', env.files.healthPath)
  const result = await swap(env, zipApp(env.root, '2.0.0', 'healthy', env.files.healthPath), '2.0.0')
  assert.deepEqual(result, { state: 'installed', version: '2.0.0', reason: 'ok' })
  assert.equal(version(env.appPath), '2.0.0')
  assert.deepEqual(readdirSync(env.apps), [APP])
  // The script removes its pid file and writes this last line only after the result.
  await waitFor(() => /swap 2\.0\.0 installed ok/.test(readFileSync(env.files.logPath, 'utf8')))
  assert.equal(existsSync(env.files.resultPath + '.pid'), false)
})

for (const [behavior, reason, healthTimeout] of [['crash', 'exited', 30], ['hang', 'health-timeout', 3]]) {
  test(`swap restores and relaunches the old version when the new one does not report health (${behavior})`, { skip: !darwin }, async t => {
    const env = setup(t)
    makeApp(env.appPath, '1.0.0', 'healthy', env.files.healthPath)
    const result = await swap(env, zipApp(env.root, '2.0.0', behavior, env.files.healthPath), '2.0.0', { healthTimeout })
    assert.deepEqual(result, { state: 'rolled-back', version: '2.0.0', reason })
    assert.equal(version(env.appPath), '1.0.0')
    assert.deepEqual(readdirSync(env.apps), [APP])
    await waitFor(() => existsSync(env.files.healthPath) && readFileSync(env.files.healthPath, 'utf8').includes('1.0.0'))
  })
}

test('swap restores the old bundle when the new one cannot be moved in', { skip: !darwin }, async t => {
  const env = setup(t)
  makeApp(env.appPath, '1.0.0', 'healthy', env.files.healthPath)
  const stagedApp = await prepareMacInstall({ zipPath: zipApp(env.root, '2.0.0', 'healthy', env.files.healthPath), appPath: env.appPath, version: '2.0.0', bundleId: BUNDLE_ID })
  rmSync(stagedApp, { recursive: true })
  startMacSwap({ appPath: env.appPath, stagedApp, version: '2.0.0', pid: oldProcess(100), opener: env.opener, ...env.files })
  const result = await waitFor(() => readSwapResult(env.files.resultPath))
  assert.equal(result.state, 'rolled-back')
  assert.equal(result.reason, 'move-new-failed')
  assert.equal(version(env.appPath), '1.0.0')
  assert.equal(existsSync(env.appPath + '.previous'), false)
})

test('swap leaves the app untouched when the old process does not exit', { skip: !darwin }, async t => {
  const env = setup(t)
  makeApp(env.appPath, '1.0.0', 'healthy', env.files.healthPath)
  const result = await swap(env, zipApp(env.root, '2.0.0', 'healthy', env.files.healthPath), '2.0.0', { pid: oldProcess(30_000), exitTimeout: 1 })
  assert.deepEqual(result, { state: 'abandoned', version: '2.0.0', reason: 'old-process-running' })
  assert.equal(version(env.appPath), '1.0.0')
  assert.equal(existsSync(env.appPath + '.previous'), false)
})

test('a healthy launch finishes a swap whose script was killed, but not one still running', { skip: !darwin }, t => {
  const env = setup(t)
  makeApp(env.appPath, '2.0.0', 'healthy', env.files.healthPath)
  makeApp(env.appPath + '.previous', '1.0.0', 'healthy', env.files.healthPath)
  const alive = spawn('/bin/sleep', ['30'], { stdio: 'ignore' })
  t.after(() => alive.kill())
  writeFileSync(env.files.resultPath + '.pid', String(alive.pid))
  markLaunchHealthy({ appPath: env.appPath, version: '2.0.0', ...env.files })
  assert.equal(existsSync(env.appPath + '.previous'), true, 'a running swap script owns the old bundle')
  assert.deepEqual(JSON.parse(readFileSync(env.files.healthPath, 'utf8')), { version: '2.0.0' })
  writeFileSync(env.files.resultPath + '.pid', '999999')
  markLaunchHealthy({ appPath: env.appPath, version: '2.0.0', ...env.files })
  assert.equal(existsSync(env.appPath + '.previous'), false)
})

test('updater settles a handed-off install on the next launch and counts consecutive failures', async t => {
  const stagingDir = mkdtempSync(join(tmpdir(), 'vora-mac-settle-'))
  t.after(() => rmSync(stagingDir, { recursive: true, force: true }))
  const journal = join(stagingDir, 'update-journal.json')
  const make = currentVersion => createDesktopUpdater({
    currentVersion, stagingDir, platform: 'darwin', feedUrl: 'https://updates.example.com/',
    installOutcome: () => ({ state: 'rolled-back', reason: 'health-timeout' }),
  })
  writeFileSync(journal, JSON.stringify({ state: 'applied', version: '2.0.0', failures: 1 }))
  const failed = await make('1.0.0').recover()
  assert.deepEqual(failed.installFailed, { version: '2.0.0', reason: 'health-timeout', failures: 2 })
  assert.equal(JSON.parse(readFileSync(journal, 'utf8')).state, 'install-failed')

  mkdirSync(join(stagingDir, 'staged'))
  writeFileSync(join(dirname(journal), 'staged', 'manifest.json'), '{}')
  writeFileSync(journal, JSON.stringify({ state: 'applied', version: '2.0.0', failures: 2 }))
  const installed = await make('2.0.0').recover()
  assert.equal(installed.installed, '2.0.0')
  assert.equal(installed.installFailed, null)
  assert.equal(existsSync(join(stagingDir, 'staged')), false)
  assert.equal(JSON.parse(readFileSync(journal, 'utf8')).failures, undefined)
})
