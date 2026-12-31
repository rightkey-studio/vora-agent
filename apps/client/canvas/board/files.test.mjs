/** Files onto a canvas and off it. The cloud here is made up; no file leaves this process. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { nodesWithFiles, shownFile, sortFiles, typeOf } from './model/files.mjs'
import { createMaterials } from './materials.mjs'
import { createTransfers } from './transfers.mjs'
import { createUploads } from './uploads.mjs'

const file = (name, type, size = 10) => new File([new Uint8Array(size)], name, { type })
const refusal = code => Object.assign(new Error(code), { code })

function setup(answers = {}) {
  const calls = []
  const said = []
  const revoked = []
  const listeners = new Set()
  let nodes = []
  const tell = () => { for (const listener of [...listeners]) listener() }
  const document = {
    get nodes() { return nodes },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
    setNodes(make) { nodes = make(nodes); tell() },
    remove(id) { nodes = nodes.filter(node => node.id !== id); tell() },
  }
  let made = 0
  const request = async (operation, payload) => {
    const name = operation.slice('canvas/uploads/'.length)
    calls.push([name, payload])
    if (answers[name]) return answers[name](payload)
    if (name === 'start') return { uploadId: 'u' + ++made }
    if (name === 'finish') return { asset: { kind: 'upload', id: payload.uploadId, content_type: 'image/png' } }
    return {}
  }
  const uploads = createUploads({ document, request, say: (kind, values) => said.push([kind, values]), revoke: url => revoked.push(url),
    place(created, link) { document.link = link; nodes = [...nodes, ...created.map(node => ({ ...node, position: { x: 0, y: 0 } }))]; tell(); return created },
    sizeOf: async () => ({ width: 20, height: 10, durationMs: 0 }), previewOf: async item => 'blob:' + item.name })
  return { document, uploads, calls, said, revoked, names: () => calls.map(([name]) => name) }
}

test('A file is told by its type, or by its name where the system gives none', () => {
  assert.deepEqual([file('a.mp3', 'audio/mp3'), file('a.MOV', ''), file('a.svg', 'image/svg+xml'), file('folder', ''), file('x.constructor', '')].map(typeOf), ['audio/mpeg', 'video/quicktime', '', '', ''])
  const { taken, ...left } = sortFiles([file('a.png', 'image/png'), file('b.png', 'image/png', 0), file('c.pdf', 'application/pdf'), { name: 'd.mp4', type: 'video/mp4', size: 6 * 2 ** 30 }])
  assert.deepEqual([taken.length, left], [1, { unsupported: 1, large: 1, empty: 1 }])
})

test('A file stands on the board at once, and becomes a plain node when it has arrived', async () => {
  let arrive
  const world = setup({ finish: ({ uploadId }) => new Promise(resolve => { arrive = () => resolve({ asset: { kind: 'upload', id: uploadId } }) }) })
  await world.uploads.take([file('海边.png', 'image/png', 2 ** 20 + 5)], { near: { x: 1, y: 2 } })
  const [{ id, data }] = world.document.nodes
  assert.deepEqual([data, world.document.link], [{ title: '海边', upload: { kind: 'image' }, width: 20, height: 10 }, { near: { x: 1, y: 2 } }])
  while (!arrive) await wait(1)
  assert.deepEqual(world.names(), ['start', 'send', 'send', 'finish'])
  assert.deepEqual([world.calls[1][1].bytes.length, world.calls[2][1].bytes.length], [2 ** 20, 5])
  assert.deepEqual(world.uploads.get().items[id], { stage: 'checking', part: 1, reason: null, preview: 'blob:海边.png' })
  arrive()
  await world.uploads.idle()
  assert.deepEqual(world.document.nodes[0].data, { title: '海边', width: 20, height: 10, asset: { kind: 'upload', id: 'u1' } })
  assert.deepEqual(world.uploads.get(), { items: {}, previews: { u1: 'blob:海边.png' } })
  world.uploads.shown('u1')
  assert.deepEqual([world.uploads.get().previews, world.revoked], [{}, ['blob:海边.png']])
})

test('A failure stays with its own file; another try sends it anew, or only asks again when it had all been sent', async () => {
  let refuse = 'storage-full'
  const world = setup({ start: ({ name }) => { if (name === 'a.png' && refuse) throw refusal(refuse); return { uploadId: name } } })
  await world.uploads.take([file('a.png', 'image/png'), file('b.png', 'image/png')])
  await world.uploads.idle()
  const [a, b] = world.document.nodes
  assert.deepEqual([world.uploads.get().items[a.id].stage, world.uploads.get().items[a.id].reason, b.data.asset.id, world.uploads.failed()], ['failed', 'storage-full', 'b.png', 1])
  refuse = null
  world.uploads.retry(a.id)
  world.uploads.retry(a.id)
  await world.uploads.idle()
  assert.equal(world.document.nodes[0].data.asset.id, 'a.png')
  assert.equal(world.calls.filter(([name, { name: which }]) => name === 'start' && which === 'a.png').length, 2)

  let offline = true
  const late = setup({ finish: () => { if (offline) throw refusal('offline'); return { asset: { kind: 'upload', id: 'u1' } } } })
  await late.uploads.take([file('a.png', 'image/png')])
  await late.uploads.idle()
  offline = false
  late.uploads.retry(late.document.nodes[0].id)
  await late.uploads.idle()
  assert.deepEqual(late.names(), ['start', 'send', 'finish', 'finish'])
})

test('A node taken off the board gives up its file; closing gives up the rest', async () => {
  const world = setup({ send: () => new Promise(() => {}) })
  await world.uploads.take(Array.from({ length: 5 }, (_, index) => file(index + '.png', 'image/png')))
  await wait(5)
  assert.deepEqual(world.names(), ['start', 'start', 'start', 'send', 'send', 'send'], 'three at a time')
  world.document.remove(world.document.nodes[0].id)
  assert.deepEqual(world.calls.at(-1), ['cancel', { uploadId: 'u1' }])
  world.uploads.close()
  await world.uploads.idle()
  assert.deepEqual(world.uploads.get(), { items: {}, previews: {} })
  assert.equal(world.names().filter(name => name === 'cancel').length, 3)
})

test('What a canvas does not take is said, and nothing is placed', async () => {
  const world = setup()
  await world.uploads.take([file('a.pdf', 'application/pdf')])
  assert.deepEqual([world.said, world.document.nodes, world.calls], [[['filesUnsupported', { count: 1 }]], [], []])
})

test('What nodes show is taken out as the board reads, with what is in a group', () => {
  const media = (id, x, y, more) => ({ id, type: 'media', position: { x, y }, measured: { width: 320, height: 200 }, data: { asset: { kind: 'upload', id }, ...more } })
  const nodes = [media('late', 0, 500), media('right', 400, 20), { id: 'g', type: 'group', position: { x: 0, y: 0 }, data: {} }, media('in', 10, 10, { video: true }), { id: 't', type: 'text', position: { x: 0, y: 0 }, data: {} },
    { ...media('up', 0, 0), data: { upload: { kind: 'image' } } }]
  nodes[3].parentId = 'g'
  assert.deepEqual(nodesWithFiles(nodes, ['late', 'right', 'g', 't', 'up']).map(node => node.id), ['in', 'right', 'late'])
  assert.equal(shownFile(nodes[3]).type, 'video')
  const made = { type: 'generate', data: { selected: 'b', tasks: [{ generation_id: 'g1', status: 'succeeded', images: [{ file_id: 'a' }, { file_id: 'b', content_type: 'image/gif' }] }] } }
  assert.deepEqual([shownFile(made).asset, shownFile(made).type, shownFile({ type: 'generate', data: {} })], [{ kind: 'generation', id: 'b', generation_id: 'g1' }, 'gif', null])
})

test('A download is shown from the press on, says how it ended, and says nothing when it was put away', async () => {
  const said = []
  const sent = []
  let answer
  const transfers = createTransfers({ say: (kind, values) => said.push([kind, values]), request: (operation, payload, id) => { sent.push([operation, payload, id]); return operation === 'desktop/cancel' ? Promise.resolve(true) : new Promise((resolve, reject) => { answer = { resolve, reject } }) } })
  const one = { asset: { kind: 'generation', id: 'f', generation_id: 'g' }, type: 'image', name: '主图' }
  let run = transfers.download([one], '画布')
  assert.deepEqual([sent[0][0], sent[0][1].path, transfers.get().items], ['canvas/files/save', '/canvas-media/generation/g/f/file', [{ id: sent[0][2], count: 1, done: null, total: null }]])
  transfers.receive({ transferId: sent[0][2], done: 5, total: 10 })
  assert.deepEqual(transfers.get().items, [{ id: sent[0][2], count: 1, done: 5, total: 10 }])
  answer.resolve({ saved: 'a.png' })
  await run
  run = transfers.download([one, one], '画布')
  answer.resolve({ saved: 'a.zip', packed: 1, failed: 1 })
  await run
  run = transfers.download([one], '')
  answer.resolve({ saved: null })
  await run
  run = transfers.download([one], '')
  answer.reject(refusal('disk-full'))
  await run
  run = transfers.download([one], '')
  transfers.cancel(sent.at(-1)[2])
  answer.reject(refusal('cancelled'))
  await run
  assert.deepEqual(said, [['downloaded', undefined], ['packedSome', { count: 1, failed: 1 }], ['downloadDiskFull', undefined]])
  assert.deepEqual(transfers.get().items, [])
})

test('A favourite that was not changed goes back; what is filed is known without reading again', async () => {
  const said = []
  let broken = true
  const materials = createMaterials({ say: kind => said.push(kind), request: async (operation, payload) => {
    if (operation === 'canvas/files/read') { if (payload.id === 'gone') throw refusal('not-found'); return { favorite: false, folders: ['f1'] } }
    if (operation === 'canvas/files/favorite' && broken) throw refusal('offline')
    if (operation === 'canvas/folders/put' && payload.id === 'b') throw refusal('offline')
    return {}
  } })
  const a = { kind: 'upload', id: 'a' }
  await Promise.all([materials.read(a), materials.read({ kind: 'upload', id: 'gone' })])
  assert.deepEqual(materials.get().files, { 'upload:a': { favorite: false, folders: ['f1'] }, 'upload:gone': null })
  await materials.favorite(a, true)
  assert.deepEqual([materials.get().files['upload:a'].favorite, said], [false, ['favoriteFailed']])
  broken = false
  await materials.favorite(a, true)
  assert.equal(await materials.store([a, { kind: 'upload', id: 'b' }], 'f2'), 1)
  assert.deepEqual(materials.get().files['upload:a'], { favorite: true, folders: ['f1', 'f2'] })
})
