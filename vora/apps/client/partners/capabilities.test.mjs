/** What a partner may use, as creating it and its settings show it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { transformSync } from 'esbuild'
import { JSDOM } from 'jsdom'

const { window } = new JSDOM('<main></main>', { pretendToBeVisual: true, url: 'http://localhost/' })
for (const key of ['window', 'document', 'localStorage', 'Node', 'NodeFilter', 'HTMLFormElement', 'HTMLInputElement', 'HTMLSelectElement', 'DocumentFragment', 'Element', 'HTMLElement', 'CustomEvent', 'Event', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  globalThis[key] = window[key]
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
globalThis.DOMRect = { fromRect: rect => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, ...rect }) }
window.HTMLElement.prototype.scrollIntoView = () => {}
registerHooks({
  load(url, context, next) {
    if (/\.(css|svg|webp|png|woff2|ttf)$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ""' }
    if (!url.endsWith('.jsx')) return next(url, context)
    return { format: 'module', shortCircuit: true, source: transformSync(readFileSync(new URL(url), 'utf8'), { loader: 'jsx', jsx: 'automatic', format: 'esm' }).code }
  },
})
const { act, createElement: h } = await import('react')
const { createRoot } = await import('react-dom/client')
const { UIProvider, ContextMenu } = await import('../../../packages/ui/index.jsx')
const { Capabilities, SYSTEM } = await import('./parts.jsx')
const { REQUESTS } = await import('../groups/Requests.jsx')
const { strings } = await import('../locale.mjs')
const { ABILITIES } = await import('../../../packages/partners/core/partners/abilities.js')

test('what the system lets a partner do is a kind of its own: off, after asking, or always', async t => {
  const place = document.querySelector('main').appendChild(document.createElement('div')), root = createRoot(place), changes = []
  t.after(() => { act(() => root.unmount()); place.remove() })
  const apps = ['内容运营', '技能地图'].map(name => ({ id: name, name, enabled: true }))
  const draw = groups => act(() => root.render(h(UIProvider, null, h(Capabilities, { apps, skills: [], connectors: [], system: { groups, conversations: 'ask', projects: 'ask', partners: 'ask', schedules: 'ask' }, onChange: (...args) => changes.push(args) }))))
  const button = label => [...place.querySelectorAll('button')].find(node => node.textContent === label)
  draw('ask')
  assert.deepEqual([...place.querySelectorAll('[role=radio]')].map(node => node.textContent), ['应用', '技能', '连接器', '系统'])
  assert.ok(button('全部关闭'))
  act(() => button('系统').click())
  assert.deepEqual([...place.querySelectorAll('.setting-item-name')].map(node => node.textContent), ['拉群', '新建对话', '新建项目', '新建伙伴', '设定时任务'])
  assert.ok(!place.querySelector('[role=switch]'), 'each is a choice of three')
  assert.ok(!button('全部开启'))
  assert.equal(place.querySelector('[role=combobox]').textContent, '先问我')
  draw('always')
  assert.equal(place.querySelector('[role=combobox]').textContent, '总是允许')
  act(() => place.querySelector('[role=combobox]').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })))
  assert.deepEqual([...document.querySelectorAll('[role=option]')].map(node => node.textContent), ['关闭', '先问我', '总是允许'])
  act(() => [...document.querySelectorAll('[role=option]')].find(node => node.textContent === '关闭').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
  assert.deepEqual(changes, [['system', ['groups'], 'off']])
  assert.deepEqual(SYSTEM.map(row => row.id), Object.keys(ABILITIES), 'every ability has a row')
  assert.deepEqual([Object.keys(REQUESTS), ...Object.values(strings).map(({ group }) => Object.keys(group.abilities))], Array(3).fill(Object.keys(ABILITIES)), 'and a card, and words')
})
