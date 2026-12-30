/** The account pill at the foot of the sidebar and its menu: what the account holds, the settings changed most, and the way to the rest (DESIGN.md §7.1). */
import React, { useRef, useState } from 'react'
import { Avatar, CreditIris, signedIn, useSession } from 'vora-account:entry'
import { Menu, Segmented, useToast } from '../../../packages/ui/index.jsx'
import { Beta } from '../beta.jsx'
import { calls, onLine, useCall } from '../call/store.mjs'
import { useCompanion } from '../companion/settings.mjs'
import { shortcutLabel, useGeneral } from '../general/index.jsx'
import { nativeMenuShortcut } from '../general/preferences.mjs'
import { LANGUAGES } from '../languages.mjs'
import { Contact } from '../help/Contact.jsx'
import { DOCS, LEGAL_LINKS } from '../help/links.mjs'
import { guide } from '../whats-new/state.mjs'
import { session } from './index.jsx'
import './account.css'

const labels = {
  zh: { account: (name, credits) => `账户：${name}${credits ? `，画布积分 ${credits}` : ''}`, guest: '未登录', credits: '画布积分', unread: '暂时读不到',
    theme: '外观', themes: { light: '浅色', dark: '深色', system: '跟随系统' }, language: '语言', companion: '桌面伙伴', call: '实时通话', hangUp: '挂断通话', signIn: '登录', settings: '设置', signOut: '退出登录',
    help: '帮助', docs: '使用文档', shortcuts: '快捷键', log: '更新日志', replay: '重看引导', tour: '新手引导', guide: '这次更新', contact: '联系我们',
    legal: '法律信息', pages: { terms: '用户协议', privacy: '隐私政策', aup: '内容使用规范', licenses: '开源许可' } },
  en: { account: (name, credits) => `Account: ${name}${credits ? `, canvas credits ${credits}` : ''}`, guest: 'Not signed in', credits: 'Canvas credits', unread: 'Unavailable',
    theme: 'Theme', themes: { light: 'Light', dark: 'Dark', system: 'System' }, language: 'Language', companion: 'Companion', call: 'Live call', hangUp: 'Hang up', signIn: 'Sign in', settings: 'Settings', signOut: 'Sign out',
    help: 'Help', docs: 'Documentation', shortcuts: 'Keyboard shortcuts', log: 'Changelog', replay: 'Guides', tour: 'Getting started', guide: 'This update', contact: 'Contact us',
    legal: 'Legal', pages: { terms: 'Terms of Service', privacy: 'Privacy Policy', aup: 'Acceptable Use Policy', licenses: 'Open-source licenses' } },
}

const keysOf = chord => chord ? shortcutLabel(chord).split(' ') : undefined

/** A menu row whose choices all show at once. The row keeps the focus, so the arrow keys have one meaning in it. */
function choice({ icon, label, options, value, onChange }) {
  const step = by => onChange(options[(options.findIndex(option => option.value === value) + by + options.length) % options.length].value)
  return { icon, label, onStep: step, control: <span onMouseDown={event => event.preventDefault()}><Segmented {...{ label, options, value }} onValueChange={onChange} /></span> }
}

/**
 * @param {object} props
 * @param {() => void} props.showSettings Opens the settings.
 * @param {() => void} props.showLog Opens the changelog in them.
 * @param {() => void} props.restart Begins the first-run pages again.
 * @param {(patch: object) => void} props.update Changes application preferences.
 * @param {object} [props.vora] Who is called from here, once the partners are read.
 */
export function AccountButton({ showSettings, showLog, restart, update, vora }) {
  const { preferences, openOutside, showShortcuts } = useGeneral()
  const t = labels[preferences.lang]
  const state = useSession(session)
  const [companion, setCompanion] = useCompanion(useToast())
  const [open, setOpen] = useState(false), [contact, setContact] = useState(false), trigger = useRef(null)
  const calling = onLine(useCall())
  const account = signedIn(state) ? state.session.account : null
  const name = account?.name ?? t.guest
  // A balance Vora did not answer with is not 0.
  const credits = account && (Number.isFinite(state.session.credits) ? state.session.credits.toLocaleString('en-US') : t.unread)
  /** What opens over the page gives the focus back to the account, not to a row that has gone. */
  const opens = show => { trigger.current.focus({ preventScroll: true }); show() }
  const help = [
    { icon: 'book', label: t.docs, outside: true, onSelect: () => openOutside(DOCS) },
    { icon: 'command', label: t.shortcuts, keys: keysOf(preferences.shortcuts.shortcuts), onSelect: () => opens(showShortcuts) },
    { icon: 'history', label: t.log, onSelect: showLog },
    { icon: 'sparkles', label: t.replay, items: [{ label: t.tour, onSelect: restart }, { label: t.guide, onSelect: guide.replay }] },
    { separator: true },
    { icon: 'support', label: t.contact, onSelect: () => opens(() => setContact(true)) },
    { icon: 'legal', label: t.legal, items: Object.entries(LEGAL_LINKS).map(([id, url]) => ({ label: t.pages[id], outside: true, onSelect: () => openOutside(url) })) },
  ]
  const items = [
    ...(account ? [{ heading: <span className="account-credits"><CreditIris size={16} /><span>{t.credits}</span><b>{credits}</b></span> }]
      : [{ icon: 'signIn', label: t.signIn, onSelect: session.requestSignIn }]),
    { separator: true },
    choice({ icon: 'paint', label: t.theme, options: Object.entries(t.themes).map(([value, label]) => ({ value, label })), value: preferences.theme, onChange: theme => update({ theme }) }),
    choice({ icon: 'globe', label: t.language, options: LANGUAGES, value: preferences.lang, onChange: lang => update({ lang }) }),
    { icon: 'smile', label: t.companion, badge: <Beta of="companion" />, on: Boolean(companion?.enabled), disabled: !companion, onSelect: value => setCompanion('enabled', value) },
    { separator: true },
    calling ? { icon: 'callEnd', label: t.hangUp, onSelect: calls.hangUp } : { icon: 'call', label: t.call, badge: <Beta of="call" />, disabled: !vora, onSelect: () => calls.start(vora) },
    { icon: 'help', label: t.help, items: help },
    { icon: 'settings', label: t.settings, keys: keysOf(preferences.shortcuts.settings || (nativeMenuShortcut('Comma') && 'Comma')), onSelect: () => showSettings() },
    ...(account ? [{ icon: 'signOut', label: t.signOut, disabled: state.busy === 'sign-out', onSelect: session.signOut }] : []),
  ]
  return <div className="vora-account" data-open={open ? '' : undefined}>
    <Menu side="top" className="account-menu" items={items} open={open} onOpenChange={setOpen}
      trigger={<button ref={trigger} type="button" id="settings" className="vora-account-trigger" aria-label={t.account(name, credits)}>
        {account && <span className="vora-account-credits"><CreditIris size={16} /></span>}</button>} />
    <Avatar account={account} />
    <span className="vora-account-name">{name}</span>
    <Contact lang={preferences.lang} open={contact} onOpenChange={setContact} />
  </div>
}
