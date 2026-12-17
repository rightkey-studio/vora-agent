/** Share the Vora session across the gate, sidebar, settings and new conversation. */
import React, { useEffect, useState } from 'react'
import { modelAccount } from '../models/account.mjs'
import { shortcutLabel, useGeneral } from '../general/index.jsx'
import { nativeMenuShortcut } from '../general/preferences.mjs'
import { AccountLauncher, AccountRow, Gate, Suggestions, hiddenPreference, createCall, createSessionStore, ensureStyles } from 'vora-account:entry'

export const session = createSessionStore(createCall({
  call: (_channel, method, payload) => window.vora.request('account/' + method, payload),
}))

export const modelSession = modelAccount({ request: (operation, payload) => window.vora.request(operation, payload) })

export function Login() {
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
  return <Gate store={session} />
}

export function AccountButton({ collapsed, showSettings }) {
  const { preferences } = useGeneral()
  const keys = shortcutLabel(preferences.shortcuts.settings || (nativeMenuShortcut('Comma') && 'Comma'))
  return <AccountLauncher store={session} wide={!collapsed} openSettings={showSettings}
    settingsShortcut={keys ? { keys: keys.split(' ') } : undefined} />
}

export function AccountSettings({ close }) {
  return <AccountRow store={session} close={close} />
}

export function Examples({ fill }) {
  const [hidden, setHidden] = useState(hiddenPreference.read)
  return hidden ? null : <div className="vora-hero-start"><Suggestions onPick={fill} onHide={() => {
    hiddenPreference.write()
    setHidden(true)
  }} /></div>
}
