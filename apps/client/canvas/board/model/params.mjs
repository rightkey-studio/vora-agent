/** What a model's declaration says about its parameters: which are offered, at what they stand, and which go together. */
import { draftParameters, EDIT, GENERATE, resolveModel, unavailable, withoutLegacy } from './models.mjs'

// Set by Vora itself: results are read back as base64 and nothing streams.
const ADAPTER_OWNED = new Set(['model', 'prompt', 'response_format', 'stream', 'partial_images', 'image', 'mask'])
/** Every model is out for now. */
export const allUnavailable = models => models.length > 0 && models.every(unavailable)
export const modelLabel = (settings, name, output = 'image') => resolveModel(settings, name, output)?.display_name || name
// The input limits of an image model (micro-service docs/vora/model-offerings.md 成本估算): its
// operations declare the most reference pictures one request carries (`max_images` on the edit operation)
// and the most characters of its prompt (`prompt.max_chars`). They are what the server checks, set per
// model in the console inside what the upstream takes; a declaration without them falls back to the
// limits every model had before.
export const DEFAULT_PROMPT_CHARS = 20000
export function referenceLimit(settings, entry) {
  const declared = entry?.operations?.[EDIT]?.max_images
  return Number.isInteger(declared) && declared >= 0 ? declared : settings?.max_references || 4
}
export function promptLimit(op) {
  const declared = op?.prompt?.max_chars
  return Number.isInteger(declared) && declared > 0 ? declared : DEFAULT_PROMPT_CHARS
}
/** The operation an image model runs, with or without references. */
export const operationOf = (settings, model, hasImages) => resolveModel(settings, model)?.operations?.[hasImages ? EDIT : GENERATE] ?? null

// The parameters a user chooses, in declaration order: ignored and Vora-owned ones are never offered.
export function offeredParams(op) {
  if (!op?.parameters) return []
  const ignored = new Set(op.ignored || [])
  return Object.entries(op.parameters).filter(([name]) => !ignored.has(name) && !ADAPTER_OWNED.has(name)).map(([name, spec]) => ({ name, ...spec }))
}
export const defaultOf = spec => spec?.default === undefined || spec.default === null ? '' : String(spec.default)
// What a parameter is when unset: its declared default, or the one a `default_when` rule gives.
export function valueOf(op, params, name, seen) {
  return params?.[name] !== undefined && params[name] !== '' ? String(params[name]) : defaultFor(op, params, name, seen)
}
/*
 * default_when (Vora's own field on a parameter's declaration, micro-service generation-settings):
 * [{ when: { resolution: ['8K'] }, value: 'jpeg' }]. The first rule whose every condition holds — each other
 * parameter at its chosen value, else its own default; `n` read as 1 — gives the parameter's default while it
 * is unset, unless the other choices rule that value out (allowed_when: a transparent background keeps png).
 * No rule holding: the declared default. `seen` stops a rule that leans on itself.
 */
export function defaultFor(op, params, name, seen = new Set()) {
  const spec = op?.parameters?.[name]
  if (!spec) return ''
  if (seen.has(name) || !Array.isArray(spec.default_when)) return defaultOf(spec)
  const inner = new Set([...seen, name])
  for (const rule of spec.default_when) {
    if (rule?.value === undefined || rule.value === null || !rule.when) continue
    const holds = Object.entries(rule.when).every(([other, values]) => (values || []).map(String).includes(conditionValue(op, params, other, inner)))
    if (holds && valueAllowed(op, params, name, rule.value, inner)) return String(rule.value)
  }
  return defaultOf(spec)
}
// applies_when: a parameter takes effect only while each named parameter has one of the listed values.
export function applies(op, params, name) {
  const when = op?.parameters?.[name]?.applies_when
  return !when || Object.entries(when).every(([other, values]) => values.includes(valueOf(op, params, other)))
}

