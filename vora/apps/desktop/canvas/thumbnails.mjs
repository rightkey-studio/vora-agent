/** Thumbnails of cloud pictures kept on this computer, so a canvas opened again shows without the network. One account's at a time. */
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const LIMIT_BYTES = 512 * 2 ** 20
const ITEM_BYTES = 8 * 2 ** 20
// Counting the folder on every write would cost more than the write.
const SWEEP_BYTES = 32 * 2 ** 20

const digest = value => createHash('sha256').update(value).digest('hex').slice(0, 40)

/**
 * @param {string} root Folder this module owns; it is emptied when the account changes.
 * @param {{ limit?: number, sweep?: number }} [sizes] Bytes kept, and bytes written between two counts.
 * @returns {{ account(owner: string | null): void, read(key: string): Promise<{ type: string, bytes: Uint8Array } | null>,
 *   write(key: string, type: string, bytes: Uint8Array): Promise<void>, idle(): Promise<void> }} `account` names whose files
 *   these are and removes everyone else's; without one nothing is read or written. No failure reaches the caller.
 */
export function createThumbnails(root, { limit = LIMIT_BYTES, sweep = SWEEP_BYTES } = {}) {
  let folder = null
  let since = 0
  let work = Promise.resolve()
  const quietly = action => { work = work.then(action).catch(error => { console.warn('canvas thumbnails:', error.code ?? error.name) }); return work }

  function account(owner) {
    const next = owner === null ? null : join(root, digest(owner))
    if (next === folder && next !== null) return
    folder = next
    since = sweep
    quietly(async () => {
      const names = await readdir(root).catch(error => { if (error.code === 'ENOENT') return []; throw error })
      for (const name of names) if (join(root, name) !== next) await rm(join(root, name), { recursive: true, force: true })
      if (next) await mkdir(next, { recursive: true, mode: 0o700 })
    })
  }

  async function trim(place) {
    const files = await Promise.all((await readdir(place)).map(async name => {
      const { size, mtimeMs } = await stat(join(place, name))
      return { name, size, mtimeMs }
    }))
    let total = files.reduce((sum, file) => sum + file.size, 0)
    for (const { name, size } of files.sort((a, b) => a.mtimeMs - b.mtimeMs)) {
      if (total <= limit) break
      await rm(join(place, name), { force: true })
      total -= size
    }
  }

  return {
    account,
    idle: () => work,
    async read(key) {
      if (!folder) return null
      const file = join(folder, digest(key))
      try {
        const kept = await readFile(file)
        const line = kept.indexOf(10)
        const now = new Date()
        void utimes(file, now, now).catch(() => {}) // Only the order of removal depends on it.
        return line > 0 ? { type: kept.toString('latin1', 0, line), bytes: kept.subarray(line + 1) } : null
      } catch {
        // Not kept, or not readable: it is fetched instead.
        return null
      }
    },
    write(key, type, bytes) {
      const place = folder
      if (!place || bytes.byteLength > ITEM_BYTES) return Promise.resolve()
      return quietly(async () => {
        if (place !== folder) return
        const temporary = join(place, randomBytes(8).toString('hex'))
        await writeFile(temporary, Buffer.concat([Buffer.from(type + '\n', 'latin1'), bytes]), { mode: 0o600 })
        await rename(temporary, join(place, digest(key)))
        since += bytes.byteLength
        if (since < sweep) return
        since = 0
        await trim(place)
      })
    },
  }
}
