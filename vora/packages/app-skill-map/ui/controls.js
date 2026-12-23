// Shared controls of the map page, over Radix primitives (no native Select, DESIGN.md §6).
import * as React from 'react'
import { Select, Tooltip } from 'radix-ui'
import { CheckIcon, ChevronDownIcon, SpinnerIcon } from './icons.js'

const h = React.createElement

// Portals render inside the page root so the token layer still applies.
export const PortalContainer = React.createContext(null)
export const usePortalContainer = () => React.useContext(PortalContainer)

// A busy button stays focusable and refuses activation through aria-disabled: native disabled would drop focus.
export const Button = React.forwardRef(function Button({ variant = 'secondary', size = 'md', busy = false, disabled = false, className = '', children, onClick, ...props }, ref) {
  return h('button', {
    ref, type: 'button', ...props,
    className: `skm-button ${className}`.trim(),
    'data-variant': variant,
    'data-size': size,
    disabled: disabled && !busy,
    'aria-disabled': busy || undefined,
    'aria-busy': busy || undefined,
    onClick: busy ? undefined : onClick,
  },
  h('span', { className: 'skm-button-label' }, children),
  busy ? h('span', { className: 'skm-button-spinner' }, h(SpinnerIcon, { className: 'skm-spin' })) : null)
})

// Focus given back by a closing dialog or menu comes from no other control. It shows no label: the pointer is elsewhere.
const onFocus = event => { if (!event.relatedTarget) event.preventDefault() }

// Icon-only buttons need a visible hint as well as a name (DESIGN.md §6.6); `keys` shows the shortcut beside it.
export const IconButton = React.forwardRef(function IconButton({ label, keys, children, className = '', size = 'md', busy = false, side = 'top', onClick, ...props }, ref) {
  const container = usePortalContainer()
  return h(Tooltip.Root, null,
    h(Tooltip.Trigger, { asChild: true, onFocus }, h('button', {
      ref, type: 'button', className: `skm-icon-button ${className}`.trim(), 'data-size': size, 'aria-label': label,
      'aria-busy': busy || undefined, onClick: busy ? undefined : onClick, ...props,
    }, busy ? h(SpinnerIcon, { className: 'skm-spin' }) : children)),
    h(Tooltip.Portal, { container }, h(Tooltip.Content, { className: 'skm-tooltip', side, sideOffset: 6, collisionPadding: 8 }, label, keys ? h('kbd', { className: 'skm-kbd' }, keys) : null)))
})

export function SkillMapSelect({ label, value, options, onValueChange }) {
  const container = usePortalContainer()
  const current = options.find((option) => option.value === value)
  return h(Select.Root, { value, onValueChange },
    h(Select.Trigger, { className: 'skm-select-trigger', 'aria-label': label },
      h(Select.Value, null, current?.label),
      h(Select.Icon, { asChild: true }, h(ChevronDownIcon, { className: 'skm-chevron' }))),
    h(Select.Portal, { container },
      h(Select.Content, { className: 'skm-menu skm-select-content', position: 'popper', align: 'end', sideOffset: 6, collisionPadding: 12 },
        h(Select.Viewport, null, options.map((option) => h(Select.Item, { key: option.value, value: option.value, className: 'skm-menu-item' },
          h(Select.ItemText, null, option.label),
          h(Select.ItemIndicator, { className: 'skm-menu-check' }, h(CheckIcon))))))))
}

// Chip toggles: a pressed state, not a checkbox look.
export function Chip({ pressed, children, className = '', ...props }) {
  return h('button', { type: 'button', className: `skm-chip ${className}`.trim(), 'aria-pressed': pressed, ...props }, children)
}
