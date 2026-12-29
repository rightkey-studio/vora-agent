/** The canvas's undo stack, stored beside the canvas and shared with the website. */
import { edgeOut, incoming, reorderEdges, sameLink, sameModeSlot } from './edges.mjs'

// The canvas's undo stack, kept free of React so it can be tested directly.
//
// What is recorded: the board's structure and geometry, and what generation nodes are given. Nodes added
// and removed (new, pasted, duplicated, dropped, deleted), links made and cut, a link's mode or frame
// changed and a node's references put in another order, nodes moved, resized or
// tidied, and the inputs of an image or text node (its draft: model, prompt with its references,
// parameters), with the workflow options its parameters follow (`bind`) and a group's
// workflow parameters (`form`): deleting a parameter changes all three, undone as one. What the nodes make and hold is not history: a text node's words are its
// material's, and its name, its note and the generations it ran stay as they are, so undoing never
// detaches a generation that was paid for. A node that undo brings back comes back as it was when it left.
//
// How: the board is compared with the board as last recorded each time the canvas saves (one settled
// burst of changes is one step), and the difference is kept as a pair of patches, one to undo and one
// to redo. A patch names nodes and edges by id and applies what still applies, so a stack read back
// after a reload, or after the canvas changed in another window, never breaks the board.
//
// Where: the stack is stored on the server beside the canvas (PUT /canvases/:id/history) and comes
// back with it, so undo survives a reload and follows the canvas to another browser. The server keeps it
// as written; a step reaches the canvas only through the ordinary save, which validates the result.

export const HISTORY_LIMIT = 50
// The server takes 256 KiB; the oldest steps go first when the stack outgrows this.
export const HISTORY_BYTES = 200 * 1024
const VERSION = 1

export const emptyHistory = () => ({ cursor: 0, entries: [] })
export const canUndo = history => history.cursor > 0
export const canRedo = history => history.cursor < history.entries.length

// The board a snapshot string holds : stored node shapes and edges.
export function boardOf(snapshot) {
  const { nodes = [], edges = [] } = typeof snapshot === 'string' ? JSON.parse(snapshot) : snapshot || {}
  return { nodes, edges }
}

// The group a node sits in is part of where it is (its position is relative to the group).
const geometry = node => ({ id: node.id, position: { x: node.position.x, y: node.position.y }, ...(node.width > 0 ? { width: node.width } : {}), ...(node.height > 0 ? { height: node.height } : {}), ...(node.parent_id ? { parent_id: node.parent_id } : {}) })
const sameGeometry = (a, b) => a.position.x === b.position.x && a.position.y === b.position.y && (a.width || 0) === (b.width || 0) && (a.height || 0) === (b.height || 0) && (a.parent_id || '') === (b.parent_id || '')
const byId = list => new Map(list.map(item => [item.id, item]))
// What a node is given, by the fields of its data, compared as stored; other nodes have none.
const INPUTS = { generate: ['draft', 'bind'], text: ['draft'], group: ['form'] }
const fieldOf = (node, field) => JSON.stringify(node.data?.[field] ?? null)
const givenFields = (was, now) => (INPUTS[now.type] || []).filter(field => fieldOf(was, field) !== fieldOf(now, field))
const inputs = (node, fields) => ({ id: node.id, ...Object.fromEntries(fields.map(field => [field, node.data?.[field] ?? null])) })
const compact = patch => Object.fromEntries(Object.entries(patch).filter(([, list]) => list.length))

// The orders a patch sets so that each node's references stand as in `want`. A link it puts back goes in at the
// end (applyPatch), so a replaced reference needs its node's order named too.
const ordersTo = (kept, put, want) => [...new Set(want.map(edge => edge.target))].map(node => ({ node, ids: incoming(want, node) }))
  .filter(order => order.ids.join() !== incoming([...kept, ...put], order.node).join())

