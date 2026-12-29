import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { EDIT, GENERATE } from './model/models.mjs'
import { createGenerator, GUARD } from './generator.mjs'

const operation = { parameters: { n: { type: 'integer', min: 1, max: 4, default: 1 } } }
const settings = { enabled: true, model: 'm', capabilities: JSON.stringify({ schema_version: 1, models: [{ model: 'm', operations: { [GENERATE]: operation, [EDIT]: operation } }] }) }
const coded = code => Object.assign(new Error(code), { code })
const turn = async () => { for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve)) }

/** A Vora that makes one generation a token, whatever becomes of its answers. */
let vora, storage
beforeEach(() => {
  const kept = new Map()
  storage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value) } }
  vora = { made: new Map(), sent: [], lose: 0, refuse: null, balance: 100, facts: [], reads: 0 }
})
async function request(operation, payload) {
  if (operation === 'canvas/board/facts') { vora.facts.push(payload.files); return { files: payload.files.map(file => ({ ...file, size: 5, type: 'image/png' })) } }
  if (operation === 'canvas/board/quote') { vora.sent.push(payload); return { amount: 3, list: 3, breakdown: null } }
  vora.sent.push(payload)
  if (vora.lose === 'before') throw coded('offline')
  if (vora.refuse) return { refusal: vora.refuse }
  if (!vora.made.has(payload.clientToken)) vora.made.set(payload.clientToken, { generation_id: 'g' + (vora.made.size + 1), status: 'queued' })
  if (vora.lose > 0) { vora.lose--; throw coded('offline') }
  return { generation: vora.made.get(payload.clientToken) }
}
function setup(more = {}) {
  const node = { id: 'n', type: 'generate', data: { draft: { segments: ['猫'] } } }
  const page = { nodes: [node], edges: [] }
  const adopted = []
  const document = { canvasId: 'c', node: id => page.nodes.find(item => item.id === id), getSnapshot: () => ({ ...page, settings, canvas: { projectId: 'p' } }), adopt: (id, task) => adopted.push([id, task.generation_id]), readModels: async () => { page.read = true } }
  return { page, node, adopted, generator: createGenerator({ document, request, balance: async () => { vora.reads++; return vora.balance }, label: n => '图' + n, storage, waits: [1, 1], ...more }) }
}

test('Pressing twice makes one generation, and its node gets it', async () => {
  const { generator, adopted } = setup()
  assert.deepEqual(await Promise.all([generator.generate('n'), generator.generate('n')]), [true, false])
  assert.equal(await generator.generate('n'), false)
  assert.deepEqual([vora.made.size, adopted], [1, [['n', 'g1']]])
  await new Promise(resolve => setTimeout(resolve, GUARD + 50))
  assert.equal(await generator.generate('n'), true)
  assert.equal(vora.made.size, 2)
})

test('An answer that is lost is asked for again under the same token', async () => {
  const { generator, adopted } = setup()
  vora.lose = 2
  assert.equal(await generator.generate('n'), true)
  assert.deepEqual([vora.sent.length, vora.made.size, adopted], [3, 1, [['n', 'g1']]])
})

test('A press nobody could answer is the same one when it is repeated, after a restart too', async () => {
  const first = setup()
  vora.lose = 3
  assert.equal(await first.generator.generate('n'), false)
  assert.equal(first.generator.get().notices.n.reason, 'unconfirmed')
  const { generator, adopted } = setup()
  assert.equal(await generator.generate('n'), true)
  assert.deepEqual([vora.made.size, adopted], [1, [['n', 'g1']]])
})

test('Other content is another press', async () => {
  const { generator, page } = setup()
  vora.lose = 'before'
  await generator.generate('n')
  vora.lose = 0
  page.nodes[0] = { ...page.nodes[0], data: { draft: { segments: ['狗'] } } }
  await generator.generate('n')
  assert.equal(new Set(vora.sent.map(item => item.clientToken)).size, 2)
  assert.equal(vora.made.size, 1)
})

test('A refusal is said once, sent once, and leaves nothing owed', async () => {
  const { generator } = setup()
  vora.refuse = { reason: 'credits' }
  vora.balance = 1
  assert.equal(await generator.generate('n', { amount: 3 }), false)
  const { need, has, reason } = generator.get().notices.n
  assert.deepEqual([reason, need, has, vora.sent.length], ['credits', 3, 1, 1])
  assert.equal(storage.getItem('canvasPresses'), '{}')
  generator.dismiss('n')
  assert.deepEqual(generator.get().notices, {})
})

test('A short balance is read again before a press is held back', async () => {
  const { generator } = setup()
  vora.balance = 1
  await generator.credits()
  assert.equal(await generator.generate('n', { amount: 3 }), false)
  assert.equal(vora.sent.length, 0)
  vora.balance = 50
  assert.equal(await generator.generate('n', { amount: 3 }), true)
})

test('A refused picture is found by its place, and a model that asks for more is read again', async () => {
  const { generator, page } = setup()
  page.nodes.push({ id: 'a', type: 'media', data: { asset: { kind: 'upload', id: 'u' } } })
  page.edges.push({ id: 'e', source: 'a', target: 'n' })
  vora.refuse = { reason: 'input', index: 1, issue: 'too_large', limit: 9, type: 'image/png' }
  await generator.generate('n')
  assert.deepEqual([generator.get().notices.n.edge, generator.get().notices.n.issue.limit], ['e', 9])
  vora.refuse = { reason: 'plan', model: 'm', need: 'pro' }
  await generator.generate('n')
  assert.equal(page.read, true)
})

test('A failed picture is made again once, however often it is pressed', async () => {
  const { generator, adopted } = setup()
  vora.lose = 1
  assert.deepEqual(await Promise.all([generator.retry('n', 'g0', 1), generator.retry('n', 'g0', 1)]), [true, false])
  assert.deepEqual([vora.made.size, adopted, generator.get().retrying], [1, [['n', 'g1']], {}])
  vora.lose = 'before'
  await generator.retry('n', 'g0', 2)
  assert.equal(generator.get().retrying['g0:2'], 'unconfirmed')
})

test('Leaving waits for a press under way', async () => {
  const { generator, adopted } = setup()
  void generator.generate('n')
  await generator.idle()
  assert.equal(adopted.length, 1)
})

test('A price and the facts of a file are asked for once', async () => {
  let time = 1000
  const { generator } = setup({ now: () => time })
  const what = { model: 'm', parameters: {}, references: 0 }
  await generator.quote(what)
  await generator.quote(what)
  assert.equal(vora.sent.length, 1)
  time += 61_000
  await generator.quote(what)
  assert.equal(vora.sent.length, 2)
  const file = { kind: 'image', asset: { kind: 'upload', id: 'u' } }
  generator.learn([file, { ...file, kind: 'text' }])
  generator.learn([file])
  await turn()
  assert.deepEqual([vora.facts, generator.get().facts], [[[{ kind: 'upload', id: 'u' }]], { 'upload:u': { size: 5, type: 'image/png' } }])
})
