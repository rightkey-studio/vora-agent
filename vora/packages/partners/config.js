import { PLUGINS_ROOT } from './paths.js'
import { readAssistantRules } from './context.js'
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

export const CONFIG_FILE = join(PLUGINS_ROOT, 'config.json')
export const ASSISTANT_ROOT = resolve(PLUGINS_ROOT, 'assistant')
export const ASSISTANT_HOME = join(ASSISTANT_ROOT, 'home')

const CONFIG_ROOT = dirname(CONFIG_FILE)
const FAIL_CLOSED_SETTINGS = Object.freeze({
  enabled: false,
  thinkingSuggestions: false,
})

let cachedSignature
let cachedSettings = FAIL_CLOSED_SETTINGS

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function optionalRecord(parent, key) {
  const value = parent[key]
  if (value === undefined) return {}
  if (!isRecord(value)) throw new Error(`配置字段 ${key} 必须是对象`)
  return value
}

function configSignature() {
  try {
    const stat = lstatSync(CONFIG_FILE)
    return `${stat.dev}:${stat.ino}:${stat.mtimeMs}:${stat.size}:${stat.mode}`
  } catch (error) {
    if (error?.code === 'ENOENT') return 'missing'
    return `unavailable:${String(error?.code ?? error)}`
  }
}

function ensureOwnedPrivateDirectory(path) {
  try {
    mkdirSync(path, { mode: 0o700 })
  } catch (error) {
    if (error?.code !== 'EEXIST') throw error
  }

  let stat = lstatSync(path)
  if (stat.isSymbolicLink()) throw new Error(`Assistant 目录不能是符号链接：${path}`)
  if (!stat.isDirectory()) throw new Error(`Assistant 路径不是目录：${path}`)

  // Windows inherits the profile ACL and does not expose POSIX ownership or modes.
  if (process.platform === 'win32') return
  if (typeof process.getuid !== 'function') {
    throw new Error(`当前平台无法验证 Assistant 目录所有者：${path}`)
  }
  if (stat.uid !== process.getuid()) throw new Error(`Assistant 目录不属于当前用户：${path}`)

  if ((stat.mode & 0o7777) !== 0o700) {
    chmodSync(path, 0o700)
    stat = lstatSync(path)
    if (stat.isSymbolicLink() || !stat.isDirectory() || (stat.mode & 0o7777) !== 0o700) {
      throw new Error(`无法将 Assistant 目录权限设为 0700：${path}`)
    }
  }
}

export function readDshPluginsConfig() {
  try {
    const stat = lstatSync(CONFIG_FILE)
    if (stat.isSymbolicLink() || !stat.isFile()) throw new Error('DSH 插件配置必须是普通文件')
    const parsed = JSON.parse(readFileSync(CONFIG_FILE, 'utf8'))
    if (!isRecord(parsed)) throw new Error('DSH 插件配置根节点必须是对象')
    return parsed
  } catch (error) {
    if (error?.code === 'ENOENT') return {}
    throw error
  }
}

export function resolveAssistantSettings(config) {
  if (!isRecord(config)) throw new Error('DSH 插件配置根节点必须是对象')

  const assistant = optionalRecord(config, 'assistant')
  const values = Object.fromEntries(readAssistantRules().map(row => {
    const value = assistant[row.key]
    if (value !== undefined && (typeof value !== 'string' || value.trim().length > row.maxLength || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))) throw Error(`Assistant 配置字段 ${row.key} 必须是有效字符串，不能超过 ${row.maxLength} 字`)
    return [row.key, value?.trim() || row.text]
  }))
  const thinkingSuggestions = assistant.thinkingSuggestions ?? true
  if (typeof thinkingSuggestions !== 'boolean') throw Error('Assistant 配置字段 thinkingSuggestions 必须是布尔值')
  return Object.freeze({ enabled: true, ...values, thinkingSuggestions })
}

export function cachedAssistantSettings() {
  const signature = configSignature() + JSON.stringify(readAssistantRules())
  if (signature === cachedSignature) return cachedSettings

  cachedSignature = signature
  try {
    cachedSettings = resolveAssistantSettings(readDshPluginsConfig())
  } catch {
    cachedSettings = FAIL_CLOSED_SETTINGS
  }
  return cachedSettings
}

export function ensureAssistantHome() {
  for (const path of [CONFIG_ROOT, ASSISTANT_ROOT, ASSISTANT_HOME]) {
    ensureOwnedPrivateDirectory(path)
  }

  const home = realpathSync(ASSISTANT_HOME)
  if (home !== ASSISTANT_HOME) {
    throw new Error(`Assistant Home 解析到了非规范路径：${home}`)
  }
  return home
}
