/** What the user says of themself, and what Vora understood of them, for every partner and every conversation. */
import React, { useEffect, useState } from 'react'
import { Button, Textarea, Tooltip } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, Switch, TextField } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { SettingGuide } from '../guides/index.jsx'
import { SavedText, savedKeys, useSavedText } from '../../../packages/ui/saving.jsx'

const labels = {
  zh: { title: '关于我', hint: '所有伙伴和对话都会知道', name: '怎么称呼你', unnamed: '例如：小周', about: '习惯和偏好', example: '例如：先说结论，用中文回答；我是做产品的，不用解释基础概念',
    failed: '读取失败，请重试。', saveFailed: '保存失败，请重试。', long: count => `不能超过 ${count} 个字`, retry: '重试',
    learned: 'Vora 了解到的', learnedHint: '从你说过的话里整理', learnedHelp: '每天最多整理一次，由快速模型来做。每条都可以改，删掉的不会再写。', none: '还没有内容', remove: '删除', line: index => `第 ${index} 条` },
  en: { title: 'About me', hint: 'Every partner and conversation knows this', name: 'What to call you', unnamed: 'For example: Alex', about: 'Habits and preferences', example: 'For example: conclusions first; I work in product, so skip the basics',
    failed: 'Could not load this. Try again.', saveFailed: 'Could not save. Try again.', long: count => `Use at most ${count} characters`, retry: 'Retry',
    learned: 'What Vora learned', learnedHint: 'Summed up from what you wrote', learnedHelp: 'The quick model does this at most once a day. You can edit every line, and deleted ones do not return.', none: 'Nothing yet', remove: 'Delete', line: index => `Line ${index}` },
}
const NAME_MAX = 40
const ABOUT_MAX = 4000
const LINE_MAX = 120

function Line({ label, value, onSave, onRemove, remove }) {
  const { text, error, mark, change, settle, reset } = useSavedText(value, onSave)
  return <li>
    <Textarea aria-label={label} rows={1} maxLength={LINE_MAX} value={text} aria-invalid={error ? true : undefined}
      onChange={event => change(event.target.value)} onBlur={() => text.trim() ? settle() : reset()}
      onKeyDown={savedKeys(() => text.trim() ? settle() : reset(), true)} />
    {mark}
    <Tooltip label={remove}><Button size="icon" variant="ghost" aria-label={remove + ' ' + label} onClick={onRemove}><Icon name="close" size={14} /></Button></Tooltip>
    {error && <small role="alert" className="partner-error">{error}</small>}
  </li>
}

/** @returns {React.ReactElement} The name the user goes by, the account's until they give one, a free text, and the lines Vora learned. */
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
    try { setUser(await window.vora.request('partners/user/set', changes)) }
    catch { throw Error('') }
    window.dispatchEvent(new Event('vora:user-change'))
  }
  const learn = (operation, payload) => window.vora.request('partners/user/learned/' + operation, payload).then(setUser)
  const learned = user?.learned
  return <><SettingGroup title={t.title} hint={t.hint} help={<SettingGuide name="shared" lang={lang} />} className="pref-about">
    {failed && <SettingAlert action={<Button size="sm" variant="ghost" onClick={read}>{t.retry}</Button>}>{t.failed}</SettingAlert>}
    {user && <>
      <TextField id="user-name" label={t.name} value={user.name} placeholder={user.accountName || t.unnamed}
        validate={name => name.length > NAME_MAX ? t.long(NAME_MAX) : ''}
        onCommit={name => save({ name })} />
      <SavedText label={t.about} rows={4} maxLength={ABOUT_MAX} placeholder={t.example} value={user.about} onSave={about => save({ about })} />
    </>}
  </SettingGroup>
  {learned && <SettingGroup title={t.learned} hint={t.learnedHint} help={t.learnedHelp} className="pref-learned" action={<Switch label={t.learned} checked={learned.enabled}
    onChange={enabled => learn('enabled', { enabled }).catch(() => { notify(t.saveFailed); return false })} />}>
    {learned.enabled && (learned.items.length ? <ul>{learned.items.map((item, index) => <Line key={item.id} label={t.line(index + 1)} value={item.text} remove={t.remove}
      onSave={text => learn('set', { id: item.id, text }).catch(() => { throw Error('') })} onRemove={() => learn('remove', { id: item.id }).catch(() => notify(t.saveFailed))} />)}</ul>
      : <p className="setting-empty">{t.none}</p>)}
  </SettingGroup>}</>
}
