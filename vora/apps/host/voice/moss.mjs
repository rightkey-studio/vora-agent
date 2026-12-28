/** MOSS over HTTPS, with the user's own key. What it answers in error becomes a code a page has words for; its own words stay in the log. */
import { failure } from '../state.mjs'

const API = 'https://api.moss.cn'
export const LIVE_MODEL = 'moss-live-1.1'
const TRANSCRIBE_MODEL = 'moss-transcribe-diarize-pro'
const VOICES_PER_PAGE = 40
const PREVIEW_BYTES = 10 * 1024 * 1024
const SHORT_MS = 15_000, TRANSCRIBE_MS = 55_000, PREVIEW_MS = 20_000

function refusal(status, body) {
  const said = [body?.error?.code, body?.error?.type, body?.error?.message, body?.error_msg].filter(part => typeof part === 'string').join(' ').toLowerCase()
  if (status === 402 || /balance|insufficient[ _](?:funds|quota|credit)|余额/u.test(said)) return 'voice-balance'
  if (status === 401 || status === 403) return 'voice-key-refused'
  return status === 429 ? 'voice-busy' : 'voice-refused'
}

/**
 * @param {{ readKey: () => Promise<string | undefined>, fetch?: typeof globalThis.fetch }} options
 * @returns {object} The calls Vora makes. Each fails with a code of client-api.
 */
export function createMoss({ readKey, fetch = globalThis.fetch }) {
  async function send(url, { signal, timeoutMs = SHORT_MS, ...options } = {}) {
    try { return await fetch(url, { redirect: 'error', ...options, signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])]) }) }
    catch (error) {
      if (signal?.aborted) throw failure('cancelled')
      console.warn('moss: no answer from', new URL(url).host, error.cause?.code ?? error.name)
      throw failure('voice-offline')
    }
  }
  async function request(path, { key, json, body, ...options } = {}) {
    const secret = key ?? await readKey()
    if (!secret) throw failure('voice-key-missing')
    const response = await send(API + path, {
      ...options, headers: { Authorization: 'Bearer ' + secret, ...(json && { 'Content-Type': 'application/json' }) }, ...(json ? { body: JSON.stringify(json) } : body && { body }),
    })
    const answer = await response.json().catch(() => null)
    if (response.ok && answer) return answer
    const code = refusal(response.status, answer)
    console.warn('moss:', path.split('?')[0], 'answered', response.status, answer?.error?.code ?? '', '→', code)
    throw failure(code)
  }
  const voices = ({ keyword, after, limit = VOICES_PER_PAGE, language = 'zh-CN' }, options) => {
    const query = new URLSearchParams({ limit, ...(language && { language }), ...(keyword && { keyword }), ...(after && { after }) })
    return request('/v1/audio/voices/public?' + query, options)
  }
  return {
    voices,
    /** Fails when MOSS does not take the key. Listing voices costs nothing. */
    check: (key, signal) => voices({ limit: 1 }, { key, signal }),
    async transcribe(audio, signal) {
      const body = new FormData()
      body.set('model', TRANSCRIBE_MODEL)
      body.set('response_format', 'json')
      body.set('file', new Blob([audio], { type: 'audio/webm' }), 'dictation.webm')
      const { text } = await request('/v1/audio/transcriptions', { method: 'POST', body, signal, timeoutMs: TRANSCRIBE_MS })
      if (typeof text !== 'string') throw failure('voice-refused')
      return text
    },
    grant: (user, signal) => request('/v1/realtime/rtc/grants', { method: 'POST', json: { model: LIVE_MODEL, user }, signal }),
    renew: ({ user, sessionId, credential }, signal) => request(`/v1/realtime/rtc/sessions/${encodeURIComponent(sessionId)}/resume-grants`, { method: 'POST', json: { user, control_credential: credential }, signal }),
    /** A sample of a voice, from the address MOSS listed it with. It is public: the key does not go there. */
    async preview(address, signal) {
      if (!URL.canParse(address) || new URL(address).protocol !== 'https:') throw failure('not-found')
      const response = await send(address, { signal, timeoutMs: PREVIEW_MS })
      const mediaType = response.headers.get('content-type')?.split(';')[0] ?? ''
      if (!response.ok || Number(response.headers.get('content-length')) > PREVIEW_BYTES) throw failure('voice-refused')
      const audio = new Uint8Array(await response.arrayBuffer())
      if (audio.byteLength > PREVIEW_BYTES) throw failure('voice-refused')
      return { audio, mediaType: mediaType.startsWith('audio/') ? mediaType : 'audio/mpeg' }
    },
  }
}
