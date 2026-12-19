/** Host adapter for the built-in 技能地图 App (direct in-process dispatch, zero Cordis/HTTP). */
import { createSkillMapApp } from '../../../packages/app-skill-map/index.mjs'
import { skillMapOperations } from '../../../packages/client-api/skill-map.mjs'
import { failure } from '../state.mjs'

/**
 * Create the Vora Host dispatcher for 技能地图 operations.
 * @param {{ pluginsRoot?: string, capabilities?: object | null, app?: ReturnType<typeof createSkillMapApp> }} [options]
 * @returns {Function & { app: ReturnType<typeof createSkillMapApp>, close: () => void }}
 */
export function createSkillMap({ pluginsRoot, capabilities = null, app: providedApp } = {}) {
  const ownsApp = !providedApp
  const app = providedApp ?? createSkillMapApp({ pluginsRoot, capabilities })
  async function request(operation, payload, signal = new AbortController().signal) {
    signal.throwIfAborted()
    if (!Object.hasOwn(skillMapOperations, operation) || !skillMapOperations[operation](payload)) throw failure('invalid-argument')
    const result = await app.dispatch(operation.slice('skill-map/'.length), payload, signal)
    if (signal.aborted || result.error?.code === 'aborted') throw failure('cancelled')
    if (result.ok) return result
    const { code, message, details } = result.error
    return { ok: false, error: { code, message, details: { issues: [], ...(details ?? {}) } } }
  }
  function close() {
    if (ownsApp) app.close()
  }
  return Object.assign(request, { app, close })
}
