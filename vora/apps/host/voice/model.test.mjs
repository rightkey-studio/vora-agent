import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createDictations } from './dictation.mjs'
import { createModel } from './model.mjs'

const BIG = randomBytes(400_000), SMALL = randomBytes(900)
const file = (name, data) => ({ name, size: data.length, sha256: createHash('sha256').update(data).digest('hex') })
const FILES = [file('model.onnx', BIG), file('tokens.txt', SMALL)]
const TOTAL = BIG.length + SMALL.length

async function setUp(t, { sources = ['a'], freeBytes = async () => 1e12 } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'vora-model-')), asked = [], seen = [], site = { answer: null }
  const server = createServer((request, response) => {
    const [, source, name] = request.url.split('/'), data = name === 'tokens.txt' ? SMALL : BIG
    const from = Number(/bytes=(\d+)-/u.exec(request.headers.range ?? '')?.[1] ?? 0)
    asked.push(`${source}/${name}@${from}`)
    if (site.answer?.({ source, name, from, data, response })) return
    response.writeHead(from ? 206 : 200, from ? { 'content-range': `bytes ${from}-${data.length - 1}/${data.length}` } : {}).end(data.subarray(from))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const make = () => createModel({ home, files: FILES, sources: sources.map(name => `http://127.0.0.1:${server.address().port}/${name}/`), freeBytes, emit: view => seen.push(view) })
  const model = make(), made = [model]
  t.after(async () => { await Promise.all(made.map(one => one.close())); server.closeAllConnections(); server.close(); rmSync(home, { recursive: true, force: true }) })
  const settled = async (one = model) => { while (['downloading', 'checking'].includes(one.view().phase)) await delay(5); return one.view() }
  return { home, model, make: () => { const next = make(); made.push(next); return next }, asked, seen, site, settled }
}
/** Sends the first half and then nothing, so that the download stands still. */
const half = sent => ({ name, response, data }) => {
  if (name !== 'model.onnx') return false
  response.writeHead(200).write(data.subarray(0, 200_000))
  sent?.(response)
  return true
}
const until = async done => { while (!done()) await delay(5) }

test('a download reports how far it is and counts only once both files are checked', async t => {
  const { model, seen, settled } = await setUp(t)
  assert.deepEqual(model.view(), { phase: 'missing', loaded: 0, total: TOTAL })
  assert.equal(model.download().phase, 'downloading')
  model.download()
  assert.deepEqual(await settled(), { phase: 'ready', loaded: TOTAL, total: TOTAL })
  assert.ok(seen.some(view => view.phase === 'checking'))
  assert.deepEqual(readFileSync(join(model.directory, 'model.onnx')), BIG)
  assert.deepEqual(readdirSync(model.directory).sort(), ['model.onnx', 'tokens.txt'])
  assert.equal(await model.check(), true)
  assert.deepEqual(await model.remove(), { phase: 'missing', loaded: 0, total: TOTAL })
  assert.equal(existsSync(model.directory), false)
})

test('cancelling drops what was brought, and it can be started again', async t => {
  const { model, site, settled } = await setUp(t)
  site.answer = half()
  model.download()
  await until(() => model.view().loaded === 200_000)
  assert.deepEqual(await model.remove(), { phase: 'missing', loaded: 0, total: TOTAL })
  site.answer = null
  model.download()
  assert.equal((await settled()).phase, 'ready')
})

test('what an earlier run left is not taken for the model and is continued', async t => {
  const { model, make, asked, site, settled } = await setUp(t)
  site.answer = half()
  model.download()
  await until(() => model.view().loaded === 200_000)
  await model.close()
  const next = make()
  assert.deepEqual([next.ready(), next.view()], [false, { phase: 'missing', loaded: 200_000, total: TOTAL }], 'it does not go on by itself')
  site.answer = null
  next.download()
  assert.equal((await settled(next)).phase, 'ready')
  assert.deepEqual(asked, ['a/model.onnx@0', 'a/model.onnx@200000', 'a/tokens.txt@0'])
})

test('a line that breaks off is taken up again, and a dead one keeps what there is', { timeout: 20_000 }, async t => {
  const { model, asked, site, settled } = await setUp(t)
  let broken = 0
  site.answer = call => {
    if (broken++) { call.response.destroy(); return true }
    return half(response => setTimeout(() => response.destroy(), 50))(call)
  }
  model.download()
  const { reason, loaded, phase } = await settled()
  assert.deepEqual([phase, reason, loaded], ['missing', 'offline', 200_000])
  assert.deepEqual(asked, ['a/model.onnx@0', 'a/model.onnx@200000'])
  site.answer = null
  assert.equal(model.download().reason, undefined)
  assert.equal((await settled()).phase, 'ready')
})

test('a server that ignores the range sends the file from its start', async t => {
  const { model, site, settled } = await setUp(t)
  await model.close()
  site.answer = half()
  model.download()
  await until(() => model.view().loaded === 200_000)
  await model.close()
  site.answer = ({ response, data }) => { response.writeHead(200).end(data); return true }
  model.download()
  assert.equal((await settled()).phase, 'ready')
  assert.deepEqual(readFileSync(join(model.directory, 'model.onnx')), BIG)
})

test('a file that is not the right one is removed, whether its content or its length is wrong', async t => {
  const { model, site, settled } = await setUp(t)
  for (const wrong of [randomBytes(BIG.length), Buffer.concat([BIG, SMALL])]) {
    site.answer = ({ response }) => { response.writeHead(200).end(wrong); return true }
    model.download()
    assert.deepEqual(await settled(), { phase: 'missing', loaded: 0, total: TOTAL, reason: 'corrupt' })
    assert.deepEqual(readdirSync(model.directory), [])
  }
  site.answer = null
  model.download()
  assert.equal((await settled()).phase, 'ready')
})

test('the second source steps in for the first, and goes on where that one ended', async t => {
  const { model, asked, site, settled } = await setUp(t, { sources: ['a', 'b'] })
  let first = true
  site.answer = call => {
    if (call.source !== 'a') return false
    if (first) { first = false; return half(response => setTimeout(() => response.destroy(), 50))(call) }
    call.response.writeHead(503).end()
    return true
  }
  model.download()
  assert.equal((await settled()).phase, 'ready')
  assert.deepEqual(asked, ['a/model.onnx@0', 'a/model.onnx@200000', 'b/model.onnx@200000', 'b/tokens.txt@0'])
  await model.remove()
  site.answer = ({ response }) => { response.writeHead(404).end(); return true }
  model.download()
  assert.equal((await settled()).reason, 'unavailable')
})

test('a disk without room is told before anything is fetched', async t => {
  let free = 50 * 1024 * 1024 + 900
  const { model, asked, settled } = await setUp(t, { freeBytes: async () => free })
  model.download()
  assert.deepEqual(await settled(), { phase: 'missing', loaded: 0, total: TOTAL, reason: 'disk', short: BIG.length })
  assert.deepEqual(asked, [])
  free = 1e12
  model.download()
  assert.equal((await settled()).phase, 'ready')
})

test('a dictation needs the model, belongs to its ID, and a damaged model is told from a recognizer that cannot run', async t => {
  const { home, model, settled } = await setUp(t)
  const events = [], engine = { warm() {}, closed: 0, async close() { engine.closed++ }, async transcribe(sound) { if (engine.broken) throw Object.assign(new Error('gone'), { code: 'voice-engine' }); return `${sound.length}。` } }
  const { request } = createDictations({ home, emit: event => events.push(event), model, engine })
  const sound = Buffer.concat([Buffer.alloc(1), Buffer.from(new Int16Array(16_000).fill(9).buffer)]).subarray(1)
  await assert.rejects(request('voice/dictation/open', { id: 'one' }), { code: 'voice-model-missing' })
  await request('voice/model/download', {})
  await settled()
  await request('voice/dictation/open', { id: 'one' })
  await request('voice/dictation/audio', { id: 'one', audio: sound })
  await until(() => events.some(event => event.type === 'voice.dictation'))
  assert.deepEqual(events.at(-1), { type: 'voice.dictation', id: 'one', text: '16000' })
  assert.deepEqual(await request('voice/dictation/finish', { id: 'one' }), { text: '16000。' })
  await assert.rejects(request('voice/dictation/audio', { id: 'one', audio: sound }), { code: 'not-found' })

  await request('voice/dictation/open', { id: 'two' })
  await request('voice/dictation/cancel', { id: 'one' })
  await request('voice/dictation/audio', { id: 'two', audio: sound })
  await request('voice/dictation/cancel', { id: 'two' })
  await assert.rejects(request('voice/dictation/finish', { id: 'two' }), { code: 'not-found' })

  const say = async id => { await request('voice/dictation/open', { id }); await request('voice/dictation/audio', { id, audio: sound }); return request('voice/dictation/finish', { id }) }
  engine.broken = true
  await assert.rejects(say('three'), { code: 'voice-engine' })
  assert.equal(model.ready(), true)
  writeFileSync(join(model.directory, 'tokens.txt'), randomBytes(SMALL.length))
  await assert.rejects(say('four'), { code: 'voice-model-missing' })
  assert.equal(model.view().reason, 'corrupt')
  await request('voice/model/remove', {})
  assert.equal(engine.closed, 1)
})
