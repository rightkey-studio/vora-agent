import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PORT_PULL, TIDY_GAPS, boardTidyLayout, canConnect, clearShift, connectMany, duplicateNodes, estimatedHeight, flowLayout, freeRow, freeSpot, groupTidyLayout, keepLayout, magneticOffset, nodeBoundary, portSide, separate, spotChanges, tidyLayout } from './graph.mjs'

test('edges attach to the middle of the node body, preferring measured absolute geometry', () => {
  const node = { position: { x: 0, y: 0 }, internals: { positionAbsolute: { x: 100, y: 40 } }, measured: { width: 240, height: 320 } }
  assert.deepEqual(nodeBoundary(node, 'left'), { x: 100, y: 200 })
  assert.deepEqual(nodeBoundary(node, 'right'), { x: 340, y: 200 })
  // Before measurement, stored size then the fallback width are used.
  assert.deepEqual(nodeBoundary({ position: { x: 10, y: 10 }, width: 300, height: 100 }, 'right'), { x: 310, y: 60 })
  assert.deepEqual(nodeBoundary({ position: { x: 0, y: 0 } }, 'right', 200), { x: 200, y: 100 })
})

test('the magnetic pull follows the pointer at 60% and never exceeds the cap', () => {
  assert.deepEqual(magneticOffset(0, 0), { x: 0, y: 0 })
  assert.deepEqual(magneticOffset(10, 0), { x: 6, y: 0 })
  const far = magneticOffset(30, 40)
  assert.ok(Math.abs(Math.hypot(far.x, far.y) - PORT_PULL) < 1e-9)
  assert.ok(far.x > 0 && far.y > 0)
})

test('connections reject self links, duplicates and cycles', () => {
  const edges = [{ source: 'a', target: 'b' }, { source: 'b', target: 'c' }]
  assert.equal(canConnect({ source: 'a', target: 'a' }, edges), false)
  assert.equal(canConnect({ source: 'a', target: 'b' }, edges), false)
  assert.equal(canConnect({ source: 'c', target: 'a' }, edges), false)
  assert.equal(canConnect({ source: 'a', target: 'c' }, edges), true)
  assert.equal(canConnect({ source: 'd', target: 'a' }, edges), true)
  assert.equal(canConnect({ source: '', target: 'a' }, edges), false)
})

test('duplicates copy inner edges, get new ids and never carry a running task', () => {
  const nodes = [
    { id: 'a', type: 'media', position: { x: 0, y: 0 }, data: { title: 'A', asset: { kind: 'upload', id: 'x' } } },
    { id: 'g', type: 'generate', position: { x: 300, y: 0 }, data: { title: 'G', generation_ids: ['task-1', 'task-2'], draft: { segments: ['hi'] } } },
    { id: 'z', type: 'text', position: { x: 600, y: 0 }, data: { text: 'left out' } },
  ]
  const edges = [{ id: 'e1', source: 'a', target: 'g' }, { id: 'e2', source: 'g', target: 'z' }]
  const copy = duplicateNodes(nodes, edges, ['a', 'g'])
  assert.equal(copy.nodes.length, 2)
  assert.equal(copy.edges.length, 1)
  const [media, gen] = copy.nodes
  assert.notEqual(media.id, 'a')
  assert.deepEqual(media.position, { x: 40, y: 40 })
  assert.equal(media.selected, true)
  assert.equal(gen.data.generation_ids, undefined)
  assert.deepEqual(gen.data.draft, { segments: ['hi'] })
  assert.deepEqual(copy.edges[0], { id: copy.edges[0].id, source: media.id, target: gen.id, selected: false })
  // The source graph is untouched.
  assert.deepEqual(nodes[1].data.generation_ids, ['task-1', 'task-2'])
})

