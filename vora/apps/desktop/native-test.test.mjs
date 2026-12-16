/** Pure policy checks for the isolated native acceptance runner. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { moveTarget, ownedDialog } from './native-test.mjs'

test('Move stays on the active display and creates room for a full-width window', () => {
  const area = { x: -1280, y: 42, width: 1280, height: 768 }
  for (const x of [area.x, area.x + 20]) {
    const target = moveTarget({ ...area, x }, area)
    assert.notEqual(target.x, x)
    assert(target.x >= area.x && target.x + target.width <= area.x + area.width)
    assert(target.y >= area.y && target.y + target.height <= area.y + area.height)
  }
})

test('Accept only the current process’s visible file dialog owned by the primary window', () => {
  const parent = 1n
  const panel = 2n
  const api = {
    popup: () => panel, pid: () => process.pid, owner: () => parent,
    visible: () => true, className: () => '#32770',
  }
  assert.equal(ownedDialog(api, parent), panel)
  for (const [key, value] of [
    ['popup', null], ['popup', parent], ['pid', process.pid + 1],
    ['owner', 3n], ['visible', false], ['className', 'Other'],
  ]) {
    assert.equal(ownedDialog({ ...api, [key]: () => value }, parent), null)
  }
})
