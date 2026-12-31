/** Adapt desktop RPC results to the library's request function. */
import { detectLinks } from '../../../packages/app-content/parse-links.mjs'

/** @returns {Promise<unknown>} Plugin value or a localized business error. */
export async function call(endpoint, payload = {}, signal) {
  signal?.throwIfAborted()
  if (endpoint === 'parse/submit' && !detectLinks(payload.text).length) {
    throw Error(document.documentElement.lang === 'en'
      ? 'No link to download. Paste a share link from Douyin, Xiaohongshu, Bilibili or TikTok.'
      : '没有找到能下载的链接，支持抖音、小红书、哔哩哔哩和 TikTok')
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
