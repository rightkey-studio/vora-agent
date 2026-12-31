/** What was said to MOSS and what it answered, call by call, on this computer only. One file a call: a heading, then one line an event. */
import { access, appendFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { failure } from '../state.mjs'

export const CALLS_KEPT = 30
const ENDING = '.jsonl', ID = /^[0-9a-f-]{36}$/u
// Nothing that opens a connection belongs in a file.
const SECRET = /credential|token|secret|password|authorization/iu
const clean = entry => JSON.stringify(entry, (key, value) => SECRET.test(key) ? '（未记录）' : value)

/** @param {string} home @param {number} [kept] How many calls stay; the oldest go first. */
export function openCallLog(home, kept = CALLS_KEPT) {
  const folder = join(home, 'voice-calls')
  const fileOf = id => {
    if (!ID.test(id)) throw failure('not-found')
    return join(folder, id + ENDING)
  }
  async function read(id) {
    const text = await readFile(fileOf(id), 'utf8').catch(error => { throw error.code === 'ENOENT' ? failure('not-found') : error })
    const rows = text.split('\n').filter(Boolean).flatMap(line => {
      // The app may have quit halfway through a line.
      try { return [JSON.parse(line)] } catch (error) { console.warn('voice: a line of a call was not read:', error.message); return [] }
    })
    return { call: rows[0], entries: rows.slice(1) }
  }
  async function list() {
    const names = await readdir(folder).catch(error => { if (error.code === 'ENOENT') return []; throw error })
    const calls = await Promise.all(names.filter(name => name.endsWith(ENDING)).map(async name => {
      const { call, entries } = await read(name.slice(0, -ENDING.length))
      return call?.id && { id: call.id, partnerId: call.partnerId, name: call.name, at: call.at, lasted: entries.at(-1)?.at ?? 0 }
    }))
    return calls.filter(Boolean).sort((a, b) => b.at - a.at)
  }
  return {
    list, read,
    /** @param {object} call `id`, whom it is with, when it began and all it was told at the start. */
    async begin(call) {
      await mkdir(folder, { recursive: true, mode: 0o700 })
      await writeFile(fileOf(call.id), clean(call) + '\n', { mode: 0o600 })
      for (const { id } of (await list()).slice(kept)) await rm(fileOf(id), { force: true })
    },
    /** A call cleared away in the meantime stays away. */
    async add(id, entries) {
      await access(fileOf(id)).catch(error => { throw error.code === 'ENOENT' ? failure('not-found') : error })
      await appendFile(fileOf(id), entries.map(entry => clean(entry) + '\n').join(''))
    },
    clear: () => rm(folder, { recursive: true, force: true }),
  }
}
