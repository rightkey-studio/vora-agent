import { PLUGINS_ROOT } from './paths.js'
// @dsh-plugins/dsh-hub —— 宿主半边。
//
// 「Vora」设置页的宿主支撑：发现 @dsh-plugins/* 包（经 DSH 自身插件清单
// pluginInventory + 各包 package.json 的 dsh.meta 声明），读写约定的共享配置
// ~/.dsh-plugins/config.json。写路由仅回环 + 同源；密钥永不下发浏览器，
// 空 key 不回写覆盖。各插件共享配置文件与声明式 Schema。
import { lstatSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import { createSettingsStore } from './settings.js'
import { registerUpdatesRoute } from './updates.js'
import { createPluginUpdater } from './plugin-updates.js'

export const name = 'dsh-hub'
export const inject = []

const CONFIG_DIR = PLUGINS_ROOT
const CONFIG_FILE = join(CONFIG_DIR, 'config.json')
const PACKAGE_PREFIX = '@dsh-plugins/'
const HUB_PLUGIN_ID = 'hub'

const requireResolve = createRequire(import.meta.url)
const settingsStore = createSettingsStore(CONFIG_FILE)

function readConfig() {
  let raw
  try {
    raw = readFileSync(CONFIG_FILE, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return {}
    throw new Error('cannot read ' + CONFIG_FILE + ': ' + (error?.message ?? error))
  }
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    throw new Error(CONFIG_FILE + ' is not valid JSON: ' + (error?.message ?? error))
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(CONFIG_FILE + ' does not hold a JSON object')
  }
  return parsed
}

// ---- 插件发现：DSH 自身的插件清单 + 各包 package.json 的 dsh.meta ----

// link: 安装时包的真实路径在仓库里，hub 自己的模块位置解析不到兄弟包；
// 逐 profile 的 node_modules 锚点兜底（file: 安装时第一条就命中）。
function resolvePluginPackageJson(moduleName, profileDir) {
  const spec = moduleName + '/package.json'
  if (profileDir) {
    try { return createRequire(join(profileDir, 'package.json')).resolve(spec) } catch {}
  }
  try {
    return requireResolve.resolve(spec)
  } catch {
    // 继续按锚点找。
  }
  return null
}

function contextDefaults(meta, rules) {
  const fields = meta.configSchema?.fields?.filter(field => field.contextRule) ?? []
  if (meta.contextSchemaVersion !== 1 || !Array.isArray(rules) || rules.length !== fields.length) throw Error('上下文声明版本或字段数量不一致，请构建并重新加载插件')
  for (const [index, rule] of rules.entries()) {
    const field = fields[index]
    if (!rule || rule.key !== field.contextRule || rule.type !== field.contextType || rule.slot !== field.contextSlot || rule.label !== field.label || rule.group !== field.group || rule.description !== field.description || rule.maxLength !== field.maxLength || rule.enabledBy !== field.contextEnabledBy || JSON.stringify(rule.visibleWhen) !== JSON.stringify(field.visibleWhen)) throw Error('上下文声明与设置字段不一致，请构建并重新加载插件')
    if (typeof rule.text !== 'string' || !rule.text.trim() || rule.text.length > field.maxLength || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(rule.text)) throw Error('上下文默认文本无效：' + rule.key)
  }
  for (const [index, field] of fields.entries()) field.default = rules[index].text
}

function describePlugin(entry, config, profileDir) {
  const moduleName = entry.moduleName
  const resolved = resolvePluginPackageJson(moduleName, profileDir)
  if (resolved === null) return null
  let pkg
  try {
    pkg = JSON.parse(readFileSync(resolved, 'utf8'))
  } catch {
    return null
  }
  const meta = pkg.dsh?.meta
  if (meta === null || typeof meta !== 'object' || typeof meta.id !== 'string' || meta.id === '') return null
  const id = meta.id
  if (!isManagedPlugin(id)) return null
  const section = typeof config[id] === 'object' && config[id] !== null ? config[id] : {}
  const schema = meta.configSchema
  let contextError = null
  if (schema?.fields && meta.contextRulesFile === 'prompts/rules.json') {
    try {
      const rules = JSON.parse(readFileSync(join(dirname(resolved), meta.contextRulesFile), 'utf8'))
      contextDefaults(meta, rules)
    } catch (error) { contextError = '无法加载上下文声明：' + error.message }
  }
  const configOut = {}
  if (schema !== null && typeof schema === 'object' && Array.isArray(schema.fields)) {
    for (const field of schema.fields) {
      if (field?.type === 'secret' || field?.key === 'apiKey') continue
      const value = publicConfigValue(field, section)
      if (value !== undefined) configOut[field.key] = value
    }
  }
  return {
    id,
    package: moduleName,
    name: typeof meta.name === 'string' && meta.name !== '' ? meta.name : id,
    layer: ['platform', 'foundation', 'interaction', 'control', 'product'].includes(meta.layer) ? meta.layer : 'other',
    stage: pluginStage(meta.stage),
    description: typeof meta.description === 'string' ? meta.description : '',
    version: typeof pkg.version === 'string' ? pkg.version : '',
    enabled: entry.enabled === true,
    revision: settingsStore.read(id).revision,
    contextRpc: typeof meta.contextRpc === 'string' ? meta.contextRpc : null,
    panel: settingsPanel(meta.settingsPanel),
    placement: settingsPlacement(meta.settingsPlacement),
    contextError,
    fiberPhase: entry.fiberPhase ?? null,
    schema: schema ?? null,
    hasKey: typeof section.apiKey === 'string' && section.apiKey !== '',
    hasSecrets: Object.fromEntries((schema?.fields ?? []).filter((field) => field?.type === 'secret').map((field) => [field.key, typeof section[field.key] === 'string' && section[field.key] !== ''])),
    config: configOut,
  }
}

// A plugin that renders its own settings beside the schema form declares it here and registers
// `dsh-plugins.panel` under its meta id; `group` places the panel inside that schema group.
function settingsPanel(declaration) {
  if (declaration === null || typeof declaration !== 'object' || Array.isArray(declaration)) return null
  return typeof declaration.group === 'string' && declaration.group !== '' ? { group: declaration.group } : {}
}

// Where Vora Agent's settings show a plugin: its card on the Plugins page by default, or the page the
// plugin's settings belong to. `hidden` keeps it out of settings altogether (the Vora connection, shelved plugins).
const SETTINGS_PLACEMENTS = new Set(['plugins', 'appearance', 'personalization', 'voice', 'hidden'])
const PLUGIN_STAGES = new Set(['beta'])

function settingsPlacement(declaration) {
  return SETTINGS_PLACEMENTS.has(declaration) ? declaration : 'plugins'
}

function pluginStage(declaration) {
  return PLUGIN_STAGES.has(declaration) ? declaration : null
}

function isManagedPlugin(id) {
  return id !== HUB_PLUGIN_ID
}

function publicConfigValue(field, section) {
  if (field.type === 'secret' || field.key === 'apiKey') return undefined
  const stored = section[field.key]
  if (stored === undefined) return field.default
  if (field.type === 'textarea') {
    if (typeof stored !== 'string') return field.default
    if (field.emptyUsesDefault === true && stored.trim() === '') return field.default
  }
  return stored
}

// DSH 0.1.2 起 pluginInventory.list() 是异步 Remote（0.1.1 为同步），
// 必须 await；快照里的条目 id 带 "include:" 前缀，模块名仍是 npm 包名。
async function discoverPlugins(ctx, config) {
  const inventory = ctx.get('pluginInventory')
  if (!inventory || typeof inventory.list !== 'function') return []
  const { entries } = await inventory.list()
  const rows = []
  for (const entry of entries ?? []) {
    if (typeof entry?.moduleName !== 'string' || !entry.moduleName.startsWith(PACKAGE_PREFIX)) continue
    const row = describePlugin(entry, config, ctx.get('profileContext')?.dir)
    if (row !== null) rows.push(row)
  }
  rows.sort((a, b) => a.id.localeCompare(b.id))
  return rows
}

// ---- 写路由安全围栏（与 modlens / dsh /api 同款：回环 Host + 同源） ----

function isLoopbackHost(hostname) {
  if (hostname === 'localhost' || hostname === '[::1]') return true
  const parts = hostname.split('.')
  return parts.length === 4 && parts[0] === '127' && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}

function isTrustedRequest(req) {
  const host = req.headers?.host
  if (typeof host !== 'string' || host === '') return false
  let hostUrl
  try {
    hostUrl = new URL('http://' + host)
  } catch {
    return false
  }
  if (!isLoopbackHost(hostUrl.hostname)) return false
  if (req.headers?.['sec-fetch-site'] === 'cross-site') return false
  const origin = req.headers?.origin
  if (origin === undefined) return true
  try {
    return new URL(origin).host === hostUrl.host
  } catch {
    return false
  }
}

// ---- 提交校验：按插件 dsh.meta.configSchema 白名单逐字段校验 ----

function applyConfigPatch(plugin, patch, config) {
  if (plugin.contextError) throw Error(plugin.contextError)
  const schema = plugin.schema
  if (schema === null || !Array.isArray(schema.fields)) throw new Error('plugin has no config schema')
  const section = { ...(typeof config[plugin.id] === 'object' && config[plugin.id] !== null ? config[plugin.id] : {}) }
  for (const field of schema.fields) {
    const key = field?.key
    if (typeof key !== 'string') continue
    const value = patch[key]
    if (value === undefined) continue
    if (field.type === 'secret') {
      // 空 key 不回写覆盖：浏览器从未拿到过密钥，提交空值必须意味着「不改动」。
      if (typeof value !== 'string') throw new Error(key + ' must be a string')
      const maximum = Number.isSafeInteger(field.maxLength) ? Math.min(20000, Math.max(1, field.maxLength)) : 500
      if (value.length > maximum) throw new Error(key + ' is too long')
      if (value.trim() !== '') section[key] = value
      continue
    }
    if (field.type === 'select') {
      const options = (field.options ?? []).map((option) => option?.value)
      if (!options.includes(value)) throw new Error(key + ' has an unknown value')
      section[key] = value
      continue
    }
    if (field.type === 'number') {
      if (!Number.isSafeInteger(value)) throw new Error(key + ' must be an integer')
      // Every number field declares its own range (checked across packages); none is assumed here.
      if (!Number.isSafeInteger(field.min) || !Number.isSafeInteger(field.max)) throw new Error(key + ' declares no range')
      if (value < field.min || value > field.max) throw new Error(key + ' out of range')
      if (Number.isSafeInteger(field.zeroOrMin) && value !== 0 && value < field.zeroOrMin) throw new Error(key + ' must be 0 or at least ' + field.zeroOrMin)
      section[key] = value
      continue
    }
    if (field.type === 'boolean') {
      if (typeof value !== 'boolean') throw new Error(key + ' must be a boolean')
      section[key] = value
      continue
    }
    if (field.type === 'textarea') {
      if (typeof value !== 'string') throw new Error(key + ' must be a string')
      if (field.contextRule && /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new Error(key + ' contains invalid control characters')
      const maxLength = Number.isSafeInteger(field.maxLength) ? field.maxLength : 20_000
      if (value.length > maxLength) throw new Error(key + ' is too long')
      if (field.jsonShape && value.trim()) {
        let parsed
        try { parsed = JSON.parse(value) } catch { throw new Error((field.label || key) + '不是有效 JSON') }
        if (field.jsonShape === 'array' ? !Array.isArray(parsed) : !parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error((field.label || key) + '需要 JSON ' + (field.jsonShape === 'array' ? '数组' : '对象'))
      }
      if (field.emptyUsesDefault === true && value.trim() === '') delete section[key]
      else section[key] = value
      continue
    }
    if (typeof value !== 'string') throw new Error(key + ' must be a string')
    if ([...value.trim()].length > (field.maxLength ?? 500)) throw new Error(key + ' is too long')
    if (typeof field.pattern === 'string' && !new RegExp(field.pattern).test(value.trim())) throw new Error(key + ' has an invalid format')
    section[key] = value.trim()
  }
  config[plugin.id] = section
}

function registerHubRoute(ctx) {
  ctx.webServer.register({
    name: 'dsh-hub',
    kind: 'exact',
    path: '/dsh-plugins/hub',
    handler: async (req, res) => {
      if (req.method === 'GET') {
        try {
          const config = readConfig()
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ plugins: await discoverPlugins(ctx, config) }))
        } catch (error) {
          res.writeHead(500, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ error: String(error?.message ?? error) }))
        }
        return
      }
      if (req.method !== 'POST') {
        res.writeHead(405).end()
        return
      }
      if (!isTrustedRequest(req)) {
        res.writeHead(403, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ error: 'forbidden: writes are loopback + same-origin only' }))
        return
      }
      try {
        const config = readConfig()
        const plugins = await discoverPlugins(ctx, config)
        // textarea 最多 20,000 个 UTF-16 code units；四字节 Unicode 加 JSON 外壳仍需留出余量。
        const body = JSON.parse(await readBody(req, 128 * 1024))
        if (body?.action === 'toggle') {
          if (typeof body.name !== 'string' || !body.name.startsWith(PACKAGE_PREFIX) || body.name === PACKAGE_PREFIX + 'dsh-hub' || typeof body.enabled !== 'boolean') throw Error('invalid plugin toggle')
          const manager = ctx.get('pluginManager')
          if (!manager) {
            res.writeHead(501, { 'content-type': 'application/json' })
            res.end(JSON.stringify({ error: 'official plugin management unavailable' }))
            return
          }
          const rows = (await manager.listPlugins()).filter(row => row.moduleName === body.name)
          if (rows.length !== 1) throw Error('plugin entry is missing or ambiguous')
          const result = await manager.setPluginEnabled(rows[0].entryId, body.enabled)
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ ok: true, management: result }))
          return
        }
        const plugin = plugins.find((row) => row.id === body?.plugin)
        if (!plugin) throw new Error('unknown plugin: ' + String(body?.plugin ?? ''))
        if (body?.action === 'save-config') {
          if (!plugin.enabled) throw new Error(plugin.id + ' is disabled; enable it first')
          settingsStore.update(plugin.id, body.revision, current => {
            const document = { [plugin.id]: current }
            applyConfigPatch(plugin, body.config ?? {}, document)
            return document[plugin.id]
          })
          Object.assign(config, readConfig())
        } else {
          throw new Error('unknown action: ' + String(body?.action ?? ''))
        }
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ ok: true, plugins: await discoverPlugins(ctx, config) }))
      } catch (error) {
        res.writeHead(400, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ error: String(error?.message ?? error) }))
      }
    },
  })
}

