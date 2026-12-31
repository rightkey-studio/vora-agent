/** Canvas geometry, link rules, free spots and tidying. */
import { absolute, GROUP_MIN, GROUP_PAD, parentsFirst } from './groups.mjs'
import { asPicture, isToolType, nodeId } from './nodes.mjs'
import { mainResult, toolResult } from './tasks.mjs'

export const PORT_PULL = 20

// Edges attach to the middle of a side of the node body. `side` names the port: 'left' is a node's input
// and 'right' its output, which sit on the left and right edges, or (portSide with flow 'down', the 排列方向
// setting) on the top and bottom edges; 'top' and 'bottom' name those edges directly. The magnetic port
// face may drift outside the node, but the edge endpoint follows the node itself.
export function nodeBoundary(node, side, fallbackWidth = 320) {
  const position = node.internals?.positionAbsolute ?? node.position
  const width = node.measured?.width ?? node.width ?? fallbackWidth
  const height = node.measured?.height ?? node.height ?? fallbackWidth
  if (side === 'top' || side === 'bottom') return { x: position.x + width / 2, y: position.y + (side === 'bottom' ? height : 0) }
  return { x: position.x + (side === 'right' ? width : 0), y: position.y + height / 2 }
}

// The edge a port sits on: an input ('left') or output ('right') port, laid along the flow.
export function portSide(side, flow = 'right') {
  if (flow !== 'down') return side
  return side === 'left' ? 'top' : side === 'right' ? 'bottom' : side
}

// Pull toward the pointer at 60% of its distance, capped at PORT_PULL canvas units.
export function magneticOffset(dx, dy, max = PORT_PULL) {
  const distance = Math.hypot(dx, dy)
  const scale = distance ? Math.min(0.6, max / distance) : 0
  return { x: dx * scale, y: dy * scale }
}

// Rejects self links, duplicates and anything that would close a cycle.
export function canConnect({ source, target }, edges) {
  if (!source || !target || source === target) return false
  if (edges.some(edge => edge.source === source && edge.target === target)) return false
  const pending = [target], visited = new Set()
  while (pending.length) {
    const id = pending.pop()
    if (id === source) return false
    if (visited.has(id)) continue
    visited.add(id)
    edges.forEach(edge => { if (edge.source === id) pending.push(edge.target) })
  }
  return true
}

// Several sources into one target (the selection's single link handle): each link is checked against the
// edges so far, including the ones this call adds, so none of them closes a cycle or repeats an edge.
export function connectMany(sources, target, edges) {
  const added = []
  for (const source of sources) {
    if (canConnect({ source, target }, [...edges, ...added])) added.push({ source, target })
  }
  return added
}

/*
 * The lines of `sources` (nodes, in order) into one target, each checked against the lines so far.
 * `admit(source, edges, slot)` answers with what the line carries ({ mode, slot }) or { refusal }. With
 * `replace`, a line's id, the first source takes that line's place (its order and its slot) and the rest
 * follow; refused, the line stays. `slot` is the place the first source is for otherwise.
 * Returns { swapped, added, linked, reason }: the line in `replace`'s place, the new ones, the ids of the
 * sources linked, and the first refusal.
 */
export function linkSources(target, sources, edges, { replace = null, slot = '', admit }) {
  const was = replace ? edges.find(edge => edge.id === replace) : null
  let known = was ? edges.filter(edge => edge !== was) : edges, reason = null
  const linked = new Set()
  const link = (source, place) => {
    const { refusal, mode, slot: at, ...rest } = admit(source, known, place)
    if (refusal) { reason ||= { refusal, ...rest }; return null }
    const edge = { id: nodeId('e'), source: source.id, target, ...(mode ? { mode, ...(at ? { slot: at } : {}) } : {}) }
    known = [...known, edge]
    linked.add(source.id)
    return edge
  }
  const swapped = was && sources.length ? link(sources[0], was.slot || '') : null
  if (was && !swapped) known = [...known, was]
  const added = (was ? sources.slice(1) : sources).map((source, at) => link(source, at === 0 && !was ? slot : '')).filter(Boolean)
  return { swapped, added, linked, reason }
}

// A copied node's data with the node ids it holds turned to the copies': the @ references of its
// prompts, a group's parameter order and app settings (a starting point goes by its node's id), and where a
// cut picture came from. An id that was not copied along stays as it is.
function withCopiedIds(data, remap) {
  const to = id => remap.get(id) || id
  const refs = segments => segments.map(segment => segment?.ref ? { ...segment, ref: to(segment.ref) } : segment)
  const { draft, form, origin } = data
  if (draft) data.draft = { ...draft, ...(draft.segments ? { segments: refs(draft.segments) } : {}),
    ...(draft.mode_segments ? { mode_segments: Object.fromEntries(Object.entries(draft.mode_segments).map(([mode, segments]) => [mode, refs(segments)])) } : {}) }
  if (form) data.form = { ...form, ...(form.order ? { order: form.order.map(to) } : {}),
    ...(form.app ? { app: Object.fromEntries(Object.entries(form.app).map(([key, entry]) => [to(key), entry])) } : {}) }
  if (origin?.node) data.origin = { ...origin, node: to(origin.node) }
  return data
}

