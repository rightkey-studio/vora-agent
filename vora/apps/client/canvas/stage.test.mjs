import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrange, ratioOf, sideways } from './stage.mjs'

const near = (a, b) => Math.abs(a - b) < 0.001

test('Every arrangement stays between the name and the composer, keeps the ratios and leaves the gaps', () => {
  const lists = [[1], [2.4], [0.5], [0.75, 0.75], [1.5, 0.5], [0.75, 0.75, 0.75], [1.78, 1.78, 1.78], [0.5, 2.4, 2.4], [2.4, 0.5, 0.5]]
  for (const stage of [{ width: 860, height: 420 }, { width: 860, height: 310 }, { width: 372, height: 270 }]) for (const ratios of lists) {
    const boxes = arrange(ratios, stage)
    assert.equal(boxes.length, ratios.length)
    boxes.forEach((box, index) => {
      assert(near(box.width / box.height, ratios[index]), `${ratios} at ${stage.width}`)
      assert(box.x >= 23.99 && box.x + box.width <= stage.width - 23.99 && box.y >= 53.99 && box.y + box.height <= stage.height - 43.99)
      for (const other of boxes.slice(index + 1)) assert(other.x >= box.x + box.width + 7.99 || other.y >= box.y + box.height + 7.99)
      assert(box.height <= boxes[0].height + 0.001, 'the newest is the tallest')
    })
    assert(near(Math.min(...boxes.map(box => box.x)) - 24, stage.width - 24 - Math.max(...boxes.map(box => box.x + box.width))))
  }
  assert.deepEqual(arrange([], { width: 860, height: 420 }), [])
})

test('Two landscape results beside a landscape one are stacked, which draws the first larger', () => {
  const [first, upper, lower] = arrange([1.78, 1.78, 1.78], { width: 860, height: 420 })
  assert(near(upper.x, lower.x) && near(lower.y + lower.height, first.y + first.height))
})

test('Results without a size or beyond a sensible one still get a usable ratio', () => {
  const node = { type: 'image', asset: {}, width: 100, height: 100 }
  assert.deepEqual([ratioOf(node), ratioOf({ ...node, width: 9000 }), ratioOf({ ...node, height: 9000 }), ratioOf({ ...node, width: null }), ratioOf({ ...node, asset: null }), ratioOf({ type: 'text' })],
    [1, 2.4, 0.5, 1, 1, 4 / 3])
})

test('A mouse wheel moves the strip sideways until it ends; everything else is left to the browser', () => {
  const turn = (event, strip) => sideways({ deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, cancelable: true, ...event }, { scrollLeft: 100, clientWidth: 600, scrollWidth: 1372, ...strip })
  assert.deepEqual([turn({ deltaY: 120 }), turn({ deltaY: -120 }), turn({ deltaY: 3, deltaMode: 1 }), turn({ deltaY: 1, deltaMode: 2 })], [120, -120, 96, 600])
  assert.deepEqual([turn({ deltaY: 120 }, { scrollLeft: 771.5 }), turn({ deltaY: -120 }, { scrollLeft: 0.5 })], [0, 0], 'the page scrolls on from either end')
  assert.deepEqual([turn({ deltaY: -120 }, { scrollLeft: 772 }), turn({ deltaY: 120 }, { scrollLeft: 0 })], [-120, 120], 'and back from it')
  assert.deepEqual([120, -120].map(deltaY => turn({ deltaY }, { scrollLeft: 0, scrollWidth: 600 })), [0, 0], 'all of it is in view')
  assert.deepEqual([turn({ deltaX: 40, deltaY: 10 }), turn({ deltaY: 120, ctrlKey: true })], [0, 0], 'a swipe and a zoom')
  assert.equal(turn({ deltaY: 120, cancelable: false }), 0, 'the page is already scrolling and cannot be held still')
})
