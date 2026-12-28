// Finds the official Pi (`pi`) the user installed, and the environment every
// Vora process of it runs in. Pi has no plan of its own: it runs on the API
// keys the user gave it in Settings → Model engines, never on what its own `/login`
// keeps, so its folder here is Vora's and the user's own Pi stays as it is.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join, win32 } from 'node:path'
import { resolveCodexProxyEnv } from '../codex/proxy.js'
import { INSTALL_TIMEOUT_MS, downloadScript, findProgram, installWithScript, programVersion, runTask, stepWords, versionAtLeast } from '../engine/program-cli.js'

// The commands and events of its RPC mode, and what an extension may register, were read and checked in this release.
export const PI_MINIMUM_VERSION = '1.10.0'
export const PI_INSTALL_SCRIPT_URL = 'https://pi.dev/install.sh'
export const PI_NODE_MISSING = '需要先安装 Node.js 22.19 或更高版本'

const PACKAGE = ['node_modules', '@earendil-works', 'pi-coding-agent', 'dist', 'bundle', 'cli.js']

export const piInstallCommand = (platform = process.platform) => (platform === 'win32' ? 'irm https://pi.dev/install.ps1 | iex' : `curl -fsSL ${PI_INSTALL_SCRIPT_URL} | sh`)

/** Where the install script puts `pi`, then where Homebrew's Node or npm links it: a desktop app gets none of these on its PATH. */
export function piInstallLocations({ platform = process.platform, home = homedir() } = {}) {
  return [join(home, '.pi', 'agent', 'bin', 'pi'), join(home, '.local', 'bin', 'pi'), ...(platform === 'darwin' ? ['/opt/homebrew/bin/pi', '/usr/local/bin/pi'] : ['/usr/local/bin/pi'])]
}

// The folders a Node.js outside a desktop app's PATH is in: Pi's own installer's, then the usual ones.
const nodeFolders = (env, home = homedir()) => [join(env.XDG_DATA_HOME || join(home, '.local', 'share'), 'pi-node', 'current', 'bin'), '/opt/homebrew/bin', '/usr/local/bin']

/** The environment with a Node.js to be found: `pi` and its installer are both run by one. */
export function withNode(env, { platform = process.platform, beside = [] } = {}) {
  if (platform === 'win32') return env
  const known = (env.PATH ?? '').split(delimiter).filter(Boolean)
  const added = [...beside, ...nodeFolders(env)].filter(path => !known.includes(path) && existsSync(path))
  return { ...env, PATH: [...known, ...new Set(added)].join(delimiter) }
}

const readable = path => { try { return readFileSync(path, 'utf8').trim() } catch { return null } } // Not installed that way.

/**
 * On Windows `pi` is a script, which cannot be started without a shell, so Node.js is started on Pi's own entry file:
 * the installer's current release, else npm's.
 */
function findOnWindows(env, home) {
  const local = env.LOCALAPPDATA && win32.isAbsolute(env.LOCALAPPDATA) ? [join(env.LOCALAPPDATA, 'pi-node', 'current', 'node.exe')] : []
  const node = findProgram('node', { env, platform: 'win32', locations: [...local, ...(env.ProgramFiles ? [join(env.ProgramFiles, 'nodejs', 'node.exe')] : [])] })
  if (!node.found) return { found: false }
  const install = join(home, '.pi', 'agent', 'install')
  const release = readable(join(install, 'current-version'))
  const entry = [
    ...(release && /^[\w.+-]+$/.test(release) && !/^\.+$/.test(release) ? [join(install, 'releases', release, ...PACKAGE)] : []),
    ...(env.APPDATA && win32.isAbsolute(env.APPDATA) ? [join(env.APPDATA, 'npm', ...PACKAGE)] : []),
  ].find(path => existsSync(path))
  return entry ? { found: true, path: node.path, args: [entry] } : { found: false }
}

/**
 * @param {{ env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, locations?: readonly string[], home?: string }} [options]
 * @returns {{ found: true, path: string, args: string[] } | { found: false }} - `args` go before Pi's own.
 */
