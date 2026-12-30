/**
 * macOS whole-app replacement for the independent desktop updater.
 *
 * The running app extracts a verified update zip next to itself, then hands the swap to a detached
 * `/bin/sh` script and quits. The script keeps the old bundle as `<app>.previous` until the new
 * version reports a healthy launch, and restores it otherwise. Squirrel.Mac is not involved, so the
 * flow does not depend on the bundle's code signature.
 */
import { execFile, spawn as spawnProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { accessSync, constants, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, posix } from 'node:path'
import { promisify } from 'node:util'
import { renameWithRetry } from './rename.mjs'

const run = promisify(execFile)
const STAGED_PREFIX = '.vora-agent-update-'
const REMOVE_OPTIONS = Object.freeze({ recursive: true, force: true, maxRetries: 4, retryDelay: 100 })

/** Seconds the swap script waits for the old app's processes to exit before abandoning the swap. */
export const SWAP_EXIT_TIMEOUT_SECONDS = 30
/** Seconds the swap script waits for the new version's health marker before restoring the old bundle. */
export const SWAP_HEALTH_TIMEOUT_SECONDS = 60

/** The scan is only waited for this long: without it the first launch of the new version takes that much longer. */
const SCAN_TIMEOUT_MS = 20_000

/**
 * Resolve the `.app` bundle that contains a macOS executable.
 * @param {string} execPath `process.execPath` of the running app.
 * @returns {string | undefined} Bundle path, or undefined when not running from a bundle.
 */
export function macAppBundle(execPath) {
  const bundle = dirname(dirname(dirname(execPath)))
  return bundle.endsWith('.app') && basename(dirname(execPath)) === 'MacOS' ? bundle : undefined
}

/**
 * Explain why the app cannot replace itself in place, so the caller falls back to a manual download.
 * @param {string | undefined} appPath Bundle path from {@link macAppBundle}.
 * @param {{ home?: string, access?: (path: string, mode: number) => void }} [options]
 * @returns {'not-bundled' | 'translocated' | 'not-in-applications' | 'not-writable' | undefined}
 */
export function macInstallBlocker(appPath, { home = homedir(), access = accessSync } = {}) {
  if (!appPath) return 'not-bundled'
  if (appPath.includes('/AppTranslocation/')) return 'translocated'
  const parent = dirname(appPath)
  if (parent !== '/Applications' && parent !== posix.join(home, 'Applications')) return 'not-in-applications'
  try {
    access(parent, constants.W_OK)
    access(appPath, constants.W_OK)
  } catch {
    return 'not-writable'
  }
  return undefined
}

async function plistValue(appPath, key) {
  const { stdout } = await run('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', join(appPath, 'Contents', 'Info.plist')])
  return stdout.trim()
}

/**
 * Remove extracted update bundles left next to the app by an earlier, unfinished update.
 * @param {string} appPath
 * @param {string} [keep] Staging directory to keep.
 * @returns {number} Number of directories removed.
 */
export function cleanStagedBundles(appPath, keep) {
  const parent = dirname(appPath)
  let removed = 0
  for (const entry of readdirSync(parent)) {
    const path = join(parent, entry)
    if (!entry.startsWith(STAGED_PREFIX) || path === keep) continue
    rmSync(path, REMOVE_OPTIONS)
    removed++
  }
  return removed
}

/**
 * macOS scans every file of a new bundle before its first process may run, about four seconds without a window. It keeps the
 * result when the bundle moves, so an empty process of the new version is run while the old window is still there.
 * @param {string} appPath The extracted bundle.
 */
async function scanAhead(appPath) {
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
  for (const key of ['NODE_OPTIONS', 'NODE_PATH']) delete env[key]
  try { await run(join(appPath, 'Contents', 'MacOS', basename(appPath, '.app')), ['-e', '0'], { env, timeout: SCAN_TIMEOUT_MS }) }
  catch (error) { console.warn('desktop: the update was not scanned ahead', error.message) }
}

