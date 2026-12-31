import { randomBytes } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { join } from 'node:path'
import { CONTENT_ROOT } from './config.mjs'
import { PLATFORMS, SocialError, readAccount, readFolders, readPageAccount, readWorks, readDetail } from './social-platforms.mjs'
import { closedMessage, isPlatformOpen } from './social-catalog.mjs'
import { createSites } from './social-browser.mjs'
import { loadSessionState, saveSessionState } from './social-session-state.mjs'
import { inspectLoginPage } from './social-auth.mjs'
import { MediaImageCache, createHttpsMediaFetch } from './social-media.mjs'

export const MEDIA_PATH = '/dsh-content/media'
const MEDIA_DOMAINS = {
  douyin: ['douyinvod.com', 'douyinpic.com', 'byteimg.com', 'ibytedtos.com', 'pstatp.com', 'bytecdn.cn'],
  xiaohongshu: ['xhscdn.com'],
}

export function safeMediaUrl(platform, value) {
  try {
    const url = new URL(value)
    // XHS returns HTTP CDN links even though its media supports HTTPS.
    if (platform === 'xiaohongshu' && url.protocol === 'http:') url.protocol = 'https:'
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null
    return MEDIA_DOMAINS[platform]?.some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain)) ? url.href : null
  } catch { return null }
}

function validatePayload(payload, allowed) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || Object.keys(payload).some(key => !allowed.includes(key))) throw new SocialError('bad-request', '收藏请求参数无效')
  for (const key of ['platform', 'scope', 'folderId', 'cursor', 'id']) {
    if (payload[key] !== undefined && (typeof payload[key] !== 'string' || payload[key].length > 2000)) throw new SocialError('bad-request', '收藏请求参数无效')
  }
}

function bufferStream(bytes) {
  return new ReadableStream({
    start(controller) {
      if (bytes.length) controller.enqueue(bytes)
      controller.close()
    },
  })
}

const READ_FAILURES = new Set(['network-error', 'page-closed', 'invalid-response', 'platform-error'])
// Showing the page before its sign-in panel stands there would show it empty; a page that never brings one is shown anyway.
const PANEL_WAIT_MS = 6000

export class SocialLibrary {
  constructor({ root = CONTENT_ROOT, desktop, sites = createSites(desktop),
    requestInterval = 2000, requestTimeout = 25000, authTimeout = 15 * 60_000, pollInterval = 1000, now = Date.now,
    wait = (ms, signal) => delay(ms, undefined, { signal }),
    inspectPage = inspectLoginPage,
    mediaFetch,
    // Adapter checks open every platform; the product follows the shared catalog.
    platformOpen = isPlatformOpen,
  } = {}) {
    this.platformOpen = platformOpen
    this.sites = sites
    this.root = root
    this.requestInterval = requestInterval
    this.requestTimeout = requestTimeout
    this.authTimeout = authTimeout
    this.pollInterval = pollInterval
    this.now = now
    this.wait = wait
    this.inspectPage = inspectPage
    // Only allowlisted domestic media uses this private direct connection pool.
    const directMedia = mediaFetch ? null : createHttpsMediaFetch({ maxSockets: 8 })
    this.destroyMediaAgent = directMedia?.destroy ?? (() => {})
    this.mediaFetch = mediaFetch ?? directMedia.fetch
    this.imageCache = new MediaImageCache({ now })
    this.sessions = new Map()
    this.states = new Map()
    this.launches = new Map()
    this.queues = new Map()
    this.inflight = new Map()
    this.authTasks = new Map()
    this.clearing = new Map()
    this.tickets = new Map()
    this.requests = new Set()
    this.disposed = false
    for (const platform of Object.keys(PLATFORMS)) {
      let saved, storageError = null
      try { saved = loadSessionState(root, platform) }
      catch (error) { storageError = error; saved = { hasSavedSession: true, value: { account: null, confirmedAt: null, pause: null } } }
      this.states.set(platform, { ...saved.value, hasSavedSession: saved.hasSavedSession, state: storageError ? 'unavailable' : saved.value.pause ? 'paused' : saved.hasSavedSession ? 'saved' : 'disconnected',
        message: storageError?.message || saved.value.pause?.message || '', error: storageError ? { code: storageError.code } : null, storageError, epoch: 0, lastRequestAt: -Infinity, resumeSignal: null })
    }
  }

