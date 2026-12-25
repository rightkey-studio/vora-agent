import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { JSDOM } from 'jsdom'
import { SEASONS } from '../season/calendar.mjs'

const { window } = new JSDOM('<div id="box"><img></div>', { url: 'http://app/' })
const calm = { matches: false }
let watching = 0
Object.assign(globalThis, {
  window, document: window.document, location: window.location, matchMedia: () => calm,
  ResizeObserver: class { observe() { watching++ } disconnect() {} },
  requestAnimationFrame: () => 1, cancelAnimationFrame() {},
})
const { mountDesk, mountSide } = await import('./figure.js')
const box = document.querySelector('#box')
const canvases = () => box.querySelectorAll('canvas').length

test('every pack names files that exist, and none is left over', () => {
  const packs = join(import.meta.dirname, 'packs')
  for (const [name, manifests] of [['side', ['manifest.json']], ['desk', ['', ...SEASONS.flatMap(({ outfit }) => outfit ? ['-' + outfit, '-' + outfit + '-day'] : [])].flatMap(look => ['type', 'peer', 'push', 'doze', 'chin'].map(clip => clip + look + '.json'))]]) {
    const used = manifests.flatMap(file => {
      const manifest = JSON.parse(readFileSync(join(packs, name, file), 'utf8'))
      return [file, manifest.headKeyforms, ...manifest.parts.map(part => part.file)]
    })
    const found = readdirSync(join(packs, name), { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
      .map(entry => join(entry.parentPath, entry.name).slice(join(packs, name).length + 1).replaceAll('\\', '/'))
    assert.deepEqual(found.sort(), [...new Set(used)].sort())
  }
})

test('less motion keeps the picture and loads nothing', () => {
  globalThis.fetch = () => assert.fail('nothing is loaded')
  for (const [ask, undo] of [
    [() => { calm.matches = true }, () => { calm.matches = false }],
    [() => { document.documentElement.dataset.motion = 'reduced' }, () => { delete document.documentElement.dataset.motion }],
  ]) {
    ask()
    const desk = mountDesk(box)
    desk.wake()
    assert.equal(canvases(), 0)
    desk.stop()
    mountSide(box)()
    undo()
  }
})

test('a pack that does not load leaves the picture alone', async t => {
  t.mock.method(console, 'warn', () => {})
  globalThis.fetch = async () => ({ ok: false, status: 404 })
  const desk = mountDesk(box)
  assert.equal(canvases(), 5)
  await t.waitFor(() => assert.equal(canvases(), 0))
  assert.equal(box.dataset.live, undefined)
  assert.equal(watching, 0)
  assert.equal(console.warn.mock.callCount(), 1)
  desk.stop()
})

test('leaving while a pack loads takes the canvases away without a complaint', async t => {
  const warn = t.mock.method(console, 'warn', () => {})
  const { promise, resolve } = Promise.withResolvers()
  globalThis.fetch = () => promise
  mountDesk(box).stop()
  assert.equal(canvases(), 0)
  resolve({ ok: false, status: 404 })
  await new Promise(done => setImmediate(done))
  assert.equal(warn.mock.callCount(), 0)
})
