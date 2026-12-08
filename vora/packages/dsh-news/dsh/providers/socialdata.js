// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { credential } from '../config.js'
import { guardedFetch } from '../lib/http-fetch.js'
import { paidRequest, ProviderRejectedError } from './receipts.js'
function objectsCost(objects) {
  return { amount: objects * 2e-4, currency: 'USD', basis: 'estimated' }
}
function apiBase() {
  return (credential('collectors', 'SOCIALDATA_BASE_URL') ?? 'https://api.socialdata.tools').replace(
    /\/$/,
    '',
  )
}
async function searchTweets(query, opts) {
  const key = credential('collectors', 'SOCIALDATA_API_KEY')
  if (!key) throw new Error('SOCIALDATA_API_KEY is not configured')
  const type = opts.type ?? 'Latest'
  const receipt = await paidRequest(
    {
      service: 'socialdata',
      purpose: opts.purpose,
      subject: opts.subject,
      identity: { query, type, cursor: opts.cursor ?? null, window: opts.window },
      requestSummary: { query, type },
    },
    async () => {
      const sp = new URLSearchParams({ query, type })
      if (opts.cursor) sp.set('cursor', opts.cursor)
      const res = await guardedFetch(`${apiBase()}/twitter/search?${sp}`, {
        headers: { authorization: `Bearer ${key}`, accept: 'application/json' },
        // Deeper pages of a search over two dozen accounts can take well over 20 seconds.
        timeoutMs: 6e4,
        maxBytes: 12 * 1024 * 1024,
        route: 'direct',
      })
      const text = res.text()
      if (
        res.status === 402 ||
        res.status === 401 ||
        res.status === 403 ||
        res.status === 400 ||
        res.status === 422
      ) {
        throw new ProviderRejectedError(
          `socialdata HTTP ${res.status}: ${text.slice(0, 200)}`,
          res.status,
          false,
        )
      }
      if (res.status === 429 || res.status >= 500)
        throw new ProviderRejectedError(`socialdata HTTP ${res.status}`, res.status, true)
      const json2 = JSON.parse(text)
      const tweets = json2.tweets?.length ?? 0
      return { response: json2, usage: { tweets }, cost: objectsCost(tweets) }
    },
  )
  const json = receipt.response
  return {
    tweets: json.tweets ?? [],
    nextCursor: json.next_cursor ?? null,
    receiptId: receipt.receiptId,
    reused: receipt.reused,
  }
}
function tweetText(t) {
  let text = t.full_text ?? t.text ?? ''
  for (const u of t.entities?.urls ?? []) text = text.replaceAll(u.url, u.expanded_url)
  for (const m of t.extended_entities?.media ?? t.entities?.media ?? [])
    text = text.replace(/\s*https:\/\/t\.co\/\w+\s*$/, '')
  return text.trim()
}
function tweetMedia(t) {
  return (t.extended_entities?.media ?? t.entities?.media ?? []).map((m) => ({
    kind: m.type === 'photo' ? 'image' : 'video',
    url: m.media_url_https,
    width: m.original_info?.width ?? null,
    height: m.original_info?.height ?? null,
    poster: m.type === 'photo' ? null : m.media_url_https,
  }))
}
async function getArticle(tweetId, opts) {
  const key = credential('collectors', 'SOCIALDATA_API_KEY')
  if (!key) throw new Error('SOCIALDATA_API_KEY is not configured')
  const receipt = await paidRequest(
    {
      service: 'socialdata',
      purpose: opts.purpose,
      subject: opts.subject,
      identity: { article: tweetId },
      requestSummary: { article: tweetId },
    },
    async () => {
      const res = await guardedFetch(`${apiBase()}/twitter/article/${encodeURIComponent(tweetId)}`, {
        headers: { authorization: `Bearer ${key}`, accept: 'application/json' },
        timeoutMs: 3e4,
        maxBytes: 4 * 1024 * 1024,
        route: 'direct',
      })
      const text = res.text()
      if (res.status === 404) return { response: null, usage: { articles: 0 }, cost: null }
      if (
        res.status === 402 ||
        res.status === 401 ||
        res.status === 403 ||
        res.status === 400 ||
        res.status === 422
      ) {
        throw new ProviderRejectedError(
          `socialdata HTTP ${res.status}: ${text.slice(0, 200)}`,
          res.status,
          false,
        )
      }
      if (res.status === 429 || res.status >= 500)
        throw new ProviderRejectedError(`socialdata HTTP ${res.status}`, res.status, true)
      const json = JSON.parse(text)
      const article = json.status === 'error' ? null : (json.article ?? null)
      return { response: article, usage: { articles: article ? 1 : 0 }, cost: objectsCost(1) }
    },
  )
  return receipt.response ?? null
}
async function getTweet(id, opts) {
  const key = credential('collectors', 'SOCIALDATA_API_KEY')
  if (!key) throw new Error('SOCIALDATA_API_KEY is not configured')
  const receipt = await paidRequest(
    {
      service: 'socialdata',
      purpose: opts.purpose,
      subject: opts.subject,
      identity: { tweet: id },
      requestSummary: { tweet: id },
    },
    async () => {
      const res = await guardedFetch(`${apiBase()}/twitter/tweets/${encodeURIComponent(id)}`, {
        headers: { authorization: `Bearer ${key}`, accept: 'application/json' },
        timeoutMs: 3e4,
        maxBytes: 4 * 1024 * 1024,
        route: 'direct',
      })
      const text = res.text()
      if (res.status === 404) return { response: null, usage: { tweets: 0 }, cost: null }
      if (
        res.status === 402 ||
        res.status === 401 ||
        res.status === 403 ||
        res.status === 400 ||
        res.status === 422
      ) {
        throw new ProviderRejectedError(
          `socialdata HTTP ${res.status}: ${text.slice(0, 200)}`,
          res.status,
          false,
        )
      }
      if (res.status === 429 || res.status >= 500)
        throw new ProviderRejectedError(`socialdata HTTP ${res.status}`, res.status, true)
      return { response: JSON.parse(text), usage: { tweets: 1 }, cost: objectsCost(1) }
    },
  )
  return receipt.response ?? null
}
export { getArticle, getTweet, searchTweets, tweetMedia, tweetText }
