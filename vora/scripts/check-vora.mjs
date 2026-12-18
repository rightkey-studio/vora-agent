import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Vora 连接: the Host session, its RPC surface, the Vora provider against a fake Vora, the first-frame gate and the
// Client store, without a DSH Host.
const home = mkdtempSync(join(tmpdir(), 'dsh-vora-check-'))
process.env.DSH_PLUGINS_HOME = home
const { VoraSession } = await import('../packages/dsh-vora/dsh/session.js')
const { createRpcHandler } = await import('../packages/dsh-vora/dsh/rpc.js')
const { mockProvider } = await import('../packages/dsh-vora/dsh/mock-provider.js')
const { SignInError } = await import('../packages/dsh-vora/dsh/errors.js')
const { CLIENT_ID, createVoraProvider } = await import('../packages/dsh-vora/dsh/vora-provider.js')
const { DEFAULT_ORIGIN, providerName, voraOrigin } = await import('../packages/dsh-vora/dsh/config.js')
const { deviceName, loadDevice } = await import('../packages/dsh-vora/dsh/device.js')
const { SESSION_FILE } = await import('../packages/dsh-vora/dsh/paths.js')
const { GATE_BOOT_ID, GATE_LAYER, GATE_LIVE_FLAG, RPC_CHANNEL } = await import('../packages/dsh-vora/dsh/contract.js')
const { gateBootRows } = await import('../packages/dsh-vora/dsh/gate-boot.js')
const { BOOT_HTML, BOOT_TITLE, BRAND_INNER, STAGE_CSS } = await import('../packages/dsh-vora/dsh/stage.js')
const host = await import('../packages/dsh-vora/dsh/index.js')
const { RequestError, createCall, createSessionStore } = await import('../packages/dsh-vora/dsh/session-store.js')

const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
const quietly = async (run) => { const error = console.error; console.error = () => {}; try { return await run() } finally { console.error = error } }
const tick = () => new Promise(resolve => setTimeout(resolve))
const ACCOUNT = { id: 'u-1', name: '测试', email: null, avatar: null }
const EMAIL = { method: 'email', email: 'a@example.com', code: '123456' }
const file = (name) => join(home, name, 'session.json')
const MOCK_VIEW = { status: 'signed-in', provider: 'mock', account: { id: 'mock-local', name: 'Vora 测试账号', email: null, avatar: null }, credits: null }

// A Vora that answers the routes the provider calls, recording each request.
function fakeVora({ origin = 'https://vora.test', tokens = {}, me = { user_id: 'u-1', email: 'a@example.com', name: '' } } = {}) {
  const calls = []
  let issued = 0
  const issue = () => { issued += 1; return { access_token: `vmcp_at_${issued}`, refresh_token: `vmcp_rt_${issued}`, expires_in: 3600, scope: 'canvas:read canvas:write', token_type: 'Bearer' } }
  const reply = (status, body) => ({ status, json: async () => body })
  const api = (data) => reply(200, { code: 0, message: 'ok', data })
  const fetch = async (url, init = {}) => {
    const { pathname } = new URL(url)
    const body = init.body === undefined ? undefined : init.headers['Content-Type'].includes('json') ? JSON.parse(init.body) : Object.fromEntries(new URLSearchParams(init.body))
    calls.push({ method: init.method ?? 'GET', path: pathname, body, auth: init.headers.Authorization })
    if (tokens.offline) throw new TypeError('fetch failed')
    switch (pathname) {
      case '/api/v1/auth/login-methods': return api({ methods: [
        { Method: 'github', Enabled: true, Visible: true, SortOrder: 3 },
        { Method: 'email_code', Enabled: true, Visible: true, SortOrder: 1 },
        { Method: 'google', Enabled: true, Visible: true, SortOrder: 2 },
        { Method: 'wechat_mp', Enabled: true, Visible: true, SortOrder: 4 },
        { Method: 'password', Enabled: false, Visible: true, SortOrder: 0 },
      ] })
      case '/api/v1/auth/email-code/send': return body.email === 'bad' ? reply(400, { code: 1, message: 'invalid email' }) : body.email === 'busy@example.com' ? reply(429, { code: 1 }) : api(null)
      case '/api/v1/auth/email-code/client-token': return body.code === '123456' ? api(issue()) : reply(401, { code: 1, message: 'invalid or expired email code' })
      case '/oauth/token':
        if (body.grant_type === 'authorization_code') return body.code === 'good-code' ? reply(200, issue()) : reply(400, { error: 'invalid_grant' })
        return tokens.refuseRefresh ? reply(400, { error: 'invalid_grant' }) : reply(200, issue())
      case '/oauth/revoke': return reply(200, {})
      case '/api/v1/user/me': return tokens.revoked ? reply(401, { code: 1 }) : api(me)
      case '/api/v1/credits/account': return api({ Balance: 1234, ExpiringBalance: 0 })
    }
    return reply(404, {})
  }
  return { origin, fetch, calls, last: (path) => calls.filter(call => call.path === path).at(-1) }
}

