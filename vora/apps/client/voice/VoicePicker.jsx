/** What a partner sounds like in a live call: MOSS's public voices, each heard before it is chosen. */
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Button, Input, useToast } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingItem, SettingRow } from '../../../packages/ui/settings.jsx'
import { askForKey, useKeyState } from './key.mjs'
import { explain, wantsKey } from './reasons.mjs'

const GENDERS = { male: '男声', female: '女声' }
// Milliseconds the search rests before it asks.
const REST = 300

/** One sample at a time; it stops with the page. */
function useSample(call, notify) {
  const [playing, setPlaying] = useState(null)
  const sound = useRef(null)
  function stop() {
    sound.current?.pause()
    sound.current = null
    setPlaying(null)
  }
  async function play(id) {
    stop()
    const own = sound.current = new Audio()
    setPlaying(id)
    try {
      const { audio, mediaType } = await call('voice/preview', { id })
      if (sound.current !== own) return
      const address = URL.createObjectURL(new Blob([audio], { type: mediaType }))
      own.onloadeddata = own.onerror = () => URL.revokeObjectURL(address)
      own.onended = stop
      own.src = address
      await own.play()
    } catch (error) {
      if (sound.current !== own) return
      stop()
      notify(explain('zh', error.code))
    }
  }
  useEffect(() => () => sound.current?.pause(), [])
  return { playing, toggle: id => playing === id ? stop() : void play(id) }
}

/** @param {object} props `call` reaches the Host; `act` does a change and answers null after saying why it failed. */
export function VoicePicker({ partnerId, call, act }) {
  const notify = useToast(), { changes } = useKeyState(), sample = useSample(call, notify)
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
  return <>
    <SettingRow label="当前音色" hint={chosen ? undefined : '由 MOSS 决定'}>{chosen && <><span>{chosen.name}</span><Button onClick={() => choose(null)}>恢复默认</Button></>}</SettingRow>
    <SettingGroup title="音色库">
      {error ? <SettingAlert action={wantsKey(error) ? <Button size="sm" onClick={() => askForKey()}>填写密钥</Button> : <Button size="sm" onClick={() => read()}>重试</Button>}>{explain('zh', error)}</SettingAlert> : <>
        <Input type="search" aria-label="搜索音色" placeholder="搜索音色" value={query} onChange={event => setQuery(event.target.value)} />
        {!voices && <p className="setting-empty" role="status">读取中</p>}
        {voices?.map(voice => <SettingItem key={voice.id} name={voice.name} sub={[GENDERS[voice.gender], ...voice.tags].filter(Boolean).join('、')} action={<>
          {voice.preview && <Button size="icon" variant="ghost" aria-label={(sample.playing === voice.id ? '停止试听 ' : '试听 ') + voice.name} onClick={() => sample.toggle(voice.id)}><Icon name={sample.playing === voice.id ? 'pause' : 'play'} size={16} /></Button>}
          <Button className="setting-item-button" disabled={chosen?.id === voice.id} onClick={() => choose(voice)}>{chosen?.id === voice.id ? '使用中' : '使用'}</Button></>} />)}
        {voices?.length === 0 && <p className="setting-empty">没有匹配的音色</p>}
        {next && <Button busy={more} onClick={async () => { setMore(true); await read(next); setMore(false) }}>更多</Button>}
      </>}
    </SettingGroup>
  </>
}
