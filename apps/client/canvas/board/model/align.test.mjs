import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alignSnap, boundsOf } from './align.mjs'
const box = (x, y, w = 240, h = 160) => ({ x, y, w, h })

test('a node near another node\'s left edge snaps onto it and gets a vertical guide', () => {
  const result = alignSnap(box(104, 400), [box(100, 0)])
  assert.equal(result.dx, -4)
  assert.equal(result.dy, 0)
  // Same width, so left, centre and right all line up.
  assert.deepEqual(result.guides.map(guide => [guide.axis, guide.at]), [['x', 100], ['x', 220], ['x', 340]])
  assert.deepEqual([result.guides[0].from, result.guides[0].to], [0, 560])
})

test('nothing within the threshold: no move and no guides', () => {
  assert.deepEqual(alignSnap(box(120, 400), [box(100, 0, 300, 100)]), { dx: 0, dy: 0, guides: [] })
})

test('the closest of several candidates wins, on each axis on its own', () => {
  const result = alignSnap(box(503, 98, 100, 100), [box(0, 100, 100, 100), box(500, 600, 200, 100), box(508, 900, 100, 100)])
  assert.equal(result.dx, -3)
  assert.equal(result.dy, 2)
  assert.ok(result.guides.some(guide => guide.axis === 'y' && guide.at === 100 && guide.from === 0 && guide.to === 600))
})

test('centres align: a narrow node under a wide one', () => {
  const result = alignSnap(box(197, 300, 100, 100), [box(100, 0, 300, 100)])
  assert.equal(result.dx, 3)
  assert.deepEqual(result.guides.map(guide => guide.at), [250])
})

test('a zero threshold moves nothing but still reports exact alignment (grid snapping on)', () => {
  const result = alignSnap(box(100, 300), [box(100, 0)], { threshold: 0.5 })
  assert.equal(result.dx, 0)
  assert.equal(result.guides.length, 3)
})

test('several dragged nodes snap as one box', () => {
  assert.deepEqual(boundsOf([box(0, 0, 100, 100), box(200, 50, 100, 100)]), { x: 0, y: 0, w: 300, h: 150 })
  assert.equal(boundsOf([]), null)
})
