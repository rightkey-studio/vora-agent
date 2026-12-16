/** Only the registered plugin owns the SQLite store, date boundaries, model calls and write attribution. */
import { pluginRpc } from '../plugin-rpc.mjs'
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
 * @param {object} host Current Vora Profile. The plugin owns persistence and teardown.
 * @returns {Function} Authorized UI calls only. Agent tools remain attached to the main conversation.
 */
export function createWorkbench({ ctx }) {
  return async function request(operation, payload, signal) {
    if (!Object.hasOwn(workbenchOperations, operation)) throw new ApiError('unsupported-operation')
    if (!workbenchOperations[operation](payload)) throw new ApiError('invalid-argument')
    if (signal.aborted) throw new ApiError('cancelled')
    const path = 'dsh-organizer/' + operation.slice('workbench/'.length)
    const result = await pluginRpc(ctx, path, payload, signal, 30000, { envelope: true })
    return publicResult(result)
  }
}
