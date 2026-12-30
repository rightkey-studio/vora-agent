/** What a partner sounds like: the language it speaks, its voice in the messages it sends and in a live call. Every voice is heard before it is chosen. */
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Button, Dialog, Input, ScrollArea, Select, useToast } from '../../../packages/ui/index.jsx'
import { Loader } from '../../../packages/ui/loader.jsx'
import { useSaveMark } from '../../../packages/ui/saving.jsx'
import { SettingAlert, SettingGroup, SettingItem, SettingRow } from '../../../packages/ui/settings.jsx'
import { Beta } from '../beta.jsx'
import { WORDS } from '../partners/words.mjs'
import { MossAbout } from './About.jsx'
import { askForKey, useKeyState } from './key.mjs'
import { speech } from './model.mjs'
import { hush, toggle, usePlaying } from './player.mjs'
import { explain, wantsKey } from './reasons.mjs'
import { LANGUAGES, sampleOf, VOICES } from './speakers.mjs'
import './picker.css'

// Milliseconds the search rests before it asks.
const REST = 300
// The first list MOSS gave for each language, kept while the app runs. Another key may bring other voices.
const read = { changes: 0, lists: new Map() }
function listsFor(changes) {
  if (read.changes !== changes) Object.assign(read, { changes, lists: new Map() })
  return read.lists
}

/** One voice: heard on the left, chosen on the right. `load` brings its sample; without one there is nothing to hear. */
function Voice({ sound, name, sub, load, chosen, onChoose, action, lang }) {
  const { playing } = usePlaying(sound), notify = useToast(), t = WORDS[lang].voice
  return <SettingItem data-voice={action ? 'shown' : ''} name={name} sub={sub} mark={load ? undefined : <Icon name="mic" size={16} />}
    lead={load && <Button size="icon" variant="ghost" aria-label={(playing ? t.stop : t.play) + ' ' + name}
      onClick={() => playing ? hush() : toggle(sound, load).catch(({ code }) => notify(explain(lang, code)))}><Icon name={playing ? 'pause' : 'play'} size={16} /></Button>}
    action={action ?? (chosen ? <span className="voice-using"><Icon name="check" size={14} />{t.using}</span> : <Button aria-label={t.use + ' ' + name} onClick={onChoose}>{t.use}</Button>)} />
}

/** The public voices of MOSS. The dialog stands at its full size at once and waits inside. */
function CallVoices({ call, language, chosen, onChoose, onClose, lang }) {
  const t = WORDS[lang].voice, { changes } = useKeyState(), first = listsFor(changes).get(language)
  const [query, setQuery] = useState(''), [list, setList] = useState(first ?? { voices: null, next: null }), [error, setError] = useState(''), [more, setMore] = useState(false)
  const round = useRef(0), words = query.trim()

  async function load(after) {
    const own = ++round.current
    if (error) { setError(''); setList(old => ({ ...old, voices: null })) }
    try {
      const { voices, next } = await call('voice/voices', { language, ...(words && { keyword: words }), ...(after && { after }) })
      if (own !== round.current) return
      const known = { voices: after ? [...list.voices, ...voices] : voices, next }
      if (!words) listsFor(changes).set(language, known)
      setList(known)
    } catch ({ code }) { if (own === round.current) setError(code) }
  }
  // Also once another key was entered.
  useEffect(() => {
    const known = !words && listsFor(changes).get(language)
    if (known) { setList(known); setError(''); return }
    const timer = setTimeout(() => load(), words ? REST : 0)
    return () => { clearTimeout(timer); round.current++ }
  }, [words, changes])
  useEffect(() => () => hush(), [])

  const { voices, next } = list
  return <Dialog open className="voice-picker" title={t.pick} onOpenChange={open => { if (!open) onClose() }}>
    {(voices || query) && <Input aria-label={t.find} placeholder={t.find} value={query} onChange={event => setQuery(event.target.value)} />}
    {error ? <div className="voice-picker-wait" role="alert">{explain(lang, error)}
      <Button onClick={() => wantsKey(error) ? askForKey() : load()}>{wantsKey(error) ? t.enter : WORDS[lang].retry}</Button></div>
      : !voices ? <Loader label={t.loading} />
        : <ScrollArea className="voice-picker-list">
          {!words && <Voice lang={lang} name={t.own} sub={t.ownSub} chosen={!chosen} onChoose={() => onChoose(null)} />}
          {voices.map(voice => <Voice key={voice.id} lang={lang} sound={'call:' + voice.id} name={voice.name} sub={[t[voice.gender], ...voice.tags[lang]].filter(Boolean).join(t.and)}
            load={voice.preview && (() => call('voice/preview', { id: voice.id }))} chosen={chosen?.id === voice.id} onChoose={() => onChoose({ id: voice.id, name: voice.name })} />)}
          {voices.length === 0 && <p className="setting-empty">{words ? t.nothing : t.none}</p>}
          {next && <Button className="voice-picker-more" busy={more} onClick={async () => { setMore(true); await load(next); setMore(false) }}>{t.more}</Button>}
        </ScrollArea>}
  </Dialog>
}

