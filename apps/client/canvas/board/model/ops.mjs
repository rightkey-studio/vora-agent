/** Writing a canvas as operations, and laying other people's over the board. */
import { edgeOut, incoming, putEdge, reorderEdges, sameLink, sameModeSlot } from './edges.mjs'

// The fields of a node patch_node can name. data.<key> is one field per key of the node's data.
const TOP = ['position', 'width', 'height', 'parent_id']
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const byId = list => new Map(list.map(item => [item.id, item]))
const isGroup = node => node?.type === 'group'

// The fields that differ between two versions of a node.
export function changedFields(before, after) {
  const fields = TOP.filter(field => !same(before[field], after[field]))
  const keys = new Set([...Object.keys(before.data || {}), ...Object.keys(after.data || {})])
  for (const key of keys) if (!same(before.data?.[key], after.data?.[key])) fields.push(`data.${key}`)
  return fields
}

// The operations that turn `base` into `board`. Groups are put before the nodes that may sit in them;
// edges are drawn after their nodes, and nodes removed last.
export function diffOps(base, board) {
  const was = byId(base.nodes), now = byId(board.nodes), wasEdges = byId(base.edges), nowEdges = byId(board.edges)
  const added = board.nodes.filter(node => !was.has(node.id))
  const ops = [...added.filter(isGroup), ...added.filter(node => !isGroup(node))].map(node => ({ op: 'put_node', node }))
  for (const node of board.nodes) {
    const old = was.get(node.id)
    if (!old) continue
    if (old.type !== node.type) { ops.push({ op: 'put_node', node }); continue }
    const fields = changedFields(old, node)
    if (fields.length) ops.push({ op: 'patch_node', node_id: node.id, fields, node: patchValues(node, fields) })
  }
  for (const edge of board.edges) if (!wasEdges.has(edge.id)) ops.push({ op: 'add_edge', ...edgeWire(edge) })
  // A link whose mode or frame changed is updated in place (swapping a video node's frames is two of these).
  for (const edge of board.edges) { const old = wasEdges.get(edge.id); if (old && !sameModeSlot(old, edge)) ops.push({ op: 'update_edge', ...edgeWire(edge, true) }) }
  for (const edge of base.edges) if (!nowEdges.has(edge.id)) ops.push({ op: 'remove_edge', edge_id: edge.id })
  ops.push(...reorderOps(base, board, ops))
  for (const node of base.nodes) if (!now.has(node.id)) ops.push({ op: 'remove_node', node_id: node.id })
  return ops
}
const edgeWire = (edge, update = false) => { const { id, source, target, ...role } = edgeOut(edge); return update ? { edge_id: id, ...role } : { edge_id: id, source, target, ...role } }
// The order of a node's references is the order of its incoming edges. After the adds and cuts above the
// server holds them as applyOps leaves them (a new edge at the end); a node whose edges stand otherwise
// on the board gets one reorder_edges naming all of them.
function reorderOps(base, board, ops) {
  const sent = applyOps(base, ops).edges
  const targets = [...new Set(board.edges.map(edge => edge.target))]
  return targets.flatMap(target => {
    const have = incoming(sent, target), want = incoming(board.edges, target).filter(id => have.includes(id))
    return want.length > 1 && want.join() !== have.filter(id => want.includes(id)).join() ? [{ op: 'reorder_edges', node_id: target, edge_ids: want }] : []
  })
}

// What a patch carries: the named fields' values (a field cleared is named and left out). The node's id,
// type, position and data are always there, as the wire requires them of a node; only the named
// fields are taken from it.
function patchValues(node, fields) {
  const out = { id: node.id, type: node.type, position: node.position }
  const data = {}
  for (const field of fields) {
    if (field.startsWith('data.')) {
      const key = field.slice(5)
      if (node.data?.[key] !== undefined) data[key] = node.data[key]
    } else if (node[field] !== undefined) out[field] = node[field]
  }
  out.data = data
  return out
}

