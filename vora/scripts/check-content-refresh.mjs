import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SocialLibrary } from '../packages/dsh-content/dsh/social-library.js'
import { normalizeWork } from '../packages/dsh-content/dsh/social-platforms.js'

const root = await mkdtemp(join(tmpdir(), 'content-refresh-'))
const calls = []
let failure = '', account = 'one', pageUser = null
const raw = { aweme_id: '123', desc: '标题', author: { nickname: '作者', avatar_thumb: { url_list: ['https://p3.douyinpic.com/avatar.jpg'] } }, statistics: { digg_count: 0 }, video: { cover: { url_list: ['https://p3.douyinpic.com/cover.jpg'], width: 600, height: 800 }, play_addr: { url_list: ['https://v.douyinvod.com/video.mp4'] } } }
const page = { url: () => 'https://www.douyin.com/', goto: async () => {}, isClosed: () => false, evaluate: async (fn, input) => {
  if (fn.name === 'officialPageLoaded') return true
  // Without arguments the look is the passive page-account read, which sends nothing.
  if (!input) return pageUser
  const path = input.path; calls.push(path)
  if (path.includes('/user/profile/')) return { status: 200, json: { status_code: 0, user: { sec_uid: account, nickname: '本人' } } }
  if (path.includes('/collects/list/')) {
    if (failure === 'folders') return { status: 500, json: null }
    if (failure === 'restricted') return { status: 403, json: null }
    return { status: 200, json: { status_code: 0, collects_list: [{ collects_id: 'f1', collects_name: '分类', total_number: 1 }], has_more: false, cursor: '0' } }
  }
  if (path.includes('/collects/video/list/')) return { status: 200, json: { status_code: 0, aweme_list: [raw], has_more: false, cursor: '0' } }
  if (path.includes('/aweme/listcollection/')) {
    if (failure === 'works') return { status: 0, json: null }
    if (failure === 'restricted') return { status: 403, json: null }
    return { status: 200, json: { status_code: 0, aweme_list: [raw], has_more: false, cursor: '0' } }
  }
  throw new Error('Unexpected source path ' + path)
} }
const context = { pages: () => [page], on() {}, close: async () => {} }
const library = new SocialLibrary({ root, requestInterval: 0, launch: async () => context })
try {
  await library.ensureSession('douyin', true)
  let result = await library.dispatch('social/refresh', { platform: 'douyin', scope: 'favorites' })
  assert.equal(result.works.items.length, 1)
  const work = result.works.items[0]
  assert.equal(work.likeCount, 0); assert.equal(work.coverWidth, 600); assert.equal(work.coverHeight, 800)
  assert.match(work.authorAvatar, /^\/dsh-content\/media\/[a-f0-9]{64}$/)
  assert.equal(JSON.stringify(result).includes('https://p3.douyinpic.com/avatar'), false)
  // The first screen reads only the works; Douyin folders follow in their own request.
  calls.length = 0
  result = await library.dispatch('social/refresh', { platform: 'douyin', scope: 'favorites' })
  assert.equal(result.folders, null, 'folders are deferred to social/folders')
  assert.deepEqual(calls.map(path => path.split('/').slice(-2, -1)[0]), ['self', 'listcollection'])
  // With the page already showing the signed-in user, routine reads send no account request at all.
  pageUser = { secUid: account, nickname: '本人' }; calls.length = 0
  await library.dispatch('social/refresh', { platform: 'douyin', scope: 'favorites' })
  assert.deepEqual(calls.map(path => path.split('/').slice(-2, -1)[0]), ['listcollection'], 'the account comes from the page')
  calls.length = 0
  await library.dispatch('social/verify', { platform: 'douyin' })
  assert.deepEqual(calls.map(path => path.split('/').slice(-2, -1)[0]), ['self'], 'an explicit check still asks the platform')
  pageUser = null
  assert.equal((await library.dispatch('social/folders', { platform: 'douyin' })).items[0].id, 'f1')
  failure = 'folders'
  await assert.rejects(library.dispatch('social/folders', { platform: 'douyin' }), { code: 'platform-error' })
  assert.equal(library.platformStatus('douyin').state, 'connected', 'a folder failure leaves the works usable')
  result = await library.dispatch('social/refresh', { platform: 'douyin', scope: 'folder', folderId: 'f1' })
  assert.equal(result.folders.error.code, 'platform-error', 'a selected folder re-reads the folders before its works')
  assert.equal(result.works.items.length, 1, 'a known folder still loads when the re-read fails')
  failure = 'works'
  result = await library.dispatch('social/refresh', { platform: 'douyin', scope: 'favorites' })
  assert.equal(result.works.error.code, 'network-error'); assert.equal(result.status.state, 'connected')
  failure = 'restricted'; calls.length = 0
  await assert.rejects(library.dispatch('social/refresh', { platform: 'douyin', scope: 'favorites' }), { code: 'restricted' })
  assert.equal(calls.length, 2, 'a security restriction stops reading at once')
  assert.equal(library.platformStatus('douyin').state, 'paused')
  failure = ''; account = 'two'; await library.dispatch('social/verify', { platform: 'douyin' })
  assert.equal(library.sessions.get('douyin').works.size, 0)
  const malformed = normalizeWork('douyin', { ...raw, author: {}, statistics: { digg_count: '1.2万' }, video: { cover: { url_list: ['https://p3.douyinpic.com/cover'], width: -1, height: 0 } } })
  assert.equal(malformed.authorAvatar, undefined); assert.equal(malformed.likeCount, undefined); assert.equal(malformed.coverWidth, undefined); assert.equal(malformed.coverHeight, undefined)
  const xhs = normalizeWork('xiaohongshu', { id: '1234567890abcdef12345678', user: { nickname: '作者', avatar: 'https://ci.xhscdn.com/avatar' }, interact_info: { liked_count: '12' }, cover: { url_default: 'https://ci.xhscdn.com/cover', width: 800, height: 600 } })
  assert.equal(xhs.likeCount, 12); assert.equal(xhs.coverWidth, 800); assert.equal(xhs.coverHeight, 600)
} finally { await library.dispose(); await rm(root, { recursive: true, force: true }) }
console.log('content refresh passed: works-first refresh with deferred folders, passive page account, explicit verify, independent folder/work failures, security stop, optional source fields and protected author avatars')
