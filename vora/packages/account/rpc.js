import { SignInError } from './errors.js'
import { PROVIDERS } from './vora-provider.js'

// Each endpoint checks its own payload and gets only the fields it names. A refusal the user can act on (SignInError)
// comes back in words with the input it belongs to; anything else says to retry and stays in the Host log.
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,189}$/
const CODE = /^[0-9A-Za-z]{4,12}$/
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const only = (payload, keys) => Object.keys(payload).every(key => keys.includes(key))
const email = (value) => {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!EMAIL.test(text)) throw new SignInError('email-invalid')
  return text
}

const ENDPOINTS = {
  'session/get': { keys: ['fresh'], run: (session, payload) => session.get({ fresh: payload.fresh === true }) },
  'session/send-code': { keys: ['email'], run: (session, payload) => session.sendCode(email(payload.email)) },
  'session/sign-in': {
    keys: ['method', 'email', 'code', 'provider'],
    run(session, payload) {
      if (payload.method === 'email') {
        const code = typeof payload.code === 'string' ? payload.code.trim() : ''
        if (!CODE.test(code)) throw new SignInError('code-invalid')
        return session.signIn({ method: 'email', email: email(payload.email), code })
      }
      if (payload.method === 'browser') {
        const provider = payload.provider ?? null
        if (provider !== null && !Object.hasOwn(PROVIDERS, provider)) return null
        return session.signIn({ method: 'browser', provider })
      }
      return null
    },
  },
  'session/skip': { keys: [], run: session => session.skip() },
  'session/cancel': { keys: [], run: session => session.cancel() },
  'session/reopen': { keys: [], run: session => session.reopen() },
  'session/sign-out': { keys: [], run: session => session.signOut() },
}

const badRequest = (endpoint) => ({ ok: false, error: { code: 'bad-request', message: `${endpoint} 的参数不对`, details: {} } })

export function createRpcHandler(session) {
  return async (endpoint, payload = {}, signal) => {
    try {
      signal?.throwIfAborted()
      const entry = Object.hasOwn(ENDPOINTS, endpoint) ? ENDPOINTS[endpoint] : null
      if (entry === null) return { ok: false, error: { code: 'unknown-endpoint', message: `未知的 Vora 连接请求：${endpoint}`, details: {} } }
      if (!isObject(payload) || !only(payload, entry.keys)) return badRequest(endpoint)
      const value = await session.withMethods(await entry.run(session, payload))
      return value === null ? badRequest(endpoint) : { ok: true, value }
    } catch (error) {
      if (error instanceof SignInError) return { ok: false, error: error.toJSON() }
      console.error(`[dsh-vora] ${endpoint} failed:`, error)
      return { ok: false, error: { code: 'failed', message: '登录服务出错了，请重试', details: {} } }
    }
  }
}
