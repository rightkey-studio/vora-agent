/** Every answer here is made up: no Vora takes part and nothing is charged. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCanvas } from './index.mjs'
import { refusalOf } from './generate.mjs'

const origin = 'https://vora.test'
const answers = (status, code = 0, message = 'x', data = null) => Response.json({ code, message, data }, { status })
function setup(answer) {
  const sent = []
  const account = { view: () => ({ status: 'signed-in', account: { id: 'u' } }), accessToken: async () => 'secret-token' }
  const fetch = async (address, { method, body }) => { sent.push([method, String(address).slice(origin.length), body && JSON.parse(body)]); return answer() }
  return { sent, call: createCanvas({ account, origin, fetch, retries: [1, 1], emit() {} }) }
}
const press = { canvasId: 'c', projectId: 'p', nodeId: 'n', clientToken: 'token-1', model: 'image-1', prompt: '一只猫', parameters: { n: '1' }, inputs: [{ kind: 'generation', id: 'f', generationId: 'g' }, { kind: 'upload', id: 'u' }] }

test('A generation carries the token of its press and where it was made', async () => {
  const world = setup(() => answers(200, 0, '', { generation: { generation_id: 'g1', status: 'queued', input: { prompt: '一只猫' }, charged: 5 } }))
  const { generation } = await world.call('canvas/board/generate', press)
  assert.deepEqual([generation.generation_id, 'charged' in generation], ['g1', false])
  assert.deepEqual(world.sent, [['POST', '/api/v1/vora/generations', {
    model: 'image-1', prompt: '一只猫', parameters: { n: '1' }, client_token: 'token-1', origin: { project_id: 'p', canvas_id: 'c', node_id: 'n' },
    image_inputs: [{ kind: 'generation', id: 'f', generation_id: 'g' }, { kind: 'upload', id: 'u' }],
  }]])
  await world.call('canvas/board/retry', { generationId: 'g1', slot: 2, clientToken: 'token-2' })
  assert.deepEqual(world.sent[1], ['POST', '/api/v1/vora/generations/g1/retry', { client_token: 'token-2', slot: 2 }])
  for (const wrong of [{ clientToken: '' }, { inputs: [{ kind: 'upload', id: '../x' }] }, { inputs: [{ kind: 'upload', id: 'x', role: 'other' }] }, { mode: 'other' }, { parameters: { n: 1 } }]) await assert.rejects(world.call('canvas/board/generate', { ...press, ...wrong }), { code: 'invalid-argument' })
  assert.equal(world.sent.length, 2)
})

test('A certain refusal is an answer; one that leaves it open whether something was made is a failure', async () => {
  let reply
  const world = setup(() => reply)
  reply = answers(402, 17001, 'insufficient credits')
  assert.deepEqual(await world.call('canvas/board/generate', press), { refusal: { reason: 'credits' } })
  for (const status of [500, 502, 408, 429]) { reply = answers(status); await assert.rejects(world.call('canvas/board/generate', press), { code: 'vora-unavailable' }) }
  reply = answers(401)
  await assert.rejects(world.call('canvas/board/generate', press), { code: 'signed-out' })
  const offline = createCanvas({ account: { view: () => ({ status: 'signed-in', account: { id: 'u' } }), accessToken: async () => 't' }, origin, fetch: async () => { throw new TypeError('fetch failed') }, emit() {} })
  await assert.rejects(offline('canvas/board/generate', press), { code: 'offline' })
})

test('Every refusal is named without the words of the service', () => {
  const cases = [
    [{ status: 403, code: 23017, message: '{"model":"m","need":"pro"}' }, { reason: 'plan', model: 'm', need: 'pro' }],
    [{ status: 400, code: 23012, message: '{"index":1,"kind":"image","reason":"too_large","size":9,"limit":5,"content_type":"image/png"}' }, { reason: 'input', index: 1, issue: 'too_large', limit: 5, type: 'image/png' }],
    [{ status: 403, code: 1, message: 'prompt_blocked' }, { reason: 'promptBlocked' }],
    [{ status: 403, code: 1, message: 'prompt_review' }, { reason: 'promptReview' }],
    [{ status: 503, code: 1, message: 'content_check_unavailable' }, { reason: 'contentCheck' }],
    [{ status: 503, code: 1, message: 'model_unavailable' }, { reason: 'model' }],
    [{ status: 400, code: 23012, message: '{"index":2,"kind":"video","reason":"duration_unreadable"}' }, { reason: 'input', index: 2, issue: 'unreadable', limit: 0, type: '' }],
    [{ status: 400, code: 23012, message: '{"reason":"too_long","duration_ms":31000,"limit_ms":30000}' }, { reason: 'videosTooLong', limit: 30 }],
    [{ status: 507 }, { reason: 'storage' }], [{ status: 404 }, { reason: 'reference' }], [{ status: 400, code: 23009 }, { reason: 'reference' }],
    [{ status: 400, code: 1, message: 'parameters.size: not allowed' }, { reason: 'settings' }], [{ status: 409, code: 23002 }, { reason: 'refused' }], [{ status: 503 }, null],
  ]
  for (const [refused, reason] of cases) assert.deepEqual(refusalOf(refused), reason)
})

test('A price comes with how it is made up', async () => {
  let reply = answers(200, 0, '', { amount: 8, list_amount: 10, breakdown: { unit: 'image', unit_amount: 4, unit_list: 5, discount_rate: .8, count: 2, conditions: { resolution: '2K' }, reference_images: 1, reference_amount: 0, prices: [{ conditions: { resolution: '2K' }, amount: 5, discount_rate: .8 }] } })
  const world = setup(() => reply)
  const quote = await world.call('canvas/board/quote', { model: 'image-1', parameters: { n: '2' }, references: 1 })
  assert.deepEqual([quote.amount, quote.list, quote.breakdown.unitAmount, quote.breakdown.prices[0]], [8, 10, 4, { conditions: { resolution: '2K' }, amount: 5, rate: .8, referenceAmount: 0 }])
  assert.deepEqual(world.sent[0][2], { model: 'image-1', parameters: { n: '2' }, edit: true, reference_images: 1 })
  reply = answers(200, 0, '', { amount: 'free' })
  await assert.rejects(world.call('canvas/board/quote', { model: 'image-1', parameters: {}, references: 0 }), { code: 'vora-unavailable' })
})

test('Facts of files leave out their addresses and the files that cannot be read', async () => {
  const world = setup(() => answers(200, 0, '', { files: [{ kind: 'upload', id: 'a', size_bytes: 7, content_type: 'image/png', url: 'https://storage.test/a' }, { kind: 'upload', id: 'b' }] }))
  assert.deepEqual(await world.call('canvas/board/facts', { files: [{ kind: 'upload', id: 'a' }, { kind: 'upload', id: 'b' }] }), { files: [{ kind: 'upload', id: 'a', size: 7, type: 'image/png' }] })
})

test('A video goes out with its mode and what each file is, and is priced by the videos it is given', async () => {
  let reply = answers(200, 0, '', { generation: { generation_id: 'g1', status: 'running', progress: [{ slot: 0, progress: 40, upstream: 'x' }] } })
  const world = setup(() => reply)
  const inputs = [{ kind: 'upload', id: 'v', role: 'edit_video' }]
  const { generation } = await world.call('canvas/board/generate', { ...press, mode: 'edit', inputs })
  assert.deepEqual(generation.progress, [{ slot: 0, progress: 40 }])
  assert.deepEqual([world.sent[0][2].mode, world.sent[0][2].image_inputs], ['edit', inputs])
  reply = answers(200, 0, '', { amount: 30, list_amount: 30, breakdown: { unit: 'second', unit_amount: 3, unit_list: 3, count: 1, seconds: 5, reference_seconds: 5, prices: [] } })
  const quote = await world.call('canvas/board/quote', { model: 'v', parameters: {}, mode: 'edit', inputs })
  assert.deepEqual([quote.breakdown.unit, quote.breakdown.seconds, quote.breakdown.referenceSeconds], ['second', 5, 5])
  assert.deepEqual(world.sent[1][2], { model: 'v', parameters: {}, mode: 'edit', reference_inputs: inputs })
  reply = answers(400, 23012, '{"index":1,"kind":"video","reason":"duration_unreadable"}')
  assert.equal((await world.call('canvas/board/quote', { model: 'v', parameters: {}, mode: 'edit', inputs })).refusal.issue, 'unreadable')
  reply = answers(400, 1, 'bad')
  await assert.rejects(world.call('canvas/board/quote', { model: 'v', parameters: {}, mode: 'edit', inputs }))
})
