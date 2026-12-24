// Finds the official Antigravity CLI (`agy`) the user installed and asks it, through its documented commands, which
// release it is, whether someone is signed in and how much of the plan's quota is gone. `agy` keeps its own sign-in in
// the system keychain, shared with the Antigravity desktop app; this module never reads it (partners-plan §3 rule 7).
// The desktop app ships no `agy`, so finding only the app still means the CLI is missing. Antigravity's terms allow
// running the unmodified CLI headless and over ACP; every call here is started by the user opening the Models page or working with a partner.

import { statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, win32 } from 'node:path'
import { INSTALL_TIMEOUT_MS, downloadScript, findProgram, firstLine, installWithScript, programVersion, runProgram, runTask, stepWords, versionAtLeast } from '../engine/program-cli.js'

export { versionAtLeast }

// What the engine relies on: isolated session workers that survive, a resumed session keeping to its new folder, and
// token refreshes that do not sign the desktop app out are all fixes of 1.6.1.
export const AGY_MINIMUM_VERSION = '1.6.1'

const STATUS_TIMEOUT_MS = 10_000
const USAGE_TIMEOUT_MS = 20_000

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

function isDirectory(path) {
  try { return statSync(path).isDirectory() } catch { return false }
}

/**
 * @param {{ env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, locations?: readonly string[] }} [options]
 * @returns {{ found: true, path: string } | { found: false }}
 */
export const findAgy = ({ env = process.env, platform = process.platform, locations = agyInstallLocations({ env, platform }) } = {}) => findProgram('agy', { env, platform, locations })

export const findAntigravityApp = (locations = antigravityAppLocations()) => locations.find(isDirectory) ?? null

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
export const agyVersion = programVersion

/** Whether someone is signed in to `agy`; throws when it does not say. */
export async function agySignedIn(path, { env = process.env } = {}) {
  const status = await runProgram(path, ['login', '--status'], { env, timeoutMs: STATUS_TIMEOUT_MS })
  if (status.code !== 0 && status.code !== 1) throw new Error(`读不到登录状态：${firstLine(status.stderr) || status.failure?.message || `退出码 ${status.code}`}`)
  return status.code === 0
}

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
  const usage = await runProgram(path, ['usage', '--json'], { env, timeoutMs: USAGE_TIMEOUT_MS })
  return { state: 'connected', path, version, usage: usage.code === 0 ? parseUsage(usage.stdout) : null }
}

// What the official install script prints per step (its "⠋ …" and "✓ …" lines), as the row shows it.
export const installStep = stepWords([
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

/**
 * Runs `agy login`, which opens the browser for Google sign-in and exits when it is done.
 * @param {string} path
 * @param {{ env?: NodeJS.ProcessEnv }} [options]
 */
export const startAgyLogin = (path, { env = process.env } = {}) => runTask(path, ['login'], { env })

/**
 * Runs `agy update`, the CLI's own updater.
 * @param {string} path
 * @param {{ env?: NodeJS.ProcessEnv }} [options]
 */
export const startAgyUpdate = (path, { env = process.env } = {}) => runTask(path, ['update'], { env, timeoutMs: INSTALL_TIMEOUT_MS })

// The script Google publishes; it verifies the release's SHA-512 and installs into the user's own ~/.local/bin.
export const AGY_INSTALL_SCRIPT_URL = 'https://antigravity.google/cli/install.sh'
/**
 * Installs `agy` with the official install script (program-cli.js), whose PowerShell twin is not run from here.
 * @param {{ env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, onStep?: (step: string) => void, script?: (signal: AbortSignal) => Promise<string> }} [options]
 *   `script` replaces the download, for checks.
 */
export const startAgyInstall = ({ script = downloadScript(AGY_INSTALL_SCRIPT_URL), ...options } = {}) => installWithScript({ ...options, script, stepOf: installStep })
