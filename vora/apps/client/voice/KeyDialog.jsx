/** Entering the user's MOSS key. Every place that turns out to need one opens the same dialog, where it is needed. */
import React, { useState } from 'react'
import { Button, Dialog, Input, useToast } from '../../../packages/ui/index.jsx'
import { askForKey, saveKey, useKeyState } from './key.mjs'
import { explain } from './reasons.mjs'
import './voice.css'

const labels = {
  zh: { title: 'MOSS 密钥', about: '实时通话用它，语音输入选了 MOSS 时也用它。费用由 MOSS 从你的账户里扣，密钥只保存在这台电脑上。', get: '获取密钥', cancel: '取消', save: '保存', saved: '密钥已保存', failed: '没能打开网页' },
  en: { title: 'MOSS key', about: 'Live calls use it, and voice input when set to MOSS. MOSS charges your own account, and the key stays on this computer.', get: 'Get a key', cancel: 'Cancel', save: 'Save', saved: 'Key saved', failed: 'The page could not be opened' },
}
const PLATFORM = 'https://platform.moss.cn'

function Entry({ lang }) {
  const t = labels[lang], notify = useToast()
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const close = () => askForKey(false)
  async function save(event) {
    event.preventDefault()
    if (busy || !key.trim()) return
    setBusy(true)
    try { await saveKey(key.trim()); close(); notify(t.saved) }
    catch ({ code }) { setError(explain(lang, code === 'invalid-argument' ? 'voice-key-refused' : code)) }
    setBusy(false)
  }
  return <Dialog open className="voice-key" title={t.title} description={t.about} closeLabel={t.cancel} onOpenChange={open => { if (!open) close() }} footer={<>
    <Button className="voice-key-get" variant="ghost" onClick={() => window.vora.request('desktop/openExternal', { url: PLATFORM }).catch(() => notify(t.failed))}>{t.get}</Button>
    <Button onClick={close}>{t.cancel}</Button>
    <Button type="submit" form="voice-key-form" variant="primary" busy={busy} disabled={!key.trim()}>{t.save}</Button>
  </>}>
    <form id="voice-key-form" onSubmit={save}>
      <Input id="voice-key" type="password" autoComplete="new-password" spellCheck={false} autoFocus aria-label={t.title} aria-invalid={Boolean(error)} aria-describedby={error ? 'voice-key-error' : undefined}
        value={key} onChange={event => { setKey(event.target.value); setError('') }} />
      {error && <small id="voice-key-error" role="alert" className="voice-key-error">{error}</small>}
    </form>
  </Dialog>
}

/** Mounted once, over the app. */
export function VoiceKey({ lang }) {
  return useKeyState().asking && <Entry lang={lang} />
}