// Copies the chosen nodes and the edges among them, which refer to each other as the originals do. A generation node's copy keeps the picture it shows
//: the one record that made its main image, with that image chosen, and none of the node's
// other records. A tool node's copy likewise keeps the one run whose picture it shows.
export function duplicateNodes(nodes, edges, ids, offset = { x: 40, y: 40 }) {
  // A copied group takes what it holds along; a node copied without its group lands loose on the board
  // (groups).
  const wanted = new Set(ids)
  for (const node of nodes) if (node.parentId && wanted.has(node.parentId)) wanted.add(node.id)
  // An app run card with no result yet has nothing to copy.
  const chosen = parentsFirst(nodes.filter(node => wanted.has(node.id) && (node.type !== 'app_run' || node.data?.asset)))
  const at = absolute(nodes)
  const remap = new Map(chosen.map(node => [node.id, nodeId(node.type === 'group' ? 'g' : 'n')]))
  const copies = chosen.map(card => {
    // A copied app run card is the picture of its result (the run happened once).
    const node = asPicture(card)
    const data = withCopiedIds(structuredClone(node.data), remap)
    if (node.type === 'generate') {
      const ids = data.generation_ids || []
      const main = mainResult((data.tasks || []).filter(task => ids.includes(task.generation_id)), data.selected)
      delete data.generation_ids; delete data.selected; delete data.tasks
      if (main) Object.assign(data, { generation_ids: [main.task.generation_id], selected: main.image.file_id, tasks: [main.task] })
    }
    if (isToolType(node.type)) {
      const made = toolResult((data.tasks || []).filter(task => (data.task_ids || []).includes(task.id)))
      delete data.task_ids; delete data.tasks
      if (made) Object.assign(data, { task_ids: [made.task.id], tasks: [made.task] })
    }
    // A copy of a text is a text of its own: it leaves the material and gets a new one with the same words.
    if (node.type === 'text') delete data.asset
    const { parentId, ...rest } = node
    if (parentId && remap.has(parentId)) return { ...rest, parentId: remap.get(parentId), id: remap.get(node.id), position: { ...node.position }, data, selected: false, dragging: false }
    const spot = at.get(node.id)
    return { ...rest, id: remap.get(node.id), position: { x: spot.x + offset.x, y: spot.y + offset.y }, data, selected: true, dragging: false }
  })
  const links = edges.filter(edge => remap.has(edge.source) && remap.has(edge.target))
    .map(edge => ({ ...edge, id: nodeId('e'), source: remap.get(edge.source), target: remap.get(edge.target), selected: false }))
  return { nodes: copies, edges: links }
}

// A new node's height before it is measured: an image by its aspect ratio (3:4 when unknown, as the
// media node draws it; an audio node its 5:2 band), anything else square.
export function estimatedHeight(node, width = 320) {
  if (node?.type !== 'media') return width
  if (node.data?.audio) return Math.round(width * 2 / 5)
  const { width: w, height: h } = node.data || {}
  return Math.round(w > 0 && h > 0 ? width * h / w : width * 4 / 3)
}

const boxesOf = (nodes, width) => nodes.map(node => {
  const w = node.measured?.width ?? node.width ?? width, h = node.measured?.height ?? node.height ?? width
  return { x: node.position.x, y: node.position.y, w, h }
})

