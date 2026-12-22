/** In-process Vora configuration & local-extension catalog (zero DSH-Hub plugin coupling). */
import { createHash, randomUUID } from 'node:crypto'
import { closeSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { applyConfigPatch } from '../../packages/dsh-hub/dsh/config-patch.js'
import { failure } from './state.mjs'
import { readAssistantRules } from '../../packages/partners/context.js'
import partnersManifest from '../../packages/partners/package.json' with { type: 'json' }

const digest = value => createHash('sha256').update(JSON.stringify(value ?? {})).digest('hex')

function resolveConfigFile() {
  const root = resolve(process.env.DSH_PLUGINS_HOME ?? join(homedir(), '.dsh-plugins'))
  return join(root, 'config.json')
}

function readDocument(file) {
  try {
    if (lstatSync(file).isSymbolicLink()) throw Error('配置文件不能是符号链接')
    const value = JSON.parse(readFileSync(file, 'utf8'))
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('配置格式无效')
    return value
  } catch (error) {
    if (error?.code === 'ENOENT') return {}
    throw error
  }
}

function updateSection(file, section, revision, change) {
  if (!/^[a-z][a-z0-9-]*$/.test(section)) throw Error('配置分区无效')
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const lock = file + '.lock'
  const temporary = file + '.' + randomUUID() + '.tmp'
  let handle
  try { handle = openSync(lock, 'wx', 0o600) } catch (error) {
    if (error.code !== 'EEXIST') throw error
    let owner
    try { owner = JSON.parse(readFileSync(lock, 'utf8')).pid } catch { throw Error('配置写锁需要检查') }
    if (!Number.isInteger(owner) || owner < 1) throw Error('配置写锁无效')
    try { process.kill(owner, 0); throw Error('其他进程正在保存配置') } catch (probe) { if (probe.code !== 'ESRCH') throw probe }
    unlinkSync(lock)
    handle = openSync(lock, 'wx', 0o600)
  }
  try {
    writeFileSync(handle, JSON.stringify({ pid: process.pid }))
    const all = readDocument(file)
    const current = all[section] ?? {}
    if (revision !== undefined && digest(current) !== revision) throw Error('conflict')
    const next = change(structuredClone(current))
    all[section] = next
    const out = openSync(temporary, 'wx', 0o600)
    try { writeFileSync(out, JSON.stringify(all, null, 2) + '\n'); fsyncSync(out) } finally { closeSync(out) }
    renameSync(temporary, file)
  } finally {
    closeSync(handle)
    try { unlinkSync(temporary) } catch {}
    try { unlinkSync(lock) } catch {}
  }
}

/** The rule fields declare no default of their own; the shipped text lives in the partners rules file. */
function partnersMeta() {
  const meta = partnersManifest.dsh.meta
  const shipped = new Map(readAssistantRules().map(rule => [rule.key, rule.text]))
  const fields = meta.configSchema.fields.map(field => field.contextRule ? { ...field, default: shipped.get(field.contextRule) } : field)
  return { ...meta, configSchema: { ...meta.configSchema, fields } }
}

function buildPluginView(meta, pkgName, enabled, fiberPhase, raw) {
  const fields = meta.configSchema?.fields ?? []
  const config = {}
  const hasSecrets = {}
  for (const field of fields) {
    const val = raw[field.key]
    if (field.type === 'secret' || field.key === 'apiKey') {
      hasSecrets[field.key] = typeof val === 'string' && val.length > 0
      config[field.key] = ''
    } else {
      const blank = field.emptyUsesDefault === true && typeof val === 'string' && !val.trim()
      config[field.key] = val === undefined || blank ? field.default : val
    }
  }
  const hasKey = Object.values(hasSecrets).some(Boolean)
  return {
    id: meta.id,
    name: meta.name ?? meta.id,
    package: pkgName,
    description: meta.description ?? '',
    enabled,
    fiberPhase,
    layer: meta.layer ?? 'extension',
    placement: meta.settingsPlacement ?? 'plugins',
    contextRpc: meta.contextRpc,
    schema: meta.configSchema,
    config,
    hasSecrets,
    hasKey,
    revision: digest(raw),
  }
}

async function listLocal(ctx) {
  const file = resolveConfigFile()
  const doc = readDocument(file)
  const plugins = [
    buildPluginView(partnersMeta(), '@vora/partners', true, 'active', doc.assistant ?? {}),
  ]
  const inv = ctx?.get?.('pluginInventory')
  const profileDir = ctx?.get?.('profileContext')?.dir
  if (inv?.list && profileDir) {
    const installed = createRequire(join(profileDir, 'package.json'))
    const { entries = [] } = await inv.list()
    for (const entry of entries) {
      if (!entry.moduleName?.startsWith('@dsh-plugins/')) continue
      if (entry.moduleName === '@dsh-plugins/vora-host') continue
      try {
        const pkg = JSON.parse(readFileSync(installed.resolve(entry.moduleName + '/package.json'), 'utf8'))
        const meta = pkg.dsh?.meta
        if (!meta?.id) continue
        plugins.push(buildPluginView(meta, entry.moduleName, Boolean(entry.enabled), entry.fiberPhase ?? null, doc[meta.id] ?? {}))
      } catch {}
    }
  }
  return { plugins }
}

async function saveLocal(ctx, body) {
  const file = resolveConfigFile()
  const { plugins } = await listLocal(ctx)
  const target = plugins.find(row => row.id === body.plugin)
  if (!target) throw Error('unknown plugin')
  updateSection(file, target.id, body.revision, current => {
    const next = { [target.id]: current }
    applyConfigPatch(target, body.config ?? {}, next)
    return next[target.id]
  })
  return listLocal(ctx)
}

/**
 * @param {object} ctx Running desktop Profile.
 * @param {AbortSignal} signal Window and request lifetime.
 * @param {object} [body] Validated configuration update. Omit to read the inventory.
 * @returns {Promise<object>} Public plugin metadata and configuration.
 */
export async function hub(ctx, signal, body) {
  if (signal?.aborted) throw failure('cancelled')
  const service = ctx?.get?.('voraHub')
  if (service) {
    if (!body) {
      try { return await service.list() } catch { throw failure('request-failed') }
    }
    try { return await service.saveConfig(body) } catch { throw failure('conflict') }
  }
  if (!body) {
    try { return await listLocal(ctx) } catch { throw failure('request-failed') }
  }
  try { return await saveLocal(ctx, body) } catch { throw failure('conflict') }
}
