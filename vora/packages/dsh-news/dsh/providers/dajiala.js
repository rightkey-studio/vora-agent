// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { credential } from '../config.js'
import { guardedFetch } from '../lib/http-fetch.js'
import { paidRequest, ProviderRejectedError } from './receipts.js'
function base() {
  const key = credential('collectors', 'DAJIALA_KEY')
  if (!key) throw new Error('DAJIALA_KEY is not configured')
  return {
    url: (credential('collectors', 'DAJIALA_BASE_URL') ?? 'https://www.dajiala.com').replace(/\/$/, ''),
    key,
  }
}
function outcomeOf(json, label) {
  const code = Number(json.code ?? 0)
  if (code === -1) throw new ProviderRejectedError(`dajiala ${label}: rate limited`, 429, true)
  if (code !== 0)
    throw new ProviderRejectedError(`dajiala ${label} code ${code}: ${json.msg ?? ''}`.trim(), code, false)
  return typeof json.cost_money === 'number'
    ? { amount: json.cost_money, currency: 'CNY', basis: 'actual' }
    : null
}
async function mpHistory(ghid, opts) {
  const { url, key } = base()
  const receipt = await paidRequest(
    {
      service: 'dajiala',
      purpose: 'mp_history',
      subject: opts.subject,
      identity: { ghid, window: opts.window },
      requestSummary: { ghid },
    },
    async () => {
      const res = await guardedFetch(`${url}/fbmain/monitor/v3/post_history`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ ghid, key, verifycode: '' }),
        timeoutMs: 3e4,
        route: 'direct',
      })
      if (res.status === 429 || res.status >= 500)
        throw new ProviderRejectedError(`dajiala HTTP ${res.status}`, res.status, true)
      const json2 = JSON.parse(res.text())
      const cost = outcomeOf(json2, 'post_history')
      return { response: json2, cost, usage: { posts: Array.isArray(json2.data) ? json2.data.length : 0 } }
    },
  )
  const json = receipt.response
  return {
    posts: json.data ?? [],
    nickname: json.nickname ?? null,
    remainMoney: json.remain_money ?? null,
    receiptId: receipt.receiptId,
    reused: receipt.reused,
  }
}
async function mpArticle(articleUrl, opts) {
  const { url, key } = base()
  const receipt = await paidRequest(
    {
      service: 'dajiala',
      purpose: 'mp_article',
      subject: opts.subject,
      identity: { article: opts.identity },
      requestSummary: { url: articleUrl },
    },
    async () => {
      const res = await guardedFetch(
        `${url}/fbmain/monitor/v3/article_detail?${new URLSearchParams({ url: articleUrl, key, mode: '1', verifycode: '' })}`,
        {
          headers: { accept: 'application/json' },
          timeoutMs: 3e4,
          maxBytes: 8 * 1024 * 1024,
          route: 'direct',
        },
      )
      if (res.status === 429 || res.status >= 500)
        throw new ProviderRejectedError(`dajiala HTTP ${res.status}`, res.status, true)
      const json = JSON.parse(res.text())
      const cost = outcomeOf(json, 'article_detail')
      return { response: json, cost, usage: { chars: String(json.content ?? '').length } }
    },
  )
  const j = receipt.response
  return {
    title: j.title ?? '',
    content: j.content ?? '',
    author: j.author || null,
    desc: j.desc || null,
    pubtime: j.pubtime ?? null,
    receiptId: receipt.receiptId,
  }
}
export { mpArticle, mpHistory }