  platformStatus(platform) {
    const record = this.states.get(platform)
    const task = this.authTasks.get(platform)
    return { platform, label: PLATFORMS[platform].name, open: this.platformOpen(platform), state: record.state, account: record.account,
      hasSavedSession: record.hasSavedSession, confirmedAt: record.confirmedAt, reason: record.pause?.reason || null,
      message: record.message, error: record.error, retryAt: record.pause?.retryAt || null,
      auth: task ? { shown: task.shown, checking: task.checking } : null }
  }

  status() { return Object.keys(PLATFORMS).map(platform => this.platformStatus(platform)) }

  persist(platform) {
    const record = this.states.get(platform)
    if (record.hasSavedSession) saveSessionState(this.root, platform, { version: 1, account: record.account, confirmedAt: record.confirmedAt, pause: record.pause })
  }

  normalizeError(error) {
    return error instanceof SocialError ? error : new SocialError('social-unavailable', '读取未完成，检查网络后重试')
  }

  recordError(platform, error, signal) {
    if (signal?.aborted || this.disposed) return new SocialError('aborted', '内容运营请求已取消', { status: this.platformStatus(platform) })
    const record = this.states.get(platform)
    const reason = this.normalizeError(error)
    if (!['bad-request', 'not-found', 'unavailable', 'account-changed', 'aborted', 'authentication-pending', 'clearing'].includes(reason.code)) record.error = { code: reason.code, ...(reason.details.phase ? { phase: reason.details.phase } : {}) }
    if (['verification-required', 'restricted', 'rate-limited'].includes(reason.code)) {
      record.pause = { reason: reason.code, message: reason.message, retryAt: reason.details.retryAt || null }
      record.state = 'paused'; record.message = reason.message
      this.cancelAuth(platform)
      this.cancelReads(platform, signal)
    } else if (reason.code === 'authentication') {
      // What was read stays on show with its media; another account's sign-in clears it (confirmAccount).
      const session = this.sessions.get(platform)
      if (session) session.account = null
      record.pause = null; record.confirmedAt = null
      record.state = 'login-required'; record.message = reason.message
      this.cancelReads(platform, signal)
    } else if (READ_FAILURES.has(reason.code)) {
      // One read failed (a folder page, a works page); the connection itself is fine and the caller shows the error.
    } else if (!['bad-request', 'not-found', 'unavailable', 'account-changed', 'aborted', 'authentication-pending', 'clearing'].includes(reason.code)) {
      if (!record.pause) record.state = 'unavailable'
      record.message = reason.message
      if (reason.code === 'state-unavailable') { record.storageError = reason; this.cancelReads(platform, signal) }
    }
    try { if (['authentication', 'verification-required', 'restricted', 'rate-limited'].includes(reason.code)) this.persist(platform) }
    catch (failure) { record.storageError = failure; record.state = 'unavailable'; record.message = failure.message; this.cancelReads(platform, signal); return new SocialError(failure.code, failure.message, { status: this.platformStatus(platform) }) }
    return new SocialError(reason.code, reason.message, { ...reason.details, status: this.platformStatus(platform) })
  }

  guardPause(platform, allowResume = false) {
    const record = this.states.get(platform)
    if (record.storageError) throw record.storageError
    const pause = record.pause
    if (pause && (!allowResume || (pause.reason === 'rate-limited' && pause.retryAt > this.now()))) throw new SocialError(pause.reason, pause.message, { retryAt: pause.retryAt })
  }

