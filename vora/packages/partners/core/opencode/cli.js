// Finds the official OpenCode CLI (`opencode`) the user installed, and the
// environment every Vora process of it runs in. OpenCode keeps its own
// sign-ins; this module never reads them (partners-plan §3 rule 7).

import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, win32 } from 'node:path'
import { resolveCodexProxyEnv } from '../codex/proxy.js'
import { downloadScript, findProgram, installWithScript, stepWords } from '../engine/program-cli.js'

// OpenCode 2 is another program under the same command: 1.x has neither its sessions over ACP nor its local API.
// Inputs handed to a running turn (`_session/steering`) and what a sub-agent does (`child_update`) were read and
// checked in this release.
export const OPENCODE_MINIMUM_VERSION = '2.6.7'

// The official install script; it verifies nothing beyond npm's TLS and installs into the user's own ~/.opencode/bin.
export const OPENCODE_INSTALL_SCRIPT_URL = 'https://opencode.ai/v2/install'

export const opencodeInstallCommand = (platform = process.platform) => (platform === 'win32' ? 'npm install -g @opencode/cli' : `curl -fsSL ${OPENCODE_INSTALL_SCRIPT_URL} | bash`)

/**
 * Where the install script puts `opencode`, then where Homebrew links it: a desktop app gets neither on its PATH. On
 * Windows npm puts only a script on the PATH, so the program itself is looked up in its package.
 */
export function opencodeInstallLocations({ env = process.env, platform = process.platform, home = homedir() } = {}) {
  if (platform === 'win32') return [
    win32.join(home, '.opencode', 'bin', 'opencode.exe'),
    ...(env.APPDATA && win32.isAbsolute(env.APPDATA) ? [win32.join(env.APPDATA, 'npm', 'node_modules', '@opencode', 'cli', 'bin', 'opencode.exe')] : []),
  ]
  return [join(home, '.opencode', 'bin', 'opencode'), ...(platform === 'darwin' ? ['/opt/homebrew/bin/opencode', '/usr/local/bin/opencode'] : [])]
}

/** Where the install script puts the program: what it can replace. */
export const firstScriptLocation = ({ platform = process.platform, locations = opencodeInstallLocations({ platform }) } = {}) => locations[0]

/**
 * @param {{ env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, locations?: readonly string[] }} [options]
 * @returns {{ found: true, path: string } | { found: false }}
 */
export const findOpencode = ({ env = process.env, platform = process.platform, locations = opencodeInstallLocations({ env, platform }) } = {}) => findProgram('opencode', { env, platform, locations })

// What the install script prints per step, as the settings row shows it.
export const installStep = stepWords([
  ['Installing', '下载中'],
  ['Successfully added', '配置终端环境'],
])

/**
 * Installs `opencode`, or replaces a 1.x the script installed, with the official script (program-cli.js).
 * @param {{ env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, onStep?: (step: string) => void, script?: (signal: AbortSignal) => Promise<string> }} [options]
 *   `script` replaces the download, for checks.
 */
export const startOpencodeInstall = ({ script = downloadScript(OPENCODE_INSTALL_SCRIPT_URL, 'follow'), ...options } = {}) => installWithScript({ ...options, script, stepOf: installStep })

/** Vora's own folder of OpenCode setup, empty: a session without the user's setup reads it in place of theirs. */
const isolatedConfigDir = dataDir => {
  const path = join(dataDir, 'config')
  mkdirSync(path, { recursive: true, mode: 0o700 })
  return path
}

const USER_CONFIG = ['OPENCODE_CONFIG', 'OPENCODE_CONFIG_DIR', 'OPENCODE_CONFIG_CONTENT']
// A password of the user's own OpenCode server is none of these processes'.
const SERVER_SECRETS = ['OPENCODE_PASSWORD', 'OPENCODE_SERVER_PASSWORD']

/**
 * The environment of an OpenCode process. Without the user's own setup it reads neither their global configuration nor
 * the project's, nor Claude Code's; the project's AGENTS.md still applies. Its sign-ins and sessions are the user's own either
 * way: OpenCode keeps both in one database.
 * @param {{ env: NodeJS.ProcessEnv, dataDir: string, ownConfig: boolean, config?: object }} options - `config`: OpenCode configuration that outranks all other.
 */
export function opencodeEnv({ env, dataDir, ownConfig, config = {} }) {
  const own = { ...resolveCodexProxyEnv(env) }
  for (const key of [...SERVER_SECRETS, ...(ownConfig ? [] : USER_CONFIG)]) delete own[key]
  if (!ownConfig) Object.assign(own, { OPENCODE_CONFIG_DIR: isolatedConfigDir(dataDir), OPENCODE_DISABLE_PROJECT_CONFIG: '1', OPENCODE_DISABLE_CLAUDE_CODE: '1' })
  // A session is let go when idle, so what OpenCode would do in it later never happens.
  // Its tool for keeping a list of steps is off unless asked for.
  return { ...own, OPENCODE_CLIENT: 'vora', OPENCODE_CONFIG_CONTENT: JSON.stringify({ update: 'disable', automations: false, experimental: { todo: true }, ...config }) }
}
