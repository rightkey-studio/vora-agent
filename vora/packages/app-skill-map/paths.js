// Where the map reads skills from and keeps its own data. Every location comes
// from the environment or explicit pluginsRoot, so checks can point it at a scratch home.
import { randomBytes } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'

export const CONFIG_ID = 'dsh-skill-map'

export const SETTING_DEFAULTS = Object.freeze({
  projectRoots: '~/github',
  ownOrgs: '',
})
export const SETTING_KEYS = Object.freeze(Object.keys(SETTING_DEFAULTS))
const SETTING_MAX_LENGTH = 4096

function absolute(name, fallback) {
  const value = process.env[name]
  if (value !== undefined && (!value.trim() || !isAbsolute(value))) throw new Error(`${name} 必须是绝对路径`)
  return resolve(value ?? fallback)
}

export const HOME = homedir()
export const PLUGINS_ROOT = absolute('DSH_PLUGINS_HOME', join(HOME, '.dsh-plugins'))
export const DATA = join(PLUGINS_ROOT, 'skill-map')
// Vora Agent reads <DSH_HOME>/skills and ~/.agents/skills (dsh-skill-filesystem).
const DSH_HOME = absolute('DSH_HOME', join(HOME, '.dsh'))

/**
 * Resolve the shared plugins/app root and the skill-map data directory under it.
 * @param {string} [pluginsRoot] Defaults to `DSH_PLUGINS_HOME` or `~/.dsh-plugins`.
 * @returns {{ pluginsRoot: string, dataDir: string }}
 */
export function resolveDataDir(pluginsRoot = process.env.DSH_PLUGINS_HOME) {
  if (pluginsRoot !== undefined && (!pluginsRoot.trim() || !isAbsolute(pluginsRoot))) {
    throw new Error('DSH_PLUGINS_HOME 必须是绝对路径')
  }
  const root = resolve(pluginsRoot ?? join(HOME, '.dsh-plugins'))
  return { pluginsRoot: root, dataDir: join(root, 'skill-map') }
}

// Each Agent's global skill folder. `agents` is the shared folder the skills CLI
// installs into; the other Agents link to it.
export const AGENTS = [
  { id: 'claude', name: 'Claude', dir: join(HOME, '.claude/skills') },
  { id: 'agents', name: '通用目录', dir: join(HOME, '.agents/skills') },
  { id: 'vora', name: 'Vora Agent', dir: join(DSH_HOME, 'skills') },
  { id: 'codex', name: 'Codex', dir: join(HOME, '.codex/skills') },
  { id: 'cursor', name: 'Cursor', dir: join(HOME, '.cursor/skills') },
  { id: 'gemini', name: 'Gemini', dir: join(HOME, '.gemini/skills') },
  { id: 'openclaw', name: 'OpenClaw', dir: join(HOME, '.openclaw/skills') },
]
export const LOCK = join(HOME, '.agents/.skill-lock.json')

const HOME_NORM = HOME.replace(/[\\/]+$/, '')
export const pathKey = (p) => {
  const normalized = resolve(p).replace(/[\\/]+$/, '')
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}
export const samePath = (a, b) => pathKey(a) === pathKey(b)
export const full = (p) => (/^~(?=[\\/]|$)/.test(p) ? join(HOME, p.slice(1)) : p)
export function tilde(p) {
  const same = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b)
  const trimmed = p.replace(/[\\/]+$/, '')
  if (same(trimmed, HOME_NORM)) return '~'
  if (p.length > HOME_NORM.length && same(p.slice(0, HOME_NORM.length), HOME_NORM) && (p[HOME_NORM.length] === '/' || p[HOME_NORM.length] === '\\')) {
    return '~/' + p.slice(HOME_NORM.length + 1).replaceAll('\\', '/')
  }
  return p
}

/**
 * Split configured project roots. Accepts `;`, newlines, and `:` while preserving
 * Windows drive prefixes (`C:\...`, `E:/...`).
 */
