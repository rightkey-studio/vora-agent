import assert from 'node:assert/strict'
import { test } from 'node:test'
import { edgeOut, putEdge, reorderEdges } from './edges.mjs'
import { applyChanges, applyOps, createCanvasSync, diffOps, layEvent, touched } from './ops.mjs'
const node = (id, extra = {}) => ({ id, type: 'generate', position: { x: 0, y: 0 }, data: { title: id }, ...extra })
const board = (nodes, edges = []) => ({ nodes, edges })

test('the difference between two boards is operations, field by field', () => {
  const base = board([node('a'), node('b'), node('g', { type: 'group', width: 400, height: 300, data: {} })], [{ id: 'e1', source: 'a', target: 'b' }])
  const next = board([
    { ...node('a'), position: { x: 10, y: 0 }, data: { title: 'a', note: '备注' } },
    node('g', { type: 'group', width: 400, height: 300, data: {} }),
    node('c', { parent_id: 'g' }),
    node('g2', { type: 'group', width: 200, height: 200, data: {} }),
  ], [{ id: 'e2', source: 'a', target: 'c' }])
  const ops = diffOps(base, next)
  assert.deepEqual(ops.map(op => [op.op, op.node?.id || op.node_id || op.edge_id]), [
    ['put_node', 'g2'], ['put_node', 'c'], ['patch_node', 'a'], ['add_edge', 'e2'], ['remove_edge', 'e1'], ['remove_node', 'b'],
  ])
  const patch = ops.find(op => op.op === 'patch_node')
  assert.deepEqual(patch.fields, ['position', 'data.note'])
  assert.deepEqual(patch.node, { id: 'a', type: 'generate', position: { x: 10, y: 0 }, data: { note: '备注' } })
  assert.deepEqual(applyOps(base, ops), { nodes: [next.nodes[0], next.nodes[1], next.nodes[3], next.nodes[2]], edges: next.edges })
})

test('a cleared field is named and carries no value; a patch on a node gone is skipped', () => {
  const base = board([node('a', { data: { title: 'a', note: 'x' }, parent_id: 'g' }), node('g', { type: 'group', data: {} })])
  const ops = diffOps(base, board([node('a'), node('g', { type: 'group', data: {} })]))
  assert.deepEqual(ops, [{ op: 'patch_node', node_id: 'a', fields: ['parent_id', 'data.note'], node: { id: 'a', type: 'generate', position: { x: 0, y: 0 }, data: {} } }])
  assert.deepEqual(applyOps(board([]), ops), board([]))
  // A parent group gone meanwhile is left out.
  assert.equal(applyOps(board([node('a')]), [{ op: 'patch_node', node_id: 'a', fields: ['parent_id'], node: { parent_id: 'gone' } }]).nodes[0].parent_id, undefined)
})

test('an agent\'s event keeps what the person changed and has not seen come back', () => {
  const sync = createCanvasSync()
  const server = board([node('a'), node('b')], [{ id: 'e', source: 'a', target: 'b' }])
  sync.reset(server)
  // The person moves a, types a note on b, cuts the edge; part of it is already on the way.
  const local = board([{ ...node('a'), position: { x: 50, y: 0 } }, { ...node('b'), data: { title: 'b', note: '我的' } }], [])
  const entry = sync.send(sync.pending(board([local.nodes[0], node('b')], server.edges)))
  sync.answered(entry, 7)
  assert.deepEqual(sync.pending(local).map(op => op.op), ['patch_node', 'remove_edge'])
  // An agent's event at 6 renames a, moves b and redraws the edge.
  const changes = [
    { op: 'put_node', node: { ...node('a'), data: { title: '主视觉' } } },
    { op: 'put_node', node: { ...node('b'), position: { x: 0, y: 300 } } },
    { op: 'put_edge', edge: { id: 'e', source: 'a', target: 'b' } },
  ]
  const mine = sync.touched(local)
  sync.take(changes)
  const page = layEvent(local, changes, mine, (old, item) => ({ ...item }))
  assert.deepEqual(page.nodes[0], { ...node('a'), position: { x: 50, y: 0 }, data: { title: '主视觉' } })
  assert.deepEqual(page.nodes[1], { ...node('b'), position: { x: 0, y: 300 }, data: { title: 'b', note: '我的' } })
  assert.deepEqual(page.edges, [])
  // Its own batch comes back: nothing of it is pending; the note and the cut edge still are.
  sync.take([{ op: 'put_node', node: { ...node('a'), position: { x: 50, y: 0 }, data: { title: '主视觉' } } }], { revision: 7 })
  assert.equal(sync.inflight, 0)
  assert.deepEqual(sync.pending(page).map(op => [op.op, op.fields]), [['patch_node', ['data.note']], ['remove_edge', undefined]])
})

test('a node the person removed stays removed; one left in a removed group stays where it stands', () => {
  const mine = touched(board([node('a'), node('g', { type: 'group', position: { x: 100, y: 100 }, data: {} })]), board([node('g', { type: 'group', position: { x: 100, y: 100 }, data: {} })]))
  const local = board([{ ...node('g', { type: 'group', data: {} }), position: { x: 100, y: 100 } }, { ...node('n'), parentId: 'g', position: { x: 10, y: 20 } }])
  const page = layEvent(local, [{ op: 'put_node', node: node('a') }, { op: 'remove_node', node_id: 'g' }], mine)
  assert.deepEqual(page.nodes, [{ ...node('n'), position: { x: 110, y: 120 } }])
})
const swapFrames = edges => edges.map(edge => edge.slot ? { ...edge, slot: edge.slot === 'first' ? 'last' : 'first' } : edge)

