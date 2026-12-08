import { noiseFiltered, rewriteUrl } from './sources/filters.js'
import { current } from './runtime.js'
import { fetchRss } from './sources/rss.js'
import { allowed, fetchDetail, fetchWebList } from './sources/web-list.js'
import { fetchJsonList } from './sources/json-list.js'
import { fetchXSearch, onlyXArticleLink, xArticleText } from './sources/x.js'
import { getArticle } from './providers/socialdata.js'
import { BudgetExceededError, ProviderRejectedError } from './providers/receipts.js'
import { mpHistory, mpArticle } from './providers/dajiala.js'
import { extractFromUrl, pageFetchable } from './content/extract.js'
import { sanitizeBody } from './content/sanitize.js'
import { stripTags } from './lib/text.js'
import { identityKeyForUrl } from './lib/url.js'
import { ConfigurationError } from './model.js'
import { json, parse } from './store.js'
import { safeError } from './config.js'

export function sourceAvailability(source, settings) {
  return source.kind === 'x_search' && !settings.socialdataKey
    ? '未配置 SocialData'
    : source.kind === 'mp_account' && !settings.dajialaKey
      ? '未配置公众号服务'
      : source.config.via === 'jina' && !settings.jinaKey
        ? '未配置 Jina'
        : null
}
async function wechat(source) {
  const { store, settings } = current(),
    history = await mpHistory(source.config.ghid ?? source.config.wxid, {
      subject: source.id,
      window: String(Math.floor(store.now() / 600000)),
    })
  const candidates = []
  for (const post of [...history.posts].sort((a, b) => b.post_time - a.post_time)) {
    if (candidates.length >= 8) break
    if (
      !post.url ||
      !post.title ||
      (!source.cursor?.lastCheckedAt && store.now() - post.post_time * 1000 > 604800000)
    )
      continue
    const known = store.one(
        'SELECT data,discovered_at FROM articles WHERE identity=?',
        identityKeyForUrl(post.url),
      ),
      previous = known ? parse(known.data) : null,
      retry = previous?.raw?.dajiala?.bodyRetry
    if (
      known &&
      !(
        retry &&
        previous.bodyStatus === 'none' &&
        retry.attempts < 3 &&
        store.now() - known.discovered_at < 3 * 86400000
      )
    )
      continue
    let body = null,
      passing = null
    try {
      body = await mpArticle(post.url, { subject: source.id, identity: post.sn ?? post.url })
    } catch (error) {
      if (error instanceof BudgetExceededError) throw error
      if (!(error instanceof ProviderRejectedError && !error.retryable)) passing = safeError(error, settings)
    }
    const html = body?.content ? sanitizeBody(body.content, post.url) : null
    candidates.push({
      url: post.url,
      title: post.title,
      publishedAt: post.post_time ? new Date(post.post_time * 1000) : null,
      author: body?.author,
      language: 'zh',
      excerpt: post.digest ?? body?.desc,
      bodyHtml: html,
      bodyText: html ? stripTags(html) : null,
      bodyStatus: html ? 'ok' : 'none',
      raw: {
        dajiala: {
          position: post.position,
          sn: post.sn ?? null,
          ...(passing ? { bodyRetry: { attempts: (retry?.attempts ?? 0) + 1, error: passing } } : {}),
        },
      },
    })
  }
  store.completeReceipt(history.receiptId)
  return {
    candidates,
    cursor: { lastCheckedAt: new Date(store.now()).toISOString(), lastPostTime: history.posts[0]?.post_time },
  }
}
export async function fetchSource(source, { force = false } = {}) {
  const unavailable = sourceAvailability(source, current().settings)
  if (unavailable) throw new ConfigurationError(unavailable)
  if (source.kind === 'rss') {
    const result = await fetchRss(source, { force })
    return { ...result, cursor: { ...source.cursor, rss: result.validator } }
  }
  if (source.kind === 'web_list') return { candidates: await fetchWebList(source), cursor: source.cursor }
  if (source.kind === 'json_list') return { candidates: await fetchJsonList(source), cursor: source.cursor }
  if (source.kind === 'x_search') {
    const result = await fetchXSearch(source)
    return { ...result, cursor: { ...source.cursor, lastTweetId: result.lastId, xBacklog: result.backlog } }
  }
  if (source.kind === 'mp_account') return wechat(source)
  return { candidates: [], cursor: source.cursor }
}
export async function collectSource({ sourceId, limit, manual = false }) {
  const { store, settings, signal } = current(),
    source = store.source(sourceId)
  if (!source) throw Error('信源不存在')
  if (!source.enabled && !manual) return { status: 'paused' }
  try {
    const result = await fetchSource(source)
    let candidates = result.candidates
      .filter((c) => allowed(c.url, source))
      .map((c) => rewriteUrl(c, source))
      .filter((c) => !noiseFiltered(c, source))
    if (source.config.sortByPublishedAt)
      candidates.sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0))
    if (!source.last_ok)
      candidates = candidates.filter(
        (c) =>
          !c.publishedAt ||
          c.publishedAt.getTime() >=
            store.now() - Number(source.config._aihot?.initialBackfillMonths ?? 12) * 30 * 86400000,
      )
    const items = candidates.slice(
      0,
      limit ??
        (!source.last_ok
          ? Number(source.config._aihot?.initialBackfillLimit ?? 30)
          : source.kind === 'x_search'
            ? candidates.length
            : 60),
    )
    const seen = new Set()
    let details = 0
    let created = 0,
      revised = 0
    const ids = []
    for (const candidate of items) {
      signal.throwIfAborted()
      const identity = identityKeyForUrl(candidate.url)
      if (seen.has(identity)) continue
      seen.add(identity)
      const known = store.one('SELECT data FROM articles WHERE identity=?', identity),
        d = source.config.detail
      if (known && d && (d.titleSelector || d.titleRegex)) candidate.title = JSON.parse(known.data).title
      if (!known && d && details < Number(d.maxFetches ?? 0)) {
        if (d.publishedAtAuthoritative) candidate.publishedAt = null
        const need = {
          date: !candidate.publishedAt || d.upgradeDatePrecision === true,
          title:
            Boolean(d.titleSelector || d.titleRegex) &&
            (d.titleAuthoritative ||
              candidate.title.length > 100 ||
              /^(read more|learn more|阅读全文)$/i.test(candidate.title)),
          summary: Boolean(d.summarySelector) && !candidate.excerpt,
          body: source.participation_mode === 'editorial' && !candidate.bodyText,
        }
        if (need.date || need.title || need.summary) {
          details++
          try {
            const got = await fetchDetail(candidate.url, source, need)
            if (got.title) candidate.title = got.title
            if (got.summary) candidate.excerpt = got.summary
            if (got.body)
              Object.assign(candidate, {
                bodyHtml: got.body.html,
                bodyText: got.body.text,
                bodyStatus: 'ok',
                media: got.body.images,
              })
            if (
              got.publishedAt &&
              (!candidate.publishedAt || Math.abs(got.publishedAt - candidate.publishedAt) < 86400000)
            )
              candidate.publishedAt = got.publishedAt
          } catch {
            signal.throwIfAborted()
          }
        }
      }
      const item = store.ingest(source, candidate, !source.last_ok ? 'first-import' : null)
      created += Number(item.created)
      revised += Number(item.revised)
      ids.push(item.id)
      if (item.created || item.revised) store.enqueue('analyze', { id: item.id }, 'analyze:' + item.id)
    }
    // A bounded acceptance run must not advance a source cursor past unimported items.
    store.run(
      'UPDATE sources SET cursor=?,last_ok=?,next_at=?,failures=0,error=NULL WHERE id=?',
      json(limit ? source.cursor : result.cursor),
      store.now(),
      store.now() + source.interval_minutes * 60000,
      sourceId,
    )
    store.changed()
    return {
      found: result.candidates.length,
      created,
      revised,
      ids,
      notModified: result.notModified ?? false,
    }
  } catch (error) {
    store.run(
      'UPDATE sources SET error=?,failures=failures+1,next_at=? WHERE id=?',
      safeError(error, settings),
      store.now() + source.interval_minutes * 60000,
      sourceId,
    )
    throw error
  }
}
export async function extractBody(id) {
  const { store, settings, signal } = current(),
    a = store.article(id)
  if (!a) return
  if (a.xPost?.tweetId && a.bodyStatus !== 'ok') {
    const found = await getArticle(a.xPost.tweetId, { purpose: 'x_article', subject: `article:${id}` }),
      got = found ? xArticleText(found) : null
    if (got)
      store.ingest(a.source, {
        ...parse(a.data),
        title: got.title && onlyXArticleLink(a.xPost.text) ? got.title : a.title,
        bodyText: [a.bodyText, got.title ? '# ' + got.title : '', got.text].filter(Boolean).join('\n\n'),
        xArticle: got,
        bodyStatus: 'ok',
      })
    else
      store.run(
        'UPDATE articles SET data=? WHERE id=? AND revision=?',
        json({ ...parse(a.data), bodyStatus: 'unconfirmed' }),
        id,
        a.revision,
      )
    return
  }
  if (a.bodyText || !pageFetchable(a.url, a.source.kind)) return
  if (!(
    a.source.site_fulltext ||
    a.source.config.fetchPublicContent ||
    a.source.config.detail ||
    a.source.kind === 'web_list'
  ))
    return
  const body = await extractFromUrl(a.url, { subject: `article:${id}`, allowJina: Boolean(settings.jinaKey) })
  signal.throwIfAborted()
  if (!body) return
  const data = JSON.parse(a.data)
  store.ingest(a.source, {
    ...data,
    bodyHtml: body.html,
    bodyText: body.text,
    media: body.images ?? [],
    bodyStatus: 'ok',
  })
}
