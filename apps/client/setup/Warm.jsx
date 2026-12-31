/**
 * What a new installation shows before its first page: the loading window, while everything the pages, the tour and the app
 * need is drawn once under it. The first time something is drawn on a computer its graphics driver compiles programs for it,
 * and all of the window stands still meanwhile. Here nobody is reading or clicking yet.
 */
import React, { useEffect, useRef, useState } from 'react'
import { Button } from '../../../packages/ui/index.jsx'
import { Panels } from '../tour/Tour.jsx'
import '../tour/tour.css'
import { useEngines } from './Engines.jsx'
import { labels } from './labels.mjs'
import { Modes, Question } from './Questions.jsx'
import { MODES, QUESTIONS } from './survey.mjs'
import { StartupShell } from '../StartupShell.jsx'
import { Vora } from './Vora.jsx'

/** A part is drawn when this many frames came in time one after the other. */
const CALM = 8, IN_TIME = 45
/** A driver this slow draws the rest when it is first shown. */
const LONGEST = 8000

const noop = () => {}, LIT = { left: 60, top: 40, right: 240, bottom: 90, x: 150, y: 65 }
function Ring() { return <div><div className="setup-around" /></div> }
function Engines({ lang, mode }) { return <div className="setup-page">{useEngines({ active: false, lang, mode }).list}</div> }

/** The app underneath draws itself (setup.css). */
const PARTS = {
  app: () => null,
  question: ({ lang }) => <><div className="setup-page"><Question question={QUESTIONS[0]} chosen={[QUESTIONS[0].options[0].id]} onChange={noop} lang={lang} /></div>
    <div><footer className="setup-foot"><Button>{labels[lang].back}</Button><span className="setup-steps"><i data-on="" /><i /></span><Button variant="secondary" aria-disabled="true">{labels[lang].next}</Button></footer>
      <div className="setup-bubble"><div className="setup-words"><p><em>{labels[lang].title}</em></p></div><svg className="setup-tail" viewBox="0 0 26 28"><path d="M-1 0H0C2 10 11 18 26 21 15 25 6 25 0 22H-1Z" /><path d="M0 0C2 10 11 18 26 21 15 25 6 25 0 22" /></svg></div></div></>,
  // Two drawings, each long by itself: a click may have to wait for one, not for both.
  ...Object.fromEntries(MODES.map(row => [row.id, ({ lang }) => <div className="setup-page"><Modes modes={[row]} mode="work" onChange={noop} lang={lang} t={labels[lang]} /></div>])),
  // The radial and conic gradients each need a different shader on a cold driver.
  glow: Ring,
  sweep: Ring,
  engines: Engines,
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

/** @param {{ lang: string, mode: string, season?: string, collapsed: boolean, leaving: boolean, onDone: () => void }} props `onDone` hears once, when all is drawn and Vora is there. While it is `leaving` the first page stands under it. */
export function Prepare({ lang, mode, season, collapsed, leaving, onDone }) {
  const [at, setAt] = useState(0), [there, setThere] = useState(false), part = ORDER[at], ready = !part && there
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => part && !leaving ? whenDrawn(() => setAt(at + 1)) : undefined, [at, leaving])
  useEffect(() => {
    if (leaving) return
    if (ready) return done.current()
    const timer = setTimeout(() => done.current(), LONGEST)
    return () => clearTimeout(timer)
  }, [ready, leaving])
  const Part = PARTS[part]
  return <div className="setup-cover" data-leaving={leaving || undefined}>
    {!leaving && <div className="setup-warm" data-part={part} inert="" aria-hidden="true">
      {Part && <Part lang={lang} mode={mode} />}
      {/* The first page takes her over as she stands (Vora.jsx). */}
      <div className="setup-warm-vora"><div className="setup-right"><Vora talking moods={[]} nod={0} season={season} label="" onReady={() => setThere(true)} /></div></div>
    </div>}
    <StartupShell lang={lang} collapsed={collapsed} stage="drawing" />
  </div>
}