// allowed_when on an enum value (Nano Banana 3): the value is taken only while each named
// parameter's value — the one chosen, else its default — is one of those listed (8K only with n 1, jpeg
// only with an auto or opaque background). Vora sends N pictures as N requests of one each, so a
// condition on `n` is always read as 1.
const conditionValue = (op, params, name, seen) => name === 'n' ? '1' : valueOf(op, params, name, seen)
export function valueAllowed(op, params, name, value, seen) {
  const item = op?.parameters?.[name]?.values?.find(entry => String(entry.value) === String(value))
  const when = item?.allowed_when
  return !when || Object.entries(when).every(([other, values]) => (values || []).map(String).includes(conditionValue(op, params, other, seen)))
}
// The parameters with every chosen value the others no longer allow put back: to the default when that
// is allowed, else to the first value that is (a transparent background turns jpeg back into png).
export function fitAllowed(op, params = {}) {
  let out = params
  for (let pass = 0; pass < 4; pass += 1) {
    let changed = false
    for (const spec of offeredParams(op)) {
      if (spec.type !== 'enum' || !spec.values?.length || !applies(op, out, spec.name)) continue
      const value = valueOf(op, out, spec.name)
      if (!value || valueAllowed(op, out, spec.name, value)) continue
      const fallback = [defaultFor(op, out, spec.name), defaultOf(spec), ...spec.values.map(item => String(item.value))].find(item => item && valueAllowed(op, out, spec.name, item))
      if (fallback === undefined || fallback === value) continue
      out = { ...out, [spec.name]: fallback }
      changed = true
    }
    if (!changed) break
  }
  return out
}
// A choice made in an editor: the value set, and the others it rules out put back (fitAllowed). A parameter
// whose default the choice moves (default_when) follows it while it holds the default it had before the choice
// (1K → 8K turns png into jpeg and back); a value picked against the default stays (png chosen at 8K).
export function withChoice(op, params = {}, name, value) {
  const next = { ...params, [name]: value }
  for (const spec of offeredParams(op)) {
    if (spec.name === name || !Array.isArray(spec.default_when)) continue
    const held = params[spec.name]
    if (held === undefined || held === '') continue
    const before = standing(op, params, spec)
    if (String(held) === before && standing(op, next, spec) !== before) delete next[spec.name]
  }
  return fitAllowed(op, next)
}

// What a parameter stands at when the user has not chosen it: its default, or, for a choice without
// one, the first value withRequired preselects (a 1K Nano Banana 3 draft holds png that way, and
// switching it to 8K still moves it to jpeg).
function standing(op, params, spec) {
  const fallback = defaultFor(op, params, spec.name)
  if (fallback !== '' || spec.type !== 'enum' || !spec.values?.length) return fallback
  return String(spec.values[0].value)
}

const PIXELS = /^([1-9]\d*)x([1-9]\d*)$/i
// The value to send when the declaration takes it as is, through an alias or as a pixel size; else null.
export function accept(spec, raw) {
  const value = String(raw ?? '').trim()
  if (!spec || !value) return null
  if (spec.type === 'enum') {
    if (spec.values?.some(item => item.value === value)) return value
    const alias = spec.aliases?.[value] ?? spec.aliases?.[value.toLowerCase()]
    if (alias !== undefined) return alias
    return spec.pixel_sizes && PIXELS.test(value) ? value.toLowerCase() : null
  }
  if (spec.type === 'integer') {
    if (!/^-?\d+$/.test(value)) return null
    const n = Number(value)
    return (spec.min !== undefined && n < spec.min) || (spec.max !== undefined && n > spec.max) ? null : String(n)
  }
  if (spec.type === 'boolean') return ['true', 'false'].includes(value.toLowerCase()) ? value.toLowerCase() : null
  if (spec.type === 'string') return value.length <= 4000 ? value : null
  return null
}

function ratioOf(value) {
  const match = PIXELS.exec(value) || /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(value)
  if (!match) return null
  const [w, h] = [Number(match[1]), Number(match[2])]
  return w > 0 && h > 0 ? w / h : null
}
// Fits a stored value the declaration no longer lists, as the server does: a size moves to the
// closest listed aspect ratio, else to auto when listed; an integer is clamped; anything else
// becomes the default ('').
export function migrate(spec, raw) {
  const value = String(raw ?? '').trim()
  if (spec?.type === 'integer') {
    if (!/^-?\d+$/.test(value)) return ''
    return String(Math.min(spec.max ?? Infinity, Math.max(spec.min ?? -Infinity, Number(value))))
  }
  if (spec?.type === 'enum') {
    const ratio = ratioOf(value)
    if (ratio) {
      let best = '', distance = Infinity
      for (const item of spec.values || []) {
        const other = ratioOf(item.value)
        if (other && Math.abs(Math.log(ratio / other)) < distance) { best = item.value; distance = Math.abs(Math.log(ratio / other)) }
      }
      if (best) return best
    }
    if (spec.values?.some(item => item.value === 'auto')) return 'auto'
  }
  return ''
}

