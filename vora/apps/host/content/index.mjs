/** Vora content operations and authenticated, same-Host streaming. */
import { randomBytes } from 'node:crypto'
import { contentOperations } from '../../../packages/client-api/content.mjs'
import { failure } from '../state.mjs'
import { pluginAccess, pluginRpc } from '../plugin-rpc.mjs'

const mediaType = /^(?:image\/(?:png|jpeg|gif|webp|avif|bmp)|video\/(?:mp4|webm|quicktime|x-m4v)|audio\/(?:mp4|mpeg|ogg)|application\/octet-stream)(?:;|$)/iu

function mediaService(ctx) {
  const streams = new Map()
  function close(id) {
    const stream = streams.get(id)
    if (!stream) return
    streams.delete(id)
    clearTimeout(stream.timer)
    stream.controller.abort()
  }
  function arm(id, stream) {
    clearTimeout(stream.timer)
    stream.timer = setTimeout(() => close(id), 30000).unref()
  }
  async function open({ path, range }, signal) {
    const { origin, cookie } = pluginAccess(ctx)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 30000).unref()
    let response
    try {
      response = await fetch(origin + path, {
        headers: { origin, cookie, ...(range ? { range } : {}) }, redirect: 'error',
        signal: AbortSignal.any([controller.signal, signal]),
      })
    } finally {
      clearTimeout(timeout)
    }
    const headers = {}
    for (const key of ['content-length', 'content-range', 'accept-ranges', 'content-type']) {
      if (response.headers.has(key)) headers[key] = response.headers.get(key)
    }
    if (![200, 206].includes(response.status) || !mediaType.test(headers['content-type']) || !response.body) {
      controller.abort()
      return { status: [403, 404, 416].includes(response.status) ? response.status : 502 }
    }
    const streamId = randomBytes(16).toString('hex')
    const stream = { controller, reader: response.body.getReader() }
    streams.set(streamId, stream)
    arm(streamId, stream)
    return { status: response.status, headers, streamId }
  }
  return async (operation, payload, signal) => {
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
}

/**
 * @param {object} options Current desktop Host context.
 * @returns {Function} A dispatcher restricted to published content operations.
 */
export function createContent({ ctx }) {
  const media = mediaService(ctx)
  return async (operation, payload, signal = new AbortController().signal) => {
    signal.throwIfAborted()
    if (!Object.hasOwn(contentOperations, operation) || !contentOperations[operation](payload)) throw failure('invalid-argument')
    if (operation.startsWith('content/media/')) return media(operation, payload, signal)
    const endpoint = operation.slice('content/'.length)
    const rpc = (name, args) => pluginRpc(ctx, 'dsh-content/' + name, args, signal, 120000, { envelope: true })
    if (endpoint === 'parse/export') {
      const records = await rpc('parse/records', {})
      if (!records.ok) return records
      const byId = new Map(records.value.records.map(record => [record.id, record]))
      payload = { files: payload.files.map(file => {
        const variant = byId.get(file.id)?.media?.[file.media]?.variants?.[file.variant]
        if (!variant) throw failure('invalid-argument')
        return { ...file, name: variant.filename || '' }
      }) }
    }
    const result = await rpc(endpoint, payload)
    if (result.ok) return result
    const { code, message, details } = result.error
    return { ok: false, error: { code, message, details: {
      domainCode: details?.domainCode ?? code,
      ...(details?.status ? { status: details.status } : {}),
    } } }
  }
}
