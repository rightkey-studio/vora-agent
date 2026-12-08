// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { IDENTITY_CONTEXT_ALIASES, IDENTITY_LEXICON, PUBLISHER_DOMAINS } from '../../industry/taxonomy.js'
import { onlyXArticleLink } from '../sources/x.js'
import { promptText } from './prompts.js'
const PREFILTER_SYSTEM = () => promptText('prefilter')
const UNDERSTAND_SYSTEM = () => promptText('understand')
const MAX_BODY_CHARS = 6e4
const capBody = (s) => (s.length > MAX_BODY_CHARS ? s.slice(0, MAX_BODY_CHARS) : s)
function clampText(s, maxChars) {
  const codepoints = Array.from(s)
  return codepoints.length <= maxChars ? s : codepoints.slice(0, maxChars).join('') + '…'
}
function looksZh(s) {
  if (!/[一-鿿]/.test(s)) return false
  if (/[぀-ヿ]/.test(s)) return false
  if (/[가-힯]/.test(s)) return false
  return true
}
function isShortTweet(text) {
  if (!text) return false
  const cjk = (text.match(/[一-鿿]/g) || []).length
  return text.length < (cjk > text.length * 0.3 ? 100 : 500)
}
function cleanArticleTextForLLM(s) {
  if (!s) return ''
  return s
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
function chineseDensity(s) {
  const chinese = (s.match(/[一-鿿]/g) ?? []).length
  const total = s.replace(/\s+/g, '').length
  return total === 0 ? 0 : chinese / total
}
const stripNoise = (s) =>
  s
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/@[A-Za-z0-9_]+/g, ' ')
    .replace(/#[A-Za-z0-9_]+/g, ' ')
function needsShortTweetTranslation(text) {
  const clean = stripNoise(text)
  if (!looksZh(clean)) return true
  if (chineseDensity(clean) < 0.65) return true
  const englishRuns = clean.match(/[A-Za-z][A-Za-z0-9+.#/-]*(?:\s+[A-Za-z][A-Za-z0-9+.#/-]*)+/g) ?? []
  return englishRuns.some((run) => run.replace(/\s+/g, '').length >= 10)
}
const unfetchedXArticle = (a) =>
  !!a.xPost && a.bodyStatus !== 'ok' && onlyXArticleLink(String(a.xPost.text ?? ''))
function materialQuality(a) {
  if (a.xPost) return '完整正文（来自 RSS / API 自带的 content 字段）'
  if (a.bodyText)
    return a.source.fetchesBody
      ? '完整正文（抓自原始网页）'
      : '完整正文（来自 RSS / API 自带的 content 字段）'
  if (a.excerpt) return '仅摘要（feed 未提供完整正文）'
  if (a.bodyStatus === 'unconfirmed') return '抓取失败，仅标题可用'
  return '无有效文本'
}
function renderContext(a, opts = {}) {
  const lines = []
  lines.push(`【来源】${a.source.name}（${a.source.kind}，tier=${a.source.tier || '未分级'}）`)
  if (a.source.tags?.length) lines.push(`【来源标签】${a.source.tags.join(', ')}`)
  const name = a.xPost?.authorName || a.author
  const handle = a.xPost?.handle
  if (name || handle)
    lines.push(`【作者】${[name, handle ? `@${handle}` : null].filter(Boolean).join(' · ')}`)
  if (a.publishedAt) lines.push(`【发布时间】${a.publishedAt.toISOString()}`)
  const media = a.xPost?.media ?? a.media ?? []
  const images = media.filter((m) => m.kind === 'image').length
  const videos = media.filter((m) => m.kind === 'video').length
  const mediaParts = [
    images ? `${images} 张图` : null,
    videos ? `${videos} 个视频` : null,
    unfetchedXArticle(a) ? '含 X 长文链接（正文未抓到）' : null,
  ].filter(Boolean)
  if (mediaParts.length) lines.push(`【媒体】${mediaParts.join(' · ')}`)
  lines.push(`【原文链接】${a.url}`)
  lines.push(`【标题】${a.title}`)
  const quoted = a.xPost?.quoted?.text ? a.xPost.quoted : null
  if (quoted) {
    const label = quoted.handle ? `@${quoted.handle}` : '原推'
    if (opts.annotateQuoted) {
      lines.push(`【引用 ${label}】（以下是作者转发/引用的**他人**内容，不是作者本人的产出）`)
      lines.push(String(quoted.text))
    } else {
      lines.push(`【引用 ${label}】${quoted.text}`)
    }
  }
  lines.push('')
  lines.push(opts.annotateQuoted && quoted ? '【正文（作者自己的内容）】' : '【正文】')
  lines.push(capBody(a.xPost ? String(a.xPost.text ?? a.title) : (a.bodyText ?? a.excerpt ?? '(无正文)')))
  lines.push('')
  lines.push(`【材料质量】${materialQuality(a)}`)
  return lines.join('\n')
}
const prefilterUser = (a) => JSON.stringify(renderContext(a))
function missingEvidence(a) {
  return (
    !a.bodyText?.trim() &&
    !a.excerpt?.trim() &&
    !String(a.xPost?.text ?? '').trim() &&
    !String(a.xPost?.quoted?.text ?? '').trim()
  )
}
const understandUser = (a) =>
  ['请按系统规则理解以下单篇材料，一次返回全部六个字段。', renderContext(a, { annotateQuoted: true })].join(
    '\n\n',
  )
const lexiconName = (id) => IDENTITY_LEXICON.find((e) => e.id === id)?.name ?? null
function matchEntityIds(texts) {
  const list = texts.filter((t) => typeof t === 'string' && t.trim().length > 0)
  return IDENTITY_LEXICON.filter((e) => e.patterns.some((p) => list.some((t) => p.test(t)))).map((e) => e.id)
}
const surfaceVariants = (texts) => {
  const exact = texts.filter((t) => typeof t === 'string' && t.trim().length > 0)
  return [...exact, ...exact.map((t) => t.replace(/\b(gpt|glm)\s+(?=[o\d])/gi, '$1-'))]
}
function publisherEntityId(url) {
  let host
  try {
    host = new URL(url ?? '').hostname.toLowerCase()
  } catch {
    return null
  }
  return (
    PUBLISHER_DOMAINS.find((e) => e.domains.some((d) => host === d || host.endsWith(`.${d}`)))?.entityId ??
    null
  )
}
function translateInputOf(a) {
  const isX = a.source.kind === 'x_search' || !!a.xPost
  const mainText = isX ? String(a.xPost?.text ?? a.title) : void 0
  return {
    title: a.title,
    text: isX ? (mainText ?? '') : (a.bodyText ?? a.excerpt ?? ''),
    sourceKind: isX ? 'x_search' : a.source.kind,
    sourceName: a.source.name,
    documentUrl: a.url,
    sourceOwnerEntityId: a.source.ownerEntityId ?? null,
    mainText,
    quotedText: a.xPost?.quoted?.text ? String(a.xPost.quoted.text) : void 0,
    quotedAuthor: a.xPost?.quoted?.handle ? String(a.xPost.quoted.handle) : void 0,
    publishedAt: a.publishedAt ?? void 0,
  }
}
function identityContext(input) {
  const publisher = publisherEntityId(input.documentUrl)
  const owner =
    input.sourceOwnerEntityId && lexiconName(input.sourceOwnerEntityId) ? input.sourceOwnerEntityId : null
  const texts = [input.title, input.text, input.mainText, input.quotedText, input.sourceName]
  const allowed = new Set(matchEntityIds(surfaceVariants(texts)))
  const joined = texts.filter(Boolean).join('\n')
  for (const alias of IDENTITY_CONTEXT_ALIASES) if (alias.pattern.test(joined)) allowed.add(alias.entityId)
  if (publisher) allowed.add(publisher)
  if (owner) allowed.add(owner)
  return { allowed: [...allowed].sort(), publisher, owner }
}
function identityPrompt(input) {
  const ctx = identityContext(input)
  const facts = []
  if (ctx.publisher) facts.push(`文档发布域主体=${lexiconName(ctx.publisher) ?? ctx.publisher}`)
  if (ctx.owner) facts.push(`来源账号主体=${lexiconName(ctx.owner) ?? ctx.owner}`)
  return promptText('identity-context', {
    facts: facts.length > 0 ? facts.join('；') : '未识别到明确发布主体',
  })
}
function enforceIdentity(input, copy) {
  const allowed = new Set(identityContext(input).allowed)
  const unsupportedTitleEntityIds = matchEntityIds([copy.titleZh]).filter((id) => !allowed.has(id))
  const unsupportedSummaryEntityIds = matchEntityIds([copy.summaryZh]).filter((id) => !allowed.has(id))
  return {
    titleZh: unsupportedTitleEntityIds.length ? (looksZh(input.title) ? input.title : '') : copy.titleZh,
    summaryZh: unsupportedSummaryEntityIds.length ? '' : copy.summaryZh,
    identityGuard: {
      outcome: unsupportedTitleEntityIds.length || unsupportedSummaryEntityIds.length ? 'fallback' : 'pass',
      unsupportedTitleEntityIds,
      unsupportedSummaryEntityIds,
    },
  }
}
function compactAnswerFirstSummary(summary, maxChars = 190) {
  const text = summary.trim().replace(/\s*\n+\s*/g, ' ')
  if (text.length <= maxChars) return text
  const sentences = text.match(/[^。！？!?]+[。！？!?]?/gu) ?? [text]
  let result = ''
  for (const sentence of sentences) {
    if ((result + sentence).length > maxChars) break
    result += sentence
    if (result.length >= 80) break
  }
  if (result.length >= 50) return result.trim()
  const clauses = text.match(/[^，；：、,;:]+[，；：、,;:]?/gu) ?? [text]
  result = ''
  for (const clause of clauses) {
    if ((result + clause).length + 1 > maxChars) break
    result += clause
    if (result.length >= 80) break
  }
  return result.length >= 50 ? `${result.replace(/[，；：、,;:]$/u, '')}。` : text
}
function answerFirstSummaryLengthOk(summary, input) {
  const trimmed = summary.trim()
  const sourceLength = (
    input.sourceKind === 'x_search' ? input.text : cleanArticleTextForLLM(input.text)
  ).trim().length
  const sentences = trimmed
    .split(/[。！？!?]+/u)
    .map((p) => p.trim())
    .filter(Boolean).length
  const rich = sourceLength >= 500
  return (
    trimmed.length <= 200 && trimmed.length >= (rich ? 80 : 50) && sentences <= 3 && (!rich || sentences >= 2)
  )
}
const isShortTweetInput = (input) =>
  input.sourceKind === 'x_search' && isShortTweet(input.mainText || input.title)
function finalizeCopy(input, copy) {
  let summaryZh = copy.summaryZh
  if (!isShortTweetInput(input) && summaryZh && !answerFirstSummaryLengthOk(summaryZh, input))
    summaryZh = compactAnswerFirstSummary(summaryZh)
  return enforceIdentity(input, { titleZh: copy.titleZh, summaryZh })
}
const sourceName = (name) => name?.trim() || '（未注明）'
function anchorDate(d) {
  if (!d || Number.isNaN(d.getTime())) return '未注明'
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}
function buildArticlePrompt(input) {
  return promptText('summarize-article', {
    publishedDate: anchorDate(input.publishedAt),
    today: anchorDate(/* @__PURE__ */ new Date()),
    sourceName: sourceName(input.sourceName),
    identity: identityPrompt(input),
    title: input.title,
    body: input.text
      ? clampText(cleanArticleTextForLLM(input.text), 6e3)
      : promptText('summarize-article-empty'),
  })
}
function quotedBlock(input, name) {
  if (!input.quotedText) return ''
  return `

${promptText(name, { quotedLabel: input.quotedAuthor ? `@${input.quotedAuthor}` : '引用推文', quotedText: clampText(input.quotedText, 1500) })}`
}
function buildShortTweetPrompt(input) {
  const post = clampText(input.mainText || input.text || input.title, 4e3)
  return (
    promptText('summarize-short-post', {
      sourceName: sourceName(input.sourceName),
      identity: identityPrompt(input),
      post,
    }) + quotedBlock(input, 'summarize-short-post-quoted')
  )
}
function buildLongTweetPrompt(input) {
  const post = clampText(input.mainText || input.text || input.title, 4e3)
  return (
    promptText('summarize-long-post', {
      sourceName: sourceName(input.sourceName),
      identity: identityPrompt(input),
      post,
    }) + quotedBlock(input, 'summarize-long-post-quoted')
  )
}
const ECHO_LINE = /^(来源[:：]|【已核验身份上下文】|这些事实只用于防止|原始标题[:：]|【时间锚点】)/
function stripEcho(text) {
  const lines = text.split('\n')
  while (
    lines.length &&
    (lines[lines.length - 1].trim() === '' || ECHO_LINE.test(lines[lines.length - 1].trim()))
  )
    lines.pop()
  return lines.join('\n').trim()
}
function parseTranslateOutput(text) {
  let titleZh = ''
  let summaryZh = ''
  let bodyZh = ''
  let titleLine = -1
  let summaryLine = -1
  let bodyLine = -1
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i += 1) {
    const t = lines[i].trim()
    const title = t.match(/^title_zh\s*[:：]\s*(.*)$/)
    if (title) {
      titleZh = title[1].trim()
      titleLine = i
      continue
    }
    const summary = t.match(/^summary_zh\s*[:：]\s*(.*)$/)
    if (summary) {
      summaryZh = summary[1].trim()
      summaryLine = i
      continue
    }
    const body = t.match(/^body_zh\s*[:：]\s*(.*)$/)
    if (body) {
      bodyZh = body[1].trim()
      bodyLine = i
      continue
    }
  }
  if (titleZh && !summaryZh && bodyLine < 0 && titleLine >= 0) {
    const rest = lines
      .slice(titleLine + 1)
      .map((l) => l.trim())
      .filter(Boolean)
    if (rest.length) summaryZh = rest.join('\n')
  }
  if (summaryLine >= 0) {
    const more = []
    for (let i = summaryLine + 1; i < lines.length; i += 1) {
      const t = lines[i].trim()
      if (!t) continue
      if (/^(title_zh|summary_zh|body_zh)\s*[:：]/.test(t)) break
      more.push(t)
    }
    const parts = [summaryZh, ...more].filter(Boolean)
    if (parts.length) summaryZh = parts.join('\n')
  }
  if (bodyLine >= 0) {
    const more = []
    for (let i = bodyLine + 1; i < lines.length; i += 1) {
      if (/^(title_zh|summary_zh|body_zh)\s*[:：]/.test(lines[i].trim())) break
      more.push(lines[i])
    }
    while (more.length && more[more.length - 1].trim() === '') more.pop()
    const parts = bodyZh ? [bodyZh, ...more] : more
    if (parts.length) bodyZh = parts.join('\n')
  }
  if (!titleZh && !summaryZh && !bodyZh) {
    const rest = text.trim().split(/\r?\n/).filter(Boolean)
    if (rest.length >= 2) {
      titleZh = rest[0].trim()
      summaryZh = rest.slice(1).join('\n').trim()
    } else if (rest.length === 1) {
      titleZh = rest[0].trim()
    }
  }
  return { titleZh, summaryZh: stripEcho(summaryZh), bodyZh: stripEcho(bodyZh) }
}
export {
  MAX_BODY_CHARS,
  PREFILTER_SYSTEM,
  UNDERSTAND_SYSTEM,
  buildArticlePrompt,
  buildLongTweetPrompt,
  buildShortTweetPrompt,
  clampText,
  cleanArticleTextForLLM,
  compactAnswerFirstSummary,
  enforceIdentity,
  finalizeCopy,
  isShortTweet,
  isShortTweetInput,
  looksZh,
  matchEntityIds,
  missingEvidence,
  needsShortTweetTranslation,
  parseTranslateOutput,
  prefilterUser,
  renderContext,
  stripEcho,
  translateInputOf,
  understandUser,
}
