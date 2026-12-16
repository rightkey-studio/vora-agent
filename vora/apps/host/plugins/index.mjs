/** Local extensions use the approved package snapshot. Only DSH's plugin manager changes active layers. */
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { hub } from '../hub.mjs'
import { failure } from '../state.mjs'
import { pluginRpc } from '../plugin-rpc.mjs'
import { pluginOperations } from '../../../packages/client-api/plugins.mjs'

const optional = new Set(['dsh-call', 'dsh-content', 'dsh-news', 'dsh-workbench'].map(id => '@dsh-plugins/' + id))
const read = file => JSON.parse(readFileSync(file, 'utf8'))
const requireChange = change => {
  if (!['applied', 'restart-required'].includes(change.application)) throw failure('request-failed')
  return change.application === 'restart-required'
}
function write(file, profile) {
  const tmp = file + '.' + randomUUID()
  try {
    writeFileSync(tmp, JSON.stringify(profile, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
    renameSync(tmp, file)
  } finally { rmSync(tmp, { force: true }) }
}

/**
 * @param {object} host Running independent Host and user profile.
 * @returns {Function} Local plugin requests. The child holds the exclusive lock for this home.
 */
export function createPlugins({ ctx, home, runtime }) {
  const dir = join(home, 'profiles/vora-desktop')
  const file = join(dir, 'package.json')
  const manifest = read(join(runtime, 'profile/package.json'))
  const policy = () => import(pathToFileURL(join(runtime, 'extension-policy.mjs')))
  let busy = false
  const manager = () => ctx.get('pluginManager')
  const inventory = async () => (await ctx.get('pluginInventory').list()).entries
  const selected = (profile, name) => profile.dsh.profile.bundles.includes(name)

  async function catalog(signal) {
    const [{ plugins }, entries, rows] = await Promise.all([hub(ctx, signal), inventory(), manager().listPlugins()])
    const profile = read(file)
    const extensions = (profile.voraApproved ?? []).map(({ name, version, state }) => ({
      name, version, issue: ['activation-failed','startup-interrupted'].includes(state) ? state : null, enabled: selected(profile, name),
      active: entries.some(row => row.moduleName === name && row.fiberPhase === 'active'),
    }))
    const builtins = entries.filter(row => row.moduleName.startsWith('@deepseek-ai/'))
      .map(row => ({ name: row.moduleName.split('/')[1], enabled: row.enabled, active: row.fiberPhase === 'active' }))
    return {
      plugins: plugins.map(plugin => {
        const installed = extensions.find(row => row.name === plugin.package)
        const entry = rows.find(row => row.moduleName === plugin.package)
        return { ...plugin, manageable: optional.has(plugin.package) || Boolean(installed),
          active: plugin.fiberPhase === 'active', enabled: installed?.enabled ?? entry?.enabled ?? plugin.enabled }
      }),
      extensions, builtins,
    }
  }

  async function install(payload, signal) {
    const { snapshot, verifiedLayers } = await policy()
    verifiedLayers(dir, manifest)
    const { files, approval } = snapshot(payload.path, manifest)
    const { name, version, digest } = approval
    if (digest !== payload.digest) throw failure('conflict')
    const profile = read(file)
    const target = join(dir, 'node_modules', name)
    const approved = profile.voraApproved ?? []
    if (existsSync(target) || approved.some(row => row.id === approval.id) ||
        (await manager().listPlugins()).some(row => row.moduleName === name || row.patchId === name.split('/')[1])) throw failure('conflict')
    signal.throwIfAborted()
    const staging = join(dir, 'install-' + randomUUID())
    try {
      for (const [path, data] of files) {
        const dest = join(staging, path)
        mkdirSync(dirname(dest), { recursive: true, mode: 0o700 })
        writeFileSync(dest, data, { flag: 'wx', mode: 0o600 })
      }
      if (snapshot(staging, manifest).approval.digest !== digest) throw failure('conflict')
      mkdirSync(dirname(target), { recursive: true, mode: 0o700 })
      renameSync(staging, target)
      try {
        write(file, { ...profile, dependencies: { ...profile.dependencies, [name]: version }, voraApproved: [...approved, { ...approval, state: 'pending' }] })
        const restart = requireChange(await manager().setBundleEnabled(name, true))
        verifiedLayers(dir, manifest)
        return { name, restart }
      } catch (error) {
        write(file, profile)
        rmSync(target, { recursive: true, force: true })
        throw error
      }
    } finally { rmSync(staging, { recursive: true, force: true }) }
  }

  async function change(operation, { name, enabled }) {
    const { verifiedLayers } = await policy()
    verifiedLayers(dir, manifest)
    const profile = read(file)
    const extension = profile.voraApproved?.find(row => row.name === name)
    if (operation === 'plugins/remove') {
      if (!extension) throw failure('access-denied')
      if (selected(profile, name) || (await inventory()).some(row => row.moduleName === name && row.fiberPhase === 'active')) throw failure('conflict')
      const next = structuredClone(profile)
      next.voraApproved = next.voraApproved.filter(row => row.name !== name)
      delete next.dependencies[name]
      const target = join(dir, 'node_modules', name)
      const removed = join(dir, 'removed-' + randomUUID())
      renameSync(target, removed)
      try { write(file, next) } catch (error) { renameSync(removed, target); throw error }
      rmSync(removed, { recursive: true, force: true })
      return { name, restart: false }
    }
    if (extension) {
      try {
        if (enabled && !selected(profile, name)) {
          const next = structuredClone(profile)
          next.voraApproved.find(row => row.name === name).state = 'pending'
          write(file, next)
        }
        const restart = requireChange(await manager().setBundleEnabled(name, enabled))
        verifiedLayers(dir, manifest)
        return { name, restart }
      } catch (error) { write(file, profile); throw error }
    }
    if (!optional.has(name)) throw failure('access-denied')
    const rows = (await manager().listPlugins()).filter(row => row.moduleName === name)
    if (rows.length !== 1) throw failure('not-found')
    return { name, restart: requireChange(await manager().setPluginEnabled(rows[0].entryId, enabled)) }
  }

  return async function request(operation, payload, signal) {
    if (!Object.hasOwn(pluginOperations, operation)) throw failure('unsupported-operation')
    if (!pluginOperations[operation](payload)) throw failure('invalid-argument')
    if (signal.aborted) throw failure('cancelled')
    if (operation === 'plugins/context') return pluginRpc(ctx, payload.channel.slice(1) + '/' + payload.method, payload.payload, signal)
    if (operation === 'plugins/catalog') return catalog(signal)
    if (operation === 'plugins/inspect') {
      const { snapshot } = await policy()
      try { return { compatible: true, ...snapshot(payload.path, manifest).approval } }
      catch (error) { return { compatible: false, reason: error.reason ?? 'manifest' } }
    }
    if (busy) throw failure('conflict')
    busy = true
    try {
      if (operation === 'plugins/config') {
        const { plugins } = await hub(ctx, signal)
        const plugin = plugins.find(row => row.id === payload.plugin)
        if (!plugin?.enabled || plugin.placement !== 'plugins' || !Object.keys(payload.config).every(key => plugin.schema?.fields?.some(field => field.key === key))) throw failure('invalid-argument')
        return await hub(ctx, signal, { action: 'save-config', ...payload })
      }
      if (operation === 'plugins/install') return await install(payload, signal)
      return await change(operation, payload)
    } finally { busy = false }
  }
}
