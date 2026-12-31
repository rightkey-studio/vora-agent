/** Files between this computer and the cloud. Storage is a real server on this machine; every answer of Vora is made up. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { createCanvas } from './index.mjs'
import { safeName } from './downloads.mjs'
import { createZip } from './zip.mjs'

const origin = 'https://vora.test'
const folder = mkdtempSync(join(tmpdir(), 'vora-files-'))
after(() => rmSync(folder, { recursive: true, force: true }))
const json = (data, status = 200, code = 0) => Response.json({ code, message: 'x', data }, { status })
const bytesOf = (size, seed = 1) => Uint8Array.from({ length: size }, (_, index) => index * seed % 251)

async function setup(t, { store = (_, response) => response.writeHead(204).end(), serve, choose = null, still = 2000 } = {}) {
  const got = []
  const server = createServer(async (request, response) => {
    if (request.method === 'GET') return serve(request, response)
    const entry = { headers: request.headers, body: null }
    got.push(entry)
    if (store.length > 2) return store(request, response, entry)
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    entry.body = Buffer.concat(chunks)
    store(request, response)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.closeAllConnections(); server.close() })
  const storage = `http://127.0.0.1:${server.address().port}/`
  const world = { storage, got, asked: [], events: [], leases: 0, expires: Date.now() / 1000 + 900, user: 'u', complete: () => json({ upload: { status: 'completed', content_type: 'image/png' } }), create: null, refuse: null }
  const account = { view: () => ({ status: 'signed-in', account: { id: world.user } }), accessToken: async () => 'secret-token' }
  async function fetch(address, options) {
    if (String(address).startsWith(storage)) return globalThis.fetch(address, options)
    const path = String(address).slice((origin + '/api/v1/vora').length)
    world.asked.push([options.method, path, options.body && JSON.parse(options.body)])
    if (path === '/uploads') return world.create?.() ?? json({ upload: { upload_id: 'up' + world.asked.length, content_type: 'image/png', upload_url: storage, form_fields: { key: 'users/u/1.png', policy: 'p' }, expires_at: world.expires } })
    if (path.endsWith('/complete')) return world.complete()
    if (path === '/access-urls') return json({ files: JSON.parse(options.body).items.map(item => ({ ...item, url: storage + item.id, expires_at: Date.now() / 1000 + 900 })) })
    return world.answer?.(options.method, path) ?? json({})
  }
  world.call = createCanvas({ account, origin, fetch, retries: [5, 5], still, emit: event => world.events.push(event), choosePath: async name => { world.offered = name; return choose === null ? null : join(folder, choose) },
    lease: () => { world.leases++; return () => { world.leases-- } } })
  world.send = async (bytes, more = {}) => {
    const { uploadId } = await world.call('canvas/uploads/start', { name: '侧"光.png', type: 'image/png', size: bytes.length, ...more })
    for (let at = 0; at < bytes.length; at += 2 ** 20) await world.call('canvas/uploads/send', { uploadId, bytes: bytes.subarray(at, at + 2 ** 20) })
    return uploadId
  }
  return world
}

test('A file reaches storage unchanged, with its length told and no credential, and then belongs to the library', async t => {
  const world = await setup(t)
  const bytes = bytesOf(3 * 2 ** 20 + 17)
  const uploadId = await world.send(bytes, { width: 20, height: 10 })
  assert.deepEqual([world.leases, world.call.uploading()], [1, 1])
  assert.deepEqual(await world.call('canvas/uploads/finish', { uploadId }), { asset: { kind: 'upload', id: uploadId, content_type: 'image/png' } })
  assert.deepEqual([world.leases, world.call.uploading()], [0, 0])
  assert.deepEqual(world.asked, [['POST', '/uploads', { content_type: 'image/png', size_bytes: bytes.length, filename: '侧"光.png', width: 20, height: 10 }], ['POST', `/uploads/${uploadId}/complete`, undefined]])
  const [{ headers, body }] = world.got
  assert.equal(Number(headers['content-length']), body.length)
  assert.equal(headers['transfer-encoding'], undefined)
  assert.equal(headers.authorization, undefined)
  const form = await new Response(body, { headers: { 'content-type': headers['content-type'] } }).formData()
  assert.deepEqual([form.get('key'), form.get('policy'), form.get('file').name, form.get('file').type], ['users/u/1.png', 'p', '侧"光.png', 'image/png'])
  assert(Buffer.from(await form.get('file').arrayBuffer()).equals(Buffer.from(bytes)))
})

test('Why a file was not sent is told: no room, a kind not kept, storage refusing, too long under way, a file cut short', async t => {
  const world = await setup(t, { store: (_, response) => response.writeHead(403).end() })
  const bytes = bytesOf(100)
  world.create = () => json(null, 507, 23011)
  await assert.rejects(world.send(bytes), { code: 'storage-full' })
  world.create = () => json(null, 415, 10012)
  await assert.rejects(world.send(bytes), { code: 'unsupported-type' })
  world.create = null
  const refused = await world.send(bytes)
  await assert.rejects(world.call('canvas/uploads/finish', { uploadId: refused }), { code: 'vora-unavailable' })
  world.expires = Date.now() / 1000 - 1
  const late = await world.send(bytes)
  await assert.rejects(world.call('canvas/uploads/finish', { uploadId: late }), { code: 'upload-expired' })
  world.expires += 900
  const { uploadId } = await world.call('canvas/uploads/start', { name: 'a', type: 'image/png', size: 100 })
  await world.call('canvas/uploads/send', { uploadId, bytes: bytes.subarray(0, 50) })
  await assert.rejects(world.call('canvas/uploads/finish', { uploadId }), { code: 'file-changed' })
  assert.deepEqual([world.leases, world.call.uploading()], [0, 0])
  for (const wrong of [{ type: 'text/html' }, { size: 0 }, { size: 6 * 2 ** 30 }]) await assert.rejects(world.call('canvas/uploads/start', { name: 'a', type: 'image/png', size: 1, ...wrong }), { code: 'invalid-argument' })
})

test('Whether a file arrived is asked again without sending it twice', async t => {
  const world = await setup(t)
  let left = 3
  const under = []
  world.complete = () => { under.push([world.leases, world.call.uploading()]); return left-- > 0 ? json(null, 502) : json({ upload: { status: 'completed', content_type: 'image/png' } }) }
  const uploadId = await world.send(bytesOf(10))
  await assert.rejects(world.call('canvas/uploads/finish', { uploadId }), { code: 'vora-unavailable' })
  assert.deepEqual([world.leases, world.call.uploading()], [0, 0], 'one that waits for the user holds nothing back')
  assert.equal((await world.call('canvas/uploads/finish', { uploadId })).asset.id, uploadId)
  assert.deepEqual(under, Array(4).fill([1, 1]), 'a file counts as under way until Vora has said yes')
  assert.deepEqual([world.leases, world.call.uploading()], [0, 0])
  assert.equal(world.got.length, 1)
})

test('A network that stands still ends the file, and so do the user and another account', async t => {
  // Storage that never reads: its buffers fill up and nothing moves any more.
  const world = await setup(t, { still: 300, store: (request, _response, _entry) => { request.pause() } })
  await assert.rejects(world.send(bytesOf(24 * 2 ** 20)), { code: 'offline' })
  assert.equal(world.leases, 0)
  const start = () => world.call('canvas/uploads/start', { name: 'a', type: 'image/png', size: 100 })
  const { uploadId } = await start()
  await world.call('canvas/uploads/cancel', { uploadId })
  assert.deepEqual(world.asked.at(-1), ['DELETE', '/uploads/' + uploadId, undefined])
  await start()
  world.call.accountChanged({ owner: 'u' })
  assert.equal(world.call.uploading(), 1)
  world.call.accountChanged({ owner: 'other' })
  assert.deepEqual([world.leases, world.call.uploading()], [0, 0])
})

const path = id => `/canvas-media/upload/${id}/${id}/file`
/** Storage that serves files by name, and breaks a connection as often as `breaks` says. */
function shelf(files, breaks = {}) {
  const asked = []
  return { asked, serve(request, response) {
    const id = request.url.slice(1)
    const file = files[id]
    asked.push([id, request.headers.range])
    if (!file) return response.writeHead(404).end()
    const [, from = '0', to] = /^bytes=(\d+)-(\d*)$/u.exec(request.headers.range ?? '') ?? []
    const body = file.bytes.subarray(Number(from), to ? Number(to) + 1 : undefined)
    response.writeHead(request.headers.range ? 206 : 200, { 'content-type': file.type, 'content-length': body.length })
    if (!to && breaks[id]-- > 0) { response.write(body.subarray(0, body.length / 2 | 0), () => setTimeout(() => response.destroy(), 20)); return }
    response.end(body)
  } }
}

