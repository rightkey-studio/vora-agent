#!/usr/bin/env node
/**
 * Rebuild the unsigned macOS Vora Agent from the current checkout and launch it with an isolated data directory.
 *
 * Usage: npm run dev:mac --prefix vora [-- --full]
 *
 * Reuses `.build/independent/mac-arm64/runtime` while its upstream commit matches `release.json`, so only the
 * Vora app layer is repackaged. A missing or stale runtime, or `--full`, rebuilds the runtime from upstream first.
 * Data lives in `~/.vora-agent-dev-test` (override with `VORA_DEV_HOME`), never in the installed app's profile.
 */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import release from '../release.json' with { type: 'json' }

const { values } = parseArgs({ options: { full: { type: 'boolean', default: false } } })
if (process.platform !== 'darwin' || process.arch !== 'arm64') throw new Error('dev:mac: only runs on Apple silicon macOS')

const vora = resolve(import.meta.dirname, '..')
const work = join(vora, '.build/independent/mac-arm64')
const runtime = join(work, 'runtime')
const app = join(work, 'unsigned-out/mac-arm64/Vora Agent.app')
const binary = join(app, 'Contents/MacOS/Vora Agent')

try {
  execFileSync('pgrep', ['-f', binary], { stdio: 'ignore' })
  throw new Error('dev:mac: the development Vora Agent is still running; quit it first')
} catch (error) {
  // pgrep exits 1 when no process matches; only our own error means a running instance.
  if (error.message.startsWith('dev:mac:')) throw error
}

const runtimeCommit = existsSync(join(runtime, 'runtime.json'))
  ? JSON.parse(readFileSync(join(runtime, 'runtime.json'), 'utf8')).upstream?.commit
  : undefined
const BOOT_FILES = ['boot.mjs', 'extension-policy.mjs']
const bootFilesCurrent = BOOT_FILES.every(name => {
  const packaged = join(runtime, name)
  return existsSync(packaged) && readFileSync(packaged).equals(readFileSync(join(vora, 'independent', name)))
})
const reuse = !values.full && runtimeCommit === release.upstream.commit && bootFilesCurrent
console.log(reuse
  ? `dev:mac: reusing runtime ${runtimeCommit.slice(0, 10)}, repackaging the app layer`
  : !values.full && runtimeCommit === release.upstream.commit && !bootFilesCurrent
    ? 'dev:mac: runtime boot files changed, rebuilding the runtime (slow)'
    : `dev:mac: rebuilding the runtime for upstream ${release.upstream.commit.slice(0, 10)} (slow)`)

execFileSync(process.execPath, [join(import.meta.dirname, 'check-names.mjs')], { stdio: 'inherit' })
const args = [join(import.meta.dirname, 'package.mjs'), 'mac-arm64', '--dir', '--skip-verify']
if (reuse) args.push('--runtime', runtime)
execFileSync(process.execPath, args, { stdio: 'inherit' })

const home = process.env.VORA_DEV_HOME ?? join(homedir(), '.vora-agent-dev-test')
mkdirSync(home, { recursive: true, mode: 0o700 })
const log = openSync(join(home, 'launch.log'), 'a', 0o600)
const child = spawn(binary, [], {
  detached: true,
  stdio: ['ignore', log, log],
  env: { ...process.env, VORA_INDEPENDENT_HOME: home, CODEX_HOME: process.env.CODEX_HOME ?? join(homedir(), '.codex') },
})
child.unref()
console.log(`dev:mac: launched ${app}\n  data ${home}\n  log  ${join(home, 'launch.log')}`)
