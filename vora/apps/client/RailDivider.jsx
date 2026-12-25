/** Width of the navigation rail, dragged at its right edge and kept across launches. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { watchResizeIntent } from './resize-intent.mjs'

const [MIN, MAX, DEFAULT] = [220, 420, 280]

/** @param {object} props Interface language. @returns {React.ReactElement} Keyboard and pointer resize handle. */
export function RailDivider({ lang }) {
  const handle = useRef(null)
  const [width, setWidth] = useState(() => Number(localStorage.navWidth) || DEFAULT)
  const actual = Math.max(MIN, Math.min(MAX, width))
  useLayoutEffect(() => {
    handle.current.parentElement.style.setProperty('--nav-width', actual + 'px')
  }, [actual])
  useEffect(() => watchResizeIntent(handle.current), [])
  function update(value) {
    const next = Math.max(MIN, Math.min(MAX, Math.round(value)))
    setWidth(next)
    localStorage.navWidth = String(next)
  }
  // The rail follows the pointer at once; its width only eases when it opens or closes.
  const dragging = on => { handle.current.parentElement.toggleAttribute('data-resizing', on) }
  return <div className="rail-divider" ref={handle} role="separator" aria-orientation="vertical" tabIndex={0}
    aria-label={lang === 'zh' ? '调整导航宽度' : 'Resize navigation'}
    aria-valuemin={MIN} aria-valuemax={MAX} aria-valuenow={actual}
    onPointerDown={e => {
      if (e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      dragging(true)
      e.preventDefault()
    }}
    onPointerMove={e => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) update(e.clientX - e.currentTarget.parentElement.getBoundingClientRect().left)
    }}
    onPointerUp={() => dragging(false)}
    onPointerCancel={() => dragging(false)}
    onDoubleClick={() => update(DEFAULT)}
    onKeyDown={e => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'].includes(e.key)) return
      e.preventDefault()
      update(({ Home: MIN, End: MAX, Enter: DEFAULT, ArrowLeft: actual - 16, ArrowRight: actual + 16 })[e.key])
    }} />
}