test('a copy names the copies, not the originals, wherever it holds node ids', () => {
  const at = { x: 0, y: 0 }
  const nodes = [
    { id: 'grp', type: 'group', position: at, data: { title: 'A', form: { params: [{ key: 'v1', kind: 'variable', title: 'v' }], order: ['a', 'v1', 'far'], app: { a: { state: 'required' }, v1: { state: 'locked' } } } } },
    { id: 'a', type: 'media', parentId: 'grp', position: at, data: { asset: { kind: 'upload', id: 'x' } } },
    { id: 'c', type: 'media', parentId: 'grp', position: at, data: { asset: { kind: 'upload', id: 'y' }, origin: { node: 'a', op: 'crop' } } },
    { id: 'gen', type: 'generate', parentId: 'grp', position: at, data: { draft: { segments: ['图1（', { ref: 'a', name: '底图' }, '）', { ref: 'far' }, { slot: '词', hint: '词' }], mode_segments: { reference: [{ ref: 'c' }, 'x'] } } } },
    { id: 'far', type: 'media', position: at, data: {} },
  ]
  const before = structuredClone(nodes)
  const copy = duplicateNodes(nodes, [{ id: 'e1', source: 'a', target: 'gen' }, { id: 'e2', source: 'far', target: 'gen' }], ['grp'])
  const [group, a, c, gen] = copy.nodes
  // Every reference to a copied node reads the copy its line comes from; one left out keeps its name.
  assert.equal(copy.edges[0].source, a.id)
  assert.deepEqual(gen.data.draft.segments, ['图1（', { ref: a.id, name: '底图' }, '）', { ref: 'far' }, { slot: '词', hint: '词' }])
  assert.deepEqual(gen.data.draft.mode_segments, { reference: [{ ref: c.id }, 'x'] })
  assert.deepEqual(group.data.form.order, [a.id, 'v1', 'far'])
  assert.deepEqual(group.data.form.app, { [a.id]: { state: 'required' }, v1: { state: 'locked' } })
  assert.deepEqual(c.data.origin, { node: a.id, op: 'crop' })
  assert.deepEqual(nodes, before)
})

test('the selection handle links every source it can into one target, skipping repeats and cycles', () => {
  const edges = [{ source: 'a', target: 't' }, { source: 't', target: 'c' }]
  // a already links to t; c sits downstream of t, so c → t would close a loop; t is the target itself.
  assert.deepEqual(connectMany(['a', 'b', 'c', 't', 'd'], 't', edges), [{ source: 'b', target: 't' }, { source: 'd', target: 't' }])
  assert.deepEqual(connectMany(['a'], 't', edges), [])
})

test('nodes linked into one target: in order, a replaced line keeps its place and slot, what is refused is left out', async () => {
  const { canConnect, linkSources } = await import('./graph.mjs')
  const admit = (source, edges, slot) => canConnect({ source: source.id, target: 't' }, edges) ? slot ? { mode: 'frames', slot } : {} : { refusal: 'loop' }
  const edges = [{ id: 'e1', source: 'a', target: 't', slot: 'last' }, { id: 'e2', source: 't', target: 'down' }]
  const of = ids => ids.map(id => ({ id }))
  // a repeat and a loop are refused, the rest go in, in order
  const many = linkSources('t', of(['b', 'a', 'down', 'c', 't']), edges, { admit })
  assert.deepEqual(many.added.map(edge => edge.source), ['b', 'c'])
  assert.deepEqual([...many.linked], ['b', 'c'])
  assert.equal(many.reason.refusal, 'loop')
  assert.equal(many.swapped, null)
  const swap = linkSources('t', of(['b', 'c']), edges, { replace: 'e1', admit })
  assert.deepEqual([swap.swapped.source, swap.swapped.slot, swap.added.map(edge => edge.source)], ['b', 'last', ['c']])
  // refused, the old line stays
  assert.equal(linkSources('t', of(['down']), edges, { replace: 'e1', admit }).swapped, null)
  // a frame's slot is for the first one alone
  assert.deepEqual(linkSources('t', of(['b', 'c']), [], { slot: 'first', admit }).added.map(edge => edge.slot), ['first', undefined])
})

