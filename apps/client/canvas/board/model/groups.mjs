/** Groups: a frame other nodes sit in. */

// Groups on the canvas: a frame other nodes sit in, for anyone (a person or an agent).
// A grouped node keeps its group's id in `parentId` (React Flow's sub-flow) and its position relative
// to the group's top-left corner, so moving the group moves it. Groups do not nest. Dropping a node
// inside a group puts it there, dragging it out takes it out, and a group grows to fit what it holds
// (it never shrinks by itself). Kept free of React so it can be tested directly.

export const GROUP_PAD = 32
export const GROUP_MIN = { width: 240, height: 160 }
const DEFAULT_SIZE = 240

const sizeOf = node => ({ w: node.measured?.width ?? node.width ?? DEFAULT_SIZE, h: node.measured?.height ?? node.height ?? DEFAULT_SIZE })
export const isGroup = node => node?.type === 'group'
// A frame's size is the one it was last given; its measure catches up a frame later.
const frameSize = group => ({ w: group.width ?? sizeOf(group).w, h: group.height ?? sizeOf(group).h })

// Groups come before the nodes they hold, as React Flow needs.
export function parentsFirst(nodes) {
  if (!nodes.some(node => node.parentId)) return nodes
  return [...nodes.filter(isGroup), ...nodes.filter(node => !isGroup(node))]
}

// Where each node is on the board, whatever group it sits in.
export function absolute(nodes) {
  const byId = new Map(nodes.map(node => [node.id, node]))
  return new Map(nodes.map(node => {
    const parent = node.parentId && byId.get(node.parentId)
    return [node.id, parent ? { x: parent.position.x + node.position.x, y: parent.position.y + node.position.y } : { ...node.position }]
  }))
}

function bounds(boxes) {
  const x = Math.min(...boxes.map(box => box.x)), y = Math.min(...boxes.map(box => box.y))
  return { x, y, w: Math.max(...boxes.map(box => box.x + box.w)) - x, h: Math.max(...boxes.map(box => box.y + box.h)) - y }
}

// The board as it stands, for placing new nodes beside `anchorId`: every node at its board
// position (`board`), the anchor's spot (`at`), the group it sits in (`home`, which the new nodes join)
// and what the new nodes must keep clear of (`obstacles`: the board without that group's own frame).
export function besideAnchor(nodes, anchorId) {
  const spots = absolute(nodes)
  const board = nodes.map(node => ({ ...node, position: spots.get(node.id) }))
  const anchor = anchorId && nodes.find(node => node.id === anchorId)
  const home = anchor?.parentId ? nodes.find(node => node.id === anchor.parentId && isGroup(node)) || null : null
  return { board, at: anchor ? spots.get(anchor.id) : null, home, obstacles: home ? board.filter(node => node.id !== home.id) : board }
}

// A new node at board spot `spot`, in group `home` when given (its position then relative to the frame).
export const intoGroup = (spot, home) => home
  ? { parentId: home.id, position: { x: spot.x - home.position.x, y: spot.y - home.position.y } }
  : { position: spot }

// Whether people can group these nodes, '' when they can, else why not: 'few' for fewer
// than two nodes (one node in a frame of its own says nothing), 'grouped' when any of them is a group or
// already sits in one. Groups do not nest and a node belongs to one group, so grouping again never wraps
// what is grouped in a further frame (it once did: a marquee over a group's nodes framed them again and
// again, leaving empty frames to be ungrouped one by one); to regroup, ungroup first.
export function groupable(nodes, ids) {
  const chosen = nodes.filter(node => ids.includes(node.id))
  if (chosen.some(node => isGroup(node) || node.parentId)) return 'grouped'
  return chosen.length < 2 ? 'few' : ''
}

