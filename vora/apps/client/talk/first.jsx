/**
 * The first talk of a new installation (docs/onboarding): Vora speaks as soon as the user looks at her chat and a model can answer. The Host
 * keeps how far it is and what can be picked (packages/partners/core/first-talk); here it is begun and shown.
 */
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button, Input, Tooltip } from '../../../packages/ui/index.jsx'
import { attachMenuHighlight } from '../../../packages/ui/menu-highlight.mjs'
import { still } from '../../../packages/ui/motion.mjs'
import { Icon } from '../../../packages/icons/index.jsx'
import { WORDS } from '../../../packages/partners/core/first-talk/words.js'
import { tour } from '../tour/state.mjs'
import './first.css'

const copy = {
  zh: { choices: '可以这样回答', offers: '可以试试', noted: '记下的', edit: label => '修改' + label, rows: { call: '称呼你', style: '说话方式', name: '我的名字' }, none: { call: '还没说', style: '默认' }, failed: '没有保存，请重试' },
  en: { choices: 'Possible answers', offers: 'Things to try', noted: 'What I noted', edit: label => 'Change ' + label.toLowerCase(), rows: { call: 'I call you', style: 'I talk', name: 'My name' }, none: { call: 'Not said', style: 'As usual' }, failed: 'Not saved. Please try again.' },
}
// Lengths as the Host takes them.
const MOST = { call: 40, style: 60, name: 40 }
// The moments she writes before each of the two lines that are the product's own.
const WRITING = [700, 950]
const OPENING = ['first-talk:hello', 'first-talk:who']
const WANT = 'vora.first.want', COMPANION = 'vora.first.companion'

/** What the user wants to do, in the words of the questions they answered: what she offers is about that. */
export const keepWant = words => localStorage.setItem(WANT, words)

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
 * @param {(error: Error) => void} props.report
 * @returns {{ chat: object, writing: boolean, greeting: string[] | null, open: boolean }} The chat with the lines she has not come to left out;
 *   `greeting` is what she says while there is no model, `open` whether something can be picked now.
 */
export function useFirstTalk({ chat, here, ready, lang, report }) {
  const touring = useSyncExternalStore(tour.subscribe, () => { const { shown, fresh } = tour.getSnapshot(); return shown || fresh })
  const waits = Boolean(chat?.first?.step === 'waiting' && here && !touring)
  const chatId = chat?.partner?.id
  const [said, setSaid] = useState(null), begun = useRef(null), greeted = useRef(false)
  useEffect(() => { if (waits) comeOut() }, [waits])
  const greeting = waits && ready === false ? [WORDS[lang].hello, WORDS[lang].connect] : null
  if (greeting) greeted.current = true
  useEffect(() => {
    if (!waits || !ready || begun.current === chatId) return
    begun.current = chatId
    // What she said while there was no model stands there already.
    setSaid(still() ? null : greeted.current ? 1 : 0)
    window.vora.request('partners/first-talk/begin', { chatId, lang, want: localStorage.getItem(WANT) ?? '' }).then(() => localStorage.removeItem(WANT), error => {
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
    const timer = setTimeout(() => setSaid(said + 1 < OPENING.length ? said + 1 : null), WRITING[said])
    return () => clearTimeout(timer)
  }, [said, cut])
  const writing = said !== null && !cut
  return {
    chat: writing ? { ...chat, messages: chat.messages.filter(row => OPENING.indexOf(row.clientId) < said) } : chat,
    writing, greeting, open: Boolean(chat?.first) && !writing,
  }
}

/** Answers to pick from, and what she can show. A pick is sent as it is and never goes through the field. */
export function Picks({ first, pick, disabled, lang }) {
  const t = copy[lang]
  return <>
    {first.choices.length > 0 && <div key={first.choices.map(row => row.text).join()} className="pt-choices" role="group" aria-label={t.choices}>
      {first.choices.map(({ text, quiet }) => <Button key={text} variant={quiet ? 'ghost' : 'secondary'} disabled={disabled} onClick={() => pick(text)}>{text}</Button>)}</div>}
    {first.offers.length > 0 && <Offers {...{ pick, disabled }} offers={first.offers} label={t.offers} />}
  </>
}

function Offers({ offers, label, pick, disabled }) {
  const layer = useRef(null)
  useLayoutEffect(() => attachMenuHighlight(layer.current.parentElement, layer.current), [])
  return <div className="vora-hero-start"><div className="vora-hero-tasks" role="group" aria-label={label}><span ref={layer} className="vora-highlight" aria-hidden="true" />
    {offers.map(text => <button key={text} type="button" data-menu-row="" className="vora-hero-task" disabled={disabled} onClick={() => pick(text)}><span className="vora-hero-task-label">{text}</span></button>)}</div></div>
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
