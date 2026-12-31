import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { PLATFORM_CATALOG } from './social-catalog.mjs'

// Reading favourites and likes asks the addresses, with the request fields, that these projects found (vora/NOTICE):
// F2 (https://github.com/Johnserf-Seed/f2, Apache-2.0) for Douyin, redbook (https://github.com/lucasygu/redbook, MIT)
// for Xiaohongshu. The code is written for this project.
const HOMES = { douyin: 'https://www.douyin.com/', xiaohongshu: 'https://www.xiaohongshu.com/explore' }
// Douyin opens its sign-in panel by itself where a page needs an account, which spares looking for the entry on its home.
const LOGINS = { ...HOMES, douyin: 'https://www.douyin.com/user/self?showTab=favorite_collection' }
export const PLATFORMS = Object.fromEntries(Object.entries(PLATFORM_CATALOG).map(([id, entry]) => [id, { ...entry, home: HOMES[id], login: LOGINS[id] }]))

export class SocialError extends Error {
  constructor(code, message, details = {}) { super(message); this.code = code; this.details = details }
}

export function parsePlatformJson(text) {
  // Some platform IDs are JSON integers beyond JavaScript's safe range.
  return JSON.parse(text, (_key, value, context) => typeof value === 'number' && Number.isInteger(value) && !Number.isSafeInteger(value) ? context.source : value)
}

const string = (value, limit = 10000) => typeof value === 'string' ? value.slice(0, limit) : ''
const urlOf = (value) => string(value?.url_list?.[0] || value?.url_default || value?.url || value?.info_list?.[0]?.url)
const idOf = (value) => typeof value === 'number' ? Number.isSafeInteger(value) ? String(value) : '' : string(value, 200)
const positiveDimension = value => Number.isSafeInteger(value) && value > 0 ? value : undefined
const countOf = value => {
  if (Number.isSafeInteger(value) && value >= 0) return value
  if (typeof value === 'string' && /^(0|[1-9]\d*)$/.test(value) && Number.isSafeInteger(Number(value))) return Number(value)
  return undefined
}

export function normalizeWork(platform, raw) {
  if (!raw || typeof raw !== 'object') throw new SocialError('invalid-response', '平台返回了无法识别的作品')
  if (platform === 'douyin') {
    const id = idOf(raw.aweme_id)
    if (!/^\d+$/.test(id)) throw new SocialError('invalid-response', '抖音作品缺少有效 ID')
    const images = (raw.images || []).map(urlOf).filter(Boolean)
    const cover = urlOf(raw.video?.cover) ? raw.video.cover : raw.images?.[0]
    return {
      id, title: string(raw.desc, 1000) || '未命名作品', description: string(raw.desc),
      author: string(raw.author?.nickname, 200), cover: urlOf(raw.video?.cover) || images[0] || '',
      authorAvatar: urlOf(raw.author?.avatar_thumb) || urlOf(raw.author?.avatar_medium) || undefined,
      likeCount: countOf(raw.statistics?.digg_count),
      collectCount: countOf(raw.statistics?.collect_count),
      commentCount: countOf(raw.statistics?.comment_count),
      coverWidth: positiveDimension(cover?.width),
      coverHeight: positiveDimension(cover?.height),
      type: images.length ? 'images' : 'video', images,
      video: urlOf(raw.video?.play_addr), sourceUrl: `https://www.douyin.com/video/${id}`,
      publishedAt: Number.isSafeInteger(raw.create_time) && raw.create_time > 0 ? raw.create_time * 1000 : undefined,
    }
  }
  const card = raw.note_card || raw
  const id = idOf(raw.note_id || raw.id || card.note_id || card.id)
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new SocialError('invalid-response', '小红书作品缺少有效 ID')
  const streams = card.video?.media?.stream
  const video = string(streams?.EF4?.[0]?.master_url || streams?.h264?.[0]?.master_url || streams?.h265?.[0]?.master_url || card.video?.url)
  const images = (card.image_list || []).map(urlOf).filter(Boolean)
  const cover = urlOf(card.cover) ? card.cover : card.image_list?.[0]
  const token = string(raw.xsec_token || card.xsec_token, 2000)
  const source = new URL(`https://www.xiaohongshu.com/explore/${id}`)
  if (token) { source.searchParams.set('xsec_token', token); source.searchParams.set('xsec_source', 'pc_user') }
  return {
    id, title: string(card.display_title || card.title, 1000) || '未命名笔记', description: string(card.desc),
    author: string(card.user?.nickname, 200), cover: urlOf(card.cover) || images[0] || '',
    authorAvatar: string(card.user?.avatar) || undefined,
    likeCount: countOf(card.interact_info?.liked_count),
    coverWidth: positiveDimension(cover?.width),
    coverHeight: positiveDimension(cover?.height),
    type: card.type === 'video' || video ? 'video' : 'images', images, video,
    sourceUrl: source.href, token,
  }
}

