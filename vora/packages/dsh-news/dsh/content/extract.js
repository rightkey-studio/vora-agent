// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { Readability } from '@mozilla/readability'
import { parseHTML } from 'linkedom'
import { guardedFetch } from '../lib/http-fetch.js'
import { stripTags } from '../lib/text.js'
import { jinaRead } from '../providers/jina.js'
import { BudgetExceededError } from '../providers/receipts.js'
import { sanitizeBody, trimTrailingChrome } from './sanitize.js'
const MIN_BODY_CHARS = 200
function readable(html, url) {
  const { document } = parseHTML(html)
  try {
    const base = document.createElement('base')
    base.setAttribute('href', url)
    document.head?.appendChild(base)
  } catch {}
  const article = new Readability(document, { charThreshold: MIN_BODY_CHARS, keepClasses: false }).parse()
  if (!article?.content) return null
  const clean = trimTrailingChrome(sanitizeBody(article.content, url))
  const text = stripTags(clean)
  if (text.length < MIN_BODY_CHARS) return null
  const images = []
  for (const m of clean.matchAll(/<img\b[^>]*\bsrc="([^"]+)"[^>]*>/gi)) {
    const w = /\bwidth="(\d+)"/.exec(m[0])
    const h = /\bheight="(\d+)"/.exec(m[0])
    images.push({
      kind: 'image',
      url: m[1].replace(/&amp;/g, '&'),
      width: w ? Number(w[1]) : null,
      height: h ? Number(h[1]) : null,
    })
    if (images.length >= 12) break
  }
  return { html: clean, text, images, via: 'readability' }
}
function markdownToHtml(md) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const inline = (s) =>
    esc(s)
      .replace(/!\[([^\]]*)\]\((https?:[^)\s]+)\)/g, '<img src="$2" alt="$1">')
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
  const blocks = md.split(/\n{2,}/)
  return blocks
    .map((b) => {
      const t = b.trim()
      if (!t) return ''
      if (/^```/.test(t)) return `<pre><code>${esc(t.replace(/^```\w*\n?|```$/g, ''))}</code></pre>`
      const h = /^(#{1,4})\s+(.+)$/.exec(t)
      if (h) return `<h${Math.min(h[1].length + 1, 4)}>${inline(h[2])}</h${Math.min(h[1].length + 1, 4)}>`
      if (/^[-*]\s/.test(t))
        return `<ul>${t
          .split('\n')
          .map((l) => `<li>${inline(l.replace(/^[-*]\s+/, ''))}</li>`)
          .join('')}</ul>`
      if (/^>\s?/.test(t)) return `<blockquote><p>${inline(t.replace(/^>\s?/gm, ''))}</p></blockquote>`
      return `<p>${inline(t).replace(/\n/g, '<br>')}</p>`
    })
    .join('')
}
async function extractFromUrl(url, opts) {
  try {
    const res = await guardedFetch(url, { timeoutMs: 2e4, maxBytes: 6 * 1024 * 1024 })
    const type = res.headers.get('content-type') ?? ''
    if (res.status === 200 && /html/.test(type)) {
      const got = readable(res.text(), res.url)
      if (got) return got
    }
  } catch {}
  if (!opts.allowJina) return null
  try {
    const page = await jinaRead(url, { purpose: 'body_fallback', subject: opts.subject })
    const html = trimTrailingChrome(sanitizeBody(markdownToHtml(page.markdown), url))
    const text = stripTags(html)
    if (text.length < MIN_BODY_CHARS) return null
    return { html, text, images: [], via: 'jina' }
  } catch (error) {
    if (error instanceof BudgetExceededError) return null
    throw error
  }
}
function pageFetchable(url, sourceKind) {
  if (sourceKind === 'x_search' || sourceKind === 'mp_account') return false
  try {
    const u = new URL(url)
    return (
      /^https?:$/.test(u.protocol) && !/(^|\.)(x\.com|twitter\.com|mp\.weixin\.qq\.com)$/i.test(u.hostname)
    )
  } catch {
    return false
  }
}
export { extractFromUrl, pageFetchable, readable }
