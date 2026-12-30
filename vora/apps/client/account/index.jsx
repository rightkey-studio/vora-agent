/** Share the Vora session across the gate, sidebar, settings and new conversation. */
import React, { useEffect, useState } from 'react'
import { modelAccount } from '../models/account.mjs'
import { StartupShell } from '../StartupShell.jsx'
import { AccountRow, Gate, Suggestions, hiddenPreference, createCall, createSessionStore, ensureStyles } from 'vora-account:entry'

export const session = createSessionStore(createCall({
  call: (_channel, method, payload) => window.vora.request('account/' + method, payload),
}))

export const modelSession = modelAccount({ request: (operation, payload) => window.vora.request(operation, payload) })

export function Login({ lang, collapsed }) {
  useEffect(() => {
    const release = ensureStyles()
    const refresh = () => { if (document.visibilityState === 'visible') void session.refresh() }
    const off = window.vora.subscribe(event => {
      modelSession.handle(event)
      if (event.type === 'host.status' && event.state === 'ready') refresh()
    })
    refresh()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      release()
      off()
      modelSession.dispose()
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return <Gate store={session} lang={lang} minimumMs={0}
    renderConnecting={() => <StartupShell lang={lang} collapsed={collapsed} />} />
}

export function AccountSettings({ close, lang }) {
  return <AccountRow store={session} close={close} lang={lang} />
}

export function Examples({ fill }) {
  const [hidden, setHidden] = useState(hiddenPreference.read)
  return hidden ? null : <div className="vora-hero-start"><Suggestions onPick={fill} onHide={() => {
    hiddenPreference.write()
    setHidden(true)
  }} /></div>
}
