/** Vora built-in Content App host adapter and in-process media streaming. */
import { createContentApp } from '../../../packages/app-content/index.mjs'
import { contentOperations } from '../../../packages/client-api/content.mjs'
import { failure } from '../state.mjs'
import { createMediaStreams } from '../media.mjs'

/**
 * Create the Vora Host dispatcher for built-in Content operations.
 * @param {{
 *   pluginsRoot?: string,
 *   nativeDir?: string,
 *   desktop?: (operation: string, payload: object) => Promise<unknown>,
 *   downloads?: string,
 *   reveal?: (paths: string[]) => Promise<void>,
 *   capabilities?: ReturnType<typeof import('../app-capabilities.mjs').createAppCapabilities> | null,
 *   app?: ReturnType<typeof createContentApp>,
 * }} [options]
 * @returns {Function & { app: ReturnType<typeof createContentApp>, close: () => Promise<void> }}
 */
export function createContent({ pluginsRoot, nativeDir, desktop, downloads, reveal, capabilities = null, app: providedApp } = {}) {
  const ownsApp = !providedApp
  const app = providedApp ?? createContentApp({ pluginsRoot, nativeDir, desktop, downloads, reveal, capabilities })
  const media = createMediaStreams(app, 'content')
  async function request(operation, payload, signal = new AbortController().signal) {
    signal.throwIfAborted()
    if (!Object.hasOwn(contentOperations, operation) || !contentOperations[operation](payload)) throw failure('invalid-argument')
    if (operation.startsWith('content/media/')) return media(operation, payload, signal)
    const endpoint = operation.slice('content/'.length)
    const result = await app.dispatch(endpoint, payload, signal)
    if (result.ok) return result
    const { code, message, details } = result.error
    return { ok: false, error: { code, message, details: {
      domainCode: details?.domainCode ?? code,
      ...(details?.status ? { status: details.status } : {}),
    } } }
  }
  async function close() {
    media.closeAll()
    if (ownsApp) await app.close()
  }
  return Object.assign(request, { app, close })
}