// Two references added one after another to the same generation node must not land on one spot.
test('a node added beside an anchor moves below the ones already there instead of covering them', () => {
  const anchor = { id: 'g', position: { x: 600, y: 100 }, measured: { width: 240, height: 200 } }
  const origin = { x: 600 - 240 - 80, y: 100 }
  const row = { width: 240, height: 240, away: -1 }
  const first = freeRow(origin, 0, [anchor], row)
  assert.deepEqual(first, { x: 280, y: 100 })
  const placed = [anchor, { id: 'r1', position: first, measured: { width: 240, height: 360 } }]
  const second = freeRow(origin, 0, placed, row)
  assert.equal(second.x, 280)
  assert.equal(second.y, 100 + 360 + 24)
  const third = freeRow(origin, 0, [...placed, { id: 'r2', position: second, measured: { width: 240, height: 240 } }], row)
  assert.equal(third.x, 280)
  assert.equal(third.y, second.y + 240 + 24)
  // a node elsewhere on the board does not push the row
  assert.deepEqual(freeRow(origin, 0, [{ id: 'far', position: { x: 2000, y: 100 }, measured: { width: 240, height: 240 } }], row), origin)
})

// from an image's toolbar, the new node beside it must not run down a crowded column to the
// end of the board; it takes the nearest free spot on the anchor's side.
test('a node beside an anchor takes the nearest free spot when the column below is crowded', () => {
  const anchor = { id: 'a', position: { x: 0, y: 0 }, measured: { width: 320, height: 200 } }
  const origin = { x: 400, y: 0 }
  const taken = { id: 't', position: origin, measured: { width: 320, height: 200 } }
  // a long column of nodes under the spot beside the anchor
  const column = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, position: { x: 400, y: 260 + i * 240 }, measured: { width: 320, height: 200 } }))
  const nodes = [anchor, taken, ...column]
  const spot = freeRow(origin, 0, nodes, { height: 200, away: 1 })
  const overlaps = n => !(n.position.x >= spot.x + 320 || n.position.x + n.measured.width <= spot.x || n.position.y >= spot.y + 200 || n.position.y + n.measured.height <= spot.y)
  assert.ok(!nodes.some(overlaps), 'covers nothing')
  assert.ok(spot.x >= origin.x, 'stays on the anchor\'s output side')
  assert.ok(Math.hypot(spot.x - origin.x, spot.y - origin.y) < 600, `stays near the anchor, got ${JSON.stringify(spot)}`)
})

// B-008: a portrait image is taller than it is wide; a node standing below the row's square estimate
// but inside the image's real height must push the row down.
test('a portrait image beside an anchor is estimated by its aspect ratio and does not overlap the node below', () => {
  const origin = { x: 280, y: 100 }
  const below = { id: 'b', position: { x: 280, y: 100 + 320 + 40 }, measured: { width: 320, height: 200 } }
  const portrait = { type: 'media', data: { width: 1024, height: 1536 } }
  const height = estimatedHeight(portrait)
  assert.equal(height, 480)
  const spot = freeRow(origin, 0, [below], { height })
  assert.ok(spot.y + height <= below.position.y || spot.y >= below.position.y + 200, `row at ${spot.y} overlaps the node at ${below.position.y}`)
  // a square estimate still fits above it
  assert.deepEqual(freeRow(origin, 0, [below], { height: estimatedHeight({ type: 'generate', data: {} }) }), origin)
  assert.equal(estimatedHeight({ type: 'media', data: {} }), 427)
})

// B-011 / Q-09: nodes created at the viewport centre move to the nearest free spot instead of covering
// what already stands there.
test('a node created at the viewport centre lands on the nearest free spot, never on an existing node', () => {
  const origin = { x: 0, y: 0 }
  const size = { width: 240, height: 240 }
  assert.deepEqual(freeSpot(origin, size, []), origin)
  const there = { id: 'a', position: { x: 0, y: 0 }, measured: { width: 240, height: 300 } }
  const first = freeSpot(origin, size, [there])
  const overlaps = (p, n) => !(n.position.x >= p.x + size.width || n.position.x + n.measured.width <= p.x || n.position.y >= p.y + size.height || n.position.y + n.measured.height <= p.y)
  assert.ok(!overlaps(first, there))
  const second = freeSpot(origin, size, [there, { id: 'b', position: first, measured: { width: 240, height: 240 } }])
  assert.ok(!overlaps(second, there))
  assert.ok(!overlaps(second, { position: first, measured: { width: 240, height: 240 } }))
  assert.ok(Math.hypot(second.x, second.y) < 1000, 'stays near the centre')
})

