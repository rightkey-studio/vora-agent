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

/** The model voice input recognizes with on this computer. `loaded` and `total` are bytes; `reason` says why the last download ended, `short` how many bytes the disk lacks. */
export type SpeechModel = {
  phase: 'missing' | 'downloading' | 'checking' | 'ready'; loaded: number; total: number
  reason?: 'offline' | 'unavailable' | 'corrupt' | 'disk' | 'unwritable'; short?: number
}

/**
 * The model reports its changes as `{ type: 'voice.model', model }` events. A dictation reports the words so far as `{ type: 'voice.dictation', id, text }`,
 * or `code` instead of `text` when it cannot go on. While a delegated matter runs, the Host sends `{ type: 'voice.task', callId, id, status, text, spoken }` events. */
export interface VoiceCalls {
  'voice/get': [Empty, { configured: boolean }]
  'voice/key': [{ key: string | null }, { configured: boolean }]
  'voice/transcribe': [{ audio: Uint8Array }, { text: string }]
  'voice/model': [Empty, SpeechModel]
  'voice/model/download': [Empty, SpeechModel]
  'voice/model/remove': [Empty, SpeechModel]
  'voice/dictation/open': [{ id: string }, Empty]
  'voice/dictation/audio': [{ id: string; audio: Uint8Array }, Empty]
  'voice/dictation/finish': [{ id: string }, { text: string }]
  'voice/dictation/cancel': [{ id: string }, Empty]
  'voice/voices': [{ keyword?: string; after?: string }, { voices: ListedVoice[]; next: string | null }]
  'voice/preview': [{ id: string }, { audio: Uint8Array; mediaType: string }]
  'voice/partner': [{ partnerId: string }, { voice: Voice | null }]
  'voice/partner/set': [{ partnerId: string; voice: Voice | null }, { voice: Voice | null }]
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
