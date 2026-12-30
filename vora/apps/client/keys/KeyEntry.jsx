/** Entering a secret key of the user's: MOSS and DeepSeek. The key itself only passes through here on its way to the Host. */
import React, { useState } from 'react'
import { Button, Dialog, Input, useToast } from '../../../packages/ui/index.jsx'
import './keys.css'

const labels = {
  zh: { cancel: '取消', save: '保存', saved: '密钥已保存' },
  en: { cancel: 'Cancel', save: 'Save', saved: 'Key saved' },
}

/**
 * @param {object} props `onSave` gets the trimmed key and rejects with words the user can read; the dialog then stays with what was entered.
 *   `about` says what the key is for, `help` is a question mark after the title, `action` stands at the left of the footer.
 */
export function KeyEntry({ lang, title, help, about, action, onSave, close }) {
  const t = labels[lang], notify = useToast()
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(event) {
    event.preventDefault()
    if (busy || !key.trim()) return
    setBusy(true)
    try { await onSave(key.trim()); close(); notify(t.saved) }
    catch (failure) { setError(failure.message) }
    setBusy(false)
  }
  return <Dialog open className="key-entry" dirty={Boolean(key.trim())} title={title} headerAction={help} description={about} closeLabel={t.cancel} onOpenChange={open => { if (!open && !busy) close() }} footer={<>
    {action && <span className="key-entry-action">{action}</span>}
    <Button disabled={busy} onClick={close}>{t.cancel}</Button>
    <Button type="submit" form="key-entry-form" variant="primary" busy={busy} disabled={!key.trim()}>{t.save}</Button>
  </>}>
    <form id="key-entry-form" onSubmit={save}>
      <Input id="key-entry" type="password" autoComplete="new-password" spellCheck={false} autoFocus aria-label={title} aria-invalid={Boolean(error)} aria-describedby={error ? 'key-entry-error' : undefined}
        value={key} onChange={event => { setKey(event.target.value); setError('') }} />
      {error && <small id="key-entry-error" role="alert">{error}</small>}
    </form>
  </Dialog>
}
