import { randomBytes } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { ensureOwnedDirectory, CONTENT_ROOT } from './config.mjs'
import { PLATFORMS, SocialError, readAccount, readFolders, readPageAccount, readWorks, readDetail } from './social-platforms.mjs'
import { closedMessage, isPlatformOpen } from './social-catalog.mjs'
import { clearConnection, launchConnection } from './social-browser.mjs'
import { loadSessionState, saveSessionState } from './social-session-state.mjs'
import { inspectLoginPage, prepareLoginQr, setBrowserVisible } from './social-auth.mjs'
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

const READ_FAILURES = new Set(['network-error', 'invalid-response', 'platform-error'])

export class SocialLibrary {
  constructor({ root = CONTENT_ROOT, nativeDir, launch, clearConnectionData, submitCapture = null,
    requestInterval = 2000, requestTimeout = 25000, authTimeout = 120000, pollInterval = 1000, now = Date.now,
    wait = (ms, signal) => delay(ms, undefined, { signal }),
    authPage = { inspect: inspectLoginPage, prepare: prepareLoginQr, visibility: setBrowserVisible },
    mediaFetch,
    // Adapter checks open every platform; the product follows the shared catalog.
    platformOpen = isPlatformOpen,
  } = {}) {
    this.platformOpen = platformOpen
    this.nativeDir = nativeDir
    this.launch = launch ?? (options => launchConnection({ ...options, nativeDir }))
    this.clearConnectionData = clearConnectionData ?? ((platform, store) => clearConnection(platform, store, { nativeDir }))
    this.root = root
    this.submitCapture = submitCapture
    this.requestInterval = requestInterval
    this.requestTimeout = requestTimeout
    this.authTimeout = authTimeout
    this.pollInterval = pollInterval
    this.now = now
    this.wait = wait
    this.authPage = authPage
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
      auth: task ? { imageUrl: task.ticket ? MEDIA_PATH + '/qr/' + task.ticket : null, expiresAt: task.expiresAt } : null }
  }

  status() { return Object.keys(PLATFORMS).map(platform => this.platformStatus(platform)) }

  persist(platform) {
    const record = this.states.get(platform)
    if (record.hasSavedSession) saveSessionState(this.root, platform, { version: 1, account: record.account, confirmedAt: record.confirmedAt, pause: record.pause })
  }

  normalizeError(error) {
    return error instanceof SocialError ? error : new SocialError('social-unavailable', '读取未完成：请检查网络和登录窗口，然后重试')
  }

  recordError(platform, error, signal) {
    if (signal?.aborted || this.disposed) return new SocialError('aborted', '内容运营请求已取消', { status: this.platformStatus(platform) })
    const record = this.states.get(platform)
    const reason = this.normalizeError(error)
    if (!['bad-request', 'not-found', 'unavailable', 'account-changed', 'aborted', 'authentication-pending', 'clearing'].includes(reason.code)) record.error = { code: reason.code, ...(reason.details.phase ? { phase: reason.details.phase } : {}) }
    if (['verification-required', 'restricted', 'rate-limited'].includes(reason.code)) {
      record.pause = { reason: reason.code, message: reason.message, retryAt: reason.details.retryAt || null }
      record.state = 'paused'; record.message = reason.message
      this.cancelAuth(platform, '', false)
      this.cancelReads(platform, signal)
    } else if (reason.code === 'authentication') {
      this.invalidate(platform)
      record.account = null; record.pause = null; record.confirmedAt = null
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
    const fields = { status: [], connect: ['platform'], 'open-window': ['platform'], 'cancel-auth': ['platform'], verify: ['platform'], disconnect: ['platform'],
      refresh: ['platform', 'scope', 'folderId'], folders: ['platform', 'cursor'], works: ['platform', 'scope', 'folderId', 'cursor'], detail: ['platform', 'id'], capture: ['platform', 'id', 'spaceId'] }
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
      job = { platform, controller: new AbortController(), subscribers: 0, settled: false, read: ['refresh', 'verify', 'folders', 'works', 'detail', 'capture'].includes(command) }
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

  async ensureSession(platform, create = false) {
    if (this.disposed) throw new SocialError('unavailable', '收藏服务已关闭')
    if (this.clearing.has(platform)) throw new SocialError('clearing', '正在清除该平台登录资料，请稍后重试')
    const record = this.states.get(platform)
    if (record.storageError) throw record.storageError
    let session = this.sessions.get(platform)
    if (session) {
      if (session.page.isClosed()) {
        session.page = await session.context.newPage()
        await session.page.goto(PLATFORMS[platform].home, { waitUntil: 'load', timeout: 30000 })
        await this.authPage.visibility(session, false)
      }
      return session
    }
    if (this.launches.has(platform)) return this.launches.get(platform)
    if (!create && !record.hasSavedSession) throw new SocialError('authentication', '请使用自己的账号扫码登录')
    const epoch = record.epoch
    const pending = (async () => {
      ensureOwnedDirectory(this.root)
      const path = ensureOwnedDirectory(join(this.root, platform))
      record.hasSavedSession = true
      if (!record.pause) record.state = this.authTasks.has(platform) ? 'authorizing' : 'restoring'
      let context
      try { context = await this.launch({ platform, path }) }
      catch (error) { throw error instanceof SocialError ? error : new SocialError('browser-unavailable', '无法打开内容运营连接窗口，请重新安装 Vora Agent 后重试') }
      if (this.disposed || record.epoch !== epoch) { await context.close(); throw new SocialError('aborted', '内容运营请求已取消') }
      session = { platform, context, page: context.pages()[0] || await context.newPage(), account: null, works: new Map(), folders: new Map(), now: this.now, requestTimeout: this.requestTimeout }
      session.beforeRequest = async signal => {
        signal?.throwIfAborted(); this.assertCurrent(session)
        this.guardPause(platform, record.resumeSignal === signal)
        const remaining = this.requestInterval - (this.now() - record.lastRequestAt)
        if (remaining > 0) await this.wait(remaining, signal)
        signal?.throwIfAborted(); this.assertCurrent(session)
        this.guardPause(platform, record.resumeSignal === signal)
        record.lastRequestAt = this.now()
      }
      this.sessions.set(platform, session)
      context.on('close', () => {
        if (this.sessions.get(platform) !== session) return
        this.cancelAuth(platform, '', false); this.invalidate(platform); this.sessions.delete(platform)
        record.epoch++; this.cancelReads(platform)
        record.state = record.pause ? 'paused' : 'saved'; record.message = record.pause?.message || ''
      })
      try {
        await session.page.goto(PLATFORMS[platform].home, { waitUntil: 'load', timeout: 30000 })
        await this.authPage.visibility(session, false)
        this.assertCurrent(session)
        return session
      } catch (error) { this.invalidate(platform); this.sessions.delete(platform); await context.close(); throw error }
    })()
    this.launches.set(platform, pending)
    try { return await pending } finally { if (this.launches.get(platform) === pending) this.launches.delete(platform) }
  }

  assertCurrent(session) {
    if (this.disposed || this.sessions.get(session.platform) !== session || session.page.isClosed()) throw new SocialError('browser-unavailable', '连接窗口已关闭，登录资料已保留，请重新读取')
  }

  // `passive` accepts the account the page already shows; an explicit check (继续读取) always asks the platform.
  async confirmAccount(session, signal, { passive = false } = {}) {
    const account = (passive && await readPageAccount(session, signal)) || await readAccount(session, signal)
    signal?.throwIfAborted(); this.assertCurrent(session)
    const record = this.states.get(session.platform)
    if (record.account?.id !== account.id) this.invalidate(session.platform)
    session.account = account
    record.account = account; record.confirmedAt = this.now(); record.pause = null; record.state = 'connected'; record.message = ''; record.error = null
    this.persist(session.platform)
    return account
  }

  cancelAuth(platform, message = '扫码等待已取消，登录资料已保留', updateState = true) {
    const task = this.authTasks.get(platform)
    if (!task) return
    this.authTasks.delete(platform); clearTimeout(task.timer); task.controller.abort()
    if (task.ticket) this.tickets.delete(task.ticket)
    if (updateState && this.states.get(platform).state === 'authorizing') {
      const record = this.states.get(platform)
      record.state = 'login-required'; record.message = message
    }
  }

  startAuth(platform) {
    this.guardPause(platform)
    const record = this.states.get(platform)
    if (record.state === 'connected' && this.sessions.get(platform)?.account) return
    if (this.authTasks.has(platform)) return
    const task = { platform, controller: new AbortController(), expiresAt: this.now() + this.authTimeout, ticket: null }
    this.authTasks.set(platform, task); record.state = 'authorizing'; record.message = ''; record.error = null
    task.timer = setTimeout(() => this.cancelAuth(platform, '二维码已失效，请重新生成'), this.authTimeout)
    task.timer.unref?.()
    task.done = this.runAuth(task).catch(error => {
      if (this.authTasks.get(platform) === task && !task.controller.signal.aborted) this.recordError(platform, error, task.controller.signal)
    }).finally(() => {
      if (this.authTasks.get(platform) === task) {
        this.authTasks.delete(platform); clearTimeout(task.timer)
        if (task.ticket) this.tickets.delete(task.ticket)
      }
    })
  }

  async runAuth(task) {
    const { platform, controller } = task
    const signal = controller.signal
    const current = () => { signal.throwIfAborted(); if (this.authTasks.get(platform) !== task) throw new SocialError('aborted', '扫码等待已取消') }
    const session = await this.ensureSession(platform, true)
    current()
    const pageState = await this.authPage.inspect(session)
    current()
    if (pageState.loggedIn) {
      await this.enqueue(platform, signal, () => this.confirmAccount(session, signal))
      return
    }
    if (process.platform === 'win32') {
      // A guest page can retain the expired image after its scan ticket is cancelled.
      if (session.qrRequested) {
        await session.page.goto(PLATFORMS[platform].home, { waitUntil: 'load', timeout: 30000 })
        current()
      }
      session.qrRequested = true
    }
    const image = await this.authPage.prepare(session, signal)
    current()
    this.invalidate(platform)
    const record = this.states.get(platform)
    record.account = null; record.confirmedAt = null
    this.persist(platform)
    task.ticket = randomBytes(32).toString('hex')
    this.tickets.set(task.ticket, { kind: 'qr', platform, bytes: image.bytes, expires: task.expiresAt, task })
    while (this.now() < task.expiresAt) {
      await this.wait(this.pollInterval, signal)
      current()
      const state = await this.authPage.inspect(session)
      current()
      if (state.loggedIn) { await this.enqueue(platform, signal, () => this.confirmAccount(session, signal)); return }
      if (state.expired || (state.qrSource && image.source && state.qrSource !== image.source)) { this.cancelAuth(platform, '二维码已失效，请重新生成'); return }
    }
    this.cancelAuth(platform, '二维码已失效，请重新生成')
  }

  async control(command, platform, signal) {
    if (command === 'cancel-auth') { this.cancelAuth(platform); return this.status() }
    if (command === 'connect') { if (this.clearing.has(platform)) throw new SocialError('clearing', '正在清除登录资料'); this.startAuth(platform); return this.status() }
    if (command === 'open-window') {
      const session = await this.ensureSession(platform, true)
      signal.throwIfAborted(); await this.authPage.visibility(session, true)
      const record = this.states.get(platform)
      if (record.state === 'restoring') record.state = 'login-required'
      return this.status()
    }
    if (this.clearing.has(platform)) { await this.clearing.get(platform); return this.status() }
    const record = this.states.get(platform)
    record.epoch++; this.cancelAuth(platform, '', false); this.cancelReads(platform); this.invalidate(platform)
    const clearing = (async () => {
      await this.launches.get(platform)?.catch(() => {})
      await this.sessions.get(platform)?.context.close()
      this.sessions.delete(platform)
      if (record.hasSavedSession) {
        // WebKit stores live outside this directory. WebView2 releases files here after its controller closes.
        try { await this.clearConnectionData(platform) }
        catch { throw new SocialError('clear-failed', '无法清除连接窗口中的登录资料，请稍后重试') }
        ensureOwnedDirectory(this.root)
        const directory = ensureOwnedDirectory(join(this.root, platform))
        try {
          await rm(directory, { recursive: true, force: true, maxRetries: process.platform === 'win32' ? 10 : 0 })
        } catch (error) {
          if (process.platform !== 'win32') throw error
          throw new SocialError('clear-failed', '无法清除连接窗口中的登录资料，请关闭其他内容运营窗口后重试')
        }
      }
      Object.assign(record, { state: 'disconnected', hasSavedSession: false, account: null, confirmedAt: null, pause: null, message: '', error: null, storageError: null })
    })()
    this.clearing.set(platform, clearing)
    try { await clearing; return this.status() } finally { this.clearing.delete(platform) }
  }

  async execute(command, payload, signal) {
    const { platform } = payload
    if (command === 'verify') this.cancelAuth(platform, '', false)
    else if (this.authTasks.has(platform)) throw new SocialError('authentication-pending', '正在等待扫码，请完成登录后读取')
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
    if (command === 'detail') {
      const detail = await readDetail(session, work, signal)
      signal.throwIfAborted(); this.assertCurrent(session)
      if (detail.id !== work.id) throw new SocialError('invalid-response', '平台返回的作品与所选作品不一致')
      this.cacheWork(session, detail)
      return this.publicWork(session, detail)
    }
    if (!this.submitCapture) throw new SocialError('unavailable', '「任务看板」暂不可用，无法投递作品')
    signal.throwIfAborted(); this.assertCurrent(session)
    return this.submitCapture({
      spaceId: payload.spaceId, originKind: 'connector', contentBlocks: [{ type: 'text', text: work.description.startsWith(work.title) ? work.description : [work.title, work.description].filter(Boolean).join('\n') }, { type: 'url', url: work.sourceUrl }],
      contextText: PLATFORMS[platform].name + ' · ' + work.author,
      externalRefs: [{ platform, accountId: session.account.id, contentId: work.id }],
      idempotencyKey: 'social:' + platform + ':' + session.account.id + ':' + work.id,
    })
  }

  cacheWork(session, work) {
    session.works.set(work.id, work)
    // Bounded browsing cache; captures are owned by the workbench.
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
    const pathname = path.slice(MEDIA_PATH.length + 1)
    const qr = pathname.startsWith('qr/')
    const token = qr ? pathname.slice(3) : pathname
    const ticket = this.tickets.get(token)
    if (!ticket || ticket.expires <= this.now() || qr !== (ticket.kind === 'qr')) return { status: 404 }
    if (qr) {
      if (this.authTasks.get(ticket.platform) !== ticket.task) return { status: 404 }
      if (range !== undefined) return { status: 416 }
      const bytes = Buffer.from(ticket.bytes)
      return {
        status: 200,
        headers: { 'content-type': 'image/png', 'content-length': String(bytes.length) },
        body: bufferStream(bytes),
      }
    }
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

  mediaHandler(port) {
    return async (req, res) => {
      const host = req.headers.host
      const origins = [`http://127.0.0.1:${port}`, `http://localhost:${port}`]
      const allowed = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
        && origins.includes('http://' + host)
        && (!req.headers.origin || origins.includes(req.headers.origin))
        && (!req.headers['sec-fetch-site'] || ['same-origin', 'none'].includes(req.headers['sec-fetch-site']))
      if (!allowed) { res.writeHead(403).end(); return }
      if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { Allow: 'GET, HEAD' }).end(); return }
      const pathname = new URL(req.url, origins[0]).pathname.slice(MEDIA_PATH.length + 1)
      const qr = pathname.startsWith('qr/')
      const token = qr ? pathname.slice(3) : pathname
      const ticket = this.tickets.get(token)
      if (this.disposed || !ticket || ticket.expires <= this.now() || qr !== (ticket.kind === 'qr')) { res.writeHead(404).end(); return }
      if (qr) {
        if (this.authTasks.get(ticket.platform) !== ticket.task) { res.writeHead(404).end(); return }
        if (req.headers.range) { res.writeHead(416).end(); return }
        res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': ticket.bytes.length, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Referrer-Policy': 'no-referrer' })
        res.end(req.method === 'HEAD' ? undefined : ticket.bytes)
        return
      }
      const range = req.headers.range
      if (range !== undefined && !/^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/.test(range)) { res.writeHead(416).end(); return }
      const cached = !range && this.imageCache.get(token)
      if (cached) {
        if (req.headers['if-none-match'] === cached.headers.ETag) { res.writeHead(304, cached.headers).end(); return }
        res.writeHead(200, cached.headers)
        res.end(req.method === 'HEAD' ? undefined : cached.body)
        return
      }
      const request = { platform: ticket.platform, controller: new AbortController() }
      this.requests.add(request)
      const abort = () => { if (!res.writableFinished) request.controller.abort() }
      res.on('close', abort)
      try {
        let url = ticket.url, upstream
        for (let redirects = 0; redirects <= 3; redirects++) {
          upstream = await this.mediaFetch(url, { method: req.method, redirect: 'manual', signal: AbortSignal.any([request.controller.signal, AbortSignal.timeout(120000)]), headers: { ...(range ? { Range: range } : {}), Referer: PLATFORMS[ticket.platform].home, 'Accept-Encoding': 'identity' } })
          if (![301, 302, 303, 307, 308].includes(upstream.status)) break
          await upstream.body?.cancel()
          url = safeMediaUrl(ticket.platform, new URL(upstream.headers.get('location') || '', url).href)
          if (!url || redirects === 3) throw new Error('unsafe media redirect')
        }
        const mime = upstream.headers.get('content-type') || ''
        if (![200, 206].includes(upstream.status) || !/^(image\/(jpeg|png|webp|avif|gif)|video\/(mp4|webm)|application\/octet-stream)(;|$)/i.test(mime)) {
          await upstream.body?.cancel()
          res.writeHead(502).end(); return
        }
        const image = /^image\//i.test(mime) && upstream.status === 200 && !range
        const headers = { 'Content-Type': mime, 'Cache-Control': image ? 'private, no-cache' : 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Referrer-Policy': 'no-referrer' }
        for (const key of ['content-length', 'content-range', 'accept-ranges']) if (upstream.headers.has(key)) headers[key] = upstream.headers.get(key)
        if (upstream.headers.get('content-encoding') && upstream.headers.get('content-encoding') !== 'identity') delete headers['content-length']
        res.writeHead(upstream.status, headers)
        if (req.method === 'HEAD' || !upstream.body) { await upstream.body?.cancel(); res.end() }
        else if (image) {
          const collected = this.imageCache.collect()
          await pipeline(Readable.fromWeb(upstream.body), collected.stream, res)
          if (!request.controller.signal.aborted && this.tickets.get(token) === ticket && !this.disposed) this.imageCache.put(token, ticket, headers, collected.body())
        } else await pipeline(Readable.fromWeb(upstream.body), res)
      } catch {
        if (!res.headersSent) res.writeHead(502).end()
        else res.destroy()
      } finally { res.off('close', abort); this.requests.delete(request) }
    }
  }

  async dispose() {
    this.disposed = true
    for (const platform of this.authTasks.keys()) this.cancelAuth(platform, '', false)
    for (const job of this.inflight.values()) job.controller.abort()
    for (const request of this.requests) request.controller.abort()
    this.tickets.clear()
    this.imageCache.clear()
    this.destroyMediaAgent()
    await Promise.allSettled(this.launches.values())
    await Promise.allSettled([...this.sessions.values()].map(session => session.context.close()))
    await Promise.allSettled(this.queues.values())
    await Promise.allSettled(this.clearing.values())
    this.sessions.clear()
  }
}
