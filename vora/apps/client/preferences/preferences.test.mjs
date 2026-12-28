/** The personal page, the ways of working and the release notes with isolated request responses. */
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

test('Personal settings and rules save as they change, a way of working is chosen and published entries show', async t => {
  const result = await build({
    stdin: { contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { Personalization, Changes } from './index.jsx'
      import { WorkMode } from '../plugins/WorkMode.jsx'
      const root = createRoot(document.getElementById('root'))
      window.closePage = () => root.unmount()
      window.modes = () => root.render(<UIProvider><WorkMode lang="zh" notify={message => window.messages.push(message)} /></UIProvider>)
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
  // The Host answers with the shipped text as each rule's default and, unless rewritten, its value.
  const fields = schema.fields.map(field => ({ ...field, default: '默认：' + field.key }))
  const rules = config => ({ plugins: [{ id: 'assistant', revision: 'r' + calls.length, schema: { fields },
    config: Object.fromEntries(fields.map(field => [field.key, config[field.key] || field.default])) }] })
  const calls = []
  let user = { name: '', about: '', accountName: '账号名', learned: { enabled: true, items: [{ id: 'a', text: '先说结论' }, { id: 'b', text: '做产品的' }] } }
  const learn = changes => user = { ...user, learned: { ...user.learned, ...changes } }
  const roster = active => ({ presets: ['standard', 'ptc', 'minimal', 'cordis'].map(id => ({ id, isDefault: active === id })) })
  window.vora = { subscribe: () => () => {}, async request(operation, payload) {
    calls.push([operation, payload])
    switch (operation) {
      case 'preferences/plugins': return rules({})
      case 'preferences/configure': return rules(payload.config)
      case 'partners/user': return user
      case 'partners/user/set': return user = { ...user, ...payload }
      case 'partners/user/learned/enabled': return learn(payload)
      case 'partners/user/learned/set': return learn({ items: user.learned.items.map(item => item.id === payload.id ? { ...item, text: payload.text } : item) })
      case 'partners/user/learned/remove': return learn({ items: user.learned.items.filter(item => item.id !== payload.id) })
      case 'preferences/presets': return roster('standard')
      case 'preferences/preset/default': return roster(payload.id)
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
  const button = text => [...document.querySelectorAll('button')].find(node => node.textContent === text)
  assert.ok(!button('恢复默认'))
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
  // Each rule opens in place, says when it was rewritten and goes back to the shipped text.
  await until('[data-rule=agentRules]')
  assert.deepEqual([...document.querySelectorAll('[data-rule]')].map(node => node.dataset.rule), ['partnerPersona', 'partnerMemory', 'taskBoard', 'agentRules', 'recordDestination'])
  find('[data-rule=agentRules] .setting-item-head').click()
  await write(await until('[data-rule=agentRules] textarea'), '先列计划')
  assert.equal(find('[data-rule=agentRules] .setting-status').textContent, '已修改')
  button('恢复默认').click()
  await delay(30)
  assert.equal(find('[data-rule=agentRules] textarea').value, '默认：agentRules')
  assert.ok(!find('[data-rule=agentRules] .setting-status'))
  const saves = JSON.parse(JSON.stringify(calls.filter(([op]) => op === 'preferences/configure').map(([, payload]) => payload)))
  assert.deepEqual(saves.map(row => row.config), [{ agentRules: '先列计划' }, { agentRules: '' }])
  assert.notEqual(saves[0].revision, saves[1].revision)
  window.modes()
  await until('#work-mode:not(:disabled)')
  assert.equal(find('#work-mode').textContent, '标准模式')
  window.Element.prototype.scrollIntoView = () => {}
  find('#work-mode').dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'ArrowDown' }))
  await until('[role=option]')
  const ptc = [...document.querySelectorAll('[role=option]')].find(option => option.textContent === 'PTC 模式')
  ptc.focus()
  ptc.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }))
  await delay(30)
  assert.equal(find('#work-mode').textContent, 'PTC 模式')
  assert.match(find('.setting-text small').textContent, /批量处理/)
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
