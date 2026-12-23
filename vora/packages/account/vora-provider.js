import { spawn } from 'node:child_process'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname } from 'node:path'
import { SignInError } from './errors.js'

// Signing in to Vora as its first-party client `vora-agent` (micro-service docs/frontend-api/agent-client.md). Two ways
// in, both ending in the same MCP OAuth tokens, bound to this computer:
// - an email code typed in the app: POST /api/v1/auth/email-code/client-token;
// - the browser: /oauth/authorize with PKCE and a loopback redirect (RFC 8252). Vora's sign-in page takes the user
//   through whatever method they pick there (or the one passed as login_method), and the consent page lets Vora's own
//   client through without asking.
// The access token opens Vora MCP and three read-only account routes; nothing that spends or pays.
// `withInterface` also asks for the interface token of the app's own pages, which can. It is issued only here, at
// sign-in, returned apart from the credentials and never kept by this process.
export const CLIENT_ID = 'vora-agent'
export const PROVIDERS = { google: 'Google', github: 'GitHub' }
const REQUEST_TIMEOUT_MS = 15_000
const OPTIONS_TIMEOUT_MS = 4_000
const BROWSER_TIMEOUT_MS = 10 * 60_000
const OPTIONS_TTL_MS = 5 * 60_000

const b64 = (bytes) => Buffer.from(bytes).toString('base64url')

export function openInBrowser(url) {
  const [command, args] = process.platform === 'darwin' ? ['open', [url]]
    : process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
      : ['xdg-open', [url]]
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { detached: true, stdio: 'ignore' })
    child.once('error', reject)
    child.once('spawn', () => { child.unref(); resolve() })
  })
}

