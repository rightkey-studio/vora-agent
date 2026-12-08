import * as React from 'react'
import { BugIcon, PriorityFlag } from './icons.js'
import { FLAGGED_PRIORITIES, PRIORITY_LABELS, SEVERITY_LABELS } from './status.js'

const h = React.createElement

// Four bars, filled from the left: severity 1 fills all four. Without a
// label it is decoration beside visible text.
export function SeverityGlyph({ severity, label }) {
  const level = 5 - severity
  const name = label === undefined ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label }
  return h('svg', { className: 'wb-severity', 'data-level': level, width: 16, height: 16, viewBox: '0 0 16 16', ...name },
    [1, 2, 3, 4].map((bar) => h('rect', { key: bar, x: 1 + (bar - 1) * 4, y: 14 - bar * 3, width: 2.5, height: 1 + bar * 3, rx: 0.5, 'data-on': bar <= level })))
}

// The shared body of every work item row: key, urgency and issue marks,
// title, one meta.
export function ItemLine({ item, meta }) {
  return h(React.Fragment, null,
    h('span', { className: 'wb-key' }, item.key),
    h('span', { className: 'wb-row-title' },
      FLAGGED_PRIORITIES.includes(item.priority) ? h(PriorityFlag, { priority: item.priority, label: `优先级：${PRIORITY_LABELS[item.priority]}` }) : null,
      item.typeBase === 'issue' ? (item.severity === null ? h(BugIcon) : h(SeverityGlyph, { severity: item.severity, label: `缺陷，严重度：${SEVERITY_LABELS[item.severity]}` })) : null,
      h('span', { className: 'wb-row-title-text' }, item.title)),
    meta === null || meta === undefined ? null : h('span', { className: 'wb-row-meta', 'data-tone': meta.tone }, meta.text))
}