// Frames the chosen nodes: a frame around them with GROUP_PAD to spare, the nodes inside it. None of them
// may be a group or sit in one (groupable); then nothing is framed and the answer is null.
export function groupNodes(nodes, ids, group) {
  const at = absolute(nodes), chosen = new Set(nodes.filter(node => ids.includes(node.id)).map(node => node.id))
  if (!chosen.size || groupable(nodes, [...chosen]) === 'grouped') return null
  const box = bounds(nodes.filter(node => chosen.has(node.id)).map(node => ({ ...at.get(node.id), ...sizeOf(node) })))
  const frame = { ...group, type: 'group', position: { x: box.x - GROUP_PAD, y: box.y - GROUP_PAD },
    width: Math.max(GROUP_MIN.width, box.w + GROUP_PAD * 2), height: Math.max(GROUP_MIN.height, box.h + GROUP_PAD * 2), data: { title: '', ...group.data } }
  const out = nodes.map(node => chosen.has(node.id)
    ? { ...node, parentId: frame.id, position: { x: at.get(node.id).x - frame.position.x, y: at.get(node.id).y - frame.position.y } }
    : node)
  return parentsFirst([...out, frame])
}

// Takes the group away and leaves what it held where it stands on the board.
export function ungroupNodes(nodes, groupId) {
  const at = absolute(nodes)
  return nodes.filter(node => node.id !== groupId).map(node => {
    if (node.parentId !== groupId) return node
    const { parentId, ...rest } = node
    return { ...rest, position: at.get(node.id) }
  })
}

// The nodes a removal takes: a group goes with everything it holds.
export function withMembers(nodes, ids) {
  const set = new Set(ids)
  // Repeat until nothing joins, so groups nested in groups are taken whatever order the list is in.
  for (let size = -1; size !== set.size;) {
    size = set.size
    for (const node of nodes) if (node.parentId && set.has(node.parentId)) set.add(node.id)
  }
  return [...set]
}

// After nodes were dragged: each dropped node joins the group its centre lies in (the topmost one),
// leaves its group when dropped outside it, and every group grows to hold its nodes with room to spare.
export function settleGroups(nodes, movedIds) {
  const at = absolute(nodes)
  const groups = nodes.filter(isGroup)
  const moved = new Set(movedIds)
  let out = nodes.map(node => {
    if (!moved.has(node.id) || isGroup(node) || moved.has(node.parentId)) return node
    const { w, h } = sizeOf(node), spot = at.get(node.id)
    const cx = spot.x + w / 2, cy = spot.y + h / 2
    const home = [...groups].reverse().find(group => { const g = sizeOf(group); return cx >= group.position.x && cx <= group.position.x + g.w && cy >= group.position.y && cy <= group.position.y + g.h })
    if ((home?.id || '') === (node.parentId || '')) return node
    const { parentId, ...rest } = node
    return home ? { ...rest, parentId: home.id, position: { x: spot.x - home.position.x, y: spot.y - home.position.y } } : { ...rest, position: spot }
  })
  return fitGroups(out)
}

// Fits each group to what it holds: the frame is always its nodes' bounds with GROUP_PAD
// to spare (GROUP_MIN at least), growing and shrinking with them; it has no size of its own to resize.
// Moving the frame's corner shifts its nodes back by as much, so nothing moves on the board. An empty
// group keeps its frame. Returns the nodes (the same array when every frame already fits).
export function fitGroups(nodes) {
  let out = nodes
  for (const group of nodes.filter(isGroup)) {
    const members = out.filter(node => node.parentId === group.id)
    if (!members.length) continue
    const box = bounds(members.map(node => ({ ...node.position, ...sizeOf(node) })))
    const { w, h } = frameSize(group)
    const left = box.x - GROUP_PAD, top = box.y - GROUP_PAD
    const width = Math.max(GROUP_MIN.width, Math.ceil(box.w + GROUP_PAD * 2)), height = Math.max(GROUP_MIN.height, Math.ceil(box.h + GROUP_PAD * 2))
    if (Math.abs(left) < 0.5 && Math.abs(top) < 0.5 && Math.abs(width - w) < 0.5 && Math.abs(height - h) < 0.5) continue
    out = out.map(node => {
      if (node.id === group.id) return { ...node, position: { x: node.position.x + left, y: node.position.y + top }, width, height }
      if (node.parentId === group.id && (left || top)) return { ...node, position: { x: node.position.x - left, y: node.position.y - top } }
      return node
    })
  }
  return out
}

