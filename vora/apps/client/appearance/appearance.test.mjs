/** Exercise the original Vora gallery and shell preferences without a browser or user data. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { preferencesClientPlugin } from '../preferences/build.mjs'
import { appearanceClientPlugin } from './build.mjs'
import { checkSource } from '../../../independent/client.mjs'

test('The gallery keeps nine built-in images, selection, opacity, font size and the system theme', async t => {
  const output = await build({
    stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
      import React, { useState } from 'react'
      import { createRoot } from 'react-dom/client'
      import { Appearance, useAppearance, readAppearance } from './index.jsx'
      function Shell() {
        const [preferences, set] = useState(readAppearance({ theme: 'system', fontSize: 500 }))
        useAppearance(preferences)
        return <Appearance lang="zh" preferences={preferences} notify={error => { throw Error(error) }} update={next => set(prev => ({ ...prev, ...next }))} />
      }
      const root = createRoot(document.getElementById('root'))
      window.closePage = () => root.unmount()
      root.render(<Shell />)
    ` },
    write: false, bundle: true, platform: 'browser', format: 'iife', minify: true, outdir: 'out',
    loader: { '.webp': 'file', '.woff2': 'file', '.ttf': 'file' },
    plugins: [appearanceClientPlugin(checkSource), preferencesClientPlugin(checkSource)],
  })
  assert.equal(output.outputFiles.filter(file => file.path.endsWith('.webp')).length, 18)
  const dom = new JSDOM('<html><body><div id="root"></div></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true })
  const { window } = dom
  const { document } = window
  t.after(() => { window.closePage?.(); window.close() })
  const root = document.documentElement
  const media = new window.EventTarget()
  media.matches = true
  window.matchMedia = () => media
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  let plugin = { id: 'theme', enabled: true, revision: 'r1', config: {} }
  let uploads = []
  const image = 'iVBORw0KGgo='
  const id = '1'.repeat(32)
  window.vora = { subscribe: () => () => {}, async request(op, payload) {
    switch (op) {
      case 'appearance/state': return { plugin, uploads }
      case 'appearance/configure':
        assert.equal(payload.revision, plugin.revision)
        plugin = { ...plugin, config: payload.config, revision: plugin.revision + 'n' }
        return { plugin, uploads }
      case 'appearance/read': return { mime: 'image/png', base64: image }
      case 'appearance/upload':
        assert.equal(payload.base64, image)
        uploads = [{ id, ext: 'png' }]
        return uploads[0]
      case 'appearance/remove':
        assert.equal(plugin.config.wallpaper, 'none')
        assert.equal(payload.id, id)
        uploads = []
        return { removed: true }
      default: throw Error(op)
    }
  } }
  window.URL.createObjectURL = () => 'blob:mock'
  let released
  window.URL.revokeObjectURL = url => { released = url }
  window.createImageBitmap = async () => ({ close() {} })
  const find = selector => document.querySelector(selector)
  const until = async condition => {
    for (let n = 0; n < 100; n++) {
      if (condition()) return
      await delay(15)
    }
    assert.fail(String(condition))
  }
  const input = (selector, value) => {
    const node = find(selector)
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(node, value)
    node.dispatchEvent(new window.Event('input', { bubbles: true }))
  }
  window.eval(output.outputFiles.find(file => file.path.endsWith('.js')).text)
  await until(() => document.querySelectorAll('.vora-theme-tile').length === 10)
  assert.equal(root.dataset.theme, 'dark')
  media.matches = false
  media.dispatchEvent(new window.Event('change'))
  assert.equal(root.dataset.theme, 'light')
  find('#theme [value=dark]').click()
  await until(() => root.dataset.theme === 'dark')
  find('#motion-toggle').click()
  await until(() => root.dataset.motion === 'reduced')
  assert.equal(find('#conversation-font').value, '14')
  find('#conversation-font').focus()
  input('#conversation-font', '18')
  find('#conversation-font').blur()
  await until(() => root.style.getPropertyValue('--vora-conversation-size') === '18px')
  find('.vora-theme-tile').dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }))
  await until(() => root.dataset.wallpaper === 'true')
  assert.equal(plugin.config.wallpaper, 'preset:cutout')
  input('[aria-label="背景不透明度"]', '31')
  await until(() => plugin.config.wallpaperVisibility === 69)
  input('[aria-label="壁纸模糊"]', '19')
  await until(() => root.style.getPropertyValue('--vora-wallpaper-blur') === '19px')
  const file = find('input[type=file]')
  Object.defineProperty(file, 'files', { value: [{ size: 8, type: 'image/png', arrayBuffer: async () => Uint8Array.fromBase64(image).buffer }] })
  file.dispatchEvent(new window.Event('change', { bubbles: true }))
  await until(() => plugin.config.wallpaper === 'custom:' + id)
  const action = label => [...document.querySelectorAll('button')].find(node => node.textContent === label)
  action('删除此壁纸').click()
  await until(() => action('确认删除'))
  assert.equal(uploads.length, 1)
  action('确认删除').click()
  await until(() => uploads.length === 0 && !root.dataset.wallpaper)
  assert.equal(released, 'blob:mock')
})
