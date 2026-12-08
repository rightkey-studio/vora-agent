// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
import { credential } from '../config.js'
import { guardedFetch } from '../lib/http-fetch.js'
import { collapseWhitespace, stripTags } from '../lib/text.js'
import { FetchError } from './types.js'
function getPath(obj, path) {
  if (!path) return obj
  let cur = obj
  for (const seg of path.split('.')) {
    if (cur === null || cur === void 0) return void 0
    if (Array.isArray(cur) && /^\d+$/.test(seg)) cur = cur[Number(seg)]
    else if (typeof cur === 'object') cur = cur[seg]
    else return void 0
  }
  return cur
}
function firstString(obj, paths) {
  for (const p of paths ?? []) {
    const v = getPath(obj, p)
    if (typeof v === 'string' && v.trim()) return v.trim()
    if (typeof v === 'number') return String(v)
  }
  return null
}
function renderTemplate(template, item) {
  let missing = false
  const out = template.replace(/\{(raw:)?([^}]+)\}/g, (_m, raw, path) => {
    const v = getPath(item, path)
    if (v === void 0 || v === null || v === '') {
      missing = true
      return ''
    }
    return raw ? String(v) : encodeURIComponent(String(v)).replace(/%2F/g, '/')
  })
  return missing ? null : out
}
function toDate(v, unit) {
  if (v === null || v === void 0 || v === '') return null
  if (unit === 'epoch_ms') return new Date(Number(v))
  if (unit === 'epoch_s') return new Date(Number(v) * 1e3)
  if (unit === 'yyyymmdd') {
    const m = /^(\d{4})(\d{2})(\d{2})$/.exec(String(v).trim())
    const d = m ? /* @__PURE__ */ new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`) : null
    return d && Number.isFinite(d.getTime()) && d.toISOString().startsWith(`${m[1]}-${m[2]}-${m[3]}`)
      ? d
      : null
  }
  const t = Date.parse(String(v))
  return Number.isFinite(t) ? new Date(t) : null
}
function findKey(obj, key, depth = 0) {
  if (depth > 12 || obj === null || typeof obj !== 'object') return void 0
  if (!Array.isArray(obj) && key in obj) {
    const v = obj[key]
    if (Array.isArray(v)) return v
  }
  for (const v of Object.values(obj)) {
    const found = findKey(v, key, depth + 1)
    if (found !== void 0) return found
  }
  return void 0
}
function embeddedJson(html, source) {
  const mode = source.config.mode
  if (mode === 'html_window_var') {
    const name = String(source.config.windowVar)
    const re = new RegExp(`(?:window\\.)?${name.replace(/[$]/g, '\\$')}\\s*=\\s*`)
    const m = re.exec(html)
    if (!m) throw new FetchError(`window.${name} not found`)
    const start = m.index + m[0].length
    let depth = 0,
      inStr = null,
      esc = false
    for (let i = start; i < html.length; i++) {
      const ch = html[i]
      if (inStr) {
        if (esc) esc = false
        else if (ch === '\\') esc = true
        else if (ch === inStr) inStr = null
        continue
      }
      if (ch === '"' || ch === "'") inStr = ch
      else if (ch === '{' || ch === '[') depth++
      else if (ch === '}' || ch === ']') {
        depth--
        if (depth === 0) return JSON.parse(html.slice(start, i + 1))
      }
    }
    throw new FetchError(`window.${name} not terminated`)
  }
  const key = String(source.config.jsonKey)
  for (const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)) {
    const body = m[1].trim()
    if (!body.includes(`"${key}"`) && !body.includes(`\\"${key}\\"`)) continue
    const candidates = [body, body.replace(/^[^{[]*/, '').replace(/;?\s*$/, '')]
    for (const c of candidates) {
      try {
        const parsed = JSON.parse(c)
        const found = findKey(parsed, key)
        if (found) return { [key]: found }
      } catch {}
    }
    const flight = /"((?:[^"\\]|\\.)*)"\]\)\s*$/.exec(body)
    if (flight) {
      try {
        const decoded = JSON.parse(`"${flight[1]}"`)
        const idx = decoded.indexOf(`"${key}"`)
        if (idx >= 0) {
          const objStart = decoded.lastIndexOf('{', idx)
          const parsed = JSON.parse(decoded.slice(objStart, decoded.indexOf(']', idx) + 1) + '}')
          const found = findKey(parsed, key)
          if (found) return { [key]: found }
        }
      } catch {}
    }
  }
  throw new FetchError(`embedded key ${key} not found`)
}
async function fetchJsonList(source) {
  const c = source.config
  const url = String(c.url ?? '')
  const headers = { accept: 'application/json, text/html;q=0.9', ...(c.headers ?? {}) }
  if (/^https:\/\/api\.github\.com\//.test(url)) {
    const token = credential('collectors', 'GITHUB_TOKEN')
    if (token) headers.authorization = `Bearer ${token}`
  }
  const res = await guardedFetch(url, {
    method: c.method ?? 'GET',
    headers: c.bodyJson ? { ...headers, 'content-type': 'application/json' } : headers,
    body: c.bodyJson ? JSON.stringify(c.bodyJson) : void 0,
    timeoutMs: 25e3,
  })
  if (res.status !== 200) throw new FetchError(`HTTP ${res.status}`, res.status)
  let data
  if (c.mode === 'html_json_key' || c.mode === 'html_window_var') data = embeddedJson(res.text(), source)
  else {
    try {
      data = JSON.parse(res.text())
    } catch {
      throw new FetchError('response is not JSON')
    }
  }
  let items = c.itemsPath ? getPath(data, c.itemsPath) : c.jsonKey ? getPath(data, c.jsonKey) : data
  if (c.itemsObjectValues && items && typeof items === 'object' && !Array.isArray(items))
    items = Object.values(items)
  if (!Array.isArray(items)) throw new FetchError('items path did not resolve to an array')
  const out = []
  for (const item of items) {
    if (c.requireBoolean && getPath(item, c.requireBoolean.path) !== c.requireBoolean.equals) continue
    if (c.minNumeric && !(Number(getPath(item, c.minNumeric.path)) >= Number(c.minNumeric.min))) continue
    const title = firstString(item, c.titlePaths)
    const url2 =
      (c.urlTemplate && renderTemplate(c.urlTemplate, item)) ||
      (c.urlTemplateFallback && renderTemplate(c.urlTemplateFallback, item))
    if (!title || !url2) continue
    const externalId = c.externalIdPath ? getPath(item, c.externalIdPath) : null
    const summary = firstString(item, c.summaryPaths)
    const raw = item && typeof item === 'object' ? { ...item } : { value: item }
    for (const k of c.rawDropKeys ?? []) delete raw[k]
    const summaryIsBody = c.summaryIsBody === true && !!summary
    out.push({
      url: url2,
      title: collapseWhitespace(stripTags(title)),
      author: firstString(item, c.authorPaths),
      publishedAt: toDate(getPath(item, c.publishedAtPath), c.publishedAtUnit),
      excerpt: summary ? collapseWhitespace(stripTags(summary)).slice(0, 2e3) : null,
      bodyText: summaryIsBody ? stripTags(summary) : null,
      bodyStatus: summaryIsBody ? 'ok' : 'pending',
      raw: { externalId: externalId ?? null },
    })
  }
  if (items.length > 0 && out.length === 0 && !c.requireBoolean && !c.minNumeric)
    throw new FetchError('no items mapped (check title/url paths)')
  return out
}
export { fetchJsonList, getPath, renderTemplate }