test('A download goes on where the connection broke, gets its extension from the file, and is in place only when whole', async t => {
  const bytes = bytesOf(300_000)
  const { serve, asked } = shelf({ a: { type: 'image/webp', bytes } }, { a: 1 })
  const world = await setup(t, { serve, choose: 'one.webp' })
  assert.deepEqual(await world.call('canvas/files/save', { transferId: 't', path: path('a'), name: '夏/季.webp' }), { saved: 'one.webp' })
  assert.equal(world.offered, '夏 季.webp')
  assert(readFileSync(join(folder, 'one.webp')).equals(Buffer.from(bytes)))
  assert(asked.at(-1)[1].startsWith('bytes=') && asked.length === 3)
  assert.deepEqual(world.events[0], { type: 'canvas.transfer', transferId: 't', done: 0, total: null })

  writeFileSync(join(folder, 'kept.webp'), 'before')
  const broken = await setup(t, { serve: shelf({ a: { type: 'image/webp', bytes } }, { a: 99 }).serve, choose: 'kept.webp' })
  const stop = new AbortController()
  const run = broken.call('canvas/files/save', { transferId: 't', path: path('a'), name: 'a' }, stop.signal)
  stop.abort()
  await assert.rejects(run, { code: 'cancelled' })
  await assert.rejects(broken.call('canvas/files/save', { transferId: 't', path: path('gone'), name: 'a' }), { code: 'not-found' })
  assert.equal(readFileSync(join(folder, 'kept.webp'), 'utf8'), 'before')
  assert.deepEqual(readdirSync(folder).filter(name => name.endsWith('.part')), [])
  const unasked = await setup(t, { serve })
  assert.deepEqual(await unasked.call('canvas/files/save', { transferId: 't', path: path('a'), name: 'a' }), { saved: null })
  const nowhere = await setup(t, { serve, choose: 'missing/one.webp' })
  await assert.rejects(nowhere.call('canvas/files/save', { transferId: 't', path: path('a'), name: 'a' }), { code: 'write-failed' })
})

