/** A group's workflow parameters. This client does not run workflows: it only keeps what the website stored. */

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
