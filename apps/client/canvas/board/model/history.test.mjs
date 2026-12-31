import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reorderEdges } from './edges.mjs'
import { HISTORY_BYTES, HISTORY_LIMIT, applyPatch, boardOf, canRedo, canUndo, diffBoard, emptyHistory, parseHistory, record, serializeHistory, step } from './history.mjs'
const node = (id, x = 0, y = 0, data = {}, extra = {}) => ({ id, type: 'media', position: { x, y }, data, ...extra })
const edge = (id, source, target) => ({ id, source, target })
const board = (nodes, edges = []) => ({ nodes, edges })
const ids = list => list.map(item => item.id).sort()

test('a change inside a node is not a step; moving, adding, removing and linking are', () => {
  const a = node('a', 0, 0, { title: 'one' }), b = node('b', 300, 0)
  assert.equal(diffBoard(board([a, b]), board([{ ...a, data: { title: 'renamed', note: 'x' } }, b])), null)
  const moved = diffBoard(board([a, b]), board([node('a', 40, 80, { title: 'one' }), b]))
  assert.equal(moved.kind, 'move'); assert.equal(moved.count, 1)
  assert.deepEqual(moved.undo, { move: [{ id: 'a', position: { x: 0, y: 0 } }] })
  assert.deepEqual(moved.redo, { move: [{ id: 'a', position: { x: 40, y: 80 } }] })
  // a resize is geometry too
  assert.equal(diffBoard(board([a]), board([{ ...a, width: 320, height: 200 }])).kind, 'move')
  const added = diffBoard(board([a]), board([a, b], [edge('e', 'a', 'b')]))
  assert.equal(added.kind, 'add')
  assert.deepEqual(added.undo, { remove: ['b'], removeEdges: ['e'] })
  const removed = diffBoard(board([a, b], [edge('e', 'a', 'b')]), board([a]))
  assert.equal(removed.kind, 'remove')
  assert.deepEqual(removed.undo, { add: [b], addEdges: [edge('e', 'a', 'b')] })
  assert.equal(diffBoard(board([a, b]), board([a, b], [edge('e', 'a', 'b')])).kind, 'link')
  assert.equal(diffBoard(board([a, b]), board([node('a', 9, 9)])).kind, 'edit')
})

test('undo and redo walk the stack and bring the board back exactly', () => {
  const start = board([node('a'), node('b', 300, 0)], [edge('e', 'a', 'b')])
  const afterMove = board([node('a', 50, 50), node('b', 300, 0)], start.edges)
  const afterDelete = board([node('a', 50, 50)])
  let history = record(emptyHistory(), diffBoard(start, afterMove), { id: 'h1', now: 1 })
  history = record(history, diffBoard(afterMove, afterDelete), { id: 'h2', now: 2 })
  assert.ok(canUndo(history) && !canRedo(history))

  const back1 = step(history, afterDelete, -1)
  assert.deepEqual(back1.board, afterMove)
  assert.deepEqual(ids(back1.added), ['b']); assert.deepEqual(back1.addedEdges, [edge('e', 'a', 'b')])
  const back2 = step(back1.history, back1.board, -1)
  assert.deepEqual(back2.board, start)
  assert.equal(step(back2.history, back2.board, -1), null)
  assert.ok(!canUndo(back2.history) && canRedo(back2.history))

  const forward1 = step(back2.history, back2.board, 1)
  assert.deepEqual(forward1.board, afterMove)
  const forward2 = step(forward1.history, forward1.board, 1)
  assert.deepEqual(forward2.board, afterDelete)
  assert.equal(step(forward2.history, forward2.board, 1), null)

  // a new step after an undo drops what could have been redone
  const branched = record(back1.history, diffBoard(afterMove, board([...afterMove.nodes, node('c')], afterMove.edges)), { id: 'h3', now: 3 })
  assert.deepEqual(branched.entries.map(entry => entry.id), ['h1', 'h3'])
  assert.ok(!canRedo(branched))
})

