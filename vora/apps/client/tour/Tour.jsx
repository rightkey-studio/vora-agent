/** One tour: the window goes dark but for one part, and Vora stands beside a card and explains that part. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../../packages/ui/index.jsx'
import { Leaf, useWriting } from '../setup/Bubble.jsx'
import { Vora } from '../setup/Vora.jsx'
import { labelsOf } from './steps.mjs'

const CARD = 264, GAP = 14, EDGE = 12, LEAVE = 260
// Her picture, and where in it she stands: her feet, and her left and right side.
const HER = { width: 160, height: 260, feet: 252, left: 24, right: 122 }
const clamp = (low, value, high) => Math.max(low, Math.min(value, high))

function lit({ at, pad }) {
  const boxes = at.flatMap(name => [...document.querySelectorAll(name)]).map(node => node.getBoundingClientRect()).filter(box => box.width)
  if (!boxes.length) return null
  const [left, top] = ['left', 'top'].map(side => Math.min(...boxes.map(box => box[side])) - pad), [right, bottom] = ['right', 'bottom'].map(side => Math.max(...boxes.map(box => box[side])) + pad)
  return { left, top, right, bottom, width: right - left, height: bottom - top, x: (left + right) / 2, y: (top + bottom) / 2 }
}

/** Where the card, its arrow and Vora stand for a lit part. She never covers it. */
function stand(side, box, height) {
  const wide = innerWidth - EDGE, high = innerHeight - EDGE
  if (side === 'left') {
    // No room beside her: she stands on the card.
    const x = Math.max(EDGE, box.left - GAP - CARD), y = clamp(HER.feet + EDGE, box.y - height / 2 + 60, high - height)
    return { x, y, arrow: ['right', clamp(24, box.y - y, height - 24)], her: [x + CARD / 2 - (HER.left + HER.right) / 2, y - HER.feet + 2] }
  }
  const pair = CARD + HER.right - HER.left + 4
  const x = side === 'right' ? box.right + GAP : clamp(EDGE, side === 'below' ? box.x - CARD / 2 : box.x - pair / 2, wide - pair)
  const y = side === 'right' ? clamp(EDGE, box.y - height / 2, high - height) : side === 'below' ? box.bottom + GAP : box.top - GAP - height
  const ground = side === 'above' ? box.top - 2 : y + height
  return { x, y, arrow: side === 'right' ? ['left', clamp(24, box.y - y, height - 24)] : [side === 'below' ? 'top' : 'bottom', clamp(28, box.x - x, CARD - 28)],
    her: [x + CARD + 4 - HER.left, clamp(4, ground - HER.feet, innerHeight - HER.height)] }
}

/** Whether a step has anything to light in the window as it is. */
export const onScreen = step => lit(step) !== null

/** @param {object} props `steps` from steps.mjs, `end` when it is over or skipped, `season` what is on her head. */
export function Tour({ steps, lang, season, end }) {
  const t = labelsOf(lang)
  const [at, setAt] = useState(0), [spot, setSpot] = useState(null), [leaving, setLeaving] = useState(false)
  const card = useRef(null), step = steps[at], last = at === steps.length - 1
  const words = useWriting(step.line, lang)
  useLayoutEffect(() => {
    const place = () => { const box = lit(step); if (box) setSpot({ box, ...stand(step.side, box, card.current.offsetHeight) }) }
    place()
    const watch = new ResizeObserver(place)
    for (const node of [document.documentElement, card.current, ...step.at.flatMap(name => [...document.querySelectorAll(name)])]) watch.observe(node)
    return () => watch.disconnect()
  }, [step])
  function leave() {
    if (leaving) return
    setLeaving(true)
    document.querySelector('.app-shell').inert = false
    setTimeout(end, LEAVE)
  }
  const go = by => { if (steps[at + by]) setAt(at + by) }
  const forward = () => last ? leave() : go(1)
  // Until the last step the window behind is only to be looked at.
  useLayoutEffect(() => {
    const shell = document.querySelector('.app-shell')
    shell.inert = !step.open
    return () => { shell.inert = false }
  }, [step])
  useEffect(() => {
    function key(event) {
      if (event.key === 'Escape') leave()
      else if (event.target.closest?.('.app-shell')) return
      else if (event.key === 'ArrowRight' && !last) go(1)
      else if (event.key === 'ArrowLeft') go(-1)
      else return
      event.preventDefault()
    }
    // Using what the last step shows is the end of the tour.
    const used = event => { if (step.open && step.at.some(name => event.target.closest?.(name))) leave() }
    window.addEventListener('keydown', key); document.addEventListener('click', used)
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('click', used) }
  })
  useEffect(() => { card.current.querySelector('[data-next]').focus({ preventScroll: true }) }, [at])
  const box = spot?.box, [side, along] = spot?.arrow ?? ['left', 40]
  const hole = box && step.open ? `path(evenodd,"M0 0H${innerWidth}V${innerHeight}H0ZM${box.left} ${box.top}H${box.right}V${box.bottom}H${box.left}Z")` : undefined
  return createPortal(<div className="tour" lang={lang} data-leaving={leaving || undefined} data-ready={spot ? '' : undefined}>
    <div className="tour-block" style={{ clipPath: hole }} />
    <div className="tour-light" style={box && !leaving ? { left: box.left, top: box.top, width: box.width, height: box.height, borderRadius: Math.min(step.round, box.height / 2) } : undefined} />
    <section ref={card} className="tour-card" role="dialog" aria-label={step.title} style={spot && { transform: `translate(${spot.x}px,${spot.y}px)` }} onClick={words.finish}>
      <svg className="tour-arrow" viewBox="0 0 20 10" data-side={side} style={{ '--along': along + 'px' }} aria-hidden="true"><path d="M0 11V10L10 0 20 10V11Z" /><path d="M0 10 10 0 20 10" /></svg>
      <Leaf key={step.id} className="tour-words"><strong>{step.title}</strong>
        <p><span className="setup-spoken" role="status">{words.plain}</span><span aria-hidden="true">{words.parts.map(({ text, marked, start }) => {
          const cut = Math.max(0, Math.min(text.length, words.count - start)), Tag = marked ? 'em' : 'span'
          return <React.Fragment key={start}><Tag>{text.slice(0, cut)}</Tag><Tag className="setup-rest">{text.slice(cut)}</Tag></React.Fragment>
        })}</span></p></Leaf>
      {!last && <Button size="sm" variant="ghost" className="tour-skip" onClick={() => leave()}>{t.skip}</Button>}
      <footer><span className="setup-steps" role="img" aria-label={t.place(at + 1, steps.length)}>{steps.map((row, index) => <i key={row.id} data-on={index <= at || undefined} />)}</span>
        {at > 0 && <Button size="sm" variant="ghost" onClick={() => go(-1)}>{t.back}</Button>}
        <Button size="sm" variant="primary" data-next="" onClick={forward}>{step.next}</Button></footer>
    </section>
    <div className="tour-her" style={spot && { transform: `translate(${spot.her[0]}px,${spot.her[1]}px)` }}><Vora talking={words.writing} moods={step.moods} nod={0} page="tour" season={season} label="Vora" /></div>
  </div>, document.body)
}
