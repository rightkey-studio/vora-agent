import assert from 'node:assert/strict'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { ProductCapabilities } from '../partners/core/engine/products.js'
import { createContentApp } from './index.mjs'
import { SocialError } from './social-platforms.mjs'
import { createContentTools } from './tools.mjs'

const A = 'a'.repeat(32), B = 'b'.repeat(32)
const variant = (filename, size) => ({ filename, width: 1080, height: 1920, size })
const video = () => ({
  id: A, input: 'https://v.douyin.com/one/', platform: 'douyin', state: 'done', createdAt: '2026-12-23T00:00:00Z', updatedAt: '2026-12-23T00:00:00Z', downloads: [],
  content: { id: '1', url: 'https://www.douyin.com/video/1', kind: 'video', title: '', text: '春日 穿搭', topics: ['穿搭'], author: '作者', likes: 0, hasLive: false },
  media: [
    { type: 'image', role: 'cover', default: 0, saved: true, variants: [variant('cover.jpg', 10)] },
    { type: 'video', role: 'primary', durationMs: 12400, default: 1, saved: true, variants: [variant('small.mp4', 100), variant('big.mp4', 900)] },
  ],
})
const live = () => ({
  id: B, input: 'https://xhslink.com/two', platform: 'xiaohongshu', state: 'partial', createdAt: '2026-12-22T00:00:00Z', updatedAt: '2026-12-22T00:00:00Z', downloads: [],
  content: { id: '2', url: 'https://www.xiaohongshu.com/explore/2', kind: 'images', title: '街拍', text: '', topics: [], author: '另一位', hasLive: true },
  media: [
    { type: 'image', role: 'live-still', pair: 'p', default: 0, saved: true, variants: [variant('1.jpg', 10)] },
    { type: 'video', role: 'live-motion', pair: 'p', default: 0, saved: true, variants: [variant('1.mov', 20)] },
  ],
})

function setup({ saved = true, records = [video(), live()], social = async () => ({ items: [], hasMore: false, cursor: null }), parse = {}, ...options } = {}) {
  const calls = []
  const library = {
    platformStatus: () => ({ hasSavedSession: saved }),
    dispatch: async (endpoint, payload) => { calls.push([endpoint, payload]); return social(endpoint, payload) },
  }
  const service = { dispatch: async (command, payload) => {
    calls.push([command, payload])
    if (parse[command]) return parse[command](payload)
    assert.equal(command, 'records')
    return { records }
  } }
  const tools = new Map(createContentTools({ library, parse: service, waitMs: 200, pollMs: 5, ...options }).map(tool => [tool.name, tool]))
  return { calls, tools, run: (name, args = {}, signal = new AbortController().signal) => tools.get(name).execute(args, { signal }) }
}

test('partners get reading, parsing and downloading, and nothing that signs in, signs out or deletes', () => {
  const { tools } = setup()
  assert.deepEqual([...tools.keys()], ['content_list_folders', 'content_list_works', 'content_get_work', 'content_parse_links', 'content_list_records', 'content_get_record', 'content_retry_record', 'content_download'])
})

test('a Douyin list is one platform request per call and says where the next page starts', async () => {
  const row = { id: '1', title: '题'.repeat(300), description: '正文', type: 'images', author: '作者', sourceUrl: 'https://www.douyin.com/video/1', publishedAt: 0, likeCount: 0, images: ['x', 'y'], cover: '/dsh-content/media/ticket', video: '' }
  const { calls, run } = setup({ social: async endpoint => endpoint === 'social/detail' ? row : { items: endpoint === 'social/folders' ? [{ id: '7', name: '穿搭', count: 3, extra: true }] : [row], hasMore: true, cursor: '20' } })
  assert.deepEqual(await run('content_list_folders'), { folders: [{ id: '7', name: '穿搭', count: 3 }], nextCursor: '20' })
  const page = await run('content_list_works', { source: 'folder', folderId: '7', cursor: '10' })
  assert.equal(page.nextCursor, '20')
  assert.equal(page.works[0].title.length, 201)
  assert.equal(page.works[0].likes, 0)
  assert.equal(page.works[0].pictures, 2)
  assert.doesNotMatch(JSON.stringify(page), /ticket/, 'page media tickets stay with the page')
  assert.equal((await run('content_get_work', { id: '1' })).text, '正文')
  assert.deepEqual(calls.map(call => call[0]), ['social/folders', 'social/works', 'social/detail'])
  assert.deepEqual(calls[1][1], { platform: 'douyin', scope: 'folder', folderId: '7', cursor: '10' })
  await assert.rejects(run('content_list_works', { source: 'folder' }), /folderId/)
  await assert.rejects(run('content_list_works', { source: 'likes', folderId: '7' }), /folderId/)
  assert.equal(calls.length, 3)
})

