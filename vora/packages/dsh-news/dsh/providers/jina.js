// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { credential } from '../config.js'
import { guardedFetch } from '../lib/http-fetch.js'
import { paidRequest, ProviderRejectedError } from './receipts.js'
function parseJinaText(text) {
  const header = text.split(/\nMarkdown Content:\n/)[0] ?? ''
  const body = text.includes('\nMarkdown Content:\n')
    ? text
        .split(/\nMarkdown Content:\n/)
        .slice(1)
        .join('\nMarkdown Content:\n')
    : text
  const field = (name) => new RegExp(`^${name}:\\s*(.+)$`, 'm').exec(header)?.[1]?.trim() ?? null
  return {
    title: field('Title'),
    url: field('URL Source'),
    publishedTime: field('Published Time'),
    markdown: body.trim(),
  }
}
async function jinaRead(targetUrl, opts) {
  const key = credential('collectors', 'JINA_API_KEY')
  if (!key) throw new Error('JINA_API_KEY is not configured')
  const base = (credential('collectors', 'JINA_BASE_URL') ?? 'https://r.jina.ai').replace(/\/$/, '')
  const tolerance =
    Number.isInteger(opts.cacheToleranceSeconds) && opts.cacheToleranceSeconds >= 0
      ? { 'x-cache-tolerance': String(opts.cacheToleranceSeconds) }
      : {}
  const now = /* @__PURE__ */ new Date().toISOString()
  const day = opts.perRead ? now : now.slice(0, 10)
  const receipt = await paidRequest(
    {
      service: 'jina',
      model: null,
      purpose: opts.purpose,
      subject: opts.subject,
      identity: { url: targetUrl, day, format: opts.format ?? 'markdown' },
      requestSummary: { url: targetUrl },
    },
    async () => {
      const res = await guardedFetch(`${base}/${targetUrl}`, {
        headers: {
          authorization: `Bearer ${key}`,
          'x-return-format': opts.format ?? 'markdown',
          accept: 'text/plain',
          ...tolerance,
        },
        timeoutMs: 6e4,
        maxBytes: 6 * 1024 * 1024,
      })
      if (
        res.status === 401 ||
        res.status === 402 ||
        res.status === 403 ||
        res.status === 422 ||
        res.status === 400
      ) {
        throw new ProviderRejectedError(`jina HTTP ${res.status}`, res.status, false)
      }
      if (res.status === 429 || res.status >= 500)
        throw new ProviderRejectedError(`jina HTTP ${res.status}`, res.status, true)
      const text = res.text()
      const tokens = Number(res.headers.get('x-usage-tokens')) || null
      const cost = tokens ? { amount: (tokens / 1e6) * 0.36, currency: 'CNY', basis: 'estimated' } : null
      return {
        response: { text: text.slice(0, 2e6), status: res.status },
        requestId: res.headers.get('x-request-id'),
        usage: { bytes: res.body.length, tokens },
        cost,
      }
    },
  )
  const raw = String(receipt.response?.text ?? '')
  return { ...parseJinaText(raw), receiptId: receipt.receiptId, raw }
}
export { jinaRead, parseJinaText }
