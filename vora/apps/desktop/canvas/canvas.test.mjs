/** Every answer here is made up: no Vora, storage, sign-in or user directory takes part. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canvasExamples, canvasOperations, pictureSource, readPictureSource } from '../../../packages/client-api/canvas.mjs'
import { appMedia } from '../app-media.mjs'
import { resource } from '../security.mjs'
import { createCanvas } from './index.mjs'

const origin = 'https://vora.test'
const storage = 'https://storage.test/'
const json = (data, status = 200, code = 0) => Response.json({ code, message: 'x', data }, { status })
const refusal = (code, message = code) => Object.assign(new Error(message), { code })

/** A signed-in account, a scripted Vora and a storage that serves what Vora signed. */
function setup(routes = {}) {
  const seen = { vora: [], storage: [] }
  const user = { id: 'user-1', status: 'signed-in', token: async () => 'secret-token' }
  let signatures = 0
  const world = {
    seen, user, ttl: 1800, serve: () => new Response('picture', { headers: { 'content-type': 'image/webp' } }),
    sign: items => items.map(item => ({ ...item, url: storage + item.id + '?sig=' + ++signatures, expires_at: Date.now() / 1000 + world.ttl })),
  }
  const account = { view: () => ({ status: user.status, account: user.status === 'signed-in' ? { id: user.id } : undefined }), accessToken: () => user.token() }
  async function fetch(address, options) {
    const url = String(address)
    if (url.startsWith(storage)) {
      seen.storage.push({ url, headers: options.headers })
      return world.serve(url, options)
    }
    assert(url.startsWith(origin + '/api/v1/vora/'), url)
    assert.equal(options.redirect, 'error')
    const path = url.slice((origin + '/api/v1/vora').length), body = options.body && JSON.parse(options.body)
    seen.vora.push({ method: options.method, path, body, headers: options.headers })
    if (path === '/access-urls' || path === '/case-files/access-urls') return json({ files: world.sign(body.items) })
    const route = routes[options.method + ' ' + path.split('?')[0]]
    assert(route, options.method + ' ' + path)
    return route(body, path)
  }
  return Object.assign(world, { call: createCanvas({ account, origin, fetch, retries: [1, 1] }) })
}
const open = (world, path, headers) => appMedia(new Request('vora-ui://app' + path, { headers }), { request: world.call })
const upload = id => ({ kind: 'upload', id, file: id })

test('Operations take only their own fields, and a media path names one signed file', () => {
  for (const [name, valid] of Object.entries(canvasOperations)) {
    assert(valid(canvasExamples[name]), name)
    assert(!valid({ ...canvasExamples[name], extra: true }), name)
  }
  const media = canvasOperations['canvas/media/open']
  for (const path of ['https://storage.test/a', '/canvas-media/upload/a/a', '/canvas-media/upload/../a/file', '/canvas-media/exhibit/a/a/file',
    '/canvas-media/upload/a/a/300', '/canvas-media/upload/a/a/file?x', '/canvas-media/upload/a%2Fb/a/file']) assert(!media({ path }), path)
  assert(!canvasOperations['canvas/canvases/create']({ projectId: '../projects', clientToken: 't', name: 'a' }))
  assert(!canvasOperations['canvas/projects/rename']({ projectId: 'p', name: '  ' }))
  assert.deepEqual(readPictureSource(pictureSource({ kind: 'generation', id: 'g', file: 'f' }, 512)), { kind: 'generation', id: 'g', file: 'f', width: 512 })
  assert.equal(readPictureSource(pictureSource({ kind: 'upload', id: 'v', file: 'v', video: true }, 512)).width, null)
})

test('Projects are read to the last page, and files that cannot be signed are left out of a cover', async () => {
  const row = (id, cover) => ({ project_id: id, name: id, updated_at: 1, canvas_ids: ['c'], cover })
  const world = setup({ 'GET /projects': (_, path) => path.includes('cursor=next')
    ? json({ projects: [row('b', [{ kind: 'exhibit', id: 'x' }, { kind: 'generation', id: 'f', generation_id: 'g', content_type: 'video/mp4' }])] })
    : json({ projects: [row('a', [])], next_cursor: 'next' }) })
  const { projects } = await world.call('canvas/projects/list', {})
  assert.deepEqual(projects.map(item => item.id), ['a', 'b'])
  assert.deepEqual(projects[1].cover, [{ kind: 'generation', id: 'g', file: 'f', video: true }])
  assert.equal(world.seen.vora[0].headers.Authorization, 'Bearer secret-token')
})

