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
  id: A, input: 'https://v.douyin.com/one/', platform: 'douyin', state: 'done', createdAt: '2026-12-23T00:00:00Z', updatedAt: '2026-12-23T00:00:00Z',
  content: { id: '1', url: 'https://www.douyin.com/video/1', kind: 'video', title: '', text: '春日 穿搭', topics: ['穿搭'], author: '作者', likes: 0, hasLive: false },
  media: [
    { type: 'image', role: 'cover', default: 0, saved: true, variants: [variant('cover.jpg', 10)] },
    { type: 'video', role: 'primary', durationMs: 12400, default: 1, saved: true, variants: [variant('small.mp4', 100), variant('big.mp4', 900)] },
  ],
})
const live = () => ({
  id: B, input: 'https://xhslink.com/two', platform: 'xiaohongshu', state: 'partial', createdAt: '2026-12-22T00:00:00Z', updatedAt: '2026-12-22T00:00:00Z',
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
  }, files: async id => ['/Downloads/Vora/' + id[0] + '.mp4'] }
  const tools = new Map(createContentTools({ library, parse: service, waitMs: 200, pollMs: 5, ...options }).map(tool => [tool.name, tool]))
  return { calls, tools, run: (name, args = {}, signal = new AbortController().signal) => tools.get(name).execute(args, { signal }) }
}

test('partners get reading and downloading, and nothing that signs in, signs out or deletes', () => {
  const { tools } = setup()
  assert.deepEqual([...tools.keys()], ['content_list_folders', 'content_list_works', 'content_get_work', 'content_download', 'content_list_downloads', 'content_get_download', 'content_retry_download'])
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
  await assert.rejects(failing('authentication').run('content_list_folders'), /登录已过期/)
  await assert.rejects(failing('not-found').run('content_get_work', { id: '1' }), /content_list_works/)
  await assert.rejects(failing('bad-request').run('content_list_works', { source: 'folder', folderId: '7' }), /content_list_folders/)
})

test('a download waits for the links it was given, says where the files are, and hands back what is still running', async () => {
  const one = { ...video(), state: 'parsing', content: undefined, media: [] }
  const { run } = setup({ records: [one, live()], parse: { submit: async ({ text }) => { assert.equal(text, '看这个 https://v.douyin.com/one/'); setTimeout(() => Object.assign(one, video()), 20); return { created: [{ id: A }], existing: [B] } } } })
  const { downloads } = await run('content_download', { text: '看这个 https://v.douyin.com/one/' })
  assert.deepEqual(downloads.map(row => [row.id, row.state, row.alreadyDownloaded]), [[A, 'done', false], [B, 'partial', true]])
  assert.deepEqual([downloads[0].title, downloads[0].text, downloads[0].files], ['春日 穿搭', '春日 穿搭', ['/Downloads/Vora/a.mp4']])

  const slow = { ...video(), state: 'saving', progress: { got: 5 * 1048576, total: 20 * 1048576, unit: 'bytes' } }
  const waiting = setup({ records: [slow], waitMs: 20, parse: { again: async () => ({}) } })
  const row = await waiting.run('content_retry_download', { id: A })
  assert.deepEqual([row.state, row.progress], ['running', '5 / 20 MB'])
  const controller = new AbortController()
  const stopped = setup({ records: [slow], waitMs: 5000, parse: { again: async () => ({}) } }).run('content_retry_download', { id: A }, controller.signal)
  setTimeout(() => controller.abort(), 20)
  await assert.rejects(stopped, { name: 'AbortError' })
})

test('downloads are found by words and by how they ended', async () => {
  const [C, D] = ['c', 'd'].map(letter => letter.repeat(32))
  const { run } = setup({ records: [video(), live(), { ...video(), id: C, state: 'failed', content: undefined, media: [], problem: { code: 'gone', message: '作品已删除' } }, { ...video(), id: D, gone: true }] })
  const ids = async args => (await run('content_list_downloads', args)).downloads.map(row => row.id)
  assert.equal((await run('content_list_downloads')).total, 4)
  assert.deepEqual(await ids({ query: '街拍' }), [B])
  assert.deepEqual(await ids({ state: 'done' }), [A])
  assert.deepEqual(await ids({ state: 'failed' }), [B, C, D], 'without all its files, whatever became of them')
  assert.equal((await run('content_list_downloads', { state: 'failed' })).downloads[1].problem, '作品已删除')
  assert.equal((await run('content_get_download', { id: D })).state, 'moved')
  assert.deepEqual(await ids({ limit: 1 }), [A])
  await assert.rejects(run('content_get_download', { id: 'f'.repeat(32) }), /没有这条下载记录/)
})

test('the App registers its tools as one capability and takes them back when it closes', async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-content-tools-')))
  try {
    const products = new ProductCapabilities()
    const app = createContentApp({ pluginsRoot: root, downloads: join(root, 'downloads'), capabilities: { provideCapabilities: (owner, value) => products.provide(owner, value) } })
    const [entry] = [...products.entries]
    assert.deepEqual([entry.id, entry.owner, entry.tools.length], ['content', '内容运营', 7])
    await app.close()
    assert.equal(products.entries.size, 0)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
