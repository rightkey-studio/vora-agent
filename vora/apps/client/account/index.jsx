/** Share the Vora session across the gate, sidebar, settings and new conversation. */
import React, { useEffect, useState } from 'react'
import { AccountLauncher, AccountRow, Gate, Suggestions, hiddenPreference, createCall, createSessionStore, ensureStyles } from 'vora-account:entry'

export const session = createSessionStore(createCall({
  call: (_channel, method, payload) => window.vora.request('account/' + method, payload),
}))

export function Login() {
  useEffect(() => {
    const release = ensureStyles()
    const refresh = () => { if (document.visibilityState === 'visible') void session.refresh() }
    const off = window.vora.subscribe(event => { if (event.type === 'host.status' && event.state === 'ready') refresh() })
    refresh()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      release()
      off()
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return <Gate store={session} />
}

export function AccountButton({ collapsed, showSettings }) {
  return <AccountLauncher store={session} wide={!collapsed} openSettings={showSettings} settingsShortcut={{ keys: [navigator.platform.includes('Mac') ? '⌘' : 'Ctrl+', ','] }} />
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
