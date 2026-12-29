/** Every answer here is made up: no Vora takes part and nothing is charged. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCanvas } from './index.mjs'
import { toolRefusalOf } from './tools.mjs'

const origin = 'https://vora.test'
const answers = (data, status = 200, code = 0, message = '') => Response.json({ code, message, data }, { status })
function setup(answer) {
  const sent = []
  const account = { view: () => ({ status: 'signed-in', account: { id: 'u' } }), accessToken: async () => 'secret-token' }
  const fetch = async (address, { method, body }) => { sent.push([method, String(address).slice(origin.length), body && JSON.parse(body)]); return answer() }
  return { sent, call: createCanvas({ account, origin, fetch, emit() {} }) }
}
const source = { kind: 'upload', id: 'u1' }
const run = { canvasId: 'c', projectId: 'p', nodeId: 'n', clientToken: 'token-1', tool: 'upscale', source, parameters: { factor: '2' } }

test('A tool is told with what it takes', async () => {
  const world = setup(() => answers({ tools: [{ tool: 'upscale', available: true, charged: true, provider: 'x', parameters: [{ name: 'face_strength', kind: 'number', min: 0, max: 1, step: .1, default_value: '0.8', when: { face_enhancement: 'true' } }, { name: 'factor', kind: 'enum', values: ['2', '4'], default_value: '2' }] }] }))
  assert.deepEqual(await world.call('canvas/board/tools', {}), { tools: [{ tool: 'upscale', available: true, charged: true, parameters: [
    { name: 'face_strength', kind: 'number', values: [], min: 0, max: 1, step: .1, default: '0.8', when: { face_enhancement: 'true' } },
    { name: 'factor', kind: 'enum', values: ['2', '4'], min: 0, max: 0, step: 1, default: '2', when: {} }] }] })
})

test('A run carries the token of its press and where it was started', async () => {
  const world = setup(() => answers({ task: { id: 't1', tool: 'upscale', status: 'queued', source, provider_units: 4 } }))
  assert.deepEqual(await world.call('canvas/board/tool-run', run), { task: { id: 't1', tool: 'upscale', status: 'queued', source, result: null } })
  assert.deepEqual(world.sent, [['POST', '/api/v1/vora/image-tools/tasks', { tool: 'upscale', source, parameters: { factor: '2' }, client_token: 'token-1', origin: { project_id: 'p', canvas_id: 'c', node_id: 'n' } }]])
  for (const wrong of [{ clientToken: '' }, { source: { kind: 'case', id: 'x' } }, { parameters: { factor: 2 } }]) await assert.rejects(world.call('canvas/board/tool-run', { ...run, ...wrong }), { code: 'invalid-argument' })
  assert.equal(world.sent.length, 1)
})

test('A certain refusal is an answer; one that leaves it open whether a run was made is a failure', async () => {
  let reply
  const world = setup(() => reply)
  reply = answers(null, 402, 17001)
  assert.deepEqual(await world.call('canvas/board/tool-run', run), { refusal: { reason: 'credits' } })
  for (const status of [500, 503, 408, 429]) { reply = answers(null, status, 1); await assert.rejects(world.call('canvas/board/tool-run', run), { code: 'vora-unavailable' }) }
  const cases = [[{ status: 507 }, 'storage'], [{ status: 404, code: 14005 }, 'toolUnpriced'], [{ status: 503, message: 'image tool is disabled' }, 'toolOff'], [{ status: 400, message: 'the result would exceed 96 megapixels; choose smaller settings' }, 'toolTooLarge'],
    [{ status: 400, message: 'only PNG, JPEG and WebP images can be edited' }, 'toolKind'], [{ status: 404 }, 'toolSource'], [{ status: 400, message: 'factor' }, 'settings'], [{ status: 409 }, 'refused']]
  for (const [refused, reason] of cases) assert.deepEqual(toolRefusalOf(refused), { reason })
})

test('A price comes with the size of the result, and a free tool costs nothing', async () => {
  let reply = answers({ amount: 12, list_amount: 15, output_width: 2048, output_height: 1024 })
  const world = setup(() => reply)
  const ask = () => world.call('canvas/board/tool-quote', { tool: 'upscale', source, parameters: {} })
  assert.deepEqual(await ask(), { amount: 12, list: 15, breakdown: null, width: 2048, height: 1024 })
  reply = answers({ output_width: 10, output_height: 10 })
  assert.equal((await ask()).amount, 0)
})

test('The room left is told in bytes, or not at all', async () => {
  let reply = answers({ used_bytes: 90, limit_bytes: 100 })
  const world = setup(() => reply)
  assert.deepEqual(await world.call('canvas/board/room', {}), { free: 10 })
  for (const usage of [{ used_bytes: 90, limit_bytes: 0 }, { used_bytes: 90, limit_bytes: 50, unlimited: true }]) { reply = answers(usage); assert.deepEqual(await world.call('canvas/board/room', {}), { free: null }) }
})
