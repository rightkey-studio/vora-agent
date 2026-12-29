/** Every answer here is made up: no Vora, storage or sign-in takes part. */
import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pictureSource } from '../../../packages/client-api/canvas.mjs'
import { appMedia } from '../app-media.mjs'
import { createCanvas } from './index.mjs'
import { serverEvents } from './stream.mjs'
import { createThumbnails } from './thumbnails.mjs'

const origin = 'https://vora.test'
const storage = 'https://storage.test/'
const json = (data, status = 200, code = 0, message = 'x') => Response.json({ code, message, data }, { status })
const until = async check => { for (let i = 0; i < 400; i++) { if (check()) return; await new Promise(resolve => setTimeout(resolve, 5)) } assert.fail('never happened: ' + check) }

/** An event stream written by the test. */
function channel() {
  let controller
  const encoder = new TextEncoder()
  let closed = false
  const body = new ReadableStream({ start(value) { controller = value }, cancel() { closed = true } })
  return { reply: () => new Response(body, { headers: { 'content-type': 'text/event-stream; charset=utf-8' } }),
    write: text => controller.enqueue(encoder.encode(text)), end: () => controller.close(), closed: () => closed }
}
const event = (revision, changes = []) => `id: ${revision}\nevent: canvas\ndata: ${JSON.stringify({ revision, kind: 'ops', actor: { kind: 'agent', id: 'a' }, changes, created_at: 1 })}\n\n`

function setup(routes = {}, options = {}) {
  const seen = { vora: [], storage: [], events: [] }
  const user = { id: 'user-1', status: 'signed-in' }
  const world = { seen, user, serve: () => new Response('picture', { headers: { 'content-type': 'image/webp' } }) }
  const account = { view: () => ({ status: user.status, account: user.status === 'signed-in' ? { id: user.id } : undefined }), accessToken: async () => 'secret-token' }
  async function fetch(address, request) {
    const url = String(address)
    if (url.startsWith(storage)) { seen.storage.push(url); return world.serve(url, request) }
    const path = url.slice((origin + (url.startsWith(origin + '/api/v1/vora/') ? '/api/v1/vora' : '/api/v1')).length), body = request.body && JSON.parse(request.body)
    seen.vora.push({ method: request.method, path, body, headers: request.headers })
    if (path === '/access-urls') return json({ files: body.items.map(item => ({ ...item, url: storage + item.id, expires_at: Date.now() / 1000 + 1800 })) })
    const route = routes[request.method + ' ' + path.split('?')[0]]
    assert(route, request.method + ' ' + path)
    return route(body, path, request)
  }
  return Object.assign(world, { call: createCanvas({ account, origin, fetch, retries: [1, 1], follow: { retry: 5, stale: 200 }, emit: message => seen.events.push(message), ...options }) })
}
const draw = async (world, id, signal) => {
  const reply = await appMedia(new Request('vora-ui://app' + pictureSource({ kind: 'upload', id, file: id }, 512), { signal }), { request: world.call })
  return [await reply.text(), reply.headers.get('content-type')]
}

test('An open canvas brings its nodes as they are stored, unknown ones included', async () => {
  const nodes = [{ id: 'n', type: 'storyboard', position: { x: 1, y: 2 }, data: { shots: [1] }, creator: { kind: 'human', id: 'u' } }]
  const world = setup({ 'GET /canvases/c': () => json({ canvas: { canvas_id: 'c', project_id: 'p', name: '主视觉', revision: 7, nodes, edges: [], viewport: { x: 0, y: 0, zoom: 1 }, history: '{}' } }) })
  const board = await world.call('canvas/board/read', { canvasId: 'c' })
  assert.deepEqual([board.canvas.name, board.revision, board.nodes, board.history], ['主视觉', 7, nodes, '{}'])
})

test('A change goes out as operations, and a refusal says what it is about', async () => {
  let answer = () => json({ event: { revision: 8, kind: 'ops', changes: [], undoable: true } })
  const world = setup({ 'POST /canvases/c/ops': () => answer() })
  const change = { canvasId: 'c', ops: [{ op: 'remove_node', node_id: 'n' }], viewport: { x: 1, y: 2, zoom: .5 } }
  assert.deepEqual(await world.call('canvas/board/commit', change), { event: { revision: 8, kind: 'ops', changes: [] } })
  assert.deepEqual(world.seen.vora[0].body, { ops: change.ops, viewport: change.viewport })
  for (const [status, errno, code] of [[400, 23009, 'invalid-reference'], [413, 23010, 'too-large'], [413, 1, 'too-large'], [409, 23013, 'group-running'], [409, 23005, 'version-conflict'], [400, 1, 'invalid-argument']]) {
    answer = () => json(null, status, errno)
    await assert.rejects(world.call('canvas/board/commit', change), { code })
  }
  await assert.rejects(world.call('canvas/board/commit', { ...change, ops: [] }), { code: 'invalid-argument' })
})

