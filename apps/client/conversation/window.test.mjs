import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EDGE, LEAST, SIDES, fit, pull, readBox } from './window.mjs'

const room = { clientWidth: 1000, clientHeight: 800 }
const box = { width: 420, height: 560, right: 24, bottom: 84 }

test('a window stays in what it lies on and keeps its distance from the lower right corner', () => {
  assert.deepEqual(fit(box, room), box)
  assert.deepEqual(fit(box, { clientWidth: 1600, clientHeight: 1200 }), box)
  assert.deepEqual(fit({ ...box, right: -500, bottom: 5000 }, room), { ...box, right: EDGE, bottom: 800 - 560 - EDGE })
  // Smaller than the least it is not, however little room there is.
  assert.deepEqual(fit(box, { clientWidth: 300, clientHeight: 200 }), { ...LEAST, right: EDGE, bottom: EDGE })
})

test('the side across from the one that is pulled does not move', () => {
  const far = { left: 1000 - box.right - box.width, top: 800 - box.bottom - box.height }
  for (const side of SIDES) for (const [x, y] of [[30, 40], [-30, -40], [-2000, -2000], [2000, 2000]]) {
    const next = pull(box, side, x, y, room), left = 1000 - next.right - next.width, top = 800 - next.bottom - next.height
    if (side.includes('w') || !side.includes('e')) assert.equal(next.right, box.right, side)
    if (side.includes('e') || !side.includes('w')) assert.equal(left, far.left, side)
    if (side.includes('n') || !side.includes('s')) assert.equal(next.bottom, box.bottom, side)
    if (side.includes('s') || !side.includes('n')) assert.equal(top, far.top, side)
    assert.ok(next.width >= LEAST.width && next.height >= LEAST.height && left >= EDGE && top >= EDGE && next.right >= EDGE && next.bottom >= EDGE, side)
  }
  assert.equal(pull(box, 'nw', -50, -20, room).width, 470)
})

test('what was kept is used only when it is a whole box', () => {
  assert.deepEqual(readBox(JSON.stringify(box)), box)
  for (const text of [null, undefined, '', '{', '[]', '{"width":420}', JSON.stringify({ ...box, right: 'x' })]) assert.equal(readBox(text), null)
})
