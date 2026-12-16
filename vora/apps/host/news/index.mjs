/** Use the running plugin's loopback authority, data and scheduler. */
import { newsOperations } from '../../../packages/client-api/news.mjs'
import { pluginRpc } from '../plugin-rpc.mjs'
import { failure } from '../state.mjs'

/**
 * @param {object} profile Authenticated local desktop Host.
 * @returns {Function} Validated news operations using the same domain as the Assistant tools.
 */
export function createNews({ ctx }) {
  return async (operation, payload, signal) => {
    if (!Object.hasOwn(newsOperations, operation)) throw failure('unsupported-operation')
    if (!newsOperations[operation](payload)) throw failure('invalid-argument')
    signal.throwIfAborted()
    const reply = await pluginRpc(ctx, operation, payload, signal, 30000, { envelope: true })
    if (reply?.ok === true) return reply.value
    const code = reply?.error?.details?.domainCode
    if (code === 'CONFLICT' || reply?.error?.message?.startsWith('配置已发生变化')) throw failure('conflict')
    if (code === 'INVALID_INPUT') throw failure('invalid-argument')
    throw failure('request-failed')
  }
}
