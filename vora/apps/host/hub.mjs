/** Vora Hub owns plugin discovery, configuration revisions, validation and secret omission. */
import { failure } from './state.mjs'

/**
 * @param {object} ctx Running desktop Profile.
 * @param {AbortSignal} signal Window and request lifetime.
 * @param {object} [body] Validated configuration update. Omit to read the inventory.
 * @returns {Promise<object>} Public plugin metadata and configuration.
 */
export async function hub(ctx, signal, body) {
  if (signal?.aborted) throw failure('cancelled')
  const service = ctx.get?.('voraHub')
  if (!service) throw failure('request-failed')
  if (!body) {
    try {
      return await service.list()
    } catch {
      throw failure('request-failed')
    }
  }
  try {
    return await service.saveConfig(body)
  } catch {
    throw failure('conflict')
  }
}
