/** Personal settings and release notes use the independent desktop broker. */
import React, { useEffect, useState } from 'react'
import { SETTINGS_CSS } from 'vora-preferences:controls'
import { ChangelogList, compareVersions, UPDATES_CSS } from 'vora-preferences:changes'
import { version } from '../../../release.json'
import { Button } from '../../../packages/ui/index.jsx'
import { SettingAlert } from '../../../packages/ui/settings.jsx'
import { UpdateStatus } from '../updates/index.jsx'
import { About } from './About.jsx'
import { Rules } from './Rules.jsx'
import './preferences.css'

const labels = {
  zh: { changes: '更新日志', version: '当前版本', fail: '读取失败，请重试', retry: '重试', loading: '正在加载' },
  en: { changes: 'Changelog', version: 'Current version', fail: 'Could not load this. Try again', retry: 'Retry', loading: 'Loading' },
}

/** @returns {React.ReactElement} What the user says of themself, what Vora learned, and the rules partners follow. */
export function Personalization({ lang, notify }) {
  return <>
    <About {...{ lang, notify }} />
    <Rules {...{ lang, notify }} />
  </>
}

/** @returns {React.ReactElement} The update state and published release notes through the running Vora release. */
export function Changes({ lang, notify }) {
  const t = labels[lang]
  const [entries, setEntries] = useState(null)
  const [failed, setFailed] = useState(false)
  const read = () => {
    setFailed(false)
    window.vora.request('preferences/changes', {}).then(rows => setEntries(rows.filter(entry => compareVersions(entry.version, version) <= 0)), () => setFailed(true))
  }
  useEffect(read, [])
  return <div className="dshp-section pref-hub">
    <style>{SETTINGS_CSS + UPDATES_CSS}</style>
    <UpdateStatus lang={lang} label={t.version} notify={notify} />
    {failed ? <SettingAlert action={<Button size="sm" variant="ghost" onClick={read}>{t.retry}</Button>}>{t.fail}</SettingAlert>
      : entries ? <section aria-label={t.changes}><ChangelogList entries={entries} /></section> : <p className="setting-empty" role="status">{t.loading}</p>}
  </div>
}
