import * as React from 'react'
import { AlertDialog, Checkbox, Select, Switch, Tooltip } from 'radix-ui'
import { MENU_ROW, attachMenuHighlight } from '../../ui/menu-highlight.mjs'
import { Tip, isClipped } from '../../ui/tip.mjs'
import { CheckIcon, ChevronIcon } from './icons.js'

const h = React.createElement

// Portals render inside the chat root so the token layer still applies to tooltips.
export const PortalContainer = React.createContext(null)

// The name of a control with no visible text, shown on hover and on keyboard
// focus (U-029); the control carries the same name as its accessible name.
// The trigger's open state replaces the control's own `data-state`, so such a
// control is styled by its ARIA state (`aria-checked`, `aria-expanded`).
export function Hint({ label, children }) {
  const container = React.useContext(PortalContainer)
  return h(Tip, { className: 'pc-tooltip', container, label }, children)
}

// One line of text that ends in an ellipsis when it does not fit; only then does hovering show all of it.
export function ClippedText({ className, text }) {
  const container = React.useContext(PortalContainer)
  return h(Tip, { className: 'pc-tooltip', container, label: text, allow: isClipped },
    h('span', { className }, text))
}

// What a control of the composer's toolbar says, on hover, while its words are cut or left out for want of room.
export function Shortened({ label, children }) {
  const container = React.useContext(PortalContainer)
  return h(Tip, { className: 'pc-tooltip', container, label, allow: node => {
    const words = node.querySelector('.pc-select-value')
    return !words.offsetWidth || isClipped(words)
  } }, children)
}

// A button whose only content is an icon: its name is the tooltip and the accessible name.
export const IconButton = React.forwardRef(function IconButton({ label, className = '', variant = 'quiet', children, ...props }, ref) {
  return h(Hint, { label },
    h('button', { ref, type: 'button', className: `pc-icon-button ${className}`.trim(), 'data-variant': variant, 'aria-label': label, ...props }, children))
})

// Unavailable is `aria-disabled`, never native `disabled`: a focused button that turns disabled drops focus to the page (KB-168).
// A busy button keeps its width and refuses clicks the same way.
export const Button = React.forwardRef(function Button({ variant = 'secondary', className = '', busy = false, onClick, children, ...props }, ref) {
  return h('button', {
    ref, type: 'button', className: `pc-button ${className}`.trim(), 'data-variant': variant,
    ...(busy ? { 'aria-busy': 'true', 'aria-disabled': 'true' } : {}), ...props,
    onClick: busy || props['aria-disabled'] === 'true' ? undefined : onClick,
  }, children)
})

export function TooltipProvider({ children }) {
  return h(Tooltip.Provider, { delayDuration: 150, skipDelayDuration: 500 }, children)
}

// The package's Select over Radix (DESIGN §6.3): `groups` are labelled lists
// of `{ value, label, note?, description?, icon?, disabled?, hint? }`; an icon leads its option and, for the chosen
// one, the trigger; a disabled option is shown,
// not chosen, and a hint is one that says what to do, its note on a line of its own. Radix values cannot be empty, so callers name
// a "no choice" option with a value of their own. A busy Select stays focusable
// and only refuses to open (KB-168). `display` words the chosen option on the
// trigger when its label alone would not say what is chosen; `variant: 'bar'`
// is the borderless trigger of the composer's toolbar, opening upwards.
export function PartnerSelect({ label, value, groups, onValueChange, busy = false, placeholder = '请选择', id, display = option => option.label, variant, tone, below = variant !== 'bar', align = 'end', colon = '：' }) {
  const container = React.useContext(PortalContainer)
  const [open, setOpen] = React.useState(false)
  // Held until the list has left: Radix blocks the pointer, and so :hover, that long.
  const [list, setList] = React.useState(null)
  const current = groups.flatMap(group => group.options).find(option => option.value === value)
  const detach = React.useRef(null)
  const viewport = React.useCallback(node => {
    detach.current?.()
    detach.current = node ? attachMenuHighlight(node, node.querySelector(':scope > .pc-glide')) : null
  }, [])
  const bar = variant === 'bar'
  const name = bar && current ? label + colon + display(current) : label
  const named = trigger => bar ? h(Shortened, { label: name }, trigger) : trigger
  return h(Select.Root, { value, onValueChange, open, onOpenChange: next => setOpen(next && !busy) },
    named(h(Select.Trigger, { id, className: 'pc-select-trigger', 'data-held': list ? '' : undefined, 'data-variant': variant, 'data-tone': tone, 'aria-label': name, 'aria-busy': busy ? 'true' : undefined, 'aria-disabled': busy ? 'true' : undefined },
      current?.icon ? h(current.icon) : null,
      h('span', { className: 'pc-select-value' }, h(Select.Value, { placeholder }, current ? display(current) : null)),
      h(Select.Icon, { asChild: true }, h(ChevronIcon, { className: 'pc-chevron' })))),
    h(Select.Portal, { container },
      // Radix does not take the ref back when the list leaves; it gives the focus back then.
      h(Select.Content, { ref: setList, onCloseAutoFocus: () => setList(null), className: 'pc-menu pc-select-content', position: 'popper', side: below ? 'bottom' : 'top', align, sideOffset: bar ? 8 : 6, collisionPadding: 12,
        // A list that opens inside a dialog stays within it.
        collisionBoundary: container?.closest?.('.vora-dialog') ?? undefined },
        h(Select.Viewport, { ref: viewport }, h('span', { className: 'pc-glide', 'aria-hidden': 'true' }), groups.map((group, index) => h(Select.Group, { key: group.label ?? index },
          index > 0 ? h(Select.Separator, { className: 'pc-menu-separator' }) : null,
          group.label ? h(Select.Label, { className: 'pc-menu-label' }, group.label) : null,
          group.options.map(option => h(Select.Item, { key: option.value, value: option.value, disabled: option.disabled, className: 'pc-menu-item', [MENU_ROW]: '', 'data-kind': option.hint ? 'hint' : option.description ? 'described' : undefined },
            option.icon ? h(option.icon, { className: 'pc-menu-icon' }) : null,
            h('span', { className: 'pc-menu-text' }, h(Select.ItemText, null, option.label), option.note || option.description ? h('span', { className: 'pc-menu-note' }, option.note ?? option.description) : null),
            h(Select.ItemIndicator, { className: 'pc-menu-check' }, h(CheckIcon))))))))))
}

