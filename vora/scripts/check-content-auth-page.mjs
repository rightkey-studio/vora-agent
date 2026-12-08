import assert from 'node:assert/strict'
import vm from 'node:vm'
import { inspectLoginPage, prepareLoginQr, setBrowserVisible } from '../packages/dsh-content/dsh/social-auth.js'
import { platformRequest, readPageAccount, waitForOfficialPage } from '../packages/dsh-content/dsh/social-platforms.js'

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII=', 'base64')
// A tiny page: the login entry, the QR image once requested, and the window that holds the click flag.
function fixturePage(platform, { qrVisible = false, opensQr = true, drops = 0 } = {}) {
  const state = { clicks: 0, drops, qrVisible, evaluations: 0, window: {} }
  const image = { complete: true, naturalWidth: 128, getClientRects: () => state.qrVisible ? [{}] : [], getAttribute: () => 'data:image/png;base64,' + png.toString('base64') }
  const trigger = { children: [], textContent: '登录', getClientRects: () => [{}], closest: () => null, getAttribute: () => null, click: () => { state.clicks++; if (opensQr) state.qrVisible = true } }
  const document = { cookie: '', querySelector: () => image, querySelectorAll: () => [trigger] }
  const page = {
    url: () => platform === 'douyin' ? 'https://www.douyin.com/' : 'https://www.xiaohongshu.com/explore',
    evaluate: async (fn, args) => {
      state.evaluations++
      // A guest page reloading itself discards the look in progress, and with it the click flag.
      if (state.drops > 0) { state.drops--; state.window = {}; throw new Error('Completion handler for function call is no longer reachable') }
      return vm.runInNewContext('(' + fn.toString() + ')(args)', { args, document, window: state.window, localStorage: { getItem: () => null }, Buffer })
    },
  }
  return { state, session: { platform, page } }
}
const fast = { timeout: 400, interval: 5 }
for (const platform of ['douyin', 'xiaohongshu']) {
  {
    const { state, session } = fixturePage(platform)
    assert.deepEqual((await prepareLoginQr(session, undefined, fast)).bytes, png)
    assert.equal(state.clicks, 1, 'the login entry opens the QR panel')
    assert.deepEqual((await prepareLoginQr(session, undefined, fast)).bytes, png)
    assert.equal(state.clicks, 1, 'an existing QR must not reopen the login panel')
  }
  {
    const { state, session } = fixturePage(platform, { drops: 2 })
    assert.deepEqual((await prepareLoginQr(session, undefined, fast)).bytes, png, 'a reload during the wait is retried, not reported as a failure')
    assert.equal(state.clicks, 1)
  }
  {
    const { state, session } = fixturePage(platform, { opensQr: false })
    await assert.rejects(prepareLoginQr(session, undefined, fast), error => error.code === 'login-page-unavailable' && error.details.phase === 'wait-qr' && error.message.includes('官网未显示二维码') && !error.message.includes('Completion'))
    assert.equal(state.clicks, 1, 'one click per page load: a second click would close the panel')
  }
  {
    const { session } = fixturePage(platform, { opensQr: false })
    const controller = new AbortController()
    setTimeout(() => controller.abort(), 20)
    await assert.rejects(prepareLoginQr(session, controller.signal, fast), { name: 'AbortError' })
  }
  {
    const { state, session } = fixturePage(platform, { qrVisible: true, drops: 2 })
    assert.equal((await inspectLoginPage(session, { interval: 1 })).loggedIn, false, 'status looks ride over a reload')
    assert.equal(state.evaluations, 3)
    const failing = fixturePage(platform, { drops: 5 }).session
    await assert.rejects(inspectLoginPage(failing, { interval: 1 }), error => error.code === 'login-page-unavailable' && !error.message.includes('Completion'))
    session.page.url = () => 'https://evil.test/'
    await assert.rejects(prepareLoginQr(session, undefined, fast), { code: 'page-unavailable' })
    await assert.rejects(inspectLoginPage(session), { code: 'page-unavailable' })
  }
}

