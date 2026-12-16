// Persistent data locations, shared plugin settings (~/.dsh-plugins/config.json),
// and safe cross-volume assets directory migration for @dsh-plugins/dsh-win-aigc.
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from 'node:fs'
import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { WinAigcError } from './errors.js'

export const CONFIG_ID = 'win-aigc'

function absolute(name, fallback) {
  const value = process.env[name]
  if (value !== undefined && (!value.trim() || !isAbsolute(value))) {
    throw new Error(`${name} 必须是绝对路径`)
  }
  return resolve(value ?? fallback)
}

export const HOME = homedir()
export const PLUGINS_ROOT = absolute('DSH_PLUGINS_HOME', join(HOME, '.dsh-plugins'))
export const CONFIG_FILE = join(PLUGINS_ROOT, 'config.json')
export const DATA_DIR = join(PLUGINS_ROOT, 'win-aigc')
export const RUNTIME_DIR = join(DATA_DIR, 'runtime')
export const DEFAULT_ASSETS_DIR = join(DATA_DIR, 'assets')

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
export const SETTING_DEFAULTS = Object.freeze(
  Object.fromEntries(manifest.dsh.meta.configSchema.fields.map((field) => [field.key, field.default ?? ''])),
)

export function expandHome(value, home = HOME) {
  const text = String(value ?? '').trim()
  if (!text) return ''
  if (/^~(?=[\\/]|$)/u.test(text)) return resolve(join(home, text.slice(1)))
  return resolve(text)
}

export function pathKey(filePath, platform = process.platform) {
  const normalized = resolve(filePath).replace(/[\\/]+$/u, '')
  return platform === 'win32' ? normalized.toLowerCase() : normalized
}

export function samePath(left, right, platform = process.platform) {
  return pathKey(left, platform) === pathKey(right, platform)
}

export function isSubPath(parent, child, platform = process.platform) {
  const p = pathKey(parent, platform).replaceAll('\\', '/')
  const c = pathKey(child, platform).replaceAll('\\', '/')
  return c === p || c.startsWith(p + '/')
}

export function ensureOwnedDirectory(directory) {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const info = lstatSync(directory)
  if (info.isSymbolicLink() || !info.isDirectory()) {
    throw new WinAigcError('invalid_directory', '数据目录必须是真实目录，不能是符号链接')
  }
  return directory
}

export function normalizeSettings(raw = {}, { dataDir = DATA_DIR, home = HOME } = {}) {
  const section = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const readText = (key) => {
    const val = section[key]
    return typeof val === 'string' && val.trim() ? val.trim() : SETTING_DEFAULTS[key]
  }
  const configuredAssets = readText('assetsDir')
  const effectiveAssetsDir = configuredAssets ? expandHome(configuredAssets, home) : resolve(join(dataDir, 'assets'))
  return {
    comfyuiUrl: readText('comfyuiUrl').replace(/\/+$/u, '') || SETTING_DEFAULTS.comfyuiUrl,
    comfyuiDir: readText('comfyuiDir') ? expandHome(readText('comfyuiDir'), home) : '',
    telaBin: readText('telaBin') ? expandHome(readText('telaBin'), home) : '',
    telaModelsDir: readText('telaModelsDir') ? expandHome(readText('telaModelsDir'), home) : '',
    assetsDir: configuredAssets ? effectiveAssetsDir : '',
    effectiveAssetsDir,
  }
}

export function readSettings({ pluginsRoot = PLUGINS_ROOT, dataDir = join(pluginsRoot, 'win-aigc'), home = HOME } = {}) {
  let stored = {}
  const file = join(pluginsRoot, 'config.json')
  try {
    if (lstatSync(file).isSymbolicLink()) {
      throw new WinAigcError('invalid_config', '插件配置文件不能是符号链接')
    }
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      stored = parsed[CONFIG_ID] ?? {}
    }
  } catch (error) {
    if (error instanceof WinAigcError) throw error
    if (error?.code !== 'ENOENT') {
      throw new WinAigcError('invalid_config', '无法读取本地生成配置，请检查配置文件')
    }
  }
  return normalizeSettings(stored, { dataDir, home })
}

