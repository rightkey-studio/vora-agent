import { chmodSync, lstatSync, mkdirSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { resolvePluginsRoot } from '../paths.mjs'

/**
 * Resolve workbench directory and SQLite file paths under the given data root.
 * @param {string} [pluginsRoot] Optional override for `DSH_PLUGINS_HOME`.
 * @returns {{ pluginsRoot: string, root: string, db: string }}
 */
export function resolveWorkbenchPaths(pluginsRoot) {
  const base = resolvePluginsRoot(pluginsRoot)
  const root = resolve(base, 'workbench')
  return { pluginsRoot: base, root, db: join(root, 'workbench.sqlite') }
}

function ensureOwnedDirectory(path) {
  try {
    mkdirSync(path, { mode: 0o700 })
  } catch (error) {
    if (error?.code !== 'EEXIST') throw error
  }

  let stat = lstatSync(path)
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new Error(`「任务看板」的数据目录必须是真实目录：${path}`)
  }
  if (process.platform === 'win32') return
  if (typeof process.getuid !== 'function' || stat.uid !== process.getuid()) {
    throw new Error(`「任务看板」的数据目录不属于当前用户：${path}`)
  }
  if ((stat.mode & 0o7777) !== 0o700) {
    chmodSync(path, 0o700)
    stat = lstatSync(path)
    if (stat.isSymbolicLink() || (stat.mode & 0o7777) !== 0o700) {
      throw new Error(`无法将「任务看板」的数据目录权限设为 0700：${path}`)
    }
  }
}

/**
 * Ensure the workbench data directory exists, is owned by the current user, and is not a symlink.
 * @param {string} [pluginsRoot] Optional override for `DSH_PLUGINS_HOME`.
 * @returns {string} Canonical workbench directory path.
 */
export function ensureWorkbenchRoot(pluginsRoot) {
  const { pluginsRoot: base, root } = resolveWorkbenchPaths(pluginsRoot)
  ensureOwnedDirectory(base)
  ensureOwnedDirectory(root)
  const canonical = realpathSync(root)
  if (canonical !== root) throw new Error(`「任务看板」的数据目录解析到了非规范路径：${canonical}`)
  return canonical
}
