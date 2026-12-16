// One toast at the bottom centre (DESIGN.md §8): a new message replaces the text in place, hovering pauses the
// countdown, and an undoable change carries 撤销.
import * as React from 'react'

const h = React.createElement
const { useEffect, useMemo, useRef, useState } = React

export function useToast() {
  const [message, setMessage] = useState(null)
  return useMemo(() => ({
    message,
    show: (text, { stay = false, undo } = {}) => setMessage({ text, stay, undo, key: Date.now() + Math.random() }),
    hide: () => setMessage(null),
  }), [message])
}

export function Toast({ toast }) {
  const { message } = toast
  const [paused, setPaused] = useState(false)
  const left = useRef(0)
  const started = useRef(0)
  const duration = message?.undo ? 9000 : 4200

  useEffect(() => { left.current = duration; setPaused(false) }, [message?.key])
  useEffect(() => {
    if (!message || message.stay || paused) return undefined
    started.current = performance.now()
    const timer = setTimeout(toast.hide, left.current)
    return () => { clearTimeout(timer); left.current -= performance.now() - started.current }
  }, [message?.key, paused])

  if (!message) return null
  return h('div', {
    className: 'skm-toast', role: 'status', 'data-paused': paused ? 'true' : undefined,
    onPointerEnter: () => setPaused(true), onPointerLeave: () => setPaused(false),
  },
  h('span', { className: 'skm-toast-text' }, message.text),
  message.undo ? h('button', { type: 'button', className: 'skm-toast-action', onClick: () => { toast.hide(); message.undo() } }, '撤销') : null,
  message.stay ? null : h('i', { key: message.key, className: 'skm-toast-timer', style: { animationDuration: `${duration}ms` } }))
}
