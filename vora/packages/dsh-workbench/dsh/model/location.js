import { chmodSync, lstatSync, mkdirSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { PLUGINS_ROOT } from '../paths.js'

export const WORKBENCH_ROOT = resolve(PLUGINS_ROOT, 'workbench')
export const WORKBENCH_DB = join(WORKBENCH_ROOT, 'workbench.sqlite')

function ensureOwnedDirectory(path) {
  try {
    mkdirSync(path, { mode: 0o700 })
  } catch (error) {
    if (error?.code !== 'EEXIST') throw error
  }

  let stat = lstatSync(path)
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new Error(`工作台数据目录必须是真实目录：${path}`)
  }
  if (process.platform === 'win32') return
  if (typeof process.getuid !== 'function' || stat.uid !== process.getuid()) {
    throw new Error(`工作台数据目录不属于当前用户：${path}`)
  }
  if ((stat.mode & 0o7777) !== 0o700) {
    chmodSync(path, 0o700)
    stat = lstatSync(path)
    if (stat.isSymbolicLink() || (stat.mode & 0o7777) !== 0o700) {
      throw new Error(`无法将工作台数据目录权限设为 0700：${path}`)
    }
  }
}

export function ensureWorkbenchRoot() {
  ensureOwnedDirectory(PLUGINS_ROOT)
  ensureOwnedDirectory(WORKBENCH_ROOT)
  const canonical = realpathSync(WORKBENCH_ROOT)
  if (canonical !== WORKBENCH_ROOT) throw new Error(`工作台数据目录解析到了非规范路径：${canonical}`)
  return canonical
}
