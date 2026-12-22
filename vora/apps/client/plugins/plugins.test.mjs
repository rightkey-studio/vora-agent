/** Plugin page interaction, closed IPC surface and native installation approval. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { checkSource } from '../../../independent/client.mjs'
import { pluginOperations, pluginExamples } from '../../../packages/client-api/plugins.mjs'
import { choosePlugin } from '../../desktop/plugin-install.mjs'
import { preferencesClientPlugin } from '../preferences/build.mjs'
import { pluginsClientPlugin } from './build.mjs'

test('the plugin broker rejects path injection and arbitrary RPC selection', () => {
  for (const [operation, validate] of Object.entries(pluginOperations)) {
    assert(validate(pluginExamples[operation]), operation)
    assert(!validate({ ...pluginExamples[operation], trusted: true }))
  }
  assert(!pluginOperations['plugins/inspect']({ path: '../local' }))
  assert(!pluginOperations['plugins/install']({ path: '/local', digest: 'forged' }))
  assert(!pluginOperations['plugins/remove']({ name: '@dsh-plugins/../../other' }))
  assert(!pluginOperations['plugins/remove']({ name: 'include:office-kit' }))
  assert(pluginOperations['plugins/toggle']({ name: 'include:office-kit', enabled: false }))
  assert(pluginOperations['plugins/toggle']({ name: 'include:session.log_1', enabled: true }))
  for (const bad of ['include:', 'include:../agent', 'include:a..b', 'include:a/b', 'include:UPPER', 'other:office-kit', '@deepseek-ai/dsh-agent']) {
    assert(!pluginOperations['plugins/toggle']({ name: bad, enabled: false }), bad)
  }
  assert(!pluginOperations['plugins/context']({ channel: '/arbitrary', method: 'context/usage', payload: {} }))
  assert(!pluginOperations['plugins/config']({ ...pluginExamples['plugins/config'], config: JSON.parse('{"__proto__":"x"}') }))
})

test('a cancelled native dialog never calls the installer', async () => {
  const calls = []
  const signal = AbortSignal.timeout(5000)
  const setup = {
    window: {}, signal, supervisor: { request(operation) { calls.push(operation); return { compatible: true } } },
    choose: async () => ({ canceled: true }), confirm: async () => ({ response: 0 }),
  }
  assert.equal(await choosePlugin(setup), null)
  assert.deepEqual(calls, [])
  assert.equal(await choosePlugin({ ...setup, choose: async () => ({ filePaths: ['/local'] }) }), null)
  assert.deepEqual(calls, ['plugins/inspect'])
})

test('the original Hub form saves a revision, switches tabs and explains legacy UI rejection', async t => {
  const output = await build({
    stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
      import React from 'react'
      import {createRoot} from 'react-dom/client'
      import {UIProvider} from '../../../packages/ui/index.jsx'
      import {Plugins} from './index.jsx'
      const root = createRoot(document.getElementById('root'))
      root.render(<UIProvider><Plugins lang="zh"><p id="run-settings" /></Plugins></UIProvider>)
      window.dispose = () => root.unmount()
    ` },
    loader: { '.ttf': 'file', '.woff2': 'file' }, plugins: [preferencesClientPlugin(checkSource), pluginsClientPlugin(checkSource)],
    write: false, format: 'iife', bundle: true, platform: 'browser', outdir: 'out', minify: true,
  })
  const script = output.outputFiles.find(file => file.path.endsWith('.js')).text
  assert.doesNotMatch(script, /__ModuleLoader__|--(?:dsw|dsh|sdsh)-/)
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://plugins.invalid', pretendToBeVisual: true, runScripts: 'outside-only' })
  t.after(() => { window.dispose?.(); window.close() })
  const plugin = {
    id: 'local-example', package: '@dsh-plugins/local-example', name: '测试插件', version: '1.0.0',
    placement: 'plugins', manageable: true, enabled: true, active: true, config: {}, revision: 'c'.repeat(64),
    schema: { fields: [{ key: 'publish', label: '允许发布', type: 'boolean', default: false }] },
  }
  const calls = []
  window.vora = {
    async request(operation, payload) {
      calls.push([operation, structuredClone(payload)])
      if (operation === 'desktop/choosePlugin') return { compatible: false, reason: 'ui' }
      if (operation === 'plugins/catalog') return { plugins: [structuredClone(plugin)], extensions: [], builtins: [{ name: 'example-host', enabled: true, active: true }] }
      if (operation === 'plugins/config') {
        plugin.config = payload.config
        plugin.revision = 'b'.repeat(64)
        return { plugins: [structuredClone(plugin)] }
      }
      if (operation === 'plugins/toggle') { plugin.enabled = payload.enabled; return { restart: true } }
      assert.fail(operation)
    },
  }
  const find = selector => window.document.querySelector(selector)
  async function waitFor(fn) {
    const deadline = Date.now() + 4000
    while (Date.now() < deadline) {
      if (fn()) return fn()
      await delay(20)
    }
    assert.fail(window.document.body.textContent.slice(-400))
  }
  window.eval(script)
  await waitFor(() => find('#run-settings'))
  assert.equal(find('#plugins-install'), null)
  ;(await waitFor(() => find('#plugins-view [data-value=local]'))).click()
  ;(await waitFor(() => find('.dshp-card-toggle'))).click()
  ;(await waitFor(() => find('.dshp-card-body [role=switch]'))).click()
  await waitFor(() => plugin.config.publish)
  assert.deepEqual(calls.find(([op]) => op === 'plugins/config')[1], { plugin: plugin.id, revision: 'c'.repeat(64), config: { publish: true } })
  find('.dshp-card-header [role=switch]').click()
  await waitFor(() => window.document.body.textContent.includes('重新打开'))
  find('#plugins-view [data-value=components]').click()
  await waitFor(() => window.document.body.textContent.includes('example-host'))
  ;(await waitFor(() => find('#plugins-install'))).click()
  await waitFor(() => find('[role=alert]')?.textContent.includes('旧版客户端界面'))
})

test('built-in catalog groups failed, preset, and global entries with search, details, and toggle actions', async t => {
  const output = await build({
    stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
      import React from 'react'
      import {createRoot} from 'react-dom/client'
      import {UIProvider} from '../../../packages/ui/index.jsx'
      import {Plugins} from './index.jsx'
      const root = createRoot(document.getElementById('root'))
      root.render(<UIProvider><Plugins lang="zh"><p id="run-settings" /></Plugins></UIProvider>)
      window.dispose = () => root.unmount()
    ` },
    loader: { '.ttf': 'file', '.woff2': 'file' }, plugins: [preferencesClientPlugin(checkSource), pluginsClientPlugin(checkSource)],
    write: false, format: 'iife', bundle: true, platform: 'browser', outdir: 'out', minify: true,
  })
  for (const file of output.outputFiles) {
    if (file.path.endsWith('.js') || file.path.endsWith('.css')) {
      assert.doesNotMatch(file.text, /__ModuleLoader__|--(?:dsw|dsh|sdsh)-/)
    }
  }
  const script = output.outputFiles.find(file => file.path.endsWith('.js')).text
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://plugins.invalid', pretendToBeVisual: true, runScripts: 'outside-only' })
  t.after(() => { window.dispose?.(); window.close() })
  const builtins = [
    {
      entryId: 'include:broken-tool', moduleName: '@deepseek-ai/dsh-broken-tool', name: 'dsh-broken-tool',
      enabled: true, active: false, fiberPhase: 'failed', diagnostic: 'boom on startup',
      meta: { title: { zh: '故障工具', en: 'Broken tool' }, description: { zh: '启动失败示例', en: 'Failed example' } },
      manageable: true, readOnlyReason: null,
    },
    {
      entryId: 'include:office-kit', moduleName: '@deepseek-ai/dsh-office-kit', name: 'dsh-office-kit',
      enabled: true, active: true, fiberPhase: 'active',
      meta: { title: { zh: '办公套件', en: 'Office kit' }, description: { zh: '文档处理工具', en: 'Office helpers' } },
      manageable: true, readOnlyReason: null,
    },
    {
      entryId: 'include:agent', moduleName: '@deepseek-ai/dsh-agent', name: 'dsh-agent',
      enabled: true, active: true, fiberPhase: 'active',
      meta: { title: { zh: '核心代理', en: 'Core agent' }, error: 'invalid manifest' },
      manageable: false, readOnlyReason: 'core-required',
    },
    {
      entryId: 'include:tool-bash', moduleName: '@deepseek-ai/dsh-tool-bash', name: 'dsh-tool-bash',
      enabled: false, active: false, fiberPhase: null,
      meta: { title: { zh: '命令行工具', en: 'Bash tool' } },
      manageable: true, readOnlyReason: null,
    },
  ]
  const agentPresets = [
    {
      id: 'standard', isDefault: true,
      rows: [
        { entryId: 'tool-bash', moduleName: '@deepseek-ai/dsh-tool-bash', enabled: true, fiberPhase: 'active', meta: { title: { zh: '命令行工具', en: 'Bash tool' } } },
      ],
    },
    {
      id: 'ptc', isDefault: false,
      rows: [
        { entryId: 'ptc-exec', moduleName: '@deepseek-ai/dsh-ptc-exec', enabled: 'conditional', condition: 'ctx.mode !== "ptc"', fiberPhase: null, meta: { title: { zh: 'PTC 执行器', en: 'PTC runner' } } },
      ],
    },
  ]
  const calls = []
  window.vora = {
    async request(operation, payload) {
      calls.push([operation, structuredClone(payload)])
      if (operation === 'plugins/catalog') return { plugins: [], extensions: [], builtins: structuredClone(builtins), agentPresets: structuredClone(agentPresets) }
      if (operation === 'plugins/toggle') {
        const target = builtins.find(row => row.entryId === payload.name)
        assert(target)
        target.enabled = payload.enabled
        return { name: payload.name, restart: true }
      }
      assert.fail(operation)
    },
  }
  const find = selector => window.document.querySelector(selector)
  async function waitFor(fn) {
    const deadline = Date.now() + 4000
    while (Date.now() < deadline) {
      if (fn()) return fn()
      await delay(20)
    }
    assert.fail(window.document.body.textContent.slice(-500))
  }
  window.eval(script)
  ;(await waitFor(() => find('#plugins-view [data-value=components]'))).click()
  await waitFor(() => find('[data-plugin-scope="failed"]') && find('[data-plugin-scope="preset"]') && find('[data-plugin-scope="global"]'))
  assert(find('[data-plugin-scope="failed"]').textContent.includes('故障工具'))
  assert(find('[data-plugin-scope="preset"]').textContent.includes('命令行工具'))
  // Global group is folded by default when presets exist; opening it shows global entries.
  find('[data-plugin-scope="global"] .builtin-group-toggle').click()
  const office = '[data-plugin-entry="include:office-kit"]'
  ;(await waitFor(() => find(office + ' [role=switch]'))).click()
  await waitFor(() => calls.some(([op, payload]) => op === 'plugins/toggle' && payload.name === 'include:office-kit' && payload.enabled === false))
  await waitFor(() => find(office + ' .setting-status')?.textContent.includes('重启后生效'))
  assert.equal(find(office + ' .setting-item-details'), null)
  // A read-only core entry keeps its switch in place, disabled, and explains itself in the details.
  const core = '[data-plugin-entry="include:agent"]'
  assert.equal(find(core + ' [role=switch]').getAttribute('aria-disabled'), 'true')
  const toggles = calls.filter(([op]) => op === 'plugins/toggle').length
  find(core + ' [role=switch]').click()
  find(core + ' .setting-item-head').click()
  await waitFor(() => find(core + ' .setting-item-details'))
  assert(find(core + ' [data-package-meta-error]').textContent.includes('invalid manifest'))
  assert.equal(calls.filter(([op]) => op === 'plugins/toggle').length, toggles)
  // Searching across presets surfaces jump link to ptc preset.
  const search = find('.builtin-search input')
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setValue.call(search, 'PTC')
  search.dispatchEvent(new window.Event('input', { bubbles: true }))
  const jump = await waitFor(() => find('.builtin-jump'))
  jump.click()
  await waitFor(() => find('[data-plugin-scope="preset"][data-preset-id="ptc"]') && find('[data-plugin-scope="preset"]').textContent.includes('PTC 执行器'))
})
