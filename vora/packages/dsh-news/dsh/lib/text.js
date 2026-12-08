// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
function collapseWhitespace(s) {
  return s.replace(/\s+/g, ' ').trim()
}
function truncate(s, max, ellipsis = '…') {
  const chars = [...s]
  if (chars.length <= max) return s
  return (
    chars
      .slice(0, Math.max(0, max - ellipsis.length))
      .join('')
      .trimEnd() + ellipsis
  )
}
function stripTags(html) {
  return collapseWhitespace(
    html
      .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|blockquote|pre|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'"),
  )
}
function escapeXml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
}
function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
function cjkRatio(s) {
  const letters = s.match(/[\p{L}]/gu) ?? []
  if (letters.length === 0) return 0
  const cjk = s.match(/[㐀-鿿豈-﫿]/g) ?? []
  return cjk.length / letters.length
}
function guessLanguage(s) {
  const ratio = cjkRatio(s)
  if (ratio > 0.3) return 'zh'
  if (/[a-z]/i.test(s)) return 'en'
  return 'other'
}
export { cjkRatio, collapseWhitespace, escapeHtml, escapeXml, guessLanguage, stripTags, truncate }
