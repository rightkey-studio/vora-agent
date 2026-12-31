/**
 * The two requests a call's page makes of MOSS while it connects and hangs up. MOSS answers no page outside the web, so
 * they go through here, with the credential of that one call. The user's key never does: it stays in the Host.
 */
const API = 'https://api.moss.cn'
const PATHS = [[/^\/v1\/realtime\/rtc\/offers$/u, 'Bearer rtc_connect_'], [/^\/v1\/realtime\/rtc\/sessions\/[\w-]{1,128}\/close$/u, 'Bearer rtc_control_']]
const BODY_LIMIT = 300 * 1024
const PREFIX = '/v1/realtime/rtc/'

/** @returns {boolean} Whether a request of the page is for MOSS. */
export const isVoiceRequest = request => new URL(request.url).pathname.startsWith(PREFIX)

/**
 * @param {Request} request What the page sent to its own origin.
 * @param {typeof globalThis.fetch} [fetch]
 * @returns {Promise<Response>} MOSS's answer; 403 for anything that is not one of the two, 503 when MOSS is not reached.
 */
export async function relayVoice(request, fetch = globalThis.fetch) {
  const url = new URL(request.url), origin = request.headers.get('origin'), authorization = request.headers.get('authorization') ?? ''
  const allowed = url.host === 'app' && !url.search && request.method === 'POST' && (!origin || origin === 'vora-ui://app') &&
    PATHS.some(([path, credential]) => path.test(url.pathname) && authorization.startsWith(credential))
  if (!allowed) return new Response(null, { status: 403 })
  const body = await request.text()
  if (Buffer.byteLength(body) > BODY_LIMIT) return new Response(null, { status: 413 })
  const key = request.headers.get('idempotency-key')
  try {
    const answer = await fetch(API + url.pathname, {
      method: 'POST', body, redirect: 'error', signal: request.signal,
      headers: { Authorization: authorization, 'Content-Type': 'application/json', ...(key && { 'Idempotency-Key': key }) },
    })
    const wait = answer.headers.get('retry-after')
    return new Response(await answer.arrayBuffer(), { status: answer.status, headers: {
      'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(wait && { 'Retry-After': wait }),
    } })
  } catch (error) {
    console.warn('voice: MOSS not reached:', error.cause?.code ?? error.name)
    return Response.json({ error: { code: 'moss_unreachable' } }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
