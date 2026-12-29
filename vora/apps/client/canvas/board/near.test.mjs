import assert from 'node:assert/strict'
import test from 'node:test'
import { areaOf, covers, nearEdges } from './near.mjs'

const boxes = { a: { x: 0, y: 0, w: 100, h: 100 }, b: { x: 300, y: 0, w: 100, h: 100 }, far: { x: 9000, y: 0, w: 100, h: 100 }, farther: { x: 9900, y: 0, w: 100, h: 100 }, behind: { x: -5000, y: 0, w: 100, h: 100 }, low: { x: 300, y: 9000, w: 100, h: 100 } }
const near = edges => nearEdges(edges.map(([source, target]) => ({ source, target })), id => boxes[id], areaOf({ x: 0, y: 0, zoom: 1 }, 800, 600)).map(edge => edge.source + edge.target)

test('links near the screen are drawn, and those that only pass over it', () => {
  assert.deepEqual(near([['a', 'b'], ['far', 'farther'], ['behind', 'far'], ['a', 'low'], ['low', 'low']]), ['ab', 'behindfar', 'alow'])
})
test('a link that runs backwards is kept while its bend is on screen', () => {
  boxes.right = { x: 1150, y: 0, w: 100, h: 100 }
  boxes.more = { x: 1300, y: 0, w: 100, h: 100 }
  assert.deepEqual(near([['right', 'more'], ['more', 'right']]), ['moreright'])
})
test('a link with an end that is not known stays', () => assert.deepEqual(near([['a', 'gone']]), ['agone']))
test('the area holds until the view leaves it or has come much closer', () => {
  const area = areaOf({ x: 0, y: 0, zoom: 1 }, 800, 600)
  assert.equal(covers(area, { x: -300, y: 0, zoom: 1 }, 800, 600), true)
  assert.equal(covers(area, { x: -500, y: 0, zoom: 1 }, 800, 600), false)
  assert.equal(covers(area, { x: 0, y: 0, zoom: .5 }, 800, 600), false)
  assert.equal(covers(area, { x: 0, y: 0, zoom: 2.5 }, 800, 600), false)
})