/**
 * Extract a verified update zip next to the app and check its identity.
 * Reuses an extraction of the same version that is still in place.
 * @param {{ zipPath: string, appPath: string, version: string, bundleId: string }} options
 * @returns {Promise<string>} Path of the extracted `.app`, on the same volume as `appPath`.
 */
export async function prepareMacInstall({ zipPath, appPath, version, bundleId }) {
  const stageDir = join(dirname(appPath), STAGED_PREFIX + version)
  const stagedApp = join(stageDir, basename(appPath))
  cleanStagedBundles(appPath, stageDir)
  if (existsSync(join(stageDir, '.ready'))) {
    if (await plistValue(stagedApp, 'CFBundleShortVersionString').catch(() => '') === version) return stagedApp
  }
  rmSync(stageDir, REMOVE_OPTIONS)
  const extractDir = join(dirname(appPath), `${STAGED_PREFIX}${version}-${randomUUID()}`)
  mkdirSync(extractDir, { mode: 0o755 })
  try {
    await run('/usr/bin/ditto', ['-x', '-k', zipPath, extractDir])
    const entries = readdirSync(extractDir).filter(entry => entry !== '__MACOSX')
    if (entries.length !== 1 || entries[0] !== basename(appPath)) {
      throw new Error(`update archive must contain only ${basename(appPath)}, found ${entries.join(', ') || 'nothing'}`)
    }
    const extracted = join(extractDir, entries[0])
    const [actualVersion, actualId] = await Promise.all([
      plistValue(extracted, 'CFBundleShortVersionString'),
      plistValue(extracted, 'CFBundleIdentifier'),
    ])
    if (actualVersion !== version) throw new Error(`update archive version ${actualVersion} !== ${version}`)
    if (actualId !== bundleId) throw new Error(`update archive bundle id ${actualId} !== ${bundleId}`)
    rmSync(join(extractDir, '__MACOSX'), REMOVE_OPTIONS)
    await scanAhead(extracted)
    writeFileSync(join(extractDir, '.ready'), version + '\n')
    renameWithRetry(extractDir, stageDir)
    return stagedApp
  } catch (error) {
    rmSync(extractDir, REMOVE_OPTIONS)
    throw error
  }
}

/**
 * The swap script. Arguments: old pid, app path, staged app path, version, health marker,
 * result file, log file, exit timeout, health timeout, and the command that launches a bundle. It writes the result as JSON with
 * `state` one of installed, rolled-back or abandoned.
 */
export const SWAP_SCRIPT = String.raw`
set -u
pid=$1; app=$2; staged=$3; version=$4; health=$5; result=$6; log=$7; exit_wait=$8; health_wait=$9; shift 9; opener=$1
previous="$app.previous"
failed="$app.failed"
case "$app" in *.app) ;; *) exit 2 ;; esac
case "$staged" in "$(dirname "$app")/${STAGED_PREFIX}"*/"$(basename "$app")") ;; *) exit 2 ;; esac
say() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >>"$log"; }
finish() {
  printf '{"state":"%s","version":"%s","reason":"%s"}\n' "$1" "$version" "$2" >"$result.tmp" && mv -f "$result.tmp" "$result"
  rm -f "$result.pid"
  say "swap $version $1 $2"
}
running() { kill -0 "$pid" 2>/dev/null || pgrep -f -- "$app/Contents/" >/dev/null 2>&1; }
restore() {
  pkill -f -- "$app/Contents/" 2>/dev/null
  i=0; while pgrep -f -- "$app/Contents/" >/dev/null 2>&1; do
    i=$((i+1)); [ "$i" -eq 50 ] && pkill -9 -f -- "$app/Contents/" 2>/dev/null; [ "$i" -gt 100 ] && break; sleep 0.1
  done
  rm -rf "$failed"
  if [ -e "$app" ] && ! mv "$app" "$failed"; then finish rolled-back "$1-restore-failed"; exit 1; fi
  if ! mv "$previous" "$app"; then finish rolled-back "$1-restore-failed"; exit 1; fi
  rm -rf "$failed"
  finish rolled-back "$1"
  "$opener" "$app"
  exit 1
}
echo $$ >"$result.pid"
say "swap $version start"
i=0; while running; do
  i=$((i+1)); if [ "$i" -gt $((exit_wait*10)) ]; then finish abandoned old-process-running; exit 1; fi; sleep 0.1
done
rm -rf "$previous"
if ! mv "$app" "$previous"; then finish abandoned move-old-failed; "$opener" "$app"; exit 1; fi
if ! mv "$staged" "$app"; then restore move-new-failed; fi
rm -rf "$(dirname "$staged")"
xattr -dr com.apple.quarantine "$app" 2>/dev/null
rm -f "$health"
if ! "$opener" "$app"; then restore open-failed; fi
i=0; until grep -q "\"version\":\"$version\"" "$health" 2>/dev/null; do
  i=$((i+1)); if [ "$i" -gt $((health_wait*10)) ]; then restore health-timeout; fi
  if [ "$i" -gt 30 ] && ! pgrep -f -- "$app/Contents/" >/dev/null 2>&1; then restore exited; fi
  sleep 0.1
done
rm -rf "$previous"
finish installed ok
`