test('saving sends a frame swap as two update_edge and a new order as reorder_edges', () => {
  const node = id => ({ id, type: 'media', position: { x: 0, y: 0 }, data: {} })
  const nodes = ['a', 'b', 'c', 'v', 'g'].map(node)
  const base = { nodes, edges: [
    { id: 'e1', source: 'a', target: 'v', mode: 'frames', slot: 'first' }, { id: 'e2', source: 'b', target: 'v', mode: 'frames', slot: 'last' },
    { id: 'e3', source: 'a', target: 'v', mode: 'reference' }, { id: 'e4', source: 'b', target: 'g' }, { id: 'e5', source: 'c', target: 'v', mode: 'reference' }, { id: 'e6', source: 'c', target: 'g' },
  ] }
  const swapped = { nodes, edges: swapFrames(base.edges) }
  assert.deepEqual(diffOps(base, swapped), [{ op: 'update_edge', edge_id: 'e1', mode: 'frames', slot: 'last' }, { op: 'update_edge', edge_id: 'e2', mode: 'frames', slot: 'first' }])
  assert.deepEqual(applyOps(base, diffOps(base, swapped)), swapped)
  // The references of g put the other way round; v's edges are not named.
  const turned = { nodes, edges: reorderEdges(base.edges, ['e6', 'e4']) }
  assert.deepEqual(turned.edges.map(edge => edge.id), ['e1', 'e2', 'e3', 'e6', 'e5', 'e4'])
  assert.deepEqual(diffOps(base, turned), [{ op: 'reorder_edges', node_id: 'g', edge_ids: ['e6', 'e4'] }])
  assert.deepEqual(applyOps(base, diffOps(base, turned)), turned)
  assert.deepEqual(diffOps(base, base), [])
  // A new link carries its mode and frame; a link added anywhere but last is put in its place.
  const more = { nodes, edges: [{ id: 'e9', source: 'c', target: 'v', mode: 'frames', slot: 'last' }, ...base.edges.filter(edge => edge.id !== 'e2')] }
  const ops = diffOps(base, more)
  assert.deepEqual(ops, [
    { op: 'add_edge', edge_id: 'e9', source: 'c', target: 'v', mode: 'frames', slot: 'last' }, { op: 'remove_edge', edge_id: 'e2' },
    { op: 'reorder_edges', node_id: 'v', edge_ids: ['e9', 'e1', 'e3', 'e5'] },
  ])
  assert.deepEqual(applyOps(base, ops).edges.filter(edge => edge.target === 'v').map(edge => edge.id), ['e9', 'e1', 'e3', 'e5'])
  // The same picture in the other mode is its own link; a repeat in the same mode is skipped, as the server does.
  assert.equal(applyOps(base, [{ op: 'add_edge', edge_id: 'x', source: 'a', target: 'v', mode: 'reference' }]).edges.length, base.edges.length)
  assert.equal(applyOps(base, [{ op: 'add_edge', edge_id: 'x', source: 'b', target: 'v', mode: 'reference' }]).edges.at(-1).mode, 'reference')
  // update_edge sets what it is given and clears the rest.
  assert.deepEqual(applyOps(base, [{ op: 'update_edge', edge_id: 'e1' }]).edges[0], { id: 'e1', source: 'a', target: 'v' })
  // What the person changed, for an event laid over their board.
  const mine = touched(base, { nodes, edges: reorderEdges(swapped.edges, ['e6', 'e4']) })
  assert.deepEqual([[...mine.edges.changed], [...mine.edges.reordered]], [['e1', 'e2'], ['g']])
})

test('events change a link in place and reorder a node\'s references, on every board that follows', () => {
  const edges = [{ id: 'e1', source: 'a', target: 'v', mode: 'frames', slot: 'first' }, { id: 'e2', source: 'b', target: 'v', mode: 'reference' }, { id: 'e3', source: 'c', target: 'v', mode: 'reference' }]
  const changes = [
    { op: 'put_edge', edge: { id: 'e1', source: 'a', target: 'v', mode: 'frames', slot: 'last' }, before_edge: edges[0] },
    { op: 'put_edge', edge: { id: 'e9', source: 'd', target: 'v', mode: 'reference' } },
    { op: 'reorder_edges', node_id: 'v', edge_ids: ['e9', 'e3', 'e2', 'e1', 'gone'], before_edge_ids: ['e1', 'e2', 'e3', 'e9'] },
  ]
  const want = [{ id: 'e9', source: 'd', target: 'v', mode: 'reference' }, edges[2], edges[1], { id: 'e1', source: 'a', target: 'v', mode: 'frames', slot: 'last' }]
  const board = { nodes: [], edges }
  assert.deepEqual(applyChanges(board, changes).edges, want)
  const none = { nodes: new Map(), edges: { added: new Set(), removed: new Set(), changed: new Set(), reordered: new Set() } }
  assert.deepEqual(layEvent(board, changes, none).edges.map(edgeOut), want)
  // The person's own unsent change of a link, and their own order, are kept over the event's.
  const kept = layEvent(board, changes, { ...none, edges: { ...none.edges, changed: new Set(['e1']), reordered: new Set(['v']) } }).edges
  assert.deepEqual(kept.map(edge => [edge.id, edge.slot]), [['e1', 'first'], ['e2', undefined], ['e3', undefined], ['e9', undefined]])
  // putEdge keeps what the page holds on an edge, and clears a mode the event took away.
  assert.deepEqual(putEdge([{ ...edges[0], selected: true }], { id: 'e1', source: 'a', target: 'v' }), [{ id: 'e1', source: 'a', target: 'v', mode: undefined, slot: undefined, selected: true }])
})
