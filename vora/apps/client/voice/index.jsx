/** 语音: the models that work on this computer, the service live calls run on, and the microphone both listen with. */
import React, { useEffect, useState } from 'react'
import { Button, Select, useToast } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingNotice, SettingRow, Switch } from '../../../packages/ui/settings.jsx'
import { MossAbout } from './About.jsx'
import { Calls } from './Calls.jsx'
import { askForKey, readKey, saveKey, useKey } from './key.mjs'
import { chooseMicrophone, chosenMicrophone, cleaning, microphones, setCleaning } from './microphone.mjs'
import { chooseRecognizer, chosenRecognizer, recognizer, speech } from './model.mjs'
import { ModelBar, size, tellModel } from './ModelDialog.jsx'
import { explain } from './reasons.mjs'

const labels = {
  zh: { trial: '实验性功能，可能不稳定。测试期间开放了全部设置，有些可能不起作用，之后会精简。', key: 'MOSS 密钥', recognizer: '语音输入的识别方式', local: '本机', moss: 'MOSS', localHint: '边说边出字，免费，声音不上传', mossHint: '说完再转成文字，费用由 MOSS 从你的账户里扣', model: '语音识别模型', speech: '语音消息模型', missing: total => `约 ${total}，只需下载一次`, downloaded: total => `已下载，占用 ${total}`, drop: '删除', cancel: '取消下载', none: '实时通话需要，语音输入选了 MOSS 时也需要', kept: '已填写，费用由 MOSS 从你的账户里扣', fill: '填写', renew: '更换', remove: '移除', microphone: '麦克风', system: '跟随系统', echoCancellation: '回声消除', noiseSuppression: '降噪', autoGainControl: '自动调节音量', later: '下次打开麦克风时生效', loading: '读取中', retry: '重试' },
  en: { trial: 'Experimental, and may be unstable. Every setting is open while we test, and some may have no effect. We will trim them later.', key: 'MOSS key', recognizer: 'Voice input recognition', local: 'This computer', moss: 'MOSS', localHint: 'Writes while you speak, free of charge, nothing is uploaded', mossHint: 'Transcribes once you stop. MOSS charges your own account', model: 'Speech model', speech: 'Voice message model', missing: total => `About ${total}, downloaded once`, downloaded: total => `Downloaded, ${total}`, drop: 'Delete', cancel: 'Cancel download', none: 'Needed for live calls, and for voice input when set to MOSS', kept: 'Added. MOSS charges your own account', fill: 'Add', renew: 'Replace', remove: 'Remove', microphone: 'Microphone', system: 'System default', echoCancellation: 'Echo cancellation', noiseSuppression: 'Noise suppression', autoGainControl: 'Automatic gain', later: 'Applies the next time the microphone opens', loading: 'Loading', retry: 'Retry' },
}
// A choice needs a value of its own; an empty one is not allowed.
const SYSTEM = 'system'

function Microphone({ t }) {
  const [rows, setRows] = useState([])
  const [chosen, setChosen] = useState(chosenMicrophone)
  useEffect(() => {
    const { mediaDevices } = navigator
    const read = () => { microphones().then(setRows, () => setRows([])) }
    read()
    mediaDevices.addEventListener('devicechange', read)
    return () => mediaDevices.removeEventListener('devicechange', read)
  }, [])
  return <SettingRow label={t.microphone}><Select id="voice-microphone" aria-label={t.microphone} value={rows.some(row => row.id === chosen) ? chosen : SYSTEM}
    options={[{ value: SYSTEM, label: t.system }, ...rows.map(({ id, name }) => ({ value: id, label: name }))]}
    onValueChange={value => { const id = value === SYSTEM ? '' : value; chooseMicrophone(id); setChosen(id); return true }} /></SettingRow>
}

function Cleaning({ t }) {
  const [on, setOn] = useState(cleaning)
  return Object.keys(on).map(key => <SettingRow key={key} label={t[key]} hint={key === 'echoCancellation' ? t.later : undefined}>
    <Switch label={t[key]} checked={on[key]} onChange={value => { setCleaning({ [key]: value }); setOn(cleaning()); return true }} /></SettingRow>)
}

/** A model that works on this computer: how it stands, and downloading or deleting it. */
function Model({ id, label, store, t, lang }) {
  const state = store.use(), { model } = state, { busy, text, trouble, action } = tellModel(state, lang)
  const ready = model?.phase === 'ready', total = model && size(model.total)
  const line = trouble ? '' : ready ? t.downloaded(total) : text || t.missing(total), bar = model && !ready && model.phase !== 'queued' && (busy || model.loaded > 0)
  return <SettingRow id={id} label={label} error={trouble}
    hint={model && (line || bar) ? <>{line}{bar && <ModelBar title={label} text={line || trouble} model={model} />}</> : undefined}>
    {busy ? <Button onClick={store.remove}>{t.cancel}</Button> : <>
      {(model?.loaded > 0 || model?.reason) && <Button onClick={store.remove}>{ready ? t.drop : t.cancel}</Button>}
      {!ready && <Button variant="primary" onClick={model ? () => store.download() : () => store.read().catch(() => {})} disabled={!model && !trouble}>{action}</Button>}
    </>}
  </SettingRow>
}

function Recognition({ t, lang }) {
  const [chosen, setChosen] = useState(chosenRecognizer)
  const { model } = recognizer.use(), { model: spoken } = speech.use()
  useEffect(() => { for (const store of [recognizer, speech]) store.read().catch(() => {}) }, [])
  return <>
    <SettingRow label={t.recognizer} hint={chosen === 'local' ? t.localHint : t.mossHint}><Select id="voice-recognizer" aria-label={t.recognizer} value={chosen}
      options={[{ value: 'local', label: t.local }, { value: 'moss', label: t.moss }]} onValueChange={id => { chooseRecognizer(id); setChosen(id); return true }} /></SettingRow>
    {(chosen === 'local' || model?.loaded > 0) && <Model id="voice-model" label={t.model} store={recognizer} {...{ t, lang }} />}
    {spoken?.phase !== 'unsupported' && <Model id="voice-speech" label={t.speech} store={speech} {...{ t, lang }} />}
  </>
}

function Service({ t, lang }) {
  const notify = useToast(), configured = useKey()
  const [failed, setFailed] = useState('')
  const load = () => { setFailed(''); readKey().catch(({ code }) => setFailed(explain(lang, code))) }
  useEffect(load, [])
  if (configured === null) return failed ? <SettingAlert action={<Button size="sm" onClick={load}>{t.retry}</Button>}>{failed}</SettingAlert> : <p className="setting-empty" role="status">{t.loading}</p>
  return <>
    <SettingRow label={t.key} help={<MossAbout lang={lang} />} hint={configured ? t.kept : t.none}>
      {configured && <Button onClick={() => saveKey(null).catch(({ code }) => notify(explain(lang, code)))}>{t.remove}</Button>}
      <Button id="voice-key-edit" variant={configured ? 'secondary' : 'primary'} onClick={() => askForKey()}>{configured ? t.renew : t.fill}</Button>
    </SettingRow>
    <Microphone t={t} />
    <Cleaning t={t} />
    <Calls lang={lang} />
  </>
}

export function Voice({ lang }) {
  const t = labels[lang]
  return <><SettingNotice>{t.trial}</SettingNotice><Recognition {...{ t, lang }} /><Service {...{ t, lang }} /></>
}