test('A new project comes with its first canvas, whose token repeats when the request is repeated', async () => {
  const world = setup({
    'POST /projects': body => json({ project: { project_id: 'p', name: body.name } }),
    'POST /projects/p/canvases': body => json({ canvas: { canvas_id: 'c', project_id: 'p', name: body.name } }),
  })
  const made = await world.call('canvas/projects/create', { clientToken: 'once', name: ' 未命名项目 ', canvasName: '画布 1' })
  assert.deepEqual([made.project.name, made.project.canvasIds, made.canvas.id], ['未命名项目', ['c'], 'c'])
  assert.equal(new URL(made.canvas.url).pathname, '/projects/p/canvases/c')
  await world.call('canvas/projects/create', { clientToken: 'once', name: '未命名项目', canvasName: '画布 1' })
  assert.deepEqual(world.seen.vora.map(item => item.body.client_token), ['once', 'first:p', 'once', 'first:p'])
})

test('Sharing a canvas gives its link, and an account that may not share is told so', async () => {
  const world = setup({
    'GET /canvases/c/public': () => json({ turns: [], can_share: false }),
    'PUT /canvases/c/public': body => json({ public: { ...body, token: 'open/1' } }),
    'DELETE /canvases/c': () => json({}),
  })
  assert.deepEqual(await world.call('canvas/share/read', { canvasId: 'c' }), { share: { allowed: false, on: false, link: null, prompt: true, download: false, clone: true } })
  const { share } = await world.call('canvas/share/set', { canvasId: 'c', on: true, prompt: false, download: true, clone: false })
  assert.equal(new URL(share.link).pathname, '/canvas/open%2F1')
  assert.deepEqual([share.on, share.prompt, share.download, share.clone], [true, false, true, false])
  assert.deepEqual(await world.call('canvas/canvases/delete', { canvasId: 'c' }), {})
})

test('Renaming a project starts from its current revision', async () => {
  const world = setup({
    'GET /projects/p': () => json({ project: { project_id: 'p', name: 'old', revision: 7 } }),
    'PATCH /projects/p': body => json({ project: { project_id: 'p', name: body.name, revision: 8 } }),
  })
  assert.equal((await world.call('canvas/projects/rename', { projectId: 'p', name: 'new' })).project.name, 'new')
  assert.deepEqual(world.seen.vora[1].body, { base_revision: 7, name: 'new' })
})

test('A text is read by itself, and a subject brings its pictures, unnamed ones under their section', async () => {
  const world = setup({
    'GET /materials/text/t1': () => json({ material: { id: 't1', text: { title: '说明', body: '第一行\n第二行' } } }),
    'GET /characters/s1': () => json({ character: { sections: [{ id: 'look', name: '定妆照', type: 'image' }, { id: 'words', name: '设定', type: 'text' }],
      content: { look: { items: [{ id: 'i1', name: '', asset: { kind: 'upload', id: 'u1' } }, { id: 'i2', name: '侧脸', asset: { kind: 'upload', id: 'u2' } }] }, words: { text: '安静' } } } }),
  })
  assert.deepEqual(await world.call('canvas/texts/read', { textId: 't1' }), { text: '第一行\n第二行' })
  const { pictures } = await world.call('canvas/subjects/read', { subjectId: 's1' })
  assert.deepEqual(pictures.map(item => [item.id, item.name]), [['i1', '定妆照'], ['i2', '侧脸']])
  assert.deepEqual(pictures[0].asset, { kind: 'character', id: 's1', file: 'i1', video: false })
  assert.deepEqual(pictures[1].stored, { kind: 'upload', id: 'u2' })
})