// The step between two boards, or null when nothing recorded changed (a change inside a node only).
// `kind` and `count` say what the step was, for the toast: add, remove, move, input, link or edit (a mix).
export function diffBoard(before, after) {
  const was = byId(before.nodes), now = byId(after.nodes), wasEdges = byId(before.edges), nowEdges = byId(after.edges)
  const added = after.nodes.filter(node => !was.has(node.id)), removed = before.nodes.filter(node => !now.has(node.id))
  const moved = after.nodes.filter(node => was.has(node.id) && !sameGeometry(was.get(node.id), node))
  const linked = after.edges.filter(edge => !wasEdges.has(edge.id)), cut = before.edges.filter(edge => !nowEdges.has(edge.id))
  const given = after.nodes.filter(node => was.has(node.id)).map(node => ({ node, was: was.get(node.id), fields: givenFields(was.get(node.id), node) })).filter(entry => entry.fields.length)
  // Links that stayed but changed mode or frame, and nodes whose links that stayed stand in another order.
  const turned = after.edges.filter(edge => wasEdges.has(edge.id) && !sameModeSlot(wasEdges.get(edge.id), edge))
  const stayed = edges => edges.filter(edge => wasEdges.has(edge.id) && nowEdges.has(edge.id))
  const orders = [...new Set(stayed(after.edges).map(edge => edge.target))].map(node => ({ node, was: incoming(stayed(before.edges), node), now: incoming(stayed(after.edges), node) })).filter(order => order.was.join() !== order.now.join())
  if (!added.length && !removed.length && !moved.length && !linked.length && !cut.length && !given.length && !turned.length && !orders.length) return null
  const undo = compact({ remove: added.map(node => node.id), add: removed, move: moved.map(node => geometry(was.get(node.id))), inputs: given.map(entry => inputs(entry.was, entry.fields)), removeEdges: linked.map(edge => edge.id), addEdges: cut, setEdges: turned.map(edge => edgeOut(wasEdges.get(edge.id))), orders: ordersTo(stayed(after.edges), cut, before.edges) })
  const redo = compact({ remove: removed.map(node => node.id), add: added, move: moved.map(geometry), inputs: given.map(entry => inputs(entry.node, entry.fields)), removeEdges: cut.map(edge => edge.id), addEdges: linked, setEdges: turned.map(edgeOut), orders: ordersTo(stayed(before.edges), linked, after.edges) })
  const kinds = [added.length && 'add', removed.length && 'remove', moved.length && 'move', given.length && 'input'].filter(Boolean)
  const kind = kinds.length === 1 ? kinds[0] : kinds.length ? 'edit' : 'link'
  const count = kind === 'link' ? linked.length + cut.length + turned.length + orders.length : added.length + removed.length + new Set([...moved, ...given.map(entry => entry.node)].map(node => node.id)).size
  return { kind, count, undo, redo }
}

// Bytes as the server counts them (UTF-8), not characters: a Chinese character is one character and three
// bytes, so a stack of Chinese text measured by length passed here and was refused there.
const utf8 = new TextEncoder()
const sized = history => utf8.encode(JSON.stringify(history)).length
// A new step: whatever could have been redone is gone, and the oldest steps leave once the stack is
// longer or heavier than it may be.
export function record(history, step, { id = crypto.randomUUID().slice(0, 8), now = Date.now() } = {}) {
  let entries = [...history.entries.slice(0, history.cursor), { id, at: now, ...step }]
  if (entries.length > HISTORY_LIMIT) entries = entries.slice(entries.length - HISTORY_LIMIT)
  while (entries.length > 1 && sized({ v: VERSION, cursor: entries.length, entries }) > HISTORY_BYTES) entries = entries.slice(1)
  // A single step too heavy to store (a huge paste) is not kept: undo starts again after it.
  if (sized({ v: VERSION, cursor: 1, entries }) > HISTORY_BYTES) entries = []
  return { cursor: entries.length, entries }
}

