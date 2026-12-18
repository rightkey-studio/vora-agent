/** Render the required-update banner and page from desktop update views. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { preferencesClientPlugin } from '../preferences/build.mjs'
import { checkSource } from '../../../independent/client.mjs'

test('the required banner and page say why the update is required while downloading or offline', async t => {
  const result = await build({
    stdin: { contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { RequiredBanner, RequiredPage } from './index.jsx'
      const root = createRoot(document.getElementById('root'))
      window.closePage = () => root.unmount()
      root.render(<><RequiredBanner lang="zh" /><RequiredPage lang="zh" /></>)
    `, resolveDir: import.meta.dirname, loader: 'jsx' },
    plugins: [preferencesClientPlugin(checkSource)], write: false, bundle: true, outdir: 'out',
    platform: 'browser', format: 'iife', minify: true, loader: { '.ttf': 'file', '.woff2': 'file' },
  })
  const script = result.outputFiles.find(file => file.path.endsWith('.js')).text
  const dom = new JSDOM('<html lang="zh"><body><div id="root"></div></body></html>', { pretendToBeVisual: true, runScripts: 'outside-only' })
  const { window } = dom
  const { document } = window
  t.after(() => { window.closePage?.(); window.close() })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  const listeners = []
  const base = { current: '0.1.8', version: '0.1.9', required: true, blocking: false, progress: 0, manualReason: null, deferred: false, error: null }
  window.vora = {
    subscribe: listener => { listeners.push(listener); return () => {} },
    async request(operation) {
      assert.equal(operation, 'desktop/update/status')
      return { ...base, phase: 'error', error: 'CHECK_FAILED' }
    },
  }
  const emit = async update => { for (const listener of listeners) listener({ type: 'desktop.update', update }); await delay(20) }
  window.eval(script)
  await delay(50)

  const banner = () => document.querySelector('.update-required')
  assert.match(banner().textContent, /当前版本已停止支持，暂时连不上更新服务/)
  assert.match(banner().textContent, /重试/)

  await emit({ ...base, phase: 'downloading', progress: 40 })
  assert.match(banner().textContent, /当前版本已停止支持，正在下载 0\.1\.9 · 40%/)

  await emit({ ...base, phase: 'downloading', progress: 40, blocking: true })
  assert.equal(banner(), null)
  const page = document.querySelector('.update-page')
  assert.match(page.textContent, /需要更新 Vora Agent/)
  assert.match(page.textContent, /当前版本已停止支持，正在下载 0\.1\.9 · 40%/)
  const bar = page.querySelector('.update-page-bar[role="progressbar"]')
  assert.equal(bar.getAttribute('aria-valuenow'), '40')
  assert.equal(bar.firstElementChild.style.width, '40%')
  assert.equal(page.querySelector('[aria-label="关闭"]'), null)
})
