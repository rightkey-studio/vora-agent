/** Says why macOS is about to ask for the keychain, before it does. */
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Button, Dialog, useToast } from '../../../packages/ui/index.jsx'
import { allow, follow, needKeychain, postpone, useKeychain } from './store.mjs'
import './keychain.css'

const labels = {
  zh: {
    title: { phone: '授权后即可连接手机', canvas: '授权后即可读取画布', models: '授权后即可使用 Vora 模型' }, later: '稍后', next: '继续', failed: '没有成功，请重试',
    points: [['lock', '登录信息由系统钥匙串保护'], ['key', '输入这台 Mac 的开机密码，Vora Agent 看不到'], ['check', '选「始终允许」，当前版本不再询问']],
  },
  en: {
    title: { phone: 'Allow access to connect phones', canvas: 'Allow access to read canvases', models: 'Allow access to use Vora models' }, later: 'Later', next: 'Continue', failed: 'That did not work. Try again',
    points: [['lock', 'The system keychain protects your sign-in'], ['key', 'Enter this Mac’s password. Vora Agent never sees it'], ['check', 'Choose Always Allow, and this version will not ask again']],
  },
}

/** Mounted once, over the app. It waits while `held`: another guide has the window. */
export function Keychain({ lang, held }) {
  const t = labels[lang], notify = useToast()
  const { reason } = useKeychain()
  const [busy, setBusy] = useState(false)
  // The words stay while the dialog leaves.
  const last = useRef('phone')
  if (reason) last.current = reason
  useEffect(() => {
    const off = window.vora.subscribe(event => {
      if (event.type === 'desktop.keychain') follow(event.view)
      if (event.type === 'desktop.keychain.needed') needKeychain(event.reason)
    })
    window.vora.request('desktop/keychain/get').then(follow, () => {})
    return off
  }, [])
  async function proceed() {
    setBusy(true)
    try { await allow() } catch { notify(t.failed) }
    setBusy(false)
  }
  return <Dialog open={Boolean(reason) && !held} className="keychain" title={t.title[last.current]} closeLabel={t.later} onOpenChange={open => { if (!open && !busy) postpone() }} footer={<>
    <Button disabled={busy} onClick={postpone}>{t.later}</Button>
    <Button id="keychain-continue" variant="primary" data-autofocus="" busy={busy} onClick={proceed}>{t.next}</Button>
  </>}>
    <ul>{t.points.map(([icon, text]) => <li key={icon}><Icon name={icon} size={16} />{text}</li>)}</ul>
  </Dialog>
}
