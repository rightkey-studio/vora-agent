/** Host adapter for the built-in Vora Workbench App (direct in-process dispatch, zero Cordis/HTTP). */
import { createWorkbenchApp } from '../../../packages/app-workbench/index.mjs'
import { ApiError } from '../../../packages/client-api/index.mjs'
import { workbenchOperations } from '../../../packages/client-api/workbench.mjs'

function publicResult(result) {
  if (result?.ok === true && Object.hasOwn(result, 'value')) return { ok: true, value: result.value }
  const error = result?.error
  const details = error?.details
  if (result?.ok !== false || error?.code !== 'bad-request' ||
    typeof details?.domainCode !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(details.domainCode) ||
    typeof error.message !== 'string') throw new ApiError('request-failed')
  const safe = { domainCode: details.domainCode, issues: [] }
  if (details.field === 'key') safe.field = 'key'
  if (details.domainCode === 'conflict') {
    if (Number.isSafeInteger(details.actualVersion)) safe.actualVersion = details.actualVersion
    if (Number.isSafeInteger(details.actualRevision)) {
      safe.actualRevision = details.actualRevision
      safe.draft = details.draft ?? null
    }
  }
  return { ok: false, error: { code: 'bad-request', message: error.message.slice(0, 1024), details: safe } }
}

/**
 * Create the Host-side Workbench service backed directly by `@vora/app-workbench`.
 * @param {object} [options]
 * @param {string} [options.pluginsRoot] Optional override for `DSH_PLUGINS_HOME`.
 * @param {object | null} [options.capabilities] Engine-neutral Vora App capabilities.
 * @param {object} [options.app] Optional pre-created Workbench App instance (for tests).
 * @param {() => number} [options.now] Optional clock override (for tests).
 * @returns {Function & { request: Function, capture: object, capabilities: object, app: object, close: () => Promise<void> }}
 */
export function createWorkbench({ pluginsRoot, capabilities = null, app: providedApp, now } = {}) {
  const ownsApp = !providedApp
  const app = providedApp ?? createWorkbenchApp({ pluginsRoot, capabilities, now })
  async function request(operation, payload, signal) {
    if (!Object.hasOwn(workbenchOperations, operation)) throw new ApiError('unsupported-operation')
    if (!workbenchOperations[operation](payload)) throw new ApiError('invalid-argument')
    if (signal?.aborted) throw new ApiError('cancelled')
    const endpoint = operation.slice('workbench/'.length)
    const result = await app.dispatch(endpoint, payload, signal)
    if (signal?.aborted || result?.error?.code === 'aborted') throw new ApiError('cancelled')
    return publicResult(result)
  }
  request.request = request
  request.capture = app.capture
  request.capabilities = app.capabilities
  request.app = app
  request.close = ownsApp ? () => app.close() : async () => {}
  return request
}