test('Results are asked for a hundred at a time and come without storage names', async () => {
  const world = setup({
    'POST /generations/lookup': ({ ids }) => json({ generations: ids.map(id => ({ generation_id: id, status: 'succeeded', input: { prompt: 'long', n: 1, parameters: { resolution: '2K' } }, images: [{ file_id: 'f', object_id: 'o', sha256: 's', content_type: 'image/png', width: 3, height: 4 }], charged: 5 })) }),
    'POST /image-tools/tasks/lookup': () => json({ tasks: [{ id: 't', tool: 'convert', status: 'succeeded', source: { kind: 'upload', id: 'u' }, result: { kind: 'upload', id: 'r' }, output_width: 3 }] }),
  })
  const { generations, tasks } = await world.call('canvas/board/results', { generations: Array.from({ length: 130 }, (_, index) => 'g' + index), tasks: ['t'] })
  assert.deepEqual([generations.length, world.seen.vora.length], [130, 3])
  assert.deepEqual(generations[0], { generation_id: 'g0', status: 'succeeded', input: { n: 1, prompt: 'long', parameters: { resolution: '2K' } }, images: [{ file_id: 'f', content_type: 'image/png', width: 3, height: 4 }], failures: [] })
  assert.deepEqual(tasks[0], { id: 't', tool: 'convert', status: 'succeeded', output_width: 3, source: { kind: 'upload', id: 'u' }, result: { kind: 'upload', id: 'r' } })
})

test('The words of a text node are made once, however often they are asked for', async () => {
  const world = setup({ 'POST /texts': body => json({ text: { text_id: 't', title: body.title, body: body.body } }) })
  assert.deepEqual(await world.call('canvas/board/text', { canvasId: 'c', nodeId: 'n-1', title: '文本', body: 'a' }), { text: { id: 't', title: '文本', body: 'a' } })
  assert.equal(world.seen.vora[0].body.client_token, 'canvas:c:n-1')
})

test('Server-sent events are read across chunks, with comments and retry lines left out', async () => {
  const text = 'retry: 3000\n\n: hello\n\nid: 1\nevent: canvas\ndata: {"a":"画"}\n\nevent: ping\ndata: {}\n\n'
  const bytes = new TextEncoder().encode(text)
  const body = new ReadableStream({ start(controller) { for (const byte of bytes) controller.enqueue(new Uint8Array([byte])); controller.close() } })
  assert.deepEqual(await Array.fromAsync(serverEvents(body)), [{ event: 'canvas', data: '{"a":"画"}' }, { event: 'ping', data: '{}' }])
})

test('A followed canvas passes on what others change, once each, and goes on from there after a break', async () => {
  const lines = [channel(), channel()]
  const world = setup({ 'GET /canvases/c/events/stream': () => lines.shift().reply() })
  const [first, second] = lines
  await world.call('canvas/board/follow', { canvasId: 'c', after: 3 })
  first.write(event(3) + event(4, [{ op: 'remove_node', node_id: 'n' }]) + 'event: presence\ndata: {"node_ids":["n"]}\n\n')
  await until(() => world.seen.events.length === 2)
  assert.deepEqual(world.seen.events, [
    { type: 'canvas.board', canvasId: 'c', kind: 'event', event: { revision: 4, kind: 'ops', actor: { kind: 'agent', id: 'a' }, changes: [{ op: 'remove_node', node_id: 'n' }] } },
    { type: 'canvas.board', canvasId: 'c', kind: 'presence', presence: { node_ids: ['n'] } }])
  first.end()
  await until(() => world.seen.vora.length === 2)
  assert.deepEqual(world.seen.vora.map(item => item.path.split('?')[1]), ['after=3', 'after=4'])
  second.write(event(4) + event(5))
  await until(() => world.seen.events.length === 3)
  assert.equal(world.seen.events[2].event.revision, 5)
  await world.call('canvas/board/unfollow', { canvasId: 'other' })
  assert.equal(second.closed(), false)
  await world.call('canvas/board/unfollow', { canvasId: 'c' })
  await until(() => second.closed())
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.equal(world.seen.events.length, 3)
  assert(!/secret/.test(JSON.stringify(world.seen.events)))
})