test('a node brought back by redo or undo comes back as it stood when it left', () => {
  const empty = board([])
  const created = board([node('g', 0, 0, {})])
  let history = record(emptyHistory(), diffBoard(empty, created), { id: 'h1' })
  // the node gained generations since it was created; that is not a step
  const grown = board([node('g', 0, 0, { generation_ids: ['t1'], title: '封面' })])
  assert.equal(diffBoard(created, grown), null)
  const undone = step(history, grown, -1)
  assert.deepEqual(undone.board.nodes, [])
  const redone = step(undone.history, undone.board, 1)
  assert.deepEqual(redone.board.nodes[0].data, { generation_ids: ['t1'], title: '封面' })
  history = redone.history
  assert.equal(history.cursor, 1)
})

test('a patch takes only what still applies on a board that has moved on', () => {
  const now = board([node('a'), node('c')], [edge('x', 'a', 'c')])
  const result = applyPatch(now, { remove: ['gone'], add: [node('a', 9, 9), node('b')], move: [{ id: 'missing', position: { x: 1, y: 1 } }, { id: 'c', position: { x: 5, y: 6 }, width: 300, height: 200 }], addEdges: [edge('e1', 'a', 'b'), edge('e2', 'b', 'nobody'), edge('dup', 'a', 'c')], removeEdges: ['none'] })
  assert.deepEqual(ids(result.board.nodes), ['a', 'b', 'c'])
  assert.deepEqual(result.board.nodes.find(item => item.id === 'a').position, { x: 0, y: 0 })
  assert.deepEqual(result.board.nodes.find(item => item.id === 'c'), { ...node('c', 5, 6), width: 300, height: 200 })
  assert.deepEqual(ids(result.added), ['b']); assert.deepEqual(result.removed, [])
  assert.deepEqual(ids(result.board.edges), ['e1', 'x'])
  // removing a node takes its edges along even when the patch does not name them
  const cut = applyPatch(now, { remove: ['c'] })
  assert.deepEqual(cut.board.edges, []); assert.deepEqual(cut.removedEdges, ['x'])
  // a move back to a stored size drops the size the node had
  const sized = applyPatch(board([{ ...node('a'), width: 300, height: 200 }]), { move: [{ id: 'a', position: { x: 0, y: 0 } }] })
  assert.deepEqual(sized.board.nodes[0], node('a'))
})

test('the stack keeps its last steps within its length and weight, and survives storage', () => {
  let history = emptyHistory(), last = board([])
  for (let index = 0; index < HISTORY_LIMIT + 10; index++) {
    const next = board([...last.nodes, node(`n${index}`, index * 10, 0)])
    history = record(history, diffBoard(last, next), { id: `h${index}`, now: index })
    last = next
  }
  assert.equal(history.entries.length, HISTORY_LIMIT)
  assert.equal(history.entries.at(-1).id, `h${HISTORY_LIMIT + 9}`)
  const stored = serializeHistory(history)
  assert.deepEqual(parseHistory(stored), history)
  // heavy steps push the oldest out
  const heavy = node('big', 0, 0, { draft: { segments: [{ text: 'x'.repeat(90 * 1024) }] } })
  let weighty = emptyHistory(), at = board([])
  for (let index = 0; index < 4; index++) { const next = board([...at.nodes, { ...heavy, id: `big${index}` }]); weighty = record(weighty, diffBoard(at, next), { id: `w${index}` }); at = next }
  assert.ok(serializeHistory(weighty).length <= HISTORY_BYTES)
  assert.equal(weighty.entries.at(-1).id, 'w3')
  assert.ok(weighty.entries.length < 4)
  // the weight is counted in bytes, as the server counts it: Chinese text is three bytes a character
  const chinese = node('zh', 0, 0, { draft: { segments: [{ text: '画'.repeat(30 * 1024) }] } })
  let wide = emptyHistory(), on = board([])
  for (let index = 0; index < 4; index++) { const next = board([...on.nodes, { ...chinese, id: `zh${index}` }]); wide = record(wide, diffBoard(on, next), { id: `z${index}` }); on = next }
  assert.ok(new TextEncoder().encode(serializeHistory(wide)).length <= HISTORY_BYTES)
  assert.equal(wide.entries.at(-1).id, 'z3')
  assert.ok(wide.entries.length < 4)
  // unreadable or foreign text is an empty stack
  for (const bad of ['', 'not json', '[]', '{"v":2,"entries":[]}', '{"v":1,"cursor":1,"entries":[{"id":"x"}]}']) assert.deepEqual(parseHistory(bad), emptyHistory())
  assert.deepEqual(boardOf('{"nodes":[{"id":"a"}],"edges":[]}'), { nodes: [{ id: 'a' }], edges: [] })
})

