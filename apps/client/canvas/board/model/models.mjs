/** Models as their declaration describes them. Nothing about a model is fixed here. */

/*
 * Models that ask for something: a member
 * tier and above, or having paid once (`paid`: any top-up or membership). Everyone sees them, with the
 * member mark; who cannot run one yet is sent to the plans, or to the credit store for `paid`. The server
 * says what each model asks for and whether this account has it (`locked`), and checks every submission.
 */

// The member tiers, lowest first. Their names are the plans' own and are not translated.
const TIERS = ['plus', 'pro', 'max', 'ultra']

// What a model asks for: { need, locked, openUntil } (openUntil in milliseconds while it is open to everyone
// for a time, else 0); null when it asks for nothing.
export function modelAccess(entry) {
  const need = entry?.access?.need
  if (need !== 'paid' && !TIERS.includes(need)) return null
  return { need, locked: entry.access.locked === true, openUntil: (Number(entry.access.open_until) || 0) * 1000 }
}
export const modelLocked = entry => modelAccess(entry)?.locked === true

// Image models and their parameters come from bananaai's capability declaration, which
// generation-settings passes on as `capabilities` (schema_version 1). Nothing about a model is
// fixed here: the options, defaults, ranges and conditions are all read from it, and the server
// checks every submission against the same declaration.

export const SCHEMA_VERSION = 1
export const GENERATE = '/v1/images/generations'
export const EDIT = '/v1/images/edits'
// A text model declares chat completions; a text node generates through it
//.
export const CHAT = '/v1/chat/completions'
// A video model declares the video endpoint; a video node generates through it
//.
export const VIDEO = '/v1/videos'
// The fields drafts, tasks and community works carried before parameters. They fold into
// parameters and then fit the declaration like any stored value.
const LEGACY_KEYS = ['size', 'quality', 'background', 'n', 'output_format', 'output_compression', 'moderation', 'input_fidelity', 'partial_images', 'parent_model', 'reasoning_effort']

let parsed = { source: undefined, models: [] }
// The declared models in declaration order; an unreadable document offers none.
export function declaredModels(settings) {
  const source = settings?.capabilities
  if (parsed.source === source) return parsed.models
  let models = []
  try {
    const doc = JSON.parse(source || 'null')
    if (doc?.schema_version === SCHEMA_VERSION && Array.isArray(doc.models)) models = doc.models.filter(entry => entry?.model && entry.operations)
  } catch { /* An unreadable document offers no models; the page says generation is unavailable. */ }
  parsed = { source, models }
  return models
}
const makes = (entry, output) => output === 'text' ? Boolean(entry.operations[CHAT]) : output === 'video' ? Boolean(entry.operations[VIDEO]) : Boolean(entry.operations[GENERATE] || entry.operations[EDIT])
// The declared models that make `output`, in declaration order.
export function modelsFor(settings, output = 'image') {
  return declaredModels(settings).filter(entry => makes(entry, output))
}

// A model the server marks `available: false` is listed but takes no submission for now; the
// declaration does not say why.
export const unavailable = entry => entry?.available === false
// The model to start from: one this account can run now, else one that is only locked, else the first.
export const startModel = models => models.find(entry => !unavailable(entry) && !modelLocked(entry)) || models.find(entry => !unavailable(entry)) || models[0] || null
const canonical = name => String(name ?? '').trim().toLowerCase().split('/').pop()
// The declared model a stored name means: retired names map to their replacement; '' is the default.
// Only models that make `output` count.
export function resolveModel(settings, name, output = 'image') {
  const models = modelsFor(settings, output)
  const want = canonical(name)
  // The default skips a model that is temporarily unavailable or locked while another one can be used.
  if (!want) return startModel(models)
  const find = id => models.find(entry => canonical(entry.model) === id) || null
  return find(want) || find(canonical(settings?.retired_models?.[want])) || null
}

// A draft's parameters as strings, with the fields older drafts carried folded in.
export function draftParameters(draft = {}) {
  const out = {}
  for (const key of LEGACY_KEYS) if (draft[key] !== undefined && draft[key] !== null && draft[key] !== '') out[key] = String(draft[key])
  for (const [key, value] of Object.entries(draft.parameters || {})) if (value !== undefined && value !== null && value !== '') out[key] = String(value)
  return out
}
/** Drops the fields drafts carried before parameters. */
export const withoutLegacy = (draft = {}) => Object.fromEntries(Object.entries(draft).filter(([key]) => !LEGACY_KEYS.includes(key)))
