/**
 * The first talk of a new installation (docs/onboarding): Vora speaks as soon as the user looks at her chat and a model can answer. The Host
 * keeps how far it is (packages/partners/core/first-talk); here it is begun, and shown what was noted. Answers are suggested in the composer.
 */
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button, Input, Tooltip } from '../../../packages/ui/index.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { Icon } from '../../../packages/icons/index.jsx'
import { WORDS } from '../../../packages/partners/core/first-talk/words.js'
import { tour } from '../tour/state.mjs'
import './first.css'

const copy = {
  zh: { noted: '记下的', edit: label => '修改' + label, rows: { call: '称呼你', style: '说话方式', name: '我的名字' }, none: { call: '还没说', style: '默认' }, failed: '没有保存，请重试' },
  en: { noted: 'What I noted', edit: label => 'Change ' + label.toLowerCase(), rows: { call: 'I call you', style: 'I talk', name: 'My name' }, none: { call: 'Not said', style: 'As usual' }, failed: 'Not saved. Please try again.' },
}
// Lengths as the Host takes them.
const MOST = { call: 40, style: 60, name: 40 }
// What the product itself has her say, with the moment she takes before each: the second she says aloud.
const OPENING = [['first-talk:hello', 700], ['first-talk:voice', 1600], ['first-talk:who', 1100]]
const ALOUD = 1, COMES = 4000
const WANT = 'vora.first.want', COMPANION = 'vora.first.companion'

/**
 * What the user wants to do, in the words of the questions they answered: what she offers is about that.
 * @param {{ zh: string, en: string }} words In both languages: the app may be in the other one by the time she speaks.
 */
export const keepWant = words => localStorage.setItem(WANT, JSON.stringify(words))

function wantIn(lang) {
  try { return JSON.parse(localStorage.getItem(WANT))?.[lang] ?? '' }
  catch { return '' } // Kept as plain words by a version before this one.
}

/** Once in an installation she also comes out on the desktop. Whoever sends her away is not asked again. */
function comeOut() {
  if (localStorage.getItem(COMPANION)) return
  localStorage.setItem(COMPANION, 'shown')
  window.vora.request('desktop/companion/set', { enabled: true }).catch(error => console.error('[first-talk] companion:', error))
}

/**
 * @param {object} props
 * @param {object | null} props.chat As the Host tells it.
 * @param {boolean} props.here Whether the user looks at the chat, with nothing over it.
 * @param {boolean | null} props.ready Whether a model can answer; null until that is known.
 * @param {string} props.waiting What she says until one can (setup/engines.mjs).
 * @param {(error: Error) => void} props.report
 * @returns {{ chat: object, writing: 'typing' | 'speaking' | null, greeting: string[] | null }} The chat with the lines she has not come to left out;
 *   `writing` is what she is at before the next, `greeting` what she says while there is no model.
 */
export function useFirstTalk({ chat, here, ready, waiting, lang, report }) {
  const touring = useSyncExternalStore(tour.subscribe, tour.isAhead)
  const waits = Boolean(chat?.first?.step === 'waiting' && here && !touring)
  const chatId = chat?.partner?.id
  const [said, setSaid] = useState(null), begun = useRef(null), greeted = useRef(false)
  // Her window opening for the first time holds up this one: by then the lines she begins with stand there.
  useEffect(() => { if (waits) setTimeout(comeOut, COMES) }, [waits])
  const greeting = waits && ready === false ? [WORDS[lang].hello, waiting] : null
  if (greeting) greeted.current = true
  useEffect(() => {
    if (!waits || !ready || begun.current === chatId) return
    begun.current = chatId
    // What she said while there was no model stands there already.
    setSaid(still() ? null : greeted.current ? 1 : 0)
    window.vora.request('partners/first-talk/begin', { chatId, lang, want: wantIn(lang) }).then(() => localStorage.removeItem(WANT), error => {
      begun.current = null
      setSaid(null)
      report(error)
    })
  }, [waits, ready, chatId])
  // Whoever answers before she is through has read enough: the rest is there at once.
  const cut = said !== null && Boolean(chat?.messages.some(row => row.role === 'user') || chat?.queue.inputs.length)
  useEffect(() => {
    if (said === null) return
    if (cut) return setSaid(null)
    const timer = setTimeout(() => setSaid(said + 1 < OPENING.length ? said + 1 : null), OPENING[said][1])
    return () => clearTimeout(timer)
  }, [said, cut])
  const writing = said === null || cut ? null : said === ALOUD ? 'speaking' : 'typing'
  return {
    chat: writing ? { ...chat, messages: chat.messages.filter(row => OPENING.findIndex(([line]) => line === row.clientId) < said) } : chat,
    writing, greeting,
  }
}

/** What she noted of the first talk, each to be put right where it stands. */
export function Noted({ chatId, noted, notify, lang }) {
  const t = copy[lang]
  const [at, setAt] = useState(null)
  function save(id, value) {
    setAt(null)
    const words = value.trim()
    if (words && words !== noted[id]) window.vora.request('partners/first-talk/set', { chatId, [id]: words }).catch(() => notify(t.failed))
  }
  return <section className="pc-card pt-noted" aria-label={t.noted}><dl>{Object.entries(t.rows).map(([id, label]) => <div key={id}><dt>{label}</dt>
    {at === id ? <dd><Input autoFocus aria-label={label} defaultValue={noted[id]} maxLength={MOST[id]} onFocus={event => event.target.select()} onBlur={event => save(id, event.target.value)}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Enter') event.currentTarget.blur()
        else if (event.key === 'Escape') { event.stopPropagation(); setAt(null) }
      }} /></dd>
      : <dd><span>{noted[id] || t.none[id]}</span><Tooltip label={t.edit(label)}><Button size="icon" variant="ghost" aria-label={t.edit(label)} onClick={() => setAt(id)}><Icon name="edit" size={14} /></Button></Tooltip></dd>}</div>)}</dl></section>
}
