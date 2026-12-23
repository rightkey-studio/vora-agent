import * as React from 'react'
import { DropdownMenu, Popover, Select, Switch, Tooltip } from 'radix-ui'
import { DayPicker } from 'react-day-picker'
import { zhCN } from 'react-day-picker/locale'
import { AlertIcon, CheckIcon, ChevronDownIcon, HelpIcon, PriorityFlag, SpinnerIcon, StateGlyph } from './icons.js'
import { executorLabel, HUMAN_EXECUTOR, PRIORITY_LABELS, PRIORITY_ORDER, stateIcon, stateLabel, transitions } from './status.js'

const h = React.createElement

// Portals render inside the workbench root so the token layer still applies.
export const PortalContainer = React.createContext(null)

export function usePortalContainer() {
  return React.useContext(PortalContainer)
}

// Resolutions by id, as the shell last loaded them (status.js helpers).
export const Resolutions = React.createContext({})

export function useResolutions() {
  return React.useContext(Resolutions)
}

// Executors in definition order, as the shell last loaded them.
export const Executors = React.createContext([])

export function useExecutors() {
  return React.useContext(Executors)
}

// A busy button stays focusable: native disabled would drop focus to the
// document while the request runs, and a failed write would leave the person
// nowhere. It refuses activation through aria-disabled instead.
export const Button = React.forwardRef(function Button({ variant = 'secondary', size = 'md', busy = false, disabled = false, className = '', children, onClick, ...props }, ref) {
  return h('button', {
    ref, type: 'button', ...props,
    className: `wb-button ${className}`.trim(),
    'data-variant': variant,
    'data-size': size,
    disabled: disabled && !busy,
    'aria-disabled': busy || undefined,
    'aria-busy': busy || undefined,
    onClick: busy ? undefined : onClick,
  },
  h('span', { className: 'wb-button-label' }, children),
  busy ? h('span', { className: 'wb-button-spinner' }, h(SpinnerIcon, { className: 'wb-spin' })) : null)
})

// Focus given back by a closing dialog or menu comes from no other control. It shows no label: the pointer is elsewhere.
const onFocus = event => { if (!event.relatedTarget) event.preventDefault() }

// Icon-only buttons need a visible hint as well as a name (DESIGN §6.6).
export const IconButton = React.forwardRef(function IconButton({ label, children, className = '', size = 'md', ...props }, ref) {
  const container = usePortalContainer()
  return h(Tooltip.Root, null,
    h(Tooltip.Trigger, { asChild: true, onFocus }, h('button', { ref, type: 'button', className: `wb-icon-button ${className}`.trim(), 'data-size': size, 'aria-label': label, ...props }, children)),
    h(Tooltip.Portal, { container }, h(Tooltip.Content, { className: 'wb-tooltip', side: 'top', sideOffset: 6, collisionPadding: 8 }, label)))
})

export function Meter({ done, total, label, segments = 12 }) {
  return h('span', {
    className: 'wb-meter', role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': done,
    style: { '--wb-segments': segments },
  }, h('i', { style: { width: `${total === 0 ? 0 : (done / total) * 100}%` } }))
}

// The first letter of the name; the tone tells a person from an agent.
// Letters repeat (Codex, Claude Code), so a standalone avatar names its
// executor on hover; beside the visible name it is decoration. Until the
// shell has loaded the names, the circle stays empty rather than guess.
export function Avatar({ executor, decorative = false }) {
  const container = usePortalContainer()
  const executors = useExecutors()
  const label = executorLabel(executors, executor)
  const tone = executor === HUMAN_EXECUTOR ? 'me' : 'agent'
  const letter = executors.some((entry) => entry.id === executor) ? [...label][0].toUpperCase() : ''
  if (decorative) return h('span', { className: 'wb-avatar', 'data-executor': tone, 'aria-hidden': true }, letter)
  return h(Tooltip.Root, null,
    h(Tooltip.Trigger, { asChild: true, onFocus }, h('span', { className: 'wb-avatar', 'data-executor': tone, role: 'img', 'aria-label': `执行：${label}` }, letter)),
    h(Tooltip.Portal, { container }, h(Tooltip.Content, { className: 'wb-tooltip', side: 'left', sideOffset: 6, collisionPadding: 8 }, label)))
}

