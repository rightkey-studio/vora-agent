/** Exercise the settings form parts with no host globals or browser launch. */
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'

const { outputFiles } = await build({
  stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
    import React, { act } from 'react'
    import { createRoot } from 'react-dom/client'
    import { UIProvider } from './index.jsx'
    import * as parts from './settings.jsx'
    const root = createRoot(document.querySelector('main'))
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    Object.assign(window, { act, parts, h: React.createElement, render: view => act(() => root.render(<UIProvider>{view}</UIProvider>)) })
  ` }, bundle: true, write: false, format: 'iife', outdir: 'test', loader: { '.ttf': 'file', '.woff2': 'file' },
  define: { 'process.env.NODE_ENV': '"development"' },
})
const { window } = new JSDOM('<main></main>', { pretendToBeVisual: true, runScripts: 'outside-only' })
window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
// React's act falls back to a message channel, which jsdom lacks.
window.MessageChannel = class {
  port1 = {}
  port2 = { postMessage: () => setImmediate(() => this.port1.onmessage?.()) }
}
window.eval(outputFiles.find(file => file.path.endsWith('.js')).text)
const { act, h, parts, render, document } = window
const find = selector => document.querySelector(selector)
const type = (node, value) => act(() => {
  node.focus()
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(node, value)
  node.dispatchEvent(new window.Event('input', { bubbles: true }))
})
afterEach(() => render(null))

test('a number is stored once editing ends and an invalid draft returns to the stored value', async () => {
  const saved = []
  await render(h(parts.NumberField, { id: 'count', label: '数量', value: 5, min: 1, max: 9, onCommit: value => saved.push(value) }))
  const field = find('#count')
  assert.equal(field.type, 'text')
  await type(field, '7')
  assert.deepEqual(saved, [])
  await act(() => field.blur())
  assert.deepEqual(saved, [7])
  for (const invalid of ['12', '', 'a']) {
    await type(field, invalid)
    await act(() => field.blur())
    assert.equal(field.value, '5', invalid)
  }
  assert.deepEqual(saved, [7])
})

test('a text field keeps an invalid draft with its reason and sends only changed text', async () => {
  const saved = []
  await render(h(parts.TextField, { id: 'url', label: '地址', value: 'a', validate: value => value === 'bad' ? '地址无效' : '', onCommit: value => saved.push(value) }))
  await type(find('#url'), 'bad')
  await act(async () => find('#url').blur())
  assert.equal(find('#url').value, 'bad')
  assert.equal(find('small[data-tone=error]').textContent, '地址无效')
  await type(find('#url'), ' a ')
  await act(async () => find('#url').blur())
  await type(find('#url'), 'b')
  await act(async () => find('#url').blur())
  assert.deepEqual(saved, ['b'])
})

test('an unavailable switch stays reachable and never changes', async () => {
  await render(h(parts.Switch, { label: '通知', checked: false, disabled: true, reason: '暂未开放', onChange: assert.fail }))
  const toggle = find('[role=switch]')
  assert.equal(toggle.disabled, false)
  assert.equal(toggle.getAttribute('aria-disabled'), 'true')
  await act(() => toggle.click())
})

test('a reset control appears only for a customised row and an item without details has nothing to open', async () => {
  await render(h('div', null,
    h(parts.SettingRow, { label: '默认' }), h(parts.SettingRow, { label: '强调色', reset: () => {}, resetLabel: '重置强调色' }),
    h(parts.SettingItem, { name: '无详情' }), h(parts.SettingItem, { name: '有详情' }, h('p', { id: 'details' }, '内容'))))
  assert.equal(document.querySelectorAll('.setting-row button').length, 1)
  assert.ok(find('[aria-label=重置强调色]'))
  assert.equal(document.querySelectorAll('button.setting-item-head').length, 1)
  assert.equal(find('#details'), null)
  await act(() => find('button.setting-item-head').click())
  assert.ok(find('#details'))
  assert.equal(find('button.setting-item-head').getAttribute('aria-expanded'), 'true')
})
