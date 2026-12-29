// Finds the official Pi (`pi`) the user installed, and the environment every
// Vora process of it runs in. Pi has no plan of its own: it runs on the API
// keys the user gave it in Settings → Model engines, never on what its own `/login`
// keeps, so its folder here is Vora's and the user's own Pi stays as it is.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, isAbsolute, join, win32 } from 'node:path'
import { resolveCodexProxyEnv } from '../codex/proxy.js'
import { INSTALL_TIMEOUT_MS, downloadScript, findProgram, installWithScript, parseVersion, programVersion, runTask, stepWords, versionAtLeast } from '../engine/program-cli.js'

// The commands and events of its RPC mode, and what an extension may register, were read and checked in this release.
export const PI_MINIMUM_VERSION = '1.10.0'
export const PI_INSTALL_SCRIPT_URL = 'https://pi.dev/install.sh'
export const PI_NODE_MINIMUM = '22.19.0'
export const PI_NODE_MISSING = '需要先安装 Node.js 22.19 或更高版本'

const PACKAGE = ['node_modules', '@earendil-works', 'pi-coding-agent', 'dist', 'bundle', 'cli.js']

export const piInstallCommand = (platform = process.platform) => (platform === 'win32' ? 'irm https://pi.dev/install.ps1 | iex' : `curl -fsSL ${PI_INSTALL_SCRIPT_URL} | sh`)

/** Where the install script puts `pi`, then where Homebrew's Node or npm links it: a desktop app gets none of these on its PATH. */
export function piInstallLocations({ platform = process.platform, home = homedir() } = {}) {
  return [join(home, '.pi', 'agent', 'bin', 'pi'), join(home, '.local', 'bin', 'pi'), ...(platform === 'darwin' ? ['/opt/homebrew/bin/pi', '/usr/local/bin/pi'] : ['/usr/local/bin/pi'])]
}

// The folders of a version manager that keeps each Node.js in one of its own, newest first.
function versionFolders(root, inside) {
  let names
  try { names = readdirSync(root) } catch { return [] } // That manager is not here.
  const versions = names.filter(name => parseVersion(name)).sort((a, b) => (versionAtLeast(a, parseVersion(b).join('.')) ? -1 : 1))
  return versions.map(name => join(root, name, ...inside))
}

