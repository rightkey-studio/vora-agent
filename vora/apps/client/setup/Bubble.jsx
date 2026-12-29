/** What Vora says on a first-run page: a bubble she writes in, one character after the other. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { still } from '../../../packages/ui/motion.mjs'

/** Milliseconds from one character to the next, and the rest after a sentence or part of one. */
const PACE = { zh: 62, en: 24 }, PAUSE = 260, BEGIN = 240

/** `==this==` in a line is the part that is marked. */
function parse(raw, lang) {
  const parts = []
  let plain = ''
  // A Chinese line may break after punctuation only, not at the spaces around a name.
  for (const [at, text] of (lang === 'zh' ? raw.replaceAll(' ', '\u00a0') : raw).split('==').entries()) {
    if (!text) continue
    parts.push({ text, marked: at % 2 === 1, start: plain.length })
    plain += text
  }
  return { plain, parts }
}

/**
 * Writes a line. One that was heard before, in either language, stands there at once.
 * @returns {{ plain: string, parts: object[], count: number, writing: boolean, finish: () => void }}
 */
export function useWriting(raw, lang) {
  const { plain, parts } = parse(raw, lang)
  const heard = useRef(new Set()), last = useRef({ plain, lang })
  // What was said is not said again in the other language: it stands there at once.
  if (last.current.lang !== lang && heard.current.has(last.current.plain)) heard.current.add(plain)
  last.current = { plain, lang }
  const whole = heard.current.has(plain) || still()
  const [at, setAt] = useState({ plain, count: 0 })
  const count = whole ? plain.length : at.plain === plain ? at.count : 0
  useEffect(() => {
    if (count >= plain.length) return void heard.current.add(plain)
    const timer = setTimeout(() => setAt({ plain, count: count + 1 }), count === 0 ? BEGIN : /[，。？！,.?!]/u.test(plain[count - 1]) ? PAUSE : PACE[lang])
    return () => clearTimeout(timer)
  }, [plain, count, lang])
  return { plain, parts, count, writing: count < plain.length, finish: () => setAt({ plain, count: plain.length }) }
}

/** What stands in one place on a page. When something else takes the place, a copy stays behind for a moment and leaves. */
export function Leaf({ className, children }) {
  const node = useRef(null)
  useLayoutEffect(() => {
    const own = node.current, stage = own.parentElement
    return () => {
      if (still()) return
      const ghost = own.cloneNode(true), { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = own
      ghost.inert = true
      ghost.setAttribute('aria-hidden', 'true')
      ghost.classList.add('setup-ghost')
      ghost.style.cssText = `left:${left}px; top:${top}px; width:${width}px; height:${height}px`
      stage.append(ghost)
      setTimeout(() => ghost.remove(), 200)
    }
  }, [])
  return <div ref={node} className={className}>{children}</div>
}

/** @param {{ line: string, lang: string, page: string | number, onWriting: (writing: boolean) => void, children?: React.ReactNode }} props `onWriting` hears when she begins and ends to write, `children` stand after the words, in the corner. Every character draws only the bubble again. */
export function Bubble({ line, lang, page, onWriting, children }) {
  const { plain, parts, count, writing, finish } = useWriting(line, lang)
  useLayoutEffect(() => { onWriting(writing) }, [writing])
  const bubble = useRef(null), stood = useRef(null)
  // From page to page it is one bubble: it moves and grows into its next place.
  useLayoutEffect(() => {
    const { offsetTop: top, offsetHeight: height } = bubble.current, from = stood.current
    stood.current = { top, height }
    if (from && (from.top !== top || from.height !== height) && !still()) bubble.current.animate([
      // The margin makes up for the height, so nothing around the bubble moves with it.
      { transform: `translateY(${from.top - top}px)`, height: from.height + 'px', marginBottom: height - from.height + 'px' }, { transform: 'none', height: height + 'px', marginBottom: 0 },
    ], { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
  }, [plain])
  // Each page is read out from her words, and Tab goes on from there.
  useEffect(() => { bubble.current.focus({ preventScroll: true }) }, [page])
  const piece = ({ marked, start }, text, rest) => {
    if (!text) return null
    const Tag = marked ? 'em' : 'span'
    return <Tag key={start + (rest ? '-rest' : '')} className={rest ? 'setup-rest' : undefined}>{text}</Tag>
  }
  return <div ref={bubble} tabIndex={-1} className="setup-bubble" data-writing={writing || undefined} onClick={finish}>
    <span className="setup-spoken" role="status">{plain}</span>
    <Leaf key={plain} className="setup-words"><p><span aria-hidden="true">{parts.flatMap(part => {
      const cut = Math.max(0, Math.min(part.text.length, count - part.start))
      return [piece(part, part.text.slice(0, cut), false), piece(part, part.text.slice(cut), true)]
    })}</span></p>{children}</Leaf>
    <svg className="setup-tail" viewBox="0 0 26 28" aria-hidden="true"><path d="M-1 0H0C2 10 11 18 26 21 15 25 6 25 0 22H-1Z" /><path d="M0 0C2 10 11 18 26 21 15 25 6 25 0 22" /></svg>
  </div>
}