export function pageResult(items, hasMore, cursor, previous) {
  if (![true, false, 0, 1].includes(hasMore)) throw new SocialError('invalid-response', '平台未返回分页状态，无法确认列表是否完整')
  const more = Boolean(hasMore)
  const next = idOf(cursor)
  if (more && (!next || next === String(previous))) throw new SocialError('invalid-response', '平台分页游标未推进，请刷新后重试')
  return { items, hasMore: more, cursor: more ? next : null }
}

export function assertResponse(platform, status, json, retryAfter, now = Date.now()) {
  if (status === 401) throw new SocialError('authentication', '登录已过期')
  if ([461, 471].includes(status)) throw new SocialError('verification-required', '平台要求安全验证，完成后继续读取')
  if (status === 403) throw new SocialError('restricted', '平台限制了当前访问，读取已暂停，请检查账号状态')
  if (status === 429) {
    const value = typeof retryAfter === 'string' ? retryAfter.trim() : ''
    let retryAt = now + 60000
    if (/^\d+$/.test(value)) {
      const candidate = now + Number(value) * 1000
      if (Number.isSafeInteger(candidate)) retryAt = candidate
    } else {
      const date = Date.parse(value)
      if (Number.isSafeInteger(date)) retryAt = Math.max(now, date)
    }
    throw new SocialError('rate-limited', '平台请求过于频繁，读取已暂停，请等待后手动重试', { retryAt })
  }
  if (status === 0) throw new SocialError('network-error', '网络请求未完成，请稍后重试')
  if (status !== 200) throw new SocialError('platform-error', `平台请求失败（HTTP ${status}），请稍后重试`)
  if (!json || typeof json !== 'object') throw new SocialError('invalid-response', '平台未返回可读取的数据，请稍后重试')
  const code = platform === 'douyin' ? json.status_code : json.code
  if (code !== 0) {
    if (platform === 'xiaohongshu' && [300011, 300012].includes(code)) throw new SocialError('restricted', '平台限制了当前账号或网络访问，读取已暂停')
    throw new SocialError('platform-error', `平台拒绝读取（${typeof code === 'number' ? code : '未知状态'}），请稍后重试`)
  }
  return json
}

const XHS_READ_METHODS = {
  '/api/sns/web/v2/user/me': 'getApiSnsWebV2UserMe',
  '/api/sns/web/v2/note/collect/page': 'getApiSnsWebV2NoteCollectPage',
  '/api/sns/web/v1/note/like/page': 'getApiSnsWebV1NoteLikePage',
  '/api/sns/web/v1/board/user': 'getApiSnsWebV1BoardUser',
  '/api/sns/web/v1/board/note': 'getApiSnsWebV1BoardNote',
  '/api/sns/web/v1/feed': 'postApiSnsWebV1Feed',
}

// The platform's own page signs every read, so nothing reads it before the app page has finished loading.
// A browser without Douyin's anti-bot cookies first gets a stub page that sets them and reloads itself; the stub
// is `complete` within half a second and has no RENDER_DATA, and a request sent from it fails as the reload
// cancels it. Signing also starts only after the app page's load (sooner gets 403).
function officialPageLoaded(platform) {
  return document.readyState === 'complete' && (platform !== 'douyin' || !!document.getElementById('RENDER_DATA'))
}

export async function waitForOfficialPage(session, signal, { timeout = 20000, interval = 200 } = {}) {
  const { platform, page } = session
  const { home, name } = PLATFORMS[platform]
  for (const end = Date.now() + timeout; ;) {
    signal?.throwIfAborted()
    if (new URL(page.url()).origin !== new URL(home).origin) throw new SocialError('page-unavailable', `${name}页面跳到了别处，请重试`)
    // A look in progress is discarded when the page replaces itself; the next look sees the new page.
    if (await page.evaluate(officialPageLoaded, platform).catch(() => false)) return
    if (Date.now() >= end) throw new SocialError('network-error', `${name}官网未完成加载，请稍后重试`)
    await delay(interval, undefined, { signal })
  }
}

