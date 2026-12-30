/** The account pill at the foot of the sidebar and its menu: what the account holds, the settings changed most, and the way to the rest (DESIGN.md §7.1). */
import React, { useState } from 'react'
import { Avatar, CreditIris, signedIn, useSession } from 'vora-account:entry'
import { Menu, Segmented, useToast } from '../../../packages/ui/index.jsx'
import { Beta } from '../beta.jsx'
import { calls, onLine, useCall } from '../call/store.mjs'
import { useCompanion } from '../companion/settings.mjs'
import { shortcutLabel, useGeneral } from '../general/index.jsx'
import { nativeMenuShortcut } from '../general/preferences.mjs'
import { LANGUAGES } from '../languages.mjs'
import { tour } from '../tour/state.mjs'
import { guide } from '../whats-new/state.mjs'
import { session } from './index.jsx'
import './account.css'

const labels = {
  zh: { account: (name, credits) => `账户：${name}${credits ? `，画布积分 ${credits}` : ''}`, guest: '未登录', credits: '画布积分', unread: '暂时读不到',
    theme: '外观', themes: { light: '浅色', dark: '深色', system: '跟随系统' }, language: '语言', companion: '桌面伙伴', call: '实时通话', hangUp: '挂断通话', tour: '新手引导', guide: '这次更新', signIn: '登录', settings: '设置', signOut: '退出登录' },
  en: { account: (name, credits) => `Account: ${name}${credits ? `, canvas credits ${credits}` : ''}`, guest: 'Not signed in', credits: 'Canvas credits', unread: 'Unavailable',
    theme: 'Theme', themes: { light: 'Light', dark: 'Dark', system: 'System' }, language: 'Language', companion: 'Companion', call: 'Live call', hangUp: 'Hang up', tour: 'Tour', guide: 'What’s new', signIn: 'Sign in', settings: 'Settings', signOut: 'Sign out' },
}

/** A menu row whose choices all show at once. The row keeps the focus, so the arrow keys have one meaning in it. */
function choice({ icon, label, options, value, onChange }) {
  const step = by => onChange(options[(options.findIndex(option => option.value === value) + by + options.length) % options.length].value)
  return { icon, label, onStep: step, control: <span onMouseDown={event => event.preventDefault()}><Segmented {...{ label, options, value }} onValueChange={onChange} /></span> }
}

/**
 * @param {object} props
 * @param {() => void} props.showSettings Opens the settings.
 * @param {(patch: object) => void} props.update Changes application preferences.
 * @param {object} [props.vora] Who is called from here, once the partners are read.
 */
export function AccountButton({ showSettings, update, vora }) {
  const { preferences } = useGeneral()
  const t = labels[preferences.lang]
  const state = useSession(session)
  const [companion, setCompanion] = useCompanion(useToast())
  const [open, setOpen] = useState(false)
  const calling = onLine(useCall())
  const account = signedIn(state) ? state.session.account : null
  const name = account?.name ?? t.guest
  // A balance Vora did not answer with is not 0.
  const credits = account && (Number.isFinite(state.session.credits) ? state.session.credits.toLocaleString('en-US') : t.unread)
  const keys = shortcutLabel(preferences.shortcuts.settings || (nativeMenuShortcut('Comma') && 'Comma'))
  const items = [
    ...(account ? [{ heading: <span className="account-credits"><CreditIris size={16} /><span>{t.credits}</span><b>{credits}</b></span> }]
      : [{ icon: 'signIn', label: t.signIn, onSelect: session.requestSignIn }]),
    { separator: true },
    choice({ icon: 'paint', label: t.theme, options: Object.entries(t.themes).map(([value, label]) => ({ value, label })), value: preferences.theme, onChange: theme => update({ theme }) }),
    choice({ icon: 'globe', label: t.language, options: LANGUAGES, value: preferences.lang, onChange: lang => update({ lang }) }),
    { icon: 'smile', label: t.companion, badge: <Beta of="companion" />, on: Boolean(companion?.enabled), disabled: !companion, onSelect: value => setCompanion('enabled', value) },
    { separator: true },
    calling ? { icon: 'callEnd', label: t.hangUp, onSelect: calls.hangUp } : { icon: 'call', label: t.call, badge: <Beta of="call" />, disabled: !vora, onSelect: () => calls.start(vora) },
    { icon: 'help', label: t.tour, onSelect: tour.replay },
    { icon: 'sparkles', label: t.guide, onSelect: guide.replay },
    { icon: 'settings', label: t.settings, keys: keys ? keys.split(' ') : undefined, onSelect: () => showSettings() },
    ...(account ? [{ icon: 'signOut', label: t.signOut, disabled: state.busy === 'sign-out', onSelect: session.signOut }] : []),
  ]
  return <div className="vora-account" data-open={open ? '' : undefined}>
    <Menu side="top" className="account-menu" items={items} open={open} onOpenChange={setOpen}
      trigger={<button type="button" id="settings" className="vora-account-trigger" aria-label={t.account(name, credits)}>
        {account && <span className="vora-account-credits"><CreditIris size={16} /></span>}</button>} />
    <Avatar account={account} />
    <span className="vora-account-name">{name}</span>
  </div>
}
