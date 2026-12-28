/** The call as a card over the app: who, how it goes, the microphone and the way out (DESIGN.md §7.11). It stays through every page. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { Button, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { CrewProvider } from '../groups/parts.jsx'
import { askForKey } from '../voice/key.mjs'
import { explain, wantsKey } from '../voice/reasons.mjs'
import { calls, useCall } from './store.mjs'
import { showCall } from './trace.mjs'
import './call.css'

const labels = {
  zh: { title: name => `与 ${name} 的通话`, calling: '正在呼叫', mute: '静音', unmute: '取消静音', interrupt: '打断', details: '通话详情', hangUp: '挂断', close: '关闭', key: '填写密钥' },
  en: { title: name => 'Call with ' + name, calling: 'Calling', mute: 'Mute', unmute: 'Unmute', interrupt: 'Interrupt', details: 'Call details', hangUp: 'Hang up', close: 'Close', key: 'Add key' },
}
const EDGE = 12, SECOND = 1000
const between = (least, value, most) => Math.max(least, Math.min(value, most))
const two = value => String(value).padStart(2, '0')

/** @param {number} ms How long. @returns {string} `03:07`, with hours once there are any. */
export function lasted(ms) {
  const seconds = Math.max(0, Math.floor(ms / SECOND)), hours = Math.floor(seconds / 3600)
  return (hours ? hours + ':' : '') + two(Math.floor(seconds / 60) % 60) + ':' + two(seconds % 60)
}

function Duration({ since }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), SECOND)
    return () => clearInterval(timer)
  }, [])
  return <span role="timer">{lasted(now - since)}</span>
}

/** Under the title of the conversation in sight, or of the page; where the user drags it from then on. It never enters the top band, which moves the window. */
function useSpot(card) {
  const [spot, setSpot] = useState(null)
  const dragged = useRef(false)
  const fit = ({ left, top }) => {
    const { offsetWidth: width, offsetHeight: height } = card.current
    const band = parseFloat(getComputedStyle(document.body).getPropertyValue('--vora-band')) || 0
    return { left: between(EDGE, left, innerWidth - width - EDGE), top: between(band + 8, top, innerHeight - height - EDGE) }
  }
  useLayoutEffect(() => {
    const seats = [document.getElementById('conversation'), document.querySelector('.app-stage')].filter(Boolean)
    function settle() {
      if (dragged.current) return setSpot(old => fit(old))
      const seat = seats.map(node => node.getBoundingClientRect()).find(rect => rect.width > 0)
      setSpot(fit({ left: (seat?.right ?? innerWidth) - card.current.offsetWidth - EDGE, top: 0 }))
    }
    const watch = new ResizeObserver(settle)
    seats.forEach(node => watch.observe(node))
    addEventListener('resize', settle)
    settle()
    return () => { watch.disconnect(); removeEventListener('resize', settle) }
  }, [])
  function onPointerDown(event) {
    if (event.button || event.target.closest('button')) return
    event.preventDefault()
    const node = card.current, { clientX, clientY } = event, from = spot
    node.setPointerCapture(event.pointerId)
    const move = at => { dragged.current = true; setSpot(fit({ left: from.left + at.clientX - clientX, top: from.top + at.clientY - clientY })) }
    node.addEventListener('pointermove', move)
    node.addEventListener('lostpointercapture', () => node.removeEventListener('pointermove', move), { once: true })
  }
  return [spot, onPointerDown]
}

function Card({ call, leaving, onLeft, lang, store }) {
  const t = labels[lang], { partner, state, muted } = call, card = useRef(null)
  const [spot, onPointerDown] = useSpot(card), notify = useToast()
  // It goes on, but not as the user set it.
  useEffect(() => { if (state === 'talking' && call.reason) notify(explain(lang, call.reason)) }, [state, call.reason])
  const microphone = muted ? t.unmute : t.mute
  return <section ref={card} className="call-card" aria-label={t.title(partner.name)} data-state={leaving ? 'closed' : 'open'} data-floats={spot ? spot.left + ',' + spot.top : ''}
    style={spot ?? { visibility: 'hidden' }} onPointerDown={onPointerDown} onAnimationEnd={event => { if (leaving && event.target === card.current) onLeft() }}>
    <div className="call-who">
      <CrewProvider partners={[partner]}><PartnerAvatar partner={partner} /></CrewProvider>
      <div><b>{partner.name}</b>{state === 'talking' ? <Duration since={call.since} /> : <span role="status">{state === 'failed' ? explain(lang, call.reason) : <>{t.calling}<i /><i /><i /></>}</span>}</div>
      {call.id && <Tooltip label={t.details} side="bottom"><Button size="icon" variant="ghost" className="call-more" aria-label={t.details} onClick={() => showCall(call.id)}><Icon name="data" size={16} /></Button></Tooltip>}
    </div>
    <div className="call-does">{state === 'failed' ? <>
      <Button onClick={store.hangUp}>{t.close}</Button>
      {wantsKey(call.reason) && <Button variant="primary" onClick={() => { store.hangUp(); askForKey() }}>{t.key}</Button>}</> : <>
      <Tooltip label={microphone} side="bottom"><Button aria-label={microphone} data-muted={muted || undefined} onClick={() => store.mute(!muted)}><Icon name={muted ? 'micOff' : 'mic'} /></Button></Tooltip>
      <Tooltip label={t.interrupt} side="bottom"><Button aria-label={t.interrupt} disabled={!call.speaking} onClick={store.interrupt}><Icon name="stop" /></Button></Tooltip>
      <Tooltip label={t.hangUp} side="bottom"><Button className="call-end" aria-label={t.hangUp} onClick={store.hangUp}><Icon name="callEnd" /></Button></Tooltip></>}
    </div>
  </section>
}

/** @param {object} props `lang`, and the calls to show, the app's own by default. */
export function CallCard({ lang, store = calls }) {
  const call = useCall(store)
  // It leaves as it last was.
  const [last, setLast] = useState(call)
  useEffect(() => { if (call) setLast(call) }, [call])
  const shown = call ?? last
  return shown && <Card {...{ call: shown, lang, store }} leaving={!call} onLeft={() => setLast(null)} />
}