// Where a row of new nodes beside an anchor goes: the free spot nearest to where it would stand
// (`origin`, beside the anchor). Moving on along the stack (down, or up with `up`) counts as its plain
// distance, so adding references to one node one after another stacks them; any other way counts
// three times, so a row whose column is crowded far down takes the near gap above or further out instead of
// running to the end of the board. It never moves back toward the anchor: `away` (1 right,
// -1 left) keeps it on that side, and with no `away` (the flow runs down) it never moves against the
// stack. Each node box is its stored or measured size; the new row is `height` tall.
export function freeRow(origin, span, nodes, { width = 320, height = width, gap = 24, up = false, away = 0, step = 40, reach = 60 } = {}) {
  const left = Math.min(origin.x, origin.x + span) - origin.x, size = Math.abs(span) + width
  const boxes = boxesOf(nodes, width)
  const clear = (x, y) => boxes.every(box => box.x >= x + left + size + gap || box.x + box.w + gap <= x + left || box.y >= y + height + gap || box.y + box.h + gap <= y)
  if (clear(origin.x, origin.y)) return origin
  const stack = up ? -1 : 1
  // Straight along the stack, exactly below (above) what stands in the way.
  let y = origin.y
  const column = boxes.filter(box => box.x < origin.x + left + size && box.x + box.w > origin.x + left)
  for (let moved = true; moved;) {
    moved = false
    for (const box of column) if (box.y < y + height + gap && box.y + box.h + gap > y) { y = up ? box.y - height - gap : box.y + box.h + gap; moved = true }
  }
  let best = clear(origin.x, y) ? { x: origin.x, y, cost: Math.abs(y - origin.y) } : null
  for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
    const dx = i * step, dy = j * step
    if (away ? Math.sign(dx) === -away : Math.sign(dy) === -stack) continue
    const cost = Math.hypot(dx * 3, dy * (Math.sign(dy) === stack ? 1 : 3))
    if ((!best || cost < best.cost) && clear(origin.x + dx, origin.y + dy)) best = { x: origin.x + dx, y: origin.y + dy, cost }
  }
  return best ? { x: best.x, y: best.y } : origin
}

// The free spot nearest to `origin` for a new block `size` wide and tall, keeping `gap` clear of every
// node already on the board; used where nothing anchors the new nodes (the viewport centre).
export function freeSpot(origin, size, nodes, { width = 320, gap = 24, step = 40, reach = 30 } = {}) {
  const boxes = boxesOf(nodes, width)
  const clear = (x, y) => boxes.every(box => box.x >= x + size.width + gap || box.x + box.w + gap <= x || box.y >= y + size.height + gap || box.y + box.h + gap <= y)
  if (clear(origin.x, origin.y)) return origin
  const spots = []
  for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) spots.push([i * step, j * step])
  spots.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]))
  for (const [dx, dy] of spots) if (clear(origin.x + dx, origin.y + dy)) return { x: origin.x + dx, y: origin.y + dy }
  return origin
}

// Nodes that hold what a run reads and never run themselves.
const DATA_TYPES = new Set(['media', 'text'])

// One linked run laid out in columns:
// a node stands one column past its furthest source; a material or text node with no source stands
// one column before the first node that uses it. Each column is ordered by where its sources and the nodes
// it feeds stand (a few sweeps each way; on a tie the node that runs goes above the data it sits beside),
// centred on the tallest column. Last, a link that passes behind another node pushes that node clear within
// its column, with the nodes beyond it. Items are { id, data, w, h, x, y }; returns placed { id, x, y }.
function linkedColumns(items, inner, { columnGap, rowGap, reading }) {
  const column = new Map(items.map(item => [item.id, 0]))
  // A cycle (the canvas refuses them) stops at the node count.
  for (let pass = 0, moved = true; moved && pass < items.length; pass++) {
    moved = false
    for (const edge of inner) if (column.get(edge.target) < column.get(edge.source) + 1) { column.set(edge.target, column.get(edge.source) + 1); moved = true }
  }
  for (const item of items) {
    const users = inner.filter(edge => edge.source === item.id).map(edge => column.get(edge.target))
    if (item.data && users.length && !inner.some(edge => edge.target === item.id)) column.set(item.id, Math.min(...users) - 1)
  }
  const least = Math.min(...column.values())
  const columns = []
  ;[...items].sort(reading).forEach(item => { (columns[column.get(item.id) - least] ||= []).push(item) })
  const order = new Map()
  columns.forEach(list => list.forEach((item, index) => order.set(item.id, index)))
  const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
  const sweep = (list, near) => {
    const key = new Map(list.map(item => [item.id, mean(near(item.id))]))
    list.sort((a, b) => (key.get(a.id) ?? order.get(a.id)) - (key.get(b.id) ?? order.get(b.id)) || a.data - b.data || order.get(a.id) - order.get(b.id))
    list.forEach((item, index) => order.set(item.id, index))
  }
  for (let round = 0; round < 4; round++) {
    for (let index = 1; index < columns.length; index++) sweep(columns[index], id => inner.filter(edge => edge.target === id).map(edge => order.get(edge.source)))
    for (let index = columns.length - 2; index >= 0; index--) sweep(columns[index], id => inner.filter(edge => edge.source === id).map(edge => order.get(edge.target)))
  }
  const heights = columns.map(list => list.reduce((sum, item) => sum + item.h, 0) + (list.length - 1) * rowGap)
  const tall = Math.max(...heights), spot = new Map(), size = new Map(items.map(item => [item.id, item])), home = new Map()
  let left = 0
  columns.forEach((list, index) => {
    let top = (tall - heights[index]) / 2
    list.forEach(item => { spot.set(item.id, { x: left, y: top }); home.set(item.id, list); top += item.h + rowGap })
    left += Math.max(...list.map(item => item.w)) + columnGap
  })
  for (let round = 0, moved = true; moved && round < 12; round++) {
    moved = false
    for (const edge of inner) for (const item of items) {
      const ys = linkUnder(edge, item, spot, size)
      if (!ys.length) continue
      const at = spot.get(item.id), list = home.get(item.id), index = list.indexOf(item)
      const low = Math.min(...ys), high = Math.max(...ys), down = (low + high) / 2 < at.y + item.h / 2
      const shift = down ? high + rowGap / 2 - at.y : low - rowGap / 2 - (at.y + item.h)
      ;(down ? list.slice(index) : list.slice(0, index + 1)).forEach(other => { spot.get(other.id).y += shift })
      moved = true
    }
  }
  const top = Math.min(...[...spot.values()].map(at => at.y)), bottom = Math.max(...items.map(item => spot.get(item.id).y + item.h))
  return { placed: items.map(item => ({ id: item.id, x: spot.get(item.id).x, y: spot.get(item.id).y - top })), w: left - columnGap, h: bottom - top }
}

