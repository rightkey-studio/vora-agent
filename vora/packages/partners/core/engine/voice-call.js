// What a partner said and heard in a voice call, kept in its timeline as a host note
// (`role: 'notice'`, `content.kind: 'voice-call'`). The voice model answered
// these lines itself; the partner reads them with its next input and in a handoff, so
// it knows what was said in the call.

import { stamp } from './local-stamp.js'

export const VOICE_CALL = 'voice-call'
// One note holds at most this many lines and characters, oldest lines dropped first.
const NOTE_LINES = 200
const NOTE_LENGTH = 12_000
// What leads an input: the newest notes, and of them the newest lines that fit.
// Calls without a task between them pile up, and the lead rides on every input.
export const LEAD_NOTES = 20
const LEAD_LENGTH = 6000
const LEAD_LINE_LENGTH = 1000

export const isVoiceCall = message => message.role === 'notice' && message.content?.kind === VOICE_CALL

// The stored content of one stretch of a call: its lines, oldest first.
export function voiceCallContent(lines) {
  if (!Array.isArray(lines)) throw new TypeError('voice call lines must be an array')
  const kept = lines
    .filter(line => (line?.role === 'user' || line?.role === 'assistant') && typeof line.text === 'string' && line.text.trim())
    .map(line => ({ role: line.role, text: line.text.trim() }))
    .slice(-NOTE_LINES)
  let total = kept.reduce((sum, line) => sum + line.text.length, 0)
  while (total > NOTE_LENGTH && kept.length > 1) total -= kept.shift().text.length
  return { kind: VOICE_CALL, lines: kept }
}

const said = line => `${line.role === 'user' ? '用户' : '你'}：${line.text}`

export const voiceCallText = content => content.lines.map(said).join('\n')

// The notes since the partner last took an input, as the lead of that input's text:
// each stretch under the time it was recorded, oldest first.
export function voiceCallLead(notes) {
  const stretches = []
  let room = LEAD_LENGTH
  for (const note of notes.toReversed()) {
    const lines = []
    for (const line of note.content.lines.toReversed()) {
      const text = said(line.text.length > LEAD_LINE_LENGTH ? { ...line, text: Array.from(line.text).slice(0, LEAD_LINE_LENGTH).join('') + '…' } : line)
      if (text.length > room) break
      lines.unshift(text)
      room -= text.length
    }
    if (lines.length) stretches.unshift(`${stamp(note.createdAt)}\n${lines.join('\n')}`)
    if (lines.length < note.content.lines.length) break
  }
  if (!stretches.length) return ''
  return `（你在语音通话里和用户说过这些，是你自己说的话，供参考；每段开头是通话的时间）\n${stretches.join('\n\n')}\n\n`
}