// Room for a node that grew where it stands: a generation node takes the shape of its result
// once that arrives, so it can come down over (or, wider under 'resolution', across) the nodes an agent or
// a person placed beside it. `grown`: id → its size before { w, h }. Each node beside it (same group, or
// the board) that stood below its old bottom edge and now comes within `gap` of it slides down by as much
// as it grew; one that stood right of its old right edge slides right likewise. Slid nodes push on what
// stands below or right of them the same way, so the gaps between them stay as they were. Groups grow to
// hold what they hold, and a frame that grew makes room on the board in turn. Returns the nodes (the same
// array when nothing moved).
export function makeRoom(nodes, grown, gap = 24) {
  let out = shiftAround(nodes, grown, gap, sizeOf)
  const before = new Map(out.filter(isGroup).map(group => [group.id, frameSize(group)]))
  out = fitGroups(out)
  const frames = new Map()
  for (const group of out.filter(isGroup)) {
    const was = before.get(group.id)
    if ((group.width ?? was.w) > was.w + 0.5 || (group.height ?? was.h) > was.h + 0.5) frames.set(group.id, was)
  }
  // A frame fitGroups has just resized is not measured at its new size yet.
  if (frames.size) out = shiftAround(out, frames, gap, node => frames.has(node.id) ? { w: node.width, h: node.height } : sizeOf(node))
  return out.some((node, i) => node !== nodes[i]) ? out : nodes
}

function shiftAround(nodes, grown, gap, size) {
  const box = node => ({ x: node.position.x, y: node.position.y, ...size(node) })
  // What pushes: its box as it now stands, its old right and bottom edges, and how far everything that
  // stood right of or below those edges has to go (its growth, or for a slid node its slide).
  const pushers = []
  for (const node of nodes) {
    const was = grown.get(node.id)
    if (!was) continue
    const now = box(node), dx = Math.max(0, now.w - was.w), dy = Math.max(0, now.h - was.h)
    if (dx > 0.5 || dy > 0.5) pushers.push({ node, now, right: now.x + was.w, bottom: now.y + was.h, dx, dy })
  }
  const shift = new Map()
  for (let guard = 0; pushers.length && guard < 2000; guard++) {
    const p = pushers.shift()
    for (const other of nodes) {
      if (other === p.node || grown.has(other.id) || (other.parentId || '') !== (p.node.parentId || '') || other.id === p.node.parentId) continue
      const was = box(other), s = shift.get(other.id) || { dx: 0, dy: 0 }
      const at = { ...was, x: was.x + s.dx, y: was.y + s.dy }
      let { dx, dy } = s
      if (p.dy && was.y >= p.bottom - 0.5 && at.x < p.now.x + p.now.w && p.now.x < at.x + at.w && at.y < p.now.y + p.now.h + gap) dy = Math.max(dy, p.dy)
      if (p.dx && was.x >= p.right - 0.5 && at.y < p.now.y + p.now.h && p.now.y < at.y + at.h && at.x < p.now.x + p.now.w + gap) dx = Math.max(dx, p.dx)
      if (dx === s.dx && dy === s.dy) continue
      shift.set(other.id, { dx, dy })
      pushers.push({ node: other, now: { ...was, x: was.x + dx, y: was.y + dy }, right: was.x + was.w, bottom: was.y + was.h, dx, dy })
    }
  }
  if (!shift.size) return nodes
  return nodes.map(node => {
    const s = shift.get(node.id)
    return s ? { ...node, position: { x: node.position.x + s.dx, y: node.position.y + s.dy } } : node
  })
}
