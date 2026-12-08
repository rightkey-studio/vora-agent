import React from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Tip } from './tooltip.js'
import { AudioLinesIcon, Cancel01Icon, EarIcon, Mic01Icon, MicOff01Icon } from '@hugeicons/core-free-icons'

const h = React.createElement
const icons = {
  voice: AudioLinesIcon,
  close: Cancel01Icon,
  listen: EarIcon,
  mic: Mic01Icon,
  micOff: MicOff01Icon,
}
export const CallButton = React.forwardRef(function CallButton({ label, title = label, tipOff = false, kind, children, className = '', pressed, ...props }, ref) {
  return h(Tip, { text: title, off: tipOff }, h('button', { ref, type: 'button', className: 'dsh-call-control ' + className, 'aria-label': label, 'aria-pressed': pressed, ...props },
    children || h(HugeiconsIcon, { icon: icons[kind], size: 14, 'aria-hidden': true })))
})
