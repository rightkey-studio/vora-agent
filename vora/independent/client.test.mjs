import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs'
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

test('only what lies on the top band declares an app region, so nothing scrolled behind it stops the window from moving', async () => {
  using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-client-'))
  await buildClient(temp.path)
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
  const dir = join(root.path, 'data', 'assistant')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'navigation.json')
  const apps = { order: ['panel:schedules', 'dsh-content', 'panel:plugins'], placement: { 'panel:plugins': 'more', 'dsh-content': 'hidden' } }
  const json = JSON.stringify({ version: 3, collapsed: { dialogues: true }, apps })
  writeFileSync(file, json)
  const state = openState(root.path)
  try {
    const prefs = state.getNavigation()
    assert.equal(prefs.collapsed.dialogues, true)
    const pages = ['partners', 'dsh-content', 'schedules'].map(id => ({ id }))
    assert.deepEqual(arrange(pages, prefs).map(p => [p.id, p.placement]),
      [['schedules', 'top'], ['dsh-content', 'hidden'], ['partners', 'top']])
    assert.deepEqual(prefs.apps, { order: ['schedules', 'dsh-content'], placement: { 'dsh-content': 'hidden' } }, 'the plugins page is gone')
    prefs.apps.placement.schedules = 'hidden'
    state.saveNavigation(prefs)
    assert.equal(readFileSync(file, 'utf8'), json)
  } finally { state.close() }
  const next = openState(root.path)
  const prefs0 = next.getNavigation()
  assert.equal(prefs0.apps.placement.schedules, 'hidden')
  // The editor used to save every page: what was only the default of its time goes, what the user moved stays.
  const saved = { collapsed: prefs0.collapsed, apps: { order: ['dsh-workbench', 'plugins', 'schedules'], placement: { 'dsh-workbench': 'top', schedules: 'top', plugins: 'top', 'dsh-content': 'top' } } }
  try {
    for (const plugins of ['top', 'more', 'hidden']) {
      next.saveNavigation({ ...saved, apps: { ...saved.apps, placement: { ...saved.apps.placement, plugins } } })
      assert.deepEqual(next.getNavigation().apps, { order: ['dsh-workbench', 'schedules'], placement: { 'dsh-workbench': 'top', 'dsh-content': 'top' } })
    }
    const chosen = { ...saved, apps: { ...saved.apps, placement: { schedules: 'top' } } }
    next.saveNavigation(chosen)
    assert.deepEqual(next.getNavigation(), chosen, 'the same places chosen since are kept')
    assert.deepEqual(arrange([{ id: 'dsh-content', placement: 'more' }, { id: 'schedules', placement: 'more' }], saved).map(page => page.id), ['schedules', 'dsh-content'], 'a page there is no more is passed over')
  } finally { next.close() }
  assert.equal(migrateNavigation({ version: 2, collapsed: { partners: true, codex: true }, apps }).collapsed.partners, true)
  assert.throws(() => migrateNavigation({ version: 3, collapsed: {}, apps: { ...apps, order: ['panel:a', 'a'] } }))
  assert.throws(() => migrateNavigation({ version: 4, collapsed: {}, apps }))
})
