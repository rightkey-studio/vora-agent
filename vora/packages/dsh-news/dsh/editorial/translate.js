// Adapted from AIHOT (MIT); see THIRD_PARTY_NOTICES.md.
import * as cheerio from 'cheerio'
import { z } from 'zod'
import { sha256 } from '../lib/ids.js'
import { current } from '../runtime.js'
import { json, parse } from '../store.js'
import { sanitizeBody, textToHtml } from '../content/sanitize.js'
import { chatJson } from '../providers/llm.js'
import { collapseWhitespace } from '../lib/text.js'
import { modelFor } from './models.js'
import { promptText, promptVersion } from './prompts.js'
const TRANSLATE_PROMPT_VERSION = () => promptVersion('translate-body', 'translate-post')
const BATCH_CHARS = 3500
const MAX_CHARS = 6e4
const X_MIN_CHARS = 60
const BLOCK = /* @__PURE__ */ new Set([
  'p',
  'h2',
  'h3',
  'h4',
  'h5',
  'li',
  'blockquote',
  'figcaption',
  'td',
  'th',
  'dt',
  'dd',
  'caption',
])
const CONTAINER = /^(p|h[2-5]|li|blockquote|figcaption|td|th|dt|dd|caption|ul|ol|table|pre|figure|div)$/
const Output = z.object({ t: z.array(z.string()) })
class TranslationInterruptedError extends Error {}
const SYSTEM_BODY = () => promptText('translate-body')
const SYSTEM_POST = () => promptText('translate-post')
const isChinese = (language, sample) =>
  language === 'zh' || (/[一-鿿]/.test(sample.slice(0, 400)) && language !== 'en')
function segmentsOf($) {
  const out = []
  const visit = (nodes) => {
    for (const node of nodes) {
      if (node.type !== 'tag') continue
      const el = node
      if (el.name === 'pre' || el.name === 'code') continue
      const hasBlockChild = el.children.some((c) => c.type === 'tag' && CONTAINER.test(c.name))
      if (BLOCK.has(el.name) && !hasBlockChild) {
        if (/[A-Za-zÀ-ɏЀ-ӿ぀-ヿ]/.test($(el).text())) out.push(el)
        continue
      }
      visit(el.children)
    }
  }
  visit($.root().children().toArray())
  return out
}
async function translateBatch(articleId, revision, index, parts, system, attemptTag) {
  if (current().signal.aborted) throw new TranslationInterruptedError('worker shutting down')
  const model = await modelFor('translate')
  if (current().signal.aborted) throw new TranslationInterruptedError('worker shutting down')
  const res = await chatJson({
    model,
    purpose: 'translate_body',
    subject: `article:${articleId}@${revision}#${index}`,
    promptVersion: TRANSLATE_PROMPT_VERSION(),
    system,
    user: JSON.stringify({ segments: parts }),
    schema: Output,
    temperature: 0.2,
    maxTokens: Math.min(8e3, Math.ceil(parts.join('').length * 1.2) + 400),
    timeoutMs: 18e4,
    attemptTag,
  })
  return res.data.t.length === parts.length ? res.data.t : null
}
async function translateAll(articleId, revision, parts, system, attemptTag) {
  const out = new Array(parts.length).fill(null)
  let start = 0
  let index = 0
  while (start < parts.length) {
    let end = start
    let chars = 0
    while (end < parts.length && (end === start || chars + parts[end].length <= BATCH_CHARS))
      chars += parts[end++].length
    const batch = parts.slice(start, end)
    let done = await translateBatch(articleId, revision, index++, batch, system, attemptTag)
    if (!done && batch.length > 1) {
      const mid = Math.ceil(batch.length / 2)
      const left = await translateBatch(articleId, revision, index++, batch.slice(0, mid), system, attemptTag)
      const right = await translateBatch(articleId, revision, index++, batch.slice(mid), system, attemptTag)
      done = left && right ? [...left, ...right] : null
    }
    if (done) done.forEach((t, i) => (out[start + i] = t))
    start = end
  }
  return out
}
function shield(inner) {
  const $ = cheerio.load(inner, null, false)
  const tokens = []
  for (const node of $('picture, video, img, code').toArray()) {
    if ($(node).parents('picture, video, code').length) continue
    tokens.push($.html(node))
    $(node).replaceWith(`⟦${tokens.length - 1}⟧`)
  }
  const links = []
  $('a').each((i, a) => {
    links.push({ ...a.attribs })
    a.attribs = { id: `L${i}` }
  })
  return { html: $.html(), tokens, links }
}
function unshield(translated, s) {
  const counts = /* @__PURE__ */ new Map()
  for (const m of translated.matchAll(/⟦(\d+)⟧/g))
    counts.set(Number(m[1]), (counts.get(Number(m[1])) ?? 0) + 1)
  if (counts.size !== s.tokens.length || s.tokens.some((_t, i) => counts.get(i) !== 1)) return null
  const $ = cheerio.load(translated, null, false)
  const seen = /* @__PURE__ */ new Set()
  let intact = true
  $('a').each((_i, a) => {
    const n = /^L(\d+)$/.exec(a.attribs.id ?? '')?.[1]
    const attribs = n === void 0 ? void 0 : s.links[Number(n)]
    if (!attribs || seen.has(Number(n))) intact = false
    else {
      seen.add(Number(n))
      a.attribs = attribs
    }
  })
  if (!intact || seen.size !== s.links.length) return null
  return $.html().replace(/⟦(\d+)⟧/g, (_m, n) => s.tokens[Number(n)])
}
async function translateArticle(articleId) {
  const a = current().store.article(articleId)
  const row2 = a
    ? {
        revision: a.revision,
        channel: a.source.kind === 'x_search' ? 'x' : a.source.kind,
        language: a.language,
        body_html: a.bodyHtml,
        body_text: a.bodyText,
        x_post: a.xPost,
        title: a.title,
        selected: a.output?.selected,
        body_mode: a.source.site_fulltext ? 'full' : 'excerpt',
        visibility: 'public',
      }
    : null
  if (!row2) return { articleId, status: 'skipped', reason: 'not published' }
  const result = (r) => ({ articleId, revision: row2.revision, ...r })
  if (!row2.selected || row2.visibility !== 'public' || row2.body_mode !== 'full')
    return result({ status: 'skipped', reason: 'not a selected full-text item' })
  if (row2.channel === 'x') {
    const text = String(row2.x_post?.text ?? row2.body_text ?? '').trim()
    const meaningful = collapseWhitespace(text.replace(/https?:\/\/\S+/g, ''))
    if (isChinese(row2.language, text)) return result({ status: 'skipped', reason: 'already Chinese' })
    if (meaningful.length < X_MIN_CHARS) return result({ status: 'skipped', reason: 'short post' })
    const [t] = await translateAll(articleId, row2.revision, [text], SYSTEM_POST())
    if (!t) return result({ status: 'skipped', reason: 'translation did not line up' })
    await store(articleId, row2.revision, row2.title, textToHtml(t), t, true)
    return result({ status: 'translated', segments: 1 })
  }
  if (!row2.body_html || isChinese(row2.language, row2.body_text ?? ''))
    return result({ status: 'skipped', reason: 'no foreign-language body' })
  const $ = cheerio.load(row2.body_html, null, false)
  const blocks = segmentsOf($)
  if (!blocks.length) return result({ status: 'skipped', reason: 'no translatable text' })
  let budget = MAX_CHARS
  const chosen = []
  for (const el of blocks) {
    const html2 = $(el).html() ?? ''
    if (html2.length > budget) break
    budget -= html2.length
    chosen.push(el)
  }
  const shielded = chosen.map((el) => shield($(el).html() ?? ''))
  const restore = (answers) => answers.map((t, i) => (t === null ? null : unshield(t, shielded[i])))
  const translations = restore(
    await translateAll(
      articleId,
      row2.revision,
      shielded.map((b) => b.html),
      SYSTEM_BODY(),
    ),
  )
  const missing = translations.flatMap((t, i) => (t === null ? [i] : []))
  if (missing.length) {
    const again = await translateAll(
      articleId,
      row2.revision,
      missing.map((i) => shielded[i].html),
      SYSTEM_BODY(),
      'retry',
    )
    missing.forEach((i, k) => (translations[i] = again[k] ? unshield(again[k], shielded[i]) : null))
  }
  let done = 0
  chosen.forEach((el, i) => {
    const t = translations[i]
    if (t) {
      $(el).html(t)
      done += 1
    }
  })
  if (!done) return result({ status: 'skipped', reason: 'no batch translated' })
  const complete = done === blocks.length
  const html = sanitizeBody($.html())
  await store(
    articleId,
    row2.revision,
    row2.title,
    html,
    cheerio.load(html, null, false).root().text().trim(),
    complete,
  )
  return result({ status: complete ? 'translated' : 'partial', segments: done })
}
async function store(articleId, revision, title, html, text, complete) {
  current().store.run(
    'UPDATE articles SET translation=? WHERE id=? AND revision=?',
    json({ html, text, complete, revision, version: TRANSLATE_PROMPT_VERSION() }),
    articleId,
    revision,
  )
  current().store.changed()
}
export { TRANSLATE_PROMPT_VERSION, shield, translateArticle, unshield }

