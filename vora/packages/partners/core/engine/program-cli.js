// Finding an official program the user installed (`agy`, `opencode`, `pi`), reading
// its version and running what the user asks of it from the settings: signing
// in, updating, installing with the publisher's own script.

import { execFile, spawn } from 'node:child_process'
import { accessSync, constants, statSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'

const VERSION_TIMEOUT_MS = 5_000
const OUTPUT_LIMIT = 1024 * 1024
const OUTPUT_GRACE_MS = 500
const SCRIPT_TIMEOUT_MS = 30_000
export const INSTALL_TIMEOUT_MS = 5 * 60_000

function isExecutableFile(path) {
  try {
    if (!statSync(path).isFile()) return false
    accessSync(path, constants.X_OK)
    return true
  } catch {
    return false
  }
}

/**
 * Searches each absolute PATH directory, then `locations`: a desktop app launched from the Dock or Start menu does not
 * get the PATH an install script appends to the shell profile.
 * @param {string} name - the command, without `.exe`.
 * @param {{ env: NodeJS.ProcessEnv, platform: NodeJS.Platform, locations: readonly string[] }} options
 * @returns {{ found: true, path: string } | { found: false }}
 */
export function findProgram(name, { env, platform, locations }) {
  const windows = platform === 'win32'
  const directories = (env.PATH ?? (windows ? env.Path : '') ?? '').split(delimiter)
  // A relative PATH entry would resolve against whatever the current directory happens to be.
  const candidates = [...directories.filter(directory => directory && isAbsolute(directory)).map(directory => join(directory, windows ? `${name}.exe` : name)), ...locations]
  const path = candidates.find(isExecutableFile)
  return path ? { found: true, path } : { found: false }
}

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

export const firstLine = text => text.trim().split('\n').find(Boolean)?.trim() ?? ''
const lastLine = text => text.trim().split('\n').filter(line => line.trim()).at(-1)?.trim() ?? ''

/** Runs a program with its output captured; resolves with the exit code (null when it timed out or could not start). */
export function runProgram(path, args, { env, timeoutMs }) {
  return new Promise(resolve => {
    execFile(path, args, { env, timeout: timeoutMs, maxBuffer: OUTPUT_LIMIT, windowsHide: true, encoding: 'utf8' }, (error, stdout, stderr) => {
      const code = error ? (typeof error.code === 'number' ? error.code : null) : 0
      resolve({ code, stdout: stdout ?? '', stderr: stderr ?? '', failure: code === null ? error : null })
    })
  })
}

/** The version a program answers `--version` with, or why there is none. `args` go before it, for a program run by another. */
export async function programVersion(path, { env = process.env, args = [] } = {}) {
  const run = await runProgram(path, [...args, '--version'], { env, timeoutMs: VERSION_TIMEOUT_MS })
  const version = run.code === 0 ? parseVersion(run.stdout)?.join('.') ?? null : null
  return version ? { version } : { version: null, message: `读不到版本：${firstLine(run.stderr) || run.failure?.message || `退出码 ${run.code}`}` }
}

/**
 * @typedef {{ done: Promise<{ ok: boolean, message: string | null }>, cancel: () => void }} ProgramTask - `done` says
 *   whether it worked and, when not, why; a cancelled one has no message.
 */

/**
 * Runs one program the user asked for (a sign-in, an update, an install script) in its own process group on macOS and
 * Linux, so cancelling also ends what it started. When it fails, the message is the last line it wrote to stderr, else
 * to stdout.
 * @param {string} file
 * @param {readonly string[]} args
 * @param {{ env?: NodeJS.ProcessEnv, timeoutMs?: number, onLine?: (line: string) => void }} [options]
 * @returns {ProgramTask}
 */
export function runTask(file, args, { env = process.env, timeoutMs = 0, onLine } = {}) {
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
      const grace = setTimeout(settle, OUTPUT_GRACE_MS)
      child.once('close', () => { clearTimeout(grace); settle() })
    })
  })
  return { done, cancel() { if (!cancelled) { cancelled = true; stop() } } }
}

/** Words for the lines of a script's output: `[text a line contains, what the row says then]`. */
export const stepWords = steps => line => steps.find(([text]) => line.includes(text))?.[1] ?? null

/** Downloads a publisher's install script. `redirect: 'error'` keeps it to the address the publisher documents. */
export const downloadScript = (url, redirect = 'error') => async signal => {
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(SCRIPT_TIMEOUT_MS)]), redirect })
  if (!response.ok) throw new Error(`下载安装脚本失败：HTTP ${response.status}`)
  return response.text()
}

/**
 * Installs a program with its publisher's script, run unmodified by bash as `curl … | bash` would, never with
 * administrator rights. Not on Windows. `onStep` gets each step the script reports, worded for the settings row.
 * @param {{ env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, onStep?: (step: string) => void, script: (signal: AbortSignal) => Promise<string>, stepOf: (line: string) => string | null }} options
 *   `stepOf`: those words for a line of the script's output (stepWords), null for a line that is no step.
 * @returns {ProgramTask}
 */
export function installWithScript({ env = process.env, platform = process.platform, onStep = () => {}, script, stepOf }) {
  if (platform === 'win32') throw new Error('Windows 上请在终端里运行安装命令')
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
    const directory = await mkdtemp(join(tmpdir(), 'vora-install-'))
    try {
      const file = join(directory, 'install.sh')
      await writeFile(file, text, { mode: 0o600 })
      const onLine = line => { const step = stepOf(line); if (step) onStep(step) }
      task = runTask('/bin/bash', [file], { env, timeoutMs: INSTALL_TIMEOUT_MS, onLine })
      return await task.done
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })()
  return { done, cancel() { abort.abort(); task?.cancel() } }
}