test('Leaving the app waits for an open canvas to be written, and not for a page that does not answer', async () => {
  const canvas = { canvas_id: 'c', project_id: 'p', name: 'x', revision: 1, nodes: [], edges: [] }
  const world = setup({ 'GET /canvases/c': () => json({ canvas }) }, { settle: 60 })
  await world.call.settle()
  assert.deepEqual(world.seen.events, [])
  await world.call('canvas/board/read', { canvasId: 'c' })
  let left = false
  const leaving = world.call.settle().then(() => { left = true })
  await new Promise(resolve => setTimeout(resolve, 15))
  assert.deepEqual([world.seen.events, left], [[{ type: 'canvas.board', kind: 'leaving' }], false])
  await world.call('canvas/board/settled', {})
  await leaving
  await world.call.settle()
})

test('A silent connection is given up, and a canvas that is gone ends the following', async () => {
  let turn = 0
  const world = setup({ 'GET /canvases/c/events/stream': () => ++turn === 1 ? channel().reply() : json(null, 404, 1) })
  await world.call('canvas/board/follow', { canvasId: 'c', after: 0 })
  await until(() => world.seen.events.length === 1)
  assert.deepEqual(world.seen.events, [{ type: 'canvas.board', canvasId: 'c', kind: 'ended', code: 'not-found' }])
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.equal(turn, 2)
})

test('Changing account stops the following', async () => {
  const line = channel()
  const world = setup({ 'GET /canvases/c/events/stream': () => line.reply() })
  await world.call('canvas/board/follow', { canvasId: 'c', after: 0 })
  await until(() => world.seen.vora.length === 1)
  world.call.accountChanged({ owner: 'user-2' })
  await until(() => line.closed())
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.deepEqual([world.seen.events, world.seen.vora.length], [[], 1])
})

test('Thumbnails are read a few at a time, and one no longer wanted leaves the line', async () => {
  const world = setup()
  let now = 0, most = 0
  const gates = []
  world.serve = () => new Promise(resolve => { most = Math.max(most, ++now); gates.push(() => { now--; resolve(new Response('picture', { headers: { 'content-type': 'image/webp' } })) }) })
  const gone = new AbortController()
  const drawn = Array.from({ length: 30 }, (_, index) => draw(world, 'u' + index, index === 20 ? gone.signal : undefined).catch(error => error.code ?? error.name))
  await until(() => gates.length === 12)
  gone.abort()
  for (let served = 0; served < 29; served++) { await until(() => gates.length > served); gates[served]() }
  const answers = await Promise.all(drawn)
  assert.deepEqual([most, world.seen.storage.length, answers.filter(item => item[0] === 'picture').length], [12, 29, 29])
})

test('Thumbnails outlive the app for the account they belong to, and go with it', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'canvas-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const run = async owner => { const world = setup({}, { folder }); world.user.id = owner; world.call.accountChanged({ owner }); return world }
  assert.deepEqual(await draw(await run('user-1'), 'u'), ['picture', 'image/webp'])
  let kept = []
  for (let i = 0; i < 100 && !kept.length; i++) { const [account] = await readdir(folder); kept = account ? (await readdir(join(folder, account))).filter(name => name.length === 40) : []; await new Promise(resolve => setTimeout(resolve, 5)) }
  assert.equal(kept.length, 1)
  const again = await run('user-1')
  assert.deepEqual([await draw(again, 'u'), again.seen.storage.length, again.seen.vora.length], [['picture', 'image/webp'], 0, 0])
  const other = await run('user-2')
  await draw(other, 'u')
  assert.equal(other.seen.storage.length, 1)
  assert.equal((await readdir(folder)).length, 1)
  other.call.accountChanged({ owner: null })
  for (let i = 0; i < 100 && (await readdir(folder)).length; i++) await new Promise(resolve => setTimeout(resolve, 5))
  assert.deepEqual(await readdir(folder), [])
})

test('The thumbnails used longest ago go first when the folder is full', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'canvas-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const kept = createThumbnails(folder, { limit: 25, sweep: 0 })
  kept.account('user')
  const bytes = new TextEncoder().encode('0123456789')
  await kept.write('a', 'x', bytes)
  await new Promise(resolve => setTimeout(resolve, 15))
  await kept.write('b', 'x', bytes)
  await new Promise(resolve => setTimeout(resolve, 15))
  await kept.read('a')
  await new Promise(resolve => setTimeout(resolve, 15))
  await kept.write('c', 'x', bytes)
  await kept.idle()
  assert.deepEqual(await Promise.all(['a', 'b', 'c'].map(async key => Boolean(await kept.read(key)))), [true, false, true])
})