// A patch on a board, taking only what still applies: a node already gone is not removed, a node
// already there is not added twice, an edge comes back only between two nodes that are there, and a
// node someone else moved since (it no longer stands where `expect` says this step left it) stays where
// they put it: undo only ever takes back the person's own changes. Returns the new board
// and what actually happened (`removed` are the nodes as they stood when they left).
export function applyPatch(board, patch = {}, expect = []) {
  const dropEdges = new Set(patch.removeEdges || []), drop = new Set(patch.remove || [])
  const removed = board.nodes.filter(node => drop.has(node.id))
  const gone = new Set(removed.map(node => node.id))
  let nodes = board.nodes.filter(node => !gone.has(node.id))
  const have = new Set(nodes.map(node => node.id))
  const added = (patch.add || []).filter(node => !have.has(node.id) && have.add(node.id))
  nodes = [...nodes, ...added]
  const left = byId(expect), current = byId(board.nodes)
  const spots = byId((patch.move || []).filter(spot => have.has(spot.id) && (!left.has(spot.id) || !current.has(spot.id) || sameGeometry(left.get(spot.id), current.get(spot.id)))))
  const moved = []
  nodes = nodes.map(node => {
    const spot = spots.get(node.id)
    if (!spot || sameGeometry(spot, node)) return node
    moved.push(spot)
    const { width, height, parent_id, ...rest } = node
    return { ...rest, position: { ...spot.position }, ...(spot.width ? { width: spot.width } : {}), ...(spot.height ? { height: spot.height } : {}), ...(spot.parent_id ? { parent_id: spot.parent_id } : {}) }
  })
  // Inputs go back on the node that is there, whatever else it holds now.
  const given = byId((patch.inputs || []).filter(entry => have.has(entry.id)))
  const inputsSet = []
  nodes = nodes.map(node => {
    const entry = given.get(node.id)
    const fields = entry ? (INPUTS[node.type] || []).filter(field => field in entry && fieldOf(node, field) !== JSON.stringify(entry[field] ?? null)) : []
    if (!fields.length) return node
    inputsSet.push({ id: node.id, ...Object.fromEntries(fields.map(field => [field, entry[field]])) })
    const data = { ...node.data }
    for (const field of fields) if (entry[field]) data[field] = entry[field]; else delete data[field]
    return { ...node, data }
  })
  const removedEdges = board.edges.filter(edge => dropEdges.has(edge.id) || gone.has(edge.source) || gone.has(edge.target))
  const cut = new Set(removedEdges.map(edge => edge.id))
  let edges = board.edges.filter(edge => !cut.has(edge.id))
  const addedEdges = []
  for (const edge of patch.addEdges || []) {
    if (!have.has(edge.source) || !have.has(edge.target) || edge.source === edge.target) continue
    if ([...edges, ...addedEdges].some(other => other.id === edge.id || sameLink(other, edge))) continue
    addedEdges.push(edgeOut(edge))
  }
  edges = [...edges, ...addedEdges]
  // A link that is still there takes back its mode and frame; references go back to their order.
  const roles = byId((patch.setEdges || []).filter(edge => edges.some(other => other.id === edge.id && !sameModeSlot(other, edge))))
  const changedEdges = [...roles.values()].map(edgeOut)
  edges = edges.map(edge => roles.has(edge.id) ? edgeOut({ ...edge, mode: roles.get(edge.id).mode, slot: roles.get(edge.id).slot }) : edge)
  const orders = (patch.orders || []).filter(order => { const next = reorderEdges(edges, order.ids); const moved = next.some((edge, at) => edge !== edges[at]); edges = next; return moved })
  return { board: { nodes, edges }, added, removed, moved, inputs: inputsSet, addedEdges, removedEdges: removedEdges.map(edge => edge.id), changedEdges, orders }
}

// One step back (direction -1) or forward (+1) from the board as it stands. Null when there is none.
// A node this step removes is kept in the opposite patch as it stood now, so bringing it back later
// brings back what it had become, not what it was when the step was first recorded.
export function step(history, board, direction) {
  const index = direction < 0 ? history.cursor - 1 : history.cursor
  const entry = history.entries[index]
  if (!entry) return null
  const [take, keep] = direction < 0 ? ['undo', 'redo'] : ['redo', 'undo']
  const result = applyPatch(board, entry[take], entry[keep]?.move)
  const left = byId(result.removed)
  const other = entry[keep] || {}
  const refreshed = other.add ? { ...other, add: other.add.map(node => left.get(node.id) || node) } : other
  const entries = history.entries.map((item, at) => at === index ? { ...item, [keep]: refreshed } : item)
  return { history: { cursor: history.cursor + (direction < 0 ? -1 : 1), entries }, entry, ...result }
}

export const serializeHistory = history => JSON.stringify({ v: VERSION, cursor: history.cursor, entries: history.entries })
// A stored stack read back; anything unreadable or of another shape is an empty stack.
export function parseHistory(text) {
  try {
    const data = typeof text === 'string' && text ? JSON.parse(text) : null
    if (!data || data.v !== VERSION || !Array.isArray(data.entries)) return emptyHistory()
    const entries = data.entries.filter(entry => entry && typeof entry.id === 'string' && entry.undo && entry.redo && typeof entry.undo === 'object' && typeof entry.redo === 'object')
    if (entries.length !== data.entries.length) return emptyHistory()
    const cursor = Number.isInteger(data.cursor) ? Math.min(entries.length, Math.max(0, data.cursor)) : entries.length
    return { cursor, entries }
  } catch { return emptyHistory() }
}