// The independent desktop has no dsh:// handler. The response contains only the outcome of the exchange.
function showCompletion(res, authorized) {
  const [zh, en] = authorized
    ? ['授权成功，请返回 Vora Agent。', 'Authorization complete. Return to Vora Agent.']
    : ['授权未完成，请返回 Vora Agent 重试。', 'Authorization incomplete. Return to Vora Agent to try again.']
  const style = 'body{color-scheme:light dark;background:Canvas;color:CanvasText;font:16px/1.6 system-ui;margin:18vh auto;padding:24px;max-width:32rem}h1{font-size:22px}p{margin:4px 0}'
  const hash = createHash('sha256').update(style).digest('base64')
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': `default-src 'none'; style-src 'sha256-${hash}'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
  }).end(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Vora Agent</title><style>${style}</style><main><h1>Vora Agent</h1><p>${zh}</p><p lang="en">${en}</p></main></html>`)
}

// Each sign-in has its own loopback listener and accepts one callback.
function listenOnce(signal) {
  return new Promise((resolve, reject) => {
    let settle
    const result = new Promise((done, fail) => { settle = { done, fail } })
    const server = createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1')
      if (req.method !== 'GET' || url.pathname !== '/callback') { res.writeHead(404).end(); return }
      settle.done({ params: url.searchParams, res })
    })
    const close = () => { server.close(); server.closeAllConnections?.() }
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const abort = () => settle.fail(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
      result.finally(() => signal.removeEventListener('abort', abort)).catch(() => {})
      resolve({ port: server.address().port, result, close })
    })
  })
}

function sameText(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b))
  return x.length === y.length && timingSafeEqual(x, y)
}

// The ways in Vora offered last time, kept beside the session so the next launch draws them at once (U-051) and
// refreshes them behind the page. Kept per origin: a local Vora offers different ones.
function readMethods(file, origin) {
  if (!file) return null
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    return saved?.origin === origin && typeof saved.value?.email === 'boolean' && Array.isArray(saved.value.providers) ? saved.value : null
  } catch { return null }
}

function writeMethods(file, origin, value) {
  if (!file) return
  try {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    const temporary = `${file}.${process.pid}.tmp`
    writeFileSync(temporary, JSON.stringify({ origin, value }) + '\n', { mode: 0o600 })
    renameSync(temporary, file)
  } catch (error) {
    console.error(`[dsh-vora] could not keep login methods: ${error.message}`)
  }
}


export function createVoraProvider({ origin, device, methodsFile = null, localCompletion = false, withInterface = false, openUrl = openInBrowser, fetch = globalThis.fetch, now = Date.now }) {
  const resource = `${origin}/api/v1/vora/mcp`
  const interfaceResource = `${origin}/api/v1/vora/ui`
  // { at, value }: `at` is when Vora last answered; a value kept from an earlier launch starts stale.
  let options = (() => { const value = readMethods(methodsFile, origin); return value ? { at: 0, value } : null })()
  let reading = null
  // The authorize address of the browser sign-in under way, for「重新打开浏览器」.
  let opened = null

  async function request(path, { method = 'GET', json, form, token, signal, timeout = REQUEST_TIMEOUT_MS } = {}) {
    const headers = { Accept: 'application/json' }
    let body
    if (json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json) }
    if (form !== undefined) { headers['Content-Type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(form).toString() }
    if (token) headers.Authorization = `Bearer ${token}`
    const timer = AbortSignal.timeout(timeout)
    let response
    try {
      response = await fetch(origin + path, { method, headers, body, redirect: 'error', signal: signal ? AbortSignal.any([signal, timer]) : timer })
    } catch (error) {
      if (signal?.aborted) throw signal.reason
      throw new SignInError('network', `${method} ${path}: ${error.message}`)
    }
    let data = null
    try { data = await response.json() } catch {}
    return { status: response.status, data }
  }

  // The API's envelope {code, message, data}: the data on success, else the failure in words.
  const envelope = (path, { status, data }, codes) => {
    if (status === 200 && data?.code === 0) return data.data
    throw new SignInError(codes[status] ?? (status === 429 ? 'too-many' : status >= 500 ? 'server' : 'unavailable'), `${path} ${status} ${data?.message ?? ''}`)
  }

  const credentialsOf = (data) => {
    if (typeof data?.access_token !== 'string' || typeof data?.refresh_token !== 'string') throw new SignInError('server', 'token response without tokens')
    const expiresIn = Number(data.expires_in) > 0 ? Number(data.expires_in) : 3600
    return { accessToken: data.access_token, refreshToken: data.refresh_token, expiresAt: now() + expiresIn * 1000, scope: String(data.scope ?? '') }
  }

  // What a sign-in brings: this computer's credentials, and the interface token when it was asked for and issued.
  const signedIn = (data) => ({
    credentials: credentialsOf(data),
    interfaceCredentials: withInterface && data.ui_access_token
      ? credentialsOf({ access_token: data.ui_access_token, refresh_token: data.ui_refresh_token, expires_in: data.expires_in }) : null,
  })

  async function tokenRequest(form, signal) {
    const path = '/oauth/token'
    const { status, data } = await request(path, { method: 'POST', form: { client_id: CLIENT_ID, resource, ...form }, signal })
    if (status === 200) return data
    // RFC 6749 §5.2: a refused grant means this computer is no longer signed in.
    if (data?.error === 'invalid_grant') throw new SignInError('signed-out', `${path} ${status} invalid_grant`)
    throw new SignInError(status === 429 ? 'too-many' : 'server', `${path} ${status} ${data?.error ?? ''}`)
  }

  async function account(credentials, signal) {
    const me = await request('/api/v1/user/me', { token: credentials.accessToken, signal })
    if (me.status === 401) throw new SignInError('signed-out', '/api/v1/user/me 401')
    const profile = envelope('/api/v1/user/me', me, {})
    // The balance is a nicety: an account without one still signs in.
    let credits = null
    try {
      const wallet = await request('/api/v1/credits/account', { token: credentials.accessToken, signal })
      if (wallet.status === 200 && wallet.data?.code === 0) credits = Number(wallet.data.data?.Balance) || 0
    } catch {}
    const email = typeof profile?.email === 'string' && profile.email.trim() ? profile.email.trim() : null
    const name = (typeof profile?.name === 'string' && profile.name.trim()) || email || 'Vora'
    const avatar = typeof profile?.avatar_url === 'string' && profile.avatar_url.trim() ? profile.avatar_url.trim() : null
    return { account: { id: String(profile?.user_id ?? ''), name: name.slice(0, 80), email, avatar }, credits }
  }

  async function signInWithCode({ email, code }, signal) {
    const path = '/api/v1/auth/email-code/client-token'
    const reply = await request(path, { method: 'POST', json: { email, code, client_id: CLIENT_ID, device_id: device.id, device_name: device.name, ...(withInterface && { with_ui: true }) }, signal })
    return signedIn(envelope(path, reply, { 400: 'email-invalid', 401: 'code-invalid', 403: 'unavailable' }))
  }

  async function signInWithBrowser({ provider }, signal) {
    const verifier = b64(randomBytes(32))
    const state = b64(randomBytes(16))
    const timeout = AbortSignal.timeout(BROWSER_TIMEOUT_MS)
    const listener = await listenOnce(AbortSignal.any([signal, timeout]))
    const redirectUri = `http://127.0.0.1:${listener.port}/callback`
    try {
      const url = new URL('/oauth/authorize', origin)
      for (const [key, value] of Object.entries({
        response_type: 'code', client_id: CLIENT_ID, redirect_uri: redirectUri, state, resource,
        code_challenge: b64(createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256',
        device_id: device.id, device_name: device.name, ...(provider ? { login_method: provider } : {}),
      })) url.searchParams.set(key, value)
      opened = url.href
      try { await openUrl(url.href) } catch (error) { throw new SignInError('browser', error.message) }
      let callback
      try { callback = await listener.result } catch (error) {
        if (signal.aborted) throw signal.reason
        throw new SignInError('timeout', String(error?.message ?? error))
      }
      const { params, res } = callback
      const back = (query) => {
        if (localCompletion) return showCompletion(res, query.connected === '1')
        const to = new URL('/agents/authorize', origin)
        for (const [key, value] of Object.entries(query)) to.searchParams.set(key, value)
        res.writeHead(303, { Location: to.href, 'Cache-Control': 'no-store' }).end()
      }
      const ok = sameText(params.get('state') ?? '', state) && (params.get('iss') === null || params.get('iss') === origin) && params.get('code')
      if (!ok) {
        back({ error: params.get('error') === 'access_denied' ? 'access_denied' : 'invalid_request' })
        throw new SignInError(params.get('error') === 'access_denied' ? 'cancelled' : 'denied', params.get('error') ?? 'callback without a matching state and code')
      }
      // The page says "connected" only once this computer holds its tokens.
      let result
      try {
        result = signedIn(await tokenRequest({ grant_type: 'authorization_code', code: params.get('code'), redirect_uri: redirectUri, code_verifier: verifier, ...(withInterface && { with_ui: 'true' }) }, signal))
      } catch (error) {
        back({ error: 'unavailable' })
        throw error
      }
      back({ connected: '1', device: device.name })
      return result
    } finally {
      opened = null
      listener.close()
    }
  }

  async function readOptions() {
    const reply = await request('/api/v1/auth/login-methods', { timeout: OPTIONS_TIMEOUT_MS })
    const methods = (envelope('/api/v1/auth/login-methods', reply, {})?.methods ?? [])
      .filter(item => item?.Enabled && item?.Visible).sort((a, b) => a.SortOrder - b.SortOrder)
    const value = {
      email: methods.some(item => item.Method === 'email_code'),
      providers: methods.filter(item => Object.hasOwn(PROVIDERS, item.Method)).map(item => ({ id: item.Method, name: PROVIDERS[item.Method] })),
    }
    options = { at: now(), value }
    writeMethods(methodsFile, origin, value)
    return value
  }

  return {
    id: 'vora',
    origin,

    // The sign-in methods Vora's console turned on, in its order. A fresh answer is reused; a stale one comes back at
    // once while one read refreshes it; only a first launch waits for Vora, and falls back to email plus the browser if
    // Vora does not answer.
    async options() {
      if (options && now() - options.at < OPTIONS_TTL_MS) return options.value
      reading ??= readOptions().finally(() => { reading = null })
      if (options) { reading.catch(() => {}); return options.value }
      try {
        return await reading
      } catch (error) {
        console.error(`[dsh-vora] login methods unreadable: ${error.detail ?? error.message}`)
        return { email: true, providers: [] }
      }
    },

    // Open the browser sign-in under way again (the tab was closed or lost).
    async reopen() {
      if (!opened) return false
      try { await openUrl(opened) } catch (error) { throw new SignInError('browser', error.message) }
      return true
    },

    async sendCode(email, { signal } = {}) {
      const path = '/api/v1/auth/email-code/send'
      envelope(path, await request(path, { method: 'POST', json: { email }, signal }), { 400: 'email-invalid', 403: 'unavailable' })
    },

    async signIn(input, { signal } = {}) {
      const result = input.method === 'email' ? await signInWithCode(input, signal) : await signInWithBrowser(input, signal)
      return { ...(await account(result.credentials, signal)), ...result }
    },

    refresh: async (credentials, { signal } = {}) => credentialsOf(await tokenRequest({ grant_type: 'refresh_token', refresh_token: credentials.refreshToken }, signal)),
    refreshInterface: async (credentials) => credentialsOf(await tokenRequest({ grant_type: 'refresh_token', refresh_token: credentials.refreshToken, resource: interfaceResource })),
    account,

    // RFC 7009: revoking the refresh token ends this computer's grant, so it leaves「已连接的 Agent」.
    async revoke(credentials) {
      await request('/oauth/revoke', { method: 'POST', form: { token: credentials.refreshToken, token_type_hint: 'refresh_token', client_id: CLIENT_ID }, timeout: 5_000 })
    },
  }
}
