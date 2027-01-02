/**
 * Vora's models in DeepSeek Harness: whom they are shown to, and what is sent. The adapter is the one the app ships
 * (scripts/check-shipped-engine.mjs), so this is skipped where nothing was packaged.
 */
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test as run } from 'node:test'
import { createVoraModels } from './vora-models.mjs'

const target = { 'darwin-arm64': 'mac-arm64', 'win32-x64': 'win-x64' }[`${process.platform}-${process.arch}`]
const runtime = join(import.meta.dirname, `../../.build/independent/${target}/runtime`)
const test = (name, body) => run(name, { skip: !existsSync(join(runtime, 'boot.mjs')) && 'no packaged runtime here' }, body)
const flash = { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash', context_window: 1_000_000, max_output: 32_000, vision: true, efforts: ['none', 'low', 'high', 'max'], default_effort: 'high' }
const kimi = { ...flash, id: 'kimi-k3.2-flash', name: 'Kimi K3.2 Flash', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] }
const until = async done => { for (let i = 0; i < 200; i++) { if (done()) return; await new Promise(resolve => setTimeout(resolve, 10)) } assert.fail('did not happen') }

async function setup(t, { kept, answer = { available: true, models: [flash, kimi] }, user = 'a', signedIn = true } = {}) {
  const dataHome = mkdtempSync(join(tmpdir(), 'vora-models-')), file = join(dataHome, 'vora-models.json')
  if (kept) writeFileSync(file, JSON.stringify(kept))
  const sent = [], world = { user, answer, signedIn, down: false, asked: 0 }
  const engine = http.createServer(async (req, res) => {
    let body = ''
    for await (const part of req) body += part
    sent.push({ authorization: req.headers.authorization, ...JSON.parse(body) })
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    for (const row of [{ choices: [{ index: 0, delta: { content: 'hi' } }] }, { choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }, { choices: [], usage: { prompt_tokens: 3, completion_tokens: 1 } }]) res.write(`data: ${JSON.stringify({ id: 'x', ...row })}\n\n`)
    res.end('data: [DONE]\n\n')
  }).listen(0, '127.0.0.1')
  await once(engine, 'listening')
  const routes = new Map()
  const ctx = {
    logger: console, get: () => undefined,
    plugin({ apply }) {
      apply({ llm: { registerAdapter(names, adapter) {
        for (const name of names) { assert(!routes.has(name)); routes.set(name, adapter) }
        return { replace: next => assert.deepEqual(next, names) }
      } } })
      return { then: done => { done() }, dispose: async () => routes.clear() }
    },
  }
  const models = await createVoraModels({
    ctx, runtime, dataHome, origin: 'https://vora.test',
    account: { get signedIn() { return world.user !== null }, view: () => ({ account: { id: world.user } }), accessToken: async () => 'vmcp_at_' + world.user },
    desktop: async operation => { assert.equal(operation, 'models/relay'); return { url: `http://127.0.0.1:${engine.address().port}/v1`, key: 'local', signedIn: world.signedIn } },
    async fetch(url, { headers }) {
      world.asked++
      if (world.down) throw TypeError('fetch failed')
      assert.equal(headers.authorization, 'Bearer vmcp_at_' + world.user)
      return Response.json({ code: 0, data: url.endsWith('/usage') ? { spent_cny: 5, limit_cny: 20, requests: 2, resets_at: 1_800_000_000 } : world.answer })
    },
  })
  t.after(async () => { await models.close(); engine.closeAllConnections(); engine.close(); rmSync(dataHome, { recursive: true, force: true }) })
  return { models, world, routes, sent, file }
}

test('An account they are open to has them, and a request carries what the models need', async t => {
  const { models, routes, sent, file } = await setup(t)
  assert.deepEqual(await models.view(), { state: 'open', usage: { usedPercent: 25, resetsAt: 1_800_000_000_000 } })
  const adapter = routes.get('vora')
  assert.deepEqual(adapter.providerInfo('vora'), { id: 'vora', name: 'Vora' })
  assert.deepEqual((await adapter.listModels('vora')).map(({ id, name }) => [id, name]), [[flash.id, flash.name], [kimi.id, kimi.name]])
  const efforts = async id => (await adapter.resolveModel('vora', id)).reasoning
  assert.deepEqual((await efforts(flash.id)).efforts.map(row => row.id), ['off', 'low', 'high', 'max'])
  assert.deepEqual((await efforts(kimi.id)).efforts.map(row => row.id), ['low', 'medium', 'high', 'xhigh', 'max'])
  assert.equal((await efforts(kimi.id)).defaultEffort, 'high')
  const say = async options => { for await (const chunk of adapter.stream({ provider: 'vora', model: flash.id, system: 's', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }], signal: new AbortController().signal, ...options })) if (chunk.type === 'finish') assert.equal(chunk.reason.kind, 'stop', JSON.stringify(chunk)) }
  await say({ reasoningEffort: 'off' })
  await say({ reasoningEffort: 'max' })
  assert.deepEqual(sent.map(row => [row.authorization, row.model, row.reasoning_effort, row.max_completion_tokens, row.messages[0].role]), [['Bearer local', flash.id, 'none', 32_000, 'system'], ['Bearer local', flash.id, 'max', 32_000, 'system']])
  assert(!readFileSync(file, 'utf8').includes('local'))
})

test('Everyone else has none', async t => {
  const closed = await setup(t, { answer: { available: false, models: [] } })
  assert.deepEqual(await closed.models.view(), { state: 'closed', usage: null })
  assert.equal(closed.routes.size, 0)
  const guest = await setup(t, { user: null })
  assert.equal((await guest.models.view()).state, 'signed-out')
  assert.equal(guest.world.asked, 0)
  const older = await setup(t, { signedIn: false })
  assert.equal((await older.models.view()).state, 'sign-in')
  assert.equal(older.routes.size, 0)
})

test('They come and go with the account and with what Vora says', async t => {
  const { models, world, routes, file } = await setup(t)
  await models.view()
  world.user = null
  models.accountChanged()
  await until(() => !routes.size)
  assert(!existsSync(file))
  // Another account, and Vora does not answer: the ones of the first do not come back.
  world.user = 'b'
  world.down = true
  models.accountChanged()
  assert.equal((await models.view()).state, 'unknown')
  assert.equal(routes.size, 0)
  world.down = false
  assert.equal((await models.view()).state, 'open')
  world.answer = { available: true, models: [flash] }
  await models.view()
  assert.equal((await routes.get('vora').listModels('vora')).length, 1)
  world.down = true
  assert.deepEqual(await models.view(), { state: 'open', usage: null })
  world.down = false
  world.answer = { available: false, models: [] }
  assert.equal((await models.view()).state, 'closed')
  assert.equal(routes.size, 0)
})

test('The last list serves until Vora has answered, and only its own account', async t => {
  const mine = await setup(t, { kept: { owner: 'a', models: [flash] }, answer: { available: true, models: [flash] } })
  assert(mine.models.open)
  assert.equal(mine.routes.size, 1)
  const other = await setup(t, { kept: { owner: 'b', models: [flash] }, answer: { available: false, models: [] } })
  assert(!other.models.open)
  const damaged = await setup(t, { kept: { owner: 'a', models: [{ id: 1 }] } })
  assert.equal((await damaged.models.view()).state, 'open')
})