// a node made beside a grouped node (its + handle or toolbar) lands beside it on the board and
// joins its group; a grouped node's position is relative to the frame, so it used to land far away.
test('a node beside a grouped anchor lands next to it and joins its group', async () => {
  const { besideAnchor, intoGroup } = await import('./groups.mjs')
  const group = { id: 'g', type: 'group', position: { x: 5000, y: 3000 }, width: 700, height: 300, measured: { width: 700, height: 300 } }
  const a = { id: 'a', parentId: 'g', position: { x: 32, y: 32 }, measured: { width: 240, height: 240 } }
  const b = { id: 'b', parentId: 'g', position: { x: 380, y: 32 }, measured: { width: 240, height: 240 } }
  const other = { id: 'o', position: { x: 400, y: 32 }, measured: { width: 240, height: 240 } }
  const { at, home, obstacles } = besideAnchor([group, a, b, other], 'b')
  assert.deepEqual(at, { x: 5380, y: 3032 })
  assert.equal(home.id, 'g')
  const spot = freeRow({ x: at.x + 240 + 80, y: at.y }, 0, obstacles, { width: 240, height: 240, away: 1 })
  assert.deepEqual(spot, { x: 5700, y: 3032 })
  assert.deepEqual(intoGroup(spot, home), { parentId: 'g', position: { x: 700, y: 32 } })
  // an ungrouped anchor joins nothing
  assert.equal(besideAnchor([group, a, other], 'o').home, null)
})
const node = (id, x, y, w = 240, h = 240, extra = {}) => ({ id, position: { x, y }, measured: { width: w, height: h }, ...extra })
const edge = (source, target) => ({ id: `${source}-${target}`, source, target })
const boxes = (nodes, spots) => nodes.map(item => ({ id: item.id, ...(spots.get(item.id) || item.position), w: item.measured.width, h: item.measured.height }))
const overlaps = list => list.flatMap((a, i) => list.slice(i + 1).filter(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).map(b => `${a.id}/${b.id}`))

test('tidying puts linked nodes in columns left to right along their links', () => {
  // two references feed a generation node, whose result feeds another; they stand scattered and overlapping
  const nodes = [node('gen2', 0, 0), node('ref1', 30, 20, 240, 320), node('gen1', 900, 900), node('ref2', 10, 500, 240, 180)]
  const edges = [edge('ref1', 'gen1'), edge('ref2', 'gen1'), edge('gen1', 'gen2')]
  const spots = tidyLayout(nodes, edges)
  assert.equal(spots.size, 4)
  assert.equal(spots.get('ref1').x, spots.get('ref2').x)
  assert.ok(spots.get('gen1').x >= spots.get('ref1').x + 240 + 80)
  assert.ok(spots.get('gen2').x >= spots.get('gen1').x + 240 + 80)
  // the references keep their top-to-bottom order and leave room for a caption between them
  assert.ok(spots.get('ref2').y >= spots.get('ref1').y + 320 + 26)
  assert.deepEqual(overlaps(boxes(nodes, spots)), [])
  // the layout starts at the top-left corner of the area the nodes covered
  assert.equal(Math.min(...[...spots.values()].map(spot => spot.x)), 0)
  assert.equal(Math.min(...[...spots.values()].map(spot => spot.y)), 0)
})

test('tidying lays unlinked nodes out as a grid in reading order, clear of the linked groups', () => {
  const loose = Array.from({ length: 9 }, (_, index) => node(`u${index}`, 100 + index * 15, 100 + index * 15, 240, index % 2 ? 320 : 240))
  const nodes = [...loose, node('a', 50, 2000), node('b', 60, 2010)]
  const spots = tidyLayout(nodes, [edge('a', 'b')])
  assert.deepEqual(overlaps(boxes(nodes, spots)), [])
  // more than one row, and the first row reads in the order the nodes stood
  const rows = new Set(loose.map(item => spots.get(item.id).y))
  assert.ok(rows.size > 1 && rows.size < 9, `rows: ${rows.size}`)
  assert.ok(spots.get('u0').x < spots.get('u1').x && spots.get('u0').y === spots.get('u1').y)
  assert.equal(spots.get('a').y, spots.get('b').y)
})

test('tidying ignores links that leave the given nodes, and leaves a lone node where it is', () => {
  assert.equal(tidyLayout([node('a', 5, 5)], []).size, 0)
  const spots = tidyLayout([node('a', 500, 40), node('b', 0, 0)], [edge('a', 'outside'), edge('outside', 'b')])
  // no link between them: both are loose, in reading order from the corner
  assert.deepEqual(spots.get('b'), { x: 0, y: 0 })
  assert.deepEqual(spots.get('a'), { x: 280, y: 0 })
})

