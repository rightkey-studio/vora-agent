/** Test the standalone settings and the transcript policy without native commands or network access. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { changedText, disclosures, generalSettings, shortcutOf } from './preferences.mjs'

test('preferences restore after serialization and reject conflicting shortcuts and unknown values', () => {
  const prefs = generalSettings({
    transcript: 'verbose', links: 'browser', codeView: false, sendKey: 'modEnter', foldedReplies: 'final',
    shortcuts: { collapse: 'Shift+KeyB', newChat: 'Shift+KeyB', focus: 'KeyQ' },
  })
  assert.deepEqual(prefs.shortcuts, { collapse: 'Shift+KeyB', newChat: '', settings: '', focus: '' })
  assert.deepEqual(generalSettings(JSON.parse(JSON.stringify(prefs))), prefs)
  assert.deepEqual(generalSettings({ transcript: 'missing', shortcuts: 'no' }), generalSettings())
  assert.equal(shortcutOf({ code: 'KeyB', ctrlKey: true, isComposing: true }), '')
  assert.equal(shortcutOf({ code: 'KeyB', metaKey: true, keyCode: 229 }), '')
})

test('only folded work hides earlier replies and next-input mode folds at a new user message', () => {
  const items = ['user', 'assistant', 'work', 'assistant'].map((kind, key) => ({ kind, key }))
  const settings = generalSettings({ foldedReplies: 'final' })
  assert(disclosures(items, true, settings, new Map()).expanded.get(2).open)
  assert(disclosures(items, false, settings, new Map()).hidden.has(1))
  const expanded = new Map([[2, { current: false, open: true }]])
  assert.equal(disclosures(items, false, settings, expanded).hidden.size, 0)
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
      import { General, GeneralProvider, generalSettings, useGeneral } from './index.jsx'
      const root = createRoot(document.getElementById('root'))
      const props = {toggle: () => window.toggles++, notify: () => {}, showSettings: () => {}}
      function Open() {
        const {openLink} = useGeneral()
        return <button id="open" onClick={() => openLink('https://example.org/')}>open</button>
      }
      function Page() {
        const [preferences, set] = React.useState({lang:'zh', ...generalSettings({links: 'browser'})})
        window.saved = preferences
        return <GeneralProvider {...props} preferences={preferences}>
          <General {...props} lang="zh" preferences={preferences} update={patch => set({...preferences,...patch})} />
          <Open />
        </GeneralProvider>
      }
      window.dispose = () => root.unmount()
      flushSync(() => root.render(<Page />))
    ` }, bundle: true, write: false, format: 'iife', outdir: 'test', minify: true,
    loader: { '.ttf': 'file', '.woff2': 'file' },
  })
  const { window } = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true, runScripts: 'outside-only' })
  t.after(() => { window.dispose?.(); window.close() })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.toggles = 0
  const calls = []
  window.vora = { request: async (method, payload) => calls.push([method, payload.url]) }
  window.eval(built.outputFiles.find(file => file.path.endsWith('.js')).text)
  const find = id => window.document.getElementById(id)
  const press = (element, code, shiftKey = false) => element.dispatchEvent(new window.KeyboardEvent('keydown', {
    key: code.slice(-1), code, ctrlKey: true, shiftKey, bubbles: true, cancelable: true,
  }))
  assert(window.document.querySelector('[aria-label="通知"]').disabled)
  find('general-codeView').click()
  await delay(10)
  assert.equal(window.saved.codeView, false)
  find('open').click()
  assert.deepEqual(calls, [['desktop/openExternal', 'https://example.org/']])
  press(window, 'KeyB')
  assert.equal(window.toggles, 1)
  find('general-shortcuts').click()
  await delay(20)
  find('shortcut-collapse').click()
  await delay(10)
  press(find('shortcut-collapse'), 'KeyB', true)
  await delay(10)
  assert.equal(window.saved.shortcuts.collapse, 'Shift+KeyB')
  assert.equal(window.toggles, 1)
})
