/** Vora 移动端: whether phones may use this computer's partners, what keeps it reachable, and the phones signed in. */
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ApiError } from '../../../packages/client-api/index.mjs'
import { Icon } from '../../../packages/icons/index.jsx'
import { Button } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingItem, SettingRow, Switch } from '../../../packages/ui/settings.jsx'
import { session } from '../account/index.jsx'
import { askKeychain, needKeychain, useKeychain } from '../keychain/store.mjs'
import { strings } from '../locale.mjs'
import { labels, lastSeen, problemOf } from './labels.mjs'

/** @returns {Promise<any>} The answer of the desktop process, whose failures come with the words to show. */
export const request = (operation, payload = {}) => window.vora.request('desktop/remote/' + operation, payload).catch(error => { throw new ApiError(error.code) })
const accountOf = () => session.getSnapshot().session

/** The phones signed in to this account, read again whenever one comes or goes. */
function usePhones(signedIn, view) {
  const [state, setState] = useState({ phones: null, error: '' })
  const latest = useRef(0)
  const run = useCallback(async (operation, payload) => {
    const id = ++latest.current
    const phones = await request(operation, payload)
    if (id === latest.current) setState({ phones, error: '' })
  }, [])
  const load = useCallback(() => { run('devices').catch(error => setState(old => ({ ...old, error: error.message }))) }, [run])
  useEffect(() => { if (signedIn) load() }, [signedIn, load, view])
  return { ...state, load, run }
}

function Phones({ t, lang, signedIn, view, email, notify }) {
  const { phones, error, load, run } = usePhones(signedIn, view)
  const [removing, setRemoving] = useState('')
  async function remove({ id }) {
    setRemoving(id)
    try { await run('remove', { id }) } catch (failure) { notify(failure.message); load() }
    setRemoving('')
  }
  return <SettingGroup title={t.phones}>
    {phones === null && !error && <p className="setting-empty" role="status">{t.loading}</p>}
    {error && <SettingAlert action={<Button size="sm" onClick={load}>{t.retry}</Button>}>{error}</SettingAlert>}
    {phones?.map(phone => <SettingItem key={phone.id} data-phone={phone.id} mark={<Icon name="phone" size={16} />} name={phone.name}
      sub={phone.online ? '' : lastSeen(t, strings[lang], phone.lastSeenAt)} status={phone.online ? [t.online, 'ok'] : [t.offline, 'off']}
      action={{ label: t.remove, busy: removing === phone.id, run: () => remove(phone) }} />)}
    {phones?.length === 0 && <p className="setting-empty">{t.empty(email)}</p>}
  </SettingGroup>
}

/**
 * The connection as the desktop process sees it, the same wherever it is shown.
 * @param {string} lang Interface language.
 * @param {(message: string) => void} notify Shows a passing message.
 * @param {object} [options] `leave` clears the way for the sign-in stage; `prefix` begins the IDs of the switches; `visible` is whether the user is on it.
 * @returns {{ view: object | null, email?: string, run: Function, toggle: Function, enabled: (hint?: string) => React.ReactNode }} `enabled` draws
 *   the main switch with what is wrong and the one thing to do about it; `hint` stands there while nothing is.
 */
export function useRemote(lang, notify, { leave = () => {}, prefix = 'remote-', visible = true } = {}) {
  const t = labels[lang]
  const account = useSyncExternalStore(session.subscribe, accountOf)
  const { state: keys } = useKeychain()
  const [view, setView] = useState(null)
  const [saving, setSaving] = useState('')
  useEffect(() => {
    // The system's own page may have changed whether the app opens at login.
    const read = () => { request('get').then(setView, error => notify(error.message)) }
    read()
    window.addEventListener('focus', read)
    const off = window.vora.subscribe(event => { if (event.type === 'desktop.remote') setView(event.view) })
    return () => { window.removeEventListener('focus', read); off() }
  }, [])
  const withheld = Boolean(view?.enabled) && view.state === 'locked' && keys === 'ask'
  useEffect(() => { if (visible && withheld) needKeychain('phone') }, [visible, withheld])
  const run = (operation, payload) => request(operation, payload).catch(error => notify(error.message))
  async function set(key, value) {
    setSaving(key)
    let kept = true
    try {
      const next = await request('set', { [key]: value })
      setView(next)
      if (key === 'enabled' && next.state === 'locked') askKeychain('phone')
    }
    catch (error) { notify(key === 'openAtLogin' ? t.loginFailed : error.message); kept = false; await request('get').then(setView, () => {}) }
    setSaving('')
    return kept
  }
  const toggle = (key, props) => <Switch id={prefix + key} label={t[key]} checked={Boolean(view?.[key])} busy={saving === key} onChange={value => set(key, value)} {...props} />
  const actions = {
    signIn() { leave(); session.requestSignIn() },
    // Vora hands out what phones need only while signing in.
    async signInAgain() { await session.signOut(); leave() },
    relaunch: () => window.vora.request('desktop/relaunch').catch(error => notify(error.code === 'busy' ? t.busy : t.relaunchFailed)),
    allow: () => askKeychain('phone'),
    reconnect: () => run('retry').then(next => next && setView(next)),
  }
  function enabled(hint = t.enabledHint) {
    const problem = view && problemOf(view, account?.status === 'signed-in', keys)
    const [message, label, action] = problem ? t.problems[problem] : []
    return <SettingRow label={t.enabled} hint={message && !view.enabled ? message : view?.state === 'offline' ? t.unreachable : hint} error={view?.enabled && message}>
      {action && <Button onClick={actions[action]}>{label}</Button>}
      {toggle('enabled', { disabled: !view || !view.signedIn && !view.enabled })}
    </SettingRow>
  }
  return { view, email: account?.account?.email, run, toggle, enabled }
}

/** @param {object} props The page of the settings; `close` leaves them for the sign-in stage. */
export function Remote({ lang, notify, close }) {
  const t = labels[lang]
  const { view, email, run, toggle, enabled } = useRemote(lang, notify, { leave: close })
  if (!view) return <p className="setting-empty" role="status">{t.loading}</p>
  return <>
    {enabled()}
    {view.enabled && <>
      <SettingRow label={t.awakeOnPower} hint={view.hasBattery && t.lid}>{toggle('awakeOnPower')}</SettingRow>
      {view.hasBattery && <SettingRow label={t.awakeOnBattery}>{toggle('awakeOnBattery')}</SettingRow>}
    </>}
    <SettingRow label={t.openAtLogin} error={view.loginBlocked && t.loginBlocked}>
      {view.loginBlocked && <Button onClick={() => run('login-settings')}>{t.systemSettings}</Button>}
      {toggle('openAtLogin')}
    </SettingRow>
    {view.signedIn && <Phones {...{ t, lang, view, notify, email }} signedIn={view.signedIn} />}
  </>
}