/** The built-in voices of voice messages, heard in the language `heard`. */
export function MessageVoices({ lang, heard = lang, speaker, onChoose }) {
  useEffect(() => () => hush(), [])
  return VOICES.map(({ id, name, tags }) => <Voice key={id} lang={lang} sound={`${id}-${heard}`} name={name[lang]} sub={tags[lang][heard]} load={async () => sampleOf(id, heard)}
    chosen={speaker === id} onChoose={() => onChoose(id)} />)
}

/** @param {object} props `call` reaches the Host; `act` does a change and answers null after saying why it failed. */
export function VoicePicker({ partnerId, call, act, lang }) {
  const words = WORDS[lang], t = words.voice, { model } = speech.use()
  const [own, setOwn] = useState(null), [error, setError] = useState(''), [picking, setPicking] = useState(false)
  const messages = useSaveMark(), calls = useSaveMark()

  function readOwn() {
    setError('')
    Promise.all(['voice/language', 'voice/speaker', 'voice/partner'].map(operation => call(operation, { partnerId })))
      .then(answers => setOwn(Object.assign({}, ...answers)), ({ code }) => setError(code))
  }
  useEffect(readOwn, [partnerId])
  useEffect(() => { speech.read().catch(() => {}) }, [])
  useEffect(() => () => hush(), [])

  async function change(operation, payload) {
    const saved = await act(operation, { partnerId, ...payload })
    if (saved) setOwn(old => ({ ...old, ...saved }))
    return Boolean(saved)
  }
  if (error) return <SettingAlert action={<Button size="sm" onClick={readOwn}>{words.retry}</Button>}>{explain(lang, error)}</SettingAlert>
  if (!own) return null
  const { language, speaker, voice } = own
  // While it follows the chat, a voice is heard in the language of the app.
  const heard = language ?? lang
  return <>
    <SettingRow label={t.language} hint={t.languageHint}><Select aria-label={t.language} value={language ?? 'follow'} options={[{ value: 'follow', label: t.follow }, ...LANGUAGES.map(value => ({ value, label: t.languages[value] }))]}
      onValueChange={value => { hush(); return change('voice/language/set', { language: value === 'follow' ? null : value }) }} /></SettingRow>
    {model?.phase !== 'unsupported' && <SettingGroup title={t.messages} mark={messages.mark}>
      {!VOICES.some(({ id }) => id === speaker) && <SettingAlert>{t.gone}</SettingAlert>}
      <MessageVoices {...{ lang, heard, speaker }} onChoose={id => messages.follow(() => change('voice/speaker/set', { speaker: id }))} />
    </SettingGroup>}
    <SettingGroup title={<span className="voice-title">{t.calls}<Beta of="call" /></span>} help={<MossAbout lang={lang} />} mark={calls.mark}>
      <Voice lang={lang} name={voice?.name ?? t.own} sub={voice ? t.callHint : t.ownSub} sound={'call:' + voice?.id} load={voice && (() => call('voice/preview', { id: voice.id }))}
        action={<Button onClick={() => { hush(); setPicking(true) }}>{t.pick}</Button>} />
    </SettingGroup>
    {picking && <CallVoices {...{ call, lang }} language={heard} chosen={voice} onClose={() => setPicking(false)}
      onChoose={next => { setPicking(false); calls.follow(() => change('voice/partner/set', { voice: next })) }} />}
  </>
}
