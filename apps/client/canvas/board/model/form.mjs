/** A group's workflow parameters. This client runs no workflow: it keeps what the website stored, and fills a prompt that names one. */

export const MAX_PARAMS = 50, MAX_VALUES = 20, TITLE_MAX = 40, HINT_MAX = 200, TEXT_MAX = 2000, SOURCE_TEXT_MAX = 20000

// ——— Stored shapes ———

const clip = (text, max) => typeof text === 'string' ? [...text].slice(0, max).join('') : ''
export const APP_TITLE_MAX = 20, APP_HINT_MAX = 60
export const APP_STATES = ['required', 'optional', 'locked']
// The app's settings as stored: only entries that say something (optional with no words is the default).
export function appOut(app) {
  const out = {}
  for (const [key, entry] of Object.entries(app || {})) {
    if (!key || !entry) continue
    const kept = { state: APP_STATES.includes(entry.state) ? entry.state : 'optional' }
    if (entry.title?.trim()) kept.title = clip(entry.title.trim(), APP_TITLE_MAX)
    if (entry.hint?.trim()) kept.hint = clip(entry.hint.trim(), APP_HINT_MAX)
    if (kept.state !== 'optional' || kept.title || kept.hint) out[key] = kept
  }
  return Object.keys(out).length ? out : undefined
}
export function formOut(form) {
  const app = appOut(form?.app)
  if (!form?.params?.length && !form?.order?.length && !app) return undefined
  const params = (form.params || []).slice(0, MAX_PARAMS).map(param => {
    const out = { key: param.key, kind: param.kind, title: clip(param.title, TITLE_MAX) }
    if (param.hint) out.hint = clip(param.hint, HINT_MAX)
    if (param.kind === 'variable') {
      out.defaults = [clip(param.defaults?.[0] || '', TEXT_MAX)]
      if (param.max_len > 0) out.max_len = Math.min(TEXT_MAX, Math.round(param.max_len))
      return out
    }
    out.values = (param.values || []).slice(0, MAX_VALUES).map(value => ({ value: value.value, label: clip(value.label || value.value, TITLE_MAX), ...(param.kind === 'text' ? { text: clip(value.text || '', TEXT_MAX) } : {}) }))
    if (param.kind === 'param') { out.param = param.param; return out }
    if (param.multiple) out.multiple = true
    out.defaults = (param.defaults || []).filter(value => out.values.some(item => item.value === value))
    return out
  })
  return { params, order: [...new Set(form.order || [])], ...(app ? { app } : {}) }
}
export const bindOut = bind => { const kept = Object.entries(bind || {}).filter(([name, key]) => name && key); return kept.length ? Object.fromEntries(kept) : undefined }

// ——— Prompts: {{key}} in the stored text, { var: key } in the editor ———

const KEY_LIKE = /\{\{([vt][0-9]+)\}\}/g
// Stored text with its {{v1}} made editor blocks.
export function splitVars(text) {
  const out = []
  let last = 0
  for (const match of text.matchAll(KEY_LIKE)) {
    if (match.index > last) out.push(text.slice(last, match.index))
    out.push({ var: match[1] })
    last = match.index + match[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

// ——— Values: what a node run by hand reads ———

export const formOf = group => ({ params: group?.data?.form?.params || [], order: group?.data?.form?.order || [], ...(group?.data?.form?.app ? { app: group.data.form.app } : {}) })
export const groupOf = (nodes, node) => node?.parentId ? nodes.find(item => item.id === node.parentId && item.type === 'group') || null : null
const promptKind = kind => kind === 'variable' || kind === 'text'

// A param option's default: its first bound node's (canvas order) current value of the parameter.
export function paramDefault(nodes, groupId, param) {
  for (const node of nodes) {
    if (node.parentId !== groupId || node.type !== 'generate') continue
    if (node.data?.bind?.[param.param] === param.key) return node.data?.draft?.parameters?.[param.param] ?? ''
  }
  return ''
}
// The values a parameter takes by default.
export function defaultChoice(param, nodes, groupId) {
  if (param.kind === 'variable') return param.defaults?.[0] || ''
  if (param.kind === 'param') { const value = paramDefault(nodes, groupId, param); return value ? [value] : [] }
  return (param.defaults || []).filter(value => param.values?.some(item => item.value === value))
}
// What a variable or text option puts into a prompt for `chosen` (a variable's text; a text option's values).
export function promptText(param, chosen) {
  if (param.kind === 'variable') return String(chosen ?? '').trim()
  const picked = new Set(chosen || [])
  return (param.values || []).filter(value => picked.has(value.value)).map(value => (value.text || '').trim()).filter(Boolean).join('，')
}
// The texts of a group's prompt parameters at `choices` (key → chosen; missing keys take their defaults).
export function promptTexts(form, nodes, groupId, choices = {}) {
  const out = {}
  for (const param of form.params) if (promptKind(param.kind)) {
    const own = choices[param.key]
    const given = param.kind === 'variable' ? (String(own ?? '').trim() ? own : defaultChoice(param)) : own ?? defaultChoice(param, nodes, groupId)
    out[param.key] = promptText(param, given)
  }
  return out
}

// An editor prompt with its parameters put in, as the server fills a stored one: a block of a key the
// texts have becomes its words; any other {{…}} loses its braces (a case's replaceable words, a key the
// group does not define). Chips stay as they are.
const ANY_KEY = /\{\{([^{}]*)\}\}/g
export const fillText = (text, texts) => text.includes('{{') ? text.replace(ANY_KEY, (_, inner) => Object.hasOwn(texts, inner.trim()) ? texts[inner.trim()] : inner) : text
export function fillSegments(segments, texts) {
  const out = []
  const push = text => { if (!text) return; if (typeof out.at(-1) === 'string') out[out.length - 1] += text; else out.push(text) }
  for (const segment of segments || []) {
    if (typeof segment === 'string') push(fillText(segment, texts))
    else if (segment?.var) push(Object.hasOwn(texts, segment.var) ? texts[segment.var] : segment.var)
    else if (typeof segment?.slot === 'string') out.push({ ...segment, slot: fillText(segment.slot, texts) })
    else out.push(segment)
  }
  return out
}
