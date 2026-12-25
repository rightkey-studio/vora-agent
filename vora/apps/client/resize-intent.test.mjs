/** Pointer paths over a resize handle. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { JSDOM } from 'jsdom'
import { watchResizeIntent } from './resize-intent.mjs'

function open(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { window } = new JSDOM('<div id="handle"></div>')
  const handle = window.document.getElementById('handle')
  const stop = watchResizeIntent(handle)
  const send = (type, x = 0, y = 0, init = {}) => handle.dispatchEvent(new window.MouseEvent(type, { clientX: x, clientY: y, ...init }))
  return { send, stop, wait: ms => t.mock.timers.tick(ms), shown: () => handle.hasAttribute('data-intent') }
}

test('a pointer that crosses the handle never shows it', t => {
  const { send, wait, shown } = open(t)
  send('pointerenter', 0)
  wait(16)
  send('pointermove', 8)
  send('pointerleave', 12)
  wait(500)
  assert.equal(shown(), false)
})

test('a pointer that slows down on the handle shows it until it leaves', t => {
  const { send, wait, shown } = open(t)
  send('pointerenter', 0)
  wait(40)
  send('pointermove', 3)
  assert.equal(shown(), false)
  wait(40)
  assert.equal(shown(), true)
  send('pointermove', 4, 200)
  assert.equal(shown(), true)
  send('pointerleave')
  assert.equal(shown(), false)
})

test('a pointer travelling along the handle shows it only after it stops', t => {
  const { send, wait, shown } = open(t)
  send('pointerenter', 0, 0)
  for (let y = 40; y <= 400; y += 40) { wait(20); send('pointermove', 2, y) }
  assert.equal(shown(), false)
  wait(80)
  wait(80)
  assert.equal(shown(), true)
})

test('pressing shows it at once, and a drag from elsewhere does not', t => {
  const { send, wait, shown } = open(t)
  send('pointerenter', 0, 0, { buttons: 1 })
  wait(500)
  assert.equal(shown(), false)
  send('pointerdown', 0, 0, { button: 0, buttons: 1 })
  assert.equal(shown(), true)
  send('pointerleave')
  assert.equal(shown(), false)
})

test('nothing shows after it stops watching', t => {
  const { send, stop, wait, shown } = open(t)
  send('pointerenter')
  stop()
  wait(500)
  assert.equal(shown(), false)
})
