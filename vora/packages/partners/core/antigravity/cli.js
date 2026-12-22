// Finds the official Antigravity CLI (`agy`) the user installed and asks it, through its documented commands, which
// release it is, whether someone is signed in and how much of the plan's quota is gone. `agy` keeps its own sign-in in
// the system keychain, shared with the Antigravity desktop app; this module never reads it (partners-plan §3 rule 7).
// The desktop app ships no `agy`, so finding only the app still means the CLI is missing. Antigravity's terms allow
// running the unmodified CLI headless and over ACP; every call here is started by the user opening the Models page or working with a partner.

import { execFile, spawn } from 'node:child_process'
import { accessSync, constants, statSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { delimiter, isAbsolute, join, win32 } from 'node:path'

// What the engine relies on: isolated session workers that survive, a resumed session keeping to its new folder, and
// token refreshes that do not sign the desktop app out are all fixes of 1.6.1.
export const AGY_MINIMUM_VERSION = '1.6.1'

const VERSION_TIMEOUT_MS = 5_000
const STATUS_TIMEOUT_MS = 10_000
const USAGE_TIMEOUT_MS = 20_000
const OUTPUT_LIMIT = 1024 * 1024
const LOGIN_OUTPUT_GRACE_MS = 500

// The official install script per platform, as Google documents it; it puts `agy` in AGY_INSTALL_LOCATIONS.
export function agyInstallCommand(platform = process.platform) {
  return platform === 'win32'
    ? 'irm https://antigravity.google/cli/install.ps1 -OutFile install.ps1; powershell -ExecutionPolicy Bypass -File .\\install.ps1; del install.ps1'
    : 'curl -fsSL https://antigravity.google/cli/install.sh | bash'
}

// Where the install script puts `agy`. A desktop app launched from the Dock or Start menu does not get the PATH the
// script appends to the shell profile, so these are searched after PATH.
export function agyInstallLocations({ env = process.env, platform = process.platform, home = homedir() } = {}) {
  if (platform === 'win32') return env.LOCALAPPDATA && win32.isAbsolute(env.LOCALAPPDATA) ? [win32.join(env.LOCALAPPDATA, 'agy', 'bin', 'agy.exe')] : []
  return [join(home, '.local', 'bin', 'agy')]
}

// The Antigravity desktop app, which signs in for the CLI too but does not contain it.
export function antigravityAppLocations({ platform = process.platform, home = homedir() } = {}) {
  return platform === 'darwin' ? ['/Applications/Antigravity.app', join(home, 'Applications', 'Antigravity.app')] : []
}

function isExecutableFile(path) {
  try {
    if (!statSync(path).isFile()) return false
    accessSync(path, constants.X_OK)
    return true
  } catch {
    return false
  }
}

function isDirectory(path) {
  try { return statSync(path).isDirectory() } catch { return false }
}

/**
 * Searches each absolute PATH directory, then the install script's locations.
 * @param {{ env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, locations?: readonly string[] }} [options]
 * @returns {{ found: true, path: string } | { found: false }}
 */
export function findAgy({ env = process.env, platform = process.platform, locations = agyInstallLocations({ env, platform }) } = {}) {
  const windows = platform === 'win32'
  const directories = (env.PATH ?? (windows ? env.Path : '') ?? '').split(delimiter)
  // A relative PATH entry would resolve against whatever the current directory happens to be.
  const candidates = [...directories.filter(directory => directory && isAbsolute(directory)).map(directory => join(directory, windows ? 'agy.exe' : 'agy')), ...locations]
  const path = candidates.find(isExecutableFile)
  return path ? { found: true, path } : { found: false }
}

export const findAntigravityApp = (locations = antigravityAppLocations()) => locations.find(isDirectory) ?? null

export function parseVersion(text) {
  const match = /(\d+)\.(\d+)\.(\d+)/.exec(text ?? '')
  return match ? match.slice(1, 4).map(Number) : null
}

export function versionAtLeast(version, minimum) {
  const have = parseVersion(version)
  const need = parseVersion(minimum)
  if (!have || !need) return false
  for (let index = 0; index < 3; index++) if (have[index] !== need[index]) return have[index] > need[index]
  return true
}

// Runs `agy` with its output captured; resolves with the exit code (null when it timed out or could not start).
function runAgy(path, args, { env, timeoutMs }) {
  return new Promise(resolve => {
    execFile(path, args, { env, timeout: timeoutMs, maxBuffer: OUTPUT_LIMIT, windowsHide: true, encoding: 'utf8' }, (error, stdout, stderr) => {
      const code = error ? (typeof error.code === 'number' ? error.code : null) : 0
      resolve({ code, stdout: stdout ?? '', stderr: stderr ?? '', failure: code === null ? error : null })
    })
  })
}

const WINDOWS = Object.freeze({ '5h': { label: '5 小时额度', minutes: 300 }, weekly: { label: '本周额度', minutes: 10080 } })

/**
 * The meters of `agy usage --json`: one per quota bucket, labelled with the model group it meters (Gemini models and
 * the partner models are metered apart). `resetsAt` is in seconds; a bucket nobody used yet reports the Unix epoch
 * and has none. Returns null when the output is not a successful usage report.
 * @param {string} stdout
 * @returns {{ label: string, usedPercent: number, resetsAt: number | null }[] | null}
 */
export function parseUsage(stdout) {
  let report
  try { report = JSON.parse(stdout) } catch { return null }
  if (report?.status !== 'SUCCESS' || report.command?.name !== 'usage' || !Array.isArray(report.command.data?.groups)) return null
  const meters = []
  for (const group of report.command.data.groups) {
    for (const bucket of Array.isArray(group?.buckets) ? group.buckets : []) {
      const fraction = bucket?.remaining_fraction
      if (typeof fraction !== 'number' || !Number.isFinite(fraction)) continue
      const window = WINDOWS[bucket.window]
      const reset = Date.parse(bucket.reset_time ?? '')
      meters.push({
        label: [group.name?.trim(), (window?.label ?? bucket.name?.trim()) || '额度'].filter(Boolean).join(' · '),
        usedPercent: Math.max(0, Math.min(100, (1 - fraction) * 100)),
        resetsAt: Number.isFinite(reset) && reset > 0 ? Math.floor(reset / 1000) : null,
      })
    }
  }
  return meters
}

/** The version `agy` answers with, or why there is none. */
export async function agyVersion(path, { env = process.env } = {}) {
  const run = await runAgy(path, ['--version'], { env, timeoutMs: VERSION_TIMEOUT_MS })
  const version = run.code === 0 ? parseVersion(run.stdout)?.join('.') ?? null : null
  return version ? { version } : { version: null, message: `读不到版本：${firstLine(run.stderr) || run.failure?.message || `退出码 ${run.code}`}` }
}

/** Whether someone is signed in to `agy`; throws when it does not say. */
export async function agySignedIn(path, { env = process.env } = {}) {
  const status = await runAgy(path, ['login', '--status'], { env, timeoutMs: STATUS_TIMEOUT_MS })
  if (status.code !== 0 && status.code !== 1) throw new Error(`读不到登录状态：${firstLine(status.stderr) || status.failure?.message || `退出码 ${status.code}`}`)
  return status.code === 0
}

const firstLine = text => text.trim().split('\n').find(Boolean)?.trim() ?? ''

/**
 * The state of the local Antigravity CLI, read with its documented commands; never throws:
 * - `missing`: no `agy` (`app` says whether the desktop app is installed), with the install `command` and whether
 *   startAgyInstall can run it (`installable`);
 * - `outdated`: older than AGY_MINIMUM_VERSION, with the update `command`;
 * - `signed-out`: `agy login --status` says nobody is signed in;
 * - `connected`: signed in, with the quota meters (null when `agy usage` gave none);
 * - `unavailable`: found but did not answer, with its reason.
 * @param {{ env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, locations?: readonly string[], appLocations?: readonly string[] }} [options]
 */
export async function probeAntigravity({ env = process.env, platform = process.platform, locations, appLocations } = {}) {
  const located = findAgy({ env, platform, ...(locations ? { locations } : {}) })
  if (!located.found) return { state: 'missing', app: findAntigravityApp(appLocations ?? antigravityAppLocations({ platform })) !== null, command: agyInstallCommand(platform), installable: platform !== 'win32' }
  const { path } = located
  const { version, message } = await agyVersion(path, { env })
  if (!version) return { state: 'unavailable', path, version, message }
  if (!versionAtLeast(version, AGY_MINIMUM_VERSION)) return { state: 'outdated', path, version, minimum: AGY_MINIMUM_VERSION, command: 'agy update' }
  try {
    if (!await agySignedIn(path, { env })) return { state: 'signed-out', path, version }
  } catch (error) {
    return { state: 'unavailable', path, version, message: error.message }
  }
  const usage = await runAgy(path, ['usage', '--json'], { env, timeoutMs: USAGE_TIMEOUT_MS })
  return { state: 'connected', path, version, usage: usage.code === 0 ? parseUsage(usage.stdout) : null }
}

// What the official install script prints per step (its "⠋ …" and "✓ …" lines), as the row shows it.
const INSTALL_STEPS = Object.freeze([
  ['Detecting system environment', '检测系统'],
  ['Platform detected', '检测系统'],
  ['Querying release repository', '查询最新版本'],
  ['Latest available version', '查询最新版本'],
  ['Downloading release package', '下载中'],
  ['checksum verified', '校验完成'],
  ['Extracting binary', '安装中'],
  ['Copying binary', '安装中'],
  ['Configuring shell environment', '配置终端环境'],
])
export const installStep = line => INSTALL_STEPS.find(([text]) => line.includes(text))?.[1] ?? null

const lastLine = text => text.trim().split('\n').filter(line => line.trim()).at(-1)?.trim() ?? ''

/**
 * Runs one program the user asked for (`agy login`, `agy update`, the install script) in its own process group on
 * macOS and Linux, so cancelling also ends what it started. Resolves with whether it exited 0 and, when not, the last
 * line it wrote to stderr (else the first of stdout); a cancelled run has no message.
 * @param {string} file
 * @param {readonly string[]} args
 * @param {{ env?: NodeJS.ProcessEnv, timeoutMs?: number, onLine?: (line: string) => void }} [options]
 * @returns {{ done: Promise<{ ok: boolean, message: string | null }>, cancel: () => void }}
 */
export function runAgyTask(file, args, { env = process.env, timeoutMs = 0, onLine } = {}) {
  const group = process.platform !== 'win32'
  const child = spawn(file, args, { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, detached: group })
  let stdout = ''
  let stderr = ''
  let pending = ''
  child.stdout.setEncoding('utf8').on('data', chunk => {
    if (stdout.length < OUTPUT_LIMIT) stdout += chunk
    if (!onLine) return
    const lines = (pending + chunk).split('\n')
    pending = lines.pop()
    for (const line of lines) if (line.trim()) onLine(line.trim())
  })
  child.stderr.setEncoding('utf8').on('data', chunk => { if (stderr.length < OUTPUT_LIMIT) stderr += chunk })
  let cancelled = false
  let timedOut = false
  const stop = () => {
    if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return
    try {
      if (group) process.kill(-child.pid, 'SIGTERM')
      else child.kill()
    } catch (error) {
      // ESRCH: the group ended between the check and the signal; nothing is left to stop.
      if (error.code !== 'ESRCH') throw error
    }
    child.stdout.destroy()
    child.stderr.destroy()
  }
  const timer = timeoutMs > 0 ? setTimeout(() => { timedOut = true; stop() }, timeoutMs) : null
  const done = new Promise(resolve => {
    child.once('error', error => { clearTimeout(timer); resolve({ ok: false, message: error.message }) })
    // A program the task started (the browser opener) may keep the output open after it exits: the result waits
    // briefly for the last words.
    child.once('exit', code => {
      clearTimeout(timer)
      const settle = () => resolve(code === 0 ? { ok: true, message: null }
        : { ok: false, message: cancelled ? null : timedOut ? '等待太久，已停止' : lastLine(stderr) || lastLine(stdout) || `退出码 ${code}` })
      const grace = setTimeout(settle, LOGIN_OUTPUT_GRACE_MS)
      child.once('close', () => { clearTimeout(grace); settle() })
    })
  })
  return { done, cancel() { if (!cancelled) { cancelled = true; stop() } } }
}

/**
 * Runs `agy login`, which opens the browser for Google sign-in and exits when it is done.
 * @param {string} path
 * @param {{ env?: NodeJS.ProcessEnv }} [options]
 */
export const startAgyLogin = (path, { env = process.env } = {}) => runAgyTask(path, ['login'], { env })

/**
 * Runs `agy update`, the CLI's own updater.
 * @param {string} path
 * @param {{ env?: NodeJS.ProcessEnv }} [options]
 */
export const startAgyUpdate = (path, { env = process.env } = {}) => runAgyTask(path, ['update'], { env, timeoutMs: INSTALL_TIMEOUT_MS })

// The script Google publishes; it verifies the release's SHA-512 and installs into the user's own ~/.local/bin.
export const AGY_INSTALL_SCRIPT_URL = 'https://antigravity.google/cli/install.sh'
const SCRIPT_TIMEOUT_MS = 30_000
const INSTALL_TIMEOUT_MS = 5 * 60_000

async function downloadInstallScript(signal) {
  const response = await fetch(AGY_INSTALL_SCRIPT_URL, { signal: AbortSignal.any([signal, AbortSignal.timeout(SCRIPT_TIMEOUT_MS)]), redirect: 'error' })
  if (!response.ok) throw new Error(`下载安装脚本失败：HTTP ${response.status}`)
  return response.text()
}

/**
 * Installs `agy` with the official install script, run unmodified by bash as `curl … | bash` would, never with
 * administrator rights. Not on Windows, whose PowerShell installer is not run from here. `onStep` gets each step the
 * script reports, worded for the row.
 * @param {{ env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, onStep?: (step: string) => void, script?: (signal: AbortSignal) => Promise<string> }} [options]
 *   `script` replaces the download, for checks.
 * @returns {{ done: Promise<{ ok: boolean, message: string | null }>, cancel: () => void }}
 */
export function startAgyInstall({ env = process.env, platform = process.platform, onStep = () => {}, script = downloadInstallScript } = {}) {
  if (platform === 'win32') throw new Error('Windows 上请在 PowerShell 里运行安装命令')
  const abort = new AbortController()
  let task = null
  const done = (async () => {
    onStep('下载安装程序')
    let text
    try {
      text = await script(abort.signal)
    } catch (error) {
      return { ok: false, message: abort.signal.aborted ? null : error.message }
    }
    if (!text.startsWith('#!')) return { ok: false, message: '下载到的不是安装脚本' }
    if (abort.signal.aborted) return { ok: false, message: null }
    const directory = await mkdtemp(join(tmpdir(), 'vora-agy-install-'))
    try {
      const file = join(directory, 'install.sh')
      await writeFile(file, text, { mode: 0o600 })
      task = runAgyTask('/bin/bash', [file], { env, timeoutMs: INSTALL_TIMEOUT_MS, onLine: line => { const step = installStep(line); if (step) onStep(step) } })
      return await task.done
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })()
  return { done, cancel() { abort.abort(); task?.cancel() } }
}