test('a generation node is named by its owner only; unnamed it reads 未命名', async () => {
  const { generationNodeName } = await import('./nodes.mjs')
  // the prompt no longer names the node: unnamed is empty, the caption shows 未命名
  assert.equal(generationNodeName(undefined), '')
  assert.equal(generationNodeName(' 封面主图 '), '封面主图')
  // the fixed captions older nodes stored are not names
  assert.equal(generationNodeName('AI Image'), '')
  assert.equal(generationNodeName('图片生成'), '')
})

test('tidying a group lays out only what it holds and fits the frame to the result', () => {
  const frame = { id: 'g', type: 'group', position: { x: 1000, y: 500 }, width: 1400, height: 1200 }
  const nodes = [frame, node('a', 700, 40, 240, 240, { parentId: 'g' }), node('b', 60, 900, 240, 320, { parentId: 'g' }), node('c', 400, 400, 240, 240, { parentId: 'g' }), node('out', 0, 0)]
  const spots = groupTidyLayout(nodes, [edge('b', 'c')], 'g')
  assert.equal(spots.has('out'), false)
  assert.deepEqual(spots.get('g').position, frame.position)
  const members = ['a', 'b', 'c'].map(id => nodes.find(item => item.id === id))
  const laid = boxes(members, new Map(members.map(item => [item.id, spots.get(item.id).position])))
  assert.deepEqual(overlaps(laid), [])
  // the layout starts GROUP_PAD inside the frame, which keeps GROUP_PAD to spare around it and shrinks
  assert.equal(Math.min(...laid.map(box => box.x)), 32)
  assert.equal(Math.min(...laid.map(box => box.y)), 32)
  assert.equal(spots.get('g').width, Math.max(...laid.map(box => box.x + box.w)) + 32)
  assert.equal(spots.get('g').height, Math.max(...laid.map(box => box.y + box.h)) + 32)
  assert.ok(spots.get('g').width < frame.width && spots.get('g').height < frame.height)
  assert.ok(spots.get('c').position.x > spots.get('b').position.x)
})

test('tidying a group with one node puts it in the corner; an empty group gives nothing', () => {
  const frame = { id: 'g', type: 'group', position: { x: 0, y: 0 }, width: 900, height: 900 }
  const spots = groupTidyLayout([frame, node('a', 300, 300, 100, 100, { parentId: 'g' })], [], 'g')
  assert.deepEqual(spots.get('a').position, { x: 32, y: 32 })
  assert.deepEqual([spots.get('g').width, spots.get('g').height], [240, 164])
  assert.equal(groupTidyLayout([frame], [], 'g').size, 0)
})
// Where every node ends up on the board after a board tidy: group members by their frame's new spot.
function placed(nodes, spots) {
  const at = id => { const node = nodes.find(item => item.id === id), spot = spots.get(id); return { node, position: spot?.position || node.position, width: spot?.width ?? node.width, height: spot?.height ?? node.height } }
  return nodes.map(node => {
    const own = at(node.id), parent = node.parentId && at(node.parentId)
    const x = own.position.x + (parent ? parent.position.x : 0), y = own.position.y + (parent ? parent.position.y : 0)
    const w = node.type === 'group' ? own.width : node.measured.width, h = node.type === 'group' ? own.height : node.measured.height
    return { id: node.id, x, y, w, h, parentId: node.parentId, group: node.type === 'group' }
  })
}

