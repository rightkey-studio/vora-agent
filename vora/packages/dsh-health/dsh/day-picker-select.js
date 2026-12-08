import * as React from 'react'
import { HealthSelect } from './select.js'

export function Select({ children, value, onChange, disabled, 'aria-label': label }) {
  const options = React.Children.toArray(children).map(child => ({ value: String(child.props.value), label: child.props.children, disabled: child.props.disabled }))
  return React.createElement(HealthSelect, { value: String(value), onValueChange: next => onChange?.({ target: { value: next } }), disabled, label, options })
}
