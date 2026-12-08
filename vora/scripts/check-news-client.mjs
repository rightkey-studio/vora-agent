import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { JSDOM, VirtualConsole } from 'jsdom'
import { assistantAppsFixture } from './assistant-apps-fixture.mjs'
import { NewsStore, json } from '../packages/dsh-news/dsh/store.js'
import { NewsEngine } from '../packages/dsh-news/dsh/engine.js'
import { NewsDomain } from '../packages/dsh-news/dsh/domain.js'
import { createSettingsStore } from '../packages/dsh-news/dsh/settings-store.js'
const virtualConsole = new VirtualConsole()
virtualConsole.forwardTo(console, { jsdomErrors: ['unhandled-exception', 'not-implemented'] })
// JSDOM cannot parse scoped Tailwind CSS; actual layout and theme are checked in Chromium.
const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
  virtualConsole,
})
for (const key of [
  'window',
  'document',
  'HTMLElement',
  'HTMLInputElement',
  'Element',
  'Node',
  'NodeFilter',
  'DocumentFragment',
  'Event',
  'MouseEvent',
  'KeyboardEvent',
  'CustomEvent',
  'URLSearchParams',
  'StorageEvent',
  'MutationObserver',
  'getComputedStyle',
])
  globalThis[key] = dom.window[key]
for (const key of Object.getOwnPropertyNames(dom.window).filter((key) =>
  /^(HTML.*Element|SVGElement|PointerEvent|FocusEvent)$/.test(key),
))
  globalThis[key] = dom.window[key]
globalThis.sessionStorage = dom.window.sessionStorage
globalThis.localStorage = dom.window.localStorage
globalThis.IS_REACT_ACT_ENVIRONMENT = true
dom.window.matchMedia = () => ({matches:false,addEventListener(){},removeEventListener(){}})
HTMLElement.prototype.scrollTo = function() {}
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window)
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window)
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.IntersectionObserver = class {
  observe() {}
  disconnect() {}
}
HTMLElement.prototype.scrollIntoView = function () {}
HTMLElement.prototype.hasPointerCapture = () => false
HTMLElement.prototype.setPointerCapture = function () {}
HTMLElement.prototype.releasePointerCapture = function () {}
const require = createRequire(import.meta.url),
  React = require('react'),
  { act } = React,
  { createRoot } = require('react-dom/client')
let client
window.__ModuleLoader__ = {
  load({ factory }) {
    client = factory(require)
  },
}
new Function('window', readFileSync(new URL('../packages/dsh-news/dsh/client.js', import.meta.url), 'utf8'))(
  window,
)
const dir = realpathSync(mkdtempSync(join(tmpdir(), 'news-client-'))),
  store = new NewsStore(join(dir, 'news.sqlite'))
const settingsStore = createSettingsStore(join(dir, 'config.json')),
  engine = new NewsEngine({}, store, {
    settings: () => settingsStore.read('dsh-news').value,
    model: { close() {} },
  }),
  domain = new NewsDomain(engine, { settingsStore })
// No worker starts in a UI test. Only read and reversible settings/bookmark writes reach this fixture.
engine.tick = () => {}
engine.wake = () => {}
const source = store.sources()[0],
  id = store.ingest(source, {
    title: 'Fixture original',
    url: 'https://example.com/fixture',
    bodyText: 'fixture',
  }).id
store.saveAnalysis(
  id,
  1,
  { prefilter: { receiptId: null } },
  {
    relevance: 'pass',
    selected: true,
    titleZh: '隔离测试：模型发布',
    summaryZh: '用于验证页面回读的隔离样本。',
    category: 'ai-models',
    tags: ['模型发布'],
    score: 80,
    subjects: ['openai'],
  },
)
store.run('UPDATE articles SET visible_after=? WHERE id=?', Date.now() - 1, id)
const apps = await assistantAppsFixture(window),
  root = createRoot(document.getElementById('app')),
  disposers = [],
  requests = []
