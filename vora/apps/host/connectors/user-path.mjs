/** The search path of the user's terminal. An app started from the Dock gets the system's, which has no `npx` or `uvx`. */
import { execFile } from 'node:child_process'
import { userInfo } from 'node:os'
import { delimiter, isAbsolute } from 'node:path'

const TIMEOUT_MS = 8000
let known = null

function shellPath(env) {
  const shell = env.SHELL || userInfo().shell
  if (!shell || !isAbsolute(shell)) return Promise.resolve('')
  return new Promise(resolve => {
    // `env` prints the value alike in every shell; profiles may print words of their own before it.
    const child = execFile(shell, ['-ilc', '/usr/bin/env'], { env, timeout: TIMEOUT_MS, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024 },
      (error, stdout) => {
        if (error) console.error('connectors: the terminal path could not be read:', error.message)
        resolve(stdout?.split('\n').findLast(line => line.startsWith('PATH='))?.slice(5) ?? '')
      })
    child.stdin?.end()
  })
}

/**
 * @param {Record<string, string>} env Environment the program will get.
 * @returns {Promise<string>} The terminal's search path, then what `env` has beyond it. Windows gives apps the same path already.
 */
export async function userPath(env) {
  const own = Object.entries(env).find(([name]) => name.toUpperCase() === 'PATH')?.[1] ?? ''
  if (process.platform === 'win32') return own
  known ??= shellPath(env).then(path => { if (!path) known = null; return path })
  return [...new Set([...(await known).split(delimiter), ...own.split(delimiter)].filter(Boolean))].join(delimiter)
}
