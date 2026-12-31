/** Makes the sound of a voice message small enough to travel to a phone: about 4 KB a second instead of 48. */
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFile, rm } from 'node:fs/promises'
import { promisify } from 'node:util'

const run = promisify(execFile)
const BITS_A_SECOND = '32000'
const LONGEST_MS = 20_000

/**
 * @param {string} path A WAV file.
 * @returns {Promise<{ audio: Uint8Array, mediaType: string }>} The same as AAC.
 */
async function toAac(path) {
  const next = `${path}.${randomUUID()}.part`
  try {
    // Part of every macOS.
    await run('/usr/bin/afconvert', ['-f', 'm4af', '-d', 'aac', '-b', BITS_A_SECOND, path, next], { timeout: LONGEST_MS })
    return { audio: new Uint8Array(await readFile(next)), mediaType: 'audio/mp4' }
  } finally { await rm(next, { force: true }) }
}

/** Absent where the system brings nothing to do it with; there the sound goes as it is. */
export const makeSmall = process.platform === 'darwin' ? toAac : null
