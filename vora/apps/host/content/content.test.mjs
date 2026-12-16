/** No provider, browser, login, user directory or remote download participates in this run. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { contentOperations, contentExamples } from '../../../packages/client-api/content.mjs'
import { call } from '../../client/content/request.mjs'
import { contentMedia } from '../../desktop/content-media.mjs'
import { createContent } from './index.mjs'

test('Content requests reject arbitrary URLs, paths, commands and export names', () => {
  for (const [name, valid] of Object.entries(contentOperations)) {
    assert(valid(contentExamples[name]), name)
    assert(!valid({ ...contentExamples[name], extra: true }), name)
  }
  const media = contentOperations['content/media/open']
  const { path } = contentExamples['content/media/open']
  for (const bad of [path + '?q', path + '/../0', 'https://invalid.test', '/dsh-content/media/qr/2']) assert(!media({ path: bad }))
  assert(!media({ path, range: 'bytes=1-2,4-5' }))
  assert(!contentOperations['content/parse/export']({ files: [{ ...contentExamples['content/parse/export'].files[0], name: '../a' }] }))
  assert(!contentOperations['content/social/works']({ platform: 'douyin', scope: 'folder' }))
})

test('Local library, link parser, media stream, downloads and workbench share the Vora operations', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vora-content-test-'))
  const env = { DSH_HOME: root, DSH_PLUGINS_HOME: root, HOME: root, USERPROFILE: root }
  const before = { ...process.env }
  Object.assign(process.env, env)
  t.after(async () => {
    for (const key of Object.keys(env)) {
      if (Object.hasOwn(before, key)) process.env[key] = before[key]
      else delete process.env[key]
    }
    delete globalThis.window
    await rm(root, { recursive: true, force: true })
  })
  const { SocialLibrary } = await import('../../../packages/dsh-content/dsh/social-library.js')
  const { SocialBrowserState } = await import('../../../packages/dsh-content/dsh/social-state.js')
  const { ParseService } = await import('../../../packages/dsh-content/dsh/parse-service.js')
  const { ParseStore, mediaUrl } = await import('../../../packages/dsh-content/dsh/parse-state.js')
  const { detectLinks } = await import('../../../packages/dsh-content/dsh/parse-links.js')
  const { bindWorkbench, createContentRpcHandler } = await import('../../../packages/dsh-content/dsh/index.js')
  const { WorkbenchStore } = await import('../../../packages/dsh-workbench/dsh/model/store.js')
  const { Workbench } = await import('../../../packages/dsh-workbench/dsh/model/workbench.js')
  const { WorkbenchCoordinator } = await import('../../../packages/dsh-workbench/dsh/coordinator.js')
  const { WorkbenchRpc, createRpcHandler } = await import('../../../packages/dsh-workbench/dsh/rpc.js')
  const store = new WorkbenchStore(':memory:')
  const model = new Workbench(store)
  const coordinator = new WorkbenchCoordinator({ agents: { list: () => [] }, get: () => undefined }, model)
  const workbench = createRpcHandler(new WorkbenchRpc(model, coordinator))
  const { space } = model.createSpace({ key: 'DEMO', name: '演练空间' }, { kind: 'human', ref: 'ui' })
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII=', 'base64')
  const work = { aweme_id: '123', desc: '作品', author: { nickname: '作者' }, video: {
    cover: { url_list: ['https://p3.douyinpic.com/example.png'] }, play_addr: { url_list: ['https://v.douyinvod.com/example.mp4'] },
  } }
  const page = {
    url: () => 'https://www.douyin.com/', goto: async () => {}, isClosed: () => false,
    evaluate: async (fn, input) => {
      if (fn.name === 'officialPageLoaded') return true
      if (!input) return null
      if (input.path.includes('/user/profile/')) return { status: 200, json: { status_code: 0, user: { sec_uid: 'demo', nickname: '演练' } } }
      return { status: 200, json: { status_code: 0, aweme_list: [work], has_more: false, cursor: '0' } }
    },
  }
  let loggedIn = false
  const library = new SocialLibrary({
    root, pollInterval: 10, requestInterval: 0, clearConnectionData: async () => {},
    launch: async () => ({ pages: () => [page], on() {}, close: async () => {} }),
    authPage: { visibility: async () => true, inspect: async () => ({ loggedIn }), prepare: async () => ({ bytes: png }) },
    mediaFetch: async () => new Response(png, { headers: { 'content-type': 'image/png' } }),
  })
  let disposeCapture
  bindWorkbench({ inject: (_, start) => start({
    workbenchCapture: { version: 2, submit: payload => coordinator.capture(payload) },
    effect: register => { disposeCapture = register() },
  }) }, library)
  const downloads = join(root, 'downloads')
  let revealed
  const parse = new ParseService({ root, downloads, reveal: file => { revealed = file } })
  let records = []
  parse.call = async (path, options) => {
    if (path === '/records') return { records, moved: {} }
    if (path === '/parse') {
      records = detectLinks(options.body.text).map(({ platform }, index) => ({
        id: String(index).repeat(32), platform, state: index === 0 ? 'failed' : 'parsing',
        media: [{ type: 'video', default: 0, variants: [{ filename: platform + '.mp4' }] }],
      }))
      return { ids: records.map(({ id }) => id) }
    }
    if (path === '/records/delete') {
      records = records.filter(item => !options.body.ids.includes(item.id))
      return {}
    }
    const [, , id, action] = path.split('/')
    const record = records.find(item => item.id === id)
    record.state = action === 'reread' ? 'done' : 'stopped'
    return record
  }
  parse.fetch = async (path, { headers }) => {
    assert.match(path, /^\/media\/[0-9]{32}\/0\/0$/u)
    const range = headers?.Range
    return new Response(range ? 'BC' : 'ABCD', { status: range ? 206 : 200, headers: {
      'content-type': 'video/mp4', ...(range ? { 'content-range': 'bytes 1-2/4' } : {}),
    } })
  }
  const rpc = createContentRpcHandler(library, parse)
  const server = createServer(async (req, res) => {
    if (req.headers.cookie !== 'session=fixture') return res.writeHead(403).end()
    if (req.method === 'GET') {
      const service = req.url.startsWith('/dsh-content/parse-media/') ? parse : library
      return service.mediaHandler(server.address().port)(req, res)
    }
    let body = ''
    for await (const chunk of req) body += chunk
    const { method, payload } = JSON.parse(body)
    assert.equal(req.url, '/dsh-content/' + method)
    res.end(JSON.stringify({ result: await rpc(method, payload, new AbortController().signal) }))
  })
  const browser = new SocialBrowserState(call, () => {})
  const parser = new ParseStore(call, () => {})
  t.after(async () => {
    browser.dispose()
    parser.dispose()
    disposeCapture()
    await Promise.all([library.dispose(), parse.dispose(), coordinator.close()])
    store.close()
    server.closeAllConnections()
    server.close()
  })
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  const ctx = {
    webServer: { getOrigin: () => 'http://127.0.0.1:' + server.address().port },
    connection: { authenticatedUrl: url => url, authorizeIndex: (_, res) => res.writeHead(303, { 'set-cookie': 'session=fixture; HttpOnly' }) },
  }
  const supervisor = { request: createContent({ ctx }) }
  globalThis.window = { vora: { request: (op, payload) => supervisor.request(op, payload) } }
  const media = (path, headers) => contentMedia(new Request('vora-ui://app' + path, { headers }), supervisor)
  const status = async predicate => {
    for (let n = 0; n < 80; n++) {
      await browser.pollAuth(new AbortController().signal)
      if (predicate(browser.source.status)) return browser.source.status
      await delay(10)
    }
    assert.fail(JSON.stringify(browser.source.status))
  }
  await browser.initialize()
  await assert.rejects(call('social/connect', { platform: 'xiaohongshu' }), { code: 'platform-closed' })
  await browser.control('connect')
  const { imageUrl } = (await status(current => current.auth?.imageUrl)).auth
  assert.deepEqual(Buffer.from(await (await media(imageUrl)).arrayBuffer()), png)
  await browser.closeAuth()
  assert.equal((await media(imageUrl)).status, 404)
  await browser.control('connect')
  await status(current => current.auth?.imageUrl)
  loggedIn = true
  await status(current => current.state === 'connected')
  await browser.refresh()
  for (const scope of ['likes', 'favorites']) {
    const { items } = await call('social/works', { platform: 'douyin', scope })
    assert.equal(items[0].id, work.aweme_id)
    assert.deepEqual(Buffer.from(await (await media(items[0].cover)).arrayBuffer()), png)
  }
  const payload = { platform: 'douyin', id: work.aweme_id, spaceId: space.id }
  const first = await call('social/capture', payload)
  assert.equal((await call('social/capture', payload)).item.id, first.item.id)
  const result = await workbench('space/get', { spaceId: space.id }, new AbortController().signal)
  assert.deepEqual(result.value.items.map(item => item.id), [first.item.id])
  await browser.control('disconnect')
  assert.equal(browser.source.status.state, 'disconnected')
  await parser.submit('https://v.douyin.com/a https://xhslink.com/b https://b23.tv/c https://www.tiktok.com/d')
  assert.deepEqual(parser.records.map(item => item.platform), ['douyin', 'xiaohongshu', 'bilibili', 'tiktok'])
  assert.equal(parser.records[0].state, 'failed')
  const id = parser.records[0].id
  await parser.act('reread', id)
  await parser.act('stop', parser.records[1].id)
  assert.equal(parser.records[0].state, 'done')
  assert.equal(parser.records[1].state, 'stopped')
  const path = mediaUrl(parser.records[0], 0)
  const video = await media(path, { range: 'bytes=1-2' })
  assert.equal(video.status, 206)
  assert.equal(video.headers.get('content-range'), 'bytes 1-2/4')
  assert.equal(await video.text(), 'BC')
  assert.equal((await media(path + '?q')).status, 403)
  await (await media(path)).body.cancel()
  const { saved } = await parser.download([{ id, media: 0, variant: 0, name: '../unsafe' }])
  assert.equal(saved[0], join(downloads, 'douyin.mp4'))
  assert.equal(await readFile(saved[0], 'utf8'), 'ABCD')
  assert.deepEqual(parser.records[0].downloads, saved)
  await parser.reveal(saved[0])
  assert.equal(revealed, saved[0])
  await assert.rejects(parser.reveal(join(root, 'outside')), { code: 'bad-request' })
  await call('parse/delete', { ids: [id] })
  await parser.refresh()
  assert.equal(parser.records.length, 3)
})
