/** Requests to Vora as the signed-in user. The only place in 画布 that obtains or carries a credential. */
import { voraOrigin } from '../../../packages/account/config.js'
import { failure } from '../../host/state.mjs'

const TIMEOUT_MS = 15_000
// What a write is refused for says more than its status.
const reasons = { 23005: 'version-conflict', 23009: 'invalid-reference', 23010: 'too-large', 23013: 'group-running',
  10012: 'unsupported-type', 20003: 'upload-expired', 20004: 'storage-full', 23011: 'storage-full' }
const refusals = { 413: 'too-large', 400: 'invalid-argument', 401: 'signed-out', 403: 'access-denied', 404: 'not-found', 409: 'version-conflict' }

/** Where credits are bought and a membership is taken on the website. */
export const accountAddress = (place, origin = voraOrigin()) => new URL(place === 'plans' ? '/account/membership' : '/account/bills', origin).href

/** Where a canvas opens on the website. */
export const canvasAddress = (projectId, canvasId, origin = voraOrigin()) => new URL(`/projects/${encodeURIComponent(projectId)}/canvases/${encodeURIComponent(canvasId)}`, origin).href

/** Where anyone may open a shared canvas. */
export const sharedAddress = (token, origin = voraOrigin()) => new URL(`/canvas/${encodeURIComponent(token)}`, origin).href

/**
 * @param {object} options
 * @param {{ view(): object, accessToken(): Promise<string> }} options.account Who is signed in and their interface token (token.mjs).
 * @param {string} [options.origin] Vora web origin.
 * @param {typeof globalThis.fetch} [options.fetch] Transport, replaced in tests.
 * @returns {{ owner(): string, request(path: string, options?: object): Promise<object>,
 *   stream(path: string, options: { signal: AbortSignal }): Promise<ReadableStream<Uint8Array>> }} `owner` is the signed-in
 *   account; `request` returns the answer's data, and what Vora refused carries `refused` (status, code, message), which stays in
 *   this process; `stream` the body of an event stream, open until `signal`. All throw coded
 *   failures without addresses or tokens.
 */
export function createVora({ account, origin = voraOrigin(), fetch = globalThis.fetch }) {
  function owner() {
    const { status, account: user } = account.view()
    if (status !== 'signed-in') throw failure('signed-out')
    return user.id
  }

  async function credential() {
    try { return 'Bearer ' + await account.accessToken() }
    catch (error) { throw failure({ 'signed-out': 'signed-out', locked: 'locked', network: 'offline' }[error?.code] ?? 'vora-unavailable') }
  }

  const refusal = (status, answer) => reasons[answer?.code] ?? refusals[status] ?? 'vora-unavailable'

  async function request(path, { method = 'GET', body, signal, timeout = TIMEOUT_MS } = {}) {
    const authorization = await credential()
    const timer = AbortSignal.timeout(timeout)
    let status, answer
    try {
      const response = await fetch(origin + '/api/v1/vora' + path, {
        method, redirect: 'error', signal: signal ? AbortSignal.any([signal, timer]) : timer,
        headers: { Accept: 'application/json', Authorization: authorization, ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
      })
      status = response.status
      answer = await response.json()
    } catch {
      if (signal?.aborted) throw failure('cancelled')
      // An answer that is no JSON comes from something in front of Vora, not from a missing network.
      throw failure(status ? 'vora-unavailable' : 'offline')
    }
    if (status === 200 && answer?.code === 0) return answer.data ?? {}
    throw Object.assign(failure(refusal(status, answer)), { refused: { status, code: answer?.code, message: typeof answer?.message === 'string' ? answer.message : '' } })
  }

  async function stream(path, { signal }) {
    const authorization = await credential()
    let response
    try {
      response = await fetch(origin + '/api/v1/vora' + path, { method: 'GET', redirect: 'error', signal, headers: { Accept: 'text/event-stream', Authorization: authorization } })
    } catch {
      throw failure(signal.aborted ? 'cancelled' : 'offline')
    }
    if (response.status === 200 && response.body && response.headers.get('content-type')?.startsWith('text/event-stream')) return response.body
    await response.body?.cancel()
    throw failure(refusal(response.status))
  }

  return { owner, request, stream }
}