test('tidying the board also tidies inside groups and fits each frame, so nothing overlaps', () => {
  // the reported board: three 16:9 pictures stacked over one another in a frame too small for them, and a
  // picture outside the group lying over the frame's lower edge
  const frame = { id: 'g', type: 'group', position: { x: 40, y: 40 }, width: 640, height: 400 }
  const nodes = [frame,
    node('a', 40, 30, 428, 241, { parentId: 'g' }), node('b', 40, 207, 428, 241, { parentId: 'g' }), node('c', 40, 384, 428, 241, { parentId: 'g' }),
    node('out', 0, 1000, 400, 225)]
  const spots = boardTidyLayout(nodes, [])
  const boxes = placed(nodes, spots)
  const members = boxes.filter(box => box.parentId === 'g'), group = boxes.find(box => box.id === 'g'), out = boxes.find(box => box.id === 'out')
  assert.deepEqual(overlaps(members), [])
  for (const box of members) assert.ok(box.x >= group.x && box.y >= group.y && box.x + box.w <= group.x + group.w && box.y + box.h <= group.y + group.h, `${box.id} inside the frame`)
  assert.deepEqual(overlaps([group, out]), [])
  // a frame that already holds its tidy members in place is left alone the next time
  const again = nodes.map(item => {
    const spot = spots.get(item.id)
    return spot ? { ...item, position: spot.position, ...(spot.width ? { width: spot.width, height: spot.height } : {}) } : item
  })
  assert.equal([...boardTidyLayout(again, [])].filter(([id, spot]) => spotChanges(again.find(item => item.id === id), spot)).length, 0)
})

test('a link from inside a group counts as the group\'s own when the board is tidied', () => {
  const frame = { id: 'g', type: 'group', position: { x: 2000, y: 0 }, width: 400, height: 400 }
  const nodes = [frame, node('ref', 32, 32, 240, 240, { parentId: 'g' }), node('gen', 0, 0)]
  const boxes = placed(nodes, boardTidyLayout(nodes, [edge('ref', 'gen')]))
  const group = boxes.find(box => box.id === 'g'), gen = boxes.find(box => box.id === 'gen')
  assert.ok(gen.x >= group.x + group.w, 'what the group feeds stands to its right')
})

test('tidying a selection moves it as one block clear of the nodes left as they are', () => {
  const nodes = [node('a', 0, 0), node('b', 100, 60), node('stay', 120, 300, 300, 300)]
  const spots = boardTidyLayout(nodes, [], { scope: new Set(['a', 'b']) })
  assert.equal(spots.has('stay'), false)
  const boxes = placed(nodes, spots)
  assert.deepEqual(overlaps(boxes), [])
  const stay = boxes.find(box => box.id === 'stay')
  for (const box of boxes.filter(item => item.id !== 'stay')) {
    assert.ok(box.x + box.w + 40 <= stay.x || stay.x + stay.w + 40 <= box.x || box.y + box.h + 40 <= stay.y || stay.y + stay.h + 40 <= box.y, `${box.id} keeps the gap`)
  }
})

test('clearing a block takes the shortest step, and none when it is already clear', () => {
  assert.deepEqual(clearShift([{ x: 0, y: 0, w: 100, h: 100 }], [{ x: 300, y: 0, w: 100, h: 100 }]), { dx: 0, dy: 0 })
  assert.deepEqual(clearShift([{ x: 0, y: 0, w: 100, h: 100 }], [{ x: 90, y: 0, w: 1000, h: 100 }]), { dx: -50, dy: 0 })
})

test('a tidy spot changes a node when it moves it or resizes its frame', () => {
  const frame = { id: 'g', type: 'group', position: { x: 0, y: 0 }, width: 300, height: 200 }
  assert.equal(spotChanges(frame, { position: { x: 0.4, y: 0 }, width: 300, height: 200 }), false)
  assert.equal(spotChanges(frame, { position: { x: 0, y: 0 }, width: 300, height: 260 }), true)
  assert.equal(spotChanges(node('a', 0, 0), { position: { x: 12, y: 0 } }), true)
})

test('keeping the layout pushes overlaps apart, lines up rows and runs, and leaves the rest', () => {
  const nodes = [node('a', 0, 0), node('b', 100, 20), node('c', 2000, 0), node('d', 2000, 600), node('e', 0, 2000)]
  const spots = boardTidyLayout(nodes, [edge('c', 'd')], { mode: 'keep' })
  const moved = [...spots].filter(([id, spot]) => spotChanges(nodes.find(item => item.id === id), spot)).map(([id]) => id).sort()
  assert.deepEqual(moved, ['b', 'd'])
  // b goes right of a, the shorter way, the gap past it, then onto a's row
  assert.deepEqual(spots.get('b').position, { x: 240 + 40, y: 0 })
  // the linked pair reads left to right from where the run stood
  assert.deepEqual(spots.get('d').position, { x: 2000 + 240 + 80, y: 0 })
  assert.deepEqual(overlaps(placed(nodes, spots)), [])
  // tidy once more: nothing left to do
  const again = nodes.map(item => ({ ...item, position: spots.get(item.id).position }))
  assert.equal([...boardTidyLayout(again, [edge('c', 'd')], { mode: 'keep' })].filter(([id, spot]) => spotChanges(again.find(item => item.id === id), spot)).length, 0)
})

