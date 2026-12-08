import { readFileSync, lstatSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { current } from './runtime.js'

export const ID = 'dsh-news'
export function rootPath() {
  const path = process.env.DSH_PLUGINS_HOME ?? join(homedir(), '.dsh-plugins')
  if (!isAbsolute(path) || !path.trim()) throw Error('DSH_PLUGINS_HOME 必须为绝对路径')
  return resolve(path)
}
export const settingsPath = () => join(rootPath(), 'config.json')
export function readSettings() {
  try {
    if (lstatSync(settingsPath()).isSymbolicLink()) throw Error('配置不能为符号链接')
    return JSON.parse(readFileSync(settingsPath(), 'utf8'))[ID] ?? {}
  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw error
  }
}
// The manifest's number fields are the single source of their defaults and ranges; the Hub checks input against the
// same declaration, so a value the settings page accepts is never rejected here.
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const NUMBER_FIELDS = manifest.dsh.meta.configSchema.fields.filter(field => field.type === 'number')
export const DEFAULTS = Object.freeze({
  collectEnabled: true,
  modelCallsEnabled: true,
  modelMode: 'main',
  ...Object.fromEntries(NUMBER_FIELDS.map(field => [field.key, field.default])),
})
export function effectiveSettings(values = readSettings()) {
  const settings = { ...DEFAULTS, ...values }
  if (!['main', 'registered', 'custom'].includes(settings.modelMode)) throw Error('模型配置模式无效')
  for (const { key, min, max } of NUMBER_FIELDS) {
    if (!Number.isSafeInteger(settings[key]) || settings[key] < min || settings[key] > max)
      throw Error(`${key} 超出有效范围`)
  }
  for (const key of ['collectEnabled', 'modelCallsEnabled'])
    if (typeof settings[key] !== 'boolean') throw Error(`${key} 必须为布尔值`)
  settings.stageModels =
    typeof settings.stageModels === 'string'
      ? JSON.parse(settings.stageModels || '{}')
      : (settings.stageModels ?? {})
  if (
    !settings.stageModels ||
    Array.isArray(settings.stageModels) ||
    typeof settings.stageModels !== 'object'
  )
    throw Error('阶段模型必须为 JSON 对象')
  for (const [stage, route] of Object.entries(settings.stageModels)) {
    if (
      ![
        'prefilter',
        'score',
        'understand',
        'summarize',
        'structure',
        'group',
        'groupReview',
        'digest',
        'report',
        'translate',
      ].includes(stage) ||
      !route ||
      typeof route.provider !== 'string' ||
      typeof route.model !== 'string' ||
      !route.provider.trim() ||
      !route.model.trim() ||
      Object.keys(route).some((key) => !['provider', 'model', 'reasoningEffort'].includes(key)) ||
      (route.reasoningEffort !== undefined && typeof route.reasoningEffort !== 'string')
    )
      throw Error('阶段模型需要有效阶段和 provider、model')
  }
  return settings
}
const credentials = {
  SOCIALDATA_API_KEY: 'socialdataKey',
  DAJIALA_KEY: 'dajialaKey',
  JINA_API_KEY: 'jinaKey',
  GITHUB_TOKEN: 'githubToken',
  EMBEDDING_API_KEY: 'embeddingKey',
  EMBEDDING_BASE_URL: 'embeddingBaseUrl',
  EMBEDDING_MODEL: 'embeddingModel',
}
export function credential(_group, key) {
  return current().settings[credentials[key] ?? key] || undefined
}
export const config = {
  get modelCallsEnabled() {
    return current().settings.modelCallsEnabled
  },
  get egressProxyUrl() {
    return (
      current().settings.egressProxyUrl ||
      process.env.HTTPS_PROXY ||
      process.env.https_proxy ||
      process.env.HTTP_PROXY ||
      process.env.http_proxy ||
      undefined
    )
  },
  allowPrivateNetworkFetch: false,
}
export function safeError(error, settings = {}) {
  let message = String(error?.message ?? error).slice(0, 2000)
  for (const [key, value] of Object.entries(settings))
    if (/key|token|secret/i.test(key) && typeof value === 'string' && value)
      message = message.split(value).join('[已隐藏]')
  return message.replace(/([?&](?:key|token|secret|api_key)=)[^&\s]+/gi, '$1[已隐藏]')
}
