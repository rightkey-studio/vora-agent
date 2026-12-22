/** Exercise shortcuts in an isolated React document, without a browser, IPC or user settings. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'

const { outputFiles } = await build({
  stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
    import React from 'react'
    import { createRoot } from 'react-dom/client'
    import { GeneralProvider, General, generalSettings } from './index.jsx'
    import { Dialog, UIProvider } from '../../../packages/ui/index.jsx'
    const root = createRoot(document.getElementById('root'))
    const onCommand = action => { window.commands.push(action); return action !== 'closePage' }
    function Page() {
      const [preferences, set] = React.useState({lang: window.lang, ...generalSettings({sendKey:'modEnter'})})
      const [settings, open] = React.useState(false)
      window.saved = preferences
      const update = patch => set(previous => ({...previous, ...patch}))
      return <GeneralProvider {...{ preferences, update, onCommand }}>
        <textarea id="compose" onKeyDown={() => window.typed++} />
        <button id="settings" onClick={() => open(true)}>Settings</button>
        <Dialog title="Settings" className="preferences" open={settings} onOpenChange={open}>
          <General {...{ lang: window.lang, preferences, update }} />
        </Dialog>
      </GeneralProvider>
    }
    window.dispose = () => root.unmount()
    root.render(<UIProvider><Page /></UIProvider>)
  ` },
  bundle: true, write: false, format: 'iife', outdir: 'test', minify: true,
  loader: { '.ttf': 'file', '.woff2': 'file' },
})
const source = outputFiles.find(file => file.path.endsWith('.js')).text

async function until(check) {
  for (let n = 0; n < 100; n++) {
    if (check()) return
    await delay(10)
  }
  assert.fail('Timed out waiting for ' + check)
}

async function mount(t, lang = 'zh') {
  const { window } = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true, runScripts: 'outside-only' })
  const { document } = window
  t.after(() => { window.dispose?.(); window.close() })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.HTMLElement.prototype.scrollIntoView = () => {}
  window.lang = lang
  window.commands = []
  window.typed = 0
  Object.defineProperty(window.navigator, 'userAgent', { value: 'Electron/42' })
  window.eval(source)
  const find = selector => document.querySelector(selector)
  const id = name => document.getElementById(name)
  const click = async name => {
    await until(() => id(name))
    id(name).click()
    await delay(15)
  }
  function key(name, code, opts = {}, type = 'keydown') {
    const target = id(name)
    return target.dispatchEvent(new window.KeyboardEvent(type, {
      code, key: code.replace('Key', ''), ctrlKey: code !== 'Escape', bubbles: true, cancelable: true, ...opts,
    }))
  }
  async function search(text) {
    const input = id('shortcuts-search')
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, text)
    input.dispatchEvent(new window.Event('input', { bubbles: true }))
    await delay(10)
  }
  await until(() => id('compose'))
  await delay(20)
  return { window, document, click, id, find, key, search }
}

test('global dispatch consumes only handled commands and leaves composition and native shortcuts alone', async t => {
  const { window, id, key } = await mount(t)
  assert.equal(key('compose', 'Enter', { altKey: true }), false)
  assert.deepEqual(window.commands, ['fullscreen'])
  assert.equal(window.typed, 0)
  assert.equal(key('compose', 'KeyW'), true)
  assert.equal(key('compose', 'KeyN'), true)
  assert.equal(key('compose', 'Comma'), true)
  assert.equal(key('compose', 'KeyB', { isComposing: true }), true)
  id('compose').dispatchEvent(new window.Event('compositionstart'))
  assert.equal(key('compose', 'Slash'), true)
  id('compose').dispatchEvent(new window.Event('compositionend'))
  assert.deepEqual(window.commands, ['fullscreen', 'closePage'])
  assert.equal(key('compose', 'Slash'), false)
  await until(() => id('shortcuts-search'))
  // The close button's tooltip leaves once focus has settled in the search field.
  await until(() => window.document.activeElement === id('shortcuts-search') && !window.document.querySelector('[role=tooltip]'))
  assert.equal(key('shortcuts-search', 'KeyB'), true)
  key('shortcuts-search', 'Escape')
  await until(() => !id('shortcuts-search'))
  assert.equal(key('compose', 'KeyB'), false)
  assert.deepEqual(window.commands, ['fullscreen', 'closePage', 'collapse'])
})

test('the settings dialog survives search, recording, conflicts, confirmation and Escape', async t => {
  const { window, document, id, find, key, click, search } = await mount(t)
  await click('settings')
  await click('general-shortcuts')
  await until(() => document.activeElement === id('shortcuts-search'))
  await search('new session')
  assert(id('shortcut-newChat'))
  assert(!id('shortcut-collapse'))
  await search('没有这个操作')
  assert(find('.vora-shortcuts [role=status]'))
  await search('')
  await click('shortcut-focus')
  key('shortcut-focus', 'KeyB')
  key('shortcut-focus', 'KeyB', {}, 'keyup')
  await until(() => find('.shortcut-edit [role=alert]')?.textContent.includes('折叠导航'))
  assert.equal(window.saved.shortcuts.focus, '')
  key('shortcut-focus', 'Escape')
  await until(() => id('shortcut-focus').getAttribute('aria-pressed') === 'false')
  assert(find('.vora-shortcuts'))
  await click('shortcut-focus')
  key('shortcut-focus', 'KeyJ', { isComposing: true })
  key('shortcut-focus', 'KeyJ', {}, 'keyup')
  assert.equal(window.saved.shortcuts.focus, '')
  key('shortcut-focus', 'KeyJ')
  assert.equal(window.saved.shortcuts.focus, '')
  key('shortcut-focus', 'KeyJ', {}, 'keyup')
  await until(() => window.saved.shortcuts.focus === 'KeyJ')
  await click('shortcut-focus')
  await click('shortcut-focus-clear')
  await until(() => id('shortcuts-reset').disabled)
  await click('shortcut-collapse')
  await click('shortcut-collapse-clear')
  assert.equal(window.saved.shortcuts.collapse, '')
  await click('shortcuts-reset')
  await click('shortcuts-confirm')
  await until(() => window.saved.shortcuts.collapse === 'KeyB')
  assert.equal(window.saved.sendKey, 'modEnter')
  assert(find('.preferences'))
  key('shortcuts-search', 'Escape')
  await until(() => !find('.vora-shortcuts'))
  assert(find('.preferences'))
})

test('English reference can be opened inside settings and searched by Chinese name', async t => {
  const { id, click, key, search } = await mount(t, 'en')
  await click('settings')
  assert.equal(key('general-shortcuts', 'Slash'), false)
  await until(() => id('shortcuts-search'))
  await search('会话')
  assert(id('shortcut-newChat').textContent.includes('New session'))
  assert(!id('shortcut-terminal'))
})
