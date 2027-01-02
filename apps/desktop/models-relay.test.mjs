/** The address engines reach Vora's models at, with a Vora of the test's own behind it. */
import assert from 'node:assert/strict'
import { once } from 'node:events'
import http from 'node:http'
import { test } from 'node:test'
import { createModelsRelay } from './models-relay.mjs'

const failure = code => Object.assign(Error(code), { code })

async function setup(t, { serve, account = {} }) {
  const seen = [], locked = []
  const vora = http.createServer(async (req, res) => {
    let body = ''
    for await (const part of req) body += part
    seen.push({ url: req.url, method: req.method, headers: req.headers, body })
    serve(req, res, seen.length)
  }).listen(0, '127.0.0.1')
  await once(vora, 'listening')
  const relay = createModelsRelay({
    origin: `http://127.0.0.1:${vora.address().port}`, fetch: globalThis.fetch, onLocked: () => locked.push(true),
    account: { issued: () => true, accessToken: async ({ rejected } = {}) => rejected ? 'vui_at_new' : 'vui_at_old', ...account },
  })
  t.after(() => { relay.close(); vora.closeAllConnections(); vora.close() })
  const { url, key, signedIn } = await relay.address()
  const ask = (init = {}) => fetch(url + (init.path ?? '/chat/completions'), { method: 'POST', body: '{"model":"m"}', ...init, headers: { authorization: 'Bearer ' + key, ...init.headers } })
  return { relay, url, key, signedIn, seen, locked, ask }
}
const sse = (res, ...rows) => { res.writeHead(200, { 'content-type': 'text/event-stream', 'x-trace-id': 'trace', 'set-cookie': 'a=b' }); for (const row of rows) res.write(`data: ${row}\n\n`) }

test('The sign-in is added here and the answer passes as it comes', async t => {
  const { ask, seen, key, signedIn, relay, url } = await setup(t, { serve(_req, res) { sse(res, '1'); setTimeout(() => res.end('data: [DONE]\n\n'), 50) } })
  const reply = await ask()
  const reader = reply.body.getReader(), first = new TextDecoder().decode((await reader.read()).value)
  assert.equal(first, 'data: 1\n\n')
  assert.match(new TextDecoder().decode((await reader.read()).value), /\[DONE\]/)
  assert.equal(reply.headers.get('x-trace-id'), 'trace')
  assert.equal(reply.headers.get('set-cookie'), null)
  assert.equal(seen[0].url, '/api/v1/vora/llm/chat/completions')
  assert.equal(seen[0].headers.authorization, 'Bearer vui_at_old')
  assert.equal(seen[0].body, '{"model":"m"}')
  assert(!JSON.stringify(seen).includes(key))
  assert(signedIn)
  assert.deepEqual(await relay.address(), { url, key, signedIn })
})

test('Nothing else on this computer gets through', async t => {
  const { ask, seen, url } = await setup(t, { serve() { assert.fail('asked Vora') } })
  for (const init of [{ headers: { authorization: 'Bearer wrong' } }, { headers: { authorization: '' } }, { headers: { origin: 'https://example.com' } }]) assert.equal((await ask(init)).status, 403)
  const { port } = new URL(url)
  const rebound = await new Promise(resolve => http.request({ host: '127.0.0.1', port, path: '/v1/chat/completions', method: 'POST', headers: { host: 'evil.example' } }, resolve).end())
  assert.equal(rebound.statusCode, 403)
  rebound.resume()
  assert.equal((await ask({ path: '/models' })).status, 404)
  assert.equal((await ask({ method: 'GET', body: undefined })).status, 404)
  assert.equal(seen.length, 0)
})

test('A refused token is renewed once', async t => {
  const { ask, seen } = await setup(t, { serve(_req, res, n) { n === 1 ? res.writeHead(401).end() : sse(res) || res.end() } })
  assert.equal((await ask()).status, 200)
  assert.deepEqual(seen.map(row => row.headers.authorization), ['Bearer vui_at_old', 'Bearer vui_at_new'])
  const still = await setup(t, { serve(_req, res) { res.writeHead(401, { 'content-type': 'application/json' }).end('{"error":{"message":"out"}}') } })
  assert.equal((await still.ask()).status, 401)
  assert.equal(still.seen.length, 2)
})

test('A refusal arrives in full, with the time to wait', async t => {
  const { ask } = await setup(t, { serve(_req, res) { res.writeHead(429, { 'content-type': 'application/json', 'retry-after': '5' }).end('{"error":{"message":"rate limit"}}') } })
  const reply = await ask()
  assert.equal(reply.status, 429)
  assert.equal(reply.headers.get('retry-after'), '5')
  assert.equal((await reply.json()).error.message, 'rate limit')
})

test('What is wrong with the sign-in or the network is told apart', async t => {
  for (const [code, status, asks] of [['signed-out', 401, 0], ['locked', 503, 1], ['token-unreadable', 503, 0]]) {
    const { ask, locked } = await setup(t, { serve() { assert.fail('asked Vora') }, account: { accessToken: async () => { throw failure(code) } } })
    assert.equal((await ask()).status, status, code)
    assert.equal(locked.length, asks, code)
  }
  const cut = await setup(t, { serve(req) { req.socket.destroy() } })
  assert.equal((await cut.ask()).status, 503)
})

test('Stopping reaches Vora, and an answer cut off is seen as one', async t => {
  let gone
  const left = new Promise(resolve => { gone = resolve })
  const { ask } = await setup(t, { serve(_req, res) { res.once('close', gone); sse(res, '1') } })
  const stop = new AbortController()
  const reply = await ask({ signal: stop.signal })
  await reply.body.getReader().read()
  stop.abort()
  await left

  const broken = await setup(t, { serve(_req, res) { sse(res, '1'); setTimeout(() => res.destroy(), 20) } })
  await assert.rejects((await broken.ask()).text())
})