test('keeping the layout lines up near tops and lefts and evens out near gaps', () => {
  const nodes = [node('a', 0, 0), node('b', 300, 50), node('c', 10, 400)]
  const spots = boardTidyLayout(nodes, [], { mode: 'keep' })
  assert.equal(spots.get('b').position.y, 0)
  assert.equal(spots.get('b').position.x, 240 + 40)
  assert.equal(spots.get('c').position.x, 0)
  // far apart stays far apart
  const wide = boardTidyLayout([node('a', 0, 0), node('b', 900, 0)], [], { mode: 'keep' })
  assert.equal(wide.get('b').position.x, 900)
})

test('a pushed node moves the next one along, and nodes left out of a selection never move', () => {
  const list = separate([{ id: 'a', x: 0, y: 0, w: 100, h: 100 }, { id: 'b', x: 50, y: 0, w: 100, h: 100 }, { id: 'c', x: 160, y: 0, w: 100, h: 100 }], { gap: 20 })
  assert.deepEqual(list.map(item => item.x), [0, 120, 240])
  const fixed = [{ x: 0, y: 0, w: 100, h: 100 }]
  assert.deepEqual(separate([{ id: 'n', x: 10, y: 90, w: 100, h: 100 }], { gap: 20, fixed }).map(item => [item.x, item.y]), [[10, 120]])
})

test('keeping the layout inside a group fits the frame where its members are, moving them only to tidy them', () => {
  const frame = { id: 'g', type: 'group', position: { x: 100, y: 100 }, width: 900, height: 900 }
  const nodes = [frame, node('a', 200, 200, 240, 240, { parentId: 'g' }), node('b', 500, 200, 240, 240, { parentId: 'g' })]
  const spots = groupTidyLayout(nodes, [], 'g', { mode: 'keep' })
  // b's gap of 60 evens out to 40; the frame moves to where they are and fits them
  assert.deepEqual(spots.get('g'), { position: { x: 100 + 200 - 32, y: 100 + 200 - 32 }, width: 32 + 520 + 32, height: 32 + 240 + 32 })
  // on screen: frame corner + position inside; a has not moved
  assert.deepEqual([spots.get('a').position.x + spots.get('g').position.x, spots.get('a').position.y + spots.get('g').position.y], [300, 300])
  assert.deepEqual([spots.get('b').position.x + spots.get('g').position.x], [580])
})

test('with groups left as they are, the board moves a group as one block and leaves its inside alone', () => {
  const frame = { id: 'g', type: 'group', position: { x: 0, y: 0 }, width: 300, height: 300, measured: { width: 300, height: 300 } }
  const nodes = [frame, node('a', 32, 32, 240, 240, { parentId: 'g' }), node('b', 40, 40, 240, 240, { parentId: 'g' }), node('out', 100, 100)]
  const spots = boardTidyLayout(nodes, [], { groups: false })
  assert.equal(spots.has('a') || spots.has('b'), false)
  assert.equal(spots.get('g').width, undefined)
  assert.deepEqual(overlaps(placed(nodes, spots).filter(box => !box.parentId)), [])
})

test('the spacing setting widens or narrows the gaps tidying leaves', () => {
  const nodes = [node('a', 0, 0), node('b', 10, 10)]
  const step = gaps => { const spots = boardTidyLayout(nodes, [edge('a', 'b')], { gaps }); return spots.get('b').position.x - spots.get('a').position.x - 240 }
  assert.equal(step(TIDY_GAPS.tight), TIDY_GAPS.tight.columnGap)
  assert.equal(step(TIDY_GAPS.normal), TIDY_GAPS.normal.columnGap)
  assert.equal(step(TIDY_GAPS.loose), TIDY_GAPS.loose.columnGap)
  assert.ok(TIDY_GAPS.tight.rowGap >= 44)
})

