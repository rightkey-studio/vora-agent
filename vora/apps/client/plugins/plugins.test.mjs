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

test('local plugins save a revision, explain a rejected package and are removed once stopped; a component that did not start says why', async t => {
  const output = await build({
    stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { LocalPlugins, StoppedComponents, usePlugins } from './index.jsx'
      const notify = message => window.messages.push(message)
      function Page() {
        const plugins = usePlugins({ lang: 'zh', notify, onChange: () => { window.changes++ } })
        return <div data-troubled={plugins.troubled}><StoppedComponents lang="zh" notify={notify} rows={plugins.stopped} /><LocalPlugins lang="zh" plugins={plugins} /></div>
      }
      const root = createRoot(document.getElementById('root'))
      root.render(<UIProvider><Page /></UIProvider>)
      window.dispose = () => root.unmount()
    ` },
    loader: { '.ttf': 'file', '.woff2': 'file' }, plugins: [preferencesClientPlugin(checkSource)],
    write: false, format: 'iife', bundle: true, platform: 'browser', outdir: 'out', minify: true,
  })
  for (const file of output.outputFiles) if (/\.(?:js|css)$/u.test(file.path)) assert.doesNotMatch(file.text, /__ModuleLoader__|--(?:dsw|dsh|sdsh)-/)
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://plugins.invalid', pretendToBeVisual: true, runScripts: 'outside-only' })
  t.after(() => { window.dispose?.(); window.close() })
  window.messages = []
  window.changes = 0
  const copied = []
  Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: async text => { copied.push(text) } } })
  const plugin = {
    id: 'local-example', package: '@dsh-plugins/local-example', name: '测试插件', version: '1.0.0',
    placement: 'plugins', manageable: true, enabled: true, active: true, config: {}, revision: 'c'.repeat(64),
    schema: { fields: [{ key: 'publish', label: '允许发布', type: 'boolean', default: false }] },
  }
  let extensions = [{ name: plugin.package, version: '1.0.0', enabled: true, active: true }, { name: 'dsh-plain', version: '2.0.0', enabled: false, active: false, issue: 'startup-interrupted' }]
  const builtins = [
    { entryId: 'include:broken-tool', moduleName: '@deepseek-ai/dsh-broken-tool', enabled: true, active: false, fiberPhase: 'failed', diagnostic: 'boom on startup', meta: { title: { zh: '故障工具', en: 'Broken tool' } } },
    { entryId: 'include:office-kit', moduleName: '@deepseek-ai/dsh-office-kit', enabled: true, active: true, fiberPhase: 'active', meta: {} },
  ]
  const calls = []
  window.vora = {
    async request(operation, payload) {
      calls.push([operation, structuredClone(payload)])
      if (operation === 'desktop/choosePlugin') return { compatible: false, reason: 'ui' }
      if (operation === 'plugins/catalog') return structuredClone({ plugins: [plugin], extensions, builtins })
      if (operation === 'plugins/config') {
        plugin.config = payload.config
        plugin.revision = 'b'.repeat(64)
        return { plugins: [structuredClone(plugin)] }
      }
      if (operation === 'plugins/toggle') { plugin.enabled = payload.enabled; return { name: payload.name, restart: true } }
      if (operation === 'plugins/remove') { extensions = []; return { restart: false } }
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
  window.eval(output.outputFiles.find(file => file.path.endsWith('.js')).text)
  const stopped = await waitFor(() => find('[data-stopped]'))
  assert.equal(window.document.querySelectorAll('[data-stopped]').length, 1)
  assert.ok(find('[data-troubled=true]'))
  assert.match(stopped.textContent, /故障工具没有启动：boom on startup/)
  stopped.querySelector('button').click()
  await waitFor(() => window.messages.includes('已复制错误信息'))
  assert.deepEqual(copied, ['@deepseek-ai/dsh-broken-tool: boom on startup'])
  find('.dshp-card-toggle').click()
  ;(await waitFor(() => find('.dshp-card-body [role=switch]'))).click()
  await waitFor(() => plugin.config.publish)
  assert.deepEqual(calls.find(([op]) => op === 'plugins/config')[1], { plugin: plugin.id, revision: 'c'.repeat(64), config: { publish: true } })
  find('.dshp-card-header [role=switch]').click()
  await waitFor(() => find('.local-plugin-note')?.textContent.includes('重新打开'))
  assert.ok(window.changes > 0)
  // A plugin with settings has one card; its second row only uninstalls it, once it is stopped.
  const own = find(`[data-extension="${plugin.package}"]`)
  assert.match(own.textContent, /卸载「测试插件」1\.0\.0，停用并重启后可以卸载/)
  assert.ok(own.querySelector('.vora-button').disabled && !own.querySelector('[role=switch]'))
  const plain = () => find('[data-extension=dsh-plain]')
  assert.match(plain().textContent, /上次启动过程中断/)
  ;(await waitFor(() => !plain().querySelector('.vora-button').disabled && plain().querySelector('.vora-button'))).click()
  ;(await waitFor(() => find('[role=dialog] [data-variant=danger]'))).click()
  await waitFor(() => !plain())
  assert.deepEqual(calls.find(([op]) => op === 'plugins/remove')[1], { name: 'dsh-plain' })
  ;(await waitFor(() => !find('#plugins-install').disabled && find('#plugins-install'))).click()
  await waitFor(() => find('[role=alert][data-tone=error]') && [...window.document.querySelectorAll('[role=alert]')].some(node => node.textContent.includes('旧版客户端界面')))
})
