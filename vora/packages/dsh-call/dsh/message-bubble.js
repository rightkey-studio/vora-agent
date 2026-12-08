import React, { useCallback, useRef, useState } from 'react'
import { Popper, Presence } from 'radix-ui/internal'
import { useCollisionPadding } from './safe-area.js'

const h = React.createElement

// A bubble above the character's head. It sits on the element it is rendered in (the
// message layer, which marks the head) and follows it as the character moves or is
// resized, stays inside the visible page, and leaves with its closing animation. `tail` is for live speech: when the text outgrows the bubble
// the newest words stay in view; any other text keeps its beginning.
export function MessageBubble({ children, tone = 'info', role = 'status', tail = false }) {
  const collisionPadding = useCollisionPadding()
  const shown = useRef(children), watch = useRef(null)
  const [clipped, setClipped] = useState(false)
  // The text box is measured whenever it or what it holds changes size: it mounts after the bubble is placed.
  const text = useCallback(node => {
    watch.current?.disconnect()
    if (!node) return
    watch.current = new ResizeObserver(() => setClipped(node.scrollHeight > node.clientHeight + 1))
    watch.current.observe(node); watch.current.observe(node.firstElementChild)
  }, [])
  const present = children !== null && children !== undefined && children !== false && children !== ''
  // The closing animation plays over what was last said.
  if (present) shown.current = children
  return h(Popper.Root, null,
    h(Popper.Anchor, { className: 'dsh-message-anchor' }),
    h(Presence.Root, { present }, h(Popper.Content, {
      className: `dsh-message-bubble dsh-message-bubble-${tone}`, 'data-state': present ? 'open' : 'closed',
      side: 'top', sideOffset: 6, collisionPadding, updatePositionStrategy: 'always', role, 'aria-live': role === 'alert' ? 'assertive' : 'polite',
    }, h('div', { ref: text, className: 'dsh-message-text', 'data-tail': tail, 'data-clipped': clipped }, h('div', null, shown.current)))))
}
