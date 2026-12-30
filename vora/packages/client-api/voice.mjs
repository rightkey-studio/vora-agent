/** Voice input, voice messages and live calls. The key stays in the Host: a page saves it and never reads it back. */
const record = value => value !== null && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value))
const shape = (required = {}, optional = {}) => {
  const fields = { ...required, ...optional }
  return value => record(value) && Object.keys(required).every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => Object.hasOwn(fields, key) && fields[key](value[key]))
}
const text = limit => value => typeof value === 'string' && value.trim().length > 0 && value.length <= limit && !value.includes('\0')
const id = text(512)
const line = shape({ role: value => value === 'user' || value === 'assistant', text: text(20_000) })
const lines = value => Array.isArray(value) && value.length <= 500 && value.every(line)
const call = { callId: id }

const within = (least, most) => value => typeof value === 'number' && value >= least && value <= most
const maybe = check => value => value === null || check(value)
const oneOf = (...choices) => value => choices.includes(value)
/** The languages a partner can be held to in its voice messages and calls. */
const spoken = oneOf('zh', 'en', 'ja', 'ko')
const yes = value => typeof value === 'boolean'
/** The languages MOSS can be held to; `auto` follows the user. */
export const CALL_LANGUAGES = ['auto', 'zh', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'ru', 'it', 'pt', 'tr', 'el', 'id', 'ms']
/** What MOSS takes for each setting of a call. */
export const CALL_LIMITS = { manner: 4000, threshold: [0, 1], speed: [0.5, 1.5], volume: [-20, 16], lead: [300, 10_000], standby: [5, 60] }
const settings = shape({}, {
  preset: oneOf('eager', 'normal', 'cautious'), manner: value => typeof value === 'string' && value.length <= CALL_LIMITS.manner && !value.includes('\0'),
  interrupt: oneOf('moss', 'instant'), threshold: maybe(within(...CALL_LIMITS.threshold)), speed: within(...CALL_LIMITS.speed), volume: within(...CALL_LIMITS.volume),
  lead: maybe(within(...CALL_LIMITS.lead)), language: oneOf(...CALL_LANGUAGES), standby: maybe(within(...CALL_LIMITS.standby)), profile: yes, memory: yes, history: yes,
})
const entry = shape({ at: within(0, Number.MAX_SAFE_INTEGER), from: oneOf('moss', 'app'), event: value => record(value) && text(200)(value.action) })

/** The longest recording one voice input takes, in seconds. */
export const DICTATION_SECONDS = 300
const RECORDING_BYTES = 20 * 1024 * 1024
// Sound recognized on this computer: 16-bit samples, 16,000 a second.
const SOUND_BYTES = DICTATION_SECONDS * 32_000

export const voiceOperations = {
  'voice/get': shape(),
  'voice/key': shape({ key: value => value === null || typeof value === 'string' && value.length <= 4096 && /^[\x21-\x7e]+$/u.test(value) }),
  'voice/transcribe': shape({ audio: value => value instanceof Uint8Array && value.byteLength > 0 && value.byteLength <= RECORDING_BYTES }),
  'voice/model': shape(),
  'voice/model/download': shape({}, { first: yes }),
  'voice/model/remove': shape(),
  'voice/model/room': shape(),
  'voice/dictation/open': shape({ id }),
  'voice/dictation/audio': shape({ id, audio: value => value instanceof Uint8Array && value.byteLength > 0 && value.byteLength % 2 === 0 && value.byteLength <= SOUND_BYTES }),
  'voice/dictation/finish': shape({ id }),
  'voice/dictation/cancel': shape({ id }),
  'voice/voices': shape({}, { keyword: text(100), after: id, language: spoken }),
  'voice/preview': shape({ id }),
  'voice/partner': shape({ partnerId: id }),
  'voice/partner/set': shape({ partnerId: id, voice: value => value === null || shape({ id, name: text(200) })(value) }),
  'voice/language': shape({ partnerId: id }),
  'voice/language/set': shape({ partnerId: id, language: maybe(spoken) }),
  'voice/speaker': shape({ partnerId: id }),
  'voice/speaker/set': shape({ partnerId: id, speaker: text(100) }),
  'voice/speech': shape(),
  'voice/speech/download': shape({}, { first: yes }),
  'voice/speech/remove': shape(),
  'voice/message/audio': shape({ chatId: id, id }, { small: yes }),
  'voice/message/heard': shape({ chatId: id, id }),
  'voice/settings': shape(),
  'voice/settings/set': shape({ patch: settings }),
  'voice/calls': shape(),
  'voice/calls/get': shape({ id }),
  'voice/calls/clear': shape(),
  'voice/call/open': shape({ partnerId: id }),
  'voice/call/log': shape({ ...call, entries: value => Array.isArray(value) && value.length > 0 && value.length <= 500 && value.every(entry) }),
  'voice/call/renew': shape({ ...call, sessionId: id, credential: text(8192) }),
  'voice/call/record': shape({ ...call, id, lines }),
  'voice/call/delegate': shape({ ...call, id, objective: text(8000) }),
  'voice/call/cancel': shape(call, { id }),
  'voice/call/close': shape(call),
}

export const voiceExamples = {
  'voice/get': {},
  'voice/key': { key: 'sample' },
  'voice/transcribe': { audio: new Uint8Array([1]) },
  'voice/model': {},
  'voice/model/download': {},
  'voice/model/remove': {},
  'voice/model/room': {},
  'voice/dictation/open': { id: 'd' },
  'voice/dictation/audio': { id: 'd', audio: new Uint8Array(2) },
  'voice/dictation/finish': { id: 'd' },
  'voice/dictation/cancel': { id: 'd' },
  'voice/voices': { keyword: '暖' },
  'voice/preview': { id: 'v' },
  'voice/partner': { partnerId: 'p' },
  'voice/partner/set': { partnerId: 'p', voice: { id: 'v', name: '暖暖' } },
  'voice/language': { partnerId: 'p' },
  'voice/language/set': { partnerId: 'p', language: 'ja' },
  'voice/speaker': { partnerId: 'p' },
  'voice/speaker/set': { partnerId: 'p', speaker: 'serena' },
  'voice/speech': {},
  'voice/speech/download': {},
  'voice/speech/remove': {},
  'voice/message/audio': { chatId: 'p', id: 'm' },
  'voice/message/heard': { chatId: 'p', id: 'm' },
  'voice/settings': {},
  'voice/settings/set': { patch: { interrupt: 'instant', threshold: 0.4 } },
  'voice/calls': {},
  'voice/calls/get': { id: 'c' },
  'voice/calls/clear': {},
  'voice/call/open': { partnerId: 'p' },
  'voice/call/log': { callId: 'c', entries: [{ at: 120, from: 'moss', event: { action: 'input.speech.started', data: {} } }] },
  'voice/call/renew': { callId: 'c', sessionId: 's', credential: 'sample' },
  'voice/call/record': { callId: 'c', id: 'l', lines: [{ role: 'user', text: '你好' }] },
  'voice/call/delegate': { callId: 'c', id: 'd', objective: '查一下今天的待办' },
  'voice/call/cancel': { callId: 'c' },
  'voice/call/close': { callId: 'c' },
}
