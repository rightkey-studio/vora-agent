import { createElement as h, useId } from 'react'

// Vora's credit mark (vora-frontend src/components/ui/CreditIris.jsx), its still version: a disc of cobalt metal with a
// hexagonal opening and six straight blade cuts. The web paints the metal with WebGL; a sidebar seat only needs the
// gradient of the same alloy (COBALT_STOPS in vora-frontend src/metal/alloys.js).
const R = 11
const OPEN = 4.6
const COBALT_STOPS = [[0, '#f2f6ff'], [0.25, '#a9bbe6'], [0.62, '#1f2c4c'], [0.86, '#5d76ad'], [1, '#d3def6']]
const hex = [...Array(6)].map((_, i) => { const a = (60 * i - 90) * Math.PI / 180; return [OPEN * Math.cos(a), OPEN * Math.sin(a)] })
// Each blade edge runs on from one side of the opening until it meets the rim.
const CUTS = hex.map(([x0, y0], i) => {
  const [x1, y1] = hex[(i + 1) % 6]
  const length = Math.hypot(x1 - x0, y1 - y0)
  const dx = (x1 - x0) / length
  const dy = (y1 - y0) / length
  const b = x0 * dx + y0 * dy
  const s = -b + Math.sqrt(b * b - (x0 * x0 + y0 * y0 - R * R))
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}L${(x0 + dx * s).toFixed(2)} ${(y0 + dy * s).toFixed(2)}`
}).join('')
const POINTS = hex.map(point => point.map(n => n.toFixed(2)).join(',')).join(' ')

export function CreditIris({ size = 15 }) {
  const id = useId().replace(/:/g, '')
  return h('svg', { className: 'vora-credit-iris', width: size, height: size, viewBox: '-12 -12 24 24', 'aria-hidden': true },
    h('defs', null,
      h('radialGradient', { id: `${id}-metal`, cx: '.36', cy: '.3', r: '.75' },
        COBALT_STOPS.map(([offset, color]) => h('stop', { key: offset, offset, stopColor: color }))),
      h('mask', { id: `${id}-cut`, maskUnits: 'userSpaceOnUse', x: -12, y: -12, width: 24, height: 24 },
        h('rect', { x: -12, y: -12, width: 24, height: 24, fill: '#fff' }),
        h('polygon', { points: POINTS, fill: '#000' }),
        h('path', { d: CUTS, stroke: '#000', strokeWidth: 1.5, strokeLinecap: 'round', fill: 'none' }))),
    h('circle', { r: R, fill: `url(#${id}-metal)`, mask: `url(#${id}-cut)` }),
    h('circle', { className: 'vora-credit-iris-rim', r: 10.6, fill: 'none', strokeWidth: 0.8 }))
}
