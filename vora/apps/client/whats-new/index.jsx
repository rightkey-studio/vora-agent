/** The guide to what a version changed: Vora acts it out over the dark window, then points at where it is. Comes once after an update, and from the account menu (docs/whats-new). */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useSeason } from '../appearance/index.jsx'
import { useGateClear } from '../gate.mjs'
import { useKeychain } from '../keychain/store.mjs'
import { Icon } from '../../../packages/icons/index.jsx'
import { CARD, Dark, EDGE, GAP, HER, Tour, above, clamp, lit, stand, unlit } from '../tour/Tour.jsx'
import { tour } from '../tour/state.mjs'
import { labelsOf } from '../tour/steps.mjs'
import { Stage } from './Stage.jsx'
import { guide } from './state.mjs'
import { stepsOf, wordsOf } from './steps.mjs'
import './whats-new.css'

const STAGE = { width: 860, height: 620, edge: 24 }
/** How long the last piece stays, for the light to leave the stage. */
const STAY = 200

/** The stage and the card beside it stand in the middle of the window as one. */
function staged() {
  const width = Math.round(Math.min(STAGE.width, innerWidth - 2 * STAGE.edge - GAP - CARD)), height = Math.round(Math.min(STAGE.height, innerHeight - 2 * STAGE.edge - 16))
  const left = Math.round((innerWidth - width - GAP - CARD) / 2), top = Math.round((innerHeight - height) / 2)
  return { left, top, width, height, right: left + width, bottom: top + height }
}
/** She is on the card; both keep inside the window. */
const within = (y, height, floor = innerHeight - EDGE) => clamp(Math.min(HER.feet + EDGE, innerHeight - EDGE - height), y, floor - height)

/** Beside the stage, at the height of what the card is about. That may move while it plays, and the card does not run after it. */
function besideStage({ aim }) {
  let kept = null
  return height => {
    const box = staged(), node = typeof aim === 'string' && document.querySelector('.news-stage ' + aim)?.getBoundingClientRect()
    if (typeof aim === 'string' && !node && !kept) return null
    if (kept?.box.width !== box.width || kept.box.height !== box.height) {
      const at = node ? node.top + node.height / 2 : box.top + box.height * (typeof aim === 'number' ? aim : .6), y = within(at - height / 2, height, Math.min(innerHeight - EDGE, box.bottom))
      kept = { box, y, along: clamp(24, at - y, height - 24) }
    }
    const x = box.right + GAP, y = Math.min(kept.y, innerHeight - EDGE - height)
    return { ...unlit(), x, y, arrow: ['left', Math.min(kept.along, height - 24)], her: above(x, y) }
  }
}

/** The workspace with the context, or the button that opens it while there is none to show. */
function atContext(height, found) {
  const box = lit({ at: [found === 'button' ? '#open-workspace' : '.workspace-panel'], pad: found === 'button' ? 5 : 0 })
  if (!box || !found) return null
  if (found === 'button') {
    // It is in the corner: the card hangs from it, and she stands on the inner side.
    const x = clamp(EDGE, box.right - CARD, innerWidth - EDGE - CARD), y = box.bottom + GAP
    return { box, x, y, arrow: ['top', clamp(28, box.x - x, CARD - 28)], her: [Math.max(4 - HER.left, x - 4 - HER.right), Math.max(4, y + height - HER.feet)] }
  }
  const x = Math.max(EDGE, box.left - GAP - CARD), y = within(box.y - height / 2 + 60, height)
  return { box, x, y, arrow: ['right', clamp(24, box.y - y, height - 24)], her: above(x, y) }
}

/** What is lit is in the window: a folded sidebar has its rows outside. */
const inside = box => box && box.right > 0 ? box : null