  async dispatch(endpoint, payload, { signal } = {}) {
    if (this.disposed) throw new SocialError('unavailable', '收藏服务已关闭')
    signal?.throwIfAborted()
    const fields = { status: [], connect: ['platform'], 'cancel-auth': ['platform'], verify: ['platform'], disconnect: ['platform'],
      refresh: ['platform', 'scope', 'folderId'], folders: ['platform', 'cursor'], works: ['platform', 'scope', 'folderId', 'cursor'], detail: ['platform', 'id'] }
    const command = typeof endpoint === 'string' && endpoint.startsWith('social/') ? endpoint.slice('social/'.length) : ''
    if (!Object.hasOwn(fields, command)) throw new SocialError('bad-request', '未知收藏操作')
    validatePayload(payload, fields[command])
    if (command === 'status') return this.status()
    const platform = payload.platform
    if (!Object.hasOwn(PLATFORMS, platform)) throw new SocialError('bad-request', '不支持的平台')
    // A closed platform never starts a browser or a platform request; clearing saved data stays possible.
    if (!this.platformOpen(platform) && command !== 'disconnect') throw new SocialError('platform-closed', closedMessage(platform), { status: this.platformStatus(platform) })
    const key = command + ':' + JSON.stringify(fields[command].map(field => payload[field] ?? null))
    let job = this.inflight.get(key)
    if (!job || job.controller.signal.aborted) {
      job = { platform, controller: new AbortController(), subscribers: 0, settled: false, read: ['refresh', 'verify', 'folders', 'works', 'detail'].includes(command) }
      this.inflight.set(key, job)
      job.promise = Promise.resolve().then(() => {
        job.controller.signal.throwIfAborted()
        if (this.disposed) throw new SocialError('unavailable', '收藏服务已关闭')
        return job.read ? this.enqueue(platform, job.controller.signal, () => this.execute(command, payload, job.controller.signal), command === 'verify')
          : this.control(command, platform, job.controller.signal)
      }).catch(error => {
        if (error instanceof SocialError && error.details.status) throw error
        throw this.recordError(platform, error, job.controller.signal)
      }).finally(() => { job.settled = true; if (this.inflight.get(key) === job) this.inflight.delete(key) })
    }
    return new Promise((resolve, reject) => {
      job.subscribers++
      let ended = false
      const finish = () => {
        if (ended) return false
        ended = true; signal?.removeEventListener('abort', abort)
        job.subscribers--
        if (!job.subscribers && !job.settled) job.controller.abort()
        return true
      }
      const abort = () => { if (finish()) reject(new SocialError('aborted', '内容运营请求已取消')) }
      signal?.addEventListener('abort', abort, { once: true })
      if (signal?.aborted) abort()
      job.promise.then(value => { if (finish()) resolve(value) }, error => { if (finish()) reject(error) })
    })
  }

  enqueue(platform, signal, operation, allowResume = false) {
    const previous = this.queues.get(platform) || Promise.resolve()
    const epoch = this.states.get(platform).epoch
    const next = previous.catch(() => {}).then(async () => {
      const record = this.states.get(platform)
      try {
        signal?.throwIfAborted()
        if (this.disposed || record.epoch !== epoch) throw new SocialError('aborted', '内容运营请求已取消')
        this.guardPause(platform, allowResume)
        if (allowResume) record.resumeSignal = signal
        const result = await operation()
        signal?.throwIfAborted()
        if (this.disposed || record.epoch !== epoch) throw new SocialError('aborted', '内容运营请求已取消')
        return result
      } catch (error) { throw this.recordError(platform, error, signal) }
      finally { if (record.resumeSignal === signal) record.resumeSignal = null }
    })
    this.queues.set(platform, next)
    next.finally(() => { if (this.queues.get(platform) === next) this.queues.delete(platform) }).catch(() => {})
    return next
  }

  cancelReads(platform, exceptSignal) {
    for (const job of this.inflight.values()) if (job.platform === platform && job.read && job.controller.signal !== exceptSignal) job.controller.abort()
  }

  invalidate(platform) {
    this.imageCache.clearPlatform(platform)
    const session = this.sessions.get(platform)
    if (session) { session.account = null; session.works.clear(); session.folders.clear() }
    for (const [token, ticket] of this.tickets) if (ticket.platform === platform) this.tickets.delete(token)
    for (const request of this.requests) if (request.platform === platform) request.controller.abort()
  }

