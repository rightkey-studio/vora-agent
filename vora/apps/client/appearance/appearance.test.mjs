/** Exercise the original Vora gallery and shell preferences without a browser or user data. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { preferencesClientPlugin } from '../preferences/build.mjs'
import { appearanceClientPlugin } from './build.mjs'
import { BUBBLES, contrast, onBubble, readBubble, readPalettes } from './palette.mjs'
import { adaptTextSizes } from '../product/build.mjs'
import { checkSource } from '../../../independent/client.mjs'

test('Saved colors admit only RGB hex overrides for known roles and modes', () => {
  assert.deepEqual(readPalettes({ light: { accent: 'ffffff', background: 'url(file:foo)', invalid: '#fedcba' },
    dark: { foreground: ' #eeeEEE ', background: 123, accent: '#bead80' } }),
  { light: { accent: '#FFFFFF' }, dark: { accent: '#BEAD80' } })
  assert.equal(contrast('#000000', '#FFFFFF'), 21)
  assert.equal(contrast('#808080', '#808080'), 1)
})

test('Bubble colors keep a valid choice other than the default, with words that read on them', () => {
  assert.deepEqual([readBubble('7a4fe0'), readBubble(BUBBLES[0]), readBubble('url(x)'), readBubble()], ['#7A4FE0', undefined, undefined, undefined])
  for (const color of BUBBLES) assert.ok(onBubble(color) === '#fff' && contrast(color, '#FFFFFF') >= 4.5, color)
  assert.deepEqual([onBubble('#FFD60A'), onBubble('#000000')], ['#111', '#fff'])
})

test('Embedded style sizes follow the common size without scaling dimensions or display type', () => {
  assert.equal(adaptTextSizes('font:400 13px/1.5 sans-serif;width:13px;font-size:12px;font-size:24px'),
    'font:400 var(--vora-text)/1.5 sans-serif;width:13px;font-size:var(--vora-caption);font-size:24px')
})

test('The gallery keeps six backdrops, a custom one, nine built-in images, selection, opacity, font size and the system theme', async t => {
  const output = await build({
    stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
      import React, { useState } from 'react'
      import { createRoot } from 'react-dom/client'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { Appearance, useAppearance, readAppearance } from './index.jsx'
      function Shell() {
        const [preferences, set] = useState(readAppearance({ fontSize: 17, textSize: 500 }))
        useAppearance(preferences)
        return <Appearance lang="zh" preferences={preferences} notify={error => { throw Error(error) }} update={next => set(prev => ({ ...prev, ...next }))} />
      }
      const root = createRoot(document.getElementById('root'))
      window.closePage = () => root.unmount()
      root.render(<UIProvider><Shell /></UIProvider>)
    ` },
    write: false, bundle: true, platform: 'browser', format: 'iife', minify: true, outdir: 'out',
    loader: { '.webp': 'file', '.woff2': 'file', '.ttf': 'file' },
    plugins: [appearanceClientPlugin(checkSource), preferencesClientPlugin(checkSource)],
  })
  assert.equal(output.outputFiles.filter(file => file.path.endsWith('.webp')).length, 18)
  const dom = new JSDOM('<html><body><div id="root"></div></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true })
  const { window } = dom
  const { document } = window
  // The page's clock, so that the season does not depend on the day the test runs.
  window.eval('const Real = Date; Date = class extends Real { constructor(...args) { args.length ? super(...args) : super(2026, 11, 20, 12) } }')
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
  await until(() => document.querySelectorAll('.vora-theme-tile').length === 17)
  assert.equal(root.dataset.theme, 'light', 'nothing chosen is light, also on a dark system')
  find('#theme [data-value=system]').click()
  await until(() => root.dataset.theme === 'dark')
  media.matches = false
  media.dispatchEvent(new window.Event('change'))
  await until(() => root.dataset.theme === 'light')
  find('#theme [data-value=dark]').click()
  await until(() => root.dataset.theme === 'dark')
  assert.equal(root.dataset.season, 'christmas')
  assert.match(find('#season-toggle').closest('.setting-row').textContent, /季节性点缀截至 2 月 28 日/)
  find('#season-toggle').click()
  await until(() => !root.dataset.season)
  find('#season-toggle').click()
  await until(() => root.dataset.season === 'christmas')
  find('#motion-toggle').click()
  await until(() => root.dataset.motion === 'reduced')
  assert.equal(find('#season-toggle').getAttribute('aria-disabled'), 'true')
  const style = key => root.style.getPropertyValue('--vora-' + key)
  assert.match(find('#text-size').textContent, /^13 px/)
  assert.equal(style('conversation-size'), '17px')
  assert.ok(!find('#palette-reset'))
  window.Element.prototype.scrollIntoView = () => {}
  find('#text-size').dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'ArrowDown' }))
  await until(() => document.querySelectorAll('[role=option]').length === 7)
  const largest = [...document.querySelectorAll('[role=option]')].at(-1)
  largest.focus()
  largest.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }))
  await until(() => style('text') === '18px')
  assert.equal(style('conversation-size'), '19px')
  input('#hex-accent', 'fe9124')
  await until(() => style('primary') === '#FE9124')
  assert.equal(style('on-primary'), '#000')
  assert.equal(style('bubble'), '')
  find('.appearance-bubbles [aria-label="绿"]').click()
  await until(() => style('bubble') === '#1B8445' && find('.appearance-bubbles [aria-checked=true]').getAttribute('aria-label') === '绿')
  input('#hex-bubble', 'ffd60a')
  await until(() => style('bubble') === '#FFD60A')
  assert.equal(style('on-bubble'), '#111')
  find('#bubble-reset').click()
  await until(() => !style('bubble') && !style('on-bubble'))
  input('#hex-background', '#123456')
  await until(() => style('canvas') === '#123456')
  input('#hex-foreground', '#123457')
  await until(() => find('.appearance-palette [role=status]'))
  input('#hex-foreground', 'invalid')
  await until(() => find('#hex-foreground').getAttribute('aria-invalid') === 'true')
  assert.equal(style('ink'), '#123457')
  find('[aria-label="重置前景色"]').click()
  await until(() => !style('ink') && !find('[aria-label="重置前景色"]'))
  find('#theme [data-value=light]').click()
  await until(() => !style('primary') && !style('canvas'))
  input('#hex-accent', '#123456')
  await until(() => style('on-primary') === '#fff')
  find('#theme [data-value=dark]').click()
  await until(() => style('primary') === '#FE9124')
  assert.equal(style('canvas'), '#123456')
  find('#palette-reset').click()
  await until(() => !style('primary') && !root.hasAttribute('data-custom-background'))
  assert.equal(style('canvas'), '')
  find('.vora-theme-tile').dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }))
  await until(() => root.dataset.wallpaper === 'true')
  assert.equal(plugin.config.wallpaper, 'color:mist')
  assert.match(style('wallpaper'), /^radial-gradient\(.*light-dark\(/)
  assert(root.hasAttribute('data-backdrop'))
  assert.equal(plugin.config.wallpaperVisibility, 70)
  assert.ok(!find('[aria-label="壁纸模糊"]'))
  assert.ok(!find('[aria-label="色相"]'))
  document.querySelectorAll('.vora-theme-tile')[7].click()
  await until(() => plugin.config.wallpaper === 'color:custom')
  const before = style('wallpaper')
  input('[aria-label="色相"]', '200')
  input('[aria-label="饱和度"]', '100')
  await until(() => plugin.config.wallpaperHue === 200 && plugin.config.wallpaperSaturation === 100)
  assert.notEqual(style('wallpaper'), before)
  assert.match(style('wallpaper'), /oklch\(0\.31 0\.064 200\)/)
  assert.equal(plugin.config.wallpaperVisibility, 70)
  document.querySelectorAll('.vora-theme-tile')[8].click()
  await until(() => plugin.config.wallpaper === 'preset:cutout')
  assert.equal(plugin.config.wallpaperVisibility, 40)
  assert.equal(plugin.config.wallpaperHue, 200)
  assert(!root.hasAttribute('data-backdrop'))
  input('[aria-label="背景不透明度"]', '31')
  await until(() => plugin.config.wallpaperVisibility === 69)
  input('[aria-label="壁纸模糊"]', '19')
  await until(() => root.style.getPropertyValue('--vora-wallpaper-blur') === '19px')
  const file = find('input[type=file]')
  Object.defineProperty(file, 'files', { value: [{ size: 8, type: 'image/png', arrayBuffer: async () => Uint8Array.fromBase64(image).buffer }] })
  file.dispatchEvent(new window.Event('change', { bubbles: true }))
  await until(() => plugin.config.wallpaper === 'custom:' + id)
  const action = label => [...document.querySelectorAll('button')].find(node => node.textContent === label)
  action('删除壁纸').click()
  await until(() => action('确认删除'))
  assert.equal(uploads.length, 1)
  action('确认删除').click()
  await until(() => uploads.length === 0 && !root.dataset.wallpaper)
  assert.equal(released, 'blob:mock')
})