try {
  assert.equal(SESSION_FILE, join(home, 'vora', 'session.json'), 'the session lives under DSH_PLUGINS_HOME')

  { // Which Vora: production by default, https or this computer only, an origin and nothing more.
    assert.equal(voraOrigin(undefined), DEFAULT_ORIGIN)
    assert.equal(voraOrigin(' http://127.0.0.1:5392 '), 'http://127.0.0.1:5392')
    assert.equal(voraOrigin('https://vora.rightkey.studio/'), 'https://vora.rightkey.studio')
    for (const bad of ['http://vora.rightkey.studio', 'https://vora.rightkey.studio/app', 'ftp://x', 'nope']) assert.throws(() => voraOrigin(bad), bad)
    assert.equal(providerName(undefined), 'vora'); assert.equal(providerName('mock'), 'mock'); assert.throws(() => providerName('oauth'))
  }

  { // This computer: a random id kept beside the session, the host name as people read it.
    const target = join(home, 'device', 'device.json')
    const first = loadDevice(target)
    assert.match(first.id, /^[A-Za-z0-9_-]{8,64}$/)
    assert.equal(loadDevice(target).id, first.id, 'the id survives a restart')
    assert.equal(statSync(target).mode & 0o777, 0o600)
    writeFileSync(target, '{"id":"no"}')
    assert.notEqual(await quietly(() => loadDevice(target).id), 'no', 'an unusable id is replaced')
    assert.equal(deviceName('Studio-MacBook-Pro.local'), 'Studio MacBook Pro')
    assert.equal(deviceName(''), 'Vora Agent')
  }

  { // Sign in, persist privately, survive a restart, sign out.
    const session = new VoraSession({ file: file('a'), provider: mockProvider })
    assert.equal(session.signedIn, false)
    assert.deepEqual(session.view(), { status: 'signed-out', provider: 'mock' })
    assert.deepEqual((await session.get()).methods.providers.map(item => item.id), ['google', 'github'], 'a signed-out read carries the ways in')
    const [first, second] = [session.signIn(EMAIL), session.signIn(EMAIL)]
    assert.deepEqual(await first, MOCK_VIEW)
    assert.deepEqual(await second, MOCK_VIEW, 'a second click joins the sign-in already running')
    assert.equal(statSync(file('a')).mode & 0o777, 0o600, 'the session file is private')
    assert.equal(statSync(join(home, 'a')).mode & 0o777, 0o700, 'so is its directory')
    assert.deepEqual(new VoraSession({ file: file('a'), provider: mockProvider }).view(), session.view(), 'a restart stays signed in')
    assert.deepEqual(session.signOut(), { status: 'signed-out', provider: 'mock' })
    assert.throws(() => statSync(file('a')), { code: 'ENOENT' }, 'signing out removes the record')
    assert.deepEqual(session.signOut(), { status: 'signed-out', provider: 'mock' }, 'signing out twice is harmless')
  }

  { // Going on without signing in: kept on this computer until the user signs in or out, and only while signed out.
    const guestFile = join(home, 'guest', 'guest.json')
    const open = () => new VoraSession({ file: file('guest'), guestFile, provider: mockProvider })
    const session = open()
    assert.deepEqual(session.skip(), { status: 'signed-out', provider: 'mock', guest: true })
    assert.equal(statSync(guestFile).mode & 0o777, 0o600, 'the choice is kept privately')
    assert.equal(open().view().guest, true, 'a restart stays a guest')
    assert.deepEqual(await session.signIn(EMAIL), MOCK_VIEW, 'a guest can sign in later')
    assert.throws(() => statSync(guestFile), { code: 'ENOENT' }, 'signing in ends the guest choice')
    assert.deepEqual(session.skip(), MOCK_VIEW, 'a signed-in user cannot become a guest')
    assert.deepEqual(session.signOut(), { status: 'signed-out', provider: 'mock' }, 'signing out asks again instead of resuming as a guest')
    session.skip()
    assert.deepEqual(open().signOut(), { status: 'signed-out', provider: 'mock' }, 'signing out clears a guest choice too')
    assert.throws(() => statSync(guestFile), { code: 'ENOENT' })
    await session.signIn(EMAIL)
    writeFileSync(guestFile, '{}')
    assert.deepEqual(open().view(), MOCK_VIEW, 'a stray guest marker never hides a signed-in account')
    session.signOut()
  }

  { // The browser never sees what the provider stored to stay signed in.
    const credentials = { accessToken: 'vmcp_at_secret', refreshToken: 'vmcp_rt_secret', expiresAt: Date.now() + 3600_000 }
    const provider = { id: 'vora', signIn: async () => ({ account: ACCOUNT, credits: 5, credentials }) }
    const session = new VoraSession({ file: file('b'), provider })
    const view = await session.signIn(EMAIL)
    assert.deepEqual(Object.keys(view).sort(), ['account', 'credits', 'provider', 'status'])
    assert.doesNotMatch(JSON.stringify(view), /secret/)
    assert.match(readFileSync(file('b'), 'utf8'), /vmcp_rt_secret/, 'the Host keeps them in its own file')
    assert.equal(await session.accessToken(), 'vmcp_at_secret', 'Host code (MCP) reads the token from the session')
  }

  { // Signing out while a sign-in is still running discards it.
    const pending = deferred()
    const session = new VoraSession({ file: file('c'), provider: { id: 'mock', signIn: () => pending.promise } })
    const signIn = session.signIn(EMAIL)
    session.signOut()
    pending.resolve({ account: ACCOUNT })
    assert.equal((await signIn).status, 'signed-out')
    assert.equal(session.signedIn, false)
    assert.throws(() => statSync(file('c')), { code: 'ENOENT' }, 'the late result is never written')
    assert.equal((await session.signIn(EMAIL)).status, 'signed-in', 'a new sign-in after that works')
  }

  { // A provider failure or a bad account leaves the user signed out and nothing on disk.
    for (const signIn of [async () => { throw new Error('denied') }, async () => ({ account: { id: '', name: 'x' } }), async () => ({})]) {
      const session = new VoraSession({ file: file('d'), provider: { id: 'mock', signIn } })
      await assert.rejects(session.signIn(EMAIL))
      assert.equal(session.signedIn, false)
      assert.throws(() => statSync(file('d')), { code: 'ENOENT' })
    }
  }

  { // A browser sign-in answers at once, waits in the background, and reports how it ended.
    const pending = deferred()
    let aborted = null
    const provider = { id: 'vora', options: async () => ({ email: true, providers: [] }), signIn: (input, { signal }) => { signal.addEventListener('abort', () => { aborted = signal.reason; pending.reject(signal.reason) }); return pending.promise } }
    const session = new VoraSession({ file: file('w'), provider })
    assert.deepEqual(await session.signIn({ method: 'browser', provider: 'google' }), { status: 'signed-out', provider: 'vora', waiting: 'google' })
    assert.equal((await session.signIn({ method: 'browser', provider: 'google' })).waiting, 'google', 'the same way again joins it')
    assert.deepEqual(session.cancel(), { status: 'signed-out', provider: 'vora' })
    assert.equal(aborted?.code, 'cancelled', 'cancelling stops the loopback wait')
    await tick()
    assert.equal(session.view().failure, undefined, 'a cancelled sign-in is not a failure')

    const failing = new VoraSession({ file: file('w2'), provider: { id: 'vora', signIn: async () => { throw new SignInError('denied', 'access_denied') } } })
    await failing.signIn({ method: 'browser' }); await quietly(tick)
    assert.deepEqual(failing.view().failure, { code: 'denied', message: '浏览器里没有完成登录，请重试', details: {} })
    const done = new VoraSession({ file: file('w3'), provider: { id: 'vora', signIn: async () => ({ account: ACCOUNT }) } })
    await done.signIn({ method: 'browser' }); await tick()
    assert.equal(done.view().status, 'signed-in', 'a later read sees the browser sign-in finished')
  }

  { // Records this version cannot trust sign the user out instead of breaking the Host.
    const dir = join(home, 'e'); const target = join(dir, 'session.json')
    await new VoraSession({ file: target, provider: mockProvider }).signIn(EMAIL)
    const good = readFileSync(target, 'utf8')
    for (const text of ['{', '[]', JSON.stringify({ ...JSON.parse(good), format: 1 }), JSON.stringify({ ...JSON.parse(good), account: { id: 'x' } }), JSON.stringify({ ...JSON.parse(good), credentials: { accessToken: 'x' } })]) {
      writeFileSync(target, text)
      assert.equal(await quietly(() => new VoraSession({ file: target, provider: mockProvider }).signedIn), false, text.slice(0, 40))
    }
    writeFileSync(target, good)
    const real = { id: 'vora', signIn: async () => ({ account: ACCOUNT }) }
    assert.equal(await quietly(() => new VoraSession({ file: target, provider: real }).signedIn), false, 'a mock sign-in is not a Vora sign-in')
  }

  { // The Vora provider against a fake Vora: the ways in the console turned on, codes, and the account it reads.
    const vora = fakeVora()
    const provider = createVoraProvider({ origin: vora.origin, device: { id: 'device-laptop-1', name: 'MacBook Pro' }, fetch: vora.fetch })
    assert.deepEqual(await provider.options(), { email: true, providers: [{ id: 'google', name: 'Google' }, { id: 'github', name: 'GitHub' }] }, 'enabled, known and in the console order')
    await provider.options()
    assert.equal(vora.calls.filter(call => call.path === '/api/v1/auth/login-methods').length, 1, 'the methods are cached')
    assert.deepEqual(await quietly(() => createVoraProvider({ origin: vora.origin, device: {}, fetch: async () => { throw new TypeError('down') } }).options()), { email: true, providers: [] }, 'unreadable: email and the browser')

    // The ways in are kept for the next launch, which draws them at once and refreshes them behind the page.
    const kept = join(home, 'methods', 'login-methods.json')
    const all = { email: true, providers: [{ id: 'google', name: 'Google' }, { id: 'github', name: 'GitHub' }] }
    const down = async () => { throw new TypeError('down') }
    assert.deepEqual(await quietly(() => createVoraProvider({ origin: vora.origin, device: {}, methodsFile: kept, fetch: down }).options()), { email: true, providers: [] })
    assert.throws(() => statSync(kept), 'a fallback is never kept')
    await createVoraProvider({ origin: vora.origin, device: {}, methodsFile: kept, fetch: vora.fetch }).options()
    assert.deepEqual(JSON.parse(readFileSync(kept, 'utf8')), { origin: vora.origin, value: all }, 'kept per origin')
    assert.equal(statSync(kept).mode & 0o777, 0o600)
    let answer
    const slow = fakeVora()
    const later = createVoraProvider({ origin: vora.origin, device: {}, methodsFile: kept, fetch: (url, init) => new Promise(resolve => { answer = () => resolve(slow.fetch(url, init)) }) })
    assert.deepEqual(await later.options(), all, 'the next launch answers from what was kept, without waiting for Vora')
    assert.equal(typeof answer, 'function', 'and asks Vora again behind it')
    await later.options()
    answer()
    await new Promise(resolve => setTimeout(resolve, 0))
    await later.options()
    assert.equal(slow.calls.length, 1, 'one refresh at a time, then fresh')
    assert.deepEqual(await quietly(() => createVoraProvider({ origin: 'https://other.test', device: {}, methodsFile: kept, fetch: down }).options()), { email: true, providers: [] }, 'another origin does not use them')

    await provider.sendCode('a@example.com')
    assert.deepEqual(vora.last('/api/v1/auth/email-code/send').body, { email: 'a@example.com' })
    await assert.rejects(provider.sendCode('bad'), (error) => error.code === 'email-invalid' && error.field === 'email')
    await assert.rejects(provider.sendCode('busy@example.com'), { code: 'too-many' })

    const result = await provider.signIn(EMAIL)
    assert.deepEqual(vora.last('/api/v1/auth/email-code/client-token').body, { email: 'a@example.com', code: '123456', client_id: CLIENT_ID, device_id: 'device-laptop-1', device_name: 'MacBook Pro' })
    assert.deepEqual(result.account, { id: 'u-1', name: 'a@example.com', email: 'a@example.com', avatar: null }, 'no name yet: the address stands in')
    const pictured = fakeVora({ me: { user_id: 'u-1', email: 'a@example.com', name: 'A', avatar_url: 'https://cdn.test/a.webp?sig=1' } })
    const withPicture = await createVoraProvider({ origin: pictured.origin, device: {}, fetch: pictured.fetch }).signIn(EMAIL)
    assert.equal(withPicture.account.avatar, 'https://cdn.test/a.webp?sig=1', 'the profile picture is read with the account')
    assert.equal(result.credits, 1234)
    assert.equal(vora.last('/api/v1/user/me').auth, `Bearer ${result.credentials.accessToken}`)
    await assert.rejects(provider.signIn({ ...EMAIL, code: '000000' }), (error) => error.code === 'code-invalid' && error.field === 'code')
    await assert.rejects(createVoraProvider({ origin: vora.origin, device: {}, fetch: async () => { throw new TypeError('down') } }).sendCode('a@example.com'), { code: 'network' })

    await provider.revoke(result.credentials)
    assert.deepEqual(vora.last('/oauth/revoke').body, { token: result.credentials.refreshToken, token_type_hint: 'refresh_token', client_id: CLIENT_ID })
  }

  { // The browser way: PKCE, a loopback redirect on a free port, the state checked, the code exchanged once.
    const vora = fakeVora()
    let opened = null
    const answer = async (url, change = (params) => params) => {
      const authorize = new URL(url)
      const params = change(new URLSearchParams({ code: 'good-code', state: authorize.searchParams.get('state'), iss: vora.origin }))
      const response = await fetch(`${authorize.searchParams.get('redirect_uri')}?${params}`, { redirect: 'manual' })
      return { authorize, status: response.status, location: response.headers.get('location'), headers: response.headers, body: await response.text() }
    }
    const provider = (change) => createVoraProvider({ origin: vora.origin, device: { id: 'device-laptop-1', name: 'MacBook Pro' }, fetch: vora.fetch, openUrl: async (url) => { opened = answer(url, change) } })
    const result = await provider().signIn({ method: 'browser', provider: 'github' }, { signal: new AbortController().signal })
    const { authorize, status, location } = await opened
    assert.equal(status, 303, 'the browser is sent back to Vora, not shown a local page')
    assert.equal(location, `${vora.origin}/agents/authorize?connected=1&device=MacBook+Pro`)
    assert.equal(authorize.origin + authorize.pathname, `${vora.origin}/oauth/authorize`)
    const q = Object.fromEntries(authorize.searchParams)
    assert.equal(q.client_id, CLIENT_ID); assert.equal(q.code_challenge_method, 'S256'); assert.equal(q.login_method, 'github')
    assert.equal(q.resource, `${vora.origin}/api/v1/vora/mcp`); assert.equal(q.device_id, 'device-laptop-1'); assert.equal(q.device_name, 'MacBook Pro')
    assert.match(q.redirect_uri, /^http:\/\/127\.0\.0\.1:\d+\/callback$/)
    const exchange = vora.last('/oauth/token').body
    assert.equal(exchange.grant_type, 'authorization_code'); assert.equal(exchange.code, 'good-code'); assert.equal(exchange.redirect_uri, q.redirect_uri)
    const { createHash } = await import('node:crypto')
    assert.equal(createHash('sha256').update(exchange.code_verifier).digest('base64url'), q.code_challenge, 'the verifier matches the challenge')
    assert.equal(result.account.id, 'u-1')
    await assert.rejects(fetch(q.redirect_uri), 'the listener is gone once used')

    await assert.rejects(provider((params) => { params.set('state', 'forged'); return params }).signIn({ method: 'browser' }, { signal: new AbortController().signal }), { code: 'denied' })
    await assert.rejects(provider((params) => new URLSearchParams({ error: 'access_denied', state: params.get('state') })).signIn({ method: 'browser' }, { signal: new AbortController().signal }), { code: 'cancelled' }, '取消 in the browser cancels the sign-in')
    assert.equal((await opened).location, `${vora.origin}/agents/authorize?error=access_denied`)
    await assert.rejects(provider((params) => { params.set('state', 'forged2'); return params }).signIn({ method: 'browser' }, { signal: new AbortController().signal }), { code: 'denied' })
    assert.equal((await opened).location, `${vora.origin}/agents/authorize?error=invalid_request`)
    const failing = createVoraProvider({ origin: vora.origin, device: { id: 'device-laptop-1', name: 'x' }, fetch: async (url, init) => String(url).endsWith('/oauth/token') ? new Response('{}', { status: 500 }) : vora.fetch(url, init), openUrl: async (url) => { opened = answer(url) } })
    await assert.rejects(failing.signIn({ method: 'browser' }, { signal: new AbortController().signal }), { code: 'server' })
    assert.equal((await opened).location, `${vora.origin}/agents/authorize?error=unavailable`, 'a failed exchange is not reported as connected')

    for (const [change, code] of [
      [undefined, null],
      [params => new URLSearchParams({ error: 'access_denied', state: params.get('state') }), 'cancelled'],
      [params => { params.set('state', 'forged'); return params }, 'denied'],
      [params => { params.set('code', 'invalid-code'); return params }, 'signed-out'],
    ]) {
      const local = createVoraProvider({
        origin: vora.origin, device: { id: 'device-laptop-1', name: 'MacBook Pro' }, fetch: vora.fetch, localCompletion: true,
        openUrl: async url => { opened = answer(url, change) },
      })
      const signIn = local.signIn({ method: 'browser' }, { signal: new AbortController().signal })
      if (code) await assert.rejects(signIn, { code })
      else assert.equal((await signIn).account.id, 'u-1')
      const page = await opened
      assert.equal(page.status, 200)
      assert.equal(page.location, null)
      assert.equal(page.headers.get('cache-control'), 'no-store')
      assert.equal(page.headers.get('referrer-policy'), 'no-referrer')
      assert.match(page.headers.get('content-security-policy'), /default-src 'none'/)
      assert.match(page.body, code ? /授权未完成/ : /授权成功/)
      assert.match(page.body, code ? /Authorization incomplete/ : /Authorization complete/)
      assert.doesNotMatch(page.body, /href=|src=|<script|:\/\/|forged|good-code|invalid-code|device-laptop|MacBook|vmcp_/i)
      assert.ok(!page.body.includes(page.authorize.searchParams.get('state')))
    }

    { // 重新打开浏览器 opens the same authorize address again, and only while waiting.
      const urls = []
      const control = new AbortController()
      const again = createVoraProvider({ origin: vora.origin, device: { id: 'device-laptop-1', name: 'x' }, fetch: vora.fetch, openUrl: async (url) => { urls.push(url) } })
      assert.equal(await again.reopen(), false, 'nothing to reopen before a sign-in')
      const pending = again.signIn({ method: 'browser' }, { signal: control.signal })
      await new Promise((resolve) => setTimeout(resolve, 20))
      await again.reopen()
      assert.equal(urls.length, 2); assert.equal(urls[0], urls[1])
      control.abort(new SignInError('cancelled'))
      await assert.rejects(pending, { code: 'cancelled' })
      assert.equal(await again.reopen(), false, 'nothing to reopen once it ended')
    }
    await assert.rejects(provider((params) => { params.set('iss', 'https://evil.test'); return params }).signIn({ method: 'browser' }, { signal: new AbortController().signal }), { code: 'denied' }, 'a code from another issuer is refused')

    const controller = new AbortController()
    let redirect = null
    const waiting = createVoraProvider({ origin: vora.origin, device: { id: 'device-laptop-1', name: 'x' }, fetch: vora.fetch, openUrl: async (url) => { redirect = new URL(url).searchParams.get('redirect_uri'); controller.abort(new SignInError('cancelled')) } })
      .signIn({ method: 'browser' }, { signal: controller.signal })
    await assert.rejects(waiting, { code: 'cancelled' })
    await assert.rejects(fetch(redirect), 'cancelling closes the listener')
    const broken = createVoraProvider({ origin: vora.origin, device: { id: 'device-laptop-1', name: 'x' }, fetch: vora.fetch, openUrl: async () => { throw new Error('no browser') } })
    await assert.rejects(broken.signIn({ method: 'browser' }, { signal: new AbortController().signal }), { code: 'browser' })
  }

  { // Staying signed in: refresh when due, re-read the account, and only Vora saying no signs out.
    let clock = Date.now()
    const now = () => clock
    const tokens = {}
    const vora = fakeVora({ tokens })
    const provider = createVoraProvider({ origin: vora.origin, device: { id: 'device-laptop-1', name: 'x' }, fetch: vora.fetch, now })
    const session = new VoraSession({ file: file('r'), provider, now })
    await session.signIn(EMAIL)
    const first = await session.accessToken()
    clock += 3600_000 - 30_000
    const [a, b] = [session.accessToken(), session.accessToken()]
    assert.equal(await a, await b, 'one refresh for concurrent callers')
    assert.notEqual(await a, first)
    assert.equal(vora.last('/oauth/token').body.grant_type, 'refresh_token')
    assert.match(readFileSync(file('r'), 'utf8'), new RegExp(await a), 'the new tokens are kept')

    clock += 120_000
    tokens.offline = true
    assert.equal((await quietly(() => session.get())).status, 'signed-in', 'an unreachable Vora keeps the user signed in')
    tokens.offline = false
    clock += 120_000
    tokens.revoked = true
    const out = await quietly(() => session.get())
    assert.equal(out.status, 'signed-out', 'disconnected on the web: signed out here at the next read')
    assert.equal(out.failure.code, 'signed-out')
    assert.throws(() => statSync(file('r')), { code: 'ENOENT' })

    tokens.revoked = false
    await session.signIn(EMAIL)
    tokens.refuseRefresh = true
    clock += 7200_000
    await assert.rejects(quietly(() => session.accessToken()), { code: 'signed-out' })
    assert.equal(session.signedIn, false, 'a refused refresh token signs out')

    tokens.refuseRefresh = false
    await session.signIn(EMAIL)
    const refresh = JSON.parse(readFileSync(file('r'), 'utf8')).credentials.refreshToken
    session.signOut(); await tick()
    assert.equal(vora.last('/oauth/revoke').body.token, refresh, 'signing out revokes this computer on Vora')
  }

  { // RPC: each endpoint takes only its own fields; refusals come back in words, failures never leak the cause.
    const session = new VoraSession({ file: file('f'), provider: mockProvider })
    const handle = createRpcHandler(session)
    assert.equal((await handle('session/get', {})).value.status, 'signed-out')
    assert.deepEqual(await handle('session/send-code', { email: ' a@example.com ' }), { ok: true, value: { sent: true } })
    assert.deepEqual((await handle('session/send-code', { email: 'nope' })).error, { code: 'email-invalid', message: '邮箱格式不对，请检查后重试', details: { field: 'email' } })
    assert.equal((await handle('session/sign-in', { ...EMAIL, code: 'x' })).error.details.field, 'code')
    assert.deepEqual((await handle('session/sign-in', EMAIL)).value, MOCK_VIEW)
    assert.equal((await handle('session/get')).value.account.name, 'Vora 测试账号')
    const out = (await handle('session/sign-out', {})).value
    assert.equal(out.status, 'signed-out')
    assert.deepEqual(out.methods, await mockProvider.options(), 'signing out answers with the ways in, so the row is whole at once')
    assert.equal((await handle('session/sign-in', { method: 'browser', provider: 'google' })).value.waiting, 'google')
    assert.equal((await handle('session/reopen', {})).value.waiting, 'google', '重新打开浏览器 keeps the wait')
    const cancelled = (await handle('session/cancel', {})).value
    const skipped = (await handle('session/skip', {})).value
    assert.equal(skipped.guest, true); assert.ok(skipped.methods, 'a guest still sees the ways in')
    assert.equal((await handle('session/skip', { now: 1 })).error.code, 'bad-request')
    assert.equal(cancelled.waiting, undefined); assert.ok(cancelled.methods, 'every signed-out answer carries the ways in')
    for (const result of [await handle('session/nope', {}), await handle('session/get', null), await handle('session/send-code', { email: 'x' })]) assert.deepEqual(Object.keys(result.error).sort(), ['code', 'details', 'message'], 'the envelope DSH validates: code, message, details')
    for (const endpoint of ['session/delete', 'toString', '__proto__', 'constructor']) assert.equal((await handle(endpoint, {})).error.code, 'unknown-endpoint', endpoint)
    for (const [endpoint, payload] of [['session/get', null], ['session/get', []], ['session/get', 'x'], ['session/get', { force: true }], ['session/sign-in', { method: 'password' }], ['session/sign-in', { method: 'browser', provider: 'wechat' }], ['session/cancel', { now: 1 }]]) {
      assert.equal((await handle(endpoint, payload)).error.code, 'bad-request', `${endpoint} ${JSON.stringify(payload)}`)
    }
    const failing = createRpcHandler(new VoraSession({ file: file('g'), provider: { id: 'mock', signIn: async () => { throw new Error('token endpoint 500 /secret/path') } } }))
    const failed = await quietly(() => failing('session/sign-in', EMAIL))
    assert.equal(failed.ok, false); assert.doesNotMatch(JSON.stringify(failed), /secret|500/)
    const aborted = AbortSignal.abort()
    assert.equal((await quietly(() => handle('session/get', {}, aborted))).ok, false)
  }

  { // Host wiring: the channel, and the entry stage's first frame on every page, signed in or not (it is the splash).
    const listeners = {}, channels = {}
    host.apply({ connection: { register(_ctx, channel, handler) { channels[channel] = handler } }, on(event, listener) { listeners[event] = listener } }, { provider: mockProvider })
    assert.deepEqual(Object.keys(channels), [RPC_CHANNEL])
    const render = () => { const table = []; listeners['webserver/index-inject'](table, {}); return table }
    assert.deepEqual(render(), gateBootRows())
    await channels[RPC_CHANNEL]('session/sign-in', EMAIL)
    assert.deepEqual(render(), gateBootRows(), 'a signed-in page starts on the stage too')
    await channels[RPC_CHANNEL]('session/sign-out', {})
    const html = gateBootRows().find(row => row.kind === 'html').html
    assert.match(html, new RegExp(`id="${GATE_BOOT_ID}"`))
    assert.doesNotMatch(gateBootRows().map(row => row.text ?? row.html).join(''), /inert/, 'the gate never writes inert (KB-262)')
    process.env.DSH_VORA_PROVIDER = 'mock'
    assert.equal(host.createProvider(), mockProvider)
    delete process.env.DSH_VORA_PROVIDER
    assert.equal(host.createProvider().id, 'vora', 'the real Vora sign-in is the default')
  }

  { // The first frame is the live stage's own markup and CSS, so the handover does not move: same classes, same text.
    const [style, cover] = gateBootRows()
    assert.equal(style.text, STAGE_CSS.replaceAll('__GATE_LAYER__', String(GATE_LAYER)))
    assert.doesNotMatch(style.text, /__GATE_LAYER__/)
    assert.ok(cover.html.includes(BOOT_HTML) && cover.html.includes(BOOT_TITLE))
    const source = readFileSync(new URL('../packages/dsh-vora/dsh/client.source.js', import.meta.url), 'utf8')
    // The brand block is shared markup: the live stage pours BRAND_INNER into the same wrapper, every other class it writes.
    assert.ok(BOOT_HTML.includes(`<div class="vora-stage-brand">${BRAND_INNER}</div>`) && source.includes('__html: BRAND_INNER'))
    for (const name of BOOT_HTML.replace(BRAND_INNER, '').match(/vora-stage-[a-z]+/g)) assert.ok(source.includes(`'${name}'`), `the live stage renders ${name}`)
    for (const row of gateBootRows()) assert.ok(!/<\/script|<\/style/i.test(row.text ?? row.html), `${row.kind} row must not close its element early`)
  }

  { // The boot script leaves the cover to a live gate that mounted before it ran (Desktop runs the rows late).
    const script = gateBootRows().find(row => row.kind === 'script').text
    const run = (live) => {
      let removed = false
      const window = live ? { [GATE_LIVE_FLAG]: true } : {}
      new Function('window', 'document', script)(window, { getElementById: id => id === GATE_BOOT_ID ? { remove: () => { removed = true } } : null })
      return removed
    }
    assert.equal(run(true), true); assert.equal(run(false), false)
  }

  { // Client store: one user request at a time, reads never overtake it, errors in words with their field.
    const replies = []
    const call = (endpoint, payload) => { const reply = deferred(); replies.push({ endpoint, payload, reply }); return reply.promise }
    const store = createSessionStore(call, { now: () => 42 })
    let notified = 0; store.subscribe(() => notified++)
    store.refresh()
    assert.deepEqual(store.getSnapshot(), { session: null, busy: null, error: null, sent: null, prompting: false }, 'a background read shows no spinner')
    store.sendCode('a@example.com')
    assert.equal(store.getSnapshot().busy, 'send-code')
    store.sendCode('a@example.com'); store.refresh()
    assert.equal(replies.length, 2, 'a second click and a read wait for the request in flight')
    replies[0].reply.resolve({ status: 'signed-in' }); await tick()
    assert.equal(store.getSnapshot().session, null, 'a read answered after a newer request is dropped')
    replies[1].reply.resolve({ sent: true }); await tick()
    assert.deepEqual(store.getSnapshot().sent, { email: 'a@example.com', at: 42 })
    store.signInWithCode('a@example.com', '000000')
    assert.deepEqual(replies[2].payload, { method: 'email', email: 'a@example.com', code: '000000' })
    replies[2].reply.reject(new RequestError('验证码不对或已过期，请重新输入或重新获取', { code: 'code-invalid', field: 'code' })); await tick()
    assert.deepEqual(store.getSnapshot().error, { message: '验证码不对或已过期，请重新输入或重新获取', field: 'code' })
    store.clearError()
    assert.equal(store.getSnapshot().error, null)
    store.changeEmail()
    assert.equal(store.getSnapshot().sent, null)
    store.signInWithBrowser('google')
    assert.deepEqual(replies[3].payload, { method: 'browser', provider: 'google' }); assert.equal(store.getSnapshot().busy, 'google')
    replies[3].reply.reject(new TypeError('fetch failed')); await tick()
    assert.equal(store.getSnapshot().error.message, '连不上 Vora Agent 的本地服务，请重试', 'transport errors are not shown raw')
    store.signInWithBrowser()
    assert.deepEqual(replies[4].payload, { method: 'browser' })
    replies[4].reply.resolve({ status: 'signed-in', provider: 'vora', account: ACCOUNT, credits: 1 }); await tick()
    store.refresh()
    replies[5].reply.reject(new TypeError('Host restarting')); await tick()
    assert.equal(store.getSnapshot().session.status, 'signed-in', 'a failed background read never signs the user out')
    assert.equal(store.getSnapshot().error, null, 'nor shows an error over the signed-in shell')
    assert.ok(notified > 0)
  }

  { // A guest asked to sign in: the stage opens over the app, closes again on request, and a sign-in ends the prompt.
    const replies = []
    const call = (endpoint, payload) => { const reply = deferred(); replies.push({ endpoint, payload, reply }); return reply.promise }
    const store = createSessionStore(call)
    const guest = { status: 'signed-out', provider: 'vora', guest: true }
    store.skip()
    assert.equal(replies[0].endpoint, 'session/skip'); assert.equal(store.getSnapshot().busy, 'skip')
    replies[0].reply.resolve(guest); await tick()
    assert.equal(store.getSnapshot().session.guest, true)
    store.requestSignIn()
    assert.equal(store.getSnapshot().prompting, true)
    await store.dismissSignIn()
    assert.equal(store.getSnapshot().prompting, false, 'closing the prompt leaves a guest')
    store.requestSignIn()
    store.signInWithBrowser()
    replies[1].reply.resolve({ ...guest, waiting: 'browser' }); await tick()
    const closing = store.dismissSignIn()
    assert.equal(replies[2].endpoint, 'session/cancel', 'closing while the browser waits calls the sign-in off')
    replies[2].reply.resolve(guest); await closing
    assert.equal(store.getSnapshot().prompting, false)
    store.requestSignIn()
    store.signInWithCode('a@example.com', '123456')
    replies[3].reply.resolve({ status: 'signed-in', provider: 'vora', account: ACCOUNT, credits: 1 }); await tick()
    assert.equal(store.getSnapshot().prompting, false, 'signing in ends the prompt')
    store.requestSignIn()
    assert.equal(store.getSnapshot().prompting, false, 'a signed-in user is never prompted')
  }

  { // createCall unwraps the Host's envelope and turns its refusals into RequestError with their field.
    const call = createCall({ call: async (channel, endpoint, payload) => (assert.equal(channel, RPC_CHANNEL), assert.ok(payload), endpoint === 'ok' ? { ok: true, value: 1 } : endpoint === 'no' ? { ok: false, error: { code: 'code-invalid', message: '不行', details: { field: 'code' } } } : undefined) })
    assert.equal(await call('ok'), 1)
    await assert.rejects(call('no'), (error) => error instanceof RequestError && error.message === '不行' && error.field === 'code')
    await assert.rejects(call('garbage'), RequestError)
  }

  { // Model readiness: the official Models page's rule over the same remotes (KB-263).
    const { accountModelsListed, anyUsable, joinProviders, keyRefs, createModelReadiness } = await import('../packages/dsh-vora/dsh/model-readiness.js')
    const declared = [
      { provider: 'deepseek-official', settingsNs: 'llm-deepseek', settingsPath: [] },
      { provider: 'openai', settingsNs: 'llm-pi-ai', settingsPath: ['providers', 'openai'] },
      { provider: 'dormant', settingsNs: 'llm-pi-ai', settingsPath: ['providers', 'dormant'] },
    ]
    const namespaces = [{ ns: 'llm-deepseek', value: {} }, { ns: 'llm-pi-ai', value: { providers: { openai: { apiKeyEnv: 'MY_OPENAI' } } } }]
    const rows = joinProviders([{ id: 'deepseek-official' }, { id: 'openai' }], declared, namespaces)
    assert.deepEqual(rows, [
      { provider: 'deepseek-official', active: true, apiKeyEnv: undefined },
      { provider: 'openai', active: true, apiKeyEnv: 'MY_OPENAI' },
      { provider: 'dormant', active: false, apiKeyEnv: undefined },
    ])
    assert.deepEqual(keyRefs(rows), ['DEEPSEEK_OFFICIAL_API_KEY', 'MY_OPENAI', 'DORMANT_API_KEY'])
    assert.equal(anyUsable(rows, {}), true, 'a live profile that names no key authenticates on its own path')
    const keyed = joinProviders([{ id: 'openai' }], declared.slice(1), namespaces)
    assert.equal(anyUsable(keyed, {}), false, 'a named key that is not stored is not usable')
    assert.equal(anyUsable(keyed, { MY_OPENAI: { configured: true } }), true)
    assert.equal(anyUsable(joinProviders([], declared.slice(2), namespaces), {}), false, 'a declared route nobody registered is not usable')
    assert.equal(anyUsable(joinProviders([{ id: 'gateway' }], [], []), {}), true, 'a registered route nobody declared owes no key')
    const account = joinProviders([{ id: 'deepseek-account' }], [{ provider: 'deepseek-account', settingsNs: 'llm-deepseek-account', settingsPath: [] }], [])
    assert.deepEqual(keyRefs(account), [], 'the DeepSeek account route owes no key')
    assert.equal(anyUsable(account, {}), false, 'the DeepSeek account route without a signed-in account is not usable')
    assert.equal(anyUsable(account, {}, true), true)
    assert.equal(accountModelsListed({ groups: [{ id: 'deepseek-account', models: [] }] }), false)
    assert.equal(accountModelsListed({ groups: [{ id: 'deepseek-account', models: [{ id: 'm' }] }] }), true)

    const reply = (value) => Promise.resolve({ ok: true, value })
    const remotes = (stored, providers = [{ id: 'openai' }]) => ({
      llm: { listProviders: () => reply(providers), listConfigurableProviders: () => reply(declared.slice(1, 2)) },
      credentials: { describe: () => reply(stored) },
      describe: { ensure: async () => {}, getSnapshot: () => ({ view: { namespaces } }) },
      session: { modelCatalog: () => reply({ groups: [] }) },
    })
    const settle = () => new Promise(resolve => setTimeout(resolve))
    const readiness = createModelReadiness()
    await readiness.load()
    assert.equal(readiness.getSnapshot().status, 'loading', 'reads wait for the injected remotes')
    const disconnect = readiness.connect(remotes({})); await settle()
    assert.equal(readiness.getSnapshot().status, 'missing')
    disconnect()
    assert.equal(readiness.getSnapshot().status, 'loading', 'losing the remotes forgets the answer')
    readiness.connect(remotes({ MY_OPENAI: { configured: true } })); await settle()
    assert.equal(readiness.getSnapshot().status, 'ready')
    const signedOut = createModelReadiness()
    signedOut.connect(remotes({}, [{ id: 'openai' }, { id: 'deepseek-account' }])); await settle()
    assert.equal(signedOut.getSnapshot().status, 'missing', 'a fresh profile without a DeepSeek login or key still gets the model card')
    const signedIn = createModelReadiness()
    signedIn.connect({ ...remotes({}, [{ id: 'deepseek-account' }]), session: { modelCatalog: () => reply({ groups: [{ id: 'deepseek-account', models: [{ id: 'm' }] }] }) } })
    await settle()
    assert.equal(signedIn.getSnapshot().status, 'ready')
    const failing = createModelReadiness()
    await quietly(async () => { failing.connect({ ...remotes({}), llm: { listProviders: () => Promise.resolve({ ok: false, error: { message: 'down' } }), listConfigurableProviders: () => reply([]) } }); await settle() })
    assert.equal(failing.getSnapshot().status, 'unknown', 'an unreadable state never asks the user for a key')
    const racing = createModelReadiness()
    const slow = deferred()
    racing.connect({ ...remotes({}), credentials: { describe: () => slow.promise } })
    await settle(); racing.load(); await settle()
    slow.resolve({ ok: true, value: {} }); await settle()
    assert.equal(racing.getSnapshot().status, 'missing', 'the latest read wins and the stale one is dropped')
  }

  { // Onboarding: the official DeepSeek steps are shadowed by id, not removed, and nothing waits for a service first.
    const source = readFileSync(new URL('../packages/dsh-vora/dsh/model-onboarding.js', import.meta.url), 'utf8')
    assert.match(source, /const STEPS = \[\{ id: 'welcome-notice', order: -100 \}, \{ id: 'deepseek-official', order: 0 \}\]/)
    assert.match(source, /const STEP_PRIORITY = -1/)
    const registration = source.slice(source.indexOf('export function registerOnboarding'))
    assert.ok(registration.indexOf("ctx.slots.inject('settings.onboarding'") < registration.indexOf('ctx.inject('), 'both steps register before the remotes are injected')
    assert.match(source, /const SETTINGS_SERVICES = \['configForms', 'settingsScope'\]/, 'the readiness source binds on DSH 0.2 (Desktop) and Web DSH 0.1.5 alike')
    assert.doesNotMatch(source, /\.inert\b|welcomeNoticeVersion/, 'the replacement neither blocks the shell nor writes the official acknowledgement')
    assert.match(source, /const DESKTOP_ONBOARDING = \{ name: 'shell\.overlay', id: 'desktop-onboarding', priority: -1 \}/,
      'Desktop\'s DeepSeek introduction is shadowed by its overlay id below the official priority')
    assert.ok(registration.indexOf("ctx.slots.inject('shell.overlay'") < registration.indexOf('ctx.inject('), 'the introduction is shadowed before any remote is injected')
  }

  { // The DeepSeek account row: a wallet reads as its currency and two decimals; no wallet is no figure.
    const { formatWallet } = await import('../packages/dsh-vora/dsh/deepseek-account.js')
    assert.equal(formatWallet([{ currency: 'CNY', balance: '12.5' }, { currency: 'USD', balance: 3 }]), '¥ 12.50 · $ 3.00')
    assert.equal(formatWallet([]), null)
    assert.equal(formatWallet(undefined), null)
  }

  { // Manifest: a platform plugin with a client that boots before the shell renders.
    const manifest = JSON.parse(readFileSync(new URL('../packages/dsh-vora/package.json', import.meta.url), 'utf8'))
    assert.equal(manifest.dsh.meta.id, 'vora'); assert.equal(manifest.dsh.meta.layer, 'platform')
    assert.equal(manifest.dsh.client.immediately, true)
    const source = readFileSync(new URL('../packages/dsh-vora/dsh/client.source.js', import.meta.url), 'utf8')
    assert.match(source, /name: 'shell\.overlay'/); assert.match(source, /name: 'settings\.launcher', priority: LAUNCHER_PRIORITY/)
    assert.doesNotMatch(source, /sidebar\.footer\.action/, 'the account lives in the launcher seat, not beside DeepSeek\'s menu')
    assert.match(source, /ctx\.provide\('voraAccount'/)
    assert.doesNotMatch(source, /\.inert\b/, 'the live gate never writes inert (KB-262)')
  }

  const { checkAppBoundary } = await import('../independent/check-app-boundary.mjs')
  checkAppBoundary()

  console.log('dsh-vora checks passed')
} finally {
  rmSync(home, { recursive: true, force: true })
}
