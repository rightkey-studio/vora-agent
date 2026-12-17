/** Isolated model settings exercise desktop calls against in-memory responses only. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import sharp from 'sharp'
import { accountClientPlugin } from '../account/build.mjs'
import { checkSource } from '../../../independent/client.mjs'

test('Provider writes, browser attempt, account balances and local engine remain independent', async t => {
  const result = await build({
    stdin: { contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { Models } from './index.jsx'
      import { AccountButton, session } from '../account/index.jsx'
      const root = createRoot(document.getElementById('root'))
      window.unmount = () => root.unmount()
      window.session = session
      root.render(<UIProvider><AccountButton showSettings={() => {}} /><Models lang="zh" notify={value => window.messages.push(value)} /></UIProvider>)
    `, resolveDir: import.meta.dirname, loader: 'jsx' },
    plugins: [accountClientPlugin(checkSource)], write: false, bundle: true, outdir: 'out',
    platform: 'browser', format: 'iife', minify: true, loader: { '.ttf': 'file', '.woff2': 'file' },
  })
  const script = result.outputFiles.find(file => file.path.endsWith('.js')).text
  assert.doesNotMatch(script, /__ModuleLoader__|@deepseek-ai\/|--(?:dsw|dsh|sdsh)-/)
  const dom = new JSDOM('<html lang="zh"><body><div id="root"></div></body></html>', { pretendToBeVisual: true, runScripts: 'outside-only' })
  const { window } = dom
  const { document } = window
  t.after(() => { window.unmount?.(); window.close() })
  window.messages = []
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  const photo = await sharp({ create: { width: 3, height: 3, channels: 3, background: 'red' } }).png().toBuffer()
  const source = 'data:image/png;base64,' + photo.toString('base64')
  window.HTMLImageElement.prototype.decode = async function () {
    assert.equal(this.src, source)
    await sharp(Buffer.from(this.src.split(',')[1], 'base64')).raw().toBuffer()
  }
  const entries = [{ name: 'deepseek-official', label: 'DeepSeek', managed: false, configured: false, models: [] }]
  let status = 'signed-out'
  let phase
  let revision = 1
  let serial = 0
  let codex = { state: 'disconnected' }
  const requests = []
  const snapshot = () => ({
    entries: structuredClone(entries), revision, status, configured: entries[0].configured,
    current: { provider: entries[0].name, model: 'fixture-a' },
    attemptId: String(serial), phase, waiting: phase === 'waiting-browser',
  })
  window.vora = { async request(operation, payload) {
    requests.push([operation, JSON.parse(JSON.stringify(payload))])
    switch (operation) {
      case 'account/session/get': return { ok: true, value: { status: 'signed-in', account: { id: '1', name: 'Fixture', avatar: 'vora' } } }
      case 'account/session/sign-out': return { ok: true, value: { status: 'signed-out' } }
      case 'account/avatar': return source
      case 'preferences/models': return snapshot()
      case 'preferences/key': entries[0].configured = !!payload.key; return snapshot()
      case 'execution/models': return ['fixture-a', 'fixture-b']
      case 'preferences/provider/add':
        entries.push({ name: payload.name, label: payload.name, models: payload.models, configured: true, managed: true })
        revision++
        return snapshot()
      case 'preferences/provider/remove': entries.pop(); revision++; return snapshot()
      case 'preferences/deepseek/start': serial++; phase = 'waiting-browser'; return snapshot()
      case 'desktop/deepseek/authorize':
      case 'desktop/deepseek/usage': return true
      case 'preferences/deepseek/cancel': phase = 'cancelled'; return snapshot()
      case 'preferences/deepseek/details': return { profile: { name: 'Mock', avatarUrl: 'deepseek' }, balance: { wallets: [{ currency: 'CNY', balance: '10' }] }, links: true }
      case 'preferences/deepseek/sign-out': status = 'signed-out'; phase = null; return snapshot()
      case 'partners/engines': return { codex }
      case 'partners/engines/codex/restore': codex = { state: 'connected', ownConfig: false }; return { codex }
      case 'partners/engines/codex/own-config': codex = { ...codex, ownConfig: payload.enabled }; return { codex }
      case 'partners/engines/codex/disconnect': codex = { state: 'disconnected' }; return { codex }
      default: throw Error(operation)
    }
  } }
  const find = selector => document.querySelector(selector)
  const button = title => [...document.querySelectorAll('button')].find(el => el.textContent === title)
  async function until(condition) {
    for (let attempt = 0; attempt < 160; attempt++) {
      if (condition()) return condition()
      await delay(15)
    }
    assert.fail(String(condition) + ' · ' + document.body.textContent.slice(-300))
  }
  const click = async text => {
    const target = await until(() => button(text))
    target.click()
    await delay(20)
  }
  const sent = op => requests.filter(([name]) => name === op)
  window.eval(script)
  await window.session.refresh()
  await until(() => find('.vora-account .vora-account-picture')?.src === source)
  await until(() => find('.vora-sources .vora-account-picture')?.src === source)
  await click('编辑')
  find('[name=key]').value = 'synthetic-credential'
  await click('保存')
  assert.equal(sent('preferences/key')[0][1].key, 'synthetic-credential')
  assert.equal(document.body.textContent.includes('synthetic-credential'), false)
  assert.deepEqual(sent('execution/models')[0][1], { provider: 'deepseek-official' })
  await click('添加模型提供商')
  for (const [name, value] of Object.entries({ name: 'example', url: 'https://api.example.test/v1', key: 'fixture', models: 'a,b' })) {
    find('[name=' + name + ']').value = value
  }
  await click('保存')
  assert.deepEqual(sent('preferences/provider/add')[0][1], { name: 'example', url: 'https://api.example.test/v1', key: 'fixture', api: 'openai-completions', models: ['a','b'], revision: 1 })
  document.querySelectorAll('.model-provider header button')[1].click()
  await click('移除')
  assert.equal(sent('preferences/provider/remove').length, 0)
  await click('确认移除')
  assert.deepEqual(sent('preferences/provider/remove')[0][1], { name: 'example', revision: 2 })
  await click('登录')
  await until(() => sent('preferences/models').length > 1)
  assert.equal(sent('desktop/deepseek/authorize').length, 1)
  await click('取消')
  await click('登录')
  assert.equal(sent('desktop/deepseek/authorize').length, 2)
  status = 'credential-stored'
  phase = 'succeeded'
  await until(() => document.body.textContent.includes('10.00'))
  await until(() => document.querySelectorAll('.vora-sources .vora-account-picture').length === 2)
  assert.equal([...document.querySelectorAll('.model-provider > header')].some(item => item.textContent.includes('DeepSeek 账号')), false)
  assert.ok(find('.vora-source-details .model-editor'))
  assert.deepEqual([...new Set(sent('account/avatar').map(([, payload]) => payload.ticket))].sort(), ['deepseek', 'vora'])
  assert.ok(sent('execution/models').some(([, payload]) => payload.provider === 'deepseek-account'))
  await click('用量明细')
  assert.equal(sent('desktop/deepseek/usage').length, 1)
  await click('退出登录')
  await until(() => button('登录'))
  assert.equal(document.querySelectorAll('.vora-sources .vora-account-picture').length, 1)
  await window.session.signOut()
  await until(() => !find('.vora-account-picture'))
  await click('恢复使用')
  find('.vora-source-switch [role=switch]').click()
  await until(() => codex.ownConfig)
  await click('断开')
  assert.equal(codex.state, 'disconnected')
  assert.equal(button('开通').getAttribute('aria-disabled'), 'true')
})
