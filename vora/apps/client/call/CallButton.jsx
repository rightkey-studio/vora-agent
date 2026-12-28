/** Calls the partner whose chat this is, from its heading, and hangs up again. */
import React from 'react'
import { IconButton } from '../../../packages/partners/ui/controls.js'
import { EndCallIcon, VoiceCallIcon } from '../../../packages/partners/ui/icons.js'
import { Beta } from '../beta.jsx'
import { calls, onLine, useCall } from './store.mjs'

const labels = { zh: { start: '发起通话', end: '挂断' }, en: { start: 'Start a call', end: 'Hang up' } }

/** @param {object} props Locale and the partner of the chat. */
export function CallButton({ lang, partner }) {
  const t = labels[lang] ?? labels.zh, call = useCall()
  const talking = onLine(call) && call.partner.id === partner.id
  return <IconButton id="voice-call" label={talking ? t.end : <>{t.start}<Beta of="call" /></>} aria-label={talking ? t.end : t.start} data-calling={talking || undefined} onClick={() => talking ? calls.hangUp() : calls.start(partner)}>
    {talking ? <EndCallIcon /> : <VoiceCallIcon />}
  </IconButton>
}
