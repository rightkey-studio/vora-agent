// A partner's capabilities as its profile versions record them: the model
// chain (one primary route in this phase), the quick model, and the built-in Apps, skills and connectors it switched off. Unknown fields
// written by a later version are carried along untouched.

import { faceSpeaker } from '../partners/face-voices.js'
import { assertSpeaker, assertSpokenLanguage, SPOKEN_LANGUAGES } from './spoken.js'

const ROUTE_FIELDS = ['engine', 'preset', 'provider', 'model', 'reasoningEffort', 'permission']

function cleanRoute(route) {
  if (!route || typeof route !== 'object' || typeof route.engine !== 'string' || !route.engine) return null
  return Object.fromEntries(ROUTE_FIELDS.filter(key => typeof route[key] === 'string' && route[key]).map(key => [key, route[key]]))
}

/** The configured primary route, or null when the partner never chose one. */
export function primaryRoute(capabilities) {
  return Array.isArray(capabilities?.models) ? cleanRoute(capabilities.models[0]) : null
}

export function withPrimaryRoute(capabilities, route) {
  const rest = Array.isArray(capabilities.models) ? capabilities.models.slice(1) : []
  return { ...capabilities, models: [cleanRoute(route), ...rest] }
}

// The quick model writes the host's short texts (the name of a conversation, the prompt suggestion) and,
// once the user turns quick replies on, talks to the user while the primary
// route does the work (quick.js). `route` is null until the user chooses one.
// `auxiliary` is where profiles written before quick replies keep that choice.
const QUICK_FIELDS = ['engine', 'provider', 'model', 'reasoningEffort']

export function quickModel(capabilities) {
  const stored = capabilities?.quick
  const route = stored?.route ?? capabilities?.auxiliary
  const complete = route && ['engine', 'provider', 'model'].every(key => typeof route[key] === 'string' && route[key])
  return {
    enabled: stored?.enabled === true,
    route: complete ? Object.fromEntries(QUICK_FIELDS.filter(key => typeof route[key] === 'string' && route[key]).map(key => [key, route[key]])) : null,
  }
}

export function withQuickModel(capabilities, { enabled, route }) {
  const { auxiliary: _previous, ...rest } = capabilities
  return { ...rest, quick: { enabled, ...(route ? { route } : {}) } }
}

// Every App is on until the user switches it off for the partner, so an App
// that arrives later is on as well.
export function disabledApps(capabilities) {
  const ids = capabilities?.apps?.disabled
  return Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []
}

export function withApp(capabilities, id, enabled) {
  const disabled = disabledApps(capabilities).filter(row => row !== id)
  return { ...capabilities, apps: { ...capabilities.apps, disabled: enabled ? disabled : [...disabled, id].sort() } }
}

export function disabledSkills(capabilities) {
  const names = capabilities?.skills?.disabled
  return Array.isArray(names) ? names.filter(name => typeof name === 'string') : []
}

export function withSkill(capabilities, name, enabled) {
  const disabled = disabledSkills(capabilities).filter(row => row !== name)
  return { ...capabilities, skills: { ...capabilities.skills, disabled: enabled ? disabled : [...disabled, name].sort() } }
}

// Connectors are on like Apps, one the user adds later included.
export function disabledConnectors(capabilities) {
  const ids = capabilities?.connectors?.disabled
  return Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []
}

export function withConnector(capabilities, id, enabled) {
  const disabled = disabledConnectors(capabilities).filter(row => row !== id)
  return { ...capabilities, connectors: { ...capabilities.connectors, disabled: enabled ? disabled : [...disabled, id].sort() } }
}

// Memory is on unless the user switched it off (Cindy's memory switch).
export function memoryEnabled(capabilities) {
  return capabilities?.memory?.enabled !== false
}

export function withMemory(capabilities, enabled) {
  return { ...capabilities, memory: { ...capabilities.memory, enabled } }
}

// What the partner sounds like in a live call; null until the user chooses a voice.
export function partnerVoice(capabilities) {
  const { id, name } = capabilities?.voice ?? {}
  return typeof id === 'string' && id && typeof name === 'string' ? { id, name } : null
}

export function withPartnerVoice(capabilities, voice) {
  const { voice: _previous, ...rest } = capabilities
  return voice ? { ...rest, voice: { id: voice.id, name: voice.name } } : rest
}

// Who says the partner's voice messages: the voice chosen for it, or the one that goes with its avatar. A chosen one that is no longer built in is kept, so that the user is asked to choose again.
export function partnerSpeaker(capabilities, avatar) {
  const speaker = capabilities?.speaker
  return typeof speaker === 'string' && speaker ? speaker : faceSpeaker(avatar)
}

export function withPartnerSpeaker(capabilities, speaker) {
  return { ...capabilities, speaker: assertSpeaker(speaker) }
}

/** The language the partner speaks in its voice messages and its calls; null follows the conversation. */
export function partnerLanguage(capabilities) {
  return SPOKEN_LANGUAGES.includes(capabilities?.spokenLanguage) ? capabilities.spokenLanguage : null
}

export function withPartnerLanguage(capabilities, language) {
  const { spokenLanguage: _previous, ...rest } = capabilities
  return language === null ? rest : { ...rest, spokenLanguage: assertSpokenLanguage(language) }
}

/** A route as the conductor stores it: only the fields an engine reads. */
export function storedRoute(route) {
  const kept = cleanRoute(route)
  return kept && typeof route.plan === 'boolean' ? { ...kept, plan: route.plan } : kept
}
