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
 *   workbenchCapture?: { version: number, submit: (payload: object) => Promise<unknown> } | null,
 *   downloads?: string,
 *   reveal?: (path: string) => Promise<void>,
 *   capabilities?: ReturnType<typeof import('../app-capabilities.mjs').createAppCapabilities> | null,
 *   app?: ReturnType<typeof createContentApp>,
 * }} [options]
 * @returns {Function & { app: ReturnType<typeof createContentApp>, close: () => Promise<void> }}
 */
export function createContent({ pluginsRoot, nativeDir, workbenchCapture = null, downloads, reveal, capabilities = null, app: providedApp } = {}) {
  const ownsApp = !providedApp
  const app = providedApp ?? createContentApp({ pluginsRoot, nativeDir, workbenchCapture, downloads, reveal, capabilities })
  const media = createMediaStreams(app, 'content')
  async function request(operation, payload, signal = new AbortController().signal) {
    signal.throwIfAborted()
    if (!Object.hasOwn(contentOperations, operation) || !contentOperations[operation](payload)) throw failure('invalid-argument')
    if (operation.startsWith('content/media/')) return media(operation, payload, signal)
    const endpoint = operation.slice('content/'.length)
    if (endpoint === 'parse/export') {
      const records = await app.dispatch('parse/records', {}, signal)
      if (!records.ok) return records
      const byId = new Map(records.value.records.map(record => [record.id, record]))
      payload = { files: payload.files.map(file => {
        const variant = byId.get(file.id)?.media?.[file.media]?.variants?.[file.variant]
        if (!variant) throw failure('invalid-argument')
        return { ...file, name: variant.filename || '' }
      }) }
    }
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
