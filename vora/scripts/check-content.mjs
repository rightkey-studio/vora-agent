import assert from 'node:assert/strict'
import { mkdtemp, rm, stat, lstat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { Writable } from 'node:stream'
import { SocialLibrary, safeMediaUrl } from '../packages/dsh-content/dsh/social-library.js'
import { normalizeWork, pageResult, parsePlatformJson, readFolders } from '../packages/dsh-content/dsh/social-platforms.js'

assert.equal(safeMediaUrl('douyin', 'https://v.douyinvod.com/video.mp4'), 'https://v.douyinvod.com/video.mp4')
for (const url of ['http://v.douyinvod.com/x', 'https://douyinvod.com.evil.test/x', 'https://127.0.0.1/x', 'https://u:p@v.douyinvod.com/x', 'https://v.douyinvod.com:8000/x', 'javascript:alert(1)']) assert.equal(safeMediaUrl('douyin', url), null)
assert.equal(safeMediaUrl('xiaohongshu', 'https://v.douyinvod.com/x'), null)
assert.equal(safeMediaUrl('xiaohongshu', 'http://sns-video.xhscdn.com/video'), 'https://sns-video.xhscdn.com/video')
assert.equal(safeMediaUrl('xiaohongshu', 'http://127.0.0.1/private'), null)
assert.throws(() => pageResult([], true, 'same', 'same'), /游标/)
assert.throws(() => pageResult([], undefined, '', ''), /分页/)
assert.deepEqual(pageResult([], false, undefined, ''), { items: [], hasMore: false, cursor: null })
assert.throws(() => normalizeWork('douyin', { aweme_id: 123456789123456789 }), /ID|有效/)
assert.deepEqual(parsePlatformJson('{"collects_id":123456789123456789,"count":30}'), { collects_id: '123456789123456789', count: 30 })

const folderSession = data => ({ platform: 'xiaohongshu', account: { id: 'self' }, page: {
  url: () => 'https://www.xiaohongshu.com/explore', evaluate: async fn => fn.name === 'officialPageLoaded' || { status: 200, json: { code: 0, data } },
} })
assert.deepEqual(await readFolders(folderSession({ boards: [] })), { items: [], hasMore: false, cursor: null })
await assert.rejects(readFolders(folderSession({ boards: [{ id: 'own-folder', name: '实验', total: 2 }] })), /分页/)
const folders = await readFolders(folderSession({ boards: [{ id: 'own-folder', name: '实验', total: 2 }], board_count: 16 }))
assert.equal(folders.items[0].count, 2)
assert.equal(folders.hasMore, true)
assert.equal(folders.cursor, '2')
assert.equal((await readFolders(folderSession({ boards: [{ id: 'last', name: '末页', total: 1 }], board_count: 16 }), '2')).hasMore, false)
const ef4 = normalizeWork('xiaohongshu', { note_id: '1234567890abcdef12345678', type: 'video', video: { media: { stream: { EF4: [{ master_url: 'http://sns-video.xhscdn.com/current.mp4' }] } } } })
assert.equal(ef4.video, 'http://sns-video.xhscdn.com/current.mp4')

const root = await mkdtemp(join(tmpdir(), 'todolist-social-check-'))
const noteId = '1234567890abcdef12345678'
let authenticated = true
let accountId = 'self-one', launches = 0, apiCalls = 0, closeCallback, captured
const page = { goto: async () => {}, url: () => 'https://www.xiaohongshu.com/explore', bringToFront: async () => {}, isClosed: () => false }
const note = { note_id: noteId, xsec_token: 'test-note-token', note_card: { type: 'video', title: '<script>literal text</script>', desc: '<script>literal text</script>', user: { nickname: '作者' }, cover: { url_default: 'https://ci.xhscdn.com/cover' }, video: { media: { stream: { h264: [{ master_url: 'https://sns-video.xhscdn.com/video.mp4' }] } } } } }
page.evaluate = async (fn, input) => {
  if (fn.name === 'officialPageLoaded') return true
  const { apiName, params } = input
  apiCalls++
  const path = { getApiSnsWebV2UserMe: '/api/sns/web/v2/user/me', getApiSnsWebV2NoteCollectPage: '/api/sns/web/v2/note/collect/page', getApiSnsWebV1BoardUser: '/api/sns/web/v1/board/user', getApiSnsWebV1BoardNote: '/api/sns/web/v1/board/note' }[apiName]
  assert.ok(path, 'unexpected platform operation')
  const data = path.includes('/user/me') ? { user_id: accountId, nickname: '自己' } : path.includes('/board/user') ? { boards: [{ id: 'own-folder', name: '自己的分类', total: 1 }], board_count: 1 } : { notes: [note], has_more: false, cursor: '' }
  if (!authenticated) return { status: 403, json: null }
  if (path.includes('/board/note')) assert.equal(params.board_id, 'own-folder')
  return { status: 200, json: { code: 0, data } }
}
const context = {
  pages: () => [page], on: (name, fn) => { if (name === 'close') closeCallback = fn },
  close: async () => closeCallback?.(),
}
// The shipped catalog keeps Xiaohongshu closed: no browser, no platform request, only clearing saved data.
{
  const closedRoot = await mkdtemp(join(tmpdir(), 'content-closed-'))
  let closedLaunches = 0
  const closed = new SocialLibrary({ root: closedRoot, requestInterval: 0, launch: async () => { closedLaunches++; throw new Error('a closed platform must not launch a browser') } })
  try {
    const row = closed.status().find(entry => entry.platform === 'xiaohongshu')
    assert.equal(row.open, false); assert.equal(closed.status().find(entry => entry.platform === 'douyin').open, true)
    for (const [command, extra] of [['connect', {}], ['open-window', {}], ['verify', {}], ['refresh', { scope: 'favorites' }], ['works', { scope: 'likes' }], ['folders', {}], ['detail', { id: '1234567890abcdef12345678' }]]) {
      await assert.rejects(closed.dispatch('social/' + command, { platform: 'xiaohongshu', ...extra }), error => error.code === 'platform-closed' && error.message === '小红书暂未开放' && error.details.status.open === false, command)
    }
    assert.equal((await closed.dispatch('social/disconnect', { platform: 'xiaohongshu' })).find(entry => entry.platform === 'xiaohongshu').state, 'disconnected', 'saved data can still be cleared')
    assert.equal(closedLaunches, 0)
  } finally { await closed.dispose(); await rm(closedRoot, { recursive: true, force: true }) }
}
const social = new SocialLibrary({ platformOpen: () => true, root, requestInterval: 0, mediaFetch: (...args) => globalThis.fetch(...args), authPage: { visibility: async () => true, inspect: async () => ({ loggedIn: false }), prepare: async () => ({ bytes: Buffer.from('fixture'), source: 'fixture' }) }, submitCapture: payload => { captured = payload; return { created: true } }, launch: async ({ platform, path }) => { launches++; assert.equal(platform, 'xiaohongshu'); assert.equal(path, join(root, 'xiaohongshu')); return context } })
try {
  assert.equal(social.status().every(row => row.state === 'disconnected'), true)
  assert.equal(launches, 0)
  await assert.rejects(social.dispatch('social/connect', { platform: '__proto__' }), /平台/)
  await assert.rejects(social.dispatch('social/status', { cookie: 'never accepted' }), /参数/)
  await Promise.all([social.dispatch('social/connect', { platform: 'xiaohongshu' }), social.dispatch('social/connect', { platform: 'xiaohongshu' })])
  assert.equal(launches, 1)
  const profile = await lstat(join(root, 'xiaohongshu'))
  assert(profile.isDirectory())
  if (process.platform !== 'win32') assert.equal(profile.mode & 0o777, 0o700)
  const statuses = await social.dispatch('social/verify', { platform: 'xiaohongshu' })
  assert.equal(statuses.find(row => row.platform === 'xiaohongshu').account.id, 'self-one')
  assert.equal((await social.dispatch('social/folders', { platform: 'xiaohongshu' })).items[0].id, 'own-folder')
  assert.equal((await social.dispatch('social/works', { platform: 'xiaohongshu', scope: 'folder', folderId: 'own-folder' })).items[0].id, noteId)
  const result = await social.dispatch('social/works', { platform: 'xiaohongshu', scope: 'favorites' })
  assert.equal(result.items[0].title, '<script>literal text</script>')
  assert.equal(result.items[0].token, undefined)
  assert.match(result.items[0].video, /^\/dsh-content\/media\/[a-f0-9]{64}$/)
  assert.equal(JSON.stringify(result).includes('test-session'), false)
  const submitCapture = social.submitCapture
  social.submitCapture = null
  await assert.rejects(social.dispatch('social/capture', { platform: 'xiaohongshu', id: noteId }), /启用 dsh-workbench/)
  social.submitCapture = submitCapture
  await social.dispatch('social/capture', { platform: 'xiaohongshu', id: noteId })
  assert.equal(captured.contentBlocks[0].text, '<script>literal text</script>')
  assert.equal(captured.idempotencyKey, 'social:xiaohongshu:self-one:' + noteId)
  const tokenCount = social.tickets.size
  assert.ok(tokenCount > 0)
  const handler = social.mediaHandler(3080)
  const rejectRequest = async (headers, status, path = result.items[0].video, method = 'GET') => {
    const res = new EventEmitter()
    res.writeHead = code => { res.code = code; return res }
    res.end = () => {}
    await handler({ headers, method, url: path, socket: { remoteAddress: '127.0.0.1' } }, res)
    assert.equal(res.code, status)
  }
  await rejectRequest({ host: 'evil.test:3080' }, 403)
  await rejectRequest({ host: '127.0.0.1:3080', origin: 'https://evil.test' }, 403)
  await rejectRequest({ host: '127.0.0.1:3080', 'sec-fetch-site': 'cross-site' }, 403)
  await rejectRequest({ host: '127.0.0.1:3080' }, 405, undefined, 'POST')
  await rejectRequest({ host: '127.0.0.1:3080', range: 'bytes=0-2,4-6' }, 416)
  await rejectRequest({ host: '127.0.0.1:3080' }, 404, '/dsh-content/media/unknown')
  const realFetch = globalThis.fetch
  const receive = async (method = 'GET') => {
    const chunks = []
    const response = new Writable({ write(chunk, _encoding, done) { chunks.push(chunk); done() } })
    response.writeHead = (code, headers) => { response.code = code; response.headers = headers; response.headersSent = true; return response }
    await handler({ headers: { host: '127.0.0.1:3080', range: 'bytes=0-2' }, method, url: result.items[0].video, socket: { remoteAddress: '127.0.0.1' } }, response)
    return { response, body: Buffer.concat(chunks).toString() }
  }
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, 'https://sns-video.xhscdn.com/video.mp4')
      assert.equal(options.headers.Range, 'bytes=0-2')
      assert.equal(Object.keys(options.headers).some(key => key.toLowerCase() === 'cookie'), false)
      return new Response(options.method === 'HEAD' ? null : 'abc', { status: 206, headers: { 'content-type': 'video/mp4', 'content-range': 'bytes 0-2/20', 'content-length': '3' } })
    }
    const streamed = await receive()
    assert.equal(streamed.body, 'abc')
    assert.equal(streamed.response.code, 206)
    assert.equal(streamed.response.headers['content-range'], 'bytes 0-2/20')
    assert.equal(streamed.response.headers['Cache-Control'], 'private, no-store')
    assert.equal((await receive('HEAD')).body, '')
    let redirects = 0
    globalThis.fetch = async () => { redirects++; return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/private' } }) }
    assert.equal((await receive()).response.code, 502)
    assert.equal(redirects, 1)
    globalThis.fetch = async () => new Response('<script>bad</script>', { headers: { 'content-type': 'text/html' } })
    assert.equal((await receive()).response.code, 502)
    assert.equal(social.requests.size, 0)
  } finally { globalThis.fetch = realFetch }
  accountId = 'self-two'
  await social.dispatch('social/verify', { platform: 'xiaohongshu' })
  assert.equal(social.tickets.size, 0)
  await assert.rejects(social.dispatch('social/detail', { platform: 'xiaohongshu', id: noteId }), /重新选择/)
  await assert.rejects(social.dispatch('social/works', { platform: 'xiaohongshu', scope: 'folder', folderId: 'someone-elses-folder' }), /当前账号/)
  authenticated = false
  await assert.rejects(social.dispatch('social/works', { platform: 'xiaohongshu', scope: 'favorites' }), { code: 'restricted' })
  assert.equal(social.status().find(row => row.platform === 'xiaohongshu').state, 'paused')
  assert.equal(social.status().find(row => row.platform === 'xiaohongshu').account.id, 'self-two')
  authenticated = true
  await social.dispatch('social/verify', { platform: 'xiaohongshu' })
  assert.equal((await social.dispatch('social/works', { platform: 'xiaohongshu', scope: 'favorites' })).items.length, 1)
  await social.dispatch('social/disconnect', { platform: 'xiaohongshu' })
  assert.equal(social.status().every(row => row.account === null), true)
  await assert.rejects(stat(join(root, 'xiaohongshu')), { code: 'ENOENT' })
  assert.ok(apiCalls > 0)
} finally { await social.dispose(); await rm(root, { recursive: true, force: true }) }
await assert.rejects(social.dispatch('social/connect', { platform: 'douyin' }), /关闭/)
const raceRoot = await mkdtemp(join(tmpdir(), 'todolist-social-race-'))
let finishLaunch, launchStarted, closed = 0
const started = new Promise(resolve => { launchStarted = resolve })
const race = new SocialLibrary({ root: raceRoot, launch: async () => { launchStarted(); return new Promise(resolve => { finishLaunch = resolve }) } })
const connecting = race.dispatch('social/open-window', { platform: 'douyin' })
await started
const disposing = race.dispose()
finishLaunch({ close: async () => { closed++ } })
await assert.rejects(connecting, { code: 'aborted' })
await disposing
assert.equal(closed, 1)
assert.equal(race.sessions.size, 0)
await rm(raceRoot, { recursive: true, force: true })
console.log('content boundary checks passed (offline; live account verification is separate)')

await import('./check-content-auth.mjs')
await import('./check-content-auth-page.mjs')
await import('./check-content-browser.mjs')
await import('./check-content-state.mjs')
await import('./check-content-refresh.mjs')
await import('./check-content-client.mjs')
await import('./check-content-parse-downloads.mjs')

await import('./check-content-media.mjs')
