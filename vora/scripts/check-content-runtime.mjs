import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:http'
import { requireDSH, DSH_VERSION } from './dsh-runtime.mjs'

const home = await mkdtemp(join(tmpdir(), 'content-rpc-'))
process.env.DSH_PLUGINS_HOME = home
const content = await import('../packages/dsh-content/dsh/index.js')
const { Context } = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/cordis')))
const connection = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/dsh-client-connection')))
const routes = new Map(), ctx = new Context()
let credentials
ctx.provide('credentials', { async readRecord() { return credentials }, async modifyRecord(_key, mutate) { return credentials = await mutate(credentials) }, async deleteRecord() { credentials = undefined } })
const server = createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname
  const route = [...routes.values()].filter(route => route.kind === 'exact' ? pathname === route.path : pathname.startsWith(route.path + '/') || pathname === route.path).sort((a, b) => b.path.length - a.path.length)[0]
  if (!route) return res.writeHead(404).end()
  Promise.resolve(route.handler(req, res)).catch(() => { if (!res.headersSent) res.writeHead(500); res.end() })
})
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
const port = server.address().port, origin = 'http://127.0.0.1:' + port
ctx.provide('webServer', { port, register(route) { assert.ok(!routes.has(route.path)); routes.set(route.path, route); return () => routes.delete(route.path) }, tapIndex() { return () => {} } })
try {
  const transport = ctx.plugin(connection); await transport.await(); await ctx.fiber.await()
  let cookie
  const admission = new URL(ctx.connection.authenticatedUrl(origin))
  ctx.connection.authorizeIndex({ method: 'GET', url: admission.pathname + admission.search, headers: { host: admission.host } }, { writeHead(status, headers) { assert.equal(status, 303); cookie = headers['set-cookie'].split(';', 1)[0] }, end() {} })
  const rpc = async (method, payload, source = origin) => {
    const response = await fetch(origin + '/dsh-content/' + method, { method: 'POST', headers: { 'content-type': 'application/json', origin: source, cookie }, body: JSON.stringify({ type: 'client-request', rpcId: 'content-check', method, payload }) })
    return { status: response.status, ...(response.status === 200 ? { result: (await response.json()).result } : {}) }
  }
  const mount = async () => { const fiber = ctx.plugin(content.apply); await fiber.await(); await ctx.fiber.await(); return fiber }
  const first = await mount()
  let response = await rpc('social/status', {})
  assert.equal(response.status, 200)
  assert.equal(response.result.ok, true)
  assert.equal(response.result.value.length, 2)
  assert.ok(response.result.value.every(row => row.state === 'disconnected' && row.hasSavedSession === false && row.auth === null))
  response = await rpc('social/refresh', { platform: 'douyin', scope: 'favorites' })
  assert.equal(response.result.error.code, 'authentication')
  assert.equal(response.result.error.details.status.state, 'login-required')
  assert.equal(response.result.error.details.status.hasSavedSession, false)
  assert.equal((await rpc('social/cancel-auth', { platform: 'douyin' })).result.ok, true)
  assert.equal((await rpc('social/status', { cookie: 'rejected' })).result.error.code, 'bad-request')
  assert.equal((await rpc('social/status', {}, 'https://evil.test')).status, 403)
  await first.dispose()
  assert.equal(routes.has('/dsh-content'), false)
  assert.equal(routes.has('/dsh-content/media'), false)
  const second = await mount()
  assert.equal((await rpc('social/status', {})).result.ok, true)
  await second.dispose()
  console.log('content real DSH ' + DSH_VERSION + ' RPC passed: structured state/errors, private admission, passive status, disable and remount')
} finally {
  await ctx.fiber.dispose()
  await new Promise(resolve => server.close(resolve))
  await rm(home, { recursive: true, force: true })
}
