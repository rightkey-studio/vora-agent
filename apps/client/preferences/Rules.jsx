/** The rules every partner reads before it answers, and the ones only Vora reads. Each can be rewritten and put back. */
import React, { useEffect, useRef, useState } from 'react'
import { Button, Textarea } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingItem } from '../../../packages/ui/settings.jsx'
import { SaveTail, savedKeys, useSavedText } from '../../../packages/ui/saving.jsx'

const labels = {
  zh: { everyone: '所有伙伴的规则', vora: 'Vora 的规则',
    everyoneHelp: '伙伴每次回答前都会读这些规则，用哪个引擎都一样，改完下一条消息就生效。各自的性格在伙伴设置里改。',
    voraHelp: '只有 Vora 在它自己的对话里会读。项目里的对话和其他伙伴不读。',
    changed: '已修改', reset: '恢复默认', failed: '读取失败，请重试', saveFailed: '没有保存成功，请重试', retry: '重试', loading: '正在加载', text: '规则内容' },
  en: { everyone: 'Rules for every partner', vora: 'Rules for Vora',
    everyoneHelp: 'Partners read these before every reply, whichever engine they run on. A change applies from your next message. Each one’s character is set in its partner settings.',
    voraHelp: 'Only Vora reads these, in its own chat. Project chats and other partners do not.',
    changed: 'Changed', reset: 'Restore default', failed: 'Could not load this. Try again', saveFailed: 'Not saved. Try again', retry: 'Retry', loading: 'Loading', text: 'Rule text',
    // The rules file itself is Chinese; so is the text the model reads.
    rules: {
      partnerPersona: ['Identity and limits', 'Who a partner is, and what it asks you before doing'],
      partnerMemory: ['Memory', 'When to remember something, and how to look up the past'],
      agentRules: ['Getting things done', 'Pick up where it stopped, and report only what really happened'],
      recordDestination: ['Where notes go', 'Whether something you ask it to note becomes a task or a memory'],
    } },
}
const request = (method, payload = {}) => window.vora.request('preferences/' + method, payload)

function Rule({ t, field, value, onSave, notify }) {
  const saved = useSavedText(value, onSave), { text, error, change, settle, reset } = saved
  const [name, sub] = t.rules?.[field.key] ?? [field.label, field.description]
  const changed = value !== field.default
  return <SettingItem data-rule={field.key} name={name} sub={sub} status={changed && [t.changed, 'off']}>
    <Textarea aria-label={name + ' ' + t.text} rows={6} maxLength={field.maxLength} value={text} aria-invalid={error ? true : undefined}
      onChange={event => change(event.target.value)} onBlur={settle} onKeyDown={savedKeys(settle)} />
    {error && <small role="alert" className="partner-error">{error}</small>}
    <div className="pref-rule-acts">{changed && <Button size="sm" onClick={() => { reset(); onSave('').catch(failure => notify(failure.message)) }}>{t.reset}</Button>}<SaveTail field={saved} /></div>
  </SettingItem>
}

/** @param {object} props Shared locale and the window's notification function. */
export function Rules({ lang, notify }) {
  const t = labels[lang]
  const [assistant, setAssistant] = useState(null)
  const [failed, setFailed] = useState(false)
  const latest = useRef(null)
  const queue = useRef(Promise.resolve())
  function accept({ plugins }) {
    latest.current = plugins.find(plugin => plugin.id === 'assistant')
    setAssistant(latest.current)
  }
  const read = () => {
    setFailed(false)
    request('plugins').then(accept).catch(() => setFailed(true))
  }
  useEffect(read, [])
  // One after another, each on the revision the save before it left. An emptied rule goes back to the shipped text.
  function save(key, text) {
    const next = queue.current.then(async () => accept(await request('configure', { plugin: 'assistant', revision: latest.current.revision, config: { [key]: text } })))
    queue.current = next.catch(() => {})
    return next.catch(() => { throw Error(t.saveFailed) })
  }
  if (failed) return <SettingAlert action={<Button size="sm" variant="ghost" onClick={read}>{t.retry}</Button>}>{t.failed}</SettingAlert>
  if (!assistant) return <p className="setting-empty" role="status">{t.loading}</p>
  const group = (title, help, slot) => <SettingGroup title={title} help={help} className="pref-rules">
    {assistant.schema.fields.filter(field => field.contextSlot?.startsWith(slot)).map(field =>
      <Rule key={field.key} {...{ t, field, notify }} value={assistant.config[field.key]} onSave={text => save(field.key, text)} />)}
  </SettingGroup>
  return <>{group(t.everyone, t.everyoneHelp, 'partner.')}{group(t.vora, t.voraHelp, 'main.')}</>
}
