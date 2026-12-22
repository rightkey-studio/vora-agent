import { chmodSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

/** Puts the scripted `agy` (agy-acp-stub.mjs) in a directory as the program `agy`. */
export function agyProgram(directory) {
  const path = join(directory, 'agy')
  writeFileSync(path, `#!/bin/sh\nexec "${process.execPath}" "${resolve(import.meta.dirname, 'agy-acp-stub.mjs')}" "$@"\n`)
  chmodSync(path, 0o755)
  return path
}

/** What the scripted `agy` was started with and told. */
export function agyLog(path, { keep = false } = {}) {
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