  /** The platform's page, at its home when it has just been opened; signing in opens it without a saved sign-in. */
  async ensureSession(platform, signingIn = false) {
    if (this.disposed) throw new SocialError('unavailable', '收藏服务已关闭')
    if (this.clearing.has(platform)) throw new SocialError('clearing', '正在退出登录，请稍后重试')
    const record = this.states.get(platform)
    if (record.storageError) throw record.storageError
    const session = this.sessions.get(platform)
    if (session && !session.page.isClosed()) return session
    if (this.launches.has(platform)) return this.launches.get(platform)
    if (!signingIn && !record.hasSavedSession) throw new SocialError('authentication', '请先登录')
    const epoch = record.epoch
    const pending = (async () => {
      if (!record.pause && !this.authTasks.has(platform)) record.state = 'restoring'
      const page = await this.sites.open(platform)
      if (this.disposed || record.epoch !== epoch) { page.close(); throw new SocialError('aborted', '内容运营请求已取消') }
      const next = session ?? { platform, account: null, works: new Map(), folders: new Map(), now: this.now, requestTimeout: this.requestTimeout }
      next.page = page
      next.beforeRequest = async signal => {
        signal?.throwIfAborted(); this.assertCurrent(next)
        this.guardPause(platform, record.resumeSignal === signal)
        const remaining = this.requestInterval - (this.now() - record.lastRequestAt)
        if (remaining > 0) await this.wait(remaining, signal)
        signal?.throwIfAborted(); this.assertCurrent(next)
        this.guardPause(platform, record.resumeSignal === signal)
        record.lastRequestAt = this.now()
      }
      this.sessions.set(platform, next)
      // Signing in goes to its own address right after.
      if (!signingIn) await page.goto(PLATFORMS[platform].home)
      this.assertCurrent(next)
      return next
    })()
    this.launches.set(platform, pending)
    try { return await pending } finally { if (this.launches.get(platform) === pending) this.launches.delete(platform) }
  }

  assertCurrent(session) {
    if (this.disposed || this.sessions.get(session.platform) !== session || session.page.isClosed()) throw new SocialError('page-closed', '官方页面已关闭，请重新读取')
  }

  // `passive` accepts the account the page already shows; an explicit check (继续读取) always asks the platform.
  async confirmAccount(session, signal, { passive = false } = {}) {
    const account = (passive && await readPageAccount(session, signal)) || await readAccount(session, signal)
    signal?.throwIfAborted(); this.assertCurrent(session)
    const record = this.states.get(session.platform)
    if (record.account?.id !== account.id) this.invalidate(session.platform)
    session.account = account
    record.hasSavedSession = true; record.account = account; record.confirmedAt = this.now(); record.pause = null; record.state = 'connected'; record.message = ''; record.error = null
    this.persist(session.platform)
    return account
  }

  cancelAuth(platform) {
    const task = this.authTasks.get(platform)
    if (!task) return
    this.authTasks.delete(platform); clearTimeout(task.timer); task.controller.abort()
    const record = this.states.get(platform)
    if (record.state === 'authorizing') { record.state = task.before.state; record.message = task.before.message }
    this.dropUnused(platform)
  }

  /** Lets go of a page that was opened to sign in on and has nobody signed in. */
  dropUnused(platform) {
    const record = this.states.get(platform)
    if (record.hasSavedSession || record.pause || this.authTasks.has(platform)) return
    this.sessions.get(platform)?.page.close()
    this.sessions.delete(platform)
  }

  /** Puts the platform's page in front of the user: to sign in, or, while reading is paused, to do what the platform asks. */
  startAuth(platform) {
    const record = this.states.get(platform)
    if (record.storageError) throw record.storageError
    if (record.pause?.reason === 'rate-limited') this.guardPause(platform)
    if (record.state === 'connected' && this.sessions.get(platform)?.account) return
    if (this.authTasks.has(platform)) return
    const checking = Boolean(record.pause)
    const before = { state: checking ? 'paused' : record.state === 'login-required' ? 'login-required' : 'disconnected', message: record.message }
    const task = { platform, controller: new AbortController(), checking, shown: false, before }
    this.authTasks.set(platform, task)
    record.state = 'authorizing'; record.message = ''; record.error = null
    // Left alone, it does not keep looking at the page forever.
    task.timer = setTimeout(() => this.cancelAuth(platform), this.authTimeout)
    task.timer.unref?.()
    task.done = this.runAuth(task).then(() => { if (!task.checking) this.cancelAuth(platform) }, error => {
      // Canceled while the page was still opening, it is only here to be closed.
      if (this.authTasks.get(platform) !== task || task.controller.signal.aborted) { this.dropUnused(platform); return }
      this.cancelAuth(platform)
      const reason = this.recordError(platform, error, null)
      if (record.state === before.state) { record.message = reason.message; record.error = { code: reason.code } }
    })
  }

