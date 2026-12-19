import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { AGY_MINIMUM_VERSION, agyInstallCommand, agyInstallLocations, findAgy, installStep, parseUsage, probeAntigravity, startAgyInstall, startAgyLogin, startAgyUpdate, versionAtLeast } from '../packages/dsh-assistant/core/antigravity/cli.js'

// The lookup and state of the local Antigravity CLI, driven against a scripted `agy`; the real one is never started.
// Each fake answers `--version`, `login --status`, `usage --json` and `login` as the AGY_FAKE_* variables say and
// logs its arguments, so the checks also prove which commands run in which state.
const root = realpathSync(mkdtempSync(join(tmpdir(), 'check-partner-antigravity-')))
const log = join(root, 'calls.log')
const FAKE = `#!/bin/sh
echo "$*" >> "${log}"
case "$1 $2" in
  "--version ") [ -n "$AGY_FAKE_VERSION" ] && echo "$AGY_FAKE_VERSION" && exit 0; echo "broken install" >&2; exit 3 ;;
  "login --status") exit "\${AGY_FAKE_STATUS:-0}" ;;
  "usage --json") [ -n "$AGY_FAKE_USAGE" ] && printf '%s' "$AGY_FAKE_USAGE" && exit 0; echo "quota service down" >&2; exit 2 ;;
  "update ") [ "$AGY_FAKE_UPDATE" = ok ] && exit 0; echo "update server unreachable" >&2; exit 1 ;;
  "login ") [ -n "$AGY_FAKE_LOGIN_SLEEP" ] && sleep "$AGY_FAKE_LOGIN_SLEEP"; [ "$AGY_FAKE_LOGIN" = ok ] && exit 0; echo "sign-in refused by Google" >&2; exit 1 ;;
esac
exit 9
`
const fake = directory => {
  mkdirSync(directory, { recursive: true })
  const path = join(directory, 'agy')
  writeFileSync(path, FAKE)
  chmodSync(path, 0o755)
  return path
}
const calls = () => { try { return readFileSync(log, 'utf8').trim().split('\n').filter(Boolean) } catch { return [] } }
const resetLog = () => writeFileSync(log, '')
// The fake's own tools (sleep) live in the system directories, after the directory holding the fake.
const systemPath = ['/bin', '/usr/bin'].join(delimiter)
const USAGE = JSON.stringify({
  status: 'SUCCESS',
  command: {
    name: 'usage',
    data: {
      groups: [
        { name: 'Gemini', buckets: [
          { id: 'g5', window: '5h', remaining_fraction: 0.75, reset_time: '2026-12-19T12:00:00Z' },
          { id: 'gw', window: 'weekly', remaining_fraction: 1, reset_time: '1970-01-01T00:00:00Z' },
          { id: 'bad', window: '5h', remaining_fraction: 'n/a' },
        ] },
        { name: 'Claude and GPT', buckets: [{ id: 'cm', name: 'Monthly', remaining_fraction: -0.5 }] },
      ],
    },
  },
})

