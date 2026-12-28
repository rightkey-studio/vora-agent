import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import catalog from './catalog.json' with { type: 'json' }
import { createFigure } from './figure.mjs'

const art = join(import.meta.dirname, 'art')
const CLIPS = ['idle', 'talk', 'smile', 'sad', 'acknowledge', 'question', 'happy']

test('every outfit has its clips, its picture for the menu and its place for a hat', () => {
  const hats = JSON.parse(readFileSync(join(art, 'hats.json'), 'utf8'))
  for (const { id, turns } of catalog.outfits) {
    for (const clip of CLIPS) assert(existsSync(join(art, id, clip + '.webp')), `${id}/${clip}`)
    if (turns) assert(existsSync(join(art, id, 'turns.webp')), `${id}/turns`)
    for (const file of ['preview.png', 'poster.webp']) assert(existsSync(join(art, id, file)), `${id}/${file}`)
    assert(hats[id], `${id} in hats.json`)
  }
  for (const { id } of catalog.accessories) assert(existsSync(join(art, id + '.webp')), id)
})

test('nothing is decoded before the canvas has its size, and a soft picture of her comes first', async t => {
  const context = new Proxy({}, { get: (_target, key) => key === 'getImageData' ? () => ({ data: [0, 0, 0, 255] }) : () => {}, set: () => true })
  const surface = size => ({ width: size, height: size, getContext: () => context })
  // A canvas has 300 × 150 pixels of its own until it is given others.
  const canvas = { ...surface(300), clientWidth: 0, clientHeight: 0 }
  const frames = [], decoded = [], stages = [], late = Promise.withResolvers()
  const fake = {
    devicePixelRatio: 2, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {},
    OffscreenCanvas: class { constructor() { return surface(1) } }, ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: run => frames.push(run), cancelAnimationFrame() {},
    async createImageBitmap(name, options) {
      if (options && !(options.resizeWidth > 0 && options.resizeHeight > 0)) throw new Error('decoded at no size')
      decoded.push(name)
      if (name.endsWith('idle.webp')) await late.promise
      return { width: 1024, height: 1664, close() {} }
    },
  }
  const before = Object.fromEntries(Object.keys(fake).map(key => [key, globalThis[key]]))
  Object.assign(globalThis, fake)
  const hats = JSON.parse(readFileSync(join(art, 'hats.json'), 'utf8'))
  const figure = createFigure({ canvas, hats, load: async name => name, onStage: stage => stages.push(stage) })
  t.after(() => { figure.dispose(); Object.assign(globalThis, before) })
  const settle = async () => {
    for (let i = 0; i < 5; i++) {
      await new Promise(resolve => setImmediate(resolve))
      for (const run of frames.splice(0)) run(performance.now())
    }
  }
  figure.play('idle')
  await settle()
  assert.deepEqual(decoded, [])
  Object.assign(canvas, { clientWidth: 148, clientHeight: 240 })
  figure.dress({ outfit: 'sweater', hat: 'santa', follow: true })
  await settle()
  assert.deepEqual(decoded.toSorted(), ['santa.webp', 'sweater/idle.webp', 'sweater/poster.webp'])
  assert.deepEqual(stages, ['poster'])
  late.resolve()
  await settle()
  assert.deepEqual(stages, ['poster', 'ready'])
})