  async runAuth(task) {
    const { platform, controller: { signal } } = task
    const { login } = PLATFORMS[platform]
    const session = await this.ensureSession(platform, true)
    signal.throwIfAborted()
    await session.page.goto(login)
    signal.throwIfAborted()
    // What the platform wants checked shows on its page, and only the user can say it is done (`verify`).
    if (task.checking) { task.shown = true; return }
    const confirm = () => this.enqueue(platform, signal, () => this.confirmAccount(session, signal))
    for (let waited = 0, stale = false; ; waited += this.pollInterval) {
      // A page on its way to the next one has no answer yet.
      const state = await this.inspectPage(session).catch(error => { if (error.code === 'page-closed') throw error; return { loggedIn: false, panel: false } })
      signal.throwIfAborted()
      if (state.loggedIn) {
        try { return await confirm() } catch (error) {
          // The page still counts a sign-in the platform no longer accepts. Forgetting it brings the panel back.
          if (error.code !== 'authentication' || stale) throw error
          stale = true
          this.states.get(platform).state = 'authorizing'
          await this.sites.clear(platform)
          session.page = await this.sites.open(platform)
          signal.throwIfAborted()
          await session.page.goto(login)
          waited = 0
          continue
        }
      }
      task.shown ||= state.panel || waited >= PANEL_WAIT_MS
      await this.wait(this.pollInterval, signal)
    }
  }

  async control(command, platform, signal) {
    if (command === 'cancel-auth') { this.cancelAuth(platform); return this.status() }
    if (command === 'connect') { if (this.clearing.has(platform)) throw new SocialError('clearing', '正在退出登录，请稍后重试'); this.startAuth(platform); return this.status() }
    if (this.clearing.has(platform)) { await this.clearing.get(platform); return this.status() }
    const record = this.states.get(platform)
    record.epoch++; this.cancelAuth(platform); this.cancelReads(platform); this.invalidate(platform)
    const clearing = (async () => {
      await this.launches.get(platform)?.catch(() => {})
      this.sessions.get(platform)?.page.close()
      this.sessions.delete(platform)
      try { await this.sites.clear(platform) }
      catch { throw new SocialError('clear-failed', '没能清除登录信息，请稍后重试') }
      await rm(join(this.root, platform), { recursive: true, force: true, maxRetries: 5 })
      Object.assign(record, { state: 'disconnected', hasSavedSession: false, account: null, confirmedAt: null, pause: null, message: '', error: null, storageError: null })
    })()
    this.clearing.set(platform, clearing)
    try { await clearing; return this.status() } finally { this.clearing.delete(platform) }
  }

