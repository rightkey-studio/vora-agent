/** Vora Hub owns plugin discovery, configuration revisions, validation and secret omission. */
import { pluginAccess } from './plugin-rpc.mjs'
import { failure } from './state.mjs'

/**
 * @param {object} ctx Running desktop Profile.
 * @param {AbortSignal} signal Window and request lifetime.
 * @param {object} [body] Validated configuration update. Omit to read the inventory.
 * @returns {Promise<object>} Public plugin metadata and configuration.
 */
export async function hub(ctx, signal, body) {
  const { origin, cookie } = pluginAccess(ctx)
  const response = await fetch(origin + '/dsh-plugins/hub', {
    method: body ? 'POST' : 'GET', redirect: 'error',
    headers: { origin, cookie, 'content-type': 'application/json' },
    body: body && JSON.stringify(body), signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  })
  if (!response.ok) throw failure(response.status === 400 ? 'conflict' : 'request-failed')
  return response.json()
}