// Where a link, drawn as the canvas draws it (edge-path.mjs: React Flow's bezier, right port to left port),
// runs inside another node's box: the y of each sample inside, none when it passes clear or ends there.
function linkUnder(edge, item, spot, size) {
  if (edge.source === item.id || edge.target === item.id) return []
  const from = spot.get(edge.source), to = spot.get(edge.target), at = spot.get(item.id)
  const sx = from.x + size.get(edge.source).w, sy = from.y + size.get(edge.source).h / 2, tx = to.x, ty = to.y + size.get(edge.target).h / 2
  const reach = tx >= sx ? (tx - sx) / 2 : 0.25 * 25 * Math.sqrt(sx - tx)
  const points = [[sx, sy], [sx + reach, sy], [tx - reach, ty], [tx, ty]], ys = []
  for (let t = 0.02; t < 1; t += 0.02) {
    const [x, y] = [0, 1].map(k => (1 - t) ** 3 * points[0][k] + 3 * (1 - t) ** 2 * t * points[1][k] + 3 * (1 - t) * t ** 2 * points[2][k] + t ** 3 * points[3][k])
    if (x > at.x && x < at.x + item.w && y > at.y && y < at.y + item.h) ys.push(y)
  }
  return ys
}

// "整理": where every given node goes when the board is tidied. Nodes joined by edges form a
// group laid out left to right along its links, as the ports read: in on the left, out on the right
// (linkedColumns: columns, their order, inputs a column before their first user, no link behind a node). Nodes with no link among the
// given ones (loose uploads, notes) fill one grid in reading order. Groups, then the grid, are shelved
// in rows from the top-left corner of the area the nodes covered, so the board stays where it was.
// `rowGap` leaves room for the caption above each node. Returns id → { x, y }; edges that leave the
// given nodes are ignored, and a single node stays put.
export function tidyLayout(nodes, edges, { width = 320, columnGap = 80, rowGap = 60, looseGap = 40, groupGap = 120, ratio = 1.6 } = {}) {
  const spots = new Map()
  if (nodes.length < 2) return spots
  const box = new Map(nodes.map(node => [node.id, { id: node.id, data: DATA_TYPES.has(node.type), x: node.position.x, y: node.position.y, w: node.measured?.width ?? node.width ?? width, h: node.measured?.height ?? node.height ?? estimatedHeight(node, width) }]))
  const links = edges.filter(edge => box.has(edge.source) && box.has(edge.target) && edge.source !== edge.target)
  const reading = (a, b) => a.y - b.y || a.x - b.x
  // Groups: nodes reachable from one another over the links, in either direction.
  const group = new Map(nodes.map(node => [node.id, node.id]))
  const find = id => { while (group.get(id) !== id) { group.set(id, group.get(group.get(id))); id = group.get(id) } return id }
  links.forEach(edge => group.set(find(edge.source), find(edge.target)))
  const members = new Map()
  box.forEach(item => { const key = find(item.id); members.set(key, [...(members.get(key) || []), item]) })
  const blocks = [], loose = []
  for (const items of members.values()) {
    if (items.length === 1) { loose.push(items[0]); continue }
    const ids = new Set(items.map(item => item.id)), inner = links.filter(edge => ids.has(edge.source))
    const { placed, w, h } = linkedColumns(items, inner, { columnGap, rowGap, reading })
    blocks.push({ placed, w, h, x: Math.min(...items.map(item => item.x)), y: Math.min(...items.map(item => item.y)) })
  }
  blocks.sort(reading)
  // The board's width: wide enough for its widest group, else about 16:10 for everything it holds.
  const area = [...box.values()].reduce((sum, item) => sum + (item.w + columnGap) * (item.h + rowGap), 0)
  const limit = Math.max(Math.sqrt(area * ratio), ...blocks.map(block => block.w), ...loose.map(item => item.w))
  if (loose.length) {
    loose.sort(reading)
    const placed = []
    let x = 0, y = 0, row = 0, wide = 0
    for (const item of loose) {
      if (x && x + item.w > limit) { x = 0; y += row + rowGap; row = 0 }
      placed.push({ id: item.id, x, y })
      x += item.w + looseGap; row = Math.max(row, item.h); wide = Math.max(wide, x - looseGap)
    }
    blocks.push({ placed, w: wide, h: y + row })
  }
  const origin = { x: Math.min(...nodes.map(node => node.position.x)), y: Math.min(...nodes.map(node => node.position.y)) }
  let x = 0, y = 0, row = 0
  for (const block of blocks) {
    if (x && x + block.w > limit) { x = 0; y += row + groupGap; row = 0 }
    block.placed.forEach(item => spots.set(item.id, { x: Math.round(origin.x + x + item.x), y: Math.round(origin.y + y + item.y) }))
    x += block.w + groupGap; row = Math.max(row, block.h)
  }
  return spots
}