/** The half of the mode switch that opens the canvases. */
function atCanvas(height) {
  const box = inside(lit({ at: ['.mode-switch [data-value=canvas]'], pad: 5 }))
  return box && { box, ...stand('below', box, height) }
}
/** Right of 更多 and its menu, at the height of the row that is meant; under them where there is no room. */
function atTools(height) {
  const box = inside(lit({ at: ['#nav-more'], pad: 5 })) && lit({ at: ['.news-more'], pad: 5 }) && lit({ at: ['#nav-more', '.news-more'], pad: 5 })
  if (!box) return null
  const wide = innerWidth - EDGE, high = innerHeight - EDGE, row = document.querySelector('.news-more [data-look]').getBoundingClientRect()
  if (box.right + GAP + CARD > wide) {
    const x = wide - CARD, y = Math.min(box.bottom + GAP, high - height)
    return { box, x, y, arrow: ['top', clamp(28, row.left + row.width / 2 - x, CARD - 28)], her: [Math.min(x, row.left) - 4 - HER.right, clamp(4, y + height - HER.feet, innerHeight - HER.height)] }
  }
  const aim = row.top + row.height / 2, x = box.right + GAP, pair = x + CARD + HER.right - HER.left + 4 <= wide
  const y = pair ? clamp(EDGE, aim - height / 2, high - height) : within(aim - height / 2, height)
  return { box, x, y, arrow: ['left', clamp(24, aim - y, height - 24)], her: pair ? [x + CARD + 4 - HER.left, clamp(4, y + height - HER.feet, innerHeight - HER.height)] : above(x, y) }
}
/** The row of its own that the user gave the developer tools. */
function atToolsRow(height) {
  const box = inside(lit({ at: ['#nav-developer-tools'], pad: 4 }))
  return box && { box, ...stand('right', box, height) }
}
const PLACES = { canvas: () => atCanvas, context: () => atContext, tools: tools => tools === 'top' ? atToolsRow : atTools }
const placeOf = (step, tools) => step.play ? besideStage(step) : PLACES[step.id](tools)

/**
 * 更多 as it looks open, for the guide to light.
 * @param {{ items: { id: string, icon: string, label: string, badge?: React.ReactNode }[], look: string }} props `look` is the row that is meant.
 */
export function MoreShown({ items, look }) {
  const [spot, setSpot] = useState(null)
  useLayoutEffect(() => {
    const more = document.getElementById('nav-more')
    if (!more) return
    more.scrollIntoView({ block: 'nearest' })
    const place = () => { const box = more.getBoundingClientRect(); setSpot({ left: box.right + 6, top: box.top }) }
    const watch = new ResizeObserver(place)
    watch.observe(more); watch.observe(document.documentElement)
    more.dataset.shown = ''
    place()
    return () => { watch.disconnect(); delete more.dataset.shown }
  }, [])
  return spot && <div className="vora-pop vora-menu news-more" style={spot} aria-hidden="true">{items.map(({ id, icon, label, badge }) =>
    <div key={id} className="vora-item" data-look={id === look ? '' : undefined}><Icon name={icon} size={16} absoluteStrokeWidth={false} /><span>{label}</span>{badge}</div>)}</div>
}

/**
 * @param {object} props
 * @param {'work' | 'canvas'} props.mode The mode on screen.
 * @param {boolean} props.covered Whether a page of the shell, like the settings, lies over it.
 * @param {'more' | 'top' | 'hidden'} props.tools Where the user keeps the developer tools.
 * @param {(id: string) => Promise<unknown> | void} props.prepare Brings forward what a step lights.
 * @param {(how: 'done' | 'skip' | 'log') => void} props.done It is over: what was brought forward goes back.
 */
export function UpdateGuide({ mode, lang, preferences, covered, tools, prepare, done }) {
  const { due, asked } = useSyncExternalStore(guide.subscribe, guide.getSnapshot), tours = useSyncExternalStore(tour.subscribe, tour.getSnapshot)
  const clear = useGateClear(), season = useSeason(preferences)?.id
  const [running, setRunning] = useState(false), [spot, light] = useState(null), [step, setStep] = useState(null), [answer, setAnswer] = useState(null)
  const answered = useRef(asked), { reason: keychain } = useKeychain()
  // Whoever went through the first-run pages just now has been shown around enough.
  useEffect(() => { if (tours.fresh) guide.spare() }, [tours.fresh])
  const start = !running && clear && !covered && !keychain && !tours.shown && (asked > answered.current || due && !tours.fresh && !tours.due(mode))
  useEffect(() => {
    if (!start) return
    answered.current = asked
    guide.begin()
    setRunning(true)
  }, [start, asked])
  const words = wordsOf(lang), steps = useMemo(() => running ? stepsOf(lang, labelsOf(lang), tools).map(row => ({ ...row, place: placeOf(row, tools) })) : [], [running, lang, tools])
  const [shown, setShown] = useState(null), play = step?.play ?? shown
  useEffect(() => {
    if (step?.play) return setShown(step.play)
    const timer = setTimeout(() => setShown(null), STAY)
    return () => clearTimeout(timer)
  }, [step])
  if (!running) return null
  function arrive(next) { setStep(next); setAnswer(null); return prepare(next.id) }
  function end(how) { guide.end(); setRunning(false); light(null); setStep(null); setShown(null); done(how) }
  return <><Dark {...spot} /><Tour key={lang} {...{ steps, lang, season, light, arrive, end }} aside={words.log} reply={answer && { id: answer, line: words[answer] }}>
    {play && <Stage {...{ play, lang }} box={staged()} leaving={!step?.play} hands={step?.id === 'ask'} onAnswer={setAnswer} />}</Tour></>
}
