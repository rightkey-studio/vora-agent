/** Ratings load on the first click so history scrolling never triggers a request per message. */
import React, { useState } from 'react'
import { Popover } from 'radix-ui'
import { Button, Textarea, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'

export const feedbackCopy = {
  zh: { positive: '有帮助', negative: '没有帮助', note: '哪里不对？（可选）', submit: '保存', error: '反馈没有保存，请重试。' },
  en: { positive: 'Helpful', negative: 'Unhelpful', note: 'What went wrong? (optional)', submit: 'Save', error: 'Feedback was not saved. Try again.' },
}

/** Keeps what the user thinks of an answer. `rating` null takes it back; a rating given anew has no note unless `note` is given. */
export async function rateAnswer(chatId, seq, rating, note = '') {
  const saved = await window.vora.request('feedback/get', { chatId, seq })
  await window.vora.request('feedback/set', { chatId, seq, version: saved?.version ?? null, rating, ...(note && rating ? { note } : {}) })
}

/** @param {object} props Conversation identity and stable timeline sequence. */
export function Feedback({ lang, chatId, seq }) {
  const t = feedbackCopy[lang]
  const notify = useToast()
  const [rating, setRating] = useState(null)
  const [note, setNote] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  async function save(next, text = '') {
    if (busy) return false
    setBusy(true)
    try {
      await rateAnswer(chatId, seq, next, text)
      setRating(next)
      return true
    } catch { notify(t.error); return false }
    finally { setBusy(false) }
  }
  async function rate(key) {
    const next = rating === key ? null : key
    setNote('')
    if (await save(next)) setOpen(next === 'negative')
  }
  return <Popover.Root open={open} onOpenChange={setOpen}>
    <Tooltip label={t.positive}><Button className="message-feedback" aria-label={t.positive} aria-pressed={rating === 'positive'}
      size="icon" variant="ghost" onClick={() => rate('positive')}><Icon name="thumbUp" size={14} absoluteStrokeWidth={false} /></Button></Tooltip>
    <Popover.Anchor asChild><span className="feedback-anchor">
      <Tooltip label={t.negative}><Button className="message-feedback" aria-label={t.negative} aria-pressed={rating === 'negative'}
        size="icon" variant="ghost" onClick={() => rate('negative')}><Icon name="thumbDown" size={14} absoluteStrokeWidth={false} /></Button></Tooltip>
    </span></Popover.Anchor>
    <Popover.Portal>
      <Popover.Content className="vora-pop feedback-note" side="top" align="start" sideOffset={6} collisionPadding={12}>
        <Textarea autoFocus maxLength={500} value={note} placeholder={t.note} aria-label={t.note} onChange={event => setNote(event.target.value)} />
        <Button size="sm" variant="primary" busy={busy} disabled={!note.trim()}
          onClick={async () => { if (await save('negative', note.trim())) setOpen(false) }}>{t.submit}</Button>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
}
