// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { beijingDate, beijingTime } from '../../contracts/time.js'
import { collapseWhitespace, truncate } from '../lib/text.js'
import { current } from '../runtime.js'
function withXArticle(xPost, article) {
  if (!xPost || !article?.text) return xPost
  const parts = [
    String(xPost.text ?? '').trim(),
    article.title ? `【X 长文】${article.title}` : '【X 长文】',
    article.text,
  ]
  return { ...xPost, text: parts.filter(Boolean).join('\n\n') }
}
const KIND_LABEL = {
  rss: 'RSS',
  web_list: '网页',
  json_list: '网页接口',
  x_search: 'X 帖子',
  mp_account: '微信公众号',
  external: '外部上报',
}
function buildMaterial(a) {
  const lines = []
  lines.push('<source>')
  lines.push(`名称：${a.source.name}`)
  lines.push(
    `类型：${KIND_LABEL[a.source.kind] ?? a.source.kind}；分级：${a.source.tier}；一手来源：${a.source.firstParty ? '是' : '否'}`,
  )
  lines.push('</source>')
  lines.push('<material>')
  if (a.publishedAt)
    lines.push(`发布时间：${beijingDate(a.publishedAt)} ${beijingTime(a.publishedAt)}（北京时间）`)
  if (a.author) lines.push(`作者：${a.author}`)
  if (a.xPost) {
    lines.push(`作者：${a.xPost.authorName ?? ''} (@${a.xPost.handle ?? ''})`)
    lines.push(`帖子：
${truncate(String(a.xPost.text ?? a.title), 4e3)}`)
    if (a.xPost.quoted?.text)
      lines.push(`引用的帖子（@${a.xPost.quoted.handle ?? ''}）：
${truncate(String(a.xPost.quoted.text), 2e3)}`)
    if (a.translationZh)
      lines.push(`帖子中文译文：
${truncate(a.translationZh, 4e3)}`)
  } else {
    lines.push(`标题：${collapseWhitespace(a.title)}`)
    const body = a.bodyText ?? a.excerpt ?? ''
    lines.push(
      body
        ? `正文：
${truncate(body, 7e3)}`
        : '正文：（无）',
    )
    if (a.translationZh && !a.bodyText)
      lines.push(`正文中文译文：
${truncate(a.translationZh, 5e3)}`)
  }
  lines.push(`原文链接：${a.url}`)
  lines.push('</material>')
  return lines.join('\n')
}
async function firstImagePart(a) {
  return current().model.firstImage(a)
}
export { buildMaterial, firstImagePart, withXArticle }
