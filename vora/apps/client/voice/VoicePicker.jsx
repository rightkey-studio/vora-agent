/** What a partner sounds like: in the voice messages it sends, and in a live call. Every voice is heard before it is chosen. */
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Button, Input, Segmented, useToast } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingItem, SettingRow } from '../../../packages/ui/settings.jsx'
import { askForKey, useKeyState } from './key.mjs'
import { speech } from './model.mjs'
import { hush, toggle, usePlaying } from './player.mjs'
import { explain, wantsKey } from './reasons.mjs'
import { LANGUAGES, sampleOf, VOICES } from './speakers.mjs'

const GENDERS = { male: '男声', female: '女声' }
// Milliseconds the search rests before it asks.
const REST = 300

/** One voice. `load` brings its sample; without one there is nothing to hear. */
function Voice({ sound, name, sub, load, chosen, onChoose }) {
  const { playing } = usePlaying(sound), notify = useToast()
  return <SettingItem name={name} sub={sub} action={<>
    {load && <Button size="icon" variant="ghost" aria-label={(playing ? '停止试听 ' : '试听 ') + name}
      onClick={() => playing ? hush() : toggle(sound, load).catch(({ code }) => notify(explain('zh', code)))}><Icon name={playing ? 'pause' : 'play'} size={16} /></Button>}
    <Button className="setting-item-button" disabled={chosen} onClick={onChoose}>{chosen ? '使用中' : '使用'}</Button></>} />
}

/** The voice of the messages. The samples come with the app, so they are heard before the model is downloaded. */
function MessageVoices({ partnerId, call, act }) {
  const notify = useToast(), { model } = speech.use()
  const [chosen, setChosen] = useState(null), [language, setLanguage] = useState('zh')
  useEffect(() => { speech.read().catch(() => {}) }, [])
  useEffect(() => { call('voice/speaker', { partnerId }).then(({ speaker }) => setChosen(speaker), ({ code }) => notify(explain('zh', code))) }, [partnerId])
  if (model?.phase === 'unsupported') return null
  return <SettingGroup title="语音消息">
    {chosen && !VOICES.some(voice => voice.id === chosen) && <SettingAlert>原来的音色已经下架，请重新选一个</SettingAlert>}
    <SettingRow label="试听语言" hint="发语音时，说哪种语言跟着内容走"><Segmented label="试听语言" value={language} options={LANGUAGES.map(([value, label]) => ({ value, label }))}
      onValueChange={value => { hush(); setLanguage(value) }} /></SettingRow>
    {VOICES.map(({ id, name, tags }) => <Voice key={id} sound={`${id}-${language}`} name={name} sub={tags[language]} load={async () => sampleOf(id, language)} chosen={chosen === id}
      onChoose={async () => { const saved = await act('voice/speaker/set', { partnerId, speaker: id }); if (saved) setChosen(saved.speaker) }} />)}
  </SettingGroup>
}

/** The voice of the calls: MOSS's public ones. */
function CallVoices({ partnerId, call, act }) {
  const notify = useToast(), { changes } = useKeyState()
  const [chosen, setChosen] = useState(null)
  const [query, setQuery] = useState('')
  const [list, setList] = useState({ voices: null, next: null, error: '' })
  const [more, setMore] = useState(false)
  const round = useRef(0)

  async function read(after) {
    const own = ++round.current
    try {
      const { voices, next } = await call('voice/voices', { ...(query.trim() && { keyword: query.trim() }), ...(after && { after }) })
      if (own === round.current) setList(old => ({ voices: after ? [...old.voices, ...voices] : voices, next, error: '' }))
    } catch ({ code }) { if (own === round.current) setList(old => ({ ...old, error: code })) }
  }
  useEffect(() => { call('voice/partner', { partnerId }).then(({ voice }) => setChosen(voice), ({ code }) => notify(explain('zh', code))) }, [partnerId])
  // Also once another key was entered.
  useEffect(() => {
    const timer = setTimeout(() => read(), query ? REST : 0)
    return () => { clearTimeout(timer); round.current++ }
  }, [query, changes])

  async function choose(voice) {
    const saved = await act('voice/partner/set', { partnerId, voice: voice && { id: voice.id, name: voice.name } })
    if (saved) setChosen(saved.voice)
  }
  const { voices, next, error } = list
  return <SettingGroup title="实时通话">
    <SettingRow label="当前音色" hint={chosen ? undefined : '由 MOSS 决定'}>{chosen && <><span>{chosen.name}</span><Button onClick={() => choose(null)}>恢复默认</Button></>}</SettingRow>
    {error ? <SettingAlert action={wantsKey(error) ? <Button size="sm" onClick={() => askForKey()}>填写密钥</Button> : <Button size="sm" onClick={() => read()}>重试</Button>}>{explain('zh', error)}</SettingAlert> : <>
      <Input type="search" aria-label="搜索通话音色" placeholder="搜索音色" value={query} onChange={event => setQuery(event.target.value)} />
      {!voices && <p className="setting-empty" role="status">读取中</p>}
      {voices?.map(voice => <Voice key={voice.id} sound={'call:' + voice.id} name={voice.name} sub={[GENDERS[voice.gender], ...voice.tags].filter(Boolean).join('、')}
        load={voice.preview && (() => call('voice/preview', { id: voice.id }))} chosen={chosen?.id === voice.id} onChoose={() => choose(voice)} />)}
      {voices?.length === 0 && <p className="setting-empty">没有匹配的音色</p>}
      {next && <Button busy={more} onClick={async () => { setMore(true); await read(next); setMore(false) }}>更多</Button>}
    </>}
  </SettingGroup>
}

/** @param {object} props `call` reaches the Host; `act` does a change and answers null after saying why it failed. */
export function VoicePicker(props) {
  useEffect(() => () => hush(), [])
  return <><MessageVoices {...props} /><CallVoices {...props} /></>
}
