import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { requireDSH } from './dsh-runtime.mjs'
import * as desktopPlugin from '../packages/dsh-agent-desktop/dsh/index.js'
const { Context } = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/cordis')))
const connectionPlugin = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/dsh-client-connection')))
const ctx = new Context(), routes = new Map()
let record
ctx.provide('credentials', { async readRecord() { return record }, async modifyRecord(_key, mutate) { return record = await mutate(record) }, async deleteRecord() { record = undefined } })
await ctx.plugin({ apply(scope) { scope.provide('webServer', { port: 3081, register(route) { assert.ok(!routes.has(route.path), 'no duplicate routes'); routes.set(route.path, route); return () => routes.delete(route.path) }, tapIndex() { return () => {} } }) } })
try {
  await ctx.plugin(connectionPlugin)
  const admission = new URL(ctx.get('connection').authenticatedUrl('http://127.0.0.1:3081'))
  let cookie
  ctx.get('connection').authorizeIndex({ method: 'GET', url: admission.pathname + admission.search, headers: { host: admission.host } }, { writeHead(status, headers) { assert.equal(status, 303); cookie = headers['set-cookie'].split(';')[0] }, end() {} })
  assert.equal(ctx.get('connection').requestRejection({ headers: { host: '127.0.0.1:3081', origin: 'http://127.0.0.1:3081', cookie } }), undefined)
  assert.equal(ctx.get('connection').requestRejection({ headers: { host: 'remote.invalid', origin: 'https://remote.invalid', cookie } }), 403)
  // Plugins register their channel through the public Connection API with
  // their own Context, which declares webServer (KB-109); the Connection reads
  // the server from that owner, so no patched lookup is involved.
  const mount = () => ctx.plugin({ inject: ['connection', 'webServer'], apply(scope) { scope.connection.register(scope, '/fixture', async () => ({ ok: true, value: 'fixture' })) } })
  const fiber = mount(); await fiber.await(); await ctx.fiber.await()
  assert.ok(routes.has('/fixture'))
  for (const [headers, status] of [[{ host: 'localhost:3081', origin: 'https://evil.invalid' }, 403], [{ host: 'localhost:3081', origin: 'http://localhost:3081' }, 401]]) {
    let seen
    await routes.get('/fixture').handler({ headers, url: '/fixture/test', method: 'POST' }, { writeHead(code) { seen = code; return this }, end() {} })
    assert.equal(seen, status)
  }
  await fiber.dispose(); assert.ok(!routes.has('/fixture'))
  const second = mount(); await second.await(); await ctx.fiber.await(); assert.ok(routes.has('/fixture')); await second.dispose(); assert.ok(!routes.has('/fixture'))
  const tools = new Map()
  ctx.provide('tools', { register(tool) { tools.set(tool.name, tool); return () => tools.delete(tool.name) } })
  ctx.provide('skills', { register() { return () => {} } })
  const desktop = ctx.plugin(desktopPlugin); await desktop.await(); await ctx.fiber.await()
  assert.ok(routes.has('/dsh-agent-desktop-permissions'), 'real Connection accepts the Agent Desktop channel')
  assert.equal(tools.size, 4)
  let denied
  await routes.get('/dsh-agent-desktop-permissions').handler({ headers: { host: 'localhost:3081', origin: 'https://evil.invalid', cookie }, url: '/dsh-agent-desktop-permissions/request', method: 'POST' }, { writeHead(code) { denied = code; return this }, end() {} })
  assert.equal(denied, 403, 'a foreign origin cannot request local OS permissions')
  await desktop.dispose(); assert.ok(!routes.has('/dsh-agent-desktop-permissions')); assert.equal(tools.size, 0)
  console.log('real RC.2 Connection without patches passed: plugin-scoped registration through the owner Context, Origin/auth fences, disposal and remount')
} finally { await ctx.fiber.dispose() }
