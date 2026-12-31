/** One call, from ringing to hanging up, over a line made up for the test. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { createCalls, onLine } from './store.mjs'

function lines() {
  const made = []
  const dial = (partnerId, hear) => {
    const line = { partnerId, hear, muted: [], ended: 0 }
    made.push(line)
    return { mute: muted => line.muted.push(muted), end: () => { line.ended++ } }
  }
  return { made, dial }
}
const vora = { id: 'vora', name: 'Vora', kind: 'default' }, other = { id: 'other', name: 'Other', kind: 'partner' }

test('there is one call at a time, and calling somebody else ends the one before', () => {
  const { made, dial } = lines(), calls = createCalls(dial)
  calls.start(vora)
  assert.equal(calls.getSnapshot().state, 'calling')
  calls.mute(true)
  made[0].hear({ state: 'talking' })
  assert.deepEqual([calls.getSnapshot().state, calls.getSnapshot().muted, made[0].muted], ['talking', true, [true]])
  calls.start(other)
  assert.deepEqual([made[0].ended, calls.getSnapshot().partner.id, calls.getSnapshot().muted], [1, 'other', false])
  calls.hangUp()
  assert.deepEqual([made[1].ended, calls.getSnapshot()], [1, null])
  calls.hangUp()
  assert.equal(made[1].ended, 1)
})

test('a call that is not answered gives the line back and waits to be read', () => {
  const { made, dial } = lines(), calls = createCalls(dial)
  calls.start(vora)
  made[0].hear({ state: 'failed', reason: 'lost' })
  assert.deepEqual([made[0].ended, onLine(calls.getSnapshot()), calls.getSnapshot().reason], [1, false, 'lost'])
  calls.mute(true)
  assert.deepEqual([made[0].muted, calls.getSnapshot().muted], [[], false])
  calls.hangUp()
  assert.equal(calls.getSnapshot(), null)
})

test('a call the partner ended leaves without a word', () => {
  const { made, dial } = lines(), calls = createCalls(dial)
  calls.start(vora)
  made[0].hear({ state: 'talking' })
  made[0].hear({ state: 'over' })
  assert.equal(calls.getSnapshot(), null)
})

test('the card follows the call, is moved by the pointer inside the window, and leaves as it was', { timeout: 20_000 }, async t => {
  const built = await build({
    stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { CallCard, lasted } from './CallCard.jsx'
      import { createCalls } from './store.mjs'
      window.lasted = lasted
      window.calls = createCalls((id, hear) => { window.hear = hear; return { mute() {}, end() {} } })
      createRoot(document.getElementById('root')).render(<UIProvider><CallCard lang="zh" store={window.calls} /></UIProvider>)
    ` },
    bundle: true, format: 'iife', platform: 'browser', jsx: 'automatic', write: false, outdir: 'out',
    loader: { '.css': 'empty', '.png': 'empty', '.webp': 'empty', '.svg': 'text', '.ttf': 'empty', '.woff2': 'empty' },
  })
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://vora.test/', runScripts: 'outside-only', pretendToBeVisual: true })
  const { window } = dom, { document } = window
  t.after(() => window.close())
  window.ResizeObserver = class { observe() {} disconnect() {} }
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.vora = { request: async () => null, subscribe: () => () => {} }
  window.HTMLElement.prototype.setPointerCapture = () => {}
  Object.defineProperties(window.HTMLElement.prototype, { offsetWidth: { get: () => 300 }, offsetHeight: { get: () => 110 } })
  window.eval(built.outputFiles.find(file => file.path.endsWith('.js')).text)
  await delay(30)
  const card = () => document.querySelector('.call-card'), button = label => card().querySelector(`button[aria-label="${label}"]`)
  assert.ok(!card())
  window.calls.start(vora)
  await delay(30)
  assert.equal(card().querySelector('[role=status]').textContent, '正在呼叫')
  assert.equal(card().style.left, window.innerWidth - 312 + 'px')
  const point = (type, clientX, clientY) => card().dispatchEvent(new window.MouseEvent(type, { bubbles: true, clientX, clientY }))
  point('pointerdown', 800, 40)
  point('pointermove', 700, 140)
  await delay(30)
  assert.deepEqual([card().style.left, card().style.top], [window.innerWidth - 412 + 'px', '108px'])
  point('pointermove', -5000, 9000)
  await delay(30)
  assert.deepEqual([card().style.left, card().style.top], ['12px', window.innerHeight - 122 + 'px'])
  button('静音').click()
  await delay(30)
  assert.ok(button('取消静音').hasAttribute('data-muted'))
  window.hear({ state: 'talking' })
  await delay(30)
  assert.equal(card().querySelector('[role=timer]').textContent, '00:00')
  button('挂断').click()
  await delay(30)
  assert.equal(card().dataset.state, 'closed')
  // React hears the prefixed name where the page has no animations of its own.
  for (const name of ['animationend', 'webkitAnimationEnd']) card()?.dispatchEvent(new window.Event(name, { bubbles: true }))
  await delay(30)
  assert.ok(!card())
  assert.deepEqual([187_000, 3_600_000 + 65_000].map(window.lasted), ['03:07', '1:01:05'])
})
