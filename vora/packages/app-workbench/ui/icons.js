import * as React from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Add01Icon, AlertCircleIcon, ArrowDown01Icon, ArrowLeft01Icon, ArrowRight01Icon, Bug02Icon, Cancel01Icon,
  DashboardSquareEditIcon, Flag02Icon, HelpCircleIcon, Loading03Icon, PreferenceHorizontalIcon, Tick02Icon,
} from '@hugeicons/core-free-icons'

const h = React.createElement

function icon(shape, size) {
  return function WorkbenchIcon(props) {
    return h(HugeiconsIcon, { icon: shape, size, strokeWidth: 1.5, 'aria-hidden': true, ...props })
  }
}

export const AppIcon = icon(DashboardSquareEditIcon, 16)
export const CloseIcon = icon(Cancel01Icon, 16)
export const ChevronDownIcon = icon(ArrowDown01Icon, 14)
export const ChevronRightIcon = icon(ArrowRight01Icon, 14)
export const ChevronLeftIcon = icon(ArrowLeft01Icon, 16)
export const ChevronNextIcon = icon(ArrowRight01Icon, 16)
export const PlusIcon = icon(Add01Icon, 14)
export const CheckIcon = icon(Tick02Icon, 14)
export const AlertIcon = icon(AlertCircleIcon, 16)
export const SpinnerIcon = icon(Loading03Icon, 16)
export const CustomizeIcon = icon(PreferenceHorizontalIcon, 18)
export const HelpIcon = icon(HelpCircleIcon, 14)

// Priority 1 to 4; the tone follows the level. Without a label it is
// decoration beside visible text.
export function PriorityFlag({ priority, label }) {
  const name = label === undefined ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label }
  return h('span', { className: 'wb-priority', 'data-priority': priority, ...name }, h(HugeiconsIcon, { icon: Flag02Icon, size: 14, strokeWidth: 1.5, 'aria-hidden': true }))
}

export function BugIcon() {
  return h('span', { className: 'wb-bug', role: 'img', 'aria-label': '缺陷' }, h(HugeiconsIcon, { icon: Bug02Icon, size: 14, strokeWidth: 1.5, 'aria-hidden': true }))
}

// The five state glyphs are the workbench's own vocabulary (design memory
// point); `dropped` is the finished glyph for work closed without its result.
const STATE_SHAPES = {
  todo: [['circle', { cx: 8, cy: 8, r: 6, className: 'wb-glyph-ring' }]],
  doing: [['circle', { cx: 8, cy: 8, r: 6, className: 'wb-glyph-ring' }], ['path', { d: 'M8 4a4 4 0 0 1 0 8z', className: 'wb-glyph-fill' }]],
  waiting: [['circle', { cx: 8, cy: 8, r: 6, className: 'wb-glyph-ring wb-glyph-dashed' }]],
  verify: [['circle', { cx: 8, cy: 8, r: 6, className: 'wb-glyph-ring' }], ['circle', { cx: 8, cy: 8, r: 2.5, className: 'wb-glyph-fill' }]],
  done: [['circle', { cx: 8, cy: 8, r: 7, className: 'wb-glyph-fill' }], ['path', { d: 'M5 8.2 7.1 10.3 11 6', className: 'wb-glyph-check' }]],
  // The dash is a hole, not a stroke in the card color: cards can be translucent (KB-160).
  dropped: [['path', { d: 'M1 8a7 7 0 1 0 14 0a7 7 0 1 0-14 0ZM5.5 7.15h5a.85.85 0 0 1 0 1.7h-5a.85.85 0 0 1 0-1.7Z', className: 'wb-glyph-fill', fillRule: 'evenodd' }]],
}

export function StateGlyph({ state, size = 16, label }) {
  const a11y = label === undefined ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label }
  return h('svg', { className: 'wb-glyph', 'data-state-glyph': state, width: size, height: size, viewBox: '0 0 16 16', focusable: 'false', ...a11y },
    STATE_SHAPES[state].map(([tag, props], index) => h(tag, { key: index, ...props })))
}