test('a generation node\'s inputs are history; its words, name and records are not', () => {
  const draft = { model: 'llm', segments: ['写一段'] }
  const text = node('t', 0, 0, { asset: { kind: 'text', id: 'x1' }, draft }, { type: 'text' })
  const typed = { ...text, data: { ...text.data, draft: { ...draft, segments: ['写一首诗'] } } }
  const step1 = diffBoard(board([text]), board([typed]))
  assert.equal(step1.kind, 'input'); assert.equal(step1.count, 1)
  assert.deepEqual(step1.undo, { inputs: [{ id: 't', draft }] })
  assert.deepEqual(step1.redo, { inputs: [{ id: 't', draft: typed.data.draft }] })
  // A generation run, a new name or new words change no input.
  assert.equal(diffBoard(board([typed]), board([{ ...typed, data: { ...typed.data, generation_ids: ['g1'], title: 'x', text: 'y' } }])), null)
  // A media node has no inputs.
  assert.equal(diffBoard(board([node('m')]), board([node('m', 0, 0, { draft })])), null)
  // Undo puts the old draft back on the node as it stands now, keeping the records it ran meanwhile.
  const ran = { ...typed, data: { ...typed.data, generation_ids: ['g1'] } }
  const back = applyPatch(board([ran]), step1.undo)
  assert.deepEqual(back.board.nodes[0].data, { asset: { kind: 'text', id: 'x1' }, draft, generation_ids: ['g1'] })
  assert.deepEqual(back.inputs, [{ id: 't', draft }])
  // A first draft undone leaves the node with none.
  const bare = { ...ran, data: { asset: ran.data.asset } }
  const first = diffBoard(board([bare]), board([ran]))
  assert.equal('draft' in applyPatch(board([ran]), first.undo).board.nodes[0].data, false)
  // Mixed with a move it is one edit of one node.
  const both = diffBoard(board([text]), board([{ ...typed, position: { x: 5, y: 5 } }]))
  assert.equal(both.kind, 'edit'); assert.equal(both.count, 1)
})

test('a text node stores its material, its draft and its records, never its words', async () => {
  const { nodeOut } = await import('./nodes.mjs')
  const out = nodeOut({ id: 't', type: 'text', position: { x: 0, y: 0 }, data: { asset: { kind: 'text', id: 'x1' }, title: 'n', text: 'words', generation_ids: ['g1'], tasks: [{}], selected: 'f', draft: { model: 'llm', segments: ['写', { ref: 'a', name: 'A' }] } } })
  assert.deepEqual(out.data, { asset: { kind: 'text', id: 'x1' }, generation_ids: ['g1'], draft: { model: 'llm', segments: [{ text: '写' }, { node_id: 'a' }] } })
})

test('undoing a replaced reference puts it back in its place, and redo the one that took it', () => {
  const nodes = ['a', 'b', 'c', 'd', 'g'].map((id, at) => ({ id, type: id === 'g' ? 'generate' : 'media', position: { x: at, y: 0 }, data: {} }))
  const line = (id, source) => ({ id, source, target: 'g' })
  const before = { nodes, edges: [line('e1', 'a'), line('e2', 'b'), line('e3', 'c')] }
  const after = { nodes, edges: [line('e4', 'd'), line('e2', 'b'), line('e3', 'c')] }
  const order = board => board.edges.map(edge => edge.source).join('')
  const back = step(record(emptyHistory(), diffBoard(before, after)), after, -1)
  assert.equal(order(back.board), 'abc')
  assert.equal(order(step(back.history, back.board, 1).board), 'dbc')
  // A link only added at the end names no order.
  assert.equal(diffBoard({ nodes, edges: before.edges.slice(0, 2) }, before).undo.orders, undefined)
})