try {
  // Lookup: absolute PATH entries in order, then the install script's location; nothing found is a state.
  const pathBin = join(root, 'path-bin')
  const installed = fake(join(root, 'home', '.local', 'bin'))
  const notExecutable = join(root, 'not-executable'); mkdirSync(notExecutable); writeFileSync(join(notExecutable, 'agy'), '#!/bin/sh\n')
  const pathProgram = fake(pathBin)
  process.chdir(root)
  assert.deepEqual(findAgy({ env: { PATH: ['path-bin', notExecutable, pathBin].join(delimiter) }, platform: 'darwin', locations: [installed] }), { found: true, path: pathProgram })
  assert.deepEqual(findAgy({ env: { PATH: ['path-bin', notExecutable].join(delimiter) }, platform: 'darwin', locations: [installed] }), { found: true, path: installed }, 'a GUI launch without the shell PATH still finds the installed CLI')
  assert.deepEqual(findAgy({ env: { PATH: notExecutable }, platform: 'darwin', locations: [] }), { found: false })
  assert.deepEqual(agyInstallLocations({ env: {}, platform: 'darwin', home: '/Users/a' }), ['/Users/a/.local/bin/agy'])
  assert.deepEqual(agyInstallLocations({ env: { LOCALAPPDATA: 'C:\\Users\\a\\AppData\\Local' }, platform: 'win32' }).length, 1)
  assert.deepEqual(agyInstallLocations({ env: { LOCALAPPDATA: 'relative' }, platform: 'win32' }), [], 'a relative LOCALAPPDATA is not searched')
  assert.match(agyInstallCommand('darwin'), /^curl -fsSL https:\/\/antigravity\.google\/cli\/install\.sh \| bash$/)
  assert.match(agyInstallCommand('win32'), /install\.ps1/)

  // Versions: three numbers anywhere in the output; anything unreadable is never "new enough".
  assert.equal(versionAtLeast('agy 1.5.22', AGY_MINIMUM_VERSION), true)
  assert.equal(versionAtLeast('1.10.0', AGY_MINIMUM_VERSION), true, 'compared as numbers, not text')
  assert.equal(versionAtLeast('1.5.21', AGY_MINIMUM_VERSION), false)
  assert.equal(versionAtLeast('dev build', AGY_MINIMUM_VERSION), false)

  // Usage: one meter per readable bucket, used share clamped, the epoch reset of an unused window dropped.
  assert.deepEqual(parseUsage(USAGE), [
    { label: 'Gemini · 5 小时额度', usedPercent: 25, resetsAt: Date.parse('2026-12-19T12:00:00Z') / 1000 },
    { label: 'Gemini · 本周额度', usedPercent: 0, resetsAt: null },
    { label: 'Claude and GPT · Monthly', usedPercent: 100, resetsAt: null },
  ])
  assert.equal(parseUsage('not json'), null)
  assert.equal(parseUsage(JSON.stringify({ status: 'ERROR', command: { name: 'usage', data: { groups: [] } } })), null)
  assert.deepEqual(parseUsage(JSON.stringify({ status: 'SUCCESS', command: { name: 'usage', data: { groups: [{ buckets: [{ remaining_fraction: 0.5 }] }] } } })), [{ label: '额度', usedPercent: 50, resetsAt: null }])

  const env = values => ({ ...process.env, PATH: [pathBin, systemPath].join(delimiter), ...values })
  const probe = values => probeAntigravity({ env: env(values), platform: 'darwin', locations: [], appLocations: [] })

  // Missing: the desktop app alone does not count, and is named so the user knows why.
  const app = join(root, 'Antigravity.app'); mkdirSync(app)
  assert.deepEqual(await probeAntigravity({ env: { PATH: '' }, platform: 'darwin', locations: [], appLocations: [app] }), { state: 'missing', app: true, command: agyInstallCommand('darwin'), installable: true })
  assert.deepEqual(await probeAntigravity({ env: { PATH: '' }, platform: 'darwin', locations: [], appLocations: [join(root, 'none.app')] }), { state: 'missing', app: false, command: agyInstallCommand('darwin'), installable: true })
  assert.equal((await probeAntigravity({ env: { PATH: '' }, platform: 'win32', locations: [], appLocations: [] })).installable, false, 'the PowerShell installer is not run from here')

  // A version nobody can read stops before anything else runs; an old one asks for the update and reads nothing more.
  resetLog()
  const broken = await probe({ AGY_FAKE_VERSION: '' })
  assert.equal(broken.state, 'unavailable')
  assert.match(broken.message, /broken install/)
  assert.deepEqual(calls(), ['--version'])
  resetLog()
  assert.deepEqual(await probe({ AGY_FAKE_VERSION: 'agy 1.5.21' }), { state: 'outdated', path: pathProgram, version: '1.5.21', minimum: AGY_MINIMUM_VERSION, command: 'agy update' })
  assert.deepEqual(calls(), ['--version'])

  // Signed out: the documented status command answers 1, and usage is never asked for.
  resetLog()
  assert.deepEqual(await probe({ AGY_FAKE_VERSION: '1.5.31', AGY_FAKE_STATUS: '1' }), { state: 'signed-out', path: pathProgram, version: '1.5.31' })
  assert.deepEqual(calls(), ['--version', 'login --status'])
  const odd = await probe({ AGY_FAKE_VERSION: '1.5.31', AGY_FAKE_STATUS: '4' })
  assert.equal(odd.state, 'unavailable', 'any other answer is not read as signed out')

  // Connected: the quota comes from `agy usage --json`; a failed read keeps the connection and shows no meters.
  resetLog()
  const connected = await probe({ AGY_FAKE_VERSION: '1.5.31', AGY_FAKE_USAGE: USAGE })
  assert.equal(connected.state, 'connected')
  assert.equal(connected.usage.length, 3)
  assert.deepEqual(calls(), ['--version', 'login --status', 'usage --json'])
  assert.deepEqual(await probe({ AGY_FAKE_VERSION: '1.5.31' }), { state: 'connected', path: pathProgram, version: '1.5.31', usage: null })

  // Sign-in: `agy login` runs once, reports Google's refusal in its own words, and stops when cancelled.
  const ok = startAgyLogin(pathProgram, { env: env({ AGY_FAKE_LOGIN: 'ok' }) })
  assert.deepEqual(await ok.done, { ok: true, message: null })
  const refused = startAgyLogin(pathProgram, { env: env({}) })
  assert.deepEqual(await refused.done, { ok: false, message: 'sign-in refused by Google' })
  const waiting = startAgyLogin(pathProgram, { env: env({ AGY_FAKE_LOGIN_SLEEP: '30' }) })
  await sleep(300)
  const cancelledAt = Date.now()
  waiting.cancel()
  assert.deepEqual(await waiting.done, { ok: false, message: null }, 'a cancelled sign-in is not an error')
  assert.ok(Date.now() - cancelledAt < 2000, 'a child still holding the output does not keep the cancel waiting')
  const unstartable = startAgyLogin(join(root, 'no-such-agy'))
  unstartable.cancel()
  assert.equal((await unstartable.done).ok, false, 'a program that never started cancels and fails quietly')

  // Update: `agy update` runs as the CLI's own updater, its failure reported in its words.
  assert.deepEqual(await startAgyUpdate(pathProgram, { env: env({ AGY_FAKE_UPDATE: 'ok' }) }).done, { ok: true, message: null })
  assert.deepEqual(await startAgyUpdate(pathProgram, { env: env({}) }).done, { ok: false, message: 'update server unreachable' })

  // Install: the downloaded script runs unmodified under bash, its progress lines become the row's steps, a download
  // that is not a script never runs, and cancelling stops the script with everything it started.
  assert.equal(installStep('⠋ Downloading release package...'), '下载中')
  assert.equal(installStep('✓ Download complete and checksum verified.'), '校验完成')
  assert.equal(installStep('something else'), null)
  const home = join(root, 'install-home')
  mkdirSync(home)
  const INSTALL = `#!/bin/bash
set -euo pipefail
echo "⠋ Detecting system environment..."
echo "⠋ Downloading release package..."
sleep "\${FAKE_INSTALL_SLEEP:-0}"
echo "✓ Download complete and checksum verified."
[ -n "\${FAKE_INSTALL_FAIL:-}" ] && { echo "Security Halt: checksum mismatch" >&2; exit 1; }
mkdir -p "$HOME/.local/bin"
cp "${pathProgram}" "$HOME/.local/bin/agy"
`
  const steps = []
  assert.deepEqual(await startAgyInstall({ env: env({ HOME: home }), platform: 'darwin', onStep: step => steps.push(step), script: async () => INSTALL }).done, { ok: true, message: null })
  assert.deepEqual(steps, ['下载安装程序', '检测系统', '下载中', '校验完成'])
  assert.ok(findAgy({ env: { PATH: '' }, platform: 'darwin', locations: agyInstallLocations({ platform: 'darwin', home }) }).found, 'the installed CLI is found where the script put it')
  assert.deepEqual(await startAgyInstall({ env: env({ FAKE_INSTALL_FAIL: '1' }), platform: 'darwin', script: async () => INSTALL }).done, { ok: false, message: 'Security Halt: checksum mismatch' })
  assert.deepEqual(await startAgyInstall({ env: env({}), platform: 'darwin', script: async () => '<html>captive portal</html>' }).done, { ok: false, message: '下载到的不是安装脚本' })
  assert.deepEqual(await startAgyInstall({ env: env({}), platform: 'darwin', script: async () => { throw new Error('下载安装脚本失败：HTTP 503') } }).done, { ok: false, message: '下载安装脚本失败：HTTP 503' })
  assert.throws(() => startAgyInstall({ platform: 'win32' }))
  const slow = startAgyInstall({ env: env({ FAKE_INSTALL_SLEEP: '30' }), platform: 'darwin', script: async () => INSTALL })
  await sleep(500)
  const stoppedAt = Date.now()
  slow.cancel()
  assert.deepEqual(await slow.done, { ok: false, message: null }, 'a cancelled install is not an error')
  assert.ok(Date.now() - stoppedAt < 2000)

  // The runtime's access: one task at a time, started only from the state it fixes, shown as running until it ends,
  // its failure kept for the row.
  const { antigravityAccess } = await import('../packages/dsh-assistant/dsh/partner-runtime.js')
  const access = antigravityAccess({ env: { PATH: [pathBin, systemPath].join(delimiter), AGY_FAKE_VERSION: '1.5.31', AGY_FAKE_STATUS: '1', AGY_FAKE_LOGIN_SLEEP: '1' }, locations: [], appLocations: [] })
  assert.equal((await access.status()).state, 'signed-out')
  resetLog()
  assert.equal((await access.start('login')).state, 'signing-in')
  assert.equal((await access.start('login')).state, 'signing-in')
  await sleep(1500)
  assert.equal(calls().filter(call => call === 'login').length, 1, 'a second click joins the running sign-in')
  const afterRefusal = await access.status()
  assert.equal(afterRefusal.state, 'signed-out')
  assert.deepEqual(afterRefusal.failure, { kind: 'login', message: 'sign-in refused by Google' })
  await access.start('login')
  assert.equal((await access.cancel()).state, 'signed-out')
  await assert.rejects(access.start('install'), { code: 'antigravity-task-refused' })
  await assert.rejects(access.start('uninstall'), { code: 'invalid-argument' })
  await assert.rejects(antigravityAccess({ env: { PATH: pathBin, AGY_FAKE_VERSION: '1.5.31' }, locations: [], appLocations: [] }).start('login'), { code: 'antigravity-task-refused' })
  access.close()

  let finishInstall
  const installs = []
  const installing = antigravityAccess({
    env: { PATH: '' }, locations: [], appLocations: [],
    install: ({ onStep }) => { installs.push(onStep); onStep('下载中'); return { done: new Promise(resolve => { finishInstall = resolve }), cancel() {} } },
  })
  const running = await installing.start('install')
  assert.equal(running.state, 'installing')
  assert.equal(running.step, '下载中')
  await installing.start('install')
  assert.equal(installs.length, 1, 'a second click joins the running install')
  finishInstall({ ok: false, message: 'Security Halt: checksum mismatch' })
  await sleep(10)
  assert.deepEqual((await installing.status()).failure, { kind: 'install', message: 'Security Halt: checksum mismatch' })
  console.log('check-partner-antigravity: ok')
} finally {
  rmSync(root, { recursive: true, force: true })
}
