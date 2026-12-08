import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { Agent, MockAgent, setGlobalDispatcher, getGlobalDispatcher } from 'undici'
import { SocialLibrary, MEDIA_PATH } from '../packages/dsh-content/dsh/social-library.js'
import { MediaImageCache } from '../packages/dsh-content/dsh/social-media.js'

const root = await mkdtemp(join(tmpdir(), 'content-media-'))
let downloads = 0, clock = 1000, mode = 'image'
const library = new SocialLibrary({ root, now: () => clock, mediaFetch: async (url, options) => {
  downloads++
  assert.ok(options.dispatcher instanceof Agent)
  assert.equal(options.headers.Referer, 'https://www.douyin.com/')
  assert.equal(options.headers.Cookie, undefined)
  if (mode === 'unsafe') return new Response(null, { status: 302, headers: { location: 'https://127.0.0.1/private' } })
  if (mode === 'bad') return new Response('html', { headers: { 'content-type': 'text/html' } })
  if (mode === 'partial') return new Response(new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array([1, 2, 3])); options.signal.addEventListener('abort', () => { try { controller.error(new Error('canceled')) } catch {} }, { once: true }) } }), { headers: { 'content-type': 'image/png' } })
  return new Response(options.method === 'HEAD' ? null : 'fixture-image', { status: options.headers.Range ? 206 : 200,
    headers: { 'content-type': mode === 'video' ? 'video/mp4' : 'image/png', ...(options.headers.Range ? { 'content-range': 'bytes 0-12/13' } : {}) } })
} })
const server = createServer(library.mediaHandler(0))
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const port = server.address().port
server.removeAllListeners('request'); server.on('request', library.mediaHandler(port))
const media = () => library.media('douyin', 'https://p.douyinpic.com/' + mode + '.png')
const origin = 'http://127.0.0.1:' + port
const request = (path, options = {}) => fetch(origin + path, options)
const settle = () => new Promise(resolve => setImmediate(resolve))
try {
  const path = media()
  let response = await request(path)
  assert.equal(response.status, 200); assert.equal(await response.text(), 'fixture-image'); await settle()
  assert.equal(response.headers.get('cache-control'), 'private, no-cache')
  assert.equal(library.imageCache.entries.size, 1, 'completed HTTP response is cached after close')
  const warm = await request(path)
  assert.equal(await warm.text(), 'fixture-image')
  assert.equal(downloads, 1, 'repeat preview does not download the CDN image again')
  const etag = warm.headers.get('etag'); assert.ok(etag)
  response = await request(path, { headers: { 'if-none-match': etag } })
  assert.equal(response.status, 304); assert.equal(await response.text(), '')
  response = await request(path, { method: 'HEAD' }); assert.equal(await response.text(), '')
  assert.equal(response.headers.get('content-length'), '13'); assert.equal(downloads, 1)
  assert.equal((await request(path, { headers: { origin: 'https://evil.test' } })).status, 403)
  assert.equal((await request(path, { headers: { range: 'bytes=0-1,3-4' } })).status, 416)
  response = await request(path, { headers: { range: 'bytes=0-12' } })
  assert.equal(response.status, 206); await response.text(); assert.equal(downloads, 2)
  library.invalidate('douyin')
  assert.equal(library.imageCache.bytes, 0)
  assert.equal((await request(path, { headers: { 'if-none-match': etag } })).status, 404, 'revoked tickets cannot receive cached bytes or 304')
  const expiring = media(); response = await request(expiring); await response.text(); await settle()
  clock += 60 * 60 * 1000
  assert.equal((await request(expiring)).status, 404)
  for (mode of ['bad', 'unsafe']) { assert.equal((await request(media())).status, 502) }
  mode = 'video'; const video = media()
  response = await request(video); await response.text(); assert.equal(response.headers.get('cache-control'), 'private, no-store')
  const beforeVideo = downloads; response = await request(video); await response.text(); assert.equal(downloads, beforeVideo + 1)
  mode = 'partial'; const partial = media()
  const controller = new AbortController()
  response = await request(partial, { signal: controller.signal })
  const reader = response.body.getReader(); await reader.read(); controller.abort()
  await assert.rejects(reader.read())
  for (let i = 0; i < 20 && library.requests.size; i++) await new Promise(resolve => setTimeout(resolve, 5))
  assert.equal(library.imageCache.get(partial.slice(MEDIA_PATH.length + 1)), null, 'partial downloads are never cached')
  assert.equal(library.requests.size, 0)

  const cache = new MediaImageCache({ maxBytes: 6, maxImageBytes: 4, now: () => clock })
  const ticket = { platform: 'douyin', expires: clock + 100 }
  cache.put('a', ticket, {}, Buffer.from('abc')); cache.put('b', ticket, {}, Buffer.from('def'))
  cache.get('a'); cache.put('c', ticket, {}, Buffer.from('ghi'))
  assert.equal(cache.get('b'), null); assert.equal(cache.bytes, 6)
  cache.put('large', ticket, {}, Buffer.alloc(5)); assert.equal(cache.get('large'), null)
  const collected = cache.collect(); collected.stream.resume(); collected.stream.end(Buffer.alloc(5))
  assert.equal(collected.body(), null)
  clock += 101; assert.equal(cache.get('a'), null); assert.equal(cache.get('c'), null); assert.equal(cache.bytes, 0)
  const globalAgent = getGlobalDispatcher(), poison = new MockAgent()
  poison.disableNetConnect(); setGlobalDispatcher(poison)
  const realLibrary = new SocialLibrary({ root })
  const mock = new MockAgent(); mock.disableNetConnect()
  mock.get('https://p.douyinpic.com').intercept({ path: '/direct.png' }).reply(200, 'direct', { headers: { 'content-type': 'image/png' } })
  try {
    const result = await realLibrary.mediaFetch('https://p.douyinpic.com/direct.png', { dispatcher: mock })
    assert.equal(await result.text(), 'direct', 'explicit dispatcher bypasses the process-wide proxy dispatcher')
  } finally { setGlobalDispatcher(globalAgent); await mock.close(); await poison.close(); await realLibrary.dispose() }
  console.log('content media passed: direct dispatcher, warm image reuse, 304/HEAD, expiry/revocation, origin/redirect/Range, video streaming, partial cancellation and bounded LRU')
} finally { await library.dispose(); await new Promise(resolve => server.close(resolve)); await rm(root, { recursive: true, force: true }) }