// Applies operations to a board the way the server does for a person: what names something gone is
// skipped, a parent group that is gone is left out.
export function applyOps(board, ops) {
  let nodes = [...board.nodes], edges = [...board.edges]
  const has = id => nodes.some(node => node.id === id)
  const groupThere = id => nodes.some(node => node.id === id && isGroup(node))
  for (const op of ops || []) {
    if (op.op === 'put_node' && op.node) {
      const { parent_id, ...rest } = op.node
      const node = parent_id && groupThere(parent_id) && !isGroup(op.node) ? op.node : rest
      const at = nodes.findIndex(item => item.id === node.id)
      if (at < 0) nodes.push(node)
      else nodes[at] = node
    } else if (op.op === 'patch_node') {
      const at = nodes.findIndex(item => item.id === op.node_id)
      if (at < 0) continue
      const node = { ...nodes[at], data: { ...(nodes[at].data || {}) } }
      for (const field of op.fields || []) {
        if (field.startsWith('data.')) {
          const key = field.slice(5), value = op.node?.data?.[key]
          if (value === undefined) delete node.data[key]
          else node.data[key] = value
        } else {
          const value = op.node?.[field]
          if (value === undefined || (field === 'parent_id' && !groupThere(value))) delete node[field]
          else node[field] = value
        }
      }
      nodes[at] = node
    } else if (op.op === 'remove_node') {
      const gone = new Set([op.node_id, ...nodes.filter(node => node.parent_id === op.node_id).map(node => node.id)])
      nodes = nodes.filter(node => !gone.has(node.id))
      edges = edges.filter(edge => !gone.has(edge.source) && !gone.has(edge.target))
    } else if (op.op === 'add_edge') {
      const edge = edgeOut({ id: op.edge_id, source: op.source, target: op.target, mode: op.mode, slot: op.slot })
      if (!has(op.source) || !has(op.target) || edges.some(other => other.id === edge.id || sameLink(other, edge))) continue
      edges.push(edge)
    } else if (op.op === 'update_edge') {
      edges = edges.map(edge => edge.id === op.edge_id ? edgeOut({ ...edge, mode: op.mode, slot: op.slot }) : edge)
    } else if (op.op === 'reorder_edges') {
      if ((op.edge_ids || []).every(id => edges.some(edge => edge.id === id && edge.target === op.node_id))) edges = reorderEdges(edges, op.edge_ids || [])
    } else if (op.op === 'remove_edge') {
      edges = edges.filter(edge => edge.id !== op.edge_id)
    }
  }
  return { nodes, edges }
}

// An event's changes on a stored board: put_node and put_edge in (a put_edge of an edge already there
// changes it in place), remove_node and remove_edge out, reorder_edges for a node's references.
export function applyChanges(board, changes, toStored = node => node) {
  let nodes = [...board.nodes], edges = [...board.edges]
  for (const change of changes || []) {
    if (change.op === 'put_node' && change.node) {
      const node = toStored(change.node)
      const at = nodes.findIndex(item => item.id === node.id)
      if (at < 0) nodes.push(node)
      else nodes[at] = node
    } else if (change.op === 'remove_node' && change.node_id) {
      nodes = nodes.filter(node => node.id !== change.node_id)
      edges = edges.filter(edge => edge.source !== change.node_id && edge.target !== change.node_id)
    } else if (change.op === 'put_edge' && change.edge) {
      edges = putEdge(edges, change.edge).map(edgeOut)
    } else if (change.op === 'remove_edge' && change.edge_id) {
      edges = edges.filter(edge => edge.id !== change.edge_id)
    } else if (change.op === 'reorder_edges') {
      edges = reorderEdges(edges, change.edge_ids || [])
    }
  }
  return { nodes, edges }
}

// What the person changed on `board` relative to `base`, by id: nodes they added ('new'), removed
// ('removed') or changed (the set of fields), and edges they added, removed, changed (mode or frame) or,
// by target node, put in another order.
export function touched(base, board) {
  const nodes = new Map(), edges = { added: new Set(), removed: new Set(), changed: new Set(), reordered: new Set() }
  for (const op of diffOps(base, board)) {
    if (op.op === 'put_node') nodes.set(op.node.id, 'new')
    else if (op.op === 'patch_node') nodes.set(op.node_id, new Set(op.fields))
    else if (op.op === 'remove_node') nodes.set(op.node_id, 'removed')
    else if (op.op === 'add_edge') edges.added.add(op.edge_id)
    else if (op.op === 'remove_edge') edges.removed.add(op.edge_id)
    else if (op.op === 'update_edge') edges.changed.add(op.edge_id)
    else if (op.op === 'reorder_edges') edges.reordered.add(op.node_id)
  }
  return { nodes, edges }
}

