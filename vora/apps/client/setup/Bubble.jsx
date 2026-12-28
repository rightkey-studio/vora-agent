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
 * Writes a line. One that was heard before stands there at once.
 * @returns {{ plain: string, parts: object[], count: number, writing: boolean, finish: () => void }}
 */
export function useWriting(raw, lang) {
  const { plain, parts } = parse(raw, lang)
  const heard = useRef(new Set())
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

/** The words of one line. When the next one comes, a copy stays behind for a moment and fades. */
function Words({ children }) {
  const node = useRef(null)
  useLayoutEffect(() => {
    const own = node.current, stage = own.parentElement
    return () => {
      if (still()) return
      const ghost = own.cloneNode(true), { offsetLeft: left, offsetTop: top, offsetWidth: width } = own
      ghost.inert = true
      ghost.setAttribute('aria-hidden', 'true')
      ghost.classList.add('setup-ghost')
      ghost.style.cssText = `left:${left}px; top:${top}px; width:${width}px`
      stage.append(ghost)
      setTimeout(() => ghost.remove(), 200)
    }
  }, [])
  return <div ref={node} className="setup-words"><p>{children}</p></div>
}

/** @param {ReturnType<typeof useWriting>} props */
export function Bubble({ plain, parts, count, writing, finish }) {
  const bubble = useRef(null)
  // The page is read out from her words, and Tab goes on from there.
  useEffect(() => { bubble.current.focus({ preventScroll: true }) }, [])
  const piece = ({ marked, start }, text, rest) => {
    if (!text) return null
    const Tag = marked ? 'em' : 'span'
    return <Tag key={start + (rest ? '-rest' : '')} className={rest ? 'setup-rest' : undefined}>{text}</Tag>
  }
  return <div ref={bubble} tabIndex={-1} className="setup-bubble" data-writing={writing || undefined} onClick={finish}>
    <span className="setup-spoken" role="status">{plain}</span>
    <Words key={plain}><span aria-hidden="true">{parts.flatMap(part => {
      const cut = Math.max(0, Math.min(part.text.length, count - part.start))
      return [piece(part, part.text.slice(0, cut), false), piece(part, part.text.slice(cut), true)]
    })}</span></Words>
    <svg className="setup-tail" viewBox="0 0 26 28" aria-hidden="true"><path d="M-1 0H0C2 10 11 18 26 21 15 25 6 25 0 22H-1Z" /><path d="M0 0C2 10 11 18 26 21 15 25 6 25 0 22" /></svg>
  </div>
}
