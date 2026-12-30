/** Draw upcoming controls once during quiet frames so the driver can compile their shaders before the page turns. */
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
const CALM = 8, IN_TIME = 45, SPARE = 22
/** The user has to have left the mouse and the keys alone for this long. */
const IDLE = 300
const ACTS = ['pointermove', 'pointerdown', 'keydown', 'wheel']

const noop = () => {}, LIT = { left: 60, top: 40, right: 240, bottom: 90, x: 150, y: 65 }
function Ring() { return <div><div className="setup-around" /></div> }
function Engines({ lang, mode }) { return <div className="setup-page">{useEngines({ active: false, lang, mode }).list}</div> }

/** The app underneath draws itself (setup.css). */
const PARTS = {
  app: () => null,
  question: ({ lang }) => <><div className="setup-page" data-loose=""><Question question={QUESTIONS[0]} chosen={[QUESTIONS[0].options[0].id]} onChange={noop} lang={lang} /></div>
    <div data-loose=""><footer className="setup-foot"><Button>{labels[lang].back}</Button><span className="setup-steps"><i data-on="" /><i /></span><Button variant="secondary" aria-disabled="true">{labels[lang].next}</Button></footer>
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
// Skip work for pages already on screen. A quick answer leaves the next page another chance.
function ahead(page) {
  if (page === 'welcome') return ['question']
  if (page === 'engines') return ['tour', 'app']
  if (page === 'choose') return ['glow', 'sweep', 'engines', 'app']
  if (page === 0) return ['app', 'glow']
  const modes = MODES.slice(0, page).map(row => row.id)
  if (page >= QUESTIONS.length - 2) modes.push('glow')
  if (page === QUESTIONS.length - 1) modes.push('sweep')
  return modes
}

/** Calls `then` once the window keeps up with what was just put into it, and returns what calls that off. */
export function whenDrawn(then, longest = Infinity, budget = IN_TIME) {
  const begun = performance.now()
  let calm = 0, last = begun, frame = requestAnimationFrame(function tick(now) {
    calm = now - last < budget ? calm + 1 : 0
    last = now
    if (calm < CALM && now - begun < longest) return void (frame = requestAnimationFrame(tick))
    then()
  })
  return () => cancelAnimationFrame(frame)
}

/** @param {{ lang: string, mode: string, page: string | number, ready: boolean }} props Wait for the figure before doing optional work. */
export function Warm({ lang, mode, page, ready }) {
  const [done, setDone] = useState(() => new Set()), [drawing, setDrawing] = useState(null)
  const part = ready && !still() ? ahead(page).find(name => !done.has(name)) : null
  const active = drawing?.page === page && drawing.part === part
  useEffect(() => {
    if (!part) return
    let timer, cancel
    const wait = () => {
      clearTimeout(timer)
      cancel?.()
      timer = setTimeout(() => {
        cancel = whenDrawn(() => setDrawing({ page, part }), Infinity, SPARE)
      }, IDLE)
    }
    // Once mounted, even an interrupted preview has submitted its drawing work.
    const finish = () => {
      setDone(old => new Set(old).add(part))
      setDrawing(null)
    }
    const interrupt = active ? finish : wait
    if (active) cancel = whenDrawn(finish)
    else wait()
    for (const act of ACTS) window.addEventListener(act, interrupt)
    return () => {
      clearTimeout(timer)
      cancel?.()
      for (const act of ACTS) window.removeEventListener(act, interrupt)
    }
  }, [active, part, page])
  if (!active) return null
  const Part = PARTS[part]
  return <div className="setup-warm" data-part={part} inert="" aria-hidden="true"><Part lang={lang} mode={mode} /></div>
}