  async execute(command, payload, signal) {
    const { platform } = payload
    if (command === 'verify') this.cancelAuth(platform)
    else if (this.authTasks.has(platform)) throw new SocialError('authentication-pending', '正在登录，完成后再读取')
    if (['works', 'refresh'].includes(command) && !['likes', 'favorites', 'folder'].includes(payload.scope)) throw new SocialError('bad-request', '收藏分类无效')
    const record = this.states.get(platform)
    const previousAccount = record.account?.id
    let session
    try {
      session = await this.ensureSession(platform)
      signal.throwIfAborted()
      await this.confirmAccount(session, signal, { passive: command !== 'verify' })
    } finally {
      // A restore that ends unconfirmed (failed or canceled) leaves the login data saved; a failure that says
      // more about the connection replaces this state when it is recorded.
      if (record.state === 'restoring') record.state = 'saved'
    }
    if (command === 'verify') return this.status()
    if (command !== 'refresh' && previousAccount && previousAccount !== session.account.id) throw new SocialError('account-changed', '账号已切换，请刷新当前账号的收藏')
    if (command === 'folders') {
      const result = await readFolders(session, payload.cursor, signal)
      signal.throwIfAborted(); this.assertCurrent(session)
      for (const folder of result.items) session.folders.set(folder.id, folder)
      return result
    }
    if (command === 'refresh') {
      const changed = previousAccount && previousAccount !== session.account.id
      let scope = changed ? 'favorites' : payload.scope
      let folderId = scope === 'folder' ? payload.folderId : undefined
      const empty = () => ({ items: [], hasMore: false, cursor: null })
      const readPart = async operation => {
        try { return await operation() }
        catch (error) {
          signal.throwIfAborted()
          const reason = this.normalizeError(error)
          if (!['network-error', 'invalid-response', 'platform-error', 'social-unavailable', 'unavailable', 'bad-request'].includes(reason.code)) throw this.recordError(platform, error, signal)
          return { ...empty(), error: { code: reason.code, message: reason.message } }
        }
      }
      // The first screen needs only the works. Douyin folders follow in their own request (social/folders) unless
      // the selected folder has to be validated first; `folders: null` tells the client to load them.
      const folders = platform === 'douyin' && scope === 'folder' ? await readPart(() => readFolders(session, undefined, signal)) : platform === 'douyin' ? null : empty()
      signal.throwIfAborted(); this.assertCurrent(session)
      if (folders && !folders.error) {
        if (!folders.hasMore) session.folders.clear()
        for (const folder of folders.items) session.folders.set(folder.id, folder)
        if (scope === 'folder' && !folders.hasMore && !session.folders.has(folderId)) { scope = 'favorites'; folderId = undefined }
      }
      if (scope === 'folder' && !session.folders.has(folderId)) throw new SocialError('bad-request', '请先读取当前账号的收藏夹')
      const works = await readPart(() => readWorks(session, scope, folderId, undefined, signal))
      signal.throwIfAborted(); this.assertCurrent(session)
      return { status: this.platformStatus(platform), scope, folderId: folderId || '', folders, works: { ...works, items: works.items.map(work => { this.cacheWork(session, work); return this.publicWork(session, work) }) } }
    }
    if (command === 'works') {
      if (payload.scope === 'folder' && !session.folders.has(payload.folderId)) throw new SocialError('bad-request', '请先读取当前账号的收藏夹')
      const result = await readWorks(session, payload.scope, payload.folderId, payload.cursor, signal)
      signal.throwIfAborted(); this.assertCurrent(session)
      return { ...result, items: result.items.map(work => { this.cacheWork(session, work); return this.publicWork(session, work) }) }
    }
    const work = session.works.get(payload.id)
    if (!work) throw new SocialError('not-found', '请刷新列表后重新选择作品')
    const detail = await readDetail(session, work, signal)
    signal.throwIfAborted(); this.assertCurrent(session)
    if (detail.id !== work.id) throw new SocialError('invalid-response', '平台返回的作品与所选作品不一致')
    this.cacheWork(session, detail)
    return this.publicWork(session, detail)
  }

  cacheWork(session, work) {
    session.works.set(work.id, work)
    // Bounded browsing cache.
    if (session.works.size > 5000) session.works.delete(session.works.keys().next().value)
  }

  media(platform, url) {
    const safe = safeMediaUrl(platform, url)
    if (!safe) return ''
    const now = this.now()
    for (const [token, ticket] of this.tickets) {
      if (ticket.expires <= now) this.tickets.delete(token)
      else if (ticket.platform === platform && ticket.url === safe) return MEDIA_PATH + '/' + token
    }
    if (this.tickets.size >= 10000) this.tickets.delete(this.tickets.keys().next().value)
    const token = randomBytes(32).toString('hex')
    this.tickets.set(token, { platform, url: safe, expires: now + 60 * 60 * 1000 })
    return MEDIA_PATH + '/' + token
  }

  publicWork(session, work) {
    const { token: _token, ...publicWork } = work
    return { ...publicWork, authorAvatar: this.media(session.platform, work.authorAvatar) || undefined, cover: this.media(session.platform, work.cover), images: work.images.map(url => this.media(session.platform, url)).filter(Boolean), video: this.media(session.platform, work.video) }
  }