// "整理组内": what one group holds, tidied as tidyLayout lays out a board, from GROUP_PAD
// inside the frame's top-left corner; the frame keeps that corner and takes the size of the result with
// GROUP_PAD to spare (GROUP_MIN at least), as fitGroups fits every frame. Nothing
// outside the group moves. Returns id → { position } for the members and id → { position, width,
// height } for the group; nothing when the group holds no node.
export function groupTidyLayout(nodes, edges, groupId, { width = 320, gaps = TIDY_GAPS.normal, mode = 'relayout', flow = 'right' } = {}) {
  const spots = new Map(), frame = nodes.find(node => node.id === groupId)
  const members = nodes.filter(node => node.parentId === groupId)
  if (!frame || !members.length) return spots
  const size = node => ({ w: node.measured?.width ?? node.width ?? width, h: node.measured?.height ?? node.height ?? estimatedHeight(node, width) })
  // 保留布局: the members only pushed apart where they overlap, and the frame moved to where they are,
  // so nothing in it moves on screen except what had to.
  const laid = mode === 'keep'
    ? keepLayout(members.map(node => ({ id: node.id, ...node.position, ...size(node) })), edges, { gaps, flow, width })
    : members.length > 1 ? flowLayout(members, edges, { width, flow, ...gaps }) : new Map([[members[0].id, { ...members[0].position }]])
  const left = Math.min(...[...laid.values()].map(spot => spot.x)), top = Math.min(...[...laid.values()].map(spot => spot.y))
  const corner = mode === 'keep' ? { x: frame.position.x + left - GROUP_PAD, y: frame.position.y + top - GROUP_PAD } : { ...frame.position }
  let right = 0, bottom = 0
  for (const node of members) {
    const spot = laid.get(node.id), position = { x: Math.round(spot.x - left + GROUP_PAD), y: Math.round(spot.y - top + GROUP_PAD) }, { w, h } = size(node)
    spots.set(node.id, { position })
    right = Math.max(right, position.x + w); bottom = Math.max(bottom, position.y + h)
  }
  spots.set(groupId, { position: { x: Math.round(corner.x), y: Math.round(corner.y) }, width: Math.max(GROUP_MIN.width, Math.round(right + GROUP_PAD)), height: Math.max(GROUP_MIN.height, Math.round(bottom + GROUP_PAD)) })
  return spots
}