test('a deleted workflow parameter is one step with the references it took along', () => {
  const form = { params: [{ key: 'p1', kind: 'param', title: '比例', param: 'aspect_ratio', values: [] }], order: [] }
  const at = { position: { x: 0, y: 0 } }
  const was = { nodes: [{ id: 'g', type: 'group', ...at, data: { title: '组', form } }, { id: 'a', type: 'generate', ...at, data: { bind: { aspect_ratio: 'p1' }, draft: { segments: [{ text: '{{v1}}' }] } } }], edges: [] }
  const now = { nodes: [{ ...was.nodes[0], data: { title: '组', form: { params: [], order: [] } } }, { ...was.nodes[1], data: { draft: was.nodes[1].data.draft } }], edges: [] }
  const entry = diffBoard(was, now)
  assert.deepEqual([entry.kind, entry.count], ['input', 2])
  assert.deepEqual(entry.undo, { inputs: [{ id: 'g', form }, { id: 'a', bind: { aspect_ratio: 'p1' } }] })
  assert.deepEqual(applyPatch(now, entry.undo).board, was)
  assert.deepEqual(applyPatch(was, entry.redo).board, now)
  // A step recorded before bindings were history says nothing of them: they stay.
  assert.deepEqual(applyPatch(was, { inputs: [{ id: 'a', draft: { segments: [] } }] }).board.nodes[1].data.bind, { aspect_ratio: 'p1' })
})

test('undo takes back only the person\'s own move: a node someone else moved since stays where they put it', async () => {
  const { diffBoard, record, step, emptyHistory } = await import('./history.mjs')
  const at = (id, x) => ({ id, type: 'text', position: { x, y: 0 }, data: {} })
  const entry = diffBoard({ nodes: [at('a', 0), at('b', 0)], edges: [] }, { nodes: [at('a', 100), at('b', 100)], edges: [] })
  const history = record(emptyHistory(), entry)
  // An agent moved b afterwards.
  const result = step(history, { nodes: [at('a', 100), at('b', 300)], edges: [] }, -1)
  assert.deepEqual(result.board.nodes.map(node => node.position.x), [0, 300])
})
const swapFrames = edges => edges.map(edge => edge.slot ? { ...edge, slot: edge.slot === 'first' ? 'last' : 'first' } : edge)

test('undo takes back a frame swap and a new order of references', () => {
  const nodes = ['a', 'b', 'v'].map(id => ({ id, type: 'media', position: { x: 0, y: 0 }, data: {} }))
  const before = { nodes, edges: [{ id: 'e1', source: 'a', target: 'v', mode: 'frames', slot: 'first' }, { id: 'e2', source: 'b', target: 'v', mode: 'frames', slot: 'last' }, { id: 'e3', source: 'a', target: 'v', mode: 'reference' }, { id: 'e4', source: 'b', target: 'v', mode: 'reference' }] }
  const after = { nodes, edges: reorderEdges(swapFrames(before.edges), ['e4', 'e3']) }
  const step = diffBoard(before, after)
  assert.deepEqual([step.kind, step.count], ['link', 3])
  assert.deepEqual(step.undo, { setEdges: [before.edges[0], before.edges[1]], orders: [{ node: 'v', ids: ['e1', 'e2', 'e3', 'e4'] }] })
  const undone = applyPatch(after, step.undo)
  assert.deepEqual(undone.board, before)
  assert.deepEqual([undone.changedEdges.map(edge => edge.id), undone.orders.length], [['e1', 'e2'], 1])
  assert.deepEqual(applyPatch(before, step.redo).board, after)
  assert.equal(diffBoard(before, before), null)
  // A link cut and brought back keeps its mode and frame; the same picture's link in the other mode is no repeat.
  const cut = diffBoard(before, { nodes, edges: before.edges.filter(edge => edge.id !== 'e1') })
  assert.deepEqual(applyPatch({ nodes, edges: before.edges.filter(edge => edge.id !== 'e1') }, cut.undo).addedEdges, [before.edges[0]])
})