export function findPi({ env = process.env, platform = process.platform, home = homedir(), locations = piInstallLocations({ platform, home }) } = {}) {
  if (platform === 'win32') return findOnWindows(env, home)
  const located = findProgram('pi', { env, platform, locations })
  return located.found ? { ...located, args: [] } : located
}

/** The version of a `pi` found by findPi. */
export const piVersion = ({ path, args }, { env = process.env } = {}) => programVersion(path, { env: withNode(env, { beside: [dirname(path)] }), args })

// What the install script prints per step, as the settings row shows it.
const installStep = stepWords([
  ['Installing Pi', '下载中'],
  ['installed successfully', '安装完成'],
])

/** The installer stops without a Node.js and asks for one in a terminal, which it does not have here. */
const explained = task => ({ ...task, done: task.done.then(result => (!result.ok && /Node\.js|npm is required/.test(result.message ?? '') ? { ...result, message: PI_NODE_MISSING } : result)) })

/**
 * Installs `pi` with the official script (program-cli.js), into the user's own `~/.pi/agent`.
 * @param {{ env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, onStep?: (step: string) => void, script?: (signal: AbortSignal) => Promise<string> }} [options] - `script` replaces the download, for checks.
 */
export const startPiInstall = ({ env = process.env, script = downloadScript(PI_INSTALL_SCRIPT_URL, 'follow'), ...options } = {}) => explained(installWithScript({ ...options, env: withNode(env), script, stepOf: installStep }))

/** Pi's own update, which knows how it was installed. */
export const startPiUpdate = ({ path, args }, { env = process.env } = {}) => runTask(path, [...args, 'update', 'self'], { env: withNode(env, { beside: [dirname(path)] }), timeoutMs: INSTALL_TIMEOUT_MS })

/** The state of the user's Pi as the settings row shows it: `missing`, `outdated`, `unavailable` or `connected`, which here means ready for a key. Never throws. */
export async function probePi({ located, env = process.env, platform = process.platform }) {
  const command = piInstallCommand(platform)
  const installable = platform !== 'win32'
  if (!located.found) return { state: 'missing', command, installable }
  const { path } = located
  const { version, message } = await piVersion(located, { env })
  if (!version) return { state: 'unavailable', path, version, message }
  if (!versionAtLeast(version, PI_MINIMUM_VERSION)) return { state: 'outdated', path, version, minimum: PI_MINIMUM_VERSION, command, installable: true }
  return { state: 'connected', path, version }
}

/** Vora's own folder for Pi. On Windows the Git Bash Pi's installer brought is named in it: Pi looks for that in the user's folder only. */
function piFolder(dataDir, { platform, home }) {
  const path = join(dataDir, 'agent')
  mkdirSync(path, { recursive: true, mode: 0o700 })
  const bash = join(home, '.pi', 'agent', 'win-git-bash', 'bin', 'bash.exe')
  if (platform === 'win32' && !existsSync(join(path, 'settings.json')) && existsSync(bash)) writeFileSync(join(path, 'settings.json'), `${JSON.stringify({ shellPath: bash })}\n`)
  return path
}

/** What bridge.js reads its setup from, and removes before anything can start a command. */
export const PI_SETUP_ENV = 'VORA_PI_SETUP'

/**
 * The environment of a Pi process: none of the user's own Pi settings, and `setup` for bridge.js.
 * @param {{ env: NodeJS.ProcessEnv, dataDir: string, binaryPath: string, setup: object, platform?: NodeJS.Platform, home?: string }} options
 */
export function piEnv({ env, dataDir, binaryPath, setup, platform = process.platform, home = homedir() }) {
  const own = Object.fromEntries(Object.entries(resolveCodexProxyEnv(env)).filter(([key]) => !key.startsWith('PI_')))
  return { ...withNode(own, { platform, beside: [dirname(binaryPath)] }), PI_CODING_AGENT_DIR: piFolder(dataDir, { platform, home }), PI_OFFLINE: '1', [PI_SETUP_ENV]: JSON.stringify(setup) }
}
