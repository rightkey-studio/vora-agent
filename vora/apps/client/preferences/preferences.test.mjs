/** Exercise the adapted Hub controls with isolated request responses. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { preferencesClientPlugin } from './build.mjs'
import { checkSource } from '../../../independent/client.mjs'

const require = createRequire(import.meta.url)
const schema = require('../../../packages/partners/package.json').dsh.meta.configSchema
const { version } = require('../../../release.json')

test('Hub settings save changes, read diagnostics, select a preset and show published entries', async t => {
  const result = await build({
    stdin: { contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { Personalization, Changes } from './index.jsx'
      const root = createRoot(document.getElementById('root'))
      window.closePage = () => root.unmount()
      window.changes = () => root.render(<UIProvider><Changes lang="zh" /></UIProvider>)
      root.render(<UIProvider><Personalization lang="zh" notify={message => window.messages.push(message)} /></UIProvider>)
    `, resolveDir: import.meta.dirname, loader: 'jsx' },
    plugins: [preferencesClientPlugin(checkSource)], write: false, bundle: true, outdir: 'out',
    platform: 'browser', format: 'iife', minify: true, loader: { '.ttf': 'file', '.woff2': 'file' },
  })
  const script = result.outputFiles.find(file => file.path.endsWith('.js')).text
  assert.doesNotMatch(script, /__ModuleLoader__|assistantApps\b|--(?:dsw|dsh|sdsh)-|\/dsh-plugins\/hub\//)
  const dom = new JSDOM('<html lang="zh"><body><div id="root"></div></body></html>', { pretendToBeVisual: true, runScripts: 'outside-only' })
  const { window } = dom
  const { document } = window
  t.after(() => { window.closePage?.(); window.close() })
  window.messages = []
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  const assistant = { id: 'assistant', enabled: true, revision: 'r1', schema, config: {}, contextRpc: '/dsh-assistant' }
  const calls = []
  let user = { name: '', about: '', accountName: '账号名', learned: { enabled: true, items: [{ id: 'a', text: '先说结论' }, { id: 'b', text: '做产品的' }] } }
  const learn = changes => user = { ...user, learned: { ...user.learned, ...changes } }
  const roster = active => ({ presets: ['standard', 'ptc', 'minimal', 'cordis'].map(id => ({ id, isDefault: active === id })) })
  window.vora = { subscribe: () => () => {}, async request(operation, payload) {
    calls.push([operation, payload])
    switch (operation) {
      case 'preferences/plugins': return { plugins: [assistant] }
      case 'preferences/configure': return { plugins: [{ ...assistant, revision: 'r2', config: payload.config }] }
      case 'preferences/context/preview':
      case 'preferences/context/usage': return { ok: true, value: {} }
      case 'partners/user': return user
      case 'partners/user/set': return user = { ...user, ...payload }
      case 'partners/user/learned/enabled': return learn(payload)
      case 'partners/user/learned/set': return learn({ items: user.learned.items.map(item => item.id === payload.id ? { ...item, text: payload.text } : item) })
      case 'partners/user/learned/remove': return learn({ items: user.learned.items.filter(item => item.id !== payload.id) })
      case 'preferences/presets': return roster('standard')
      case 'preferences/preset/default': return roster(payload.id)
      case 'preferences/preset/read': return { content: 'plugin: example' }
      case 'desktop/update/status': return { phase: 'ready', current: version, version: '999.0.0', required: false, blocking: false,
        progress: 0, manualReason: null, deferred: true, error: null }
      case 'desktop/update/install': return null
      case 'preferences/changes': return [
        { version: '999.0.0', date: '2030-01-01', title: 'future', body: '' },
        { version, date: '2026-12-10', format: 2, summary: '摘要', sections: [{ title: '主题', detail: '内容', authors: ['author'] }] },
        { version: '0.1.0', date: '2026-12-09', format: 1, title: '历史记录', body: '- 功能' },
      ]
      default: throw Error(operation)
    }
  } }
  const find = selector => document.querySelector(selector)
  async function until(selector) {
    for (let attempt = 0; attempt < 80; attempt++) {
      if (find(selector)) return find(selector)
      await delay(15)
    }
    assert.fail(selector + ' · ' + document.body.innerText)
  }
  window.eval(script)
  const rules = await until('.dshp-card textarea')
  const button = text => [...document.querySelectorAll('button')].find(node => node.textContent === text)
  assert.equal(document.querySelectorAll('.dshp-card-header [role=switch]').length, 0)
  assert.equal(button('恢复默认'), undefined)
  // What the user says of themself: the account's name stands in for theirs, and each field is saved on leaving it.
  const name = await until('#user-name')
  assert.deepEqual([name.value, name.placeholder], ['', '账号名'])
  const write = async (field, value) => {
    field.focus()
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, value)
    field.dispatchEvent(new window.Event('input', { bubbles: true }))
    await delay(15)
    field.blur()
    await delay(30)
  }
  await write(name, ' 小周 ')
  await write(find('.pref-about textarea'), '先说结论')
  assert.deepEqual([user.name, user.about], ['小周', '先说结论'])
  await write(name, '长'.repeat(41))
  assert.equal(find('.pref-about [role=alert]').textContent, '不能超过 40 个字')
  assert.equal(user.name, '小周')
  // What Vora learned: each line is corrected or deleted on its own, an emptied one goes back, and the switch hides them.
  const lines = () => [...document.querySelectorAll('.pref-learned textarea')].map(field => field.value)
  await write(find('.pref-learned textarea'), '先说结论，再说理由')
  await write(find('.pref-learned textarea'), ' ')
  assert.deepEqual(lines(), ['先说结论，再说理由', '做产品的'])
  find('.pref-learned li:last-child button').click()
  await delay(30)
  assert.deepEqual(lines(), ['先说结论，再说理由'])
  assert.deepEqual(JSON.parse(JSON.stringify(calls.filter(([operation]) => operation.startsWith('partners/user/learned/')))), [['partners/user/learned/set', { id: 'a', text: '先说结论，再说理由' }], ['partners/user/learned/remove', { id: 'b' }]])
  find('.pref-learned [role=switch]').click()
  await delay(30)
  assert.deepEqual([lines(), user.learned.enabled], [[], false])
  await write(rules, '先列计划')
  assert.ok(button('恢复默认'))
  assert.deepEqual(JSON.parse(JSON.stringify(calls.find(([op]) => op === 'preferences/configure')[1])),
    { plugin: 'assistant', revision: 'r1', config: { agentRules: '先列计划' } })
  const context = [...document.querySelectorAll('summary')].find(node => node.textContent.includes('上下文'))
  context.click()
  await delay(80)
  for (const name of ['preview', 'usage']) assert(calls.some(([op]) => op === 'preferences/context/' + name))
  find('[data-preset=ptc] .setting-item-action button').click()
  await until('[data-preset=ptc][data-active=true]')
  assert.equal(find('[data-preset=ptc] .setting-item-action'), null)
  find('[data-preset=ptc] .setting-item-head').click()
  ;(await until('[data-preset=ptc] .setting-item-details button')).click()
  assert.equal((await until('.pref-mode-source')).textContent, 'plugin: example')
  window.changes()
  await until('.dshp-log-entry')
  assert.equal(find('.dshp-update strong').textContent, version)
  assert.equal((await until('.dshp-update-state span[data-tone=warn]')).textContent, '有任务正在进行，完成后再重启')
  find('.dshp-update-actions button').click()
  assert.equal(JSON.stringify(calls.at(-1)), '["desktop/update/install",{}]')
  assert.equal(document.querySelectorAll('.dshp-log-entry').length, 2)
  assert.equal(find('.dshp-log-authors').textContent, '@author')
  assert.equal(find('.dshp-log-body li').textContent, '功能')
})
