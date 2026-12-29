import assert from 'node:assert/strict'
import { test } from 'node:test'
import { speedScale, wheelDevice, wheelView } from './wheel.mjs'
const wheel = over => ({ deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, shiftKey: false, timeStamp: 1000, ...over })
const POINTER = { wheel: 'zoom', trackpad: 'pan', zoomSpeed: 5, panSpeed: 5 }

test('a wheel, a trackpad and a pinch are told apart', () => {
  assert.equal(wheelDevice(wheel({ deltaY: 100, wheelDeltaY: -120 })), 'mouse')
  assert.equal(wheelDevice(wheel({ deltaY: 4, wheelDeltaY: -12 })), 'trackpad')
  assert.equal(wheelDevice(wheel({ deltaY: 3, deltaMode: 1 })), 'mouse')
  assert.equal(wheelDevice(wheel({ deltaX: 2, deltaY: 5 })), 'trackpad')
  assert.equal(wheelDevice(wheel({ deltaY: 1.5 })), 'trackpad')
  assert.equal(wheelDevice(wheel({ deltaY: 100 })), 'mouse')
  assert.equal(wheelDevice(wheel({ deltaY: 3, ctrlKey: true })), 'pinch')
  // A gesture keeps its first answer.
  assert.equal(wheelDevice(wheel({ deltaY: 100, timeStamp: 1050 }), { device: 'trackpad', at: 1000 }), 'trackpad')
  assert.equal(wheelDevice(wheel({ deltaY: 100, timeStamp: 1500 }), { device: 'trackpad', at: 1000 }), 'mouse')
})

test('by default a wheel zooms around the pointer and a trackpad pans', () => {
  const view = { x: 0, y: 0, zoom: 1 }
  const zoomed = wheelView(wheel({ deltaY: -100 }), view, { x: 200, y: 100 }, 'mouse', POINTER)
  assert.ok(zoomed.zoom > 1)
  // The point under the pointer stays put.
  assert.ok(Math.abs((200 - zoomed.x) / zoomed.zoom - 200) < 1e-9)
  const panned = wheelView(wheel({ deltaX: 10, deltaY: 20 }), view, { x: 0, y: 0 }, 'trackpad', POINTER)
  assert.deepEqual(panned, { x: -5, y: -10, zoom: 1 })
  const swapped = wheelView(wheel({ deltaY: 100 }), view, { x: 0, y: 0 }, 'mouse', { ...POINTER, wheel: 'pan' })
  assert.deepEqual(swapped, { x: 0, y: -50, zoom: 1 })
  assert.equal(wheelView(wheel({ deltaY: -100000 }), view, { x: 0, y: 0 }, 'mouse', POINTER).zoom, 4)
})

test('speed 5 is the old pace and each three steps double it', () => {
  assert.equal(speedScale(5), 1)
  assert.equal(speedScale(8), 2)
  assert.equal(speedScale(2), 0.5)
})

test('wheel bursts publish once per frame with all deltas, anchors, speed and clamps preserved', async () => {
  const { wheelFrames } = await import('./wheel.mjs')
  let view = { x: 0, y: 0, zoom: 1 }, expected = view, requests = 0, reads = 0, writes = 0, run
  const frames = wheelFrames(() => { reads++; return { view, bounds: { left: 8, top: 4 } } },
    next => { view = next; writes++ }, cb => { run = cb; return ++requests }, () => {})
  for (const [device, deltaY, clientX] of [['pinch', -300, 40], ['pinch', 20, 130], ['trackpad', 50, 85], ['mouse', -10, 5]]) {
    const e = wheel({ deltaY, clientX, clientY: 60 })
    expected = wheelView(e, expected, { x: clientX - 8, y: 56 }, device, POINTER)
    frames.push(e, device, POINTER)
  }
  assert.deepEqual([requests, reads, writes], [1, 0, 0])
  run()
  assert.deepEqual(view, expected)
  frames.push(wheel({ deltaX: 20, clientX: 100, clientY: 90 }), 'trackpad', POINTER)
  frames.flush()
  run()
  assert.deepEqual([requests, reads, writes], [2, 2, 2])
  assert.equal(view.x, expected.x - 10)
})

test('the latest view is persisted once after a gesture and immediately on leave', async t => {
  const { viewWriter } = await import('./wheel.mjs')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const writes = [], views = viewWriter(v => writes.push(v.x))
  for (let i = 0; i < 48; i++) { views.remember({ x: i }); t.mock.timers.tick(16) }
  assert.deepEqual(writes, [])
  t.mock.timers.tick(140)
  views.remember({ x: 99 }); views.flush(); views.flush(); t.mock.timers.tick(200)
  assert.deepEqual(writes, [47, 99])
})