  /**
   * Direct in-process media open for Vora Host (no loopback HTTP server required).
   * @param {string} path Path starting with `MEDIA_PATH + '/'`.
   * @param {{ range?: string, signal?: AbortSignal }} [options]
   * @returns {Promise<{ status: number, headers?: Record<string, string>, body?: ReadableStream, cancel?: () => void }>}
   */
  async openMedia(path, { range, signal } = {}) {
    if (this.disposed || typeof path !== 'string' || !path.startsWith(MEDIA_PATH + '/')) return { status: 404 }
    const token = path.slice(MEDIA_PATH.length + 1)
    const ticket = this.tickets.get(token)
    if (!ticket || ticket.expires <= this.now()) return { status: 404 }
    if (range !== undefined && !/^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/.test(range)) return { status: 416 }
    const cached = !range && this.imageCache.get(token)
    if (cached) {
      return {
        status: 200,
        headers: { 'content-type': cached.headers['Content-Type'], 'content-length': String(cached.body.length) },
        body: bufferStream(cached.body),
      }
    }
    const request = { platform: ticket.platform, controller: new AbortController() }
    this.requests.add(request)
    const cleanup = () => {
      request.controller.abort()
      this.requests.delete(request)
    }
    const fetchSignal = signal
      ? AbortSignal.any([request.controller.signal, signal, AbortSignal.timeout(120000)])
      : AbortSignal.any([request.controller.signal, AbortSignal.timeout(120000)])
    try {
      let url = ticket.url, upstream
      for (let redirects = 0; redirects <= 3; redirects++) {
        upstream = await this.mediaFetch(url, {
          method: 'GET',
          redirect: 'manual',
          signal: fetchSignal,
          headers: { ...(range ? { Range: range } : {}), Referer: PLATFORMS[ticket.platform].home, 'Accept-Encoding': 'identity' },
        })
        if (![301, 302, 303, 307, 308].includes(upstream.status)) break
        await upstream.body?.cancel()
        url = safeMediaUrl(ticket.platform, new URL(upstream.headers.get('location') || '', url).href)
        if (!url || redirects === 3) throw new Error('unsafe media redirect')
      }
      const mime = upstream.headers.get('content-type') || ''
      if (![200, 206].includes(upstream.status) || !/^(image\/(jpeg|png|webp|avif|gif)|video\/(mp4|webm)|application\/octet-stream)(;|$)/i.test(mime) || !upstream.body) {
        await upstream.body?.cancel()
        cleanup()
        return { status: 502 }
      }
      const image = /^image\//i.test(mime) && upstream.status === 200 && !range
      const headers = { 'content-type': mime }
      for (const key of ['content-length', 'content-range', 'accept-ranges']) {
        if (upstream.headers.has(key)) headers[key] = upstream.headers.get(key)
      }
      if (upstream.headers.get('content-encoding') && upstream.headers.get('content-encoding') !== 'identity') delete headers['content-length']
      const cacheHeaders = {
        'Content-Type': mime,
        'Cache-Control': 'private, no-cache',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Referrer-Policy': 'no-referrer',
      }
      const chunks = []
      let size = 0
      const maxImageBytes = this.imageCache.maxImageBytes
      const body = upstream.body.pipeThrough(new TransformStream({
        transform(chunk, controller) {
          if (image) {
            size += chunk.byteLength
            if (size <= maxImageBytes) chunks.push(Buffer.from(chunk))
            else chunks.length = 0
          }
          controller.enqueue(chunk)
        },
        flush: () => {
          this.requests.delete(request)
          if (image && size <= maxImageBytes && !request.controller.signal.aborted && this.tickets.get(token) === ticket && !this.disposed) {
            this.imageCache.put(token, ticket, cacheHeaders, Buffer.concat(chunks))
          }
        },
      }))
      return { status: upstream.status, headers, body, cancel: cleanup }
    } catch {
      cleanup()
      return { status: 502 }
    }
  }

  async dispose() {
    this.disposed = true
    for (const platform of [...this.authTasks.keys()]) this.cancelAuth(platform)
    for (const job of this.inflight.values()) job.controller.abort()
    for (const request of this.requests) request.controller.abort()
    this.tickets.clear()
    this.imageCache.clear()
    this.destroyMediaAgent()
    await Promise.allSettled(this.launches.values())
    for (const session of this.sessions.values()) session.page.close()
    await Promise.allSettled(this.queues.values())
    await Promise.allSettled(this.clearing.values())
    this.sessions.clear()
  }
}
