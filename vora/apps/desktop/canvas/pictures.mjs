/** Read the user's cloud pictures and videos. Signed addresses expire and stay in this module. */
import { setTimeout as sleep } from 'node:timers/promises'
import { readPictureSource } from '../../../packages/client-api/canvas.mjs'
import { failure } from '../../host/state.mjs'

const BATCH = 100
// Tiles drawn in one frame ask one after another; waiting this long signs them in one request.
const GATHER_MS = 12
const MARGIN_MS = 60_000
const KEPT = 2000
// A connection dropped or a busy storage is usually over by the next try; a page asks again later by itself.
const RETRIES_MS = [300, 1200]
const PASSING = new Set(['offline', 'vora-unavailable'])
// Chromium keeps no HTTP cache for the application's own scheme, so thumbnails drawn again come from here.
const CACHE_BYTES = 64 * 2 ** 20
const CACHE_ITEM_BYTES = 2 * 2 ** 20

const keyOf = ({ kind, id, file, width }) => [kind, id, file, width ?? 'file'].join(':')

/**
 * @param {object} options
 * @param {ReturnType<typeof import('./vora.mjs').createVora>} options.vora Authorized requests.
 * @param {typeof globalThis.fetch} [options.fetch] Transport, replaced in tests.
 * @param {number[]} [options.retries] Waits before asking again after a passing failure.
 * @returns {{ keep(files: object[]): void, openMedia(path: string, options: object): Promise<object> }} `keep` takes
 *   addresses Vora signed along with another answer; `openMedia` serves `createMediaStreams`.
 */
export function createPictures({ vora, fetch = globalThis.fetch, now = Date.now, retries = RETRIES_MS }) {
  const signed = new Map()
  const cache = new Map()
  let cached = 0
  const waiting = new Map()
  let queue = []
  let timer = null
  let holder = null

  // An address opens the file for whoever holds it, so none outlives the account it was signed for.
  function own() {
    const owner = vora.owner()
    if (owner !== holder) {
      signed.clear()
      cache.clear()
      cached = 0
    }
    holder = owner
    return owner
  }

  function store(files) {
    for (const { kind, id, file_id: file, thumbnail_width: width, url, expires_at: expires } of files) {
      if (!url || !URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)) continue
      const key = keyOf({ kind, id, file: file || id, width: width || null })
      signed.delete(key)
      signed.set(key, { url, expiresAt: expires * 1000 })
    }
    while (signed.size > KEPT) signed.delete(signed.keys().next().value)
  }

  function flush() {
    timer = null
    const batch = queue.splice(0, BATCH)
    if (queue.length) timer = setTimeout(flush, 0)
    // The user's own files and the published works of 精选 are signed by different routes.
    const { cases, own: mine } = Object.groupBy(batch, item => item.kind === 'case' ? 'cases' : 'own')
    if (mine) void signBatch('/access-urls', mine)
    if (cases) void signBatch('/case-files/access-urls', cases)
  }

  async function signBatch(route, batch) {
    const settle = action => { for (const item of batch) { const entry = waiting.get(item.key); waiting.delete(item.key); action(entry, item) } }
    try {
      const owner = own()
      const { files = [] } = await vora.request(route, { method: 'POST', body: {
        items: batch.map(({ kind, id, file, width }) => ({ kind, id, file_id: file, ...(width && { thumbnail_width: width }) })),
      } })
      if (own() !== owner) throw failure('signed-out')
      store(files)
      settle((entry, item) => {
        const { url } = signed.get(item.key) ?? {}
        if (url) entry.resolve(url)
        else entry.reject(failure(files[batch.indexOf(item)]?.error === 'unavailable' ? 'vora-unavailable' : 'not-found'))
      })
    } catch (error) {
      settle(entry => entry.reject(error))
    }
  }

  function sign(item) {
    own()
    const key = keyOf(item)
    const held = signed.get(key)
    if (held && held.expiresAt - now() > MARGIN_MS) return held.url
    signed.delete(key)
    if (!waiting.has(key)) {
      waiting.set(key, Promise.withResolvers())
      queue.push({ ...item, key })
      timer ??= setTimeout(flush, GATHER_MS)
    }
    return waiting.get(key).promise
  }

  async function read(item, range, signal) {
    const url = await sign(item)
    try {
      // The address carries its own permission: no credential goes along, and it leads nowhere else.
      return await fetch(url, { redirect: 'error', signal, headers: { 'Accept-Encoding': 'identity', ...(range && { Range: range }) } })
    } catch (error) {
      throw Object.assign(failure(signal.aborted ? 'cancelled' : 'offline'), { cause: error.cause?.code })
    }
  }

  async function answer(item, range, signal) {
    let response = await read(item, range, signal)
    // Storage refuses an address it no longer honours; one signed anew decides.
    if (response.status === 403) {
      await response.body?.cancel()
      signed.delete(keyOf(item))
      response = await read(item, range, signal)
    }
    if (response.status === 429 || response.status >= 500) {
      await response.body?.cancel()
      throw Object.assign(failure('vora-unavailable'), { cause: response.status })
    }
    if (!item.width || response.status !== 200) return { status: response.status, headers: Object.fromEntries(response.headers), body: response.body }
    try { return { status: 200, headers: Object.fromEntries(response.headers), bytes: await response.bytes() } }
    catch { throw failure(signal.aborted ? 'cancelled' : 'offline') }
  }

  function remember(key, kept) {
    const size = kept.bytes.byteLength
    if (size > CACHE_ITEM_BYTES || cache.has(key)) return
    cache.set(key, kept)
    cached += size
    for (const [oldest, { bytes }] of cache) {
      if (cached <= CACHE_BYTES) break
      cache.delete(oldest)
      cached -= bytes.byteLength
    }
  }

  return {
    keep(files) {
      own()
      store(files)
    },
    async openMedia(path, { range, signal }) {
      const item = readPictureSource(path)
      if (!item) throw failure('access-denied')
      const owner = own()
      const key = keyOf(item)
      const serve = ({ bytes, ...rest }) => bytes ? { ...rest, body: new Response(bytes).body } : rest
      const held = cache.get(key)
      if (held && !range) {
        cache.delete(key)
        cache.set(key, held)
        return serve(held)
      }
      for (let attempt = 0; ; attempt++) {
        try {
          const found = await answer(item, range, signal)
          if (own() !== owner) throw failure('signed-out')
          if (found.bytes) remember(key, found)
          return serve(found)
        } catch (error) {
          if (error.code === 'not-found') return { status: 404 }
          if (!PASSING.has(error.code) || signal.aborted) throw error
          if (attempt === retries.length) {
            console.warn('canvas picture:', error.code, error.cause ?? '')
            throw error
          }
          await sleep(retries[attempt], undefined, { signal }).catch(() => { throw failure('cancelled') })
        }
      }
    },
  }
}