// "整理" on the board: every group among the chosen top-level
// nodes is tidied inside first and its frame fitted to what it holds (groupTidyLayout), then the chosen
// nodes are laid out as tidyLayout lays out a board, each group at its new size. A link from inside a
// group counts as the group's own, so a group still stands beside what it feeds. When only some of the
// board is chosen, the tidied block keeps clear of the nodes left as they are: it moves as one, by the
// shortest step that clears them. Sizes are the drawn ones (`measured`), so a picture drawn by resolution
// takes the room it is drawn with. `scope` holds the chosen top-level ids (all of them when not given).
// Returns id → { position } for nodes, id → { position, width, height } for group frames; members of a
// group keep positions inside it. Entries may equal where a node already stands; the caller compares.
export function boardTidyLayout(nodes, edges, { scope, width = 320, gaps = TIDY_GAPS.normal, mode = 'relayout', groups = true, flow = 'right' } = {}) {
  const spots = new Map()
  const top = nodes.filter(node => !node.parentId)
  const chosen = scope ? top.filter(node => scope.has(node.id)) : top
  if (!chosen.length) return spots
  const fitted = new Map()
  for (const frame of groups ? chosen.filter(node => node.type === 'group') : []) {
    groupTidyLayout(nodes, edges, frame.id, { width, gaps, mode, flow }).forEach((spot, id) => spots.set(id, spot))
    if (spots.has(frame.id)) fitted.set(frame.id, spots.get(frame.id))
  }
  const sized = chosen.map(node => fitted.has(node.id) ? { ...node, measured: { width: fitted.get(node.id).width, height: fitted.get(node.id).height } } : node)
  const home = new Map(nodes.map(node => [node.id, node.parentId || node.id]))
  const lifted = edges.map(edge => ({ ...edge, source: home.get(edge.source) ?? edge.source, target: home.get(edge.target) ?? edge.target }))
  const size = node => ({ w: node.measured?.width ?? node.width ?? width, h: node.measured?.height ?? node.height ?? estimatedHeight(node, width) })
  const others = top.filter(node => !chosen.includes(node)).map(node => ({ ...node.position, ...size(node) }))
  if (mode === 'keep') {
    // Each chosen node stays about where it is (keepLayout); the rest of the board holds still.
    const placed = keepLayout(sized.map(node => ({ id: node.id, ...(spots.get(node.id)?.position || node.position), ...size(node) })), lifted, { gaps, flow, width, fixed: others })
    for (const [id, item] of placed) spots.set(id, { ...spots.get(id), position: { x: Math.round(item.x), y: Math.round(item.y) } })
    return spots
  }
  const laid = flowLayout(sized, lifted, { width, flow, ...gaps })
  const block = sized.map(node => ({ id: node.id, ...(laid.get(node.id) || node.position), ...size(node) }))
  const { dx, dy } = clearShift(block, others, gaps.gap)
  for (const item of block) spots.set(item.id, { ...spots.get(item.id), position: { x: Math.round(item.x + dx), y: Math.round(item.y + dy) } })
  return spots
}

// tidyLayout along the flow (排列方向): 'right' as it is, 'down' turned a quarter, so a run of linked
// nodes reads top to bottom, each rank a row, and the board grows about as tall as tidyLayout grows wide.
export function flowLayout(nodes, edges, { flow = 'right', width = 320, ratio = 1.6, ...options } = {}) {
  if (flow !== 'down') return tidyLayout(nodes, edges, { width, ratio, ...options })
  const turned = nodes.map(node => {
    const w = node.measured?.width ?? node.width ?? width, h = node.measured?.height ?? node.height ?? estimatedHeight(node, width)
    return { ...node, position: { x: node.position.y, y: node.position.x }, measured: { width: h, height: w } }
  })
  const laid = tidyLayout(turned, edges, { width, ratio: 1 / ratio, ...options })
  return new Map([...laid].map(([id, spot]) => [id, { x: spot.x, y: spot.y }]).map(([id, spot]) => [id, { x: spot.y, y: spot.x }]))
}

