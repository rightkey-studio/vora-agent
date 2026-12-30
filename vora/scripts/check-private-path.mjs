/** Checks for files and directories in a private user profile. Windows uses inherited ACLs. */
import assert from 'node:assert/strict'
import { lstatSync } from 'node:fs'

/**
 * Require an ordinary file or directory on every platform and owner-only access on POSIX.
 * @param {string} path Profile entry.
 * @param {number} mode Expected POSIX mode, 0o600 for files or 0o700 for directories.
 */
export function assertPrivatePath(path, mode) {
  const info = lstatSync(path)
  assert.ok(mode === 0o700 ? info.isDirectory() : info.isFile() && info.nlink === 1, path)
  if (process.platform !== 'win32') assert.equal(info.mode & 0o777, mode, path)
}
