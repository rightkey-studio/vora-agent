import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync, mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openState } from '../apps/host/state.mjs'
import { createRegistry, arrange } from '../packages/plugin-sdk/index.mjs'
import { migrateNavigation } from '../packages/client-api/navigation.mjs'
import { buildClient, checkSource } from './client.mjs'

test('renderer rejects official UI, slots, theme fallbacks and replacement comboboxes', () => {
  for (const sample of ['window.__ModuleLoader__', 'ctx.assistantApps.register', 'var(--dsh-fg)', 'var(--dsw-bg)',
    '.dsh-tab', '[data-dsh-shell]', '<select />', 'role="combobox"', "import '@deepseek-ai/dsh-client-ui'"]) {
    assert.throws(() => checkSource('apps/client/test.jsx', sample), /Legacy/)
  }
  for (const path of ['node_modules/@deepseek-ai/dsh-client-ui/index.js', 'packages/dsh-theme/dsh/client.js', '../packages/client/index.ts']) {
    assert.throws(() => checkSource(path, ''), /Forbidden/)
  }
  checkSource('apps/client/main.jsx', '<Select />')
})

test('the 画布 mode is in a build only when asked for, and the desktop process can tell', async () => {
  using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-client-'))
  for (const canvas of [true, false]) {
    await buildClient(temp.path, { canvas })
    assert.equal(readFileSync(join(temp.path, 'app.mjs'), 'utf8').includes('desktop/canvas/open'), canvas)
    assert.equal(existsSync(join(temp.path, 'canvas-mode')), canvas)
  }
})

test('only what lies on the top band declares an app region, so nothing scrolled behind it stops the window from moving', async () => {
  using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-client-'))
  await buildClient(temp.path, { canvas: true })
  // Later boxes win over earlier ones: the strip has to come before every control.
  assert.match(readFileSync(join(temp.path, 'index.html'), 'utf8'), /<body><div class="window-band"><\/div>/)
  const rules = [...readFileSync(join(temp.path, 'app.css'), 'utf8').matchAll(/([^{}]+)\{([^{}]*app-region:[^{}]*)\}/g)]
  const platforms = ':root:is([data-mac-desktop],[data-windows-titlebar])'
  for (const [, selector] of rules) assert(selector.trim().startsWith(platforms), selector)
  const drags = rules.filter(([, , body]) => /app-region:drag/.test(body)).map(([, selector]) => selector.replace(platforms, '').trim())
  assert.deepEqual(drags, ['.window-band', '.vora-viewer>header'])
})

test('page removal and stale disposers cannot unregister a replacement or notify a former subscriber', () => {
  const registry = createRegistry()
  let calls = 0
  const stop = registry.subscribe(() => calls++)
  for (let n = 0; n < 10; n++) {
    const remove = registry.register({ id: 'dsh-content' })
    assert.throws(() => registry.register({ id: 'dsh-content' }))
    remove()
    const next = registry.register({ id: 'dsh-content' })
    remove()
    assert.equal(registry.getSnapshot().length, 1)
    next()
  }
  stop()
  registry.register({ id: 'partners' })
  assert.equal(calls, 40)
})

test('legacy panel order and hidden pages survive restart without changing the Assistant file', () => {
  using root = mkdtempDisposableSync(join(tmpdir(), 'vora-nav-'))
  const dir = join(root.path, 'plugins', 'assistant')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'navigation.json')
  const apps = { order: ['panel:schedules', 'dsh-content', 'panel:plugins'], placement: { 'panel:plugins': 'more', 'dsh-content': 'hidden' } }
  const json = JSON.stringify({ version: 3, collapsed: { dialogues: true }, apps })
  writeFileSync(file, json)
  const state = openState(root.path)
  try {
    const prefs = state.getNavigation()
    assert.equal(prefs.collapsed.dialogues, true)
    const pages = ['plugins', 'partners', 'dsh-content', 'schedules'].map(id => ({ id }))
    assert.deepEqual(arrange(pages, prefs).map(p => [p.id, p.placement]),
      [['schedules', 'top'], ['dsh-content', 'hidden'], ['plugins', 'more'], ['partners', 'top']])
    prefs.apps.placement.plugins = 'hidden'
    state.saveNavigation(prefs)
    assert.equal(readFileSync(file, 'utf8'), json)
  } finally { state.close() }
  const next = openState(root.path)
  const prefs0 = next.getNavigation()
  assert.equal(prefs0.apps.placement.plugins, 'hidden')
  // The editor used to save every page: what was only the default of its time goes, what the user moved stays.
  const saved = { collapsed: prefs0.collapsed, apps: { order: ['dsh-workbench', 'schedules'], placement: { 'dsh-workbench': 'more', schedules: 'top', plugins: 'top', 'dsh-content': 'top' } } }
  try {
    next.saveNavigation(saved)
    assert.deepEqual(next.getNavigation().apps, { order: saved.apps.order, placement: { 'dsh-content': 'top' } })
    const chosen = { ...saved, apps: { ...saved.apps, placement: { 'dsh-workbench': 'more', schedules: 'top' } } }
    next.saveNavigation(chosen)
    assert.deepEqual(next.getNavigation(), chosen, 'the same places chosen since are kept')
  } finally { next.close() }
  assert.equal(migrateNavigation({ version: 2, collapsed: { partners: true, codex: true }, apps }).collapsed.partners, true)
  assert.throws(() => migrateNavigation({ version: 3, collapsed: {}, apps: { ...apps, order: ['panel:a', 'a'] } }))
  assert.throws(() => migrateNavigation({ version: 4, collapsed: {}, apps }))
})