async function xhsPageRequest(page, path, params, method, requestId) {
  const apiName = XHS_READ_METHODS[path]
  if (!apiName || (method === 'POST') !== apiName.startsWith('post')) throw new SocialError('bad-request', '不支持的读取操作')
  const result = await page.evaluate(async ({ apiName, params, method, requestId }) => {
    const controller = new AbortController()
    const requests = window.__dshContentRequests ||= new Map()
    requests.set(requestId, controller)
    try {
      let runtime
      const chunks = window.webpackChunkxhs_pc_web
      if (!chunks) throw new Error('Official request client unavailable')
      chunks.push([['dsh-content-' + crypto.randomUUID()], {}, require => { runtime = require }])
      const moduleId = Object.keys(runtime.m).find(id => runtime.m[id].toString().includes('function getApiSnsWebV2NoteCollectPage('))
      if (!moduleId) throw new Error('Official read methods unavailable')
      const api = Object.values(runtime(moduleId)).find(value => typeof value === 'function' && value.name === apiName)
      if (!api) throw new Error('Official read method unavailable')
      // Keep raw field names while the website client supplies session signing.
      const options = { transform: false, extractData: false, timeout: 25000, signal: controller.signal }
      try {
        const json = await (method === 'GET' ? api({ ...options, params }) : api(params, options))
        return { status: 200, json }
      } catch (error) {
        const headers = error.response?.headers || error.headers
        const json = error.response?.data || error.data || (typeof error.code === 'number' ? { code: error.code } : null)
        return { status: error.response?.status || error.status || (typeof json?.code === 'number' ? 200 : 0), json, retryAfter: headers?.get?.('retry-after') || headers?.['retry-after'] || null }
      }
    } finally { requests.delete(requestId) }
  }, { apiName, params, method, requestId })
  return result
}

export async function platformRequest(session, path, params = {}, method = 'GET', signal) {
  signal?.throwIfAborted()
  await session.beforeRequest?.(signal)
  await waitForOfficialPage(session, signal)
  signal?.throwIfAborted()
  const { platform, page } = session
  const requestId = randomUUID()
  let rejectRequest
  const canceled = new Promise((_resolve, reject) => { rejectRequest = reject })
  const stopPageRequest = () => { void page.evaluate(id => window.__dshContentRequests?.get(id)?.abort(), requestId).catch(() => {}) }
  const abort = () => { stopPageRequest(); rejectRequest(new SocialError('aborted', '内容运营请求已取消')) }
  signal?.addEventListener('abort', abort, { once: true })
  // The official website wrapper can stall or discard its fetch timeout options.
  const timer = setTimeout(() => { stopPageRequest(); rejectRequest(new SocialError('network-error', '平台读取超时，请稍后重试')) }, session.requestTimeout ?? 25000)
  try {
    let result
    if (platform === 'douyin') {
      const query = new URLSearchParams({ device_platform: 'webapp', aid: '6383', channel: 'channel_pc_web', pc_client_type: '1', publish_video_strategy_type: '2', version_code: '290100', version_name: '29.1.0', cookie_enabled: 'true', ...params })
      // The official page's fetch wrapper supplies its current request signature.
      result = await Promise.race([page.evaluate(async ({ path, query, method, params, requestId }) => {
        const controller = new AbortController()
        const requests = window.__dshContentRequests ||= new Map()
        requests.set(requestId, controller)
        try {
          const response = await window.fetch(path + '?' + query, {
            method, credentials: 'include', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25000)]),
            ...(method === 'POST' ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params) } : {}),
          })
          const text = await response.text()
          let json = null
          try { json = JSON.parse(text, (_key, value, context) => typeof value === 'number' && Number.isInteger(value) && !Number.isSafeInteger(value) ? context.source : value) } catch {}
          return { status: response.status, json, retryAfter: response.headers.get('retry-after') }
        } catch { return { status: 0, json: null } }
        finally { requests.delete(requestId) }
      }, { path, query: query.toString(), method, params, requestId }), canceled])
    } else {
      result = await Promise.race([xhsPageRequest(page, path, params, method, requestId), canceled])
    }
    signal?.throwIfAborted()
    return assertResponse(platform, result.status, result.json, result.retryAfter, session.now?.() ?? Date.now())
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort) }
}

export async function readAccount(session, signal) {
  const json = await platformRequest(session, session.platform === 'douyin' ? '/aweme/v1/web/user/profile/self/' : '/api/sns/web/v2/user/me', {}, 'GET', signal)
  const user = session.platform === 'douyin' ? json.user : json.data
  const id = idOf(session.platform === 'douyin' ? user?.sec_uid : user?.user_id)
  if (!id || user?.guest || user?.is_guest) throw new SocialError('authentication', '尚未读到已登录的账号，请先登录')
  return { id, name: string(user.nickname || user.nick_name, 200) || '已登录账号' }
}

// The signed-in Douyin page renders its user (RENDER_DATA) on load. Reading it costs no request, so routine reads
// confirm the account without one; it is null when the page carries no signed-in user, e.g. right after a QR login.
export async function readPageAccount(session, signal) {
  if (session.platform !== 'douyin') return null
  await waitForOfficialPage(session, signal)
  const user = await session.page.evaluate(() => {
    const node = document.getElementById('RENDER_DATA')
    if (!node) return null
    let data
    try { data = JSON.parse(decodeURIComponent(node.textContent)) } catch { return null }
    const find = (value, depth) => {
      if (!value || typeof value !== 'object' || depth > 6) return null
      if (typeof value.secUid === 'string' && value.secUid && (value.uid || value.nickname)) return value
      for (const child of Object.values(value)) { const found = find(child, depth + 1); if (found) return found }
      return null
    }
    const found = find(data, 0)
    return found && { secUid: found.secUid, nickname: found.nickname || '' }
  }).catch(() => null)
  const id = idOf(user?.secUid)
  return id ? { id, name: string(user.nickname, 200) || '已登录账号' } : null
}