// 保留布局: boxes { id, x, y, w, h } tidied about where they stand. Each run of
// linked boxes is laid out along the flow (flowLayout) from its own top-left corner and moves as one
// block; then blocks whose tops (or lefts) lie within half the smaller one's height (width) of each other
// line up, the gaps along a row that are near the setting's are made that gap. Overlaps are pushed apart
// (separate, clear of `fixed` too) before the lining up and again after it. Returns id → { x, y }.
export function keepLayout(boxes, edges, { gaps = TIDY_GAPS.normal, flow = 'right', width = 320, fixed = [] } = {}) {
  const byId = new Map(boxes.map(box => [box.id, box]))
  const links = edges.filter(edge => byId.has(edge.source) && byId.has(edge.target) && edge.source !== edge.target)
  const root = new Map(boxes.map(box => [box.id, box.id]))
  const find = id => { while (root.get(id) !== id) { root.set(id, root.get(root.get(id))); id = root.get(id) } return id }
  links.forEach(edge => root.set(find(edge.source), find(edge.target)))
  const runs = new Map()
  boxes.forEach(box => { const key = find(box.id); runs.set(key, [...(runs.get(key) || []), box]) })
  // Units: a lone box, or a linked run laid out and held as one block (members at offsets inside it).
  const units = [...runs.values()].map(list => {
    if (list.length === 1) return { id: list[0].id, x: list[0].x, y: list[0].y, w: list[0].w, h: list[0].h, members: [{ id: list[0].id, dx: 0, dy: 0 }] }
    const laid = flowLayout(list.map(box => ({ id: box.id, position: { x: box.x, y: box.y }, measured: { width: box.w, height: box.h } })), links, { width, flow, ...gaps })
    const left = Math.min(...list.map(box => laid.get(box.id).x)), top = Math.min(...list.map(box => laid.get(box.id).y))
    const right = Math.max(...list.map(box => laid.get(box.id).x + box.w)), bottom = Math.max(...list.map(box => laid.get(box.id).y + box.h))
    const x = Math.min(...list.map(box => box.x)), y = Math.min(...list.map(box => box.y))
    return { id: list[0].id, x, y, w: right - left, h: bottom - top, members: list.map(box => ({ id: box.id, dx: laid.get(box.id).x - left, dy: laid.get(box.id).y - top })) }
  })
  // Pushed apart first, so what was piled up lines up beside what it covered.
  separate(units, { gap: gaps.gap, fixed }).forEach((unit, index) => Object.assign(units[index], { x: unit.x, y: unit.y }))
  const apart = (a, b, axis) => axis === 'y' ? a.x + a.w <= b.x || b.x + b.w <= a.x : a.y + a.h <= b.y || b.y + b.h <= a.y
  // Rows (axis 'y': tops) and columns (axis 'x': lefts): a unit joins the line it is near, when it stands
  // beside (not over) every unit already on it; the line takes the smallest coordinate among them.
  const lines = axis => {
    const size = axis === 'y' ? 'h' : 'w', out = []
    for (const unit of [...units].sort((a, b) => a[axis] - b[axis] || a.id.localeCompare(b.id))) {
      const line = out.find(list => Math.abs(unit[axis] - list.at)  < Math.min(unit[size], ...list.units.map(item => item[size])) / 2 && list.units.every(item => apart(unit, item, axis)))
      if (line) line.units.push(unit); else out.push({ at: unit[axis], units: [unit] })
    }
    for (const line of out) for (const unit of line.units) unit[axis] = line.at
    return out
  }
  const rows = lines('y')
  lines('x')
  // Along a row, a gap within twice the setting's (and not already it) closes or opens to it; what stands
  // further along the row moves with it.
  for (const row of rows) {
    const list = row.units.sort((a, b) => a.x - b.x)
    for (let i = 1; i < list.length; i++) {
      const space = list[i].x - (list[i - 1].x + list[i - 1].w), shift = gaps.gap - space
      if (space > 0 && space < gaps.gap * 2 && Math.abs(shift) >= 1) for (let j = i; j < list.length; j++) list[j].x += shift
    }
  }
  const placed = separate(units, { gap: gaps.gap, fixed })
  const out = new Map()
  for (const unit of placed) for (const member of unit.members) out.set(member.id, { x: unit.x + member.dx, y: unit.y + member.dy })
  return out
}

// 保留布局's first step: boxes { id, x, y, w, h } taken in reading order, each
// left where it stands unless it overlaps one already settled (or one of `fixed`, which never move); then
// it is pushed right or down, whichever is shorter, to `gap` past it, and again until it is clear. A box
// pushed onto a later one moves that one in its turn. Boxes merely closer than `gap` stay. Returns the
// boxes at their new places, in the order given.
export function separate(boxes, { gap = 40, fixed = [] } = {}) {
  const overlap = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5
  const settled = [...fixed], out = new Map()
  for (const item of [...boxes].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const box = { ...item }
    for (let guard = 0; guard < 500; guard++) {
      const hit = settled.find(other => overlap(box, other))
      if (!hit) break
      const right = hit.x + hit.w + gap - box.x, down = hit.y + hit.h + gap - box.y
      if (right <= down) box.x += right; else box.y += down
    }
    settled.push(box); out.set(box.id, box)
  }
  return boxes.map(item => out.get(item.id))
}

// The 间距 setting: between columns of a linked run, rows
// of a column, loose nodes, blocks, and the room kept from nodes left as they are. Rows keep 44 at least
// for the name above each node.
export const TIDY_GAPS = Object.freeze({
  tight: Object.freeze({ columnGap: 48, rowGap: 44, looseGap: 24, groupGap: 72, gap: 24 }),
  normal: Object.freeze({ columnGap: 80, rowGap: 60, looseGap: 40, groupGap: 120, gap: 40 }),
  loose: Object.freeze({ columnGap: 128, rowGap: 96, looseGap: 64, groupGap: 180, gap: 64 }),
})

