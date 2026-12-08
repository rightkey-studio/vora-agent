import * as React from 'react'
import { WorkbenchSelect } from './controls.js'

// Stands in for DayPicker's native dropdown at build time; the workbench never
// renders a native <select> (AGENTS.md).
export function Select({ children, value, onChange, disabled, 'aria-label': label }) {
  const options = React.Children.toArray(children).map((child) => ({ value: String(child.props.value), label: child.props.children }))
  return React.createElement(WorkbenchSelect, { label, showKey: false, value: String(value), disabled, options, onValueChange: (next) => onChange?.({ target: { value: next } }) })
}