test('A work of 精选 brings all its files, says what is missing in the other language and is asked for page by page', async () => {
  const files = ids => ids.map(id => ({ file_id: id, content_type: 'image/png', width: 3, height: 4 }))
  const row = { case_id: 'k', kind: 'image', title: '香水', cover_file_id: 'b', cover_crop: { x: 0, y: .1, w: 1, h: .5 }, author_name: '作者', likes: 3, liked: true,
    works: [{ files: files(['a']), prompt: '一瓶{{香水}}', prompt_en: 'A {{perfume}}' }, { files: files(['b']), prompt: '' }] }
  const world = setup({
    'GET /cases': (_, path) => json({ cases: [row, { ...row, case_id: 'gone', cover_file_id: 'x' }, { ...row, case_id: 'empty', works: [] }], page: 1, total: path.includes('page=1&') ? 61 : 60 }),
    'GET /case-taxonomy': () => json({ taxa: [{ type: 'industry', code: 'b', name: '乙', sort_order: 2, enabled: true, count: 1 }, { type: 'industry', code: 'a', name: '甲', name_en: 'A', sort_order: 1, enabled: true, count: 2 },
      { type: 'industry', code: 'off', enabled: false }, { type: 'category', code: 'c', enabled: true }] }),
    'PUT /cases/k/like': () => json({ case: { ...row, likes: 4 } }), 'DELETE /cases/k/favorite': () => json({ case: row }),
  })
  const { cases: [work, gone, ...rest], cursor } = await world.call('canvas/cases/list', { kind: 'image', keyword: ' 香水 ', favorites: true })
  assert.deepEqual([rest, cursor], [[], '2'])
  assert.deepEqual([work.title, work.works.map(item => item.prompt.en), work.works[1].files[0].asset], [{ zh: '香水', en: '香水' }, ['A {{perfume}}', ''], { kind: 'case', id: 'k', file: 'b', video: false }])
  assert.deepEqual([work.cover, work.crop, gone.cover, gone.crop], ['b', { x: 0, y: .1, w: 1, h: .5 }, 'a', null], 'a cover that is no longer there takes its crop with it')
  assert.equal((await world.call('canvas/cases/list', { kind: 'image', cursor: '2' })).cursor, null)
  const asked = new URLSearchParams(world.seen.vora[0].path.split('?')[1])
  assert.deepEqual([asked.get('keyword'), asked.get('favorites'), asked.get('page'), asked.has('industry'), asked.has('adult')], ['香水', '1', '1', false, false])
  await assert.rejects(world.call('canvas/cases/list', { kind: 'image', cursor: 'x' }), { code: 'invalid-argument' })
  assert.deepEqual((await world.call('canvas/cases/industries', { kind: 'image' })).industries, [{ code: 'a', name: { zh: '甲', en: 'A' }, count: 2 }, { code: 'b', name: { zh: '乙', en: '乙' }, count: 1 }])
  assert.equal((await world.call('canvas/cases/like', { caseId: 'k', on: true })).case.likes, 4)
  await world.call('canvas/cases/favorite', { caseId: 'k', on: false })
})

test('Files of published works are signed apart from the user’s own', async () => {
  const world = setup()
  await Promise.all([{ kind: 'case', id: 'k', file: 'a' }, upload('u')].map(async asset => (await open(world, pictureSource(asset, 512))).text()))
  assert.deepEqual(world.seen.vora.map(item => [item.path, item.body.items]).sort(), [
    ['/access-urls', [{ kind: 'upload', id: 'u', file_id: 'u', thumbnail_width: 512 }]], ['/case-files/access-urls', [{ kind: 'case', id: 'k', file_id: 'a', thumbnail_width: 512 }]]])
})

test('Signed addresses stay in the desktop process, and the ones a preview brings are used for its pictures', async () => {
  const signed = { kind: 'upload', id: 'u', file_id: 'u', thumbnail_width: 512, url: storage + 'u?sig=preview', expires_at: Date.now() / 1000 + 1800 }
  const world = setup({ 'GET /canvases/c/preview': () => json({ files: [signed], canvas: { canvas_id: 'c',
    nodes: [{ id: 'n', type: 'media', data: { title: '图', asset: { kind: 'upload', id: 'u' }, width: 3, height: 4 } }], states: {} } }) })
  const preview = await world.call('canvas/canvases/preview', { canvasId: 'c', width: 512 })
  assert(!/https?:|sig=|secret/.test(JSON.stringify(preview)))
  const reply = await open(world, pictureSource(preview.nodes[0].asset, 512))
  assert.equal(await reply.text(), 'picture')
  assert.deepEqual(world.seen.storage.map(item => item.url), [signed.url])
  assert(!world.seen.vora.some(item => item.path === '/access-urls'))
  assert(!/secret-token/.test(JSON.stringify(world.seen.storage)), 'storage never receives the credential')
})

test('Pictures drawn together are signed once, reused while valid and signed anew when about to expire', async () => {
  const world = setup()
  const ids = Array.from({ length: 130 }, (_, index) => 'u' + index)
  await Promise.all([...ids, 'u0'].map(async id => (await open(world, pictureSource(upload(id), 256))).text()))
  assert.deepEqual(world.seen.vora.map(item => item.body.items.length), [100, 30])
  await (await open(world, pictureSource(upload('u0'), 256))).text()
  assert.equal(world.seen.vora.length, 2)
  world.ttl = 30
  for (let i = 0; i < 2; i++) await (await open(world, pictureSource(upload('short')))).text()
  assert.equal(world.seen.vora.length, 4)
})

test('Storage refusing an address gets one signed anew, and a second refusal is final', async () => {
  const world = setup()
  world.serve = url => url.endsWith('sig=1') ? new Response('expired', { status: 403 }) : new Response('fresh', { headers: { 'content-type': 'image/png' } })
  assert.equal(await (await open(world, pictureSource(upload('u')))).text(), 'fresh')
  world.serve = () => new Response('no', { status: 403 })
  assert.equal((await open(world, pictureSource(upload('u')))).status, 403)
})