// The shortest move of the whole `block` (boxes { x, y, w, h }) after which none of it comes within `gap`
// of any box in `others`: no move when it is already clear, else the nearest of the steps that slide it
// just past one of the others to the right, left, below or above (or, failing those, the nearest spot
// on a 40-unit grid).
export function clearShift(block, others, gap = 40) {
  const near = (a, b) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap
  const clear = (dx, dy) => block.every(a => others.every(b => !near({ ...a, x: a.x + dx, y: a.y + dy }, b)))
  if (!others.length || clear(0, 0)) return { dx: 0, dy: 0 }
  const steps = []
  for (const a of block) for (const b of others) {
    steps.push({ dx: b.x + b.w + gap - a.x, dy: 0 }, { dx: b.x - gap - a.w - a.x, dy: 0 }, { dx: 0, dy: b.y + b.h + gap - a.y }, { dx: 0, dy: b.y - gap - a.h - a.y })
  }
  steps.sort((p, q) => Math.hypot(p.dx, p.dy) - Math.hypot(q.dx, q.dy))
  const found = steps.find(step => clear(step.dx, step.dy))
  if (found) return found
  for (let ring = 1; ring <= 60; ring++) {
    for (let i = -ring; i <= ring; i++) for (const [dx, dy] of [[i, -ring], [i, ring], [-ring, i], [ring, i]]) if (clear(dx * 40, dy * 40)) return { dx: dx * 40, dy: dy * 40 }
  }
  return { dx: 0, dy: 0 }
}

// How many nodes lie on another beside them (the same group, or the board), as drawn (`measured`).
export function overlapCount(nodes, width = 320) {
  const box = node => ({ x: node.position.x, y: node.position.y, w: node.measured?.width ?? node.width ?? width, h: node.measured?.height ?? node.height ?? estimatedHeight(node, width) })
  const hit = new Set()
  nodes.forEach((a, i) => nodes.slice(i + 1).forEach(b => {
    if ((a.parentId || '') !== (b.parentId || '')) return
    const p = box(a), q = box(b)
    if (p.x < q.x + q.w - 0.5 && q.x < p.x + p.w - 0.5 && p.y < q.y + q.h - 0.5 && q.y < p.y + p.h - 0.5) { hit.add(a.id); hit.add(b.id) }
  }))
  return hit.size
}

// Whether a tidy spot changes the node: it stands elsewhere, or (a group frame) takes another size.
export function spotChanges(node, spot) {
  if (!node || !spot) return false
  const position = spot.position || spot
  if (Math.abs(position.x - node.position.x) >= 1 || Math.abs(position.y - node.position.y) >= 1) return true
  return spot.width > 0 && (Math.abs(spot.width - (node.width ?? 0)) >= 1 || Math.abs(spot.height - (node.height ?? 0)) >= 1)
}

// "按标记整理": the nodes marked OK in one pile, the NG ones in another, then the rest tidied as tidyLayout
// would, the three blocks side by side from the top-left of the area the nodes covered. A pile is a grid in
// reading order, about as wide as it is tall. Returns id → { x, y }; nothing when no node is marked.
export function markLayout(nodes, edges, { width = 320, gap = 40, rowGap = 60, groupGap = 200 } = {}) {
  const spots = new Map()
  const marked = mark => nodes.filter(node => node.data?.mark === mark)
  const ok = marked('ok'), ng = marked('ng'), rest = nodes.filter(node => node.data?.mark !== 'ok' && node.data?.mark !== 'ng')
  if (!ok.length && !ng.length) return spots
  const size = node => ({ w: node.measured?.width ?? node.width ?? width, h: node.measured?.height ?? node.height ?? estimatedHeight(node, width) })
  const reading = (a, b) => a.position.y - b.position.y || a.position.x - b.position.x
  const pile = list => {
    const items = [...list].sort(reading), across = Math.max(1, Math.ceil(Math.sqrt(items.length)))
    const placed = []
    let x = 0, y = 0, row = 0, wide = 0
    items.forEach((node, index) => {
      if (index && index % across === 0) { x = 0; y += row + rowGap; row = 0 }
      const { w, h } = size(node)
      placed.push({ id: node.id, x, y })
      x += w + gap; row = Math.max(row, h); wide = Math.max(wide, x - gap)
    })
    return { placed, w: wide }
  }
  const tidied = list => {
    if (list.length === 1) return { placed: [{ id: list[0].id, x: 0, y: 0 }], w: size(list[0]).w }
    const laid = tidyLayout(list, edges, { width, rowGap })
    const left = Math.min(...[...laid.values()].map(spot => spot.x)), top = Math.min(...[...laid.values()].map(spot => spot.y))
    const placed = [...laid].map(([id, spot]) => ({ id, x: spot.x - left, y: spot.y - top }))
    return { placed, w: Math.max(...list.map(node => laid.get(node.id).x - left + size(node).w)) }
  }
  const blocks = [ok.length && pile(ok), ng.length && pile(ng), rest.length && tidied(rest)].filter(Boolean)
  const origin = { x: Math.min(...nodes.map(node => node.position.x)), y: Math.min(...nodes.map(node => node.position.y)) }
  let x = 0
  for (const block of blocks) {
    block.placed.forEach(item => spots.set(item.id, { x: Math.round(origin.x + x + item.x), y: Math.round(origin.y + item.y) }))
    x += block.w + groupGap
  }
  return spots
}
