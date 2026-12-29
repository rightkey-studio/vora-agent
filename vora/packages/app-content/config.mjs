import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { DATA_HOME, DEFAULT_DATA_HOME } from '../data-home/index.mjs'

export const CONTENT_ROOT = resolve(DATA_HOME, 'content')

export function ensureOwnedDirectory(path) {
  try { mkdirSync(path, { mode: 0o700 }) } catch (error) { if (error.code !== 'EEXIST') throw error }
  const stat = lstatSync(path)
  if (stat.isSymbolicLink() || !stat.isDirectory() || (process.platform !== 'win32' && (typeof process.getuid !== 'function' || stat.uid !== process.getuid()))) {
    throw new Error('内容运营数据目录必须是当前用户拥有的真实目录')
  }
  if (process.platform !== 'win32' && (stat.mode & 0o7777) !== 0o700) chmodSync(path, 0o700)
  return path
}

// Sign-ins made in the connection window of earlier versions: system WebKit stores named after its programs, and beside
// the state file on Windows. The app's own page cannot use them, so they are removed instead of left lying around.
// The WebKit stores belong to the user, not to a directory, so an isolated one never reaches them.
function dropFormerLogins(target, webkit) {
  const former = readdirSync(target, { withFileTypes: true }).filter(entry => entry.isDirectory() && ['dsh-auth-state.json', 'WebView2'].some(name => existsSync(join(target, entry.name, name))))
  if (!former.length) return
  try {
    if (webkit) for (const program of ['DSHContentBrowser', 'DSHInspirationBrowser']) rmSync(join(webkit, program), { recursive: true, force: true })
    for (const { name } of former) rmSync(join(target, name), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  } catch (error) {
    // The former window may still hold its files on Windows; the next start tries again.
    console.warn('[app-content] former sign-in not removed', error.code)
  }
}

// The app was named 灵感来源 (dsh-inspiration) before; its directory moves along.
export function ensureContentRoot(base = DATA_HOME, { webkit = process.platform === 'darwin' && base === DEFAULT_DATA_HOME ? join(homedir(), 'Library', 'WebKit') : null } = {}) {
  ensureOwnedDirectory(base)
  const target = join(base, 'content')
  const previous = join(base, 'inspiration')
  if (existsSync(previous)) {
    ensureOwnedDirectory(previous)
    if (existsSync(target)) throw new Error('旧灵感来源目录和内容运营目录同时存在，请先核对数据归属；未覆盖任何登录数据')
    renameSync(previous, target)
  }
  ensureOwnedDirectory(target)
  dropFormerLogins(target, webkit)
  // Where earlier versions put copies of downloads; each record now knows its own files.
  rmSync(join(target, 'parse-downloads.json'), { force: true })
  return target
}