test('A passing failure is asked again, and one that stays reaches the page as passing', async () => {
  const world = setup()
  const down = [() => { throw new TypeError('fetch failed') }, () => new Response('busy', { status: 503 })]
  world.serve = () => (down.shift() ?? (() => new Response('picture', { headers: { 'content-type': 'image/webp' } })))()
  assert.equal(await (await open(world, pictureSource(upload('u'), 256))).text(), 'picture')
  assert.equal(world.seen.storage.length, 3)
  world.serve = () => new Response('busy', { status: 503 })
  const page = path => resource('.', null, new Request('vora-ui://app' + path), { request: world.call })
  assert.equal((await page(pictureSource(upload('down'), 256))).status, 503)
  assert.equal(world.seen.storage.length, 6)
  world.sign = items => items.map(item => ({ ...item, url: '', error: 'not_found' }))
  assert.equal((await page(pictureSource(upload('gone'), 256))).status, 404)
  assert.equal(world.seen.storage.length, 6)
})

test('A thumbnail drawn again is not read again, unless the account changed', async () => {
  const world = setup()
  const draw = async () => { const reply = await open(world, pictureSource(upload('u'), 256)); return [await reply.text(), reply.headers.get('content-type')] }
  assert.deepEqual([await draw(), await draw()], [['picture', 'image/webp'], ['picture', 'image/webp']])
  assert.equal(world.seen.storage.length, 1)
  await (await open(world, pictureSource(upload('u')))).text()
  await (await open(world, pictureSource(upload('u')))).text()
  assert.equal(world.seen.storage.length, 3, 'whole files are streamed, not kept')
  world.user.id = 'user-2'
  await draw()
  assert.equal(world.seen.storage.length, 4)
})

test('One missing file does not take the others with it, and other content is refused', async () => {
  const world = setup()
  const sign = world.sign
  world.sign = items => sign(items).map(item => item.id === 'gone' ? { ...item, url: '', error: 'not_found' } : item)
  const replies = await Promise.all(['gone', 'here'].map(id => open(world, pictureSource(upload(id), 256))))
  assert.deepEqual(replies.map(reply => reply.status), [404, 200])
  await replies[1].text()
  world.serve = () => new Response('<script>', { headers: { 'content-type': 'text/html' } })
  assert.equal((await open(world, pictureSource(upload('page')))).status, 502)
})

test('Videos are read by range', async () => {
  const world = setup()
  world.serve = (_, { headers }) => new Response('part', { status: 206, headers: { 'content-type': 'video/mp4', 'content-range': headers.Range.replace('=', ' ') + '/9' } })
  const reply = await open(world, pictureSource({ ...upload('v'), video: true }), { range: 'bytes=0-3' })
  assert.deepEqual([reply.status, reply.headers.get('content-range'), await reply.text()], [206, 'bytes 0-3/9', 'part'])
})

test('Signing out or changing account drops every address signed before', async () => {
  const world = setup()
  await (await open(world, pictureSource(upload('u'), 256))).text()
  world.user.status = 'signed-out'
  await assert.rejects(open(world, pictureSource(upload('u'), 256)), { code: 'signed-out' })
  await assert.rejects(world.call('canvas/projects/list', {}), { code: 'signed-out' })
  Object.assign(world.user, { status: 'signed-in', id: 'user-2' })
  await (await open(world, pictureSource(upload('u'), 256))).text()
  assert.equal(world.seen.vora.length, 2, 'the second account signs for itself')
})

test('An account changed while Vora was signing gets nothing of the earlier one', async () => {
  const world = setup()
  const sign = world.sign
  world.sign = items => { world.user.id = 'user-2'; return sign(items) }
  await assert.rejects(open(world, pictureSource(upload('u'), 256)), { code: 'signed-out' })
  assert.equal(world.seen.storage.length, 0)
})

test('Failures reach the page as codes that tell signing in, network and Vora apart', async () => {
  for (const [status, code] of [[401, 'signed-out'], [403, 'access-denied'], [404, 'not-found'], [409, 'version-conflict'], [500, 'vora-unavailable'], [429, 'vora-unavailable']]) {
    const world = setup({ 'GET /folders': () => json(null, status, 1) })
    await assert.rejects(world.call('canvas/folders/list', {}), { code })
  }
  const page = setup({ 'GET /folders': () => new Response('<html>', { status: 502 }) })
  await assert.rejects(page.call('canvas/folders/list', {}), { code: 'vora-unavailable' })
  const offline = setup({ 'GET /folders': () => { throw new TypeError('fetch failed') } })
  await assert.rejects(offline.call('canvas/folders/list', {}), { code: 'offline', message: 'offline' })
  for (const [thrown, code] of [['signed-out', 'signed-out'], ['network', 'offline'], ['server', 'vora-unavailable']]) {
    const world = setup()
    world.user.token = async () => { throw refusal(thrown) }
    await assert.rejects(world.call('canvas/folders/list', {}), { code })
    assert.equal(world.seen.vora.length, 0)
  }
})
