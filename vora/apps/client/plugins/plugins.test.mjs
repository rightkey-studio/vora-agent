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
      import {Plugins} from './index.jsx'
      const root = createRoot(document.getElementById('root'))
      root.render(<Plugins lang="zh" />)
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
  ;(await waitFor(() => find('.dshp-card-toggle'))).click()
  ;(await waitFor(() => find('.dshp-card-body [role=switch]'))).click()
  await waitFor(() => plugin.config.publish)
  assert.deepEqual(calls.find(([op]) => op === 'plugins/config')[1], { plugin: plugin.id, revision: 'c'.repeat(64), config: { publish: true } })
  find('.dshp-card-header [role=switch]').click()
  await waitFor(() => window.document.body.textContent.includes('重新打开'))
  find('#plugins-builtins').click()
  await waitFor(() => window.document.body.textContent.includes('example-host'))
  find('#plugins-vora').click()
  ;(await waitFor(() => find('#plugins-install'))).click()
  await waitFor(() => find('[role=alert]')?.textContent.includes('旧版客户端界面'))
})
