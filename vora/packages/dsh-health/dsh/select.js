import * as React from 'react'
import { Select } from 'radix-ui'
import { Icon } from './icons.js'
const h = React.createElement

export function HealthSelect({ value, onValueChange, options, label, placeholder = '请选择', disabled = false }) {
  return h('div', { className: 'dshp-health-select' }, h(Select.Root, { value, onValueChange, disabled },
    h(Select.Trigger, { className: 'dshp-health-select-trigger', 'aria-label': label }, h(Select.Value, { placeholder }), h(Select.Icon, { className: 'dshp-health-select-icon' }, h(Icon, { name: 'down' }))),
    h(Select.Portal, null, h(Select.Content, { className: 'dshp-health-select-content', position: 'popper', sideOffset: 0, collisionPadding: 12 },
      h(Select.Viewport, null, options.map(option => h(Select.Item, { key: option.value, value: option.value, className: 'dshp-health-select-item', disabled: option.disabled },
        h(Select.ItemText, null, option.label), h(Select.ItemIndicator, { className: 'dshp-health-select-check' }, '✓'))))))))
}
