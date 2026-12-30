/** Entering the user's MOSS key. Every place that turns out to need one opens the same dialog, where it is needed. */
import React from 'react'
import { Button, useToast } from '../../../packages/ui/index.jsx'
import { KeyEntry } from '../keys/KeyEntry.jsx'
import { MossAbout, PLATFORM } from './About.jsx'
import { askForKey, saveKey, useKeyState } from './key.mjs'
import { explain } from './reasons.mjs'

const labels = {
  zh: { title: 'MOSS 密钥', about: '实时通话用它，语音输入选了 MOSS 时也用它。费用由 MOSS 从你的账户里扣，密钥只保存在这台电脑上。', get: '获取密钥', failed: '没能打开网页' },
  en: { title: 'MOSS key', about: 'Live calls use it, and voice input when set to MOSS. MOSS charges your own account, and the key stays on this computer.', get: 'Get a key', failed: 'The page could not be opened' },
}

function Entry({ lang }) {
  const t = labels[lang], notify = useToast()
  return <KeyEntry {...{ lang }} title={t.title} help={<MossAbout lang={lang} />} about={t.about} close={() => askForKey(false)}
    action={<Button variant="ghost" onClick={() => window.vora.request('desktop/openExternal', { url: PLATFORM }).catch(() => notify(t.failed))}>{t.get}</Button>}
    onSave={key => saveKey(key).catch(({ code }) => { throw Error(explain(lang, code === 'invalid-argument' ? 'voice-key-refused' : code)) })} />
}

/** Mounted once, over the app. */
export function VoiceKey({ lang }) {
  return useKeyState().asking && <Entry lang={lang} />
}
