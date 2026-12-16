/** Exercise the packaged React page with the real workbench service and a disposable DOM. */
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { checkSource } from '../../../independent/client.mjs'
import { workbenchClientPlugin } from './build.mjs'

/** @returns {Promise<string>} Browser bundle for the isolated DOM. */
export async function bundle() {
  const result = await build({
    absWorkingDir: resolve(import.meta.dirname, '../../..'),
    stdin: { contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { Workbench } from './index.jsx'
      const root = createRoot(document.getElementById('root'))
      root.render(<Workbench lang="zh" />)
      window.dispose = () => root.unmount()
    `, resolveDir: import.meta.dirname, loader: 'jsx' },
    platform: 'browser', bundle: true, format: 'iife', write: false, outdir: 'out', minify: true,
    plugins: [workbenchClientPlugin(checkSource)],
  })
  const css = result.outputFiles.find(file => file.path.endsWith('.css')).text
  assert.match(css, /\.vora-workbench-root/)
  assert.doesNotMatch(css, /--(?:dsw|dsh|sdsh)-/)
  const script = result.outputFiles.find(file => file.path.endsWith('.js')).text
  assert.doesNotMatch(script, /__ModuleLoader__|assistantApps\b/)
  return script
}

/**
 * @param {Function} request Scoped desktop broker transport.
 * @returns {Promise<object>} Page controls using rendered elements.
 */
export async function mount(request) {
  const script = await bundle()
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://workbench.invalid/', pretendToBeVisual: true, runScripts: 'outside-only' })
  const { document } = window
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.HTMLElement.prototype.scrollIntoView = () => {}
  window.vora = { request: (method, payload, id) => request(method, structuredClone(payload), id) }
  window.eval(script)
  const find = selector => document.querySelector(selector)
  const button = text => [...document.querySelectorAll('button')].find(element => element.textContent.trim() === text)
  async function waitFor(predicate, name) {
    const limit = Date.now() + 7000
    while (Date.now() < limit) {
      const result = predicate()
      if (result) return result
      await delay(25)
    }
    throw Error(name + ': ' + document.body.textContent.slice(0, 500))
  }
  async function tab(name) {
    const element = await waitFor(() => button(name), name)
    element.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, button: 0 }))
    await waitFor(() => element.getAttribute('aria-selected') === 'true', name)
  }
  function fill(element, value) {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value').set.call(element, value)
    element.dispatchEvent(new window.Event('input', { bubbles: true }))
  }
  return { window, find, button, waitFor, tab, fill, close() { window.dispose(); window.close() } }
}
