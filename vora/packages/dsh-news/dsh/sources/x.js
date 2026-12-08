// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { searchTweets, tweetMedia, tweetText } from '../providers/socialdata.js'
import { ProviderRejectedError } from '../providers/receipts.js'
import { sha256 } from '../lib/ids.js'
import { FetchError } from './types.js'
function avatar(url) {
  return url ? url.replace('_normal.', '_bigger.') : null
}
function toXPost(t) {
  const q = t.quoted_status ?? null
  return {
    tweetId: t.id_str,
    authorName: t.user.name,
    handle: t.user.screen_name,
    avatarUrl: avatar(t.user.profile_image_url_https),
    text: tweetText(t),
    lang: t.lang ?? null,
    replyTo: t.in_reply_to_status_id_str ?? null,
    media: tweetMedia(t),
    quoted: q
      ? {
          authorName: q.user.name,
          handle: q.user.screen_name,
          text: tweetText(q),
          url: `https://x.com/${q.user.screen_name}/status/${q.id_str}`,
          media: tweetMedia(q),
        }
      : null,
  }
}
const X_ARTICLE_LINK = /https?:\/\/(?:www\.)?(?:x|twitter)\.com\/i\/article\/\d+/gi
function linksXArticle(text) {
  return new RegExp(X_ARTICLE_LINK.source, 'i').test(text ?? '')
}
function onlyXArticleLink(text) {
  return linksXArticle(text) && (text ?? '').replace(X_ARTICLE_LINK, '').trim().length < 30
}
function xArticleText(article) {
  const lines = []
  for (const b of article.content_state?.blocks ?? []) {
    const text2 = (b.text ?? '').trim()
    if (!text2 || b.type === 'atomic') continue
    const mark =
      {
        'header-one': '# ',
        'header-two': '## ',
        'header-three': '### ',
        blockquote: '> ',
        'unordered-list-item': '- ',
        'ordered-list-item': '1. ',
      }[b.type ?? ''] ?? ''
    lines.push(mark + text2)
  }
  const text = lines.join('\n\n').trim()
  return text ? { title: (article.title ?? '').trim(), text } : null
}
function tweetToCandidate(t) {
  const post = toXPost(t)
  const firstLine = post.text.split('\n').find((l) => l.trim()) ?? post.text
  return {
    url: `https://x.com/${t.user.screen_name}/status/${t.id_str}`,
    identityKey: `x:${t.id_str}`,
    title: firstLine.length > 140 ? `${firstLine.slice(0, 137)}...` : firstLine,
    author: t.user.screen_name,
    language: t.lang ?? null,
    publishedAt: new Date(t.tweet_created_at),
    bodyText: [
      post.text,
      post.quoted
        ? `

【引用 @${post.quoted.handle}】${post.quoted.text}`
        : '',
    ]
      .join('')
      .trim(),
    // A linked X Article is the post's real body: extraction fetches it (jobs/content.ts route).
    bodyStatus: linksXArticle(post.text) ? 'pending' : 'ok',
    xPost: post,
    media: post.media ?? [],
    raw: {
      favorite: t.favorite_count ?? null,
      retweet: t.retweet_count ?? null,
      views: t.views_count ?? null,
    },
  }
}
function windowKey(now = Date.now()) {
  return new Date(Math.floor(now / 18e5) * 18e5).toISOString()
}
const MAX_PAGES = 10
const MAX_BACKLOG_PAGES = 10
const MAX_BACKLOG = 5
async function readXSearch(base, opts) {
  const { lastId } = opts
  const backlog = opts.backlog.map((b) => ({ ...b }))
  const window = windowKey()
  const search = (query2, cursor2) =>
    searchTweets(query2, {
      purpose: 'source_fetch',
      subject: opts.subject,
      window,
      type: opts.type ?? 'Latest',
      cursor: cursor2,
    })
  const all = []
  const query = lastId ? `${base} since_id:${lastId}` : base
  let cursor = null
  let pages = 0
  let truncated = false
  for (;;) {
    let res
    try {
      res = await search(query, cursor)
    } catch (error) {
      if (!cursor) throw error
      truncated = true
      backlog.push({ query, next: cursor })
      break
    }
    pages += 1
    all.push(...res.tweets)
    if (!lastId || !res.nextCursor || res.tweets.length === 0) break
    if (pages >= MAX_PAGES) {
      truncated = true
      backlog.push({ query, next: res.nextCursor })
      break
    }
    cursor = res.nextCursor
  }
  let dropped = 0
  while (backlog.length > MAX_BACKLOG) {
    backlog.shift()
    dropped += 1
  }
  let backlogPages = 0
  while (backlog.length > 0 && backlogPages < MAX_BACKLOG_PAGES) {
    const stretch = backlog[0]
    let res
    try {
      res = await search(stretch.query, stretch.next)
    } catch (error) {
      if (error instanceof ProviderRejectedError && (error.status === 400 || error.status === 422)) {
        backlog.shift()
        dropped += 1
        continue
      }
      break
    }
    backlogPages += 1
    all.push(...res.tweets)
    if (!res.nextCursor || res.tweets.length === 0) backlog.shift()
    else stretch.next = res.nextCursor
  }
  const seen = /* @__PURE__ */ new Set()
  const tweets = all.filter((t) => !t.retweeted_status && !seen.has(t.id_str) && !!seen.add(t.id_str))
  const maxId = tweets.reduce((m, t) => (m === null || BigInt(t.id_str) > BigInt(m) ? t.id_str : m), lastId)
  return { tweets, lastId: maxId, backlog, pages, truncated, backlogPages, dropped }
}
async function fetchXSearch(source) {
  const base = String(source.config.query ?? '')
  if (!base) throw new FetchError('query missing')
  const { tweets, ...read } = await readXSearch(base, {
    lastId: source.cursor?.lastTweetId ?? null,
    backlog: Array.isArray(source.cursor?.xBacklog) ? source.cursor.xBacklog : [],
    subject: `source:${source.id}`,
    type: source.config.searchType ?? 'Latest',
  })
  return { candidates: tweets.map(tweetToCandidate), ...read }
}
const SHARDABLE = /^from:([A-Za-z0-9_]{1,15}) -filter:replies$/i
const SHARDABLE_SQL = '^from:[A-Za-z0-9_]{1,15} -filter:replies$'
const SHARD_QUERY_MAX = 470
const SHARD_MAX_ACCOUNTS = 24
function shardHandle(s) {
  if (s.kind !== 'x_search' || (s.config.searchType ?? 'Latest') !== 'Latest' || !s.cursor?.lastTweetId)
    return null
  return SHARDABLE.exec(String(s.config.query ?? ''))?.[1] ?? null
}
function shardQuery(handles) {
  return `(${handles.map((h) => `from:${h}`).join(' OR ')}) -filter:replies`
}
function planXShards(sources) {
  const byMode = /* @__PURE__ */ new Map()
  for (const s of sources) {
    const handle = shardHandle(s)
    if (handle)
      byMode.set(s.participation_mode, [...(byMode.get(s.participation_mode) ?? []), { id: s.id, handle }])
  }
  const shards = []
  for (const [mode, list] of [...byMode].sort(([a], [b]) => a.localeCompare(b))) {
    list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    let current = []
    const close = () => {
      if (current.length)
        shards.push({
          mode,
          sourceIds: current.map((c) => c.id),
          key: `${mode}:${sha256(current.map((c) => c.id).join(',')).slice(0, 12)}`,
        })
      current = []
    }
    for (const s of list) {
      if (
        current.length >= SHARD_MAX_ACCOUNTS ||
        shardQuery([...current, s].map((c) => c.handle)).length > SHARD_QUERY_MAX
      )
        close()
      current.push(s)
    }
    close()
  }
  return shards
}
export {
  SHARDABLE_SQL,
  fetchXSearch,
  linksXArticle,
  onlyXArticleLink,
  planXShards,
  readXSearch,
  shardHandle,
  shardQuery,
  toXPost,
  tweetToCandidate,
  xArticleText,
}
