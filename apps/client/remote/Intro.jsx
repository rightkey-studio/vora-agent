/** The page of Vora 移动端: what a phone is for, where to get the app, and the switch that lets phones in. The rest is in the settings. */
import React, { useEffect, useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import { Beta } from '../beta.jsx'
import { strings } from '../locale.mjs'
import { request, useRemote } from './index.jsx'
import { words } from './intro-words.mjs'
import { labels, PAGE } from './labels.mjs'
import qr from './media/qr.svg'
import { Scene } from './Scene.jsx'
import './intro.css'

/** The newest Android app: undefined until known, null while there is none, `failed` when it could not be looked up. */
function useAndroid(visible) {
  const [state, setState] = useState({}), [round, setRound] = useState(0)
  useEffect(() => {
    if (!visible) return
    let latest = true
    // What was found before stays when looking again fails.
    request('android').then(app => latest && setState({ app }), () => latest && setState(old => old.app ? old : { failed: true }))
    return () => { latest = false }
  }, [visible, round])
  return { ...state, again: () => setRound(round + 1) }
}

function Download({ t, visible, notify, retry }) {
  const { app, failed, again } = useAndroid(visible)
  const copy = () => navigator.clipboard.writeText(PAGE).then(() => notify(t.copied))
  if (!app) return <div className="mi-get" role="status">{failed ? <><p><b>{t.failed}</b></p><Button size="sm" onClick={again}>{retry}</Button></>
    : app === null && <p><b>{t.soon}</b><small>{t.iphone}</small></p>}</div>
  return <div className="mi-get"><img src={qr} alt={t.code} width="112" height="112" />
    <div><p><b>{t.scan}</b><small className="mi-specs">{t.specs(app).map(text => <span key={text}>{text}</span>)}</small><small>{t.iphone}</small></p>
      <Button size="sm" onClick={copy}><Icon name="copy" size={14} />{t.copy}</Button></div></div>
}

/** @param {object} props The page of the navigation; `openSettings` shows the page of the same name in the settings. */
export function RemotePage({ lang, visible, notify, openSettings }) {
  const t = words[lang], shell = strings[lang]
  const { email, enabled } = useRemote(lang, notify, { prefix: 'mobile-', visible })
  return <>
    <header className="content-band mobile-band"><h1>{shell.remote}</h1><Beta of="remote" />
      <Tooltip label={shell.settings} side="bottom"><Button size="icon" variant="ghost" aria-label={shell.settings} onClick={openSettings}><Icon name="settings" size={16} /></Button></Tooltip></header>
    <div className="mobile-page"><div className="mi-page">
      <div className="mi-words">
        <h2>{t.title.map(line => <span key={line}>{line}</span>)}</h2>
        <p>{t.lead[0]}<wbr />{t.lead[1]}</p>
        <Download {...{ t, visible, notify }} retry={labels[lang].retry} />
        {enabled(email && t.account(email))}
      </div>
      {visible && <Scene t={t} />}
    </div></div>
  </>
}