/**
 * Start the detached swap script. The caller must quit right after; the script waits for it.
 * @param {{
 *   appPath: string, stagedApp: string, version: string, pid?: number,
 *   healthPath: string, resultPath: string, logPath: string,
 *   exitTimeout?: number, healthTimeout?: number, opener?: string,
 *   spawn?: typeof spawnProcess,
 * }} options
 */
export function startMacSwap({
  appPath, stagedApp, version, pid = process.pid, healthPath, resultPath, logPath,
  exitTimeout = SWAP_EXIT_TIMEOUT_SECONDS, healthTimeout = SWAP_HEALTH_TIMEOUT_SECONDS, opener = '/usr/bin/open',
  spawn = spawnProcess,
}) {
  const stageDir = dirname(stagedApp)
  if (!appPath.endsWith('.app') || basename(stagedApp) !== basename(appPath)
    || dirname(stageDir) !== dirname(appPath) || !basename(stageDir).startsWith(STAGED_PREFIX)) {
    throw new Error(`mac swap: staged bundle ${stagedApp} is not a staging copy of ${appPath}`)
  }
  rmSync(resultPath, { force: true })
  const child = spawn('/bin/sh', ['-c', SWAP_SCRIPT, 'vora-agent-swap',
    String(pid), appPath, stagedApp, version, healthPath, resultPath, logPath, String(exitTimeout), String(healthTimeout), opener], {
    detached: true,
    stdio: 'ignore',
  })
  child.unref()
  return child
}

/**
 * Read the swap script's outcome.
 * @param {string} resultPath
 * @returns {{ state: 'installed' | 'rolled-back' | 'abandoned', version: string, reason: string } | undefined}
 */
export function readSwapResult(resultPath) {
  try {
    const value = JSON.parse(readFileSync(resultPath, 'utf8'))
    return ['installed', 'rolled-back', 'abandoned'].includes(value?.state) ? value : undefined
  } catch {
    return undefined
  }
}

function swapRunning(resultPath) {
  try {
    process.kill(Number(readFileSync(resultPath + '.pid', 'utf8').trim()), 0)
    return true
  } catch {
    return false
  }
}

/**
 * Report a healthy launch of this version. When no swap script is waiting for it (the script was
 * killed after moving the new bundle in), finish the swap here by removing the old bundle.
 * @param {{ appPath: string, version: string, healthPath: string, resultPath: string }} options
 */
export function markLaunchHealthy({ appPath, version, healthPath, resultPath }) {
  writeFileSync(healthPath, JSON.stringify({ version }) + '\n', { mode: 0o600 })
  if (swapRunning(resultPath)) return
  if (existsSync(appPath + '.previous')) rmSync(appPath + '.previous', REMOVE_OPTIONS)
  rmSync(appPath + '.failed', REMOVE_OPTIONS)
}
