/** Test the example tasks compiled from the account package without the desktop. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { accountClientPlugin } from './build.mjs'

test('an example lights up under the pointer, carries no icon and fills the composer', async t => {
  const built = await build({
    stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { Suggestions } from 'vora-account:entry'
      window.picked = []
      createRoot(document.getElementById('root')).render(<Suggestions onPick={text => window.picked.push(text)} onHide={() => {}} />)
    ` },
    bundle: true, format: 'iife', platform: 'browser', jsx: 'automatic', write: false, plugins: [accountClientPlugin(() => {})], loader: { '.css': 'empty', '.png': 'empty', '.webp': 'empty', '.svg': 'text' },
  })
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://vora.test/', runScripts: 'outside-only', pretendToBeVisual: true })
  t.after(() => dom.window.close())
  dom.window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} })
  dom.window.vora = { request: async () => ({}), subscribe: () => () => {} }
  dom.window.eval(built.outputFiles[0].text)
  await delay(50)
  const list = dom.window.document.querySelector('.vora-hero-tasks'), row = list.querySelector('.vora-hero-task')
  assert.equal(list.parentElement.querySelectorAll('svg').length, 0)
  list.getBoundingClientRect = () => ({ left: 0, top: 0, right: 200, bottom: 40, width: 200, height: 40 })
  row.getBoundingClientRect = () => ({ left: 0, top: 0, right: 160, bottom: 36, width: 160, height: 36 })
  list.dispatchEvent(new dom.window.MouseEvent('pointermove', { clientX: 20, clientY: 10, bubbles: true }))
  await delay(60)
  assert.equal(list.querySelector('.vora-hero-glide').style.opacity, '1')
  row.click()
  assert.equal(dom.window.picked[0], row.getAttribute('aria-description'))
})
