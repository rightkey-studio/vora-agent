/** In-process Vora configuration & local-extension catalog (zero DSH-Hub plugin coupling). */
import { createHash, randomUUID } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { failure } from './state.mjs'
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

function buildPluginView(meta, pkgName, enabled, fiberPhase, raw) {
  const fields = meta.configSchema?.fields ?? []
  const config = {}
  const hasSecrets = {}
  for (const field of fields) {
    const val = raw[field.key]
    if (field.secret) {
      hasSecrets[field.key] = typeof val === 'string' && val.length > 0
      config[field.key] = ''
    } else {
      config[field.key] = val !== undefined ? val : field.default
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
    buildPluginView(partnersManifest.dsh.meta, '@vora/partners', true, 'active', doc.assistant ?? {}),
  ]
  const inv = ctx?.get?.('pluginInventory')
  if (inv?.list) {
    const { entries = [] } = await inv.list()
    for (const entry of entries) {
      if (!entry.moduleName?.startsWith('@dsh-plugins/')) continue
      if (entry.moduleName === '@dsh-plugins/vora-host') continue
      const pkgPath = entry.packagePath
      if (!pkgPath || !existsSync(pkgPath)) continue
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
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
  const fields = target.schema?.fields ?? []
  updateSection(file, target.id, body.revision, current => {
    const next = { ...current }
    for (const [key, value] of Object.entries(body.config ?? {})) {
      const field = fields.find(f => f.key === key)
      if (!field) continue
      if (field.secret && (value === '' || value === undefined || value === null)) continue
      next[key] = value
    }
    return next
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