test('without a sign-in nothing is asked of Douyin, and a risk warning tells the partner to stop', async () => {
  const out = setup({ saved: false })
  await assert.rejects(out.run('content_list_works', { source: 'likes' }), /还没有登录抖音/)
  assert.deepEqual(out.calls, [])
  const failing = code => setup({ social: async () => { throw new SocialError(code, '平台说明') } })
  for (const code of ['rate-limited', 'restricted', 'verification-required']) await assert.rejects(failing(code).run('content_list_works', { source: 'likes' }), /平台说明。不要重试/)
  await assert.rejects(failing('authentication').run('content_list_folders'), /登录已失效/)
  await assert.rejects(failing('not-found').run('content_get_work', { id: '1' }), /content_list_works/)
  await assert.rejects(failing('bad-request').run('content_list_works', { source: 'folder', folderId: '7' }), /content_list_folders/)
})

test('parsing waits for the records it asked for, and hands back what is still running', async () => {
  const one = { ...video(), state: 'parsing', content: undefined, media: [] }
  const records = [one, live()]
  const { run } = setup({ records, parse: { submit: async ({ text }) => { assert.equal(text, '看这个 https://v.douyin.com/one/'); setTimeout(() => Object.assign(one, video()), 20); return { created: [{ id: A }], existing: [B] } } } })
  const { records: done } = await run('content_parse_links', { text: '看这个 https://v.douyin.com/one/' })
  assert.deepEqual(done.map(row => [row.recordId, row.state, row.alreadyParsed]), [[A, 'done', false], [B, 'partial', true]])
  assert.equal(done[0].title, '春日 穿搭')

  const slow = { ...video(), state: 'saving' }
  const waiting = setup({ records: [slow], waitMs: 20, parse: { reread: async () => slow } })
  assert.equal((await waiting.run('content_retry_record', { recordId: A })).state, 'saving')
  const controller = new AbortController()
  const stopped = setup({ records: [slow], waitMs: 5000, parse: { reread: async () => slow } }).run('content_retry_record', { recordId: A }, controller.signal)
  setTimeout(() => controller.abort(), 20)
  await assert.rejects(stopped, { name: 'AbortError' })
})

test('records are found by words and state, and a record lists the files the page offers', async () => {
  const { run } = setup({ records: [video(), live(), { ...video(), id: 'c'.repeat(32), state: 'failed', content: undefined, media: [], problem: { code: 'gone', message: '作品已删除' } }] })
  assert.equal((await run('content_list_records')).total, 3)
  assert.deepEqual((await run('content_list_records', { query: '街拍' })).records.map(row => row.recordId), [B])
  assert.deepEqual((await run('content_list_records', { state: 'done' })).records.map(row => row.recordId), [A, B])
  assert.equal((await run('content_list_records', { state: 'failed' })).records[0].problem, '作品已删除')
  assert.equal((await run('content_list_records', { limit: 1 })).records.length, 1)
  const files = (await run('content_get_record', { recordId: A })).files
  assert.deepEqual(files, [{ file: 1, type: 'video', name: 'big.mp4', width: 1080, height: 1920, bytes: 900, seconds: 12, saved: true }])
  assert.deepEqual((await run('content_get_record', { recordId: B })).files.map(file => file.name), ['1.jpg', '1.mov'])
  await assert.rejects(run('content_get_record', { recordId: 'f'.repeat(32) }), /没有这条解析记录/)
})

test('a download takes the offered files only, in the version the page would', async () => {
  const exported = []
  const { run } = setup({ parse: { export: async ({ files }) => { exported.push(files); return { saved: ['/Downloads/big.mp4'], failed: 0 } } } })
  assert.deepEqual(await run('content_download', { recordId: A }), { saved: ['/Downloads/big.mp4'], failed: 0 })
  await run('content_download', { recordId: B, files: [1, 1] })
  assert.deepEqual(exported, [[{ id: A, media: 1, variant: 1, name: 'big.mp4' }], [{ id: B, media: 1, variant: 0, name: '1.mov' }]])
  await assert.rejects(run('content_download', { recordId: A, files: [0] }), /没有这个文件编号/)
  await assert.rejects(run('content_download', { recordId: A, files: [9] }), /没有这个文件编号/)
  assert.equal(exported.length, 2)
})

test('the App registers its tools as one capability and takes them back when it closes', async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-content-tools-')))
  try {
    const products = new ProductCapabilities()
    const app = createContentApp({ pluginsRoot: root, capabilities: { provideCapabilities: (owner, value) => products.provide(owner, value) } })
    const [entry] = [...products.entries]
    assert.deepEqual([entry.id, entry.owner, entry.tools.length], ['content', '内容运营', 8])
    await app.close()
    assert.equal(products.entries.size, 0)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
