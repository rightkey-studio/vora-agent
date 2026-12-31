/** No provider, browser, login, user directory or remote download participates in this run. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { contentOperations, contentExamples } from '../../../packages/client-api/content.mjs'
import { call } from '../../client/content/request.mjs'
import { appMedia } from '../../desktop/app-media.mjs'
import { createContent } from './index.mjs'

test('Content requests reject arbitrary URLs, paths and commands', () => {
  for (const [name, valid] of Object.entries(contentOperations)) {
    assert(valid(contentExamples[name]), name)
    assert(!valid({ ...contentExamples[name], extra: true }), name)
  }
  const media = contentOperations['content/media/open']
  const { path } = contentExamples['content/media/open']
  for (const bad of [path + '?q', path + '/../0', 'https://invalid.test', '/dsh-content/media/qr/2']) assert(!media({ path: bad }))
  assert(!media({ path, range: 'bytes=1-2,4-5' }))
  assert(!contentOperations['content/parse/reveal']({ id: '../a' }))
  assert(!contentOperations['content/parse/again']({ ...contentExamples['content/parse/again'], only: 1.5 }))
  assert(!contentOperations['content/social/works']({ platform: 'douyin', scope: 'folder' }))
})

test('Built-in Content App serves the library, downloads and in-process media without loopback HTTP', async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'vora-content-test-')))
  const env = { DSH_HOME: root, VORA_DATA_HOME: root, HOME: root, USERPROFILE: root }
  const before = { ...process.env }
  Object.assign(process.env, env)
  let browser
  let parser
  let content
  let contentApp
  t.after(async () => {
    try {
      browser?.dispose()
      parser?.dispose()
      await content?.close()
      await contentApp?.close()
    } finally {
      for (const key of Object.keys(env)) {
        if (Object.hasOwn(before, key)) process.env[key] = before[key]
        else delete process.env[key]
      }
      delete globalThis.window
      await rm(root, { recursive: true, force: true, maxRetries: 5 })
    }
  })
  const { createContentApp, SocialLibrary, ParseService, detectLinks } = await import('../../../packages/app-content/index.mjs')
  const { SocialBrowserState } = await import('../../../packages/app-content/social-state.mjs')
  const { ParseStore, mediaUrl } = await import('../../../packages/app-content/parse-state.mjs')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII=', 'base64')
  const work = { aweme_id: '123', desc: '作品', author: { nickname: '作者' }, video: {
    cover: { url_list: ['https://p3.douyinpic.com/example.png'] }, play_addr: { url_list: ['https://v.douyinvod.com/example.mp4'] },
  } }
  const page = {
    url: () => 'https://www.douyin.com/', goto: async () => {}, isClosed: () => false, close() {},
    evaluate: async (fn, input) => {
      if (fn.name === 'officialPageLoaded') return true
      if (!input) return null
      if (input.path.includes('/user/profile/')) return { status: 200, json: { status_code: 0, user: { sec_uid: 'demo', nickname: '演练' } } }
      return { status: 200, json: { status_code: 0, aweme_list: [work], has_more: false, cursor: '0' } }
    },
  }
  let loggedIn = false
  let fetchCount = 0
  const library = new SocialLibrary({
    root, pollInterval: 10, requestInterval: 0,
    sites: { open: async () => page, clear: async () => {} },
    inspectPage: async () => ({ loggedIn, panel: true }),
    mediaFetch: async () => {
      fetchCount++
      return new Response(png, { headers: { 'content-type': 'image/png' } })
    },
  })
  const downloads = join(root, 'downloads')
  let revealed
  const parse = new ParseService({ root, downloads, reveal: async paths => { revealed = paths } })
  let records = []
  parse.call = async (path, options) => {
    if (path === '/records') return { records, moved: {} }
    if (path === '/parse') {
      records = detectLinks(options.body.text).map(({ platform }, index) => ({
        id: String(index).repeat(32), platform, state: index === 0 ? 'failed' : 'parsing',
        media: [{ type: 'video', default: 0, variants: [{}] }],
      }))
      return { created: records, existing: [] }
    }
    if (path === '/records/delete') {
      records = records.filter(item => !options.body.ids.includes(item.id))
      return {}
    }
    const [, , id, action] = path.split('/')
    const record = records.find(item => item.id === id)
    if (action === 'files') return { paths: record.state === 'done' ? [join(downloads, id + '.mp4')] : [] }
    record.state = action === 'again' ? 'done' : 'stopped'
    return record
  }
  parse.fetch = async (path, { headers }) => {
    assert.match(path, /^\/media\/[0-9]{32}\/0\/0$/u)
    const range = headers?.Range
    return new Response(range ? 'BC' : 'ABCD', { status: range ? 206 : 200, headers: {
      'content-type': 'video/mp4', ...(range ? { 'content-range': 'bytes 1-2/4' } : {}),
    } })
  }
  contentApp = createContentApp({ library, parse })
  content = createContent({ app: contentApp })
  browser = new SocialBrowserState(call, () => {})
  parser = new ParseStore(call, () => {})
  const supervisor = { request: content }
  globalThis.window = { vora: { request: (op, payload) => supervisor.request(op, payload) } }
  const media = (path, headers) => appMedia(new Request('vora-ui://app' + path, { headers }), supervisor)
  const status = async predicate => {
    for (let n = 0; n < 80; n++) {
      await browser.pollAuth(new AbortController().signal)
      if (predicate(browser.source.status)) return browser.source.status
      await delay(10)
    }
    assert.fail(JSON.stringify(browser.source.status))
  }
  await browser.initialize({ read: false })
  await assert.rejects(call('social/connect', { platform: 'xiaohongshu' }), { code: 'platform-closed' })
  await browser.control('connect')
  await status(current => current.auth?.shown)
  loggedIn = true
  await status(current => current.state === 'connected')
  assert.equal(browser.query().loaded, true, 'what is in it is read right away')
  await browser.refresh()
  const fresh = new SocialBrowserState(call, () => {})
  await fresh.initialize({ read: false })
  assert.equal(fresh.source.status.state, 'connected')
  assert.equal(fresh.query().loaded, false, '下载 shows without reading the platform')
  await fresh.initialize()
  assert.equal(fresh.query().loaded, true, '素材 reads it')
  fresh.dispose()
  for (const scope of ['likes', 'favorites']) {
    const { items } = await call('social/works', { platform: 'douyin', scope })
    assert.equal(items[0].id, work.aweme_id)
    assert.deepEqual(Buffer.from(await (await media(items[0].cover)).arrayBuffer()), png)
  }
  assert.equal(fetchCount, 1, 'second cover read hits in-process MediaImageCache')
  await browser.control('disconnect')
  assert.equal(browser.source.status.state, 'disconnected')
  await parser.submit('https://v.douyin.com/a https://xhslink.com/b https://b23.tv/c https://www.tiktok.com/d')
  assert.deepEqual(parser.records.map(item => item.platform), ['douyin', 'xiaohongshu', 'bilibili', 'tiktok'])
  assert.equal(parser.records[0].state, 'failed')
  const id = parser.records[0].id
  await parser.act('again', id)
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
  await parser.reveal(id)
  assert.deepEqual(revealed, [join(downloads, id + '.mp4')])
  await assert.rejects(parser.reveal(parser.records[1].id), { code: 'download-missing' })
  await call('parse/delete', { ids: [id] })
  await parser.refresh()
  assert.equal(parser.records.length, 3)
})
