import { execFileSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

export const stubPath = (directory, name) => join(directory, process.platform === 'win32' ? name + '.exe' : name)

/** Puts a scripted program of this folder in a directory under the name of the real one. */
export function stubProgram(directory, name, script) {
  const path = stubPath(directory, name)
  // The Windows engine lookup and stdio transport require a native executable, including for the process we stop.
  if (process.platform === 'win32') {
    using scratch = mkdtempDisposableSync(join(tmpdir(), 'vora-stub-'))
    const config = join(scratch.path, 'sea.json')
    writeFileSync(config, JSON.stringify({ main: resolve(import.meta.dirname, script), mainFormat: 'module', output: path, disableExperimentalSEAWarning: true }))
    execFileSync(process.execPath, ['--build-sea', config], { windowsHide: true, stdio: 'pipe' })
    return path
  }
  writeFileSync(path, `#!/bin/sh\nexec "${process.execPath}" "${resolve(import.meta.dirname, script)}" "$@"\n`)
  chmodSync(path, 0o755)
  return path
}
export const codexProgram = directory => stubProgram(directory, 'codex', 'codex-app-server-stub.mjs')
export const agyProgram = directory => stubProgram(directory, 'agy', 'agy-acp-stub.mjs')
export const opencodeProgram = directory => stubProgram(directory, 'opencode', 'opencode-stub.mjs')
export const piProgram = directory => stubProgram(directory, 'pi', 'pi-stub.mjs')

// On Windows Pi is discovered through npm's entry file and runs with the selected node.exe.
export function piInstallation(bin) {
  if (process.platform !== 'win32') return { env: { PATH: '' }, install: () => piProgram(bin) }
  const entry = join(bin, 'npm/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js')
  return {
    env: { PATH: dirname(process.execPath), APPDATA: bin },
    install() {
      mkdirSync(dirname(entry), { recursive: true })
      copyFileSync(join(import.meta.dirname, 'pi-stub.mjs'), entry)
      return entry
    },
  }
}

/** What a scripted program was started with and told. */
export function programLog(path, { keep = false } = {}) {
  if (!keep) writeFileSync(path, '')
  const entries = () => readFileSync(path, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
  const received = () => entries().filter(entry => entry.received).map(entry => entry.received)
  return {
    entries,
    requests: method => received().filter(message => message.method === method).map(message => message.params),
    replies: () => received().filter(message => !message.method).map(message => message.result ?? message.error),
    spawned: () => entries().filter(entry => entry.spawn).map(entry => entry.spawn),
  }
}

export const alive = pid => { try { process.kill(pid, 0); return true } catch (error) { return error.code !== 'ESRCH' } }

export async function until(condition, what, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`)
    await new Promise(resolveWait => setTimeout(resolveWait, 10))
  }
}
