import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GROUP_PAD, absolute, fitGroups, groupNodes, groupable, makeRoom, parentsFirst, settleGroups, ungroupNodes, withMembers } from './groups.mjs'
const node = (id, x, y, extra = {}) => ({ id, type: 'text', position: { x, y }, width: 100, height: 50, data: {}, ...extra })

test('grouping frames the chosen nodes and keeps them where they stand', () => {
  const nodes = [node('a', 100, 100), node('b', 300, 200), node('c', 900, 900)]
  const out = groupNodes(nodes, ['a', 'b'], { id: 'g', data: { title: '分镜' } })
  const frame = out.find(n => n.id === 'g')
  assert.equal(out[0].id, 'g', 'the group comes first')
  assert.deepEqual(frame.position, { x: 100 - GROUP_PAD, y: 100 - GROUP_PAD })
  assert.deepEqual([frame.width, frame.height], [300 + GROUP_PAD * 2, Math.max(160, 150 + GROUP_PAD * 2)])
  const at = absolute(out)
  assert.deepEqual(at.get('a'), { x: 100, y: 100 })
  assert.deepEqual(at.get('b'), { x: 300, y: 200 })
  assert.equal(out.find(n => n.id === 'c').parentId, undefined)
  // Groups do not nest: a group in the selection is left out.
  assert.equal(groupNodes(out, ['g'], { id: 'g2' }), null)
})

test('only two or more ungrouped nodes can be grouped, so grouping never wraps a group again', () => {
  const nodes = groupNodes([node('a', 100, 100), node('b', 300, 200), node('c', 900, 900), node('d', 1200, 900)], ['a', 'b'], { id: 'g' })
  assert.equal(groupable(nodes, ['c']), 'few')
  assert.equal(groupable(nodes, ['c', 'd']), '')
  // A marquee over the group takes the frame and its nodes; its nodes alone, or one of them with a loose node, as well.
  assert.equal(groupable(nodes, ['g', 'a', 'b']), 'grouped')
  assert.equal(groupable(nodes, ['a', 'b']), 'grouped')
  assert.equal(groupable(nodes, ['a', 'c']), 'grouped')
  assert.equal(groupNodes(nodes, ['a', 'b'], { id: 'g2' }), null)
  assert.equal(groupNodes(nodes, ['g', 'a', 'b'], { id: 'g2' }), null)
})

test('ungrouping leaves the nodes on the board where they were; removing a group takes its nodes', () => {
  const grouped = groupNodes([node('a', 100, 100), node('b', 300, 200)], ['a', 'b'], { id: 'g' })
  assert.deepEqual(withMembers(grouped, ['g']).sort(), ['a', 'b', 'g'])
  const out = ungroupNodes(grouped, 'g')
  assert.deepEqual(out.map(n => [n.id, n.position, n.parentId]), [['a', { x: 100, y: 100 }, undefined], ['b', { x: 300, y: 200 }, undefined]])
})

test('a node dropped in a group joins it, dragged out it leaves, and the group grows to hold it', () => {
  let nodes = groupNodes([node('a', 100, 100), node('b', 300, 200), node('loose', 1000, 1000)], ['a', 'b'], { id: 'g' })
  // Drop the loose node inside the frame.
  nodes = nodes.map(n => n.id === 'loose' ? { ...n, position: { x: 150, y: 120 } } : n)
  nodes = settleGroups(nodes, ['loose'])
  assert.equal(nodes.find(n => n.id === 'loose').parentId, 'g')
  assert.deepEqual(absolute(nodes).get('loose'), { x: 150, y: 120 })
  // Drag a member past the right edge but keep its centre inside: the frame grows.
  const frame = nodes.find(n => n.id === 'g')
  nodes = nodes.map(n => n.id === 'b' ? { ...n, position: { x: frame.width - 80, y: n.position.y } } : n)
  nodes = settleGroups(nodes, ['b'])
  const grown = nodes.find(n => n.id === 'g'), b = nodes.find(n => n.id === 'b')
  assert.equal(b.parentId, 'g')
  assert.equal(grown.width, b.position.x + 100 + GROUP_PAD)
  // Drag it well outside: it leaves and keeps its spot on the board.
  const before = absolute(nodes).get('b')
  nodes = nodes.map(n => n.id === 'b' ? { ...n, position: { x: n.position.x + 2000, y: n.position.y } } : n)
  nodes = settleGroups(nodes, ['b'])
  assert.equal(nodes.find(n => n.id === 'b').parentId, undefined)
  assert.deepEqual(nodes.find(n => n.id === 'b').position, { x: before.x + 2000, y: before.y })
})

test('a group grows up and left by moving its frame, so nothing moves on the board', () => {
  const nodes = [{ id: 'g', type: 'group', position: { x: 500, y: 500 }, width: 400, height: 300, data: {} }, node('a', -60, 10, { parentId: 'g' })]
  const before = absolute(nodes).get('a')
  const out = fitGroups(nodes)
  const g = out.find(n => n.id === 'g')
  assert.equal(g.position.x, 500 - 60 - GROUP_PAD)
  assert.deepEqual(absolute(out).get('a'), before)
  assert.equal(parentsFirst([node('x', 0, 0, { parentId: 'g' }), g])[0].id, 'g')
})

test('a node keeps its group through the save, which serialises the stored shape again', async () => {
  const { nodeIn, nodeOut } = await import('./nodes.mjs')
  const once = nodeOut({ id: 'a', type: 'text', position: { x: 1, y: 2 }, parentId: 'g', data: { text: 'x' } })
  assert.equal(once.parent_id, 'g')
  assert.equal(nodeOut(once).parent_id, 'g')
  assert.equal(nodeIn(once).parentId, 'g')
  assert.deepEqual(nodeOut({ id: 'g', type: 'group', position: { x: 0, y: 0 }, width: 300, height: 200, data: { title: '分镜', note: '' } }), { id: 'g', type: 'group', position: { x: 0, y: 0 }, width: 300, height: 200, data: { title: '分镜' } })
})

