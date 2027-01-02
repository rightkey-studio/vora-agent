import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import catalog from './catalog.json' with { type: 'json' }
import { createFigure } from './figure.mjs'
import { createSmoothFigure } from './smooth.mjs'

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
  figure.dress({ outfit: 'sweater', season: 'christmas', follow: true })
  await settle()
  assert.deepEqual(decoded.toSorted(), ['companion/sweater/idle.webp', 'companion/sweater/poster.webp', 'seasons/christmas/companion/santa.webp'])
  assert.deepEqual(stages, ['poster'])
  late.resolve()
  await settle()
  assert.deepEqual(stages, ['poster', 'ready'])
})

test('the large figure keeps drawing through shared uploads and releases expressions only after their fade', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const frames = [], loaded = [], live = new Set(), closed = [], strips = []
  let now = 0, bound, draws = 0
  const gl = new Proxy({
    createTexture: () => ({}),
    bindTexture(target, texture) { bound = texture },
    texStorage2D() { live.add(bound) },
    texSubImage2D(target, level, x, y, width, height, format, type, image) {
      bound.name = image.name
      if (now) strips.push({ now, y, width, height, name: image.name })
    },
    deleteTexture(texture) { live.delete(texture) },
    drawArrays() { draws++ },
  }, { get: (target, key) => target[key] ?? (() => {}) })
  const canvas = { clientWidth: 350, clientHeight: 569, getContext: () => gl }
  const fake = {
    devicePixelRatio: 2, ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: run => frames.push(run), cancelAnimationFrame() {},
    createImageBitmap: async name => ({ name, width: 2048, height: 3328, close() { closed.push(name) } }),
  }
  const before = Object.getOwnPropertyDescriptors(globalThis)
  Object.assign(globalThis, fake)
  const hats = JSON.parse(readFileSync(join(art, 'hats.json'), 'utf8'))
  const figure = createSmoothFigure({ canvas, hats, clips: CLIPS, load: async file => { loaded.push(file); return file } })
  t.after(() => {
    figure.dispose()
    for (const key of Object.keys(fake)) {
      if (before[key]) Object.defineProperty(globalThis, key, before[key])
      else delete globalThis[key]
    }
  })
  async function advance(count) {
    for (let i = 0; i < count; i++) {
      await new Promise(resolve => setImmediate(resolve))
      now += 16
      for (const run of frames.splice(0)) run(now)
    }
  }
  const sheets = () => [...live].map(texture => texture.name).sort()
  figure.play('talk')
  await figure.dress('tee')
  await advance(1)
  t.mock.timers.tick(1000)
  const next = figure.prepare('sweater', 'talk')
  await advance(16)
  await next
  assert.equal(draws, 17)
  assert.deepEqual(sheets(), ['companion/sweater/talk.webp', 'companion/tee/smile.webp', 'companion/tee/talk.webp'])
  assert.equal(loaded.length, 3)
  assert.equal(new Set(strips.map(row => row.now)).size, strips.length)
  assert.ok(strips.every(row => row.width * row.height * 4 <= 4 << 20))
  assert.equal(strips.filter(row => row.name === 'companion/tee/smile.webp').reduce((height, row) => height + row.height, 0), 3328)

  figure.play('question')
  await advance(2)
  figure.play('happy')
  await advance(28)
  assert.ok(!sheets().includes('companion/tee/question.webp'))
  assert.ok(sheets().includes('companion/tee/happy.webp'))
  figure.play('smile')
  await advance(2)
  assert.ok(sheets().includes('companion/tee/happy.webp'))
  await advance(20)
  assert.ok(!sheets().includes('companion/tee/happy.webp'))
  figure.play('talk')
  await figure.dress('sweater')
  await advance(40)
  assert.deepEqual(sheets(), ['companion/sweater/talk.webp'])
  assert.equal(loaded.length, 5)
  assert.deepEqual(closed.sort(), loaded.sort())
})
