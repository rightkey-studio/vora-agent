/** Alignment while dragging. */

// Node alignment while dragging: the dragged box (one node, or the bounds of everything
// dragged together) snaps to the edges and centre lines of the other nodes once it comes within
// `threshold` of them, and the lines it now shares are returned as guides to draw. This is about the
// nodes around it, unlike grid snapping, which only knows the 20px grid.
//
// Boxes are { x, y, w, h } in canvas coordinates. A guide is { axis, at, from, to }: axis 'x' is a
// vertical line at x = at running from y = from to y = to; axis 'y' is a horizontal one.
const EXACT = 0.5

const anchors = (start, size) => [start, start + size / 2, start + size]

// The smallest move along one axis that brings an anchor of the moving box onto an anchor of another.
function nearest(moving, others, start, size, threshold) {
  let best = null
  for (const from of anchors(moving[start], moving[size])) for (const other of others) for (const to of anchors(other[start], other[size])) {
    const delta = to - from
    if (Math.abs(delta) <= threshold && (best === null || Math.abs(delta) < Math.abs(best))) best = delta
  }
  return best ?? 0
}

// The lines the box shares with the others where it now stands, each as long as the boxes it joins.
function shared(box, others, axis) {
  const [start, size, cross, span] = axis === 'x' ? ['x', 'w', 'y', 'h'] : ['y', 'h', 'x', 'w']
  const lines = new Map()
  for (const at of anchors(box[start], box[size])) for (const other of others) {
    if (!anchors(other[start], other[size]).some(value => Math.abs(value - at) <= EXACT)) continue
    const key = Math.round(at * 2) / 2, line = lines.get(key) || { axis, at, from: box[cross], to: box[cross] + box[span] }
    line.from = Math.min(line.from, other[cross]); line.to = Math.max(line.to, other[cross] + other[span])
    lines.set(key, line)
  }
  return [...lines.values()]
}

export function alignSnap(moving, others, { threshold = 6 } = {}) {
  if (!moving || !others.length) return { dx: 0, dy: 0, guides: [] }
  const dx = nearest(moving, others, 'x', 'w', threshold), dy = nearest(moving, others, 'y', 'h', threshold)
  const box = { ...moving, x: moving.x + dx, y: moving.y + dy }
  return { dx, dy, guides: [...shared(box, others, 'x'), ...shared(box, others, 'y')] }
}

// The bounds of several boxes.
export function boundsOf(boxes) {
  if (!boxes.length) return null
  const x = Math.min(...boxes.map(box => box.x)), y = Math.min(...boxes.map(box => box.y))
  return { x, y, w: Math.max(...boxes.map(box => box.x + box.w)) - x, h: Math.max(...boxes.map(box => box.y + box.h)) - y }
}
