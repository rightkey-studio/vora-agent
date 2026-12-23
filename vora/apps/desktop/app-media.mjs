/** Serve built-in App media in the application origin without exposing Host credentials. */
import { operations, validate } from '../../packages/client-api/index.mjs'

/** Path prefix → App operation namespace. Only these prefixes reach the media streams. */
const namespaces = [['/dsh-content/', 'content'], ['/win-aigc/media/', 'win-aigc'], ['/canvas-media/', 'canvas']]

function accepts(operation, payload) {
  if (!operations.includes(operation)) return false
  try {
    validate(operation, payload)
    return true
  } catch {
    // A rejected media path is answered with 403 below; the validation detail stays in this process.
    return false
  }
}

/** @returns {string | null} The App namespace serving this path. */
export function mediaNamespace(pathname) {
  return namespaces.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? null
}

/**
 * @param {Request} request GET for an App media path (content library ticket, parse variant, generated asset, cloud picture).
 * @param {{ request: Function }} supervisor Answers App operations: the Host, or the desktop process for `canvas/`.
 * @returns {Promise<Response>} A backpressured response supporting video seeks.
 */
export async function appMedia(request, supervisor) {
  const url = new URL(request.url)
  const range = request.headers.get('range')
  const payload = { path: url.pathname, ...(range !== null ? { range } : {}) }
  const namespace = mediaNamespace(url.pathname)
  if (!namespace || request.method !== 'GET' || url.search || url.username || url.password ||
    !accepts(namespace + '/media/open', payload)) return new Response(null, { status: 403 })
  const { signal } = request
  const { status, headers, streamId } = await supervisor.request(namespace + '/media/open', payload, signal)
  if (!streamId) return new Response(null, { status })
  let closed = false
  function release() {
    if (closed) return
    closed = true
    signal.removeEventListener('abort', release)
    // Host shutdown also closes all response bodies.
    return supervisor.request(namespace + '/media/close', { streamId }).catch(() => {})
  }
  signal.addEventListener('abort', release, { once: true })
  if (signal.aborted) {
    await release()
    return new Response(null, { status: 499 })
  }
  const body = new ReadableStream({
    async pull(controller) {
      try {
        const chunk = await supervisor.request(namespace + '/media/read', { streamId }, signal)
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
    // A cloud address names one file for good, so a page that draws it again need not fetch it again.
    ...headers, 'cache-control': namespace === 'canvas' ? 'private, max-age=86400, immutable' : 'private, no-store', 'x-content-type-options': 'nosniff',
    'cross-origin-resource-policy': 'same-origin', 'referrer-policy': 'no-referrer',
  } })
}
