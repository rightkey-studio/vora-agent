/** The label shown while a control is hovered or focused, shared by every tooltip in the client. */
import { createElement as h, useEffect, useId, useRef, useState } from 'react'
import { Tooltip as Hint } from 'radix-ui'
import { Popper } from 'radix-ui/internal'

let closeShown = null

/** Whether an ellipsis hides part of the text of `node`. */
export const isClipped = node => node.scrollWidth > node.clientWidth

// A control whose own menu or panel is open needs no label over it.
const popupOpen = node => node?.hasAttribute('aria-haspopup') && node.getAttribute('aria-expanded') === 'true'

// Focus given back by a closing dialog or menu comes from no other control. It shows no label: the pointer is elsewhere.
const onFocus = event => { if (!event.relatedTarget) event.preventDefault() }

/**
 * Radix's `Tooltip.Content` joins the stack of dismissable layers, and only the top layer receives Escape: a visible
 * label would take the key from the dialog, menu or panel under it. This label is positioned by Popper instead and
 * closes on Escape without consuming it. It needs a Radix `Tooltip.Provider` above it, which owns the delays.
 *
 * @param {object} props `children` is the trigger and must accept a ref; `label` is the content. `allow` may refuse to
 * open, given the trigger; it never opens while the trigger's own popup is up. `container` is the portal target, `document.body` by default.
 */
export function Tip({ children, label, className, side = 'top', container, allow }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const escape = event => { if (event.key === 'Escape') close() }
    const scroll = event => { if (event.target.contains?.(trigger.current)) close() }
    closeShown?.()
    closeShown = close
    window.addEventListener('keydown', escape, true)
    window.addEventListener('scroll', scroll, true)
    return () => {
      if (closeShown === close) closeShown = null
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('scroll', scroll, true)
    }
  }, [open])
  return h(Popper.Root, null, h(Hint.Root, {
    open, disableHoverableContent: true, onOpenChange: next => setOpen(next && !popupOpen(trigger.current) && (!allow || allow(trigger.current))),
  },
  h(Popper.Anchor, { asChild: true, ref: trigger },
    h(Hint.Trigger, { asChild: true, onFocus, 'aria-describedby': open ? id : undefined }, children)),
  h(Hint.Portal, { container },
    h(Popper.Content, { id, role: 'tooltip', className, side, sideOffset: 6, collisionPadding: 8, 'data-state': open ? 'open' : 'closed' }, label))))
}
