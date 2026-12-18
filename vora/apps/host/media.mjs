/** In-process media streams shared by the built-in Vora Apps. */
import { randomBytes } from 'node:crypto'
import { failure } from './state.mjs'

const mediaType = /^(?:image\/(?:png|jpeg|gif|webp|avif|bmp)|video\/(?:mp4|webm|quicktime|x-m4v)|audio\/(?:mp4|mpeg|ogg)|application\/octet-stream)(?:;|$)/iu

/**
 * Stream App media to the desktop process in bounded chunks: `<namespace>/media/open` returns a
 * stream id, `read` returns the next base64 chunk, `close` releases it. Idle streams close after 30 s.
 * @param {{ openMedia(path: string, options: { range?: string, signal: AbortSignal }): Promise<object> }} app
 * @param {string} namespace Operation prefix, such as `content` or `win-aigc`.
 * @returns {Function & { closeAll: () => void }} Handler for the three media operations.
 */
export function createMediaStreams(app, namespace) {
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
    if (operation === namespace + '/media/open') return open(payload, signal)
    const { streamId } = payload
    if (operation === namespace + '/media/close') {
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