// Where a Node.js outside a desktop app's PATH is: Pi's own installer's, the usual folders, then the version managers'.
function nodeFolders({ env, home, platform }) {
  if (platform === 'win32') return [
    ...(env.LOCALAPPDATA && win32.isAbsolute(env.LOCALAPPDATA) ? [join(env.LOCALAPPDATA, 'pi-node', 'current')] : []),
    ...(env.ProgramFiles ? [join(env.ProgramFiles, 'nodejs')] : []),
  ]
  const data = env.XDG_DATA_HOME || join(home, '.local', 'share')
  return [
    join(data, 'pi-node', 'current', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', join(home, '.local', 'bin'),
    join(env.VOLTA_HOME || join(home, '.volta'), 'bin'),
    ...versionFolders(join(env.NVM_DIR || join(home, '.nvm'), 'versions', 'node'), ['bin']),
    ...[join(data, 'fnm'), join(home, 'Library', 'Application Support', 'fnm')].flatMap(root => versionFolders(join(root, 'node-versions'), ['installation', 'bin'])),
    ...versionFolders(join(data, 'mise', 'installs', 'node'), ['bin']),
    ...versionFolders(join(env.ASDF_DATA_DIR || join(home, '.asdf'), 'installs', 'nodejs'), ['bin']),
  ]
}

/**
 * The Node.js Pi and its installer run on, and the environment in which they find it. An older one that comes first on
 * the PATH gives way to one Pi can run on.
 * @param {NodeJS.ProcessEnv} env
 * @param {{ platform?: NodeJS.Platform, home?: string, beside?: readonly string[] }} [options] - `beside`: folders to look in before the usual ones.
 * @returns {Promise<{ env: NodeJS.ProcessEnv, version: string | null, ready: boolean }>} `version` is that of the one found, though Pi may need a newer one.
 */
export async function withNode(env, { platform = process.platform, home = homedir(), beside = [] } = {}) {
  const windows = platform === 'win32'
  const known = (env.PATH ?? (windows ? env.Path : '') ?? '').split(delimiter).filter(Boolean)
  const added = [...beside, ...nodeFolders({ env, home, platform })].filter(path => !known.includes(path) && existsSync(path))
  const folders = [...known, ...new Set(added)]
  const holding = folders.filter(folder => isAbsolute(folder) && existsSync(join(folder, windows ? 'node.exe' : 'node')))
  let version = null
  let chosen = null
  for (const folder of holding) {
    const { version: found } = await programVersion(join(folder, windows ? 'node.exe' : 'node'), { env })
    version ??= found
    if (!versionAtLeast(found, PI_NODE_MINIMUM)) continue
    version = found
    chosen = folder
    break
  }
  if (windows) {
    if (!chosen) return { env, version, ready: false }
    // A child gets only one spelling of Path. Give it the Node that passed the check.
    const { Path, ...rest } = env
    return { env: { ...rest, PATH: [chosen, ...known.filter(path => path !== chosen)].join(delimiter) }, version, ready: true }
  }
  return { env: { ...env, PATH: [...(chosen !== null && chosen !== holding[0] ? [chosen] : []), ...folders].join(delimiter) }, version, ready: chosen !== null }
}

const readable = path => { try { return readFileSync(path, 'utf8').trim() } catch { return null } } // Not installed that way.

/**
 * On Windows `pi` is a script, which cannot be started without a shell, so Node.js is started on Pi's own entry file:
 * the installer's current release, else npm's.
 */
function findOnWindows(env, home) {
  const node = findProgram('node', { env, platform: 'win32', locations: nodeFolders({ env, home, platform: 'win32' }).map(folder => join(folder, 'node.exe')) })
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

/** Windows scripts use the Node selected by withNode for both version checks and RPC. */
export function piExecutable(path, args, env) {
  return process.platform === 'win32' && args?.length ? join(env.PATH.split(delimiter)[0], 'node.exe') : path
}

/** The version of the user's script or the standalone Windows executable. */
export async function piVersion({ path, args }, { env = process.env } = {}) {
  if (process.platform === 'win32' && !args?.length) return programVersion(path, { env, args })
  const node = await withNode(env, { beside: [dirname(path)] })
  if (process.platform === 'win32' && !node.ready) return { version: null, message: PI_NODE_MISSING, needsNode: true }
  return programVersion(piExecutable(path, args, node.env), { env: node.env, args })
}

// What the install script prints per step, as the settings row shows it.
const installStep = stepWords([
  ['Installing Pi', '下载中'],
  ['installed successfully', '安装完成'],
])

/**
 * Runs `start` in the environment with a Node.js in it.
 * @param {{ env: NodeJS.ProcessEnv, beside?: readonly string[], start: (env: NodeJS.ProcessEnv) => import('../engine/program-cli.js').ProgramTask }} options
 * @returns {import('../engine/program-cli.js').ProgramTask}
 */
function onNode({ env, beside, start }) {
  let task = null
  let cancelled = false
  const done = withNode(env, { beside }).then(node => {
    if (cancelled) return { ok: false, message: null }
    task = start(node.env)
    return task.done
  })
  return { done, cancel() { cancelled = true; task?.cancel() } }
}

/**
 * Installs `pi` with the official script (program-cli.js), into the user's own `~/.pi/agent`. The script would install a
 * Node.js only when asked in a terminal, so the settings row offers this with one there already.
 * @param {{ env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, onStep?: (step: string) => void, script?: (signal: AbortSignal) => Promise<string> }} [options] - `script` replaces the download, for checks.
 */
export const startPiInstall = ({ env = process.env, script = downloadScript(PI_INSTALL_SCRIPT_URL, 'follow'), ...options } = {}) => onNode({ env, start: ready => installWithScript({ ...options, env: ready, script, stepOf: installStep }) })

/** Pi's own update, which knows how it was installed. */
export const startPiUpdate = ({ path, args }, { env = process.env } = {}) => onNode({ env, beside: [dirname(path)], start: ready => runTask(piExecutable(path, args, ready), [...args, 'update', 'self'], { env: ready, timeoutMs: INSTALL_TIMEOUT_MS }) })

/**
 * The state of the user's Pi as the settings row shows it: `missing`, `outdated`, `unavailable` or `connected`, which
 * here means ready for a key. Never throws. A missing one says which Node.js is there (`node.version`, null without
 * one) and whether Pi runs on it (`node.ready`): installing that is the user's.
 */
export async function probePi({ located, env = process.env, platform = process.platform }) {
  const command = piInstallCommand(platform)
  const installable = platform !== 'win32'
  if (!located.found) {
    const { version, ready } = await withNode(env, { platform })
    return { state: 'missing', command, installable, node: { version, ready, minimum: PI_NODE_MINIMUM } }
  }
  const { path } = located
  const { version, message, needsNode } = await piVersion(located, { env })
  if (needsNode) return { state: 'missing', command, installable, node: { ready: false, minimum: PI_NODE_MINIMUM } }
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
 * @param {{ env: NodeJS.ProcessEnv, dataDir: string, binaryPath: string, args?: string[], setup: object, platform?: NodeJS.Platform, home?: string }} options
 */
export async function piEnv({ env, dataDir, binaryPath, args, setup, platform = process.platform, home = homedir() }) {
  const own = Object.fromEntries(Object.entries(resolveCodexProxyEnv(env)).filter(([key]) => !key.startsWith('PI_')))
  const scripted = platform === 'win32' && args?.length
  const node = platform === 'win32' && !scripted ? { env: own } : await withNode(own, { platform, home, beside: [dirname(binaryPath)] })
  if (scripted && !node.ready) throw new Error(PI_NODE_MISSING)
  return { ...node.env, PI_CODING_AGENT_DIR: piFolder(dataDir, { platform, home }), PI_OFFLINE: '1', [PI_SETUP_ENV]: JSON.stringify(setup) }
}