const TRANSIENT_FS_ERRORS = new Set(['EPERM', 'EBUSY', 'EACCES'])

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

function withWindowsRetry(operation, retries = 5) {
  let lastError
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return operation()
    } catch (error) {
      lastError = error
      if (process.platform !== 'win32' || !TRANSIENT_FS_ERRORS.has(error?.code) || attempt === retries) {
        throw error
      }
      sleepSync(60 * (attempt + 1))
    }
  }
  throw lastError
}

/**
 * Safely relocate assets from `fromDir` to `toDir` when changing the assets directory setting.
 * Handles cross-drive moves (EXDEV) via copy-then-delete and rolls back cleanly on failure.
 */
export function migrateAssetsDir(fromDir, toDir, { platform = process.platform } = {}) {
  const source = resolve(fromDir)
  const target = resolve(toDir)
  if (samePath(source, target, platform)) return { moved: 0 }
  if (isSubPath(source, target, platform) || isSubPath(target, source, platform)) {
    throw new WinAigcError('invalid_assets_dir', '新的成品目录不能与旧目录相互包含')
  }

  const targetStat = lstatSync(target, { throwIfNoEntry: false })
  if (targetStat) {
    if (targetStat.isSymbolicLink() || !targetStat.isDirectory()) {
      throw new WinAigcError('invalid_assets_dir', '目标成品目录必须是真实文件夹')
    }
    if (readdirSync(target).length > 0) {
      throw new WinAigcError('assets_dir_not_empty', '目标成品目录不为空，请选择空目录或新建目录')
    }
  }

  const sourceStat = lstatSync(source, { throwIfNoEntry: false })
  if (!sourceStat) {
    mkdirSync(target, { recursive: true, mode: 0o700 })
    return { moved: 0 }
  }
  if (sourceStat.isSymbolicLink() || !sourceStat.isDirectory()) {
    throw new WinAigcError('invalid_assets_dir', '旧成品目录不是有效文件夹，未执行迁移')
  }

  const entries = readdirSync(source)
  if (entries.length === 0) {
    mkdirSync(target, { recursive: true, mode: 0o700 })
    return { moved: 0 }
  }

  mkdirSync(dirname(target), { recursive: true, mode: 0o700 })
  const targetExisted = Boolean(targetStat)

  // Fast path: same volume atomic rename when destination does not yet exist.
  if (!targetExisted) {
    try {
      withWindowsRetry(() => renameSync(source, target))
      return { moved: entries.length }
    } catch (error) {
      if (error?.code !== 'EXDEV' && error?.code !== 'EPERM' && error?.code !== 'EACCES') {
        throw new WinAigcError('assets_migrate_failed', '迁移成品目录失败，已保留原目录设置')
      }
    }
  }

  // Cross-volume or pre-created empty destination: copy into staging on target volume, then swap.
  const staging = join(dirname(target), `.win-aigc-migrate-${randomBytes(6).toString('hex')}`)
  try {
    mkdirSync(staging, { recursive: true, mode: 0o700 })
    cpSync(source, staging, { recursive: true, force: true, errorOnExist: false, preserveTimestamps: true })
    if (targetExisted) {
      withWindowsRetry(() => rmSync(target, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 }))
    }
    withWindowsRetry(() => renameSync(staging, target))
  } catch {
    try {
      rmSync(staging, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
    } catch {
      // Ignore cleanup error during rollback; source remains intact.
    }
    if (targetExisted && !existsSync(target)) {
      try { mkdirSync(target, { recursive: true, mode: 0o700 }) } catch {}
    }
    throw new WinAigcError('assets_migrate_failed', '迁移成品目录失败，已保留原目录设置')
  }

  try {
    withWindowsRetry(() => rmSync(source, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 }))
  } catch {
    // Destination already has the complete copy; do not roll back or destroy target.
  }
  return { moved: entries.length }
}