export async function translateQuoted(articleId) {
  const { store } = current(),
    a = store.article(articleId),
    quote = a?.xPost?.quoted
  if (!a?.output?.selected || !a.source.site_fulltext || !quote) return { stored: false }
  const id = /\/status\/(\d+)/.exec(quote.url ?? '')?.[1],
    text = quote.text ?? ''
  const words = collapseWhitespace(text.replace(/https?:\/\/\S+/g, ' '))
  if (!id || words.length < 10 || (words.match(/\p{L}/gu) ?? []).length < 2 || /[一-鿿]/.test(words))
    return { stored: false }
  const hash = sha256(text),
    known = store.one('SELECT text_hash FROM quote_translations WHERE tweet_id=?', id)
  if (known?.text_hash === hash) return { stored: false }
  const own = store.one('SELECT translation,revision FROM articles WHERE identity=?', 'x:' + id),
    translation = parse(own?.translation)
  let translated = translation?.complete && translation.revision === own?.revision ? translation.text : null,
    origin = 'reused',
    receiptId
  if (!translated) {
    const response = await chatJson({
      model: await modelFor('translate'),
      purpose: 'translate_quoted',
      subject: 'quote:' + id,
      promptVersion: TRANSLATE_PROMPT_VERSION(),
      system: SYSTEM_POST(),
      user: JSON.stringify({ segments: [text] }),
      schema: Output,
      temperature: 0.2,
      maxTokens: Math.min(4000, Math.ceil(text.length * 1.5) + 200),
      timeoutMs: 120000,
    })
    translated = response.data.t.length === 1 ? response.data.t[0].trim() : null
    origin = 'model'
    receiptId = response.receiptId
  }
  if (!translated) return { stored: false }
  store.transaction(() => {
    store.run(
      'INSERT INTO quote_translations VALUES (?,?,?,?,?) ON CONFLICT(tweet_id) DO UPDATE SET text_hash=excluded.text_hash,text_zh=excluded.text_zh,origin=excluded.origin,created_at=excluded.created_at',
      id,
      hash,
      translated,
      origin,
      store.now(),
    )
    if (receiptId) store.completeReceipt(receiptId)
    store.changed()
  })
  return { stored: true }
}
