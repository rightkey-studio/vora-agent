/** Adapt desktop RPC results to the library's request function. */
import { detectLinks } from '../../../packages/dsh-content/dsh/parse-links.js'

/** @returns {Promise<unknown>} Plugin value or a localized business error. */
export async function call(endpoint, payload = {}, signal) {
  signal?.throwIfAborted()
  if (endpoint === 'parse/submit' && !detectLinks(payload.text).length) {
    throw Error(document.documentElement.lang === 'en'
      ? 'No supported links found. Paste a share link or the full share text from one of the platforms below.'
      : '没有找到能解析的链接。粘贴抖音、小红书、哔哩哔哩或 TikTok 的分享链接或整段分享文案。')
  }
  if (endpoint === 'parse/export') {
    payload = { files: payload.files.map(({ id, media, variant }) => ({ id, media, variant })) }
  }
  const id = crypto.randomUUID()
  const abort = () => {
    // A closed window also cancels its pending Host calls.
    void window.vora.request('desktop/cancel', { id }).catch(() => {})
  }
  signal?.addEventListener('abort', abort, { once: true })
  let result
  try {
    result = await window.vora.request('content/' + endpoint, payload, id)
  } finally {
    signal?.removeEventListener('abort', abort)
  }
  signal?.throwIfAborted()
  if (result.ok) return result.value
  throw Object.assign(Error(result.error.message), { code: result.error.details?.domainCode ?? result.error.code, details: result.error.details })
}
