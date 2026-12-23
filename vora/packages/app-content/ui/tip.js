import * as React from 'react'
import { Tooltip } from 'radix-ui'

// The site-wide hint (DESIGN.md §6.6): 150ms in, the next control within 500ms shows at once, above the control unless
// there is no room, with an arrow at the control's centre. Keys sit in a keycap slot to the right of the text.
const h = React.createElement
export const TIP_TIMING = { delayDuration: 150, skipDelayDuration: 500 }

// Focus given back by a closing dialog or menu comes from no other control. It shows no label: the pointer is elsewhere.
const onFocus = event => { if (!event.relatedTarget) event.preventDefault() }

export function Hint({ label, keys, side = 'top', children }) {
  if (!label) return children
  return h(Tooltip.Root, null, h(Tooltip.Trigger, { asChild: true, onFocus }, children),
    h(Tooltip.Portal, null, h(Tooltip.Content, { className: 'org-social-tooltip', side, sideOffset: 6, collisionPadding: 8 },
      label, keys ? h('kbd', null, keys) : null, h(Tooltip.Arrow, { className: 'org-social-tooltip-arrow', width: 10, height: 5 }))))
}
