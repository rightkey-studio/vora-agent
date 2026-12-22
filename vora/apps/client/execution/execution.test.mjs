/** Run settings save as they change, against in-memory responses only. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'

test('Run settings queue on the latest revision, reload after a conflict and restore only what was changed', async t => {
  const { outputFiles } = await build({
    stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { ExecutionSettings } from './index.jsx'
      const root = createRoot(document.getElementById('root'))
      window.dispose = () => root.unmount()
      root.render(<UIProvider><ExecutionSettings lang="zh" section="plugins" /></UIProvider>)
    ` }, bundle: true, write: false, format: 'iife', outdir: 'test', minify: true, loader: { '.ttf': 'file', '.woff2': 'file' },
  })
  const { window } = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true, runScripts: 'outside-only' })
  const { document } = window
  t.after(() => { window.dispose?.(); window.close() })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  const section = value => ({ value: { ...value }, base: { ...value }, revision: 0, overridden: [] })
  const sections = {
    'agent-loop': section({ maxParallelToolCalls: 10 }), subagent: section({ maxDepth: 1, maxActiveSubagents: 8 }),
    'subagent-model-selection-settings': section({ enabled: false, allowedModels: [] }),
    web: section({ searchProvider: 'deepseek-official', fetchProvider: 'http' }), 'web-search-deepseek': section({ maxUses: 5 }),
    'web-deepseek-api': section({ count: 10, searchBilling: 'auto', fetchBilling: 'auto' }),
  }
  const saves = []
  const read = () => structuredClone({ writable: true, sections, permissions: [], search: ['deepseek-official', 'deepseek-search-api'], fetch: ['http'],
    credential: { configured: true, writable: true, shared: true }, providers: ['deepseek-official'], billingLocked: [] })
  window.vora = { async request(operation, payload) {
    if (operation === 'execution/get') return read()
    if (operation === 'execution/models') return ['model-a']
    assert.equal(operation, 'execution/save')
    const target = sections[payload.ns]
    if (payload.revision !== target.revision) throw Object.assign(Error('stale'), { code: 'conflict' })
    saves.push([payload.ns, JSON.parse(JSON.stringify(payload.patch))])
    await delay(10)
    for (const [key, value] of Object.entries(payload.patch)) {
      target.value[key] = value ?? target.base[key]
      target.overridden = target.overridden.filter(item => item !== key).concat(value === null ? [] : key)
    }
    target.revision++
    return read()
  } }
  window.eval(outputFiles.find(file => file.path.endsWith('.js')).text)
  const find = selector => document.querySelector(selector)
  async function until(check) {
    for (let n = 0; n < 200; n++) {
      if (check()) return check()
      await delay(10)
    }
    assert.fail(String(check))
  }
  const enter = (selector, value) => {
    const node = find(selector)
    node.focus()
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(node, value)
    node.dispatchEvent(new window.Event('input', { bubbles: true }))
    return delay(5).then(() => node.blur())
  }
  await until(() => find('#subagent-maxDepth'))
  // Only the chosen search provider's fields show, and a key shared with the models page is edited there.
  assert.ok(find('#execution-search-base'))
  assert.equal(find('#web-deepseek-api-count'), null)
  assert.equal(find('#execution-search-key'), null)
  assert.equal(find('[data-execution=child] header button'), null)

  await enter('#subagent-maxDepth', '2')
  await enter('#subagent-maxActiveSubagents', '4')
  // Restoring while the second save may still be on its way covers both fields.
  ;(await until(() => find('[data-execution=child] header button'))).click()
  await until(() => sections.subagent.revision === 3 && !find('[data-execution=child] header button'))
  assert.deepEqual(saves.slice(0, 2), [['subagent', { maxDepth: 2 }], ['subagent', { maxActiveSubagents: 4 }]])
  assert.deepEqual(saves.at(-1), ['subagent', { maxDepth: null, maxActiveSubagents: null }])

  // Turning model choice on stores nothing until a model is picked.
  const count = saves.length
  find('#execution-model-selection').click()
  await until(() => find('#execution-subagent-model') && !find('#execution-subagent-model').disabled)
  assert.equal(saves.length, count)

  sections['agent-loop'].revision = 7
  sections['agent-loop'].value.maxParallelToolCalls = 3
  await enter('#agent-loop-maxParallelToolCalls', '6')
  await until(() => find('[data-execution=loop] [role=alert]')?.textContent.includes('已在别处更改'))
  assert.equal(find('#agent-loop-maxParallelToolCalls').value, '3')
  assert.equal(saves.length, count)
})
