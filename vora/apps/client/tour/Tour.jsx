/**
 * One tour: the window goes dark but for one part, and Vora stands beside a card and explains that part. What moves from
 * part to part only moves: nothing the size of the window is drawn again on the way.
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../../packages/ui/index.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { Leaf, useWriting } from '../setup/Bubble.jsx'
import { Vora } from '../setup/Vora.jsx'
import { labelsOf } from './steps.mjs'

export const CARD = 264, GAP = 14, EDGE = 12
const LEAVE = 260
// What a step opens for itself is there a moment later.
const SETTLE = 60, PATIENCE = 25
/** How long the light, the card and Vora are on their way (tour.css). */
const MOVE = 480
/** The size a corner of the light is drawn at, in pixels of its radius; smaller ones are scaled. */
const CORNER = 32
// Her picture, and where in it she stands: her feet, and her left and right side.
export const HER = { width: 160, height: 260, feet: 252, left: 24, right: 122 }
export const clamp = (low, value, high) => Math.max(low, Math.min(value, high))

/** The box around all of these parts that are on screen, or null. */
export function lit({ at, pad }) {
  const boxes = at.flatMap(name => [...document.querySelectorAll(name)]).map(node => node.getBoundingClientRect()).filter(box => box.width)
  if (!boxes.length) return null
  const [left, top] = ['left', 'top'].map(side => Math.round(Math.min(...boxes.map(box => box[side]))) - pad), [right, bottom] = ['right', 'bottom'].map(side => Math.round(Math.max(...boxes.map(box => box[side]))) + pad)
  return { left, top, right, bottom, width: right - left, height: bottom - top, x: (left + right) / 2, y: (top + bottom) / 2 }
}

/** She stands on a card at `x`, `y`: beside it there is no room. */
export const above = (x, y) => [x + CARD / 2 - (HER.left + HER.right) / 2, y - HER.feet + 2]

/** Where the card, its arrow and Vora stand for a lit part. She never covers it. */
export function stand(side, box, height) {
  const wide = innerWidth - EDGE, high = innerHeight - EDGE
  if (side === 'left') {
    // No room beside her: she stands on the card.
    const x = Math.max(EDGE, box.left - GAP - CARD), y = clamp(HER.feet + EDGE, box.y - height / 2 + 60, high - height)
    return { x, y, arrow: ['right', clamp(24, box.y - y, height - 24)], her: above(x, y) }
  }
  const pair = CARD + HER.right - HER.left + 4
  const x = side === 'right' ? box.right + GAP : clamp(EDGE, side === 'below' ? box.x - CARD / 2 : box.x - pair / 2, wide - pair)
  const y = side === 'right' ? clamp(EDGE, box.y - height / 2, high - height) : side === 'below' ? box.bottom + GAP : box.top - GAP - height
  const ground = side === 'above' ? box.top - 2 : y + height
  return { x, y, arrow: side === 'right' ? ['left', clamp(24, box.y - y, height - 24)] : [side === 'below' ? 'top' : 'bottom', clamp(28, box.x - x, CARD - 28)],
    her: [x + CARD + 4 - HER.left, clamp(4, ground - HER.feet, innerHeight - HER.height)] }
}

/** No light at all: a point in the middle of the window, for what is explained without a part of it. */
export const unlit = () => ({ box: { left: innerWidth / 2, right: innerWidth / 2, top: innerHeight / 2, bottom: innerHeight / 2, width: 0, height: 0, x: innerWidth / 2, y: innerHeight / 2 }, dark: true })
/** What a step is about cannot be shown in the window as it is: it is told in the middle. */
function told(height) {
  const x = (innerWidth - CARD) / 2, y = clamp(Math.min(HER.feet + EDGE, innerHeight - EDGE - height), (innerHeight - height + HER.feet) / 2, innerHeight - EDGE - height)
  return { ...unlit(), x, y, arrow: null, her: above(x, y) }
}

/** Whether a step has anything to light in the window as it is. */
export const onScreen = step => lit(step) !== null

/**
 * The dark around the lit part: four panels, and in the corners of the light four pieces that round them. It is there before
 * the first part is known, so that the app does not shine up between the first-run pages and the tour.
 * @param {object} props `box` is the lit part, `round` its radius, `moving` whether the light is on its way there, `open` that it takes the whole window for good.
 */
