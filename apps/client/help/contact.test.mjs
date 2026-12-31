/** 联系我们 against a main process that answers, fails and answers in part. */
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { transformSync } from 'esbuild'
import { JSDOM } from 'jsdom'

const { window } = new JSDOM('<main></main>', { pretendToBeVisual: true })
for (const key of ['window', 'document', 'Node', 'NodeFilter', 'HTMLFormElement', 'HTMLInputElement', 'HTMLSelectElement', 'DocumentFragment', 'Element', 'HTMLElement', 'CustomEvent', 'Event', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) globalThis[key] = window[key]
globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
registerHooks({
  load(url, context, next) {
    if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }
    if (!url.endsWith('.jsx')) return next(url, context)
    return { format: 'module', shortCircuit: true, source: transformSync(readFileSync(new URL(url), 'utf8'), { loader: 'jsx', format: 'esm' }).code }
  },
})
const { act, createElement: h } = await import('react')
const { createRoot } = await import('react-dom/client')
const { UIProvider } = await import('../../../packages/ui/index.jsx')
const { Contact } = await import('./Contact.jsx')

test('What cannot be read is asked for again: the whole list, then the one code that is missing', async t => {
  t.mock.method(console, 'error', () => {})
  const copied = [], asked = []
  let answer = () => Promise.reject(new Error('offline'))
  window.vora = { request: path => { asked.push(path); return answer() } }
  Object.defineProperty(globalThis.navigator, 'clipboard', { configurable: true, value: { writeText: async value => { copied.push(value) } } })
  const email = { code: 'vora_mail', kind: 'email', label: '客服邮箱', description: '', value: 'service@vora.example', image: null }
  const group = { code: 'vora_group', kind: 'qr', label: '用户群', description: '扫码加入', value: '', image: null }
  const root = createRoot(document.querySelector('main'))
  await act(() => root.render(h(UIProvider, null, h(Contact, { lang: 'zh', open: true, onOpenChange() {} }))))
  const panel = () => document.querySelector('.contact'), press = name => act(async () => { [...panel().querySelectorAll('button')].find(({ textContent }) => textContent === name).click() })
  assert.match(panel().textContent, /联系方式没能读取/)

  answer = async () => [email, group]
  await press('重试')
  assert.match(panel().textContent, /客服邮箱service@vora\.example.*二维码没能读取/)
  assert.equal(panel().querySelector('img'), null)
  await press('复制')
  assert.deepEqual(copied, ['service@vora.example'])
  assert.match(panel().textContent, /已复制/)

  answer = async () => [email, { ...group, image: 'data:image/png;base64,AA==' }]
  await press('重试')
  assert.equal(panel().querySelector('img').alt, '用户群')
  assert.deepEqual(asked, Array(3).fill('desktop/contacts'))
  await act(() => root.unmount())
})
