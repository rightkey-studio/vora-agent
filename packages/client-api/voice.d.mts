type Empty = Record<string, never>
type Call = { callId: string }
type Line = { role: 'user' | 'assistant'; text: string }
export type Voice = { id: string; name: string }
export type ListedVoice = Voice & { gender: string; tags: string[]; preview: boolean }
/** What the browser connects a call with: short-lived, for this one call. */
export type Grant = { connect_credential: string; rtc_configuration: unknown; protocol: unknown; expires_in?: number }

/** How calls are held. `null` leaves a value to MOSS. */
export type CallSettings = {
  preset: 'eager' | 'normal' | 'cautious'; manner: string; interrupt: 'moss' | 'instant'; threshold: number | null
  speed: number; volume: number; lead: number | null; language: string; standby: number | null; profile: boolean; memory: boolean; history: boolean
}
type MossEvent = { action: string; [field: string]: unknown }
/** All a call was told at its start. */
export type CallTold = { id: string; partnerId: string; name: string; at: number; model: string; voice: Voice | null; settings: CallSettings; session: Record<string, unknown>; greeting: string }
/** One event of a call: `at` in milliseconds since it began, and who sent it. */
export type CallEntry = { at: number; from: 'moss' | 'app'; event: MossEvent }

/** A model that works on this computer: the one voice input recognizes with, or the one that says voice messages, for which some computers are `unsupported`. They are downloaded one after the other: the next is `queued`, and one `waiting` for the network goes on by itself. `loaded` and `total` are bytes; `reason` says why the last download ended, `short` how many bytes the disk lacks. */
export type SpeechModel = {
  phase: 'missing' | 'queued' | 'downloading' | 'waiting' | 'checking' | 'ready' | 'unsupported'; loaded: number; total: number
  reason?: 'unavailable' | 'corrupt' | 'disk' | 'unwritable'; short?: number
}

/**
 * How the sound of a voice message stands, as `voice` of its row in `partners/chat`: the `model` is missing, it is in the `making`, `ready`, or it
 * `failed` and the message is read. A message in the making is not said yet, unless its download was `offered` in its place.
 * `levels` is its loudness from first to last, between 0 and 1. Every change comes as a `{ type: 'voice.message', chatId, id, view }` event.
 */
export type VoiceMessage = { phase: 'model' | 'failed' } | { phase: 'making'; offered?: true } | { phase: 'ready'; seconds: number; levels: number[]; heard: boolean }

/**
 * The models report their changes as `{ type: 'voice.model', model }` (voice input) and `{ type: 'voice.speech', model }` (voice messages) events. A dictation reports the words so far as `{ type: 'voice.dictation', id, text }`,
 * or `code` instead of `text` when it cannot go on. While a delegated matter runs, the Host sends `{ type: 'voice.task', callId, id, status, text, spoken }` events. */
export interface VoiceCalls {
  'voice/get': [Empty, { configured: boolean }]
  'voice/key': [{ key: string | null }, { configured: boolean }]
  'voice/transcribe': [{ audio: Uint8Array }, { text: string }]
  'voice/model': [Empty, SpeechModel]
  /** `first` goes before the other model, for a user who waits for this one. */
  'voice/model/download': [{ first?: boolean }, SpeechModel]
  'voice/model/remove': [Empty, SpeechModel]
  /** How many bytes models may take on this computer. */
  'voice/model/room': [Empty, { bytes: number }]
  'voice/dictation/open': [{ id: string }, Empty]
  'voice/dictation/audio': [{ id: string; audio: Uint8Array }, Empty]
  'voice/dictation/finish': [{ id: string }, { text: string }]
  'voice/dictation/cancel': [{ id: string }, Empty]
  'voice/voices': [{ keyword?: string; after?: string }, { voices: ListedVoice[]; next: string | null }]
  'voice/preview': [{ id: string }, { audio: Uint8Array; mediaType: string }]
  'voice/partner': [{ partnerId: string }, { voice: Voice | null }]
  'voice/partner/set': [{ partnerId: string; voice: Voice | null }, { voice: Voice | null }]
  'voice/speaker': [{ partnerId: string }, { speaker: string }]
  'voice/speaker/set': [{ partnerId: string; speaker: string }, { speaker: string }]
  'voice/speech': [Empty, SpeechModel]
  'voice/speech/download': [{ first?: boolean }, SpeechModel]
  'voice/speech/remove': [Empty, SpeechModel]
  /** `small` asks for a compressed sound, for a phone; a computer that cannot make one answers with the whole. */
  'voice/message/audio': [{ chatId: string; id: string; small?: boolean }, { audio: Uint8Array; mediaType: string }]
  'voice/message/heard': [{ chatId: string; id: string }, Empty]
  'voice/settings': [Empty, { settings: CallSettings; defaults: CallSettings }]
  'voice/settings/set': [{ patch: Partial<CallSettings> }, { settings: CallSettings; events: MossEvent[] }]
  'voice/calls': [Empty, { calls: { id: string; partnerId: string; name: string; at: number; lasted: number }[] }]
  'voice/calls/get': [{ id: string }, { call: CallTold; entries: CallEntry[] }]
  'voice/calls/clear': [Empty, Empty]
  'voice/call/open': [{ partnerId: string }, { grant: Grant; told: CallTold; events: MossEvent[] }]
  'voice/call/log': [Call & { entries: CallEntry[] }, Empty]
  'voice/call/renew': [Call & { sessionId: string; credential: string }, Grant]
  'voice/call/record': [Call & { id: string; lines: Line[] }, { recorded: boolean }]
  'voice/call/delegate': [Call & { id: string; objective: string }, Empty]
  'voice/call/cancel': [Call & { id?: string }, { cancelled: number }]
  'voice/call/close': [Call, Empty]
}