export function Dark({ box, round = 0, moving, open }) {
  // The light opens out of the middle of the first part: it has to have been there, closed, for a frame.
  const [lighted, setLighted] = useState(false)
  useEffect(() => {
    if (!box || lighted) return
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => setLighted(true)) })
    return () => cancelAnimationFrame(frame)
  }, [box, lighted])
  return createPortal(<Panels {...{ box, round, open, lighted }} moving={moving && lighted} />, document.body)
}

/** What `Dark` is made of; the first-run pages draw it ahead (setup/Warm.jsx). */
export function Panels({ box, round, moving, open, lighted }) {
  const wide = innerWidth, high = innerHeight, x = box?.x ?? wide / 2, y = box?.y ?? high / 2
  const { left, top, right, bottom } = open ? { left: 0, top: 0, right: wide, bottom: high } : lighted ? box : { left: x, top: y, right: x, bottom: y }
  // The panels reach under each other, or a line would show between them on the way.
  const panel = (x, y, width, height) => ({ transform: `translate(${x}px,${y}px) scale(${width / 100},${height / 100})` })
  const size = open ? 0 : Math.min(round, (bottom - top) / 2) / CORNER, corner = (x, y, turn) => ({ transform: `translate(${x}px,${y}px) rotate(${turn}deg) scale(${size})` })
  return <div className="tour-dark" data-moving={moving || undefined} data-open={open || undefined} aria-hidden="true">
    <i style={panel(0, 0, wide, top)} /><i style={panel(0, bottom, wide, high - bottom)} />
    <i style={panel(0, top - 1, left, bottom - top + 2)} /><i style={panel(right, top - 1, wide - right, bottom - top + 2)} />
    <b style={corner(left, top, 0)} /><b style={corner(right, top, 90)} /><b style={corner(right, bottom, 180)} /><b style={corner(left, bottom, 270)} />
  </div>
}

/** What she says about a step; every character draws only these words again. `finish` is handed out so that a click anywhere on the card completes them. */
function Words({ id, title, line, lang, onWriting, finish }) {
  const words = useWriting(line, lang)
  finish.current = words.finish
  useLayoutEffect(() => { onWriting(words.writing) }, [words.writing])
  return <Leaf key={id} className="tour-words"><strong>{title}</strong>
    <p><span className="setup-spoken" role="status">{words.plain}</span><span aria-hidden="true">{words.parts.map(({ text, marked, start }) => {
      const cut = Math.max(0, Math.min(text.length, words.count - start)), Tag = marked ? 'em' : 'span'
      return <React.Fragment key={start}><Tag>{text.slice(0, cut)}</Tag><Tag className="setup-rest">{text.slice(cut)}</Tag></React.Fragment>
    })}</span></p></Leaf>
}

/**
 * @param {object} props
 * @param {object[]} props.steps From steps.mjs. One with a `place(height, found)` says itself where all stands, or null while it cannot yet.
 * @param {(what: object) => void} props.light Hears what `Dark` is to show.
 * @param {(how?: 'done' | 'skip' | 'log') => void} props.end It is over.
 * @param {string} [props.season] What is on her head.
 * @param {(step: object) => Promise<unknown> | void} [props.arrive] A step begins; what it answers is `found` above.
 * @param {string} [props.aside] What the corner of the last card offers, in place of 跳过.
 * @param {{ id: string, line: string } | null} [props.reply] What she says instead, once the user did what the step asked for.
 * @param {React.ReactNode} [props.children] What stands over the dark, under the card.
 */
