import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sideways } from './side-scroll.mjs'

test('A mouse wheel moves the strip sideways until it ends; everything else is left to the browser', () => {
  const turn = (event, strip) => sideways({ deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, cancelable: true, ...event }, { scrollLeft: 100, clientWidth: 600, scrollWidth: 1372, ...strip })
  assert.deepEqual([turn({ deltaY: 120 }), turn({ deltaY: -120 }), turn({ deltaY: 3, deltaMode: 1 }), turn({ deltaY: 1, deltaMode: 2 })], [120, -120, 96, 600])
  assert.deepEqual([turn({ deltaY: 120 }, { scrollLeft: 771.5 }), turn({ deltaY: -120 }, { scrollLeft: 0.5 })], [0, 0], 'the page scrolls on from either end')
  assert.deepEqual([turn({ deltaY: -120 }, { scrollLeft: 772 }), turn({ deltaY: 120 }, { scrollLeft: 0 })], [-120, 120], 'and back from it')
  assert.deepEqual([120, -120].map(deltaY => turn({ deltaY }, { scrollLeft: 0, scrollWidth: 600 })), [0, 0], 'all of it is in view')
  assert.deepEqual([turn({ deltaX: 40, deltaY: 10 }), turn({ deltaY: 120, ctrlKey: true })], [0, 0], 'a swipe and a zoom')
  assert.equal(turn({ deltaY: 120, cancelable: false }), 0, 'the page is already scrolling and cannot be held still')
})
