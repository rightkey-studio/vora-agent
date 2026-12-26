import assert from 'node:assert/strict'
import test from 'node:test'
import { scrollFor } from './rail-reveal.mjs'

test('the sidebar scrolls only for a row out of sight, and leaves some of its neighbours visible', () => {
  const view = { top: 100, bottom: 500 }
  assert.equal(scrollFor({ top: 100, bottom: 132 }, view), 0)
  assert.equal(scrollFor({ top: 468, bottom: 500 }, view), 0)
  assert.equal(scrollFor({ top: 90, bottom: 122 }, view), -82)
  assert.equal(scrollFor({ top: 700, bottom: 732 }, view), 304)
})