test('Several files become one archive the system opens; what cannot be read is left out and counted', async t => {
  const { serve } = shelf({ a: { type: 'image/png', bytes: bytesOf(70_000) }, b: { type: 'video/mp4', bytes: bytesOf(90_000, 7) } }, { b: 1 })
  const world = await setup(t, { serve, choose: 'all.zip' })
  const files = [{ path: path('a'), name: '主图' }, { path: path('gone'), name: 'x' }, { path: path('b'), name: '主图' }]
  assert.deepEqual(await world.call('canvas/files/pack', { transferId: 't', files, name: '夏季' }), { saved: 'all.zip', packed: 2, failed: 1 })
  assert.equal(world.offered, '夏季.zip')
  assert.deepEqual(world.events.map(event => event.done), [0, 1, 2, 3])
  if (process.platform !== 'win32') {
    execFileSync('unzip', ['-tq', join(folder, 'all.zip')])
    assert(execFileSync('unzip', ['-p', join(folder, 'all.zip'), '03-*'], { maxBuffer: 1e6 }).equals(Buffer.from(bytesOf(90_000, 7))))
  }
  await assert.rejects(world.call('canvas/files/pack', { transferId: 't', files: [files[1]], name: 'a' }), { code: 'not-found' })
})

test('An archive leaves nothing of a file that failed and says when it would be too large', async () => {
  const file = await open(join(folder, 'small.zip'), 'w')
  const zip = createZip(file, { most: 400 })
  await zip.add('a', write => write(Buffer.from('one')))
  await assert.rejects(zip.add('b', async write => { await write(Buffer.alloc(100)); throw new Error('broken') }), /broken/)
  await assert.rejects(zip.add('c', write => write(Buffer.alloc(500))), { code: 'archive-too-large' })
  await zip.end()
  await file.close()
  if (process.platform !== 'win32') assert.match(execFileSync('unzip', ['-l', join(folder, 'small.zip')], { encoding: 'utf8' }), /1 file/)
})

test('A name fits every system', () => {
  assert.deepEqual(['a/b:c', '..x', 'pic.JPEG', 'CON', '', '尾. .', '👍'.repeat(100)].map(name => safeName(name, '.jpg')), ['a b c', 'x', 'pic', 'vora-CON', 'vora', '尾', '👍'.repeat(80)])
})

test('Filing: where a file is, into a folder and out of it, a new folder, a favourite', async t => {
  const world = await setup(t)
  world.answer = (method, path) => path === '/materials/upload/u1' ? json({ material: { material: { kind: 'upload', id: 'u1', name: 'a', media_type: 'image', favorite: true, asset: { kind: 'upload', id: 'u1' } }, locations: [{ kind: 'folder', id: 'f1' }, { kind: 'subject', id: 's1' }] } })
    : path === '/folders' ? json({ folder: { folder_id: 'f2', name: '参考', parent_id: 'f1' } }) : null
  const found = await world.call('canvas/files/read', { kind: 'upload', id: 'u1' })
  assert.deepEqual([found.file.id, found.favorite, found.folders], ['u1', true, ['f1']])
  assert.deepEqual(await world.call('canvas/folders/create', { clientToken: 'c', name: ' 参考 ', parentId: 'f1' }), { folder: { id: 'f2', name: '参考', parentId: 'f1' } })
  await world.call('canvas/folders/put', { folderId: 'f2', kind: 'upload', id: 'u1', on: true })
  await world.call('canvas/folders/put', { folderId: 'f1', kind: 'generation', id: 'g1', on: false })
  await world.call('canvas/files/favorite', { kind: 'text', id: 't1', on: false })
  assert.deepEqual(world.asked.slice(1), [['POST', '/folders', { client_token: 'c', name: '参考', parent_id: 'f1' }], ['PUT', '/folders/f2/members/upload/u1', undefined],
    ['DELETE', '/folders/f1/members/generation/g1', undefined], ['DELETE', '/favorites/text/t1', undefined]])
})