export function InlineError({ message, onRetry, busy = false }) {
  return h('div', { className: 'wb-inline-error', role: 'alert' },
    h(AlertIcon, { className: 'wb-inline-error-icon' }),
    h('span', { className: 'wb-inline-error-text' }, message),
    onRetry ? h(Button, { variant: 'quiet', size: 'sm', busy, onClick: onRetry }, '重试') : null)
}

export function MenuContent({ children, className = '', onCloseAutoFocus, ...props }) {
  const container = usePortalContainer()
  return h(DropdownMenu.Portal, { container }, h(FocusReturningContent, { Content: DropdownMenu.Content, className: `wb-menu ${className}`.trim(), align: 'start', sideOffset: 6, collisionPadding: 12, onCloseAutoFocus, ...props }, children))
}

// The ref fires as the content element attaches on open, while the opening
// press is still the last one. Radix Presence needs the content's ref too.
const FocusReturningContent = React.forwardRef(function FocusReturningContent({ Content, onCloseAutoFocus, ...props }, forwardedRef) {
  const focusReturn = useFocusReturn(onCloseAutoFocus)
  const ref = useComposedRef(forwardedRef, focusReturn.ref)
  return h(Content, { ...props, ref, onCloseAutoFocus: focusReturn.onCloseAutoFocus })
})

function useComposedRef(...refs) {
  return React.useCallback((node) => {
    for (const ref of refs) {
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    }
  }, refs)
}

export function MenuCheck() {
  return h('span', { className: 'wb-menu-check' }, h(DropdownMenu.ItemIndicator, null, h(CheckIcon)))
}

// A status control: the trigger shows the current state, the menu lists only
// the transitions allowed from it, each `{ label, status, group? }`. With no
// transitions the state is shown as plain text, never as a dead control.
// While disabled the trigger stays mounted and focusable and only refuses to
// open: replacing or disabling the focused trigger mid-request drops focus to
// the document, and the next Escape then closes the whole app (KB-168).
export function StateMenu({ label, icon, options, onTransition, disabled = false, children, triggerClassName }) {
  const [open, setOpen] = React.useState(false)
  React.useEffect(() => { if (disabled) setOpen(false) }, [disabled])
  const glyph = h(StateGlyph, { state: icon })
  if (options.length === 0) {
    return children === undefined
      ? h('span', { className: `${triggerClassName} wb-status-static`, role: 'img', 'aria-label': label }, glyph)
      : h('span', { className: `${triggerClassName} wb-status-static` }, glyph, children)
  }
  const groups = [...new Set(options.map((option) => option.group))]
  return h(DropdownMenu.Root, { modal: false, open, onOpenChange: (next) => setOpen(next && !disabled) },
    h(DropdownMenu.Trigger, { className: triggerClassName, 'aria-label': children === undefined ? label : undefined, 'aria-disabled': disabled || undefined }, glyph, children, children === undefined ? null : h(ChevronDownIcon, { className: 'wb-chevron' })),
    h(MenuContent, { 'aria-label': '更改状态' },
      groups.map((group) => h(React.Fragment, { key: group ?? 'move' },
        group === undefined ? null : h(DropdownMenu.Label, { className: 'wb-menu-label' }, group),
        options.filter((option) => option.group === group).map((option) => h(DropdownMenu.Item, {
          key: `${option.status}:${option.resolutionId ?? ''}`,
          className: 'wb-menu-item',
          onSelect: () => onTransition(option),
        }, option.label))))))
}

