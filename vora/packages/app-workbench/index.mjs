import { WorkbenchCoordinator } from './coordinator.mjs'
import { ensureWorkbenchRoot, resolveWorkbenchPaths } from './model/location.js'
import { WorkbenchStore } from './model/store.js'
import { Workbench } from './model/workbench.js'
import { createRpcHandler, WorkbenchRpc } from './rpc.mjs'
import { createAssistantTools, ORGANIZER_SKILL_DIRECTORY } from './tools.mjs'

export { WorkbenchCoordinator, captureInput, failure } from './coordinator.mjs'
export { ensureWorkbenchRoot, resolveWorkbenchPaths } from './model/location.js'
export { WorkbenchStore } from './model/store.js'
export { Workbench } from './model/workbench.js'
export { WorkbenchError } from './model/validate.js'
export { createRpcHandler, WorkbenchRpc } from './rpc.mjs'
export { createAssistantTools, ORGANIZER_SKILL_DIRECTORY, TOOL_AUTHORITY_REQUIRED } from './tools.mjs'
export { resolvePluginsRoot } from './paths.mjs'
export {
  ADVICE_PROMPT_VERSION,
  MOTTO_PROMPT_VERSION,
  ModelUnavailableError,
  generateAdvice,
  generateMotto,
  resolveMainModel,
} from './overview-model.mjs'

/**
 * Start the built-in Vora Workbench App backed by `<pluginsRoot>/workbench/workbench.sqlite`.
 * Contains zero Cordis or DSH dependencies; engine-neutral model calls and tool/skill
 * registration flow through the injected `capabilities` interface.
 * @param {object} [options]
 * @param {string} [options.pluginsRoot] Optional override for `DSH_PLUGINS_HOME`.
 * @param {object | null} [options.capabilities] Engine-neutral Vora App capabilities
 *   (`{ provideCapabilities?, resolveMainModel?, completeMainText? }`).
 * @param {() => number} [options.now] Clock function for deterministic tests.
 * @returns {object} Running Workbench App instance with `dispatch`, `capture`, `capabilities`, and `close()`.
 */
export function createWorkbenchApp({ pluginsRoot, capabilities = null, now } = {}) {
  ensureWorkbenchRoot(pluginsRoot)
  const { db } = resolveWorkbenchPaths(pluginsRoot)
  const store = new WorkbenchStore(db, now ? { now } : undefined)
  const workbench = new Workbench(store, now ? { now } : undefined)
  const coordinator = new WorkbenchCoordinator(workbench, { capabilities })
  const rpc = new WorkbenchRpc(workbench, coordinator)
  const dispatch = createRpcHandler(rpc)
  const tools = createAssistantTools(workbench)
  const appCapabilities = { owner: '任务看板', id: 'workbench', description: '记录和安排待办、项目、周期与复盘', tools, skills: [ORGANIZER_SKILL_DIRECTORY] }
  const capture = Object.freeze({ version: 2, submit: (payload) => coordinator.capture(payload) })
  const withdrawCapabilities = typeof capabilities?.provideCapabilities === 'function'
    ? capabilities.provideCapabilities(appCapabilities.owner, appCapabilities)
    : null

  let closed = false
  return {
    dbPath: db,
    store,
    workbench,
    coordinator,
    rpc,
    dispatch,
    capture,
    capabilities: appCapabilities,
    async close() {
      if (closed) return
      closed = true
      try {
        withdrawCapabilities?.()
      } finally {
        try {
          await coordinator.close()
        } finally {
          store.close()
        }
      }
    },
  }
}
