/** Open feedback on demand so history scrolling never triggers a request per message. */
import React, { useEffect, useState } from 'react'
import { Button, Dialog, Textarea, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'

const copy = {
  zh: { title: '消息反馈', positive: '有帮助', negative: '没有帮助', note: '补充说明（可选）', submit: '保存',
    remove: '移除反馈', retry: '重新读取', error: '反馈未确认。请重新读取当前记录。', close: '关闭' },
  en: { title: 'Message feedback', positive: 'Helpful', negative: 'Unhelpful', note: 'Add a note (optional)', submit: 'Save',
    remove: 'Remove feedback', retry: 'Reload', error: 'Feedback unconfirmed. Reload the saved response.', close: 'Close' },
}

/** @param {object} props Conversation identity and stable timeline sequence. */
export function Feedback({ lang, chatId, seq }) {
  const t = copy[lang]
  const [open, setOpen] = useState(false)
  const [entry, setEntry] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!open) return
    let active = true
    setEntry(null)
    setLoading(true)
    setError(false)
    window.vora.request('feedback/get', { chatId, seq }).then(value => {
      if (active) setEntry(value ?? { version: null, rating: null, note: '' })
    }, () => { if (active) setError(true) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [open, chatId, seq, round])
  async function submit(rating) {
    setLoading(true)
    const note = entry.note.trim()
    try {
      await window.vora.request('feedback/set', { chatId, seq, version: entry.version, rating, ...(note && rating ? { note } : {}) })
      setOpen(false)
    } catch { setError(true) }
    finally { setLoading(false) }
  }
  return <>
    <Tooltip label={t.title}><Button className="message-feedback" aria-label={t.title} size="icon" variant="ghost"
      onClick={() => setOpen(true)}><Icon name="message" size={15} /></Button></Tooltip>
    <Dialog title={t.title} open={open} closeLabel={t.close} onOpenChange={setOpen}>
      {error ? <><p role="alert">{t.error}</p><Button onClick={() => setRound(n => n + 1)}>{t.retry}</Button></> :
        entry && <fieldset disabled={loading} className="feedback-options">
          {['positive','negative'].map(key => <Button key={key} aria-pressed={key === entry.rating}
            variant={key === entry.rating ? 'primary' : 'secondary'} onClick={() => setEntry({ ...entry, rating: key })}>{t[key]}</Button>)}
          <Textarea maxLength={500} value={entry.note} placeholder={t.note} aria-label={t.note}
            onChange={event => setEntry({ ...entry, note: event.target.value })} />
          {entry.version && <Button variant="ghost" onClick={() => submit(null)}>{t.remove}</Button>}
          <Button disabled={!entry.rating} variant="primary" onClick={() => submit(entry.rating)}>{t.submit}</Button>
        </fieldset>}
    </Dialog>
  </>
}