// A priority is a property value, so it changes in its own menu (U-022);
// finished work shows it as plain text. Like StateMenu, a disabled trigger
// stays focusable and only refuses to open.
export function PriorityMenu({ priority, onChange, readOnly = false, disabled = false }) {
  const [open, setOpen] = React.useState(false)
  React.useEffect(() => { if (disabled) setOpen(false) }, [disabled])
  if (readOnly) return h('span', { className: 'wb-prop-status wb-status-static' }, priority === 0 ? null : h(PriorityFlag, { priority }), h('span', null, PRIORITY_LABELS[priority]))
  return h(DropdownMenu.Root, { modal: false, open, onOpenChange: (next) => setOpen(next && !disabled) },
    h(DropdownMenu.Trigger, { className: 'wb-prop-status', 'aria-label': `优先级：${PRIORITY_LABELS[priority]}`, 'aria-disabled': disabled || undefined },
      priority === 0 ? null : h(PriorityFlag, { priority }), h('span', null, PRIORITY_LABELS[priority]), h(ChevronDownIcon, { className: 'wb-chevron' })),
    h(MenuContent, { 'aria-label': '更改优先级' },
      h(DropdownMenu.RadioGroup, { value: String(priority), onValueChange: (value) => { if (Number(value) !== priority) onChange(Number(value)) } },
        PRIORITY_ORDER.map((level) => h(DropdownMenu.RadioItem, { key: level, value: String(level), className: 'wb-menu-item' },
          h(MenuCheck),
          level === 0 ? h('span', { className: 'wb-priority', 'aria-hidden': true }) : h(PriorityFlag, { priority: level }),
          h('span', { className: 'wb-menu-text' }, PRIORITY_LABELS[level]))))))
}

// The work item status, used by list rows and the item detail.
export function StatusMenu({ item, ...props }) {
  const resolutions = useResolutions()
  return h(StateMenu, { label: `状态：${stateLabel(item, resolutions)}`, icon: stateIcon(item, resolutions), options: transitions(item, resolutions), ...props })
}

// An empty value shows the placeholder: Radix items cannot carry ''.
// `showKey` false drops the visible prefix where a nearby label already names it.
export function WorkbenchSelect({ label, value, options, onValueChange, placeholder, disabled = false, showKey = true }) {
  const container = usePortalContainer()
  const current = options.find((option) => option.value === value)
  return h(Select.Root, { value, onValueChange, disabled },
    h(Select.Trigger, { className: 'wb-select-trigger', 'aria-label': label },
      showKey ? h('span', { className: 'wb-select-key', 'aria-hidden': true }, label) : null,
      h(Select.Value, { placeholder }, current?.label),
      h(Select.Icon, { asChild: true }, h(ChevronDownIcon, { className: 'wb-chevron' }))),
    h(Select.Portal, { container },
      h(FocusReturningContent, { Content: Select.Content, className: 'wb-menu wb-select-content', position: 'popper', align: 'end', sideOffset: 6, collisionPadding: 12 },
        h(Select.Viewport, null, options.map((option) => h(Select.Item, { key: option.value, value: option.value, className: 'wb-menu-item wb-select-item' },
          h(Select.ItemText, null, option.label),
          h(Select.ItemIndicator, { className: 'wb-menu-check' }, h(CheckIcon))))))))
}

export function Toggle({ checked, onCheckedChange, disabled = false, ...props }) {
  return h(Switch.Root, { className: 'wb-switch', checked, onCheckedChange, disabled, ...props }, h(Switch.Thumb, { className: 'wb-switch-thumb' }))
}

// Explains a property whose name alone is ambiguous. A real button, so the
// hint also opens on keyboard focus and is announced as its description.
export function HelpTip({ label, children }) {
  const container = usePortalContainer()
  return h(Tooltip.Root, null,
    h(Tooltip.Trigger, { asChild: true, onFocus }, h('button', { type: 'button', className: 'wb-help', 'aria-label': `${label}的说明` }, h(HelpIcon))),
    h(Tooltip.Portal, { container }, h(Tooltip.Content, { className: 'wb-tooltip wb-help-tip', side: 'top', align: 'start', sideOffset: 6, collisionPadding: 8 }, children)))
}

// Chromium marks whatever holds focus as :focus-visible after any key press,
// and a scripted focus() inherits that. Focus handed back to an opener therefore
// carries how the surface was opened: only a keyboard open (a click whose detail
// is 0) brings the ring back, so Escape after a pointer open lights nothing up.
export const openerOf = (event) => ({ element: event.currentTarget, keyboard: event.detail === 0 })

