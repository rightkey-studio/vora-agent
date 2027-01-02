/** Vora among the keys: its models for an account they are open to, for everyone else what is to come. */
import React, { useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { Avatar } from 'vora-account:entry'
import { Meter, VoraRow } from 'vora-account:models'
import { modelSession, session } from '../account/index.jsx'
import { engineSetup as setup } from '../setup/session.mjs'
import { SettingItem } from '../../../packages/ui/settings.jsx'
import { ModelList, ModelSources } from './ModelList.jsx'

const labels = {
  zh: { name: 'Vora 模型', about: '内测期间不扣积分', again: '退出 Vora 账号再登录后可用', open: '内测', needs: '要登录', today: '今日用量', resets: '0 点恢复' },
  en: { name: 'Vora models', about: 'No credits are charged during the beta', again: 'Sign out of Vora and in again to use them', open: 'Beta', needs: 'Sign in', today: 'Today', resets: 'resets at midnight, Beijing time' },
}

export function VoraModels({ lang }) {
  const t = labels[lang], { sources } = useContext(ModelSources)
  const { session: current } = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const account = current?.status === 'signed-in' ? current.account : null
  const [view, setView] = useState(null)
  // Who may use them, and how much is used, is asked each time the page opens and for each account.
  useEffect(() => {
    let gone = false
    window.vora.request('preferences/vora', {}).then(next => {
      if (gone) return
      setView(next)
      if (next.state !== 'open') return
      void modelSession.refresh()
      void setup.readDefaults()
    }, () => {})
    return () => { gone = true }
  }, [account?.id])
  if (!account || view?.state !== 'open' && view?.state !== 'sign-in') return <VoraRow session={session} SourceRow={SettingItem} />
  const open = view.state === 'open', own = sources.filter(source => source.engine === 'dsh' && source.id === 'vora')
  return <SettingItem data-provider="vora" mark={<Avatar account={account} />} name={t.name} sub={open ? t.about : t.again} status={open ? [t.open, 'ok'] : [t.needs, 'warn']}>
    {open && (own.length > 0 || view.usage) ? <>
      {view.usage && <section className="model-quota" aria-label={t.today}><Meter label={t.today} usedPercent={view.usage.usedPercent} note={t.resets} lang={lang} /></section>}
      <ModelList sources={own} />
    </> : null}
  </SettingItem>
}
