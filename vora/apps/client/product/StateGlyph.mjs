/** How a task or a step stands, drawn alike on the board and in a conversation. Each surface colours it in its own stylesheet. */
import * as React from 'react'

const h = React.createElement
const ring = ['circle', { cx: 8, cy: 8, r: 6, className: 'state-ring' }]
const SHAPES = {
  todo: [ring],
  doing: [ring, ['path', { d: 'M8 4a4 4 0 0 1 0 8z', className: 'state-fill' }]],
  waiting: [['circle', { cx: 8, cy: 8, r: 6, className: 'state-ring state-dashed' }]],
  done: [['circle', { cx: 8, cy: 8, r: 7, className: 'state-fill' }], ['path', { d: 'M5 8.2 7.1 10.3 11 6', className: 'state-check' }]],
  // Closed without its result. The dash is a hole, not a stroke in the colour of the card: cards can be translucent (KB-160).
  dropped: [['path', { d: 'M1 8a7 7 0 1 0 14 0a7 7 0 1 0-14 0ZM5.5 7.15h5a.85.85 0 0 1 0 1.7h-5a.85.85 0 0 1 0-1.7Z', className: 'state-fill', fillRule: 'evenodd' }]],
}

/** @param {{ state: keyof typeof SHAPES, size?: number, label?: string }} props Without a label it is decoration beside text that says the same. */
export function StateGlyph({ state, size = 16, label }) {
  const named = label === undefined ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label }
  return h('svg', { className: 'state-glyph', 'data-state-glyph': state, width: size, height: size, viewBox: '0 0 16 16', focusable: 'false', ...named },
    SHAPES[state].map(([tag, props], index) => h(tag, { key: index, ...props })))
}
