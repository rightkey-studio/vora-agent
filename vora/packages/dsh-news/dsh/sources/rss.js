// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { XMLParser } from 'fast-xml-parser'
import { guardedFetch } from '../lib/http-fetch.js'
import { collapseWhitespace, stripTags } from '../lib/text.js'
import { sanitizeBody } from '../content/sanitize.js'
import { identityKeyForUrl } from '../lib/url.js'
import { sha256, stableJson } from '../lib/ids.js'
import { FetchError } from './types.js'
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  textNodeName: '#text',
  cdataPropName: '#cdata',
  processEntities: true,
  htmlEntities: true,
  trimValues: true,
})
function text(v) {
  if (v === null || v === void 0) return ''
  if (typeof v === 'string' || typeof v === 'number') return String(v)
  if (Array.isArray(v)) return text(v[0])
  if (typeof v === 'object') {
    const o = v
    if ('#cdata' in o) return text(o['#cdata'])
    if ('#text' in o) return text(o['#text'])
  }
  return ''
}
function arr(v) {
  if (v === void 0 || v === null) return []
  return Array.isArray(v) ? v : [v]
}
function parseDate(v) {
  if (!v) return null
  const t = Date.parse(v)
  if (Number.isFinite(t)) return new Date(t)
  const cleaned = v
    .replace(/星期[一二三四五六日天]/, '')
    .replace(/\s+/g, ' ')
    .trim()
  const t2 = Date.parse(cleaned)
  return Number.isFinite(t2) ? new Date(t2) : null
}
function atomLink(links) {
  const list = arr(links)
  const alt = list.find((l) => typeof l === 'object' && (!l['@rel'] || l['@rel'] === 'alternate'))
  if (alt && typeof alt === 'object') return alt['@href'] ?? ''
  const first = list[0]
  return typeof first === 'string' ? first : (first?.['@href'] ?? '')
}
function imagesFrom(html, base) {
  const out = []
  for (const m of html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gi)) {
    try {
      out.push({ kind: 'image', url: new URL(m[1], base).toString() })
    } catch {}
    if (out.length >= 6) break
  }
  return out
}
const TEASER_BELOW = 1200
const TEASER_MARKS = [
  /\bappeared first on\b/i,
  /\bread (?:the )?full (?:story|article)\b/i,
  /\bcontinue reading\b/i,
  /\bread more\b/i,
  /…\s*$/,
  /\[\s*(?:…|\.\.\.)\s*\]\s*$/,
]
function isTeaser(text2) {
  const t = text2.trim()
  return t.length < TEASER_BELOW && TEASER_MARKS.some((m) => m.test(t))
}
function feedText(bodyHtml, summaryHtml, source) {
  const bodyText = bodyHtml ? stripTags(bodyHtml) : null
  const teaser = !!bodyText && source.participation_mode === 'editorial' && isTeaser(bodyText)
  const excerpt = summaryHtml
    ? collapseWhitespace(stripTags(summaryHtml)).slice(0, 2e3)
    : teaser
      ? collapseWhitespace(bodyText)
      : null
  return bodyText && bodyText.length > 280 && !teaser
    ? { excerpt, bodyHtml, bodyText, bodyStatus: 'ok' }
    : { excerpt, bodyHtml: null, bodyText: null, bodyStatus: 'pending' }
}
async function fetchRss(source, opts = {}) {
  const url = String(source.config.feedUrl ?? '')
  if (!url) throw new FetchError('feedUrl missing')
  const configHash = sha256(stableJson(source.config))
  const previous = !opts.force && source.cursor?.rss?.configHash === configHash ? source.cursor.rss : null
  const headers = { accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.8' }
  if (previous?.etag) headers['if-none-match'] = previous.etag
  if (previous?.lastModified) headers['if-modified-since'] = previous.lastModified
  let res = await guardedFetch(url, { headers, timeoutMs: 25e3 })
  if (res.status === 304 && previous && res.url !== previous.responseUrl) {
    res = await guardedFetch(url, { headers: { accept: headers.accept }, timeoutMs: 25e3 })
  }
  const validator = {
    configHash,
    responseUrl: res.url,
    etag: res.headers.get('etag') ?? (res.status === 304 ? (previous?.etag ?? null) : null),
    lastModified:
      res.headers.get('last-modified') ?? (res.status === 304 ? (previous?.lastModified ?? null) : null),
  }
  if (
    res.status === 304 &&
    previous &&
    (previous.etag || previous.lastModified) &&
    res.url === previous.responseUrl
  ) {
    return { candidates: [], validator, notModified: true }
  }
  if (res.status !== 200) throw new FetchError(`HTTP ${res.status}`, res.status)
  let doc
  try {
    const xml = res.text()
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('RSS 不接受 DTD 或自定义实体')
    doc = parser.parse(xml)
  } catch (e) {
    throw new FetchError(`feed parse error: ${String(e).slice(0, 200)}`)
  }
  const summaryIsBody = source.config.summaryIsBody === true
  const identity = (link) =>
    source.config.preserveUrlFragment === true
      ? { identityKey: identityKeyForUrl(link, { keepFragment: true }) ?? void 0 }
      : {}
  const out = []
  const channel = doc.rss?.channel ?? doc['rdf:RDF']
  if (channel) {
    const items = arr(doc.rss?.channel?.item ?? doc['rdf:RDF']?.item)
    for (const it of items) {
      const link = text(it.link) || text(it.guid)
      const title = collapseWhitespace(stripTags(text(it.title)))
      if (!link || !title) continue
      const contentEncoded = text(it['content:encoded'])
      const description = text(it.description)
      const bodyHtmlRaw = contentEncoded || (summaryIsBody ? description : '')
      const bodyHtml = bodyHtmlRaw ? sanitizeBody(bodyHtmlRaw, link) : null
      const enclosure = arr(it.enclosure).find((e) => /^image\//.test(e?.['@type'] ?? ''))
      const media = [
        ...(enclosure ? [{ kind: 'image', url: enclosure['@url'] }] : []),
        ...(bodyHtmlRaw ? imagesFrom(bodyHtmlRaw, link) : []),
      ]
      out.push({
        url: link,
        ...identity(link),
        title,
        author: text(it['dc:creator']) || text(it.author) || null,
        publishedAt: parseDate(text(it.pubDate) || text(it['dc:date']) || text(it.published)),
        ...feedText(bodyHtml, description, source),
        media: media.slice(0, 6),
        categories: arr(it.category)
          .map((c) => text(c))
          .filter(Boolean),
        raw: { guid: text(it.guid) || null },
      })
    }
    return { candidates: out, validator, notModified: false }
  }
  const feed = doc.feed
  if (feed) {
    for (const e of arr(feed.entry)) {
      const link = atomLink(e.link)
      const title = collapseWhitespace(stripTags(text(e.title)))
      if (!link || !title) continue
      const content = text(e.content)
      const summary = text(e.summary)
      const bodyHtml = content ? sanitizeBody(content, link) : null
      const entryUrl = new URL(link, url).toString()
      out.push({
        url: entryUrl,
        ...identity(entryUrl),
        title,
        author: text(arr(e.author)[0]?.name) || null,
        publishedAt: parseDate(text(e.published) || text(e.updated)),
        sourceUpdatedAt: parseDate(text(e.updated)),
        ...feedText(bodyHtml, summary, source),
        media: content ? imagesFrom(content, link) : [],
        categories: arr(e.category)
          .map((c) => c?.['@term'] ?? text(c))
          .filter(Boolean),
        raw: { id: text(e.id) || null },
      })
    }
    return { candidates: out, validator, notModified: false }
  }
  throw new FetchError('not an RSS/Atom document')
}
export { fetchRss, isTeaser }
