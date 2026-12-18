// Data locations, App-owned engine settings (`<dataDir>/settings.json`), and safe
// cross-volume assets directory migration for the built-in 本地生成 App.
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { WinAigcError, isPlainObject } from './errors.js'

export const HOME = homedir()

/** Engine settings and their defaults. Empty strings mean "detect automatically" or "use the App default". */
export const SETTING_DEFAULTS = Object.freeze({
  comfyuiUrl: 'http://127.0.0.1:8000',
  comfyuiDir: '',
  telaBin: '',
  telaModelsDir: '',
  assetsDir: '',
})
export const SETTING_KEYS = Object.freeze(Object.keys(SETTING_DEFAULTS))
const SETTING_MAX_LENGTH = 4096

/**
 * @param {string} [pluginsRoot] Shared plugins/app root; defaults to `DSH_PLUGINS_HOME` or `~/.dsh-plugins`.
 * @returns {{ pluginsRoot: string, dataDir: string }} Absolute root and the App data directory under it.
 */
export function resolveDataDir(pluginsRoot = process.env.DSH_PLUGINS_HOME) {
  if (pluginsRoot !== undefined && (!pluginsRoot.trim() || !isAbsolute(pluginsRoot))) {
    throw new Error('DSH_PLUGINS_HOME must be an absolute directory')
  }
  const root = resolve(pluginsRoot ?? join(HOME, '.dsh-plugins'))
  return { pluginsRoot: root, dataDir: join(root, 'win-aigc') }
}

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

export function normalizeSettings(raw = {}, { dataDir, home = HOME } = {}) {
  const section = isPlainObject(raw) ? raw : {}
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

/**
 * Validate a settings update from the page. Returns the stored form: trimmed strings, defaults as empty.
 * @throws {WinAigcError} `invalid_params` naming the field that cannot be used.
 */
export function validateSettings(raw) {
  if (!isPlainObject(raw)) throw new WinAigcError('invalid_params', '设置内容无效')
  const values = {}
  for (const key of Object.keys(raw)) {
    if (!SETTING_KEYS.includes(key)) throw new WinAigcError('invalid_params', '设置内容无效', { field: key })
  }
  for (const key of SETTING_KEYS) {
    const value = raw[key] ?? ''
    if (typeof value !== 'string' || value.length > SETTING_MAX_LENGTH || value.includes('\0')) {
      throw new WinAigcError('invalid_params', '设置内容无效', { field: key })
    }
    values[key] = value.trim()
  }
  if (values.comfyuiUrl) {
    let url
    try { url = new URL(values.comfyuiUrl) } catch { url = null }
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new WinAigcError('invalid_params', '请填写以 http:// 开头的 ComfyUI 地址', { field: 'comfyuiUrl' })
    }
  }
  for (const key of ['comfyuiDir', 'telaBin', 'telaModelsDir', 'assetsDir']) {
    if (values[key] && !/^~(?=[\\/]|$)/u.test(values[key]) && !isAbsolute(values[key])) {
      throw new WinAigcError('invalid_params', '请填写完整路径', { field: key })
    }
  }
  if (values.comfyuiUrl === SETTING_DEFAULTS.comfyuiUrl) values.comfyuiUrl = ''
  return values
}

export function settingsFile(dataDir) {
  return join(dataDir, 'settings.json')
}

/** @returns {Record<string, string>} Stored settings, `{}` when the App has never been configured. */
export function readStoredSettings(dataDir) {
  const file = settingsFile(dataDir)
  try {
    if (lstatSync(file).isSymbolicLink()) {
      throw new WinAigcError('invalid_config', '本地生成设置文件不能是符号链接')
    }
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return isPlainObject(parsed) ? parsed : {}
  } catch (error) {
    if (error instanceof WinAigcError) throw error
    if (error?.code === 'ENOENT') return {}
    throw new WinAigcError('invalid_config', '无法读取本地生成设置，请检查设置文件')
  }
}

export function readSettings({ dataDir, home = HOME }) {
  return normalizeSettings(readStoredSettings(dataDir), { dataDir, home })
}

/** Atomically replace the settings file so a crash never leaves a half-written document. */
export function writeSettings(dataDir, values) {
  ensureOwnedDirectory(dataDir)
  const file = settingsFile(dataDir)
  const staging = `${file}.${randomBytes(6).toString('hex')}.tmp`
  writeFileSync(staging, JSON.stringify(values, null, 2) + '\n', { mode: 0o600 })
  try {
    withWindowsRetry(() => renameSync(staging, file))
  } catch (error) {
    rmSync(staging, { force: true })
    throw error
  }
}

/**
 * Adopt settings saved by the earlier 本地生成 plugin (`<pluginsRoot>/config.json` → `win-aigc`)
 * the first time the App starts, so a configured Windows machine keeps its engine paths.
 */
export function adoptPluginSettings({ pluginsRoot, dataDir }) {
  if (existsSync(settingsFile(dataDir))) return
  let section
  try {
    const parsed = JSON.parse(readFileSync(join(pluginsRoot, 'config.json'), 'utf8'))
    section = isPlainObject(parsed) ? parsed['win-aigc'] : undefined
  } catch {
    // No readable plugin configuration: the App starts from defaults.
    return
  }
  if (!isPlainObject(section)) return
  const values = Object.fromEntries(SETTING_KEYS.map((key) => [key, typeof section[key] === 'string' ? section[key].trim() : '']))
  writeSettings(dataDir, values)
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
