/** The calendar, and the scene's life on a page under jsdom, where a canvas draws nothing. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { JSDOM } from 'jsdom'
import { SEASONS, holidayAt, seasonAt, seasonEnd } from './calendar.mjs'
import { dress } from './dress.mjs'
import { listing, readSeasons } from './register.mjs'

const at = (month, day, year = 2026) => new Date(year, month - 1, day, 12)

test('the seasons are complete, and the list the app reads is the one of their folders', () => {
  assert.equal(readFileSync(join(import.meta.dirname, 'packs.mjs'), 'utf8'), listing(readSeasons()), 'run node packages/theme/season/register.mjs')
})

test('Christmas stands inside winter, and both are over after New Year’s Day', () => {
  const ids = [[11, 30], [12, 1], [12, 14], [12, 15], [12, 31], [1, 1], [1, 2], [2, 28], [7, 1]].map(day => seasonAt(at(...day))?.id)
  assert.deepEqual(ids, [undefined, 'winter', 'winter', 'christmas', 'christmas', 'christmas', undefined, undefined, undefined])
})

test('the last day shown is the last one anything is up', () => {
  const end = date => seasonEnd(date)?.toDateString()
  for (const day of [at(12, 1), at(12, 26), at(1, 1, 2027)]) assert.equal(end(day), at(1, 1, 2027).toDateString())
  assert.equal(end(at(1, 2, 2027)), undefined)
  assert.equal(end(at(7, 1)), undefined)
})

test('the Spring Festival has the dates of its year, and both figures wear something', () => {
  const on = (month, day, year) => seasonAt(at(month, day, year))?.id
  assert.deepEqual([on(1, 29, 2027), on(1, 30, 2027), on(2, 20, 2027), on(2, 21, 2027), on(2, 6, 2028)], [undefined, 'spring', 'spring', undefined, undefined])
  assert.equal(holidayAt(at(2, 6, 2027)).zh, '春节快乐')
  const { desk, companion } = seasonAt(at(2, 6, 2027))
  assert.ok(desk); assert.deepEqual(companion.wears.map(({ id, placed }) => [id, placed]), [['bag', true], ['horn-left', true], ['horn-right', true]])
})

test('the holiday greeting keeps to its own days', () => {
  assert.deepEqual([23, 24, 25, 26, 31].map(day => holidayAt(at(12, day))?.zh), [undefined, '圣诞节快乐', '圣诞节快乐', undefined, undefined])
  assert.deepEqual([1, 15, 16].map(day => holidayAt(at(1, day))?.en), ['Happy New Year', 'Happy New Year', undefined])
})

test('a season only adds to the everyday loop, each layer where it belongs', () => {
  const manifest = { parts: ['room', 'head', 'props'].map((id, z) => ({ id, file: id, x: 0, y: 9, z })), layout: { idle: { curves: { nod: [1] }, layers: { head: 1 } } } }, keyforms = { swaps: [1] }
  const look = { add: [{ after: 'room', id: 'lights', file: 'l', x: 1, y: 2 }, { after: 'lights', id: 'glow', file: 'g', x: 1, y: 2 }], replace: [{ id: 'room', file: 'r', x: 0, y: 0 }], remove: ['props'] }
  const change = { curves: { swing: [2] }, layers: { lights: 2 }, swaps: [2], night: look, day: { add: [{ after: 'moon', id: 'lights' }], replace: [], remove: [] } }
  dress(manifest, keyforms, change, 'night', file => '/s/' + file)
  assert.deepEqual(manifest.parts, [{ id: 'room', file: '/s/r', x: 0, y: 0, z: 0 }, { id: 'lights', file: '/s/l', x: 1, y: 2, z: 1 }, { id: 'glow', file: '/s/g', x: 1, y: 2, z: 2 }, { id: 'head', file: 'head', x: 0, y: 9, z: 3 }])
  assert.deepEqual([manifest.layout.idle, keyforms.swaps], [{ curves: { nod: [1], swing: [2] }, layers: { head: 1, lights: 2 } }, [1, 2]])
  assert.throws(() => dress(manifest, keyforms, change, 'day', String), /moon/)
})

test('snow follows the season and the motion setting, lies on the ledge, gives way to the pointer and leaves nothing behind', async t => {
  const { window } = new JSDOM('<div id="page"><div id="ledge" style="border-top-left-radius:20px"></div></div>', { pretendToBeVisual: true })
  const { document } = window
  const media = Object.assign(new window.EventTarget(), { matches: false })
  // `arc` draws a flake or a grain, `lineTo` the outline of a drift.
  let dots = 0, line = []
  const pen = new Proxy({}, { get: (_, key) => key === 'arc' ? () => { dots++ } : key === 'lineTo' ? (x, y) => line.push([x, y]) : () => {}, set: () => true })
  window.HTMLCanvasElement.prototype.getContext = () => pen
  window.Element.prototype.animate = () => ({ finished: Promise.resolve() })
  let frame, sized
  const globals = { document, devicePixelRatio: 2, matchMedia: () => media, MutationObserver: window.MutationObserver, getComputedStyle: window.getComputedStyle.bind(window),
    ResizeObserver: class { constructor(run) { sized = run } observe() { sized() } disconnect() {} },
    requestAnimationFrame: run => { frame = run; return 1 }, cancelAnimationFrame: () => { frame = null } }
  const before = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]))
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
  t.after(() => {
    for (const [key, own] of Object.entries(before)) own ? Object.defineProperty(globalThis, key, own) : delete globalThis[key]
    window.close()
  })
  document.hasFocus = () => true
  const { mountSeason } = await import('./scene.js')
  const root = document.documentElement, page = document.getElementById('page')
  Object.defineProperties(page, { clientWidth: { value: 1300 }, clientHeight: { value: 800 } })
  const layers = () => page.querySelectorAll('canvas').length
  const settle = () => new Promise(resolve => setTimeout(resolve))
  const ledge = document.getElementById('ledge')
  page.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1300, height: 800 })
  ledge.getBoundingClientRect = () => ({ left: 300, top: 400, width: 600, height: 100 })
  let now = performance.now()
  const draw = (frames = 1) => { for (; frames > 0; frames--) { dots = 0; line = []; frame(now += 50) } return dots }
  const depth = () => Math.max(...line.filter(([x, y]) => x > 330 && x < 870 && y < 401).map(([, y]) => 400 - y))

  const stop = mountSeason(page, '#ledge')
  assert.equal(layers(), 0)
  root.dataset.season = SEASONS.find(({ fall }) => fall === 'snow').id
  await settle()
  assert.equal(layers(), 2)
  assert.equal(draw(), 69)
  draw(2400)
  const deep = depth()
  assert(deep > 2 && deep <= 9, String(deep))
  for (let x = 300; x <= 900; x += 6) page.dispatchEvent(new window.MouseEvent('pointermove', { clientX: x, clientY: 398 }))
  draw()
  assert(depth() < deep / 2)

  root.dataset.motion = 'reduced'
  await settle()
  assert.equal(layers(), 0)
  root.dataset.motion = 'system'
  await settle()
  assert.equal(layers(), 2)
  delete root.dataset.season
  await settle()
  assert.equal(layers(), 0)
  root.dataset.season = 'winter'
  await settle()
  stop()
  assert.equal(layers(), 0)
  delete root.dataset.season
})
