/** Exercise the shared controls with no host globals, desktop IPC or browser launch. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { transformSync } from 'esbuild'
import { JSDOM } from 'jsdom'

const dom = new JSDOM('<main></main>', { pretendToBeVisual: true })
const { window } = dom
for (const key of ['window', 'document', 'Node', 'NodeFilter', 'HTMLFormElement', 'HTMLInputElement', 'HTMLSelectElement', 'DocumentFragment', 'Element', 'HTMLElement', 'CustomEvent', 'Event', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  globalThis[key] = window[key]
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
registerHooks({
  load(url, context, next) {
    if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }
    if (!url.endsWith('.jsx')) return next(url, context)
    const source = transformSync(readFileSync(new URL(url), 'utf8'), { loader: 'jsx', format: 'esm' }).code
    return { format: 'module', shortCircuit: true, source }
  },
})
const { act, createElement: h } = await import('react')
const { createRoot } = await import('react-dom/client')
const { UIProvider, Composer, Button, ClippedText, Dialog, Input, Message, Select, ToolCard } = await import('./index.jsx')

test('the composer preserves composition and modified Enter and submits ordinary Enter once', async () => {
  const root = createRoot(document.querySelector('main'))
  const drafts = []
  let sends = 0
  await act(() => root.render(h(UIProvider, null,
    h(Composer, { id: 'draft', value: '你好', onChange: value => drafts.push(value), onSend: () => sends++ }),
    h(Message, { role: 'user' }, '你好'), h(ToolCard, { title: '读取文件' }, '预览'))))
  const field = document.getElementById('draft')
  const key = options => field.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'Enter', ...options }))
  await act(() => {
    field.value = '更新'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    key({ isComposing: true })
    key({ shiftKey: true })
  })
  assert.deepEqual(drafts, ['更新'])
  assert.equal(sends, 0)
  await act(() => { key({}) })
  assert.equal(sends, 1)
  assert.equal(document.querySelector('article[data-role=user]').textContent, '你好')
  assert.ok(document.querySelector('details > summary'))
  await act(() => root.unmount())
})

test('a pending action retains focus and Select uses an accessible trigger', async () => {
  const root = createRoot(document.querySelector('main'))
  await act(() => root.render(h('div', null,
    h(Button, { busy: true, onClick: assert.fail }, '保存'),
    h(Select, { options: [{ value: 'a', label: '中文' }], value: 'a', 'aria-label': '语言' }))))
  const button = document.querySelector('button')
  button.focus()
  button.click()
  assert.equal(document.activeElement, button)
  assert.equal(button.getAttribute('aria-busy'), 'true')
  assert.equal(document.querySelector('[role=combobox]').getAttribute('aria-label'), '语言')
  await act(() => root.unmount())
})

test('Escape closes the dialog while a tooltip inside it is visible', async () => {
  const root = createRoot(document.querySelector('main'))
  const changes = []
  await act(() => root.render(h(UIProvider, null,
    h(Dialog, { open: true, title: '快捷键', closeLabel: '关闭快捷键', onOpenChange: open => changes.push(open) }, '内容'))))
  const close = document.querySelector('[aria-label=关闭快捷键]')
  await act(() => {
    document.querySelector('[role=dialog]').focus()
    close.focus()
  })
  const tooltip = document.querySelector('[role=tooltip]')
  assert.match(tooltip.textContent, /关闭快捷键Esc/)
  assert.equal(close.getAttribute('aria-describedby'), tooltip.id)
  await act(() => { close.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) })
  assert.deepEqual(changes, [false])
  assert.equal(document.querySelector('[role=tooltip]'), null)
  await act(() => root.unmount())
})

test('a tooltip repeats visible text only while it is cut off, and stays away from an open popup and a returned focus', async () => {
  const root = createRoot(document.querySelector('main'))
  const shown = async (control, from = '#other') => {
    await act(() => {
      if (from) document.querySelector(from).focus()
      control.focus()
    })
    const label = document.querySelector('[role=tooltip]')?.textContent ?? null
    await act(() => control.blur())
    return label
  }
  await act(() => root.render(h(UIProvider, null,
    h('input', { id: 'other' }),
    h(ClippedText, { id: 'line', tabIndex: 0, text: '一行文字' }),
    h(Button, { id: 'more', size: 'icon', 'aria-label': '更多', 'aria-haspopup': 'menu', 'aria-expanded': false }))))
  const line = document.querySelector('#line')
  assert.equal(await shown(line), null)
  Object.defineProperty(line, 'scrollWidth', { value: 200 })
  Object.defineProperty(line, 'clientWidth', { value: 100 })
  assert.equal(await shown(line), '一行文字')
  const more = document.querySelector('#more')
  assert.equal(await shown(more), '更多')
  // A closing dialog or menu hands the focus back from no other control.
  assert.equal(await shown(more, null), null)
  more.setAttribute('aria-expanded', 'true')
  assert.equal(await shown(more), null)
  await act(() => root.unmount())
})

test('closing a dialog whose field takes the focus on mount returns it to the control that opened it', async () => {
  const root = createRoot(document.querySelector('main'))
  const page = open => h(UIProvider, null, h('button', { id: 'opener' }, '打开'), h(Dialog, { open, title: '新建', onOpenChange() {} }, h('input', { id: 'name', autoFocus: true })))
  await act(() => root.render(page(false)))
  document.getElementById('opener').focus()
  await act(() => root.render(page(true)))
  assert.equal(document.activeElement.id, 'name')
  await act(() => root.render(page(false)))
  // The focus is handed back once the content has left.
  for (let i = 0; i < 100 && document.activeElement === document.body; i++) await act(() => new Promise(done => setTimeout(done, 10)))
  assert.equal(document.activeElement.id, 'opener')
  await act(() => root.unmount())
})

test('a dialog opened as another closes keeps the focus the closing one would hand back', async () => {
  const root = createRoot(document.querySelector('main'))
  const field = id => h(Input, { id, autoFocus: true })
  const page = shown => h(UIProvider, null, h('button', { id: 'opener' }, '打开'),
    shown && h(Dialog, { key: shown, open: true, title: shown, onOpenChange() {} }, field(shown)))
  await act(() => root.render(page(null)))
  document.getElementById('opener').focus()
  await act(() => root.render(page('first')))
  await act(() => root.render(page('second')))
  await act(() => new Promise(resolve => setTimeout(resolve, 20)))
  assert.equal(document.activeElement.id, 'second')
  await act(() => root.unmount())
})

test('a field with autoFocus keeps the focus in a dialog opened over another', async () => {
  const root = createRoot(document.querySelector('main'))
  const page = inner => h(UIProvider, null, h(Dialog, { open: true, title: '设置', onOpenChange() {} },
    h('button', { id: 'edit' }, '编辑'),
    h(Dialog, { open: inner, title: '编辑', onOpenChange() {} }, h('input', { id: 'first' }), h(Input, { id: 'wanted', autoFocus: true }))))
  await act(() => root.render(page(false)))
  document.getElementById('edit').focus()
  await act(() => root.render(page(true)))
  assert.equal(document.activeElement.id, 'wanted')
  await act(() => root.render(page(false)))
  await act(() => new Promise(resolve => setTimeout(resolve, 20)))
  assert.equal(document.activeElement.id, 'edit')
  await act(() => root.unmount())
})
