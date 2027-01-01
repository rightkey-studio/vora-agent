import { closeSync, fsyncSync, mkdirSync, openSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { renameWithRetry } from '../migration/lock.mjs'

/**
 * Replace a small file only its owner may read. What was there stays whole until the new content is on the disk.
 * @param {string} file
 * @param {string} text
 */
export function writePrivateFile(file, text) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const temporary = `${file}.${process.pid}.tmp`
  try {
    const handle = openSync(temporary, 'w', 0o600)
    try { writeFileSync(handle, text); fsyncSync(handle) } finally { closeSync(handle) }
    renameWithRetry(temporary, file)
  } catch (error) {
    // It may hold tokens. The failure to report is the write's, not this one's.
    try { rmSync(temporary, { force: true }) } catch {}
    throw error
  }
}