async function readBody(req, maxBytes) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > maxBytes) throw new Error('request body too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

async function listHubPlugins(ctx) {
  const config = readConfig()
  return { plugins: await discoverPlugins(ctx, config) }
}

async function saveHubConfig(ctx, body) {
  const config = readConfig()
  const plugins = await discoverPlugins(ctx, config)
  const plugin = plugins.find((row) => row.id === body?.plugin)
  if (!plugin) throw new Error('unknown plugin: ' + String(body?.plugin ?? ''))
  if (body?.action !== 'save-config') throw new Error('unknown action: ' + String(body?.action ?? ''))
  if (!plugin.enabled) throw new Error(plugin.id + ' is disabled; enable it first')
  settingsStore.update(plugin.id, body.revision, current => {
    const document = { [plugin.id]: current }
    applyConfigPatch(plugin, body.config ?? {}, document)
    return document[plugin.id]
  })
  Object.assign(config, readConfig())
  return { ok: true, plugins: await discoverPlugins(ctx, config) }
}

export function apply(ctx, config = {}) {
  ctx.provide('pluginSettings', settingsStore)
  ctx.provide('voraHub', {
    list: () => listHubPlugins(ctx),
    saveConfig: (body) => saveHubConfig(ctx, body),
  })
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (scope) => {
      try {
        registerHubRoute(scope)
      } catch (error) {
        console.error('[dsh-hub] hub route skipped: ' + error)
      }
      try {
        const updater = createPluginUpdater()
        registerUpdatesRoute(scope, { isTrustedRequest, readBody, updater })
        scope.effect(() => { updater.start(); return () => updater.stop() })
      } catch (error) {
        console.error('[dsh-hub] updates route skipped: ' + error)
      }
    })
  }
}

export const __test = { applyConfigPatch, discoverPlugins, isManagedPlugin, publicConfigValue, contextDefaults, settingsPanel, settingsPlacement, pluginStage }
