/** What the user says of themself, for every partner and every conversation. */
import React, { useEffect, useState } from 'react'
import { Button } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, TextField } from '../../../packages/ui/settings.jsx'
import { SavedText } from '../partners/parts.jsx'

const labels = {
  zh: { title: '关于我', hint: '所有伙伴和对话都会知道', name: '怎么称呼你', unnamed: '例如：小周', about: '习惯和偏好', example: '例如：先说结论，用中文回答；我是做产品的，不用解释基础概念',
    failed: '读取失败，请重试。', saveFailed: '保存失败，请重试。', long: count => `不能超过 ${count} 个字`, retry: '重试' },
  en: { title: 'About me', hint: 'Every partner and conversation knows this', name: 'What to call you', unnamed: 'For example: Alex', about: 'Habits and preferences', example: 'For example: conclusions first; I work in product, so skip the basics',
    failed: 'Could not load this. Try again.', saveFailed: 'Could not save. Try again.', long: count => `Use at most ${count} characters`, retry: 'Retry' },
}
const NAME_MAX = 40
const ABOUT_MAX = 4000

/** @returns {React.ReactElement} The name the user goes by, the account's until they give one, and a free text. */
export function About({ lang, notify }) {
  const t = labels[lang] ?? labels.zh
  const [user, setUser] = useState(null)
  const [failed, setFailed] = useState(false)
  const read = () => {
    setFailed(false)
    window.vora.request('partners/user', {}).then(setUser, () => setFailed(true))
  }
  useEffect(read, [])
  async function save(changes) {
    setUser(await window.vora.request('partners/user/set', changes))
    window.dispatchEvent(new Event('vora:user-change'))
  }
  return <SettingGroup title={t.title} hint={t.hint} className="pref-about">
    {failed && <SettingAlert action={<Button size="sm" variant="ghost" onClick={read}>{t.retry}</Button>}>{t.failed}</SettingAlert>}
    {user && <>
      <TextField id="user-name" label={t.name} value={user.name} placeholder={user.accountName || t.unnamed}
        validate={name => name.length > NAME_MAX ? t.long(NAME_MAX) : ''}
        onCommit={name => save({ name }).catch(() => notify(t.saveFailed))} />
      <SavedText label={t.about} rows={4} maxLength={ABOUT_MAX} placeholder={t.example} value={user.about} onSave={about => save({ about })} />
    </>}
  </SettingGroup>
}
