/** Private Vora plugin transport for the local desktop Host. */
import { randomUUID } from 'node:crypto'
import { failure } from './state.mjs'

/**
 * Exchange the launch token entirely inside the owner process.
 * @param {object} ctx Running desktop Profile.
 * @returns {object} Loopback origin and a private cookie for this plugin request.
 */
export function pluginAccess(ctx) {
  const origin = ctx.webServer.getOrigin()
  if (!/^http:\/\/127\.0\.0\.1:[1-9]\d*$/.test(origin)) throw failure('access-denied')
  const url = new URL(ctx.connection.authenticatedUrl(origin + '/'))
  let cookie
  ctx.connection.authorizeIndex({ method: 'GET', url: url.pathname + url.search, headers: { host: url.host } }, {
    writeHead(status, headers) {
      if (status === 303) cookie = headers?.['set-cookie']?.split(';')[0]
    },
    end() {},
  })
  if (!cookie) throw failure('access-denied')
  return { origin, cookie }
}

/**
 * Invoke a fixed plugin route after the caller validates its operation and payload.
 * @param {object} ctx Running desktop Profile.
 * @param {string} operation Plugin route including the package prefix.
 * @param {object} payload Validated arguments for the plugin.
 * @param {AbortSignal} signal Lifetime of the request and window.
 * @param {number} timeoutMs Maximum wait for the plugin.
 * @param {object} options Request the plugin error envelope for domain-specific handling.
 * @returns {Promise<unknown>} Plugin value or the requested business result.
 */
export async function pluginRpc(ctx, operation, payload, signal, timeoutMs = 30000, { envelope = false } = {}) {
  const { origin, cookie } = pluginAccess(ctx)
  const method = operation.slice(operation.indexOf('/') + 1)
  const response = await fetch(origin + '/' + operation, {
    method: 'POST', headers: { origin, cookie, 'content-type': 'application/json' }, redirect: 'error',
    body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
  })
  if (!response.ok) throw failure('request-failed')
  const { result } = await response.json()
  if (envelope) return result
  if (result?.ok !== true) throw failure('request-failed')
  return result.value
}