export function Tour({ steps, lang, season, light, end, arrive, aside, reply, children }) {
  const t = labelsOf(lang)
  // `spot` is where all goes, `there` where it has arrived: the rim of the light and the arrow only show there.
  const [at, setAt] = useState(0), [spot, setSpot] = useState(null), [there, setThere] = useState(null), [leaving, setLeaving] = useState(false), [talking, setTalking] = useState(false)
  const card = useRef(null), finish = useRef(null), tall = useRef(0), step = steps[at], last = at === steps.length - 1
  const moving = spot !== null && there?.step !== step
  useLayoutEffect(() => {
    let live = true, arrived = still(), lost = false, found, timer
    const place = () => {
      const height = card.current.offsetHeight, box = step.place ? null : lit(step)
      const to = step.place ? step.place(height, found) : box && { box, ...stand(step.side, box, height) }
      if (!to && !lost) return false
      const next = { step, ...to ?? told(height) }
      setSpot(next)
      if (arrived) setThere(next)
      return true
    }
    // Once there it keeps to its part, which the window may move; until then only the way there counts.
    const watch = new ResizeObserver(() => { if (arrived) place() })
    const look = left => {
      if (!live) return
      lost = !left
      if (!place()) { timer = setTimeout(look, SETTLE, left - 1); return }
      for (const node of [document.documentElement, card.current, ...step.at.flatMap(name => [...document.querySelectorAll(name)])]) watch.observe(node)
      timer = setTimeout(() => { arrived = true; place() }, MOVE + 40)
    }
    const opening = arrive?.(step), begin = value => { found = value; look(PATIENCE) }
    if (opening) opening.then(begin, () => begin()); else begin()
    // The card grows or shrinks into the new words; its buttons stay at its foot.
    const height = card.current.offsetHeight, grown = tall.current && tall.current !== height && !arrived && card.current.animate([{ height: tall.current + 'px' }, { height: height + 'px' }], { duration: MOVE, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
    tall.current = height
    return () => { live = false; grown && grown.cancel(); watch.disconnect(); clearTimeout(timer) }
  }, [step])
  useLayoutEffect(() => { light({ box: spot?.box ?? null, round: step.round, moving, open: leaving }) }, [spot, step, moving, leaving])
  function leave(how) {
    if (leaving) return
    setLeaving(true)
    document.querySelector('.app-shell').inert = false
    setTimeout(() => end(how), LEAVE)
  }
  const go = by => { if (steps[at + by]) setAt(at + by) }
  const forward = () => last ? leave('done') : go(1)
  // Until the last step the window behind is only to be looked at.
  useLayoutEffect(() => {
    const shell = document.querySelector('.app-shell')
    shell.inert = !step.open
    return () => { shell.inert = false }
  }, [step])
  useEffect(() => {
    function key(event) {
      if (event.key === 'Escape') leave('skip')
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
  const box = spot?.box, placed = there ?? spot, [side, along] = placed?.arrow ?? ['left', 40], rim = there?.dark ? null : there?.box
  const hole = box && step.open ? `path(evenodd,"M0 0H${innerWidth}V${innerHeight}H0ZM${box.left} ${box.top}H${box.right}V${box.bottom}H${box.left}Z")` : undefined
  const write = useCallback(writing => setTalking(writing), [])
  return createPortal(<div className="tour" lang={lang} data-leaving={leaving || undefined} data-ready={spot ? '' : undefined} data-moving={moving || undefined}>
    <div className="tour-block" style={{ clipPath: hole }} onClick={() => finish.current()} />
    {children}
    {rim && <div className="tour-rim" style={{ transform: `translate(${rim.left}px,${rim.top}px)`, width: rim.width, height: rim.height, borderRadius: Math.min(there.step.round, rim.height / 2) }} />}
    <section ref={card} className="tour-card" role="dialog" aria-label={step.title} style={spot && { transform: `translate(${spot.x}px,${spot.y}px)` }} onClick={() => finish.current()}>
      {placed?.arrow !== null && <svg className="tour-arrow" viewBox="0 0 20 10" data-side={side} style={{ '--along': along + 'px' }} aria-hidden="true"><path d="M0 11V10L10 0 20 10V11Z" /><path d="M0 10 10 0 20 10" /></svg>}
      <Words {...{ lang, finish }} id={reply?.id ?? step.id} title={step.title} line={reply?.line ?? step.line} onWriting={write} />
      {(!last || aside) && <Button size="sm" variant="ghost" className="tour-skip" onClick={() => leave(last ? 'log' : 'skip')}>{last ? aside : t.skip}</Button>}
      <footer><span className="setup-steps" role="img" aria-label={t.place(at + 1, steps.length)}>{steps.map((row, index) => <i key={row.id} data-on={index <= at || undefined} />)}</span>
        {at > 0 && <Button size="sm" variant="ghost" onClick={() => go(-1)}>{t.back}</Button>}
        <Button size="sm" variant="primary" data-next="" onClick={forward}>{step.next}</Button></footer>
    </section>
    <div className="tour-her" style={spot && { transform: `translate(${spot.her[0]}px,${spot.her[1]}px)` }}><Vora talking={talking} moods={step.moods} nod={reply ? 1 : 0} season={season} label="Vora" /></div>
  </div>, document.body)
}