// The page's side of the shared canvas. `confirmed` is the canvas as the server has it up to the last
// event the page took in; `inflight` the batches sent and not yet seen come back on the stream. What
// the person changed and has not sent is the difference between the board and confirmed + inflight.
//
// When an event arrives, the page first asks what the person has changed since confirmed (`touched`:
// unsent edits and batches still on the way), lays the event over the board while keeping those, and
// then moves confirmed on (`take`). Events reach the page in order, and the stream holds events back
// while a batch of this page has not answered, so anything the person changed is newer than the event.
export function createCanvasSync() {
  let confirmed = null
  let inflight = []
  const sentBoard = () => inflight.reduce((board, entry) => applyOps(board, entry.ops), confirmed)
  return {
    ready: () => confirmed !== null,
    confirmed: () => confirmed,
    reset(board) { confirmed = board; inflight = [] },
    // What is waiting to be sent from `board` (stored shape).
    pending: board => confirmed ? diffOps(sentBoard(), board) : [],
    // What the person has changed on `board` since confirmed, sent or not.
    touched: board => confirmed ? touched(confirmed, board) : { nodes: new Map(), edges: { added: new Set(), removed: new Set(), changed: new Set(), reordered: new Set() } },
    // A batch goes out: it is in flight until its event comes back or it fails.
    send(ops) { const entry = { ops, revision: null }; inflight.push(entry); return entry },
    answered(entry, revision) { entry.revision = revision },
    failed(entry) { inflight = inflight.filter(item => item !== entry) },
    // An event from the stream, someone else's or this page's own batch come back at `revision`: its
    // changes go onto confirmed (the server's word).
    take(changes, { toStored, revision = null } = {}) {
      if (revision !== null) inflight = inflight.filter(entry => entry.revision !== revision)
      confirmed = applyChanges(confirmed, changes, toStored)
    },
    get inflight() { return inflight.length },
  }
}

// Lays an event over the page's board (page shape: parentId, not parent_id), keeping what the person
// changed (`mine`, from touched): a node they removed stays removed, a field they changed keeps their
// value, an edge they cut stays cut, a link whose mode or frame they changed keeps theirs, and a node whose
// references they put in order keeps their order (an edge into a node they removed is left out of their saves:
// snapshotOf). `put(old, node)` builds the page node from the event's (old is the
// node on the board, if any). A node left in a group the event removed stays where it stands on the
// board, out of the group.
export function layEvent(board, changes, mine, put = (old, node) => ({ ...old, ...node })) {
  let nodes = [...board.nodes], edges = [...board.edges]
  for (const change of changes || []) {
    if (change.op === 'put_node' && change.node) {
      const id = change.node.id, own = mine.nodes.get(id)
      if (own === 'removed') continue
      const at = nodes.findIndex(node => node.id === id)
      if (at < 0) { nodes.push(put(undefined, change.node)); continue }
      const old = nodes[at]
      if (own === 'new') continue
      const merged = put(old, change.node)
      if (own instanceof Set) {
        const data = { ...(merged.data || {}) }
        for (const field of own) {
          if (field.startsWith('data.')) {
            const key = field.slice(5)
            if (old.data?.[key] === undefined) delete data[key]
            else data[key] = old.data[key]
          } else {
            const key = field === 'parent_id' ? 'parentId' : field
            if (old[key] === undefined) delete merged[key]
            else merged[key] = old[key]
          }
        }
        merged.data = data
      }
      nodes[at] = merged
    } else if (change.op === 'remove_node' && change.node_id) {
      const gone = nodes.find(node => node.id === change.node_id)
      nodes = nodes.filter(node => node.id !== change.node_id).map(node => {
        if (!gone || node.parentId !== gone.id) return node
        const { parentId, ...rest } = node
        return { ...rest, position: { x: gone.position.x + node.position.x, y: gone.position.y + node.position.y } }
      })
      edges = edges.filter(edge => edge.source !== change.node_id && edge.target !== change.node_id)
    } else if (change.op === 'put_edge' && change.edge) {
      if (mine.edges.removed.has(change.edge.id) || (mine.edges.changed?.has(change.edge.id) && edges.some(edge => edge.id === change.edge.id))) continue
      edges = putEdge(edges, change.edge)
    } else if (change.op === 'remove_edge' && change.edge_id) {
      edges = edges.filter(edge => edge.id !== change.edge_id)
    } else if (change.op === 'reorder_edges') {
      if (!mine.edges.reordered?.has(change.node_id)) edges = reorderEdges(edges, change.edge_ids || [])
    }
  }
  return { nodes, edges }
}
