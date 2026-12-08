import * as React from 'react'
import { Popover } from 'radix-ui'
export { HealthSelect } from './select.js'
import { NumberField } from '@base-ui/react/number-field'
import { DayPicker } from 'react-day-picker'
import { zhCN } from 'react-day-picker/locale'

import { Icon } from './icons.js'
export { Icon } from './icons.js'

const h = React.createElement
const pad = value => String(value).padStart(2, '0')
const localDate = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const parseDate = value => { const [y, m, d] = value.split('-').map(Number); return new Date(y, m - 1, d) }

function InputFrame({ component = 'div', children }) {
  const [pointerFocus, setPointerFocus] = React.useState(false)
  return h(component, { className: 'dshp-health-input-wrap', 'data-pointer-focus': pointerFocus, onPointerDown: () => setPointerFocus(true), onBlur: event => { if (!event.currentTarget.contains(event.relatedTarget)) setPointerFocus(false) } }, children)
}

export function NumericInput({ id, label, value, onChange, min = 0, step = 'any', suffix, placeholder, required }) {
  return h(NumberField.Root, { id, className: 'dshp-health-number', value: value === '' || value == null ? null : Number(value), onValueChange: next => onChange(next == null ? '' : String(next)), min, step, required, allowOutOfRange: true, format: { useGrouping: false, maximumFractionDigits: 10 } },
    h(InputFrame, { component: NumberField.Group },
      h(NumberField.Input, { 'aria-label': label, placeholder }),
      suffix ? h('span', { className: 'dshp-health-suffix', 'aria-hidden': true }, suffix) : null,
      h('span', { className: 'dshp-health-number-buttons' },
        h(NumberField.Increment, { 'aria-label': `增加${label}`, tabIndex: -1 }, h(Icon, { name: 'up' })),
        h(NumberField.Decrement, { 'aria-label': `减少${label}`, tabIndex: -1 }, h(Icon, { name: 'down' })))))
}

export function DateInput({ id, label, value, onChange, withTime = false }) {
  const [open, setOpen] = React.useState(false)
  const calendar = React.useRef(null)
  const date = value?.slice(0, 10)
  const selected = date ? parseDate(date) : undefined
  return h('div', { className: 'dshp-health-date-field' },
    h(Popover.Root, { open, onOpenChange: setOpen },
      h(Popover.Trigger, { id, className: 'dshp-health-date-trigger', 'aria-label': label }, h('span', null, date ? date.replaceAll('-', '/') : '选择日期'), h(Icon, { name: 'calendar' })),
      h(Popover.Portal, null, h(Popover.Content, { className: 'dshp-health-date-popover', ref: calendar, align: 'start', sideOffset: 0, collisionPadding: 12, onOpenAutoFocus: event => { event.preventDefault(); calendar.current?.querySelector('.rdp-day_button[tabindex="0"]')?.focus() }, 'aria-label': `选择${label}` },
        h(DayPicker, { mode: 'single', required: true, selected, defaultMonth: selected, locale: zhCN, weekStartsOn: 1, autoFocus: true, showOutsideDays: true, navLayout: 'around', startMonth: new Date(1900, 0), endMonth: new Date(2199, 11), disabled: { before: new Date(1900, 0, 1), after: new Date(2199, 11, 31) }, onSelect: next => { onChange(`${localDate(next)}${withTime ? `T${value?.slice(11) || '00:00'}` : ''}`); setOpen(false) } })))),
    withTime ? h('input', { type: 'time', className: 'dshp-health-time', 'aria-label': '测量时刻', value: value?.slice(11) || '', disabled: !date, onChange: event => onChange(`${date}T${event.target.value || '00:00'}`) }) : null,
    withTime && value ? h('button', { type: 'button', className: 'dshp-health-muted-button', onClick: () => onChange(''), 'aria-label': '清除测量时间' }, h(Icon, { name: 'close' })) : null)
}

export function Field({ label, value, onChange, type = 'text', min, step, placeholder, suffix, required, className = '' }) {
  const id = React.useId()
  return h('div', { className: `dshp-health-field ${className}` },
    h('label', { className: 'dshp-health-field-label', htmlFor: id }, label),
    type === 'number' ? h(NumericInput, { id, label, value, onChange, min, step, suffix, placeholder, required }) :
      type === 'date' || type === 'datetime-local' ? h(DateInput, { id, label, value, onChange, withTime: type === 'datetime-local' }) :
        h(InputFrame, null, h('input', { id, type, value: value ?? '', onChange: event => onChange(event.target.value), placeholder, required }), suffix ? h('span', { className: 'dshp-health-suffix' }, suffix) : null))
}

