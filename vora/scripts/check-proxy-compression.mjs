import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { gzipSync } from 'node:zlib'
import { connect } from 'node:net'
import { pathToFileURL } from 'node:url'
import { requireDSH } from './dsh-runtime.mjs'
const { installProxyFromEnvironment, proxyRouteFor } = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/dsh-http-proxy')))
const payload = { ok: true, value: 'compressed response' }
const server = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip' }); res.end(gzipSync(JSON.stringify(payload))) })
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const url = `http://127.0.0.1:${server.address().port}/`
const proxy = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip' }); res.end(gzipSync(JSON.stringify(payload))) })
const tunnels = new Set()
proxy.on('connect', (_req, socket, head) => {
  const upstream = connect(server.address().port, '127.0.0.1', () => {
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
    if (head.length) upstream.write(head)
    socket.pipe(upstream); upstream.pipe(socket)
  })
  tunnels.add(socket); tunnels.add(upstream)
  socket.on('error', () => upstream.destroy()); upstream.on('error', () => socket.destroy())
  socket.on('close', () => { tunnels.delete(socket); upstream.destroy() })
  upstream.on('close', () => { tunnels.delete(upstream); socket.destroy() })
})
await new Promise(resolve => proxy.listen(0, '127.0.0.1', resolve))
let dispose
try {
  assert.deepEqual(await (await fetch(url)).json(), payload)
  const proxyUrl = `http://127.0.0.1:${proxy.address().port}`
  const environment = new Map(Object.entries({ HTTP_PROXY: proxyUrl, HTTPS_PROXY: proxyUrl, NO_PROXY: 'homeassistant.local' }).map(([name, value]) => [name, { value }]))
  dispose = await installProxyFromEnvironment(environment, () => {})
  assert.equal(proxyRouteFor(new URL('http://homeassistant.local')).proxied, false)
  const response = await fetch(url)
  const bytes = Buffer.from(await response.arrayBuffer())
  assert.deepEqual(JSON.parse(bytes.toString()), payload, `DSH-installed dispatcher must preserve fetch decompression (first bytes: ${bytes.subarray(0,4).toString('hex')})`)
  const proxied = await fetch(`http://fixture.invalid:${server.address().port}/`, { signal: AbortSignal.timeout(5000) })
  assert.equal(proxied.headers.get('content-type'), 'application/json', 'proxy transport preserves response headers')
  assert.deepEqual(await proxied.json(), payload, 'proxy transport preserves automatic decompression')
  console.log('RC.2 proxy routing preserves local host bypass and gzip JSON decoding')
} finally {
  for (const socket of tunnels) socket.destroy()
  await dispose?.()
  await new Promise(resolve => proxy.close(resolve))
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
}
