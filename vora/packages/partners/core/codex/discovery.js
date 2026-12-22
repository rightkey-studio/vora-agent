// Finds the official Codex program the user installed and asks it whether
// someone is signed in. The program does its own sign-in under the user's
// default CODEX_HOME; this package never opens Codex's credential files and
// learns the sign-in state only from the app-server account interface
// (partners-plan §3 rule 7, §5.2). Codex is never bundled.

import { accessSync, constants, readdirSync, statSync } from 'node:fs'
import { delimiter, isAbsolute, join } from 'node:path'
import { AppServerHost } from './app-server/host.js'
import { createStdioTransport } from '../engine/stdio-transport.js'
import { resolveCodexProxyEnv } from './proxy.js'

// Where the desktop apps that ship Codex keep it, searched after PATH in this order.
export const CODEX_APP_LOCATIONS = Object.freeze([
  '/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex',
  '/Applications/Codex.app/Contents/Resources/codex-cli/bin/codex',
  '/Applications/Codex.app/Contents/Resources/codex',
])

// The identity app-server records for this client; it stays the same across installs.
export const CODEX_CLIENT_INFO = Object.freeze({ name: 'vora', title: 'Vora', version: '1' })

const PROBE_TIMEOUT_MS = 15_000

// The login command of the Codex at `path`, by its full path, since the
// program a desktop app ships is not on the terminal's PATH.
export const codexLoginCommand = path => (path ? `${shellWord(path)} login` : 'codex login')

// The desktop app a Codex program came with (`ChatGPT`, its bundle path), or null for one found on PATH.
export function codexApp(path) {
  const match = path ? /^(.*\/([^/]+)\.app)\//.exec(path) : null
  return match ? { name: match[2], bundle: match[1] } : null
}

// How the user signs in to the Codex at `path`, in words: in the desktop app
// it came with, or with its own login command.
export function codexSignIn(path) {
  const app = codexApp(path)
  const command = codexLoginCommand(path)
  return app ? `在 ${app.name} 桌面版里登录，或在终端运行 ${command}` : `在终端运行 ${command}`
}

const shellWord = word => (/^[\w./-]+$/.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`)

function executableStat(path) {
  try {
    const stat = statSync(path)
    if (!stat.isFile()) return null
    accessSync(path, constants.X_OK)
    return stat
  } catch {
    return null
  }
}

// Desktop keeps several builds. Ignore incomplete staging directories and prefer
// the most recently installed native binary. A .cmd shim cannot run without a shell.
function windowsPrograms(env, directories) {
  const programs = []
  if (env.LOCALAPPDATA && isAbsolute(env.LOCALAPPDATA)) {
    const bin = join(env.LOCALAPPDATA, 'OpenAI', 'Codex', 'bin')
    let entries = []
    try { entries = readdirSync(bin, { withFileTypes: true }) } catch (error) {
      if (!['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(error.code)) throw error
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue
      const path = join(bin, entry.name, 'codex.exe')
      const stat = executableStat(path)
      if (stat) programs.push({ path, modified: stat.mtimeMs })
    }
  }
  const paths = programs.sort((a, b) => b.modified - a.modified).map(program => program.path)
  const target = process.arch === 'arm64' ? 'aarch64-pc-windows-msvc' : 'x86_64-pc-windows-msvc'
  for (const directory of directories) {
    if (!isAbsolute(directory) || !executableStat(join(directory, 'codex.cmd'))) continue
    const root = join(directory, 'node_modules', '@openai', 'codex')
    paths.push(join(root, 'vendor', target, 'codex', 'codex.exe'),
      join(root, 'node_modules', '@openai', 'codex-win32-' + process.arch, 'vendor', target, 'codex', 'codex.exe'))
  }
  return paths
}

/**
 * Searches each PATH directory, then the desktop app locations.
 * @param {{ env?: NodeJS.ProcessEnv, appLocations?: readonly string[], platform?: NodeJS.Platform }} [options]
 * @returns {{ found: true, path: string, source: 'path' | 'app' } | { found: false }}
 */
export function findCodex({ env = process.env, appLocations = CODEX_APP_LOCATIONS, platform = process.platform } = {}) {
  const windows = platform === 'win32'
  const directories = (env.PATH ?? (windows ? env.Path : '') ?? '').split(delimiter)
  for (const directory of directories) {
    // A relative PATH entry would resolve against whatever the current directory happens to be.
    if (!directory || !isAbsolute(directory)) continue
    const path = join(directory, windows ? 'codex.exe' : 'codex')
    if (executableStat(path)) return { found: true, path, source: 'path' }
  }
  const locations = windows && appLocations === CODEX_APP_LOCATIONS ? windowsPrograms(env, directories) : appLocations
  for (const path of locations) {
    if (windows && !/\.exe$/i.test(path)) continue
    if (executableStat(path)) return { found: true, path, source: 'app' }
  }
  return { found: false }
}

/**
 * The state of the local Codex, read once from a short-lived app-server:
 * - `missing`: no program found;
 * - `signed-out`: found, nobody signed in;
 * - `ready`: signed in (or its provider needs no OpenAI sign-in), with the visible models;
 * - `unavailable`: found but did not start or answer in time.
 * Never throws. The models list is the catalog only: a completed turn, not
 * the catalog, shows that the account has quota.
 * @param {{ env?: NodeJS.ProcessEnv, appLocations?: readonly string[], platform?: NodeJS.Platform, timeoutMs?: number, cwd?: string }} [options]
 */
export async function probeCodex({ env = process.env, appLocations, platform, timeoutMs = PROBE_TIMEOUT_MS, cwd } = {}) {
  const located = findCodex({ env, appLocations, platform })
  if (!located.found) return { state: 'missing' }
  const host = new AppServerHost({ createTransport: () => createStdioTransport({ binaryPath: located.path, args: ['app-server'], env: resolveCodexProxyEnv(env), cwd }), clientInfo: CODEX_CLIENT_INFO })
  const deadline = Date.now() + timeoutMs
  const remaining = () => Math.max(1, deadline - Date.now())
  try {
    const { account, requiresOpenaiAuth } = await host.readAccount({ timeoutMs: remaining() })
    if (!account && requiresOpenaiAuth !== false) return { state: 'signed-out', path: located.path, source: located.source }
    const models = (await host.listModels({ timeoutMs: remaining() })).filter(model => !model.hidden).map(model => ({
      id: model.model,
      name: model.displayName || model.model,
      description: model.description ?? '',
      isDefault: model.isDefault === true,
      defaultEffort: model.defaultReasoningEffort,
      efforts: (model.supportedReasoningEfforts ?? []).map(effort => effort.reasoningEffort),
    }))
    return { state: 'ready', path: located.path, source: located.source, account: account ? { type: account.type, planType: account.planType ?? null } : null, models }
  } catch (error) {
    return { state: 'unavailable', path: located.path, source: located.source, error: error.message }
  } finally {
    await host.shutdown('Codex probe finished').catch(() => {})
  }
}
