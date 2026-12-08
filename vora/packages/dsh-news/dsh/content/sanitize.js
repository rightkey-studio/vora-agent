// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import * as cheerio from 'cheerio'
import sanitizeHtml from 'sanitize-html'
const ALLOWED_TAGS = [
  'p',
  'br',
  'hr',
  'h2',
  'h3',
  'h4',
  'h5',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'caption',
  'a',
  'img',
  'figure',
  'figcaption',
  'strong',
  'em',
  'b',
  'i',
  'u',
  's',
  'del',
  'sup',
  'sub',
  'mark',
  'span',
  'dl',
  'dt',
  'dd',
  'picture',
  'video',
]
const PROMO_CLASS = /(?:^|[-_])promo(?:$|[-_])/i
function dropPromotions(html) {
  if (!/promo/i.test(html)) return html
  const $ = cheerio.load(html, null, false)
  $('[class]')
    .filter((_, el) => ($(el).attr('class') ?? '').split(/\s+/).some((c) => PROMO_CLASS.test(c)))
    .remove()
  return $.html()
}
const DROP_WHOLE = [
  'script',
  'style',
  'noscript',
  'textarea',
  'option',
  'iframe',
  'object',
  'embed',
  'applet',
  'form',
  'input',
  'select',
  'button',
  'label',
  'fieldset',
  'legend',
  'svg',
  'link',
  'meta',
  'base',
  'title',
  'head',
  'template',
  'audio',
  'map',
  'area',
  'frame',
  'frameset',
  'track',
  'source',
  'param',
  // MathML is unwrapped to its text; its LaTeX source and embedded markup are not text.
  'annotation',
  'annotation-xml',
  'mglyph',
]
function sanitizeBody(html, baseUrl) {
  const cleaned = sanitizeHtml(dropPromotions(html), {
    allowedTags: ALLOWED_TAGS,
    nonTextTags: DROP_WHOLE,
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height', 'title'],
      video: ['src', 'poster', 'width', 'height'],
      code: ['class'],
      pre: ['class'],
      th: ['colspan', 'rowspan', 'align'],
      td: ['colspan', 'rowspan', 'align'],
      span: [],
    },
    allowedClasses: { code: [/^language-[\w-]+$/], pre: [/^language-[\w-]+$/] },
    allowedSchemes: ['http', 'https'],
    allowedSchemesByTag: { img: ['http', 'https', 'data'] },
    allowProtocolRelative: true,
    transformTags: {
      h1: 'h2',
      h6: 'h5',
      div: (tagName, attribs) => ({ tagName: 'p', attribs }),
      section: 'p',
      article: 'p',
      a: (tagName, attribs) => ({
        tagName,
        attribs: {
          ...attribs,
          target: '_blank',
          rel: 'noreferrer noopener',
          ...(attribs.href ? { href: resolveUrl(attribs.href, baseUrl) } : {}),
        },
      }),
      img: (tagName, attribs) => {
        const src = unwrapProxyUrl(attribs['data-src'] || attribs['data-original'] || attribs.src || '')
        return { tagName, attribs: { ...attribs, src: resolveUrl(src, baseUrl) } }
      },
      video: (tagName, attribs) => ({
        tagName,
        attribs: {
          ...attribs,
          ...(attribs.poster ? { poster: resolveUrl(unwrapProxyUrl(attribs.poster), baseUrl) } : {}),
        },
      }),
    },
    // Empty paragraphs go in normalizeBlocks, which sees nested images: a frame only knows its direct
    // children, and a paragraph holding a linked chart (<p><a><img></a></p>) looked empty here.
    exclusiveFilter: (frame) =>
      (frame.tag === 'img' && !frame.attribs.src) ||
      (frame.tag === 'a' && !frame.text.trim() && !frame.mediaChildren?.length),
  })
  return normalizeBlocks(cleaned)
}
const BLOCK_TAGS = /* @__PURE__ */ new Set([
  'p',
  'h2',
  'h3',
  'h4',
  'h5',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'table',
  'figure',
  'hr',
  'dl',
  'picture',
  'video',
])
function normalizeBlocks(html) {
  const $ = cheerio.load(html, null, false)
  $('p').each((_, el) => {
    const p = $(el)
    if (!p.text().trim() && !p.find('img, video, picture').length) p.remove()
  })
  const out = []
  let run = []
  let meaningful = false
  const flush = () => {
    if (meaningful) out.push(`<p>${run.join('').trim()}</p>`)
    run = []
    meaningful = false
  }
  for (const node of $.root().contents().toArray()) {
    if (node.type === 'tag' && BLOCK_TAGS.has(node.name)) {
      flush()
      out.push($.html(node))
    } else if (node.type === 'text' || node.type === 'tag') {
      run.push($.html(node))
      if (
        $(node).text().trim() ||
        (node.type === 'tag' && $(node).is('img, a:has(img), br') && node.name !== 'br')
      )
        meaningful = true
    }
  }
  flush()
  return out.join('').trim()
}
const TRAILING_CHROME = [
  /^topics$/i,
  /^tags?$/i,
  /^latest in [\p{L}\s&-]{1,30}$/iu,
  /^latest (?:news|stories)$/i,
  /^most (?:popular|read)$/i,
  /^related (?:articles|posts|stories|content|reading|coverage)$/i,
  /^more (?:stories|articles|news)$/i,
  /^(?:keep reading|read next|up next)$/i,
  /^(?:you (?:might|may) also like|recommended(?: for you)?)$/i,
  /^(?:subscribe|sign up)\b.{0,80}$/i,
  /^share (?:this|on)\b.{0,40}$/i,
  /^follow us\b.{0,40}$/i,
  /^advertisement$/i,
]
function trimTrailingChrome(html) {
  const $ = cheerio.load(html, null, false)
  let blocks = $.root().children().toArray()
  let removed = false
  while (blocks.length > 1) {
    const last = $(blocks[blocks.length - 1])
    const text = collapse(last.text())
    if (
      last.find('img, video, picture').length ||
      /[.。!！?？:：]$/.test(text) ||
      !TRAILING_CHROME.some((re) => re.test(text))
    )
      break
    last.remove()
    blocks = blocks.slice(0, -1)
    removed = true
  }
  return removed ? $.html() : html
}
const collapse = (s) => s.replace(/\s+/g, ' ').trim()
const OWN_PROXY = /^(?:https?:\/\/[^/?#]+)?\/api\/img-proxy\?/i
function unwrapProxyUrl(src) {
  const s = src.trim()
  if (!OWN_PROXY.test(s)) return src
  const u = new URLSearchParams(s.slice(s.indexOf('?') + 1).replace(/&amp;/g, '&')).get('u')
  return u && /^https?:\/\//i.test(u) ? u : src
}
function unwrapProxiedImages(html) {
  return html.replace(/<(?:img|video)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi, (tag) =>
    tag.replace(/(\s(?:src|poster)=")([^"]*)(")/gi, (match, pre, value, post) => {
      const url = value.replace(/&amp;/g, '&')
      const unwrapped = unwrapProxyUrl(url)
      return unwrapped === url
        ? match
        : `${pre}${unwrapped.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}${post}`
    }),
  )
}
function resolveUrl(href, base) {
  if (!href) return href
  try {
    return new URL(href, base).toString()
  } catch {
    return href
  }
}
function textToHtml(text) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return text
    .split(/\n{2,}/)
    .map((para) => para.trim())
    .filter(Boolean)
    .map((para) => `<p>${esc(para).replace(/\n/g, '<br>')}</p>`)
    .join('')
}
export { normalizeBlocks, sanitizeBody, textToHtml, trimTrailingChrome, unwrapProxiedImages, unwrapProxyUrl }