test('with the flow running down, a run of linked nodes reads top to bottom', () => {
  const nodes = [node('a', 0, 0), node('b', 500, 0), node('c', 900, 300)]
  const spots = flowLayout(nodes, [edge('a', 'b'), edge('b', 'c')], { flow: 'down' })
  assert.equal(spots.get('a').x, spots.get('b').x)
  assert.equal(spots.get('b').y, spots.get('a').y + 240 + 80)
  assert.equal(spots.get('c').y, spots.get('b').y + 240 + 80)
  // one reference feeding two: the two side by side under it, it centred over them
  const fan = flowLayout([node('p', 0, 0), node('x', 0, 400), node('y', 300, 400)], [edge('p', 'x'), edge('p', 'y')], { flow: 'down' })
  assert.equal(fan.get('x').y, fan.get('y').y)
  assert.equal(fan.get('p').x + 120, (fan.get('x').x + fan.get('y').x + 240) / 2)
  const kept = keepLayout([{ id: 'a', x: 0, y: 0, w: 240, h: 240 }, { id: 'b', x: 400, y: 30, w: 240, h: 240 }], [edge('a', 'b')], { flow: 'down' })
  assert.deepEqual([kept.get('b').x, kept.get('b').y], [0, 320])
})

test('ports sit on the left and right edges, or on the top and bottom when the flow runs down', () => {
  const item = node('n', 100, 100, 200, 100)
  assert.deepEqual(nodeBoundary(item, portSide('left', 'right')), { x: 100, y: 150 })
  assert.deepEqual(nodeBoundary(item, portSide('right', 'right')), { x: 300, y: 150 })
  assert.deepEqual(nodeBoundary(item, portSide('left', 'down')), { x: 200, y: 100 })
  assert.deepEqual(nodeBoundary(item, portSide('right', 'down')), { x: 200, y: 200 })
})

test('tidying puts an input, material or text one column before the first node that uses it (dataflow 4.6)', () => {
  // 6.1: 主角形象 → 定妆照 → 舞蹈 / 翻拍; 原视频 feeds both finals, 台词 only 翻拍
  const nodes = [node('face', 0, 0, 240, 180, { type: 'media' }), node('video', 0, 300, 240, 135, { type: 'media' }), node('line', 0, 600, 240, 110, { type: 'text' }),
    node('look', 400, 0, 240, 180, { type: 'generate' }), node('dance', 800, 0, 240, 135, { type: 'generate' }), node('funny', 800, 300, 240, 135, { type: 'generate' })]
  const edges = [edge('face', 'look'), edge('look', 'dance'), edge('look', 'funny'), edge('video', 'dance'), edge('video', 'funny'), edge('line', 'funny')]
  const spots = tidyLayout(nodes, edges)
  const x = id => spots.get(id).x, y = id => spots.get(id).y
  assert.ok(x('face') < x('look') && x('look') < x('dance'))
  assert.equal(x('video'), x('look'))
  assert.equal(x('line'), x('look'))
  assert.equal(x('dance'), x('funny'))
  // the node that runs stands above the data beside it
  assert.ok(y('look') < y('video') && y('video') < y('line'))
  assert.deepEqual(overlaps(boxes(nodes, spots)), [])
})

test('tidying moves a node a link would pass behind (dataflow 4.6, 6.5)', () => {
  const g = id => node(id, 0, 0, 240, 200, { type: 'generate' })
  const nodes = [node('P', 0, 0, 240, 110, { type: 'media' }), g('A'), g('C'), g('B'), g('E'), g('D')]
  const edges = [edge('P', 'A'), edge('P', 'C'), edge('A', 'B'), edge('B', 'D'), edge('C', 'D'), edge('C', 'E')]
  const spots = tidyLayout(nodes, edges)
  assert.equal(spots.get('B').x, spots.get('E').x)
  // C → D runs between B and E, so E stands clear below it
  const c = spots.get('C'), d = spots.get('D'), e = spots.get('E')
  const midY = (c.y + 100 + d.y + 100) / 2
  assert.ok(e.y > midY, `E at ${e.y}, link at ${midY}`)
  assert.deepEqual(overlaps(boxes(nodes, spots)), [])
})
