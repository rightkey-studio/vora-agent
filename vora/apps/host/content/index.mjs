/** Vora built-in Content App host adapter and in-process media streaming. */
import { randomBytes } from 'node:crypto'
import { createContentApp } from '../../../packages/app-content/index.mjs'
import { contentOperations } from '../../../packages/client-api/content.mjs'
import { failure } from '../state.mjs'

const mediaType = /^(?:image\/(?:png|jpeg|gif|webp|avif|bmp)|video\/(?:mp4|webm|quicktime|x-m4v)|audio\/(?:mp4|mpeg|ogg)|application\/octet-stream)(?:;|$)/iu

function mediaService(app) {
  const streams = new Map()
  function close(id) {
    const stream = streams.get(id)
    if (!stream) return
    streams.delete(id)
    clearTimeout(stream.timer)
    stream.controller.abort()
    stream.cancel?.()
    void stream.reader.cancel().catch(() => {})
  }
  function closeAll() {
    for (const id of [...streams.keys()]) close(id)
  }
  function arm(id, stream) {
    clearTimeout(stream.timer)
    stream.timer = setTimeout(() => close(id), 30000).unref()
  }
  async function open({ path, range }, signal) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 30000).unref()
    let response
    try {
      response = await app.openMedia(path, {
        range,
        signal: AbortSignal.any([controller.signal, signal]),
      })
    } finally {
      clearTimeout(timeout)
    }
    const headers = {}
    if (response.headers) {
      for (const key of ['content-length', 'content-range', 'accept-ranges', 'content-type']) {
        if (response.headers[key] !== undefined) headers[key] = String(response.headers[key])
      }
    }
    if (![200, 206].includes(response.status) || !mediaType.test(headers['content-type'] ?? '') || !response.body) {
      controller.abort()
      response.cancel?.()
      await response.body?.cancel?.().catch(() => {})
      return { status: [403, 404, 416].includes(response.status) ? response.status : 502 }
    }
    const streamId = randomBytes(16).toString('hex')
    const stream = { controller, reader: response.body.getReader(), cancel: response.cancel }
    streams.set(streamId, stream)
    arm(streamId, stream)
    return { status: response.status, headers, streamId }
  }
  async function handle(operation, payload, signal) {
    if (operation === 'content/media/open') return open(payload, signal)
    const { streamId } = payload
    if (operation === 'content/media/close') {
      close(streamId)
      return {}
    }
    const stream = streams.get(streamId)
    if (!stream || stream.busy) throw failure('access-denied')
    stream.busy = true
    const abort = () => close(streamId)
    signal.addEventListener('abort', abort, { once: true })
    try {
      arm(streamId, stream)
      const { done, value } = await stream.reader.read()
      if (done) {
        close(streamId)
        return { done }
      }
      return { done, data: Buffer.from(value).toString('base64') }
    } catch (error) {
      close(streamId)
      throw error
    } finally {
      signal.removeEventListener('abort', abort)
      stream.busy = false
    }
  }
  return Object.assign(handle, { closeAll })
}

/**
 * Create the Vora Host dispatcher for built-in Content operations.
 * @param {{
 *   pluginsRoot?: string,
 *   nativeDir?: string,
 *   workbenchCapture?: { version: number, submit: (payload: object) => Promise<unknown> } | null,
 *   downloads?: string,
 *   reveal?: (path: string) => Promise<void>,
 *   app?: ReturnType<typeof createContentApp>,
 * }} [options]
 * @returns {Function & { app: ReturnType<typeof createContentApp>, close: () => Promise<void> }}
 */
export function createContent({ pluginsRoot, nativeDir, workbenchCapture = null, downloads, reveal, app: providedApp } = {}) {
  const ownsApp = !providedApp
  const app = providedApp ?? createContentApp({ pluginsRoot, nativeDir, workbenchCapture, downloads, reveal })
  const media = mediaService(app)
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
