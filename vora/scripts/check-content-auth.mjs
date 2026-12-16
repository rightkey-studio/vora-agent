import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, stat, lstat, rm, symlink, chmod } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { SocialLibrary } from '../packages/dsh-content/dsh/social-library.js'
import { assertResponse } from '../packages/dsh-content/dsh/social-platforms.js'
import { createContentRpcHandler } from '../packages/dsh-content/dsh/index.js'
import { loadSessionState } from '../packages/dsh-content/dsh/social-session-state.js'

const platform = 'xiaohongshu', payload = { platform, scope: 'favorites' }
const noteId = '1234567890abcdef12345678'
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII=', 'base64')
const fixtures = []
const settle = () => new Promise(resolve => setImmediate(resolve))
async function until(test) { for (let i = 0; i < 100; i++) { if (test()) return; await delay(5) }; assert.fail('Expected state was not reached') }
async function fixture({ saved = true, ...options } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'content-auth-'))
  if (saved) { await mkdir(join(root, platform), { mode: 0o700 }); await writeFile(join(root, platform, 'preserved-profile'), 'browser-storage') }
  const f = { root, api: [], launches: 0, accountId: 'one', loggedIn: false, expired: false, source: 'qr-one', prepares: 0, windows: [], lifecycle: [], failure: null, hold: null }
  const page = { goto: async (_url, options) => { f.lifecycle.push(options.waitUntil) }, url: () => 'https://www.xiaohongshu.com/explore', isClosed: () => false }
  page.evaluate = async (fn, args) => {
    if (fn.name === 'officialPageLoaded') return true
    if (typeof args === 'string') { f.aborts = (f.aborts || 0) + 1; return }
    const { apiName } = args
    assert.ok(apiName)
    f.api.push(apiName)
    if (f.hold && apiName === 'getApiSnsWebV2UserMe') await f.hold
    if (f.failure) return f.failure
    const data = apiName === 'getApiSnsWebV2UserMe' ? { user_id: f.accountId, nickname: '测试账号' }
      : apiName === 'getApiSnsWebV1BoardUser' ? { boards: [{ id: 'folder', name: '分类', total: 1 }], board_count: 1 }
      : { notes: [{ note_id: noteId, title: '作品', cover: { url_default: 'https://ci.xhscdn.com/a' } }], has_more: false, cursor: '' }
    return { status: 200, json: { code: 0, data } }
  }
  f.authPage = { inspect: async () => ({ loggedIn: f.loggedIn, expired: f.expired, qrSource: f.source }),
    prepare: async () => { f.prepares++; if (f.prepareHold) await f.prepareHold; return { bytes: png, source: f.source } },
    visibility: async (_session, visible) => { f.windows.push(visible); f.lifecycle.push(visible ? 'visible' : 'minimized'); return true } }
  f.launch = async () => {
    f.launches++
    const context = new EventEmitter()
    context.pages = () => [page]
    context.newPage = async () => page
    context.close = async () => { context.emit('close') }
    f.context = context
    return context
  }
  f.library = new SocialLibrary({ platformOpen: () => true, root, requestInterval: 0, pollInterval: 10, authTimeout: 1000, launch: f.launch, authPage: f.authPage, ...options })
  f.status = () => f.library.platformStatus(platform)
  fixtures.push(f)
  return f
}
try {
  const f = await fixture()
  assert.equal(f.status().state, 'saved')
  for (let i = 0; i < 4; i++) await f.library.dispatch('social/status', {})
  assert.equal(f.launches, 0); assert.equal(f.api.length, 0)
  const [first, second] = await Promise.all([f.library.dispatch('social/refresh', payload), f.library.dispatch('social/refresh', payload)])
  assert.deepEqual(first, second)
  assert.equal(f.launches, 1)
  assert.equal(f.api.length, 2)
  assert.equal(f.api.filter(name => name === 'getApiSnsWebV2UserMe').length, 1)
  assert.deepEqual(f.windows, [false])
  assert.deepEqual(f.lifecycle, ['load', 'minimized'], 'website initialization completes before minimizing its window')
  const metadata = join(f.root, platform, 'dsh-auth-state.json')
  const info = await lstat(metadata)
  assert(info.isFile())
  if (process.platform !== 'win32') assert.equal(info.mode & 0o777, 0o600)
  assert.equal(JSON.parse(await readFile(metadata)).version, 1)
  assert.equal((await readFile(join(f.root, platform, 'preserved-profile'), 'utf8')), 'browser-storage')
  await f.context.close()
  assert.equal(f.status().state, 'saved')
  await f.library.dispatch('social/refresh', payload)
  assert.equal(f.launches, 2)
  await f.library.dispose()
  f.library = new SocialLibrary({ platformOpen: () => true, root: f.root, requestInterval: 0, launch: f.launch, authPage: f.authPage })
  assert.equal(f.status().state, 'saved')
  await f.library.dispatch('social/refresh', payload)
  assert.equal(f.launches, 3)
  f.accountId = 'two'
  const switched = await f.library.dispatch('social/refresh', { platform, scope: 'folder', folderId: 'old-account-folder' })
  assert.equal(switched.scope, 'favorites')
  assert.equal(switched.status.account.id, 'two')
  f.accountId = 'three'
  await assert.rejects(f.library.dispatch('social/folders', { platform, cursor: '2' }), { code: 'account-changed' })
  assert.equal(f.library.sessions.get(platform).works.size, 0)

  for (const [status, code] of [[401, 'authentication'], [403, 'restricted'], [461, 'verification-required'], [471, 'verification-required'], [429, 'rate-limited']]) {
    const f = await fixture()
    await f.library.dispatch('social/refresh', payload)
    f.failure = { status, json: null, retryAfter: '2' }
    await assert.rejects(f.library.dispatch('social/refresh', payload), { code })
    const afterFailure = f.api.length
    assert.equal(f.status().state, status === 401 ? 'login-required' : 'paused')
    if (status === 401) assert.equal(f.status().account, null)
    else {
      assert.equal(f.status().account.id, 'one')
      await assert.rejects(f.library.dispatch('social/works', payload), { code })
      assert.equal(f.api.length, afterFailure)
      await f.library.dispose()
      f.library = new SocialLibrary({ platformOpen: () => true, root: f.root, requestInterval: 0, launch: f.launch, authPage: f.authPage })
      assert.equal(f.status().state, 'paused')
      assert.equal(f.launches, 1)
      await assert.rejects(f.library.dispatch('social/refresh', payload), { code })
      assert.equal(f.api.length, afterFailure)
    }
    f.failure = null
    if (status === 429) {
      await assert.rejects(f.library.dispatch('social/verify', { platform }), { code })
      assert.equal(f.api.length, afterFailure)
      f.library.states.get(platform).pause.retryAt = Date.now() - 1
    }
    const verified = await f.library.dispatch('social/verify', { platform })
    assert.equal(verified.find(row => row.platform === platform).state, 'connected')
    assert.equal(JSON.parse(await readFile(join(f.root, platform, 'dsh-auth-state.json'))).pause, null)
  }
  {
    // A restore that ends unconfirmed, failed or canceled, stops reporting itself as restoring.
    const failed = await fixture()
    failed.failure = { status: 0, json: null }
    await assert.rejects(failed.library.dispatch('social/refresh', payload), { code: 'network-error' })
    assert.equal(failed.status().state, 'saved')
    const canceled = await fixture()
    let release
    canceled.hold = new Promise(resolve => { release = resolve })
    const controller = new AbortController()
    const read = canceled.library.dispatch('social/refresh', payload, { signal: controller.signal })
    await until(() => canceled.api.length === 1)
    assert.equal(canceled.status().state, 'restoring')
    controller.abort()
    await assert.rejects(read, { code: 'aborted' })
    release()
    await until(() => canceled.status().state === 'saved')
  }
  for (const status of [0, 500, 406]) assert.throws(() => assertResponse(platform, status, null), error => !['authentication', 'restricted'].includes(error.code))
  assert.throws(() => assertResponse(platform, 200, { code: 300011 }), { code: 'restricted' })
  assert.throws(() => assertResponse(platform, 200, { code: 300012 }), { code: 'restricted' })
  assert.throws(() => assertResponse(platform, 200, { code: 8 }), { code: 'platform-error' })
  for (const code of [-100, -101, 8]) assert.throws(() => assertResponse('douyin', 200, { status_code: code }), { code: 'platform-error' })
  assert.throws(() => assertResponse(platform, 429, null, undefined, 1000), error => error.details.retryAt === 61000)
  assert.throws(() => assertResponse(platform, 429, null, new Date(10000).toUTCString(), 1000), error => error.details.retryAt === 10000)
  assert.throws(() => assertResponse(platform, 429, null, '0', 1000), error => error.details.retryAt === 1000)
  assert.throws(() => assertResponse(platform, 429, null, '172800', 1000), error => error.details.retryAt === 172801000)
  assert.throws(() => assertResponse(platform, 429, null, '99999999999999999999', 1000), error => error.details.retryAt === 61000)

  const qr = await fixture({ saved: false })
  await Promise.all([qr.library.dispatch('social/connect', { platform }), qr.library.dispatch('social/connect', { platform })])
  await until(() => qr.status().auth?.imageUrl)
  assert.equal(qr.launches, 1); assert.equal(qr.prepares, 1); assert.equal(qr.api.length, 0)
  const imageUrl = qr.status().auth.imageUrl
  const receive = async (url = imageUrl, headers = { host: '127.0.0.1:3080' }, method = 'GET') => {
    const response = new EventEmitter()
    response.writeHead = (code, headers) => { response.code = code; response.headers = headers; return response }
    response.end = body => { response.body = body }
    await qr.library.mediaHandler(3080)({ url, headers, method, socket: { remoteAddress: '127.0.0.1' } }, response)
    return response
  }
  const image = await receive()
  assert.equal(image.code, 200); assert.deepEqual(image.body, png)
  assert.equal(image.headers['Cache-Control'], 'private, no-store')
  assert.equal((await receive(undefined, { host: '127.0.0.1:3080', origin: 'https://evil.test' })).code, 403)
  assert.equal((await receive(undefined, undefined, 'HEAD')).body, undefined)
  await qr.library.dispatch('social/cancel-auth', { platform })
  assert.equal((await receive()).code, 404)
  assert.equal(qr.status().state, 'login-required')
  await qr.library.dispatch('social/connect', { platform })
  await until(() => qr.status().auth?.imageUrl)
  assert.notEqual(qr.status().auth.imageUrl, imageUrl)
  qr.loggedIn = true
  await until(() => qr.status().state === 'connected' && !qr.status().auth)
  assert.equal(qr.api.filter(name => name === 'getApiSnsWebV2UserMe').length, 1)
  await qr.library.dispatch('social/open-window', { platform })
  assert.equal(qr.windows.at(-1), true)
  await qr.library.dispatch('social/disconnect', { platform })
  await assert.rejects(stat(join(qr.root, platform)), { code: 'ENOENT' })

  const expired = await fixture({ saved: false, authTimeout: 40 })
  await expired.library.dispatch('social/connect', { platform })
  await until(() => expired.status().state === 'login-required')
  assert.equal(expired.status().auth, null)
  assert.equal(expired.prepares, 1)
  assert.equal(expired.api.length, 0)

  const stale = await fixture({ saved: false })
  let releaseQr
  stale.prepareHold = new Promise(resolve => { releaseQr = resolve })
  await stale.library.dispatch('social/connect', { platform })
  await until(() => stale.prepares === 1)
  await stale.library.dispatch('social/cancel-auth', { platform })
  stale.prepareHold = null
  await stale.library.dispatch('social/connect', { platform })
  await until(() => stale.status().auth?.imageUrl)
  const currentUrl = stale.status().auth.imageUrl
  releaseQr(); await settle()
  assert.equal(stale.status().auth.imageUrl, currentUrl)
  assert.equal(stale.library.tickets.size, 1)

  const shared = await fixture()
  let release
  shared.hold = new Promise(resolve => { release = resolve })
  const one = new AbortController(), two = new AbortController()
  const a = shared.library.dispatch('social/refresh', payload, { signal: one.signal })
  const b = shared.library.dispatch('social/refresh', payload, { signal: two.signal })
  await until(() => shared.api.length === 1)
  one.abort()
  await assert.rejects(a, { code: 'aborted' })
  assert.equal(shared.aborts || 0, 0)
  release()
  assert.equal((await b).works.items.length, 1)
  assert.equal(shared.api.length, 2)
  shared.hold = new Promise(resolve => { release = resolve })
  const cancelled = new AbortController()
  const running = shared.library.dispatch('social/refresh', payload, { signal: cancelled.signal })
  await until(() => shared.api.length === 3)
  const queuedSignal = new AbortController()
  const queued = shared.library.dispatch('social/folders', { platform }, { signal: queuedSignal.signal })
  queuedSignal.abort()
  await assert.rejects(queued, { code: 'aborted' })
  cancelled.abort(); await assert.rejects(running, { code: 'aborted' })
  release(); await settle()
  assert.equal(shared.api.length, 3, 'aborted and queued reads must not request lists')
  assert.ok(shared.aborts > 0)

  const limited = await fixture({ requestInterval: 2000, now: () => clock, wait: async (ms, signal) => { signal.throwIfAborted(); clock += ms } })
  let clock = 100000
  await limited.library.dispatch('social/refresh', payload)
  assert.equal(clock, 102000, 'XHS refresh performs account and works reads with one spacing interval')
  limited.failure = { status: 461, json: null }
  const failure = limited.library.dispatch('social/refresh', payload)
  const behind = limited.library.dispatch('social/folders', { platform })
  await assert.rejects(failure, { code: 'verification-required' })
  await assert.rejects(behind, { code: 'aborted' })
  assert.equal(limited.api.length, 3)

  const stalled = await fixture({ requestTimeout: 20 })
  await stalled.library.dispatch('social/refresh', payload)
  let finishStalled
  stalled.hold = new Promise(resolve => { finishStalled = resolve })
  const confirmedBefore = stalled.status().confirmedAt
  await assert.rejects(stalled.library.dispatch('social/refresh', payload), { code: 'network-error' })
  assert.equal(stalled.status().account.id, 'one')
  assert.equal(stalled.status().state, 'connected', 'one timed-out read is reported to its caller and leaves the connection usable for a retry')
  assert.ok(stalled.aborts > 0)
  finishStalled(); await settle()
  assert.equal(stalled.status().confirmedAt, confirmedBefore, 'a late website response cannot confirm the account after the timeout')
  stalled.hold = null
  await stalled.library.dispatch('social/refresh', payload)
  assert.equal(stalled.status().state, 'connected')

  // A window that cannot start reports a stable reason without leaking its internals.
  const broken = await fixture({ launch: async () => { throw new Error('spawn failed at private paths and headers') } })
  const response = await createContentRpcHandler(broken.library)('social/refresh', payload)
  assert.equal(response.error.code, 'browser-unavailable')
  assert.equal(response.error.details.status.hasSavedSession, true)
  assert.equal(JSON.stringify(response).includes('private paths'), false)

  const unsafe = await fixture()
  const metadataPath = join(unsafe.root, platform, 'dsh-auth-state.json')
  const outside = join(unsafe.root, 'outside')
  await writeFile(outside, 'private', { mode: 0o600 })
  if (process.platform === 'win32') {
    const directory = join(unsafe.root, 'other-profile')
    await mkdir(directory)
    await symlink(directory, metadataPath, 'junction')
  } else await symlink(outside, metadataPath)
  assert.throws(() => loadSessionState(unsafe.root, platform), { code: 'state-unavailable' })
  await assert.rejects(unsafe.library.dispatch('social/refresh', payload), { code: 'state-unavailable' })
  const calls = unsafe.api.length
  await assert.rejects(unsafe.library.dispatch('social/refresh', payload), { code: 'state-unavailable' })
  assert.equal(unsafe.api.length, calls)
  assert.equal(await readFile(outside, 'utf8'), 'private')
  await rm(metadataPath); await writeFile(metadataPath, '{}', { mode: 0o600 }); if (process.platform !== 'win32') await chmod(metadataPath, 0o644)
  assert.throws(() => loadSessionState(unsafe.root, platform), { code: 'state-unavailable' })
  console.log('content auth passed: saved profiles, one-probe refresh, QR lifecycle, persisted pauses, cancellation, account isolation and private storage')
} finally {
  for (const f of fixtures) { await f.library.dispose(); await rm(f.root, { recursive: true, force: true }) }
}
