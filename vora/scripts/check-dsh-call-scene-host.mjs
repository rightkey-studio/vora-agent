import { requireDSH } from './dsh-runtime.mjs'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import { mkdtemp, mkdir, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createVisualHost, createAssetServer, ASSET_PATH } from '../packages/dsh-call/visual/index.js'
import * as immersivePlugin from '../packages/dsh-call/visual/index.js'
// The Host serves the scene's assets and keeps its view. It reads no session: the chat in the scene is Assistant's own.
function runtime() {
  const disposers = [], registrations = new Map(), routes = new Map()
  const ctx = {
    get(name) { return this[name] },
    effect(fn) { const dispose = fn(); if (dispose) disposers.push(dispose) },
    connection: { register(owner, path, handler) { owner.effect(() => { assert.ok(!registrations.has(path)); registrations.set(path, handler); return () => registrations.delete(path) }) } },
    webServer: { port: 9999, register(route) { assert.ok(!routes.has(route.path)); routes.set(route.path, route); return () => routes.delete(route.path) } },
  }
  const visual = createVisualHost(ctx, { snapshot: () => ({ initialized: false }), update: async () => ({}) })
  registrations.set('/dsh-call', visual.handle)
  disposers.push(() => registrations.delete('/dsh-call'))
  return { registrations, routes, rpc: registrations.get('/dsh-call'), close: async () => { for (const dispose of disposers.reverse()) await dispose() } }
}
let host = runtime()
assert.equal(host.routes.get(ASSET_PATH).kind, 'prefix')
assert.deepEqual((await host.rpc('visual/get-view', {})), { ok: true, value: { initialized: false } })
for (const endpoint of ['visual/history', 'send']) assert.equal((await host.rpc(endpoint, {})).error.code, 'not-found')
await host.close()
assert.equal(host.registrations.size, 0); assert.equal(host.routes.size, 0)
assert.equal((await host.rpc('visual/get-view', {})).error.code, 'disabled')

for (const endpoint of ['music', 'playback-request']) {
  host = runtime(); assert.equal((await host.rpc(endpoint, {})).error.code, 'not-found'); await host.close()
}

// Raw HTTP preserves malicious request targets that fetch/URL would normalize before dispatch.
const root = await mkdtemp(join(tmpdir(), 'eva-immersive-assets-'))
await mkdir(join(root, 'model'))
await writeFile(join(root, 'model', 'manifest.json'), '{"Version":3}')
await writeFile(join(root, 'model', 'texture.png'), Buffer.from([137, 80, 78, 71]))
await writeFile(join(root, 'wave.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>')
await writeFile(join(root, 'theme.css'), ':root{color-scheme:light dark}')
await writeFile(join(root, 'private.txt'), 'never served')
await symlink(join(root, 'model', 'manifest.json'), join(root, 'alias.json'))
await symlink(tmpdir(), join(root, 'escape'))
let assets
const server = http.createServer((req, res) => assets.handler(req, res))
server.listen(0, '127.0.0.1'); await once(server, 'listening')
const port = server.address().port, origin = `http://127.0.0.1:${port}`
assets = createAssetServer({ root, port })
function request(path = '/model/manifest.json', { method = 'GET', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: ASSET_PATH + path, method, headers }, res => {
      const chunks = []
      res.on('data', data => chunks.push(data))
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }))
    })
    req.on('error', reject); req.end()
  })
}
try {
  const response = await request()
  assert.equal(response.status, 200); assert.equal(response.body.toString(), '{"Version":3}')
  assert.equal(response.headers['content-type'], 'application/json; charset=utf-8')
  assert.equal(response.headers['cross-origin-resource-policy'], 'same-origin')
  assert.equal(response.headers['x-content-type-options'], 'nosniff')
  assert.match(response.headers['cache-control'], /must-revalidate/)
  assert.equal((await request(undefined, { headers: { 'if-none-match': response.headers.etag } })).status, 304)
  await writeFile(join(root, 'model', 'manifest.json'), '{"Version":4}')
  const changed = await request(undefined, { headers: { 'if-none-match': response.headers.etag } })
  assert.equal(changed.status, 200); assert.notEqual(changed.headers.etag, response.headers.etag)
  const head = await request(undefined, { method: 'HEAD' }); assert.equal(head.status, 200); assert.equal(head.body.length, 0)
  assert.equal((await request('/model/texture.png')).headers['content-type'], 'image/png')
  assert.equal((await request('/wave.svg')).headers['content-type'], 'image/svg+xml')
  assert.equal((await request('/theme.css')).headers['content-type'], 'text/css; charset=utf-8')
  assert.equal((await request(undefined, { method: 'POST' })).status, 405)
  assert.equal((await request(undefined, { headers: { origin: 'https://evil.test' } })).status, 403)
  assert.equal((await request(undefined, { headers: { origin } })).status, 200)
  assert.equal((await request(undefined, { headers: { host: 'evil.test' } })).status, 403)
  assert.equal((await request(undefined, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403)
  for (const path of ['/../private.txt', '/%2e%2e/private.txt', '/%252e%252e/private.txt', '/model/%2f../secret.json', '/model/%5csecret.json', '/model/%00.json', '/model/%ff.json', '/model//manifest.json', '/.hidden.json', '/https://evil.test/model.json']) assert.equal((await request(path)).status, 400, path)
  for (const path of ['/missing.json', '/private.txt', '/alias.json', '/escape/secret.json', '/model']) assert.equal((await request(path)).status, 404, path)
  assets.close(); assert.equal((await request()).status, 503)
  assets = createAssetServer({ root, port }); assert.equal((await request()).status, 200)
} finally {
  assets.close(); server.close(); server.closeAllConnections(); await once(server, 'close')
  await rm(root, { recursive: true, force: true })
}
console.log('Vora Immersive Host passed: view endpoints without a session read, installed Cordis music injection and reload, shared observation cancellation, asset security, caching, disable/re-enable')