export function returnFocus(opener, fallback) {
  if (opener?.element?.isConnected) opener.element.focus({ preventScroll: true, focusVisible: opener.keyboard })
  else fallback?.focus()
}

// The last pointer or key press inside the workbench, `{ target, pointer }`,
// recorded by the root in the capture phase.
export const LastPress = React.createContext({ current: null })

// Radix hands focus back to a menu, select or popover trigger with a plain
// focus(), so Escape after a pointer open would ring it. The content takes the
// return over: its trigger is the element whose aria-controls names it, and
// the trigger was opened by the pointer when the press that opened it landed
// on the trigger, by the keyboard otherwise. A `ref` and `onCloseAutoFocus`
// for the content; an item that moved focus on (into a dialog) keeps it.
export function useFocusReturn(onCloseAutoFocus) {
  const lastPress = React.useContext(LastPress)
  const opener = React.useRef(null)
  const reading = React.useRef(null)
  // Read once per opening: a ref re-attached to the same content is skipped.
  const ref = React.useCallback((content) => {
    if (content === null || content === reading.current) return
    reading.current = content
    const trigger = [...document.querySelectorAll('[aria-controls]')].find((node) => node.getAttribute('aria-controls') === content.id)
    const press = lastPress.current
    opener.current = trigger === undefined ? null : { element: trigger, keyboard: !(press?.pointer && trigger.contains(press.target)) }
  }, [lastPress])
  function handleCloseAutoFocus(event) {
    onCloseAutoFocus?.(event)
    if (event.defaultPrevented) return
    event.preventDefault()
    const active = document.activeElement
    if (active === null || active === document.body) returnFocus(opener.current)
  }
  return { ref, opener, onCloseAutoFocus: handleCloseAutoFocus }
}

const pad = (value) => String(value).padStart(2, '0')
const calendarDay = (value) => new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)))
const workDate = (day) => `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`

// A property value that opens a calendar. `value` is a YYYY-MM-DD work date or
// null; `children` is what the trigger shows and `valueText` how it is read.
// Like StatusMenu, a disabled trigger stays focusable and only refuses to
// open (KB-168).
export function DateField({ label, value, valueText, onChange, disabled = false, children }) {
  const container = usePortalContainer()
  const [open, setOpen] = React.useState(false)
  const content = React.useRef(null)
  const focusReturn = useFocusReturn()
  const trackContent = useComposedRef(content, focusReturn.ref)
  React.useEffect(() => { if (disabled) setOpen(false) }, [disabled])
  const selected = value === null ? undefined : calendarDay(value)
  function choose(next) {
    setOpen(false)
    if (next !== value) onChange(next)
  }
  return h(Popover.Root, { open, onOpenChange: (next) => setOpen(next && !disabled) },
    h(Popover.Trigger, { className: 'wb-prop-status wb-date-trigger', 'aria-label': `${label}：${valueText}`, 'aria-disabled': disabled || undefined }, children, h(ChevronDownIcon, { className: 'wb-chevron' })),
    h(Popover.Portal, { container },
      h(Popover.Content, {
        ref: trackContent,
        className: 'wb-menu wb-date-popover',
        'aria-label': `选择${label}`,
        align: 'start',
        sideOffset: 6,
        collisionPadding: 12,
        onOpenAutoFocus: (event) => {
          event.preventDefault()
          content.current?.querySelector('.rdp-day_button[tabindex="0"]')?.focus({ focusVisible: focusReturn.opener.current?.keyboard })
        },
        onCloseAutoFocus: focusReturn.onCloseAutoFocus,
      },
      h(DayPicker, { mode: 'single', required: true, selected, defaultMonth: selected, locale: zhCN, weekStartsOn: 1, showOutsideDays: true, navLayout: 'around', onSelect: (day) => choose(workDate(day)) }),
      value === null ? null : h('div', { className: 'wb-date-foot' }, h(Button, { variant: 'quiet', size: 'sm', onClick: () => choose(null) }, '清除')))))
}