export function Toggle({ checked, onCheckedChange, busy = false, ...props }) {
  return h(Switch.Root, {
    className: 'pc-toggle', checked, ...props,
    'aria-busy': busy ? 'true' : undefined, 'aria-disabled': busy ? 'true' : undefined,
    onCheckedChange: next => { if (!busy) onCheckedChange(next) },
  }, h(Switch.Thumb, { className: 'pc-toggle-thumb' }))
}

// DESIGN §6.5: the label is text beside the box, and pressing it checks the box too.
export function CheckField({ label, checked, onCheckedChange }) {
  const id = React.useId()
  return h('div', { className: 'pc-check-field' },
    h(Checkbox.Root, { id, className: 'pc-checkbox', checked, onCheckedChange: next => onCheckedChange(next === true) },
      h(Checkbox.Indicator, { className: 'pc-checkbox-mark' }, h(CheckIcon))),
    h('label', { htmlFor: id }, label))
}

// A confirmation the user chose to skip, kept in this browser only, as Cindy's
// "下次不再提醒": removing the key asks again. Storage that cannot be read or
// written (a private window) just asks every time.
const SKIP_PREFIX = 'dsh-assistant.confirm-skip:'

export function confirmSkipped(key) {
  try { return localStorage.getItem(SKIP_PREFIX + key) === '1' } catch { return false }
}

function skipConfirm(key) {
  try { localStorage.setItem(SKIP_PREFIX + key, '1') } catch { /* asked again next time */ }
}

// Asks before a step that cannot be taken back. A click on
// the scrim is the cancel button (DESIGN §6.8), where focus starts. With
// `rememberKey`, a "下次不再提醒" box: checked when the step is confirmed, the
// caller skips this dialog from then on (`confirmSkipped`).
export function Confirm({ open, onOpenChange, title, description, action, cancel = '取消', danger = false, busy = false, rememberKey, onConfirm }) {
  const container = React.useContext(PortalContainer)
  // A caller whose step is under way keeps the dialog open itself.
  return h(AlertDialog.Root, { open, onOpenChange },
    h(AlertDialog.Portal, { container },
      h(AlertDialog.Overlay, { className: 'pc-scrim', 'data-layer': 'confirm', onClick: () => onOpenChange(false) }),
      h(AlertDialog.Content, { className: 'pc-dialog', 'data-layer': 'confirm' },
        h(AlertDialog.Title, { className: 'pc-dialog-title' }, title),
        h(AlertDialog.Description, { className: 'pc-dialog-text' }, description),
        h(ConfirmActions, { action, cancel, danger, busy, rememberKey, onConfirm }))))
}

// Inside the dialog's content, so the box starts unchecked each time it opens.
function ConfirmActions({ action, cancel, danger, busy, rememberKey, onConfirm }) {
  const [remember, setRemember] = React.useState(false)
  return h(React.Fragment, null,
    rememberKey ? h(CheckField, { label: '下次不再提醒', checked: remember, onCheckedChange: setRemember }) : null,
    h('div', { className: 'pc-dialog-actions' },
      h(AlertDialog.Cancel, { asChild: true }, h(Button, { variant: 'secondary' }, cancel)),
      h(Button, {
        variant: danger ? 'danger' : 'primary', busy,
        onClick: () => {
          if (rememberKey && remember) skipConfirm(rememberKey)
          onConfirm()
        },
      }, action)))
}
