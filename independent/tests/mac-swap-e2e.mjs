#!/usr/bin/env node
/**
 * Whole-app swap against a real packaged Vora Agent, in an isolated Applications folder and data home.
 * Launches go through LaunchServices (`open`), and the staged bundle is quarantined first, so the run
 * also covers quarantine removal and Gatekeeper on the build under test.
 *
 *   node vora/independent/tests/mac-swap-e2e.mjs "<path to Vora Agent.app>"
 *
 * Scenarios: a healthy new version is installed; a new version that cannot start is rolled back and
 * the old one relaunched.
 */
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { PRODUCT_APP_ID } from '../brand.mjs'
import { prepareMacInstall, readSwapResult, startMacSwap } from '../../apps/desktop/mac-install.mjs'

const source = resolve(process.argv[2] ?? '')
if (!source.endsWith('.app') || !existsSync(source)) throw new Error('usage: mac-swap-e2e.mjs "<path to Vora Agent.app>"')
const plist = (app, key) => execFileSync('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', join(app, 'Contents', 'Info.plist')], { encoding: 'utf8' }).trim()
const version = plist(source, 'CFBundleShortVersionString')
const name = source.split('/').at(-1)
const executable = plist(source, 'CFBundleExecutable')

const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-swap-e2e-')))
const apps = join(root, 'Applications')
const home = join(root, 'home')
const appPath = join(apps, name)
const updateDir = join(home, 'desktop', 'desktop-updates')
const files = { healthPath: join(updateDir, 'healthy.json'), resultPath: join(updateDir, 'swap-result.json'), logPath: join(updateDir, 'update.log') }
const opener = join(root, 'open')
const stopApps = () => { try { execFileSync('/usr/bin/pkill', ['-f', `${apps}/`]) } catch {} }

async function waitFor(check, seconds) {
  const end = Date.now() + seconds * 1000
  while (Date.now() < end) {
    const value = check()
    if (value) return value
    await new Promise(r => setTimeout(r, 250))
  }
  throw new Error('timed out')
}

function zip(app, target) {
  execFileSync('/usr/bin/ditto', ['-c', '-k', '--keepParent', app, target])
  return target
}

async function scenario(label, zipPath, expected) {
  const started = Date.now()
  rmSync(files.resultPath, { force: true })
  const stagedApp = await prepareMacInstall({ zipPath, appPath, version, bundleId: PRODUCT_APP_ID })
  execFileSync('/usr/bin/xattr', ['-w', '-r', 'com.apple.quarantine', `0081;${Math.floor(Date.now() / 1000).toString(16)};Safari;`, stagedApp])
  const old = spawn('/bin/sleep', ['1'], { stdio: 'ignore' })
  startMacSwap({ appPath, stagedApp, version, pid: old.pid, opener, ...files })
  const result = await waitFor(() => readSwapResult(files.resultPath), 150)
  assert.equal(result.state, expected, `${label}: ${JSON.stringify(result)}\n${readFileSync(files.logPath, 'utf8')}`)
  await waitFor(() => existsSync(files.healthPath), 90)
  assert.deepEqual(readdirSync(apps), [name], `${label}: only the app remains in Applications`)
  const quarantined = execFileSync('/bin/sh', ['-c', '/usr/bin/xattr -r "$1" | grep -c com.apple.quarantine || true', 'sh', appPath], { encoding: 'utf8' }).trim()
  assert.equal(quarantined, '0', `${label}: quarantine removed`)
  assert.equal(readFileSync(join(appPath, 'Contents', 'MacOS', executable)).subarray(0, 2).toString() === '#!', false, `${label}: the real executable is in place`)
  console.log(`ok ${label}: ${result.state} ${result.reason} in ${((Date.now() - started) / 1000).toFixed(1)} s`)
  stopApps()
  await waitFor(() => { try { execFileSync('/usr/bin/pgrep', ['-f', `${apps}/`]); return false } catch { return true } }, 20)
}

try {
  mkdirSync(apps)
  mkdirSync(updateDir, { recursive: true })
  writeFileSync(opener, `#!/bin/sh\nexec /usr/bin/open -n --env VORA_INDEPENDENT_HOME='${home}' "$1"\n`)
  chmodSync(opener, 0o755)
  execFileSync('/bin/cp', ['-cR', source, appPath])
  const good = zip(source, join(root, 'good.zip'))
  const brokenApp = join(root, 'broken', name)
  mkdirSync(join(root, 'broken'))
  execFileSync('/bin/cp', ['-cR', source, brokenApp])
  writeFileSync(join(brokenApp, 'Contents', 'MacOS', executable), '#!/bin/sh\nexit 1\n')
  const broken = zip(brokenApp, join(root, 'broken.zip'))

  await scenario('install', good, 'installed')
  await scenario('rollback', broken, 'rolled-back')
  console.log(readFileSync(files.logPath, 'utf8').trimEnd())
} finally {
  stopApps()
  await waitFor(() => { try { execFileSync('/usr/bin/pgrep', ['-f', `${apps}/`]); return false } catch { return true } }, 20).catch(() => {})
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
}
