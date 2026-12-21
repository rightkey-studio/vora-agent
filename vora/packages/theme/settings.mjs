/** Self-owned appearance settings store (`<pluginsRoot>/theme/settings.json`), zero DSH/Hub coupling. */
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CONFIG_SECTION, DEFAULT_APPEARANCE } from './appearance.js'

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const FIELDS = Object.keys(DEFAULT_APPEARANCE)

function revisionOf(config) {
  return createHash('sha256').update(JSON.stringify(config)).digest('hex').slice(0, 16)
}

function sanitize(raw) {
  const src = isRecord(raw) ? raw : {}
  const out = {}
  for (const key of FIELDS) {
    if (typeof src[key] === 'string' && src[key].trim()) out[key] = src[key].trim()
    else if (typeof src[key] === 'number' && Number.isFinite(src[key])) out[key] = src[key]
    else if (typeof src[key] === 'boolean') out[key] = src[key]
  }
  return out
}

export function createThemeSettingsStore(pluginsRoot) {
  const dir = join(pluginsRoot, 'theme')
  const file = join(dir, 'settings.json')

  function adoptLegacy() {
    if (existsSync(file)) return
    let section
    try {
      const legacy = join(pluginsRoot, 'config.json')
      if (lstatSync(legacy).isSymbolicLink()) return
      const parsed = JSON.parse(readFileSync(legacy, 'utf8'))
      section = isRecord(parsed) ? parsed[CONFIG_SECTION] : undefined
    } catch {
      return
    }
    if (!isRecord(section)) return
    saveRaw(sanitize(section))
  }

  function saveRaw(config) {
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    const stat = lstatSync(dir)
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw Object.assign(new Error('主题目录不能是符号链接'), { code: 'access-denied' })
    const tmp = `${file}.${randomBytes(6).toString('hex')}.tmp`
    writeFileSync(tmp, JSON.stringify(config, null, 2) + '\n', { mode: 0o600 })
    try {
      renameSync(tmp, file)
    } catch (error) {
      rmSync(tmp, { force: true })
      throw error
    }
  }

  function read() {
    adoptLegacy()
    let config = {}
    try {
      if (lstatSync(file).isSymbolicLink()) throw Object.assign(new Error('主题设置文件不能是符号链接'), { code: 'access-denied' })
      config = sanitize(JSON.parse(readFileSync(file, 'utf8')))
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error
    }
    return {
      id: 'theme',
      enabled: true,
      config: { ...DEFAULT_APPEARANCE, ...config },
      revision: revisionOf(config),
    }
  }

  function write({ config, revision }) {
    const current = read()
    if (revision !== undefined && revision !== current.revision) {
      throw Object.assign(new Error('外观设置已变更，请刷新后重试'), { code: 'conflict' })
    }
    const next = sanitize({ ...current.config, ...(isRecord(config) ? config : {}) })
    saveRaw(next)
    return {
      id: 'theme',
      enabled: true,
      config: { ...DEFAULT_APPEARANCE, ...next },
      revision: revisionOf(next),
    }
  }

  return { read, write }
}