export async function readFolders(session, cursor, signal) {
  if (session.platform === 'douyin') {
    const json = await platformRequest(session, '/aweme/v1/web/collects/list/', { cursor: cursor || '0', count: 30 }, 'GET', signal)
    if (!Array.isArray(json.collects_list)) throw new SocialError('invalid-response', '抖音未返回收藏夹列表')
    const items = json.collects_list.map(row => ({ id: idOf(row.collects_id), name: string(row.collects_name, 200), count: row.total_number ?? null }))
    return pageResult(items, json.has_more, json.cursor, cursor || '0')
  }
  const page = Number(cursor || 1)
  if (!Number.isInteger(page) || page < 1 || page > 10000) throw new SocialError('bad-request', '收藏夹页码无效')
  const { data } = await platformRequest(session, '/api/sns/web/v1/board/user', { user_id: session.account.id, num: 15, page }, 'GET', signal)
  if (!Array.isArray(data?.boards)) throw new SocialError('invalid-response', '小红书未返回收藏专辑列表')
  const items = data.boards.map(row => ({ id: idOf(row.id || row.board_id), name: string(row.name || row.title, 200), count: row.total ?? null }))
  // Empty accounts omit board_count; nonempty pages must still prove pagination.
  const more = typeof data.has_more === 'boolean' ? data.has_more
    : Number.isSafeInteger(data.board_count) && data.board_count >= 0 ? page * 15 < data.board_count
    : data.board_count === undefined && !items.length ? false : undefined
  return pageResult(items, more, String(page + 1), cursor || '1')
}

export async function readWorks(session, scope, folderId, cursor, signal) {
  let json, rows, next, more
  if (session.platform === 'douyin') {
    if (scope === 'likes') {
      json = await platformRequest(session, '/aweme/v1/web/aweme/favorite/', { sec_user_id: session.account.id, count: 20, max_cursor: cursor || '0', min_cursor: '0' }, 'GET', signal)
      next = json.max_cursor
    } else if (scope === 'favorites') {
      json = await platformRequest(session, '/aweme/v1/web/aweme/listcollection/', { count: 20, cursor: cursor || '0' }, 'POST', signal)
      next = json.cursor
    } else {
      json = await platformRequest(session, '/aweme/v1/web/collects/video/list/', { collects_id: folderId, count: 20, cursor: cursor || '0' }, 'GET', signal)
      next = json.cursor
    }
    rows = json.aweme_list
    more = json.has_more
  } else {
    const path = scope === 'folder' ? '/api/sns/web/v1/board/note' : scope === 'likes' ? '/api/sns/web/v1/note/like/page' : '/api/sns/web/v2/note/collect/page'
    json = (await platformRequest(session, path, { ...(scope === 'folder' ? { board_id: folderId } : { user_id: session.account.id }), num: 30, cursor: cursor || '' }, 'GET', signal)).data
    rows = json?.notes
    next = json?.cursor
    more = json?.has_more
  }
  if (!Array.isArray(rows)) {
    console.warn('[content/social] Unexpected works schema', { platform: session.platform, scope, fields: Object.keys(json || {}).map(key => key.slice(0,60)).slice(0,30) })
    throw new SocialError('invalid-response', '平台未返回作品列表，请稍后重试')
  }
  return pageResult(rows.map(row => normalizeWork(session.platform, row)), more, next, cursor || (session.platform === 'douyin' ? '0' : ''))
}

export async function readDetail(session, work, signal) {
  if (session.platform === 'douyin') {
    const json = await platformRequest(session, '/aweme/v1/web/aweme/detail/', { aweme_id: work.id }, 'GET', signal)
    return normalizeWork(session.platform, json.aweme_detail)
  }
  const { data } = await platformRequest(session, '/api/sns/web/v1/feed', {
    source_note_id: work.id, image_formats: ['jpg', 'webp', 'avif'], extra: { need_body_topic: 1 }, xsec_source: 'pc_user', xsec_token: work.token || '',
  }, 'POST', signal)
  const raw = data?.items?.find(item => (item.id || item.note_card?.note_id) === work.id)
  if (!raw) throw new SocialError('unavailable', '作品已删除、设为私密或平台暂未返回详情')
  return normalizeWork(session.platform, { ...raw, xsec_token: work.token })
}