export function splitProjectRoots(value) {
  const out = []
  for (const chunk of String(value ?? '').split(/[;\r\n]+/)) {
    let start = 0
    for (let i = 0; i < chunk.length; i++) {
      if (chunk[i] !== ':') continue
      const before = chunk.slice(start, i).trim()
      const after = chunk[i + 1]
      if (/^[A-Za-z]$/.test(before) && (after === '/' || after === '\\')) continue
      out.push(chunk.slice(start, i).trim())
      start = i + 1
    }
    out.push(chunk.slice(start).trim())
  }
  return out.filter(Boolean)
}

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

export function settingsFile(dataDir = DATA) {
  return join(dataDir, 'settings.json')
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
 * Validate a settings update from the page. Returns the stored string values.
 * @param {unknown} raw
 * @returns {{ projectRoots: string, ownOrgs: string }}
 */
export function validateSettings(raw) {
  if (!isPlainObject(raw)) throw new Error('设置内容无效')
  for (const key of Object.keys(raw)) {
    if (!SETTING_KEYS.includes(key)) throw new Error(`不识别的设置项：${key}`)
  }
  const values = {}
  for (const key of SETTING_KEYS) {
    const value = raw[key] ?? ''
    if (typeof value !== 'string' || value.length > SETTING_MAX_LENGTH || value.includes('\0')) {
      throw new Error('设置内容无效')
    }
    values[key] = value.trim()
  }
  if (values.projectRoots) {
    const roots = splitProjectRoots(values.projectRoots)
    for (const root of roots) {
      if (!/^~(?=[\\/]|$)/u.test(root) && !isAbsolute(root)) {
        throw new Error(`项目目录请填写完整路径（或以 ~ 开头）：${root}`)
      }
    }
  }
  return values
}

/** @returns {Record<string, string>} Stored raw settings, or `{}` when never configured. */
export function readStoredSettings(dataDir = DATA) {
  const file = settingsFile(dataDir)
  try {
    if (lstatSync(file).isSymbolicLink()) throw new Error('技能地图设置文件不能是符号链接')
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return isPlainObject(parsed) ? parsed : {}
  } catch (error) {
    if (error?.code === 'ENOENT') return {}
    throw error
  }
}

/** Atomically replace `<dataDir>/settings.json`. */
export function writeSettings(dataDir, values) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 })
  const info = lstatSync(dataDir)
  if (info.isSymbolicLink() || !info.isDirectory()) throw new Error('技能地图数据目录必须是真实目录')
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
 * Adopt settings saved by the earlier `dsh-skill-map` plugin (`<pluginsRoot>/config.json`)
 * once on first launch, so existing machines keep their configured project roots and GitHub orgs.
 */
export function adoptPluginSettings({ pluginsRoot = PLUGINS_ROOT, dataDir = DATA } = {}) {
  if (existsSync(settingsFile(dataDir))) return
  let section
  try {
    const file = join(pluginsRoot, 'config.json')
    if (lstatSync(file).isSymbolicLink()) return
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    section = isPlainObject(parsed) ? parsed[CONFIG_ID] : undefined
  } catch {
    return
  }
  if (!isPlainObject(section)) return
  const values = Object.fromEntries(SETTING_KEYS.map((key) => [key, typeof section[key] === 'string' ? section[key].trim() : '']))
  writeSettings(dataDir, values)
}

export function presentSettings(stored = {}) {
  return {
    values: {
      projectRoots: typeof stored.projectRoots === 'string' && stored.projectRoots.trim() ? stored.projectRoots.trim() : SETTING_DEFAULTS.projectRoots,
      ownOrgs: typeof stored.ownOrgs === 'string' ? stored.ownOrgs.trim() : SETTING_DEFAULTS.ownOrgs,
    },
    defaults: { ...SETTING_DEFAULTS },
  }
}

export function readSettings(dataDir = DATA) {
  const stored = readStoredSettings(dataDir)
  const text = (key) => (typeof stored[key] === 'string' && stored[key].trim() ? stored[key] : SETTING_DEFAULTS[key])
  return {
    projectRoots: splitProjectRoots(text('projectRoots')).map(full).filter((root) => isAbsolute(root)),
    ownOrgs: text('ownOrgs').split(',').map((org) => org.trim().toLowerCase()).filter(Boolean),
  }
}
