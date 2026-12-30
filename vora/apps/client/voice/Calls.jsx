/** How calls are held, what goes along with them and what was kept of the last ones. A change reaches the call under way at once. */
import React, { useEffect, useRef, useState } from 'react'
import { Button, Select, Textarea, useToast } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingRow, Slider, Switch } from '../../../packages/ui/settings.jsx'
import { Followed, SaveTail, savedKeys, useSavedText } from '../../../packages/ui/saving.jsx'
import { CALL_LIMITS } from '../../../packages/client-api/voice.mjs'
import { lasted } from '../call/CallCard.jsx'
import { calls, onLine, useCall } from '../call/store.mjs'
import { showCall } from '../call/trace.mjs'
import { CALL_WORDS } from './call-settings.mjs'
import { explain } from './reasons.mjs'
import './voice.css'

const labels = {
  zh: { calls: '通话', help: '大部分修改对正在进行的通话立即生效。开口门槛改回默认、下面带给通话的内容，从下一通开始', context: '带给通话的内容', contextHelp: '这几项原文写进通话的背景资料。通话里看不到的，伙伴仍能在自己的聊天里查到', reset: '恢复默认', retry: '重试', failed: '没有保存成功，请重试',
    log: '通话记录', logHelp: '每通电话带给 MOSS 的上下文、工具、设置和全部事件，只存在这台电脑上，保留最近 30 通', none: '还没有通话', clear: '清空', details: '详情' },
  en: { calls: 'Calls', help: 'Most changes reach a call under way at once. Setting the threshold back to default, and what goes along below, apply from the next call', context: 'What goes along', contextHelp: 'These are written into the background of a call. What is left out the partner can still look up in its own chat', reset: 'Restore default', retry: 'Retry', failed: 'Not saved. Try again',
    log: 'Call log', logHelp: 'The context, tools, settings and every event of each call. Kept on this computer only, the last 30 calls', none: 'No calls yet', clear: 'Clear', details: 'Details' },
}
const SETTLE = 300
const OWN = 'null'

function Manner({ value, lang, onCommit }) {
  const { label, hint } = CALL_WORDS.manner
  const field = useSavedText(value, onCommit, text => text.trim()), { text, error, change, settle } = field
  return <div className="setting-row voice-manner"><div className="setting-text"><span className="vora-kept-name">{label[lang]}<SaveTail field={field} /></span><small>{hint[lang]}</small></div>
    <Textarea id="call-manner" aria-label={label[lang]} rows={3} maxLength={CALL_LIMITS.manner} value={text} aria-invalid={error ? true : undefined}
      onChange={event => change(event.target.value)} onBlur={settle} onKeyDown={savedKeys(settle)} />
    {error && <small role="alert" className="partner-error">{error}</small>}</div>
}

function Log({ lang, t }) {
  const [rows, setRows] = useState(null), call = useCall(), talking = onLine(call)
  useEffect(() => {
    let live = true
    window.vora.request('voice/calls').then(found => { if (live) setRows(found.calls) }, () => { if (live) setRows([]) })
    return () => { live = false }
  }, [call?.id, talking])
  return <SettingGroup title={t.log} help={t.logHelp} action={rows?.length > 0 && !talking && <Button onClick={() => window.vora.request('voice/calls/clear').then(() => setRows([]))}>{t.clear}</Button>}>
    {rows?.length === 0 && <p className="setting-empty">{t.none}</p>}
    {rows?.map(({ id, name, at, lasted: ms }) => <SettingRow key={id} label={name} hint={new Date(at).toLocaleString(lang === 'en' ? 'en' : 'zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + (lang === 'en' ? ', ' : '，') + lasted(ms)}>
      <Button onClick={() => showCall(id)}>{t.details}</Button></SettingRow>)}
  </SettingGroup>
}

export function Calls({ lang }) {
  const t = labels[lang], notify = useToast()
  const [state, setState] = useState(null), [failed, setFailed] = useState('')
  const waiting = useRef({ patch: {}, timer: null, kept: null })
  const load = () => { setFailed(''); window.vora.request('voice/settings').then(setState, ({ code }) => setFailed(explain(lang, code))) }
  function save() {
    const { patch, timer, kept } = waiting.current
    clearTimeout(timer)
    waiting.current = { patch: {}, timer: null, kept: null }
    if (!Object.keys(patch).length) return
    window.vora.request('voice/settings/set', { patch }).then(({ settings, events }) => { calls.tune(settings, events); kept.resolve(true) }, () => { notify(t.failed); load(); kept.resolve(false) })
  }
  useEffect(() => { load(); return save }, [])
  // A slider passes many values on its way. All of them answer with the one save.
  function change(patch) {
    setState(old => ({ ...old, settings: { ...old.settings, ...patch } }))
    clearTimeout(waiting.current.timer)
    const kept = waiting.current.kept ?? Promise.withResolvers()
    waiting.current = { patch: { ...waiting.current.patch, ...patch }, timer: setTimeout(save, SETTLE), kept }
    return kept.promise
  }
  if (!state) return failed ? <SettingAlert action={<Button size="sm" onClick={load}>{t.retry}</Button>}>{failed}</SettingAlert> : null
  const { settings, defaults } = state
  const choose = key => {
    const { label, hint, options } = CALL_WORDS[key]
    return <SettingRow label={label[lang]} hint={hint?.[lang]}><Select id={'call-' + key} aria-label={label[lang]} value={String(settings[key])} options={options.map(([value, zh, en]) => ({ value: String(value), label: lang === 'en' ? en : zh }))}
      onValueChange={value => change({ [key]: value === OWN ? null : options.find(([one]) => String(one) === value)[0] })} /></SettingRow>
  }
  const slide = (key, step) => {
    const { label, unit } = CALL_WORDS[key], [min, max] = CALL_LIMITS[key]
    return <SettingRow label={label[lang]}><Slider id={'call-' + key} label={label[lang]} unit={unit[lang]} {...{ min, max, step }} value={settings[key]} onChange={value => change({ [key]: value })} /></SettingRow>
  }
  const changed = Object.keys(defaults).some(key => settings[key] !== defaults[key])
  return <>
    <SettingGroup title={t.calls} help={t.help} action={changed && <Followed>{follow => <Button onClick={() => follow(() => change(defaults))}>{t.reset}</Button>}</Followed>}>
      {choose('preset')}
      <Manner value={settings.manner} lang={lang} onCommit={async manner => { if (!await change({ manner })) throw Error('') }} />
      {choose('interrupt')}{choose('threshold')}{choose('lead')}{slide('speed', 0.05)}{slide('volume', 1)}{choose('language')}{choose('standby')}
    </SettingGroup>
    <SettingGroup title={t.context} help={t.contextHelp}>
      {['profile', 'memory', 'history'].map(key => <SettingRow key={key} label={CALL_WORDS[key].label[lang]}><Switch id={'call-' + key} label={CALL_WORDS[key].label[lang]} checked={settings[key]} onChange={value => change({ [key]: value })} /></SettingRow>)}
    </SettingGroup>
    <Log {...{ lang, t }} />
  </>
}
