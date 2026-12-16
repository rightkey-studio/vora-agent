// Where the map reads skills from and keeps its own data. Every location comes
// from the environment the Host runs in, so checks can point it at a scratch home.
import { lstatSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'

export const CONFIG_ID = 'dsh-skill-map'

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

// The settings the Hub edits (package.json configSchema); empty values fall back to the declared defaults.
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const DEFAULTS = Object.fromEntries(manifest.dsh.meta.configSchema.fields.map((field) => [field.key, field.default]))

export function readSettings() {
  let stored = {}
  const file = join(PLUGINS_ROOT, 'config.json')
  try {
    if (lstatSync(file).isSymbolicLink()) throw new Error('插件配置文件不能是符号链接')
    stored = JSON.parse(readFileSync(file, 'utf8'))[CONFIG_ID] ?? {}
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const text = (key) => (typeof stored[key] === 'string' && stored[key].trim() ? stored[key] : DEFAULTS[key])
  return {
    projectRoots: splitProjectRoots(text('projectRoots')).map(full).filter((root) => isAbsolute(root)),
    ownOrgs: text('ownOrgs').split(',').map((org) => org.trim().toLowerCase()).filter(Boolean),
  }
}
