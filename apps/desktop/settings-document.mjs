/** Only the independent Host's profile patch can be passed to the system text editor. */
import { spawn } from 'node:child_process'
import { lstat, realpath, writeFile } from 'node:fs/promises'
import { isAbsolute, join, win32 } from 'node:path'
import { ApiError } from '../../packages/client-api/index.mjs'

async function profilePatch(home) {
  if (!isAbsolute(home)) throw new ApiError('access-denied')
  let directory = home
  for (const component of ['', 'profiles', 'vora-desktop']) {
    directory = join(directory, component)
    if (!(await lstat(directory)).isDirectory()) throw new ApiError('access-denied')
  }
  const path = join(directory, 'cordis.patch.yml')
  try {
    // A fresh independent profile has no user patch until its first settings write.
    await writeFile(path, '[]\n', { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  const file = await lstat(path)
  if (!file.isFile() || file.nlink !== 1 || (process.platform !== 'win32' && (file.mode & 0o111)) ||
      await realpath(path) !== join(await realpath(home), 'profiles', 'vora-desktop', 'cordis.patch.yml')) {
    throw new ApiError('access-denied')
  }
  return path
}

/**
 * @param {string} home Home directory supplied by the primary process.
 * @param {AbortSignal} signal Window lifetime. A launched editor belongs to the user.
 * @param {object} native Platform and process services for isolated tests.
 * @returns {Promise<{opened: true}>} Native acceptance without document details.
 */
export async function openSettingsDocument(home, signal, native = {}) {
  const { platform = process.platform, systemRoot = process.env.SystemRoot, launch = spawn } = native
  if (signal.aborted) throw new ApiError('cancelled')
  const mac = platform === 'darwin'
  if (!mac && (platform !== 'win32' || !/^[a-z]:\\/iu.test(systemRoot))) throw new ApiError('access-denied')
  const executable = mac ? '/usr/bin/open' : win32.join(systemRoot, 'System32', 'notepad.exe')
  const path = await profilePatch(home)
  const args = mac ? ['-a', '/System/Applications/TextEdit.app', path] : [path]
  if (signal.aborted) throw new ApiError('cancelled')
  await new Promise((resolve, reject) => {
    const child = launch(executable, args, { shell: false, stdio: 'ignore', ...(mac && { signal }) })
    child.once('error', reject)
    if (mac) child.once('exit', code => code === 0 ? resolve() : reject(new ApiError('request-failed')))
    else child.once('spawn', () => { child.unref(); resolve() })
  })
  return { opened: true }
}
