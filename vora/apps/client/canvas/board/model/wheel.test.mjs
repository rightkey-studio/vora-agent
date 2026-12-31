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

// Trackpad and whole-line amounts recorded from Electron 44 on macOS at each page zoom; 4.0002 is a slow notch.
test('two fingers straight up or down pan at any page zoom, and a mouse wheel still zooms', () => {
  const told = (pageZoom, deltaY, wheelDeltaY) => wheelDevice(wheel({ deltaY, wheelDeltaY }), null, pageZoom)
  for (const [zoom, ...sent] of [
    [1, 7, -21], [1, 1, -3], [1, 60, -180],
    [1.2, 5.833333101537502, -17], [1.2, 0.8333333002196431, -2], [1.2, 49.99999801317858, -149], [1.2, -5.833333101537502, 17],
    [0.8, 8.749999869614841, -26], [0.8, 1.2499999813735487, -3], [0.8, 74.99999888241292, -224],
    [1.5, 4.666666666666667, -14], [1.5, 0.6666666666666666, -2],
  ]) assert.equal(told(zoom, ...sent), 'trackpad', String([zoom, ...sent]))
  for (const [zoom, ...sent] of [
    [1, 4.000244140625, -12], [1.2, 3.3335367838541665, -10], [1, 40, -120], [1, 400, -1200],
    [1.2, 33.333332008785725, -99], [0.8, 149.99999776482585, -449], [1.5, 26.666666666666668, -80],
  ]) assert.equal(told(zoom, ...sent), 'mouse', String([zoom, ...sent]))
})

test('a swipe that began with exactly a line is taken back from the wheel', () => {
  const swipe = [[33.333332008785725, -99], [16.666666, -49], [2.5, -7]].map(([deltaY, wheelDeltaY], index) => wheel({ deltaY, wheelDeltaY, timeStamp: 1000 + index * 16 }))
  let last = null
  const told = swipe.map(event => { last = { device: wheelDevice(event, last, 1.2), at: event.timeStamp }; return last.device })
  assert.deepEqual(told, ['mouse', 'trackpad', 'trackpad'])
  const notches = [4.000244140625, 28.0017, 40, 80].map((deltaY, index) => wheel({ deltaY, wheelDeltaY: Math.trunc(-3 * deltaY), timeStamp: 1000 + index * 16 }))
  last = null
  for (const event of notches) { last = { device: wheelDevice(event, last), at: event.timeStamp }; assert.equal(last.device, 'mouse') }
})

test('on Windows a trackpad sends the same amount twice and a wheel 120 a notch', () => {
  assert.equal(wheelDevice(wheel({ deltaY: 7, wheelDeltaY: -7 })), 'trackpad')
  assert.equal(wheelDevice(wheel({ deltaY: 5.6, wheelDeltaY: -5 }), null, 1.25), 'trackpad')
  assert.equal(wheelDevice(wheel({ deltaY: 100, wheelDeltaY: -120 })), 'mouse')
  assert.equal(wheelDevice(wheel({ deltaY: 80, wheelDeltaY: -96 }), null, 1.25), 'mouse')
  // Linux sends a notch as 120 in both.
  assert.equal(wheelDevice(wheel({ deltaY: 120, wheelDeltaY: -120 })), 'mouse')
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
