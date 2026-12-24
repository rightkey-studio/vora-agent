/** Test the standalone settings and the transcript policy without native commands or network access. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { available, changedText, disclosures, generalSettings, shortcutLabel, shortcutOf, shortcuts } from './preferences.mjs'

test('preferences restore after serialization and reject conflicting shortcuts and unknown values', () => {
  const prefs = generalSettings({
    transcript: 'verbose', links: 'browser', codeView: false, suggestions: false, sendKey: 'modEnter', foldedReplies: 'final',
    shortcuts: { collapse: 'Shift+KeyB', newChat: 'Shift+KeyB', focus: 'KeyQ' },
  })
  assert.deepEqual(prefs.shortcuts, { ...shortcuts, collapse: 'Shift+KeyB', newChat: '', toggleRight: '', focus: '' })
  assert.deepEqual(generalSettings(JSON.parse(JSON.stringify(prefs))), prefs)
  assert.deepEqual(generalSettings({ transcript: 'missing', shortcuts: 'no' }), generalSettings())
  assert.equal(generalSettings({ transcript: 'standard' }).transcript, 'compact')
  const legacy = { collapse: 'KeyB', newChat: '', settings: '', focus: '' }
  assert.deepEqual(generalSettings({ shortcuts: legacy }).shortcuts, shortcuts)
  const migrated = generalSettings({ shortcuts: { ...legacy, collapse: '', focus: 'Shift+KeyO', settings: 'KeyD' } })
  assert.deepEqual(migrated.shortcuts, { ...shortcuts, collapse: '', focus: 'Shift+KeyO', openLocal: '', settings: 'KeyD' })
  assert.deepEqual(generalSettings(migrated), migrated)
})

test('native and preview commands follow each platform and keep native menu ownership', async t => {
  let platform, userAgent
  t.mock.getter(navigator, 'platform', () => platform)
  t.mock.getter(navigator, 'userAgent', () => userAgent)
  for (platform of ['MacIntel', 'Win32']) {
    for (const desktop of [true, false]) {
      userAgent = desktop ? 'Chrome/140 Electron/37' : 'Chrome/140'
      const prefs = await import('./preferences.mjs?' + platform + desktop)
      const { shortcuts: defaults } = prefs
      assert.equal(defaults.newChat, desktop ? 'KeyN' : 'Alt+KeyN')
      assert.equal(defaults.collapse, desktop ? 'KeyB' : 'Alt+KeyB')
      assert.equal(defaults.toggleRight, desktop ? 'Alt+KeyB' : 'Shift+KeyB')
      assert.equal(defaults.refreshPage, desktop ? 'KeyR' : platform === 'Win32' ? 'Alt+KeyR' : undefined)
      assert.equal(prefs.nativeMenuShortcut('KeyN'), desktop)
      assert.equal(prefs.nativeMenuShortcut('Comma'), desktop)
      assert.equal(prefs.nativeMenuShortcut('KeyW'), false)
      assert.equal(prefs.available('KeyN', 'focus'), false)
      assert.equal(prefs.available('KeyW', 'focus'), false)
      assert.equal(prefs.available('Comma', 'focus'), false)
      assert.deepEqual(prefs.generalSettings({ shortcuts: defaults }).shortcuts, defaults)
      assert.equal('fork' in defaults || 'archive' in defaults, false)
      const used = new Set()
      for (const [action, chord] of Object.entries(defaults)) {
        if (!chord) continue
        assert(prefs.available(chord, action), action)
        assert(!used.has(chord), action)
        used.add(chord)
        const code = chord.split('+').at(-1)
        const metaKey = platform === 'MacIntel' && code !== 'Backquote'
        const event = { code, ctrlKey: !metaKey, metaKey, shiftKey: chord.includes('Shift+'), altKey: chord.includes('Alt+') }
        assert.equal(prefs.shortcutOf(event), chord)
      }
    }
  }
})

test('shortcuts ignore IME, repeated keys, system editing and AltGr input', () => {
  const key = { code: 'KeyN', metaKey: true, altKey: true, key: 'Dead' }
  assert.equal(shortcutOf(key, true), 'Alt+KeyN')
  assert.equal(shortcutOf({ ...key, code: 'KeyE' }, true), '')
  for (const guard of [{ isComposing: true }, { keyCode: 229 }, { ctrlKey: true }, { repeat: true }]) {
    assert.equal(shortcutOf({ ...key, ...guard }, true), '')
  }
  assert.equal(shortcutOf({ code: 'KeyK', ctrlKey: true, altKey: true, getModifierState: key => key === 'AltGraph' }, false), '')
  assert.equal(shortcutOf({ code: 'KeyK', metaKey: true }, false), '')
  assert.equal(shortcutOf({ code: 'KeyK', ctrlKey: true }, true), '')
  assert.equal(shortcutOf({ code: 'KeyK' }, false), '')
  for (const code of ['KeyC', 'KeyV', 'KeyX', 'KeyA', 'KeyZ', 'Shift+KeyZ', 'Digit0', 'Enter', 'Shift+Enter', 'Escape']) {
    assert.equal(available(code), false, code)
  }
  assert.equal(shortcutLabel('Alt+KeyN', true), '⌥ ⌘ N')
  assert.equal(shortcutLabel('Shift+KeyO', true), '⇧ ⌘ O')
  assert.equal(shortcutLabel('Alt+Comma', false), 'Ctrl + Alt + ,')
  assert.equal(shortcutLabel('Slash', false), 'Ctrl + /')
  assert.equal(shortcutLabel('', true), '')
})

test('work stays folded until it is opened, and folded work hides earlier replies', () => {
  const items = ['user', 'assistant', 'work', 'assistant'].map((kind, key) => ({ kind, key }))
  const settings = generalSettings({ foldedReplies: 'final' })
  assert.equal(disclosures(items, true, settings, new Map()).expanded.get(2).open, false)
  assert(disclosures(items, true, settings, new Map([[2, { current: true, open: true }]])).expanded.get(2).open)
  assert(disclosures(items, false, settings, new Map()).hidden.has(1))
  const expanded = new Map([[2, { current: false, open: true }]])
  assert.equal(disclosures(items, false, settings, expanded).hidden.size, 0)
  settings.transcript = 'verbose'
  assert(disclosures(items, true, settings, new Map()).expanded.get(2).open)
  settings.collapseSteps = 'nextInput'
  assert(disclosures(items, false, settings, new Map()).expanded.get(2).open)
  assert(disclosures([...items, { kind: 'user', key: 4 }], true, settings, new Map()).hidden.has(1))
  const step = { use: { content: { name: 'edit', arguments: { file_path: 'demo', old_string: 'a', new_string: 'b' } } }, result: { content: {} } }
  assert.deepEqual(changedText(step), { path: 'demo', old: 'a', next: 'b' })
  step.result.content.isError = true
  assert.equal(changedText(step), null)
})

test('the general page saves toggles and keyboard changes, preserving the disabled notification placeholder', async t => {
  const built = await build({
    stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { flushSync } from 'react-dom'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { Conversation, General, GeneralProvider, generalSettings, useGeneral } from './index.jsx'
      const root = createRoot(document.getElementById('root'))
      function Open() {
        const {openLink} = useGeneral()
        return <button id="open" onClick={() => ['https://example.org/', 'http://127.0.0.1:3000/', 'http://192.168.1.2/'].forEach(openLink)}>open</button>
      }
      function Page() {
        const [preferences, set] = React.useState({lang:'zh', ...generalSettings({links: 'browser'})})
        window.saved = preferences
        const update = patch => set({...preferences,...patch})
        return <GeneralProvider notify={() => {}} onPage={page => window.pages.push(page.url)} preferences={preferences} update={update} onCommand={action => { if (action === 'collapse') window.toggles++ }}>
          <General lang="zh" preferences={preferences} update={update} />
          <Conversation lang="zh" preferences={preferences} update={update} />
          <Open />
        </GeneralProvider>
      }
      window.dispose = () => root.unmount()
      flushSync(() => root.render(<UIProvider><Page /></UIProvider>))
    ` }, bundle: true, write: false, format: 'iife', outdir: 'test', minify: true,
    loader: { '.ttf': 'file', '.woff2': 'file' },
  })
  const { window } = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true, runScripts: 'outside-only' })
  t.after(() => { window.dispose?.(); window.close() })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.toggles = 0
  window.pages = []
  const calls = []
  window.vora = { request: async (method, payload) => calls.push([method, payload.url]) }
  window.eval(built.outputFiles.find(file => file.path.endsWith('.js')).text)
  const find = id => window.document.getElementById(id)
  const press = (element, code, modifiers) => {
    for (const type of ['keydown', 'keyup']) element.dispatchEvent(new window.KeyboardEvent(type, {
      key: code.slice(-1), code, ctrlKey: true, ...modifiers, bubbles: true, cancelable: true,
    }))
  }
  const notifications = window.document.querySelector('[role=switch][aria-label="通知"]')
  assert.equal(notifications.getAttribute('aria-disabled'), 'true')
  notifications.click()
  await delay(10)
  assert.equal(notifications.getAttribute('aria-checked'), 'false')
  find('general-codeView').click()
  await delay(10)
  assert.equal(window.saved.codeView, false)
  assert.equal(window.saved.suggestions, true)
  find('general-suggestions').click()
  await delay(10)
  assert.equal(window.saved.suggestions, false)
  find('open').click()
  // A page served on this computer opens beside the chat even when the web opens outside.
  assert.deepEqual(calls, [['desktop/openExternal', 'https://example.org/'], ['desktop/openExternal', 'http://192.168.1.2/']])
  assert.deepEqual([...window.pages], ['http://127.0.0.1:3000/'])
  press(window, 'KeyB', { altKey: true })
  assert.equal(window.toggles, 1)
  find('general-shortcuts').click()
  await delay(20)
  find('shortcut-collapse').click()
  await delay(10)
  press(find('shortcut-collapse'), 'KeyD', { shiftKey: true })
  await delay(10)
  assert.equal(window.saved.shortcuts.collapse, 'Shift+KeyD')
  assert.equal(window.toggles, 1)
})
