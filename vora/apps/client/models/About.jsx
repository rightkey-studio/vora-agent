/** What each engine is and on what terms it runs, behind the question mark of its row: in 接引擎 (setup) and in Settings → 模型引擎 alike. */
import React from 'react'
import { useToast } from '../../../packages/ui/index.jsx'
import { About } from '../../../packages/ui/guide.jsx'
import { words } from './about.mjs'

/** @param {{ id: 'dsh' | 'opencode' | 'chatgpt' | 'antigravity' | 'pi', name: string, lang: 'zh' | 'en', managed?: boolean }} props */
export function EngineAbout({ id, name, lang, managed }) {
  const t = words[lang], { text, facts, links } = id === 'pi' && managed ? t.piNative : t[id], notify = useToast()
  return <About title={name} label={t.label(name)} paragraphs={text} facts={facts} links={links}
    onOpen={url => { window.vora.request('desktop/openExternal', { url }).catch(() => notify(t.failed)) }} />
}
