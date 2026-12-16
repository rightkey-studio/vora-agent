/** Serve content media in the application origin without exposing Host credentials. */
import { contentOperations } from '../../packages/client-api/content.mjs'

/**
 * @param {Request} request GET for an opaque library ticket or a parse record variant.
 * @param {object} supervisor Owner of the authenticated Host process.
 * @returns {Promise<Response>} A backpressured response supporting video seeks.
 */
export async function contentMedia(request, supervisor) {
  const url = new URL(request.url)
  const range = request.headers.get('range')
  const payload = { path: url.pathname, ...(range !== null ? { range } : {}) }
  if (request.method !== 'GET' || url.search || url.username || url.password ||
    !contentOperations['content/media/open'](payload)) return new Response(null, { status: 403 })
  const { signal } = request
  const { status, headers, streamId } = await supervisor.request('content/media/open', payload, signal)
  if (!streamId) return new Response(null, { status })
  let closed = false
  function release() {
    if (closed) return
    closed = true
    signal.removeEventListener('abort', release)
    // Host shutdown also closes all response bodies.
    return supervisor.request('content/media/close', { streamId }).catch(() => {})
  }
  signal.addEventListener('abort', release, { once: true })
  if (signal.aborted) {
    await release()
    return new Response(null, { status: 499 })
  }
  const body = new ReadableStream({
    async pull(controller) {
      try {
        const chunk = await supervisor.request('content/media/read', { streamId }, signal)
        if (closed) return
        if (chunk.done) {
          closed = true
          signal.removeEventListener('abort', release)
          controller.close()
        } else controller.enqueue(Buffer.from(chunk.data, 'base64'))
      } catch (error) {
        await release()
        controller.error(error)
      }
    },
    cancel: release,
  })
  return new Response(body, { status, headers: {
    ...headers, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff',
    'cross-origin-resource-policy': 'same-origin', 'referrer-policy': 'no-referrer',
  } })
}
