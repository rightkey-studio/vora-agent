/** Host adapter for the built-in 本地生成 App (direct in-process dispatch, zero Cordis/HTTP). */
import { createWinAigcApp } from '../../../packages/app-win-aigc/index.mjs'
import { winAigcOperations } from '../../../packages/client-api/win-aigc.mjs'
import { createMediaStreams } from '../media.mjs'
import { failure } from '../state.mjs'

/**
 * Create the Vora Host dispatcher for 本地生成 operations.
 * @param {{ pluginsRoot?: string, capabilities?: object | null, app?: ReturnType<typeof createWinAigcApp> }} options
 * @returns {Function & { app: ReturnType<typeof createWinAigcApp>, close: () => Promise<void> }}
 */
export function createWinAigc({ pluginsRoot, capabilities = null, app: providedApp } = {}) {
  const ownsApp = !providedApp
  const app = providedApp ?? createWinAigcApp({ pluginsRoot, capabilities })
  const media = createMediaStreams(app, 'win-aigc')
  async function request(operation, payload, signal = new AbortController().signal) {
    signal.throwIfAborted()
    if (!Object.hasOwn(winAigcOperations, operation) || !winAigcOperations[operation](payload)) throw failure('invalid-argument')
    if (operation.startsWith('win-aigc/media/')) return media(operation, payload, signal)
    const result = await app.dispatch(operation.slice('win-aigc/'.length), payload, signal)
    if (signal.aborted || result.error?.code === 'aborted') throw failure('cancelled')
    if (result.ok) return result
    const { code, message, details } = result.error
    return { ok: false, error: { code, message, details: {
      domainCode: details?.domainCode ?? code,
      issues: [],
      ...(typeof details?.field === 'string' ? { field: details.field } : {}),
    } } }
  }
  async function close() {
    media.closeAll()
    if (ownsApp) await app.close()
  }
  return Object.assign(request, { app, close })
}