// Fits stored parameters to one operation. Values the user chose that it does not list are kept
// and named in `unsupported`, so the page asks for a new choice; values carried over from older
// fields migrate silently; parameters it does not declare drop.
// A choice the model lists without a default has to be made (the server refuses a request without
// it), so an unset one starts at the first listed value, shown and sent like a choice.
export function withRequired(op, params = {}) {
  const out = { ...params }
  for (const spec of offeredParams(op)) {
    if (spec.type !== 'enum' || defaultFor(op, out, spec.name) !== '' || !spec.values?.length) continue
    if (out[spec.name] !== undefined && out[spec.name] !== '') continue
    if (applies(op, out, spec.name)) out[spec.name] = String(spec.values[0].value)
  }
  return out
}
// Switching to another model: choices made for the old one that the new one declares but
// does not take are dropped, so it starts from its own defaults instead of asking to choose again
// (720P carried onto Magi 2, which takes 1080P only). Ones it does not declare are kept for later.
export function keepForModel(op, parameters = {}) {
  if (!op) return parameters
  const offered = new Map(offeredParams(op).map(spec => [spec.name, spec]))
  return Object.fromEntries(Object.entries(parameters || {}).filter(([name, value]) => !offered.has(name) || accept(offered.get(name), value) !== null))
}
export function fitParameters(op, draft = {}) {
  const legacy = draftParameters({ ...draft, parameters: undefined })
  const chosen = draftParameters({ parameters: draft.parameters })
  const params = {}, unsupported = []
  const offered = new Map(offeredParams(op).map(spec => [spec.name, spec]))
  for (const [name, value] of Object.entries({ ...legacy, ...chosen })) {
    const spec = offered.get(name)
    if (!spec) continue
    const ok = accept(spec, value)
    if (ok !== null) params[name] = ok
    else if (name in chosen) { params[name] = value; unsupported.push(name) }
    else { const fitted = migrate(spec, value); if (fitted) params[name] = fitted }
  }
  return { params: op ? fitAllowed(op, withRequired(op, params)) : params, unsupported }
}

// The prompt editor's basic controls: ratio, resolution, thinking level, quality and count (resolution or image_size, thinking_level, quality, n). A model may
// declare its ratio twice, as its own aspect_ratio and as an OpenAI-style size taking the same
// ratios; the duplicate size is then neither shown nor sent. A size holding only ratios is the ratio
// when nothing else is. Everything else the model offers goes under more settings.
const RATIO = /^\d+(?:\.\d+)?:\d+(?:\.\d+)?$/
const ratioLike = spec => spec?.type === 'enum' && Boolean(spec.values?.length) && spec.values.every(item => item.value === 'auto' || RATIO.test(item.value))
export function editorLayout(params) {
  const find = name => params.find(spec => spec.name === name) || null
  const aspect = find('aspect_ratio'), size = find('size')
  const ratio = aspect || (ratioLike(size) ? size : null)
  const hidden = aspect && ratioLike(size) ? ['size'] : []
  // Models name their resolution tier resolution (bananaai's own models) or image_size (older ones).
  const resolution = find('resolution') || find('image_size'), count = find('n')
  // Quality sets the price together with the resolution, so it is chosen beside it; so does
  // a thinking level (Nano Banana 3: thinking is billed as output).
  const quality = find('quality')?.type === 'enum' ? find('quality') : null
  const thinking = find('thinking_level')?.type === 'enum' ? find('thinking_level') : null
  const basic = new Set([ratio, resolution, thinking, quality, count].filter(Boolean).map(spec => spec.name))
  return { ratio, resolution, thinking, quality, count, hidden, more: params.filter(spec => !basic.has(spec.name) && !hidden.includes(spec.name)) }
}
// The parameters the editor shows and sends. A hidden duplicate size hands a value it carried to the
// ratio it repeats. With no reference image to follow, an auto ratio leaves the shape to the model, so
// an unset ratio starts at 1:1 when the model takes it; a chosen auto stays auto.
// The parameters an editor shows: those declared for the operation whose applies_when holds.
export const paramsLayout = (op, parameters) => editorLayout(offeredParams(op).filter(spec => applies(op, parameters, spec.name)))

export function editorParameters(op, parameters = {}, hasImages = false) {
  const { ratio, hidden } = editorLayout(offeredParams(op))
  const out = { ...parameters }
  for (const name of hidden) {
    if (ratio && out[ratio.name] === undefined && out[name] !== undefined) out[ratio.name] = out[name]
    delete out[name]
  }
  if (!hasImages && ratio && out[ratio.name] === undefined && defaultOf(ratio) === 'auto' && ratio.values.some(item => item.value === '1:1')) out[ratio.name] = '1:1'
  return fitAllowed(op, withRequired(op, out))
}
// A ratio value as width over height ("16:9" → 16/9); null for auto or anything else.
export function ratioValue(value) {
  if (!RATIO.test(String(value ?? ''))) return null
  const [w, h] = String(value).split(':').map(Number)
  return w > 0 && h > 0 ? w / h : null
}
// Labels a model's declaration carries for people (["官方", "CPA"]), shown as written; none when absent.
export function modelTags(entry) {
  return Array.isArray(entry?.tags) ? entry.tags.filter(tag => typeof tag === 'string' && tag.trim()).map(tag => tag.trim()).slice(0, 3) : []
}
// The discount multiplier (0 <= rate < 1) this account pays at, or null when not discounted; from its
// membership when `member_discount` is set, else the model's own for everyone.
export function modelDiscountRate(entry) {
  return typeof entry?.discount_rate === 'number' && entry.discount_rate >= 0 && entry.discount_rate < 1 ? entry.discount_rate : null
}
