/** The page of the desktop companion: Vora on a clear window, and a bubble over her head (docs/desktop-companion). */
import React, { useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import catalog from '../../../../packages/companion/catalog.json' with { type: 'json' }
import { createFigure } from '../../../../packages/companion/figure.mjs'
import { Icon } from '../../../../packages/icons/index.jsx'
import '../../../../packages/design-tokens/index.css'
import { followSystemTheme } from '../theme.mjs'
import { labels } from './labels.mjs'
import { createMind } from './mind.mjs'
import './page.css'

const { frame } = catalog
const { say, subscribe } = window.companion
const canvas = document.getElementById('figure')
const root = document.documentElement
/** A press that moves further than this carries her along instead of being a click. */
const DRAG_FROM = 4
const SMILE_MS = [40_000, 90_000]
const LEAVE_MS = 130
/** Shown once ever, and perhaps while the user is still looking elsewhere. */
const GREETING_MS = 8000

followSystemTheme()

let setBubble = () => {}

/** Grows out of the bubble that stood there before, from the point where it touches her. */
function useGrowth(ref, key) {
  const box = useRef(null)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return void (box.current = null)
    const { offsetWidth: width, offsetHeight: height } = node
    const from = box.current
    box.current = { width, height }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (!from) return
    if (from.width === width && from.height === height) return
    const side = Math.max(0, (width - from.width) / 2), top = Math.max(0, height - from.height)
    if (side || top) node.animate([{ clipPath: `inset(${top}px ${side}px 0 round 16px)` }, { clipPath: 'inset(0 round 16px)' }], { duration: 300, easing: 'cubic-bezier(.16, 1, .3, 1)' })
  }, [key])
}

function Bubble() {
  const [bubble, set] = useState(null)
  const [leaving, setLeaving] = useState(null)
  const surface = useRef(null)
  setBubble = next => set(old => {
    if (old && !next) setLeaving(old)
    if (next) setLeaving(null)
    return old && next && old.kind === next.kind && old.key === next.key && old.text === next.text && old.icon === next.icon ? old : next
  })
  useLayoutEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(null), LEAVE_MS)
    return () => clearTimeout(timer)
  }, [leaving])
  const shown = bubble ?? leaving
  useGrowth(surface, shown && shown.kind + shown.key + shown.text)
  if (!shown) return null
  const { kind, text, icon, key } = shown
  return <div className="cp-bubble" data-kind={kind} data-leaving={bubble ? undefined : ''}>
    <div ref={surface} className="cp-words">
      {kind === 'thinking'
        ? <p key={text ?? ''} className="cp-doing">{icon && <Icon name={icon} size={14} absoluteStrokeWidth={false} />}{text && <span>{text}</span>}<b><i /><i /><i /></b></p>
        : <p key={key + text}>{text}</p>}
    </div>
    <span className="cp-tail"><i /><i /></span>
  </div>
}
createRoot(document.getElementById('bubble')).render(<Bubble />)

const readArt = async file => {
  const response = await fetch('companion/' + file)
  if (!response.ok) throw new Error('companion: ' + file + ' ' + response.status)
  return response
}
const figure = createFigure({ canvas, load: async file => (await readArt(file)).blob(), hats: await (await readArt('hats.json')).json(), onStage: stage => { canvas.dataset.stage = stage } })

let mind = null
let lang = 'zh'
let over = false
let press = null

function look(value) {
  const { outfit, hat, follow, height, side } = value
  root.lang = value.lang === 'en' ? 'en' : 'zh-CN'
  const accessory = catalog.accessories.find(row => row.id === hat)
  const scale = height / frame.height
  const { headTop } = catalog.outfits.find(row => row.id === outfit) ?? catalog.outfits[0]
  root.style.setProperty('--figure', height + 'px')
  root.style.setProperty('--head', (accessory?.headTop ?? headTop) * scale + 'px')
  root.dataset.side = side
  figure.dress({ outfit, hat: accessory ? hat : null, follow })
  if (mind) return
  lang = value.lang
  mind = createMind({ lang, show: bubble => setBubble(bubble), play: figure.play, once: figure.once })
}

const inside = (node, { x, y }) => {
  const box = node?.getBoundingClientRect()
  return Boolean(box && x >= box.left && x < box.right && y >= box.top && y < box.bottom)
}
/** @returns {'figure' | 'bubble' | null} What lies under a point of the window. */
function at(point) {
  if (inside(document.querySelector('.cp-bubble:not([data-leaving]) .cp-words'), point)) return 'bubble'
  const box = canvas.getBoundingClientRect()
  return figure.contains({ x: point.x - box.left, y: point.y - box.top }) ? 'figure' : null
}
function point(cursor) {
  const box = canvas.getBoundingClientRect()
  figure.look({ x: cursor.x - box.left, y: cursor.y - box.top })
  const under = at(cursor)
  mind?.hold(under === 'bubble')
  root.dataset.under = under ?? ''
  if (Boolean(under) === over) return
  over = Boolean(under)
  say({ type: 'over', over })
}
function openChat() {
  mind?.dismiss()
  say({ type: 'chat' })
}

addEventListener('pointerdown', event => {
  if (event.button !== 0) return
  press = { id: event.pointerId, x: event.screenX, y: event.screenY, on: at({ x: event.clientX, y: event.clientY }), drags: false }
  if (press.on === 'figure') root.dataset.held = ''
  root.setPointerCapture(event.pointerId)
})
addEventListener('pointermove', event => {
  if (!press || press.id !== event.pointerId || press.drags || press.on !== 'figure') return
  if (Math.hypot(event.screenX - press.x, event.screenY - press.y) < DRAG_FROM) return
  press.drags = true
  say({ type: 'drag', on: true })
})
function release(event) {
  if (!press || press.id !== event.pointerId) return
  const { on, drags } = press
  press = null
  delete root.dataset.held
  if (drags) return say({ type: 'drag', on: false })
  if (event.type !== 'pointerup') return
  if (on === 'bubble') openChat()
  else if (on === 'figure' && event.detail < 2) figure.once('acknowledge')
}
addEventListener('pointerup', release)
addEventListener('pointercancel', release)
addEventListener('dblclick', event => { if (at({ x: event.clientX, y: event.clientY }) === 'figure') openChat() })
addEventListener('contextmenu', event => {
  event.preventDefault()
  if (at({ x: event.clientX, y: event.clientY })) say({ type: 'menu' })
})

function smile() {
  const [least, most] = SMILE_MS
  setTimeout(() => { figure.once('smile', { calm: true }); smile() }, least + Math.random() * (most - least))
}
smile()

subscribe(event => {
  if (event.type === 'look') look(event)
  else if (event.type === 'cursor') point(event)
  else if (event.type === 'chat') mind?.read(event.chat)
  else if (event.type === 'greet') mind?.say('greeting', labels[lang].greeting, GREETING_MS)
})
say({ type: 'ready' })