let registration
const call = async (_channel, endpoint, payload) => {
  requests.push(endpoint)
  try {
    return { ok: true, value: await domain.dispatch(endpoint, payload) }
  } catch (error) {
    return { ok: false, error: { message: error.message } }
  }
}
const scope = {
  connection: { rpc: { call } },
  assistantApps: {
    ...apps,
    register(app) {
      registration = app
      return () => {}
    },
  },
  effect(fn) {
    disposers.push(fn())
  },
}
await act(async () =>
  client.apply({
    inject(_deps, run) {
      run(scope)
    },
  }),
)
assert.equal(registration.order, 40)
assert.equal(registration.label, '资讯热点')
assert.equal(registration.companionConversation, true)
const settle = () => new Promise((resolve) => setTimeout(resolve, 20))
await act(async () => {
  root.render(React.createElement(registration.component))
  await settle()
})
const click = async (text) => {
  const element = [...document.querySelectorAll('button,a')].find((el) => el.textContent?.trim() === text)
  assert.ok(element, 'button ' + text)
  await act(async () => {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    await settle()
  })
}
try {
  await act(async()=>{await settle();await settle()})
  assert.match(document.body.textContent, /隔离测试：模型发布/)
  assert.ok(document.querySelector('article[data-item-id]'), 'upstream feed card renders')
  await click('隔离测试：模型发布')
  assert.match(document.body.textContent, /打开原文/)
  await click('返回')
  await act(async()=>{document.querySelector('button[aria-label="收藏"]').click();await settle()})
  assert.equal(store.article(id).starred, 1)
  await click('运行管理')
  assert.match(document.body.textContent, /OpenAI News/)
  await click('流程与提示词')
  assert.ok(document.querySelector('[aria-label="提示词正文"]'))
  const combo=document.querySelector('[role="combobox"]')
  await act(async()=>{combo.focus();combo.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));await settle()})
  assert.ok(document.querySelector('[role="listbox"]'))
  await act(async()=>{document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await settle()})
  assert.equal(document.querySelector('[role="listbox"]'),null)
  await click('模型与设置')
  assert.match(document.body.textContent,/默认跟随主会话/)
  assert.ok(document.querySelector('input[type="password"]'))
  assert.equal(document.querySelector('select'),null)
  await click('运行')
  assert.match(document.body.textContent,/调用回执/)
  assert.deepEqual(requests.filter(e=>/collect|generate|reprocess|evaluations\/create|sources\/probe/.test(e)),[])
  // A reason dialog hands focus back with a ring only if its opener showed one (KB-198). jsdom treats
  // :focus-visible as :focus, so Chromium's judgment (a ring only after keyboard use) is emulated here.
  let keyboardUse = false
  const focusCalls = [], nativeFocus = HTMLElement.prototype.focus, nativeMatches = Element.prototype.matches
  Element.prototype.matches = function (selector) { return selector === ':focus-visible' ? keyboardUse && this === document.activeElement : nativeMatches.call(this, selector) }
  HTMLElement.prototype.focus = function (options) { if (this !== document.activeElement) focusCalls.push({ element: this, options }); return nativeFocus.call(this, options) }
  try {
    await act(async()=>{document.querySelector('a[href="/admin/sources"]').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,button:0}));await settle()})
    await act(async()=>{document.querySelector('a[href^="/admin/sources/"]:not([href$="/new"])').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,button:0}));await settle()})
    const pause = [...document.querySelectorAll('button')].find(el => /^(暂停|恢复)$/.test(el.textContent.trim()))
    assert.ok(pause, 'source page offers pause or resume')
    for (const ring of [false, true]) {
      keyboardUse = ring
      await act(async()=>{pause.focus();pause.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:ring ? 0 : 1}));await settle()})
      assert.ok(document.querySelector('[role="dialog"]'), 'pause asks for a reason')
      await act(async()=>{document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));await settle()})
      // The panel unmounts when the act above flushes, and Radix hands focus back a task later.
      await act(settle)
      assert.equal(document.querySelector('[role="dialog"]'), null)
      assert.ok(document.activeElement === pause, 'focus returns to the opener')
      assert.equal(focusCalls.findLast(entry => entry.element === pause)?.options?.focusVisible, ring, ring ? 'a keyboard open hands focus back with a ring' : 'Escape after a pointer open lights nothing up')
    }
    // Selects and menus hand focus back the way their trigger was opened (KB-198).
    const combo = document.querySelector('[role="combobox"]')
    for (const ring of [true, false]) {
      await act(async()=>{combo.focus();combo.dispatchEvent(ring ? new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}) : new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:0,pointerType:'mouse'}));await settle()})
      assert.ok(document.querySelector('[role="listbox"]'), 'the Select opens')
      await act(async()=>{document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));await settle()})
      await act(settle)
      assert.equal(document.querySelector('[role="listbox"]'), null)
      assert.ok(document.activeElement === combo, 'focus returns to the Select trigger')
      assert.equal(focusCalls.findLast(entry => entry.element === combo)?.options?.focusVisible, ring, ring ? 'a keyboard-opened Select hands focus back with a ring' : 'Escape after a pointer open hands focus back without a ring')
    }
  } finally {
    Element.prototype.matches = nativeMatches
    HTMLElement.prototype.focus = nativeFocus
  }
  console.log('news client checks passed: upstream feed/detail/admin, persisted bookmarks, Radix keyboard/Esc, private settings and read-only navigation')

} finally {
  await act(async () => {
    root.unmount()
    for (const dispose of disposers.reverse()) dispose?.()
    await settle()
  })
  await engine.close()
  store.close()
  dom.window.close()
  rmSync(dir, { recursive: true, force: true })
}
