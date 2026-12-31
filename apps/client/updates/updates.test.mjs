/** Render the update surfaces from desktop update views. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { checkSource } from '../../../independent/client.mjs'
import { VERSION as GUIDE } from '../whats-new/steps.mjs'

/** Bundle `jsx` with the update components and run it in a window whose desktop answers with `initial`; `version` runs instead of this one. */
async function open(t, jsx, initial, storage = {}, entries = null, version = null) {
  const result = await build({
    stdin: { contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { RequiredBanner, RequiredPage, UpdateCard, UpdateRow, WhatsNew } from './index.jsx'
      import { tour } from '../tour/state.mjs'
      import { guide } from '../whats-new/state.mjs'
      window.tour = tour
      window.guide = guide
      const root = createRoot(document.getElementById('root'))
      window.closePage = () => root.unmount()
      root.render(<>${jsx}</>)
    `, resolveDir: import.meta.dirname, loader: 'jsx' },
    write: false, bundle: true, outdir: 'out',
    plugins: version ? [{ name: 'version', setup: build => build.onLoad({ filter: /[\\/]release\.json$/ }, () => ({ contents: JSON.stringify({ version }), loader: 'json' })) }] : [],
    platform: 'browser', format: 'iife', minify: true, loader: { '.ttf': 'file', '.woff2': 'file' },
  })
  const script = result.outputFiles.find(file => file.path.endsWith('.js')).text
  const dom = new JSDOM('<html lang="zh"><body><div id="root"></div></body></html>', { url: 'http://localhost/', pretendToBeVisual: true, runScripts: 'outside-only' })
  const { window } = dom
  t.after(() => { window.closePage?.(); window.close() })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.matchMedia = () => ({ matches: false })
  window.HTMLMediaElement.prototype.play = async () => {}
  for (const [key, value] of Object.entries(storage)) window.localStorage.setItem(key, value)
  const listeners = []
  const requests = []
  window.vora = {
    subscribe: listener => { listeners.push(listener); return () => {} },
    async request(operation) { requests.push(operation); return operation === 'desktop/update/status' ? initial : operation === 'preferences/changes' ? entries : null },
  }
  const emit = async update => { for (const listener of listeners) listener({ type: 'desktop.update', update }); await delay(20) }
  window.eval(script)
  await delay(50)
  const { document } = window
  const button = label => [...document.querySelectorAll('button')].find(node => node.textContent.trim() === label)
  const click = async label => { button(label).click(); await delay(20) }
  return { window, document, emit, requests, button, click }
}

const base = { current: '0.1.8', version: '0.1.9', required: false, blocking: false, progress: 0, manualReason: null, deferred: false,
  failed: false, error: null, changes: [], media: null }
const entry = (version, summary) => ({ version, date: '2026-12-25', time: '10:00:00', format: 2, summary,
  sections: [{ emoji: '🎨', title: summary + '标题', authors: ['castle-x'], detail: `- ${summary}第一点\n- ${summary}第二点` }] })
const changes = [entry('0.1.9', '画布进了客户端')]

test('the card appears only once the version is ready, and says what it brings', async t => {
  const page = await open(t, '<UpdateRow lang="zh" /><UpdateCard lang="zh" />', { ...base, phase: 'downloading', progress: 30 })
  const card = () => page.document.querySelector('.update-card')
  assert.ok(!card())
  await page.emit({ ...base, phase: 'ready', changes, media: 'video/mp4' })
  assert.equal(card().querySelector('h2').textContent, '画布进了客户端')
  assert.match(card().textContent, /新版本 0\.1\.9/)
  assert.match(card().textContent, /画布进了客户端标题/)
  assert.equal(card().querySelector('video').getAttribute('src'), '/update/highlight')
  card().querySelector('video').dispatchEvent(new page.window.Event('error'))
  await delay(20)
  assert.ok(!card().querySelector('.update-card-media'), 'a clip that cannot play leaves no empty frame')
  await page.click('立即重启')
  assert.ok(page.requests.includes('desktop/update/install'))
})

test('稍后 closes the card for this version and leaves a row that brings it back', async t => {
  const page = await open(t, '<UpdateRow lang="zh" /><UpdateCard lang="zh" />', { ...base, phase: 'ready', changes })
  const card = () => page.document.querySelector('.update-card')
  const row = () => page.document.querySelector('.update-row')
  assert.ok(!row())
  await page.click('稍后')
  assert.equal(card().dataset.state, 'closed')
  // jsdom has no animations; React then listens for the prefixed name.
  for (const name of ['animationend', 'webkitAnimationEnd']) card()?.dispatchEvent(new page.window.Event(name, { bubbles: true }))
  await delay(20)
  assert.ok(!card())
  assert.equal(row().textContent, '新版本 0.1.9')
  await page.emit({ ...base, phase: 'ready', changes })
  assert.ok(!card())
  row().click()
  await delay(20)
  assert.equal(card().dataset.state, 'open')
  assert.ok(!row())
  await page.click('稍后')
  await page.emit({ ...base, phase: 'ready', version: '0.1.10', changes: [entry('0.1.10', '下一版')] })
  assert.equal(card().querySelector('h2').textContent, '下一版', 'a newer version asks again')
})

test('the card explains work in progress, a failed install and a copy that needs the installer', async t => {
  const page = await open(t, '<UpdateCard lang="zh" />', { ...base, phase: 'ready', changes })
  const text = () => page.document.querySelector('.update-card').textContent
  await page.emit({ ...base, phase: 'ready', changes, deferred: true })
  assert.match(text(), /有任务正在进行，完成后再重启/)
  await page.emit({ ...base, phase: 'installing', changes })
  assert.equal(page.button('立即重启').getAttribute('aria-busy'), 'true')
  await page.emit({ ...base, phase: 'ready', changes, failed: true })
  assert.match(text(), /没有装上，请重试/)
  await page.emit({ ...base, phase: 'manual', manualReason: 'install-failed', changes })
  assert.match(text(), /自动更新失败/)
  await page.click('下载安装包')
  assert.ok(page.requests.includes('desktop/update/installer'))
})

test('the changelog opens from the card, and the entry read there does not come back as the 更新公告', async t => {
  const seen = { 'vora-agent.whats-new.seen': '0.1.8' }
  const page = await open(t, '<UpdateCard lang="zh" />', { ...base, phase: 'ready', changes }, seen)
  await page.click('更新日志')
  assert.deepEqual([...page.document.querySelectorAll('.update-whats-new .dshp-log-body li')].map(item => item.textContent), ['画布进了客户端第一点', '画布进了客户端第二点'])
  assert.equal(page.window.localStorage.getItem('vora-agent.whats-new.seen'), '0.1.9')
})

test('a version with a guide has no 更新公告, and the entries count as read once the guide is over', async t => {
  const page = await open(t, '<WhatsNew lang="zh" />', base, { 'vora-agent.whats-new.seen': '0.1.8' }, changes, GUIDE)
  assert.equal(page.window.guide.getSnapshot().due, true)
  page.window.guide.begin()
  page.window.guide.end()
  await delay(50)
  assert.equal(page.document.querySelector('.update-whats-new'), null)
  assert.equal(page.window.localStorage.getItem('vora-agent.whats-new.seen'), GUIDE)
})

test('whoever is spared the guide reads the 更新公告', async t => {
  const page = await open(t, '<WhatsNew lang="zh" />', base, { 'vora-agent.whats-new.seen': '0.1.8' }, changes, GUIDE)
  page.window.guide.spare()
  await delay(50)
  assert.match(page.document.querySelector('.update-whats-new').textContent, /画布进了客户端/)
})

test('the 更新公告 waits until the tour is through', async t => {
  // A version without a guide of its own, which would take the place of the 更新公告.
  const page = await open(t, '<WhatsNew lang="zh" />', base, { 'vora-agent.whats-new.seen': '0.1.8', 'vora.tour.v1': '{"seen":[]}' }, changes, '0.1.9')
  assert.equal(page.document.querySelector('.update-whats-new'), null)
  page.window.tour.begin()
  page.window.tour.end('work')
  await delay(50)
  assert.match(page.document.querySelector('.update-whats-new').textContent, /画布进了客户端/)
})

test('the required banner and page say why the update is required while downloading or offline', async t => {
  const { document, emit } = await open(t, '<RequiredBanner lang="zh" /><RequiredPage lang="zh" />',
    { ...base, required: true, phase: 'error', error: 'CHECK_FAILED' })
  const banner = () => document.querySelector('.update-required')
  assert.match(banner().textContent, /当前版本已停止支持，暂时连不上更新服务/)
  assert.match(banner().textContent, /重试/)

  await emit({ ...base, required: true, phase: 'downloading', progress: 40 })
  assert.match(banner().textContent, /当前版本已停止支持，正在下载 0\.1\.9 · 40%/)

  await emit({ ...base, required: true, phase: 'downloading', progress: 40, blocking: true })
  assert.ok(!banner())
  const page = document.querySelector('.update-page')
  assert.match(page.textContent, /需要更新 Vora Agent/)
  assert.match(page.textContent, /当前版本已停止支持，正在下载 0\.1\.9 · 40%/)
  const bar = page.querySelector('.update-page-bar[role="progressbar"]')
  assert.equal(bar.getAttribute('aria-valuenow'), '40')
  assert.equal(bar.firstElementChild.style.width, '40%')
  assert.ok(!page.querySelector('[aria-label="关闭"]'))
})
