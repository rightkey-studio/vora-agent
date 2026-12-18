/** Rename that survives Windows' transient file locks (KB-314). */
import { renameSync } from 'node:fs'

const WINDOWS_RETRYABLE = new Set(['EPERM', 'EBUSY', 'EACCES'])
const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4))

/**
 * Rename with bounded short retries on Windows transient file locks.
 * @param {string} from Source path.
 * @param {string} to Destination path.
 * @param {(from: string, to: string) => void} [renameFn] Injectable rename for tests.
 */
export function renameWithRetry(from, to, renameFn = renameSync) {
  const attempts = process.platform === 'win32' ? 5 : 1
  for (let attempt = 1; ; attempt++) {
    try {
      renameFn(from, to)
      return
    } catch (error) {
      const code = error?.code
      if (attempt >= attempts || !code || !WINDOWS_RETRYABLE.has(code)) throw error
      Atomics.wait(SLEEP_BUFFER, 0, 0, attempt * 50)
    }
  }
}