const loadedDocument = { readyState: 'complete', getElementById: () => ({}) }
const shown = []
assert.equal(await setBrowserVisible({ page: { setVisible: async visible => { shown.push(visible); return true } } }, true), true)
assert.deepEqual(shown, [true])
assert.equal(await setBrowserVisible({ page: { setVisible: async () => { throw new Error('closed') } } }, false), false, 'a closed window reports failure instead of throwing')
for (const [status, code] of [[401, 'authentication'], [403, 'restricted'], [429, 'rate-limited'], [461, 'verification-required'], [471, 'verification-required']]) {
  const page = { url: () => 'https://www.douyin.com/', evaluate: async (fn, args) => vm.runInNewContext('(' + fn.toString() + ')(args)', {
    args, AbortController, AbortSignal, document: loadedDocument, window: { fetch: async () => ({ status, text: async () => '<html>unavailable</html>', headers: { get: () => null } }) },
  }) }
  await assert.rejects(platformRequest({ platform: 'douyin', page }, '/aweme/v1/web/user/profile/self/'), { code })
}
for (const [error, code] of [[{ code: 300011 }, 'restricted'], [{ data: { code: 300012 } }, 'restricted'], [{ code: 8 }, 'platform-error'], [{ code: 'ETIMEDOUT' }, 'network-error']]) {
  const runtime = () => ({ getApiSnsWebV2UserMe: async function getApiSnsWebV2UserMe() { throw error } })
  runtime.m = { read: { toString: () => 'function getApiSnsWebV2NoteCollectPage(' } }
  const chunks = { push: value => value[2](runtime) }
  const page = { url: () => 'https://www.xiaohongshu.com/explore', evaluate: async (fn, args) => vm.runInNewContext('(' + fn.toString() + ')(args)', {
    args, AbortController, crypto: { randomUUID: () => 'fixture' }, document: loadedDocument, window: { webpackChunkxhs_pc_web: chunks },
  }) }
  await assert.rejects(platformRequest({ platform: 'xiaohongshu', page }, '/api/sns/web/v2/user/me'), { code })
}
// A fresh Douyin browser first loads the anti-bot stub, which reloads itself into the app page. Each look at the
// page moves it one step on; a request sent from the stub fails the way the reload cancels it.
function douyinFirstLoad(steps = ['stub', 'reloading', 'loading', 'app']) {
  const state = { steps: [...steps], fetched: [], evaluations: 0 }
  const renderData = { textContent: encodeURIComponent(JSON.stringify({ app: { user: { secUid: 'sec-self', uid: '1', nickname: '本人' } } })) }
  const page = {
    url: () => 'https://www.douyin.com/',
    evaluate: async (fn, args) => {
      state.evaluations++
      const step = state.steps.length > 1 ? state.steps.shift() : state.steps[0]
      if (step === 'reloading') throw new Error('Completion handler for function call is no longer reachable')
      const document = { readyState: step === 'loading' ? 'loading' : 'complete', getElementById: id => id === 'RENDER_DATA' && step !== 'stub' ? renderData : null }
      const fetch = async () => {
        state.fetched.push(step)
        if (step === 'stub') throw new TypeError('Load failed')
        return { status: 200, text: async () => JSON.stringify({ status_code: 0, user: { sec_uid: 'sec-self', nickname: '本人' } }), headers: { get: () => null } }
      }
      return vm.runInNewContext('(' + fn.toString() + ')(args)', { args, AbortController, AbortSignal, document, window: { fetch } })
    },
  }
  return { state, session: { platform: 'douyin', page } }
}
{
  const { state, session } = douyinFirstLoad()
  assert.equal((await platformRequest(session, '/aweme/v1/web/user/profile/self/')).user.sec_uid, 'sec-self')
  assert.deepEqual(state.fetched, ['app'], 'nothing is requested from the stub or a page still loading')
}
{
  const { state, session } = douyinFirstLoad()
  assert.deepEqual(await readPageAccount(session), { id: 'sec-self', name: '本人' }, 'the passive account read waits for the app page instead of falling back to a request')
  assert.deepEqual(state.fetched, [])
}
{
  const { state, session } = douyinFirstLoad(['stub'])
  await assert.rejects(waitForOfficialPage(session, undefined, { timeout: 30, interval: 5 }), error => error.code === 'network-error' && error.message.includes('抖音官网未完成加载'))
  const controller = new AbortController()
  setTimeout(() => controller.abort(), 20)
  await assert.rejects(waitForOfficialPage(session, controller.signal, { timeout: 5000, interval: 5 }), { name: 'AbortError' })
  assert.deepEqual(state.fetched, [])
  session.page.url = () => 'https://evil.test/'
  const looks = state.evaluations
  await assert.rejects(platformRequest(session, '/aweme/v1/web/user/profile/self/'), error => error.code === 'page-unavailable' && error.message === '请回到抖音登录窗口后重试')
  assert.equal(state.evaluations, looks, 'a page that left the site is never evaluated')
}
console.log('content auth page passed: official origins, one login click per page load, existing QR reuse, reload retries, cancellation, safe diagnostics, window visibility and reads waiting for the loaded app page')