test('a frame shrinks to what it holds as well as growing, and its nodes stay where they are on the board', () => {
  const nodes = [{ id: 'g', type: 'group', position: { x: 0, y: 0 }, width: 1200, height: 900, data: {} }, node('a', 200, 150), node('b', 500, 150)].map(n => n.id === 'g' ? n : { ...n, parentId: 'g' })
  const before = absolute(nodes)
  const out = fitGroups(nodes)
  const g = out.find(n => n.id === 'g')
  assert.deepEqual(g.position, { x: 200 - GROUP_PAD, y: 150 - GROUP_PAD })
  assert.equal(g.width, 400 + GROUP_PAD * 2)
  for (const id of ['a', 'b']) assert.deepEqual(absolute(out).get(id), before.get(id))
  assert.equal(fitGroups(out), out)
})
const measured = (id, x, y, w = 320, h = 320, extra = {}) => ({ id, position: { x, y }, measured: { width: w, height: h }, ...extra })
const at = (nodes, id) => nodes.find(item => item.id === id).position

test('a generation node that grows taller pushes what stood below it down by as much, gaps kept', () => {
  // gen was 320 tall with a text 24 below it and a picture 24 below that; its 9:16 result makes it 569 tall
  const nodes = [measured('gen', 0, 0, 320, 569), measured('text', 0, 344, 320, 200), measured('pic', 0, 568, 320, 320), measured('side', 400, 344)]
  const out = makeRoom(nodes, new Map([['gen', { w: 320, h: 320 }]]))
  assert.deepEqual(at(out, 'text'), { x: 0, y: 593 })
  assert.deepEqual(at(out, 'pic'), { x: 0, y: 817 })
  // a node beside it, not below it, stays
  assert.deepEqual(at(out, 'side'), { x: 400, y: 344 })
  assert.deepEqual(at(out, 'gen'), { x: 0, y: 0 })
})

test('nothing moves when the growth leaves room, or for nodes above or in another group', () => {
  const nodes = [measured('gen', 0, 0, 320, 400), measured('far', 0, 900), measured('above', 0, -400), measured('other', 0, 344, 320, 320, { parentId: 'g' })]
  const out = makeRoom(nodes, new Map([['gen', { w: 320, h: 320 }]]))
  assert.equal(out, nodes)
})

test('a node that grows wider pushes what stood right of it', () => {
  const nodes = [measured('gen', 0, 0, 480, 320), measured('next', 400, 0), measured('below', 0, 600)]
  const out = makeRoom(nodes, new Map([['gen', { w: 320, h: 320 }]]))
  assert.deepEqual(at(out, 'next'), { x: 560, y: 0 })
  assert.deepEqual(at(out, 'below'), { x: 0, y: 600 })
})

test('inside a group the frame grows, and a frame that grew makes room on the board', () => {
  const group = { id: 'g', type: 'group', position: { x: 0, y: 0 }, width: 384, height: 728, measured: { width: 384, height: 728 } }
  const nodes = [group, measured('gen', 32, 32, 320, 569, { parentId: 'g' }), measured('text', 32, 376, 320, 320, { parentId: 'g' }), measured('next', 0, 760)]
  const out = makeRoom(nodes, new Map([['gen', { w: 320, h: 320 }]]))
  assert.deepEqual(at(out, 'text'), { x: 32, y: 625 })
  const frame = out.find(item => item.id === 'g')
  assert.equal(frame.height, 625 + 320 + 32)
  assert.deepEqual(at(out, 'next'), { x: 0, y: 760 + (977 - 728) })
})

test('a task is as wide as it asked for, so a node drawn by resolution keeps its size when the result arrives', async () => {
  const { requestedWidth } = await import('./tasks.mjs')
  const ask = parameters => requestedWidth({ input: { parameters } })
  assert.equal(ask({ aspect_ratio: '1:1', resolution: '2K' }), 2048)
  assert.equal(ask({ aspect_ratio: '3:4', resolution: '2K' }), 1774)
  assert.equal(ask({ aspect_ratio: '16:9', resolution: '4K' }), 5461)
  assert.equal(ask({ size: '1024x1536' }), 1024)
  assert.equal(ask({ aspect_ratio: '16:9', resolution: '720p' }), 1280)
  assert.equal(ask({ aspect_ratio: '9:16', resolution: '1080p' }), 1080)
  assert.equal(ask({ aspect_ratio: 'auto' }), null)
})

test('with nothing grown, a frame that does not hold its nodes still grows to hold them and makes room', () => {
  // a result measured larger than the frame was stored for (the frame was fitted to an estimate)
  const group = { id: 'g', type: 'group', position: { x: 0, y: 0 }, width: 700, height: 1000, measured: { width: 700, height: 1000 } }
  const nodes = [group, measured('a', 32, 32, 640, 640, { parentId: 'g' }), measured('b', 32, 700, 640, 640, { parentId: 'g' }), measured('next', 0, 1040)]
  const out = makeRoom(nodes, new Map())
  const frame = out.find(item => item.id === 'g')
  assert.equal(frame.height, 700 + 640 + 32)
  assert.deepEqual(at(out, 'next'), { x: 0, y: 1040 + 372 })
  // and nothing changes once it holds them
  assert.equal(makeRoom(out.map(item => item.id === 'g' ? { ...item, measured: { width: item.width, height: item.height } } : item), new Map()).length, 4)
})
