/** Isolated model settings exercise desktop calls against in-memory responses only. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import sharp from 'sharp'
import { accountClientPlugin } from '../account/build.mjs'
import { checkSource } from '../../../independent/client.mjs'
import { modelAccount } from './account.mjs'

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
      window.providers = open => root.render(<UIProvider><AccountButton showSettings={() => {}} />{open && <Models lang="zh" notify={value => window.messages.push(value)} />}</UIProvider>)
      window.providers(true)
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
  window.providers(false)
  await until(() => !find('.model-preferences'))
  const polls = sent('preferences/models').length
  status = 'credential-stored'
  phase = 'succeeded'
  await until(() => sent('preferences/models').length > polls)
  window.providers(true)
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

test('Closing settings during browser authorization keeps one handoff and refreshes the composer on completion', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const start = Promise.withResolvers()
  const availability = []
  const calls = []
  let phase = 'waiting-browser'
  const account = modelAccount({ request: async op => {
    calls.push(op)
    if (op === 'preferences/deepseek/start') return start.promise
    if (op === 'desktop/deepseek/authorize') return true
    if (op !== 'preferences/models') throw Error(op)
    return { entries: [], attemptId: 'one', phase, waiting: phase !== 'succeeded',
      status: phase === 'succeeded' ? 'credential-stored' : 'signed-out' }
  } })
  t.after(() => account.dispose())
  account.onAvailability(() => availability.push(account.getSnapshot().status))
  const close = account.subscribe(() => {})
  const pending = account.signIn()
  close()
  const remount = account.refresh()
  start.resolve({ entries: [], attemptId: 'one', waiting: true, phase: 'initializing', status: 'signed-out' })
  await Promise.all([pending, remount])
  for (const next of ['waiting-browser', 'waiting-browser', 'succeeded']) {
    phase = next
    t.mock.timers.tick(900)
    await new Promise(resolve => setImmediate(resolve))
  }
  assert.equal(calls.filter(op => op === 'desktop/deepseek/authorize').length, 1)
  assert.deepEqual(availability, ['signed-out', 'signed-in'])
  assert.equal(account.getSnapshot().attempt, null)
  t.mock.timers.tick(900)
  assert.equal(calls.filter(op => op === 'preferences/models').length, 3)
})

test('A changed grant clears the previous picture immediately and expiry rejects late profile data', async t => {
  let attemptId = 'one'
  const delayed = Promise.withResolvers()
  const account = modelAccount({ request: async op => {
    if (op === 'preferences/models') return { entries: [], status: 'credential-stored', attemptId }
    if (op === 'execution/models') return ['model']
    if (op === 'preferences/deepseek/details') {
      if (attemptId === 'three') return delayed.promise
      return { profile: { name: 'same', id: attemptId, avatarUrl: attemptId }, balance: { value: attemptId } }
    }
    throw Error(op)
  } })
  t.after(() => account.dispose())
  account.subscribe(() => {})
  await account.refresh()
  assert.equal(account.getSnapshot().profile.avatarUrl, 'one')
  attemptId = 'two'
  await account.refresh()
  assert.equal(account.getSnapshot().profile.avatarUrl, 'two')
  attemptId = 'three'
  const inFlight = account.refresh()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(account.getSnapshot().profile, null)
  assert.equal(account.getSnapshot().balance, null)
  account.handle({ type: 'deepseek.signed-out' })
  delayed.resolve({ profile: { name: 'same', id: 'three', avatarUrl: 'three' }, balance: { value: 'three' } })
  await inFlight
  const state = account.getSnapshot()
  assert.equal(state.status, 'signed-out')
  assert.equal(state.balance, null)
  assert.equal(state.profile, null)
  assert.deepEqual(state.catalog.entries, [])
})
