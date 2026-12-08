import assert from 'node:assert/strict'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { DSH_VERSION, requireDSH } from './dsh-runtime.mjs'

// Mounts the workbench module the way the Loader does, on the target's real
// Cordis and Connection behind a real HTTP server. A fake Connection never
// reads webServer from its owner, so it passed while Desktop answered every
// workbench request with HTTP 405 (KB-109).
const home = realpathSync(mkdtempSync(join(tmpdir(), 'workbench-runtime-')))
process.env.DSH_PLUGINS_HOME = home
const { Context } = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/cordis')))
const connection = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/dsh-client-connection')))
const workbench = await import('../packages/dsh-workbench/dsh/index.js')
const { WorkbenchStore } = await import('../packages/dsh-workbench/dsh/model/store.js')

const routes = new Map()
const server = createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname
  const route = [...routes.values()].filter((entry) => entry.kind === 'exact' ? pathname === entry.path : pathname === entry.path || pathname.startsWith(`${entry.path}/`)).sort((a, b) => b.path.length - a.path.length)[0]
  if (route === undefined) return res.writeHead(405).end()
  Promise.resolve(route.handler(req, res)).catch(() => { if (!res.headersSent) res.writeHead(500); res.end() })
})
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
const port = server.address().port
const origin = `http://127.0.0.1:${port}`

const ctx = new Context()
let credential
ctx.provide('credentials', { async readRecord() { return credential }, async modifyRecord(_key, mutate) { return credential = await mutate(credential) }, async deleteRecord() { credential = undefined } })
ctx.provide('agents', { list: () => [], get: () => undefined, roots: () => [] })
ctx.provide('skills', { register: () => () => {} })
ctx.provide('tools', { register: () => () => {} })
// A sibling plugin, as in the Host: a root-level provide hides the
// dependency fence that broke the real registration.
ctx.plugin({ name: 'web-server', apply(scope) {
  scope.provide('webServer', { port, register(route) { assert.ok(!routes.has(route.path), `${route.path} is registered once`); routes.set(route.path, route); return () => routes.delete(route.path) }, tapIndex() { return () => {} } })
} })

const closed = []
const close = WorkbenchStore.prototype.close
WorkbenchStore.prototype.close = function () {
  closed.push(this)
  return close.call(this)
}

try {
  await ctx.plugin(connection).await()
  await ctx.fiber.await()
  // Desktop's Connection reads owner.webServer while Web's patched one reads
  // owner.get('webServer'), which no inject fence guards (KB-109). Reading it
  // here holds the Web run to the Desktop contract as well.
  const service = ctx.get('connection')
  const register = service.register
  service.register = function (owner, ...rest) {
    assert.ok(owner.webServer, 'the owner Context exposes webServer')
    return register.call(this, owner, ...rest)
  }
  let cookie
  const admission = new URL(ctx.connection.authenticatedUrl(origin))
  ctx.connection.authorizeIndex({ method: 'GET', url: admission.pathname + admission.search, headers: { host: admission.host } }, { writeHead(status, headers) { assert.equal(status, 303); cookie = headers['set-cookie'].split(';', 1)[0] }, end() {} })
  async function rpc(method, payload = {}) {
    const response = await fetch(`${origin}/dsh-organizer/${method}`, { method: 'POST', headers: { 'content-type': 'application/json', origin, cookie }, body: JSON.stringify({ type: 'client-request', rpcId: `workbench-${method}`, method, payload }) })
    assert.equal(response.status, 200, `${method} reaches the workbench channel`)
    return (await response.json()).result
  }
  async function mount() {
    const fiber = ctx.plugin(workbench)
    await fiber.await()
    await ctx.fiber.await()
    return fiber
  }

  const first = await mount()
  assert.ok(routes.has('/dsh-organizer'), 'the module mounts and registers its channel')
  assert.deepEqual((await rpc('changes/version')).value, { cursor: 0 })
  assert.deepEqual((await rpc('shell/get')).value.spaces, [], 'a fresh database starts without spaces')
  const created = await rpc('spaces/create', { key: 'VOR', name: 'Vora' })
  assert.equal(created.ok, true)
  assert.equal(created.value.space.key, 'VOR')
  const refused = await rpc('spaces/create', { key: 'VOR', name: '重复' })
  assert.equal(refused.ok, false)
  assert.equal(refused.error.details.domainCode, 'conflict')
  assert.equal(refused.error.details.field, 'key')

  // A second copy fails at its channel registration, after opening its
  // store; the failed start must not leave that store open.
  const duplicate = ctx.plugin(workbench)
  await duplicate.await().catch(() => {})
  await ctx.fiber.await()
  assert.equal(closed.length, 1, 'a start that fails after opening the store closes it')
  assert.ok(routes.has('/dsh-organizer'), 'the failed copy leaves the running channel alone')

  await first.dispose()
  assert.equal(routes.has('/dsh-organizer'), false, 'disabling removes the channel')
  assert.equal(closed.length, 2, 'disabling closes the store')
  const second = await mount()
  assert.deepEqual((await rpc('shell/get')).value.spaces.map((space) => space.key), ['VOR'], 're-enabling reopens the same data')
  await second.dispose()
  console.log(`workbench real DSH ${DSH_VERSION} runtime passed: Loader-style module mount, Connection channel over HTTP, space creation, failed start closes its store, disable and re-enable`)
} finally {
  WorkbenchStore.prototype.close = close
  await ctx.fiber.dispose()
  await new Promise((resolve) => server.close(resolve))
  rmSync(home, { recursive: true, force: true })
}
