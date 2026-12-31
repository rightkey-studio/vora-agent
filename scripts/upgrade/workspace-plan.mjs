import { readFile, realpath, lstat } from 'node:fs/promises'
import { isAbsolute, join, sep } from 'node:path'
const inside = (root, path) => path === root || path.startsWith(root + sep)
const exact = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(key => keys.includes(key))
async function optional(path) { try { return JSON.parse(await readFile(path, 'utf8')) } catch (error) { if (error.code === 'ENOENT') return null; throw error } }
export async function planWorkspaces(sourceDsh, sourcePlugins, options) {
  const registry = await optional(join(sourceDsh, 'storages/workspace.json'))
  const pins = await optional(join(sourcePlugins, 'assistant/pins.json'))
  if (!registry) {
    if (pins?.workspaceIds?.length) throw Error('Pins reference a missing workspace registry')
    return null
  }
  if (!exact(registry, ['unit', 'global', 'tables']) || registry.unit?.name !== 'workspace' || registry.unit.version !== 2
    || !exact(registry.global, ['initialized', 'workspaceIds', 'archivedSessionIds']) || registry.global.initialized !== true
    || !Array.isArray(registry.global.workspaceIds) || !Array.isArray(registry.global.archivedSessionIds)
    || !exact(registry.tables, ['workspaces']) || !exact(registry.tables.workspaces, registry.global.workspaceIds)) throw Error('Workspace registry needs explicit schema review')
  const ids = registry.global.workspaceIds
  if (new Set(ids).size !== ids.length || ids.some(id => typeof id !== 'string' || !registry.tables.workspaces[id])) throw Error('Workspace identity conflict')
  if (ids.length && (!options || !exact(options, ['paths', 'isolatedRoot', 'restoreOriginalPaths']))) throw Error('Workspace path mappings are required')
  const root = options?.isolatedRoot ? await realpath(options.isolatedRoot) : null
  if (ids.length && !root && options.restoreOriginalPaths !== true) throw Error('An isolated workspace root is required')
  const rows = {}, paths = new Set()
  let archivedSessionReferences = registry.global.archivedSessionIds.length
  for (const id of ids) {
    const old = registry.tables.workspaces[id]
    if (!exact(old, ['path', 'title', 'sessionIds', 'createdAt', 'updatedAt']) || typeof old.path !== 'string' || !isAbsolute(old.path) || !Array.isArray(old.sessionIds)) throw Error('Unknown workspace record')
    const mapped = options.paths?.[old.path]
    if (!mapped || !isAbsolute(mapped) || (await lstat(mapped)).isSymbolicLink()) throw Error('Every workspace needs an explicit real directory')
    const path = await realpath(mapped)
    if (!(await lstat(path)).isDirectory() || paths.has(path)) throw Error('Workspace path missing or duplicated')
    if (root ? !inside(root, path) : path !== old.path) throw Error('Workspace path escaped its declared isolation')
    paths.add(path); archivedSessionReferences += old.sessionIds.length
    rows[id] = { ...old, path, sessionIds: [] }
  }
  if (pins && (!exact(pins, ['version', 'workspaceIds']) || pins.version !== 1 || !Array.isArray(pins.workspaceIds) || new Set(pins.workspaceIds).size !== pins.workspaceIds.length || pins.workspaceIds.some(id => !ids.includes(id)))) throw Error('Pins contain unknown workspace references')
  return { registry: { unit: registry.unit, global: { initialized: true, workspaceIds: ids, archivedSessionIds: [] }, tables: { workspaces: rows } }, pins, archivedSessionReferences, mode: root ? 'isolated' : 'restored-original-paths' }
}
