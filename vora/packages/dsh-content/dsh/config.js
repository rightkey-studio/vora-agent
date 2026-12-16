import { PLUGINS_ROOT } from './paths.js'
import { adoptPreviousStores, WEBKIT_ROOT } from './social-browser.js'
import { chmodSync, existsSync, lstatSync, mkdirSync, renameSync } from 'node:fs'
import { join, resolve } from 'node:path'

export const CONTENT_ROOT = resolve(PLUGINS_ROOT, 'content')

export function ensureOwnedDirectory(path) {
  try { mkdirSync(path, { mode: 0o700 }) } catch (error) { if (error.code !== 'EEXIST') throw error }
  const stat = lstatSync(path)
  if (stat.isSymbolicLink() || !stat.isDirectory() || (process.platform !== 'win32' && (typeof process.getuid !== 'function' || stat.uid !== process.getuid()))) {
    throw new Error('内容运营数据目录必须是当前用户拥有的真实目录')
  }
  if (process.platform !== 'win32' && (stat.mode & 0o7777) !== 0o700) chmodSync(path, 0o700)
  return path
}

// The plugin was named 灵感来源 (dsh-inspiration) before. Its directory marks an installation of that plugin, and
// only such an installation moves its connection-window logins along: the WebKit stores live outside the plugin
// directory, so an isolated directory must never reach them. Logins move first, so an interrupted move repeats.
export function ensureContentRoot(base = PLUGINS_ROOT, { webkit = WEBKIT_ROOT } = {}) {
  ensureOwnedDirectory(base)
  const target = join(base, 'content')
  const previous = join(base, 'inspiration')
  if (existsSync(previous)) {
    ensureOwnedDirectory(previous)
    if (existsSync(target)) throw new Error('旧灵感来源目录和内容运营目录同时存在，请先核对数据归属；未覆盖任何登录数据')
    adoptPreviousStores({ webkit })
    renameSync(previous, target)
  }
  return ensureOwnedDirectory(target)
}
