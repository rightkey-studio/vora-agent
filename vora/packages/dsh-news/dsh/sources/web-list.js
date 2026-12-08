// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import * as cheerio from 'cheerio'
import { guardedFetch } from '../lib/http-fetch.js'
import { collapseWhitespace, stripTags } from '../lib/text.js'
import { readable } from '../content/extract.js'
import { sanitizeBody } from '../content/sanitize.js'
import { jinaRead } from '../providers/jina.js'
import { FetchError } from './types.js'
const JINA_PREFIX = 'https://r.jina.ai/'
const EXPLICIT_ZONE = /\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(?:Z|[+-]\d{2}:?\d{2}|GMT|UTC)\b/i
function atOffset(y, mo, d, h, mi, s, utcOffset) {
  const p = (n) => String(n).padStart(2, '0')
  const t = Date.parse(`${y}-${p(mo)}-${p(d)}T${p(h)}:${p(mi)}:${p(s)}${utcOffset}`)
  return Number.isFinite(t) ? new Date(t) : null
}
function parseLooseDate(value, utcOffset = '+08:00') {
  if (!value) return null
  const v = value.trim()
  if (!v) return null
  if (EXPLICIT_ZONE.test(v) || /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const direct = Date.parse(v)
    if (Number.isFinite(direct) && /\d{4}/.test(v)) return new Date(direct)
  }
  const m = /(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:(?:T|\s*)(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(v)
  if (m) {
    const [, y, mo, d, h = '00', mi = '00', s = '00'] = m
    return atOffset(y, mo, d, h, mi, s, utcOffset)
  }
  const en = Date.parse(v.replace(/(\d)(st|nd|rd|th)/, '$1'))
  if (!Number.isFinite(en)) return null
  const local = new Date(en)
  return atOffset(
    local.getFullYear(),
    local.getMonth() + 1,
    local.getDate(),
    local.getHours(),
    local.getMinutes(),
    local.getSeconds(),
    utcOffset,
  )
}
function jsonLdPublished($, html) {
  const find = (v, depth = 0) => {
    if (depth > 6 || v === null || typeof v !== 'object') return null
    if (Array.isArray(v)) {
      for (const x of v) {
        const got = find(x, depth + 1)
        if (got) return got
      }
      return null
    }
    const o = v
    if (typeof o.datePublished === 'string' && o.datePublished) return o.datePublished
    return find(o['@graph'], depth + 1)
  }
  for (const el of $('script[type="application/ld+json"]').toArray()) {
    try {
      const got = find(JSON.parse($(el).text()))
      if (got) return got
    } catch {}
  }
  return /"datePublished"\s*:\s*"([^"]+)"/.exec(html)?.[1] ?? null
}
const overHttps = (url) => url.replace(/^http:\/\//i, 'https://')
function allowed(url, source) {
  const allow = (source.config.allowUrlPrefixes ?? []).map(overHttps)
  const deny = (source.config.denyUrlPrefixes ?? []).map(overHttps)
  const target = overHttps(url)
  if (deny.some((p) => target.startsWith(p))) return false
  return allow.length === 0 || allow.some((p) => target.startsWith(p))
}
function listingItself(url, listing) {
  const bare = (x) => `${x.host}${x.pathname.replace(/\/$/, '')}`
  return bare(new URL(url)) === bare(new URL(listing))
}
function navigationLink(url, listing) {
  if (listingItself(url, listing)) return true
  const u = new URL(url)
  return (
    /\/(label|labels|tag|tags|category|categories|author|authors|page)(\/|$)/i.test(u.pathname) ||
    /\/(19|20)\d{2}(\/\d{1,2})?\/?$/.test(u.pathname)
  )
}
function absolute(href, base) {
  if (!href) return null
  try {
    const u = new URL(href, base)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    const b = new URL(base)
    if (u.protocol === 'http:' && b.protocol === 'https:' && u.host === b.host) u.protocol = 'https:'
    return u.toString()
  } catch {
    return null
  }
}
async function fetchListingText(source) {
  const url = String(source.config.url ?? '')
  if (!url) throw new FetchError('url missing')
  if (url.startsWith(JINA_PREFIX)) {
    const target = url.slice(JINA_PREFIX.length)
    const page = await jinaRead(target, {
      purpose: 'source_listing',
      subject: `source:${source.id}`,
      cacheToleranceSeconds: source.config.cacheToleranceSeconds,
      perRead: true,
    })
    return { text: page.markdown, viaJina: true, base: source.config.baseUrl ?? target }
  }
  const res = await guardedFetch(url, {
    headers: { accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8' },
    timeoutMs: 25e3,
  })
  if (res.status !== 200) throw new FetchError(`HTTP ${res.status}`, res.status)
  return { text: res.text(), viaJina: false, base: source.config.baseUrl ?? url }
}
function fromMarkdown(md, base, source) {
  const seen = /* @__PURE__ */ new Set()
  const out = []
  const listing = String(source.config.url ?? base).replace(JINA_PREFIX, '')
  const text = md.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  const startsLine = (at) =>
    /^[\s>#*+_|-]*(?:\d+[.)]\s*)?[\s*_]*$/.test(
      text.slice(text.lastIndexOf('\n', at - 1) + 1, at).replace(/\[\]\([^)]*\)/g, ''),
    )
  for (const m of text.matchAll(/\[([^\]]{6,1000})\]\((https?:\/\/[^)\s]+|\/[^)\s]*)(?:\s+"([^"]*)")?\)/g)) {
    const url = absolute(m[2], base)
    if (!url || seen.has(url) || !allowed(url, source) || navigationLink(url, listing)) continue
    if (source.config.linksStartLine === true && !startsLine(m.index)) continue
    const label = collapseWhitespace(m[1].replace(/[*_`#]/g, ''))
    const attr = collapseWhitespace(m[3] ?? '')
    const title = attr.length >= 6 && label.includes(attr) ? attr : label
    if (title.length < 6) continue
    seen.add(url)
    out.push({ url, title })
  }
  return out
}
function fromHtml(html, base, source) {
  const c = source.config
  const $ = cheerio.load(html)
  const out = []
  const seen = /* @__PURE__ */ new Set()
  const listing = String(c.url ?? base).replace(JINA_PREFIX, '')
  const sectionsArePosts = c.preserveUrlFragment === true
  const itemSel = c.itemSelector
  const nodes = itemSel ? $(itemSel).toArray() : $('a[href]').toArray()
  for (const node of nodes) {
    const el = $(node)
    const linkEl = c.linkSelector
      ? el.is(c.linkSelector)
        ? el
        : el.find(c.linkSelector).first()
      : el.is('a')
        ? el
        : el.find('a[href]').first()
    const url = absolute(linkEl.attr('href'), base)
    if (!url || seen.has(url) || !allowed(url, source)) continue
    if (!sectionsArePosts && listingItself(url, listing)) continue
    const titleEl = c.titleSelector
      ? el.is(c.titleSelector)
        ? el
        : el.find(c.titleSelector).first()
      : linkEl
    const title = collapseWhitespace(titleEl.text() || linkEl.attr('title') || '')
    if (!title) continue
    let publishedAt = null
    if (c.publishedAtSelector) {
      const dateEl = el.find(c.publishedAtSelector).first()
      publishedAt = parseLooseDate(
        dateEl.attr('datetime') ?? dateEl.attr('title') ?? dateEl.text(),
        c.publishedAtUtcOffset,
      )
    }
    if (!publishedAt && c.publishedAtRegex) {
      const m = new RegExp(c.publishedAtRegex).exec($.html(el))
      publishedAt = parseLooseDate(m?.[1], c.publishedAtUtcOffset)
    }
    seen.add(url)
    out.push({ url, title, publishedAt })
  }
  return out
}
const DATE_HEADING = /^(?:[^\d:：]{1,12}[:：])?\s*(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/
function headingDate(title, utcOffset = '+08:00') {
  const m = DATE_HEADING.exec(title)
  if (!m) return void 0
  const t = Date.parse(`${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}T00:00:00${utcOffset}`)
  return Number.isFinite(t) ? new Date(t) : null
}
function fromDocusaurusChangelog(html, base, source) {
  const $ = cheerio.load(html)
  const out = []
  let sectionDate = null
  $('article h2[id], article h3[id], .markdown h2[id], .markdown h3[id]').each((_i, h) => {
    const head = $(h)
    const id = head.attr('id')
    const title = collapseWhitespace(head.text().replace(/​/g, '').replace(/#$/, ''))
    const date = headingDate(title, source.config.publishedAtUtcOffset)
    if (date !== void 0) {
      sectionDate = date
      return
    }
    if (head.is('h2')) sectionDate = null
    const parts = []
    let n = head.next()
    while (n.length && !n.is('h2, h3')) {
      parts.push($.html(n))
      n = n.next()
    }
    const bodyHtml = sanitizeBody(parts.join(''), base)
    const url = `${base.replace(/#.*$/, '')}#${id}`
    if (!allowed(url.replace(/#.*$/, ''), source)) return
    out.push({
      url,
      identityKey: `url:${url}`,
      title,
      publishedAt: parseLooseDate(title) ?? sectionDate ?? parseLooseDate(stripTags(bodyHtml).slice(0, 80)),
      bodyHtml,
      bodyText: stripTags(bodyHtml),
      bodyStatus: 'ok',
    })
  })
  return out
}
async function fetchScript(url) {
  const res = await guardedFetch(url, { timeoutMs: 25e3 })
  if (res.status !== 200) throw new FetchError(`HTTP ${res.status} for ${url}`, res.status)
  return res.text()
}
const SCRIPT_STRING = String.raw`"(?:[^"\\]|\\.)*"`
function scriptString(literal) {
  try {
    return JSON.parse(literal.replace(/\\x([0-9a-f]{2})/gi, '\\u00$1').replace(/\\'/g, "'"))
  } catch {
    return literal.slice(1, -1)
  }
}
async function fromMimoHome(html, base, source) {
  let routeChunks = []
  let chunkFile = null
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)]
    .map((m) => absolute(m[1], base))
    .filter((u) => u !== null)
  for (const src of scripts.reverse()) {
    if (routeChunks.length && chunkFile) break
    const js = await fetchScript(src)
    const route = /\{path:"\/",[^{}]*\}/.exec(js)?.[0]
    if (route) routeChunks = [...route.matchAll(/\.e\("([^"]+)"\)/g)].map((m) => m[1])
    const map = /"(static\/js\/async\/)"\+\w+\+"\."\+\(?\{([^}]*)\}\)?\[\w+\]\+"\.js"/.exec(js)
    const publicPath = /\b\w+\.p="([^"]*)"/.exec(js)?.[1]
    if (map && publicPath !== void 0) {
      const names = new Map([...map[2].matchAll(/"?(\w+)"?:"(\w+)"/g)].map((m) => [m[1], m[2]]))
      const root = new URL(publicPath, src)
      chunkFile = (id) =>
        names.has(id) ? new URL(`${map[1]}${id}.${names.get(id)}.js`, root).toString() : null
    }
  }
  if (!routeChunks.length || !chunkFile)
    throw new FetchError('mimo_home: no route table or chunk map in the homepage scripts')
  const listing = String(source.config.url ?? base)
  for (const id of routeChunks.reverse()) {
    const file = chunkFile(id)
    if (!file) continue
    const js = await fetchScript(file)
    const at = js.indexOf('sectionTitle:"Blog"')
    if (at < 0) continue
    const next = js.indexOf('sectionTitle:', at + 1)
    const section = js.slice(at, next < 0 ? void 0 : next)
    const out = []
    for (const [row] of section.matchAll(new RegExp(String.raw`\{(?:[^{}"]|${SCRIPT_STRING})*\}`, 'g'))) {
      const field = (name) => {
        const m = new RegExp(String.raw`\b${name}:(${SCRIPT_STRING})`).exec(row)
        return m ? collapseWhitespace(scriptString(m[1])) : ''
      }
      const url = absolute(field('link'), base)
      const title = field('title')
      if (
        !url ||
        !title ||
        out.some((c) => c.url === url) ||
        !allowed(url, source) ||
        listingItself(url, listing)
      )
        continue
      const desc = field('desc')
      out.push({ url, title, excerpt: desc && desc !== title ? desc : null })
    }
    return out
  }
  throw new FetchError("mimo_home: no Blog list in the homepage's chunks")
}
async function fetchWebList(source) {
  const { text, viaJina, base } = await fetchListingText(source)
  const mode =
    source.config.adapter === 'mimo_home'
      ? 'mimo_home'
      : (source.config.parseMode ?? (viaJina ? 'markdown' : 'html'))
  let out
  if (mode === 'mimo_home') out = await fromMimoHome(text, base, source)
  else if (mode === 'markdown') out = fromMarkdown(text, base, source)
  else if (mode === 'docusaurus_changelog') out = fromDocusaurusChangelog(text, base, source)
  else out = fromHtml(text, base, source)
  if (out.length === 0) throw new FetchError(`no items matched (${mode})`)
  return out
}
async function fetchDetail(url, source, need) {
  const d = source.config.detail ?? {}
  const jinaListing = String(source.config.url ?? '').startsWith(JINA_PREFIX)
  const dateInJina = need.date && jinaListing && !!d.publishedAtRegex
  const titleInJina = need.title && jinaListing && !!d.titleRegex
  const jina =
    dateInJina || titleInJina
      ? (await jinaRead(url, { purpose: 'source_detail', subject: `source:${source.id}` })).raw
      : null
  let html = null
  let body = null
  if ((need.date && !dateInJina) || (need.title && !titleInJina) || need.summary) {
    const res = await guardedFetch(url, { timeoutMs: 2e4 })
    if (res.status === 200) {
      html = res.text()
      if (need.body && /html/.test(res.headers.get('content-type') ?? '')) {
        try {
          body = readable(html, res.url)
        } catch {}
      }
    }
  }
  const $ = html === null ? null : cheerio.load(html)
  let publishedAt = null
  const dateText = dateInJina ? jina : html
  if (need.date && dateText !== null) {
    if ($ && !dateInJina && d.publishedAtSelector) {
      const el = $(d.publishedAtSelector).first()
      publishedAt = parseLooseDate(
        el.attr('datetime') ?? el.attr('title') ?? el.text(),
        d.publishedAtUtcOffset,
      )
    }
    if (!publishedAt && d.publishedAtRegex)
      publishedAt = parseLooseDate(new RegExp(d.publishedAtRegex).exec(dateText)?.[1], d.publishedAtUtcOffset)
    const authoritative =
      d.publishedAtAuthoritative === true && !!(d.publishedAtSelector || d.publishedAtRegex)
    if (!publishedAt && $ && !dateInJina && !authoritative) {
      const meta = $(
        'meta[property="article:published_time"], meta[name="pubdate"], meta[itemprop="datePublished"]',
      ).attr('content')
      publishedAt =
        parseLooseDate(meta) ??
        parseLooseDate(jsonLdPublished($, html)) ??
        parseLooseDate($('time[datetime]').first().attr('datetime'))
    }
  }
  let title = null
  if (need.title) {
    const titleText = titleInJina ? jina : html
    if (d.titleRegex && titleText !== null)
      title = collapseWhitespace(new RegExp(d.titleRegex, 'm').exec(titleText)?.[1] ?? '') || null
    else if (d.titleSelector && $) title = collapseWhitespace($(d.titleSelector).first().text()) || null
  }
  let summary = null
  if (need.summary && $) {
    const el = $(d.summarySelector).first()
    summary = collapseWhitespace(el.attr('content') ?? el.text()) || null
  }
  return { publishedAt, title, summary, body }
}
export { allowed, fetchDetail, fetchWebList, fromHtml, fromMarkdown, jsonLdPublished, parseLooseDate }
