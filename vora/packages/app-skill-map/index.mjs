import {
  adoptPluginSettings,
  presentSettings,
  readStoredSettings,
  resolveDataDir,
  validateSettings,
  writeSettings,
} from './paths.js'
import { createRpcHandler } from './rpc.js'
import { SkillMap, SkillMapError } from './service.js'
import { createAssistantTools } from './tools.js'

export { SkillMap, SkillMapError } from './service.js'
export { createRpcHandler } from './rpc.js'
export { createAssistantTools } from './tools.js'

const OWNER = '技能地图'
const CAPABILITY = { id: 'skill-map', description: '查看这台电脑上装了哪些技能' }

/**
 * Start the built-in 技能地图 App: local skill scanner, marks/updates/trash store,
 * page operations, App-owned settings and read-only Agent tools.
 * Contains zero Cordis or DSH dependencies.
 * Data lives in `<pluginsRoot>/skill-map/` (marks, scan cache, updates, trash, settings).
 * @param {object} [options]
 * @param {string} [options.pluginsRoot] Shared plugins/app data root; defaults to `DSH_PLUGINS_HOME`.
 * @param {object | null} [options.capabilities] Engine-neutral Vora App capabilities (`provideCapabilities`).
 * @param {SkillMap} [options.skillMap] Pre-created service for tests.
 * @returns {{ dataDir: string, skillMap: SkillMap, dispatch: Function, capabilities: object, close: () => void }}
 */
export function createSkillMapApp({ pluginsRoot, capabilities = null, skillMap: providedMap } = {}) {
  const { pluginsRoot: root, dataDir } = resolveDataDir(pluginsRoot)
  adoptPluginSettings({ pluginsRoot: root, dataDir })
  const skillMap = providedMap ?? new SkillMap({ dataDir })

  const settings = {
    get: () => presentSettings(readStoredSettings(dataDir)),
    async update(raw) {
      let next
      try {
        next = validateSettings(raw)
      } catch (error) {
        throw new SkillMapError('bad-request', error.message)
      }
      const prev = readStoredSettings(dataDir)
      const rootsChanged = (prev.projectRoots ?? '') !== next.projectRoots
      writeSettings(dataDir, next)
      const map = rootsChanged ? await skillMap.scan() : await skillMap.map()
      return { ...presentSettings(next), map }
    },
  }

  const dispatch = createRpcHandler(skillMap, settings)
  const tools = createAssistantTools(skillMap)
  const withdrawCapabilities = typeof capabilities?.provideCapabilities === 'function'
    ? capabilities.provideCapabilities(OWNER, { ...CAPABILITY, tools })
    : null

  let closed = false
  return {
    dataDir,
    skillMap,
    dispatch,
    capabilities: { owner: OWNER, tools },
    close() {
      if (closed) return
      closed = true
      withdrawCapabilities?.()
      skillMap.close()
    },
  }
}
