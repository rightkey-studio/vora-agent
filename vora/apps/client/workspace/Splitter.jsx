/** The stored fraction applies to the two panes, excluding the navigation rail. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { watchResizeIntent } from '../resize-intent.mjs'

/** @param {object} props Interface language. @returns {React.ReactElement} Keyboard and pointer resize handle. */
export function Splitter({ lang }) {
  const handle = useRef(null)
  const [ratio, setRatio] = useState(() => Number(localStorage.workspaceRatio) || 0.5)
  const [width, setWidth] = useState(1000)
  const clamp = value => Math.max(420 / width, Math.min(1 - 340 / width, value))
  const actual = clamp(ratio)
  useLayoutEffect(() => {
    const stage = handle.current.parentElement
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width) setWidth(entry.contentRect.width)
    })
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    handle.current.parentElement.style.setProperty('--chat-width', ratio * 100 + '%')
  }, [ratio])
  useEffect(() => watchResizeIntent(handle.current), [])
  function update(value) {
    const next = clamp(value)
    setRatio(next)
    localStorage.workspaceRatio = String(next)
  }
  // The panes follow the pointer at once; their widths only ease when the workspace opens, closes or changes size.
  const dragging = on => { handle.current.parentElement.toggleAttribute('data-resizing', on) }
  return <div className="workspace-divider" ref={handle} role="separator" aria-orientation="vertical" tabIndex={0}
    aria-label={lang === 'zh' ? '调整对话与工作区宽度' : 'Resize conversation and workspace'}
    aria-valuemin={Math.round(42000 / width)} aria-valuemax={Math.round(100 - 34000 / width)} aria-valuenow={Math.round(actual * 100)}
    onPointerDown={e => {
      if (e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      dragging(true)
      e.preventDefault()
    }}
    onPointerMove={e => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) update((e.clientX - e.currentTarget.parentElement.getBoundingClientRect().left) / width)
    }}
    onPointerUp={() => dragging(false)}
    onPointerCancel={() => dragging(false)}
    onDoubleClick={() => update(0.5)}
    onKeyDown={e => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'].includes(e.key)) return
      e.preventDefault()
      update(({ Home: 0, End: 1, Enter: 0.5, ArrowLeft: actual - 16 / width, ArrowRight: actual + 16 / width })[e.key])
    }} />
}
