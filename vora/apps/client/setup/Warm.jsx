/**
 * Draws what comes later on the first-run pages, in the tour and in the app once ahead of time, too faint to be seen. The
 * first time something is drawn on a computer its graphics driver compiles a program for it, 100 to 300 ms each, and all of
 * the window stands still meanwhile. A new installation has none of them, and would stop at every page that turns. So it
 * is done part by part: the first while Vora begins to speak, whose words may come in fits, the others while nothing moves
 * because she has spoken and is held, and the user is reading.
 */
import React, { useEffect, useState } from 'react'
import { Button } from '../../../packages/ui/index.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { Panels } from '../tour/Tour.jsx'
import '../tour/tour.css'
import { useEngines } from './Engines.jsx'
import { labels } from './labels.mjs'
import { Modes, Question } from './Questions.jsx'
import { MODES, QUESTIONS } from './survey.mjs'

/** A part is drawn when this many frames came in time one after the other. */
const CALM = 8, IN_TIME = 45
/** The user has to have left the mouse and the keys alone for this long. */
const IDLE = 300
const ACTS = ['pointermove', 'pointerdown', 'keydown', 'wheel']

const noop = () => {}, LIT = { left: 60, top: 40, right: 240, bottom: 90, x: 150, y: 65 }
function Engines({ lang, mode }) { return <div className="setup-page">{useEngines({ active: false, lang, mode }).list}</div> }

/** What is needed first comes first. The app draws itself (setup.css); it takes longest, and every page that turns needs some of it. */
const PARTS = {
  app: () => null,
  question: ({ lang }) => <><div className="setup-page" data-loose=""><Question question={QUESTIONS[0]} chosen={[QUESTIONS[0].options[0].id]} onChange={noop} lang={lang} /></div>
    <div data-loose=""><footer className="setup-foot"><Button>{labels[lang].back}</Button><span className="setup-steps"><i data-on="" /><i /></span><Button variant="secondary" aria-disabled="true">{labels[lang].next}</Button></footer>
      <div className="setup-bubble"><div className="setup-words"><p><em>{labels[lang].title}</em></p></div><svg className="setup-tail" viewBox="0 0 26 28"><path d="M-1 0H0C2 10 11 18 26 21 15 25 6 25 0 22H-1Z" /><path d="M0 0C2 10 11 18 26 21 15 25 6 25 0 22" /></svg></div></div></>,
  // Two drawings, each long by itself: a click may have to wait for one, not for both.
  ...Object.fromEntries(MODES.map(row => [row.id, ({ lang }) => <div className="setup-page"><Modes modes={[row]} mode="work" onChange={noop} lang={lang} t={labels[lang]} /></div>])),
  engines: props => <Engines {...props} />,
  tour: ({ lang }) => <><div><section className="tour-card"><svg className="tour-arrow" viewBox="0 0 20 10" data-side="top"><path d="M0 11V10L10 0 20 10V11Z" /><path d="M0 10 10 0 20 10" /></svg>
    <div className="tour-words"><strong>{labels[lang].title}</strong><p>{labels[lang].title}</p></div><footer><Button variant="primary" size="sm">{labels[lang].next}</Button></footer></section>
    <div className="tour-rim" style={{ left: 300, top: 40, width: 120, height: 40, borderRadius: 14 }} /></div>
    <div><Panels box={LIT} round={14} lighted /></div></>,
}
const ORDER = Object.keys(PARTS)

/** Calls `then` once the window keeps up with what was just put into it, and returns what calls that off. */
export function whenDrawn(then, longest = Infinity) {
  const begun = performance.now()
  let calm = 0, last = begun, frame = requestAnimationFrame(function tick(now) {
    calm = now - last < IN_TIME ? calm + 1 : 0
    last = now
    if (calm < CALM && now - begun < longest) return void (frame = requestAnimationFrame(tick))
    then()
  })
  return () => cancelAnimationFrame(frame)
}

/** @param {{ lang: string, mode: string, begins: boolean, rests: boolean, onDraw: (drawing: boolean) => void }} props `begins` says that Vora is there, `rests` that nothing on the page is on its way, `onDraw` hears while a part is being drawn. */
export function Warm({ lang, mode, begins, rests, onDraw }) {
  // Without motion nothing can stutter.
  const [at, setAt] = useState(() => still() ? ORDER.length : 0), [drawing, setDrawing] = useState(false), may = at ? rests : begins
  useEffect(() => {
    if (!may || drawing || at >= ORDER.length) return
    let timer
    const wait = () => { clearTimeout(timer); timer = setTimeout(() => setDrawing(true), IDLE) }
    wait()
    for (const act of ACTS) window.addEventListener(act, wait)
    return () => { clearTimeout(timer); for (const act of ACTS) window.removeEventListener(act, wait) }
  }, [may, drawing, at])
  useEffect(() => {
    onDraw(drawing && may)
    if (!drawing) return
    // The page turned: what was not finished is drawn again on the next one.
    if (!may) return setDrawing(false)
    return whenDrawn(() => { setAt(at + 1); setDrawing(false) })
  }, [drawing, may])
  if (!drawing) return null
  const Part = PARTS[ORDER[at]]
  return <div className="setup-warm" data-part={ORDER[at]} inert="" aria-hidden="true"><Part lang={lang} mode={mode} /></div>
}
