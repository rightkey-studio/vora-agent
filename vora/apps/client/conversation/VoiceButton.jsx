/** Match the released Assistant composer's notice-only voice actions. */
import React from 'react'
import { IconButton } from '../../../packages/dsh-assistant/dsh/ui/controls.js'
import { MicIcon, VoiceCallIcon } from '../../../packages/dsh-assistant/dsh/ui/icons.js'

const labels = {
  zh: { input: '语音输入', call: '语音通话', inputNotice: '语音输入还在接入中', callNotice: '语音通话还在接入中' },
  en: { input: 'Voice input', call: 'Voice call', inputNotice: 'Voice input is not available yet', callNotice: 'Voice calls are not available yet' },
}

/** @param {object} props Locale, notification callback, draft ref and optional idle-partner action. */
export function VoiceButton({ lang, notify, input, call = false }) {
  const t = labels[lang] ?? labels.zh
  return <IconButton id={call ? 'voice-call' : 'voice-input'} label={call ? t.call : t.input}
    variant={call ? 'primary' : 'soft'} className="pc-voice-button" onClick={() => {
      notify(call ? t.callNotice : t.inputNotice)
      input.current?.focus({ preventScroll: true })
    }}>
    {call ? <VoiceCallIcon /> : <MicIcon />}
  </IconButton>
}
