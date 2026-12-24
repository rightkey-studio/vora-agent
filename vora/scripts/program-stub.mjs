import { chmodSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

/** Puts a scripted program of this folder in a directory under the name of the real one. */
export function stubProgram(directory, name, script) {
  const path = join(directory, name)
  writeFileSync(path, `#!/bin/sh\nexec "${process.execPath}" "${resolve(import.meta.dirname, script)}" "$@"\n`)
  chmodSync(path, 0o755)
  return path
}
export const agyProgram = directory => stubProgram(directory, 'agy', 'agy-acp-stub.mjs')
export const opencodeProgram = directory => stubProgram(directory, 'opencode', 'opencode-stub.mjs')
export const piProgram = directory => stubProgram(directory, 'pi', 'pi-stub.mjs')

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
