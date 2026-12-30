/** The stored fraction applies to the two panes, excluding the navigation rail. A page that leads has one of its own, wider than a conversation's. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { watchResizeIntent } from '../resize-intent.mjs'

/** @param {object} props Interface language; `lead` is on when a page leads and not a conversation. @returns {React.ReactElement} Keyboard and pointer resize handle. */
export function Splitter({ lang, lead }) {
  const kept = lead ? 'leadRatio' : 'workspaceRatio', usual = lead ? 0.66 : 0.5
  const handle = useRef(null)
  const [ratio, setRatio] = useState(() => Number(localStorage[kept]) || usual)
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
    localStorage[kept] = String(next)
  }
  // The panes follow the pointer at once; their widths only ease when the workspace opens, closes or changes size.
  const dragging = on => { handle.current.parentElement.toggleAttribute('data-resizing', on) }
  return <div className="workspace-divider" ref={handle} role="separator" aria-orientation="vertical" tabIndex={0}
    aria-label={lang === 'zh' ? lead ? '调整页面与工作区宽度' : '调整对话与工作区宽度' : lead ? 'Resize page and workspace' : 'Resize conversation and workspace'}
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
    onDoubleClick={() => update(usual)}
    onKeyDown={e => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'].includes(e.key)) return
      e.preventDefault()
      update(({ Home: 0, End: 1, Enter: usual, ArrowLeft: actual - 16 / width, ArrowRight: actual + 16 / width })[e.key])
    }} />
}
