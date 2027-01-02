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

test('One page holds the default model, every engine with its models, and the keys DeepSeek Harness or Pi runs', async t => {
  const result = await build({
    stdin: { contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { Models } from './index.jsx'
      import { session } from '../account/index.jsx'
      import { AccountButton } from '../account/AccountButton.jsx'
      import { GeneralProvider } from '../general/index.jsx'
      import { generalSettings } from '../general/preferences.mjs'
      const root = createRoot(document.getElementById('root'))
      window.unmount = () => root.unmount()
      window.session = session
      function Account() {
        const [preferences, set] = React.useState({ ...generalSettings(), lang: 'zh', theme: 'dark' })
        window.preferences = preferences
        const update = patch => set(old => ({ ...old, ...patch }))
        return <GeneralProvider {...{ preferences, update }}><AccountButton showSettings={() => {}} update={update} /></GeneralProvider>
      }
      window.providers = open => root.render(<UIProvider><Account />{open && <Models lang="zh" notify={value => window.messages.push(value)} />}</UIProvider>)
      window.providers(true)
    `, resolveDir: import.meta.dirname, loader: 'jsx' },
    plugins: [accountClientPlugin(checkSource)], write: false, bundle: true, outdir: 'out',
    platform: 'browser', format: 'iife', minify: true, loader: { '.ttf': 'file', '.woff2': 'file' },
  })
  const script = result.outputFiles.find(file => file.path.endsWith('.js')).text
  assert.doesNotMatch(script, /__ModuleLoader__|@deepseek-ai\/|--(?:dsw|dsh|sdsh)-/)
  const dom = new JSDOM('<html lang="zh"><body><div id="root"></div></body></html>', { url: 'https://vora.test/', pretendToBeVisual: true, runScripts: 'outside-only' })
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
  let companion = { enabled: false }
  let codex = { state: 'disconnected' }
  let opencode = { state: 'missing', installable: true, failure: null }
  let pi = { state: 'missing', installable: true, node: { version: '24.9.0', ready: true }, failure: null }
  let chosen = null
  let favorites = []
  let vora = { state: 'closed', usage: null }
  const official = model => ({ engine: 'dsh', provider: 'deepseek-official', model })
  // As the Host resolves it: the choice while listed, else the first listed model.
  function defaultModel() {
    const sources = []
    if (entries[0].configured) sources.push({ engine: 'dsh', id: 'deepseek-official', name: 'DeepSeek API', models: [{ id: 'fixture-a', name: 'Fixture A' }, { id: 'fixture-b', name: 'Fixture B' }] })
    if (status !== 'signed-out') sources.push({ engine: 'dsh', id: 'deepseek-account', name: 'DeepSeek 账号', models: Array.from({ length: 10 }, (_, index) => ({ id: 'account-' + index, name: 'Account ' + index })) })
    if (vora.state === 'open') sources.push({ engine: 'dsh', id: 'vora', name: 'Vora', models: [{ id: 'flash', name: 'DeepSeek V4.1 Flash' }] })
    if (codex.state === 'connected') sources.push({ engine: 'codex', id: 'codex', name: 'ChatGPT', models: [{ id: 'gpt', name: 'GPT', description: 'Fast and affordable model for easier tasks.' }, { id: 'gpt-mini', name: 'GPT mini' }] })
    const all = sources.flatMap(source => source.models.map(model => ({ engine: source.engine, provider: source.id, model: model.id })))
    const current = all.find(row => chosen && row.provider === chosen.provider && row.model === chosen.model) ?? all[0] ?? null
    return structuredClone({ chosen, current, sources, favorites })
  }
  const requests = []
  const snapshot = () => ({
    entries: structuredClone(entries), revision, status, configured: entries[0].configured,
    chosen: structuredClone(chosen), vora: vora.state === 'open',
    attemptId: String(serial), phase, waiting: phase === 'waiting-browser',
  })
  window.vora = { subscribe: () => () => {}, async request(operation, payload) {
    requests.push([operation, JSON.parse(JSON.stringify(payload))])
    switch (operation) {
      case 'account/session/get': return { ok: true, value: { status: 'signed-in', account: { id: '1', name: 'Fixture', email: 'fixture@vora.test', avatar: 'vora' }, credits: 1234 } }
      case 'account/session/sign-out': return { ok: true, value: { status: 'signed-out' } }
      case 'account/avatar': return source
      case 'desktop/companion/get': return companion
      case 'desktop/companion/set': companion = { ...companion, ...payload }; return companion
      case 'preferences/models': return snapshot()
      case 'preferences/key': entries[0].configured = !!payload.key; entries[0].engine = payload.key ? 'dsh' : undefined; return snapshot()
      case 'preferences/provider/engine': entries.find(entry => entry.name === payload.name).engine = payload.engine; return snapshot()
      case 'preferences/default-model': return defaultModel()
      case 'preferences/vora': return vora
      case 'preferences/model/select': chosen = payload; return snapshot()
      case 'partners/model/favorite': {
        const { favorite, ...model } = payload
        favorites = favorite ? [model] : []
        return { favorites, recent: [] }
      }
      case 'preferences/presets': return { presets: [{ id: 'standard', isDefault: true }] }
      case 'plugins/catalog': return { plugins: [], extensions: [], builtins: [] }
      case 'desktop/openSettingsDocument': return { opened: true }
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
      case 'partners/engines/opencode': return opencode
      case 'partners/engines/pi': return pi
      case 'partners/engines/pi/start': pi = { state: 'connected', version: '1.10.0', failure: null }; return pi
      case 'partners/engines/opencode/start': opencode = { ...opencode, state: 'signing-in', step: '在浏览器里确认代码 HX-42' }; return opencode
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
  assert.equal(find('.vora-account').textContent, 'Fixture')
  assert.equal(find('.vora-account-trigger').getAttribute('aria-label'), '账户：Fixture，画布积分 1,234')
  // The account menu: the balance, and the settings changed most without leaving it.
  const opens = () => find('.vora-account-trigger').dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }))
  opens()
  const menu = await until(() => find('.account-menu'))
  assert.equal(menu.querySelector('.account-credits').textContent, '画布积分1,234')
  menu.querySelector('[data-value=light]').click()
  await until(() => window.preferences.theme === 'light' && menu.querySelector('[data-value=light]').getAttribute('aria-checked') === 'true')
  const themeRow = menu.querySelector('[data-value=light]').closest('[role=menuitem]')
  themeRow.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'ArrowLeft' }))
  await until(() => window.preferences.theme === 'system')
  menu.querySelector('[role=menuitemcheckbox]').click()
  await until(() => companion.enabled && menu.querySelector('[role=menuitemcheckbox]').getAttribute('aria-checked') === 'true')
  assert.deepEqual(sent('desktop/companion/set').map(([, payload]) => payload), [{ enabled: true }])
  menu.querySelector('[data-value=en]').click()
  await until(() => menu.textContent.includes('Canvas credits') && menu.textContent.includes('Sign out'))
  menu.querySelector('[data-value=zh]').click()
  await until(() => window.preferences.lang === 'zh' && find('.account-menu'))
  menu.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }))
  await until(() => !find('.account-menu'))
  assert.deepEqual([...document.querySelectorAll('[data-sources]')].map(group => group.dataset.sources), ['engines', 'keys'])
  // The Vora credits wear the account's picture.
  await until(() => find('[data-sources=keys] .vora-account-picture')?.src === source)
  await until(() => document.querySelectorAll('[data-engine]').length === 5)
  assert.deepEqual([...document.querySelectorAll('[data-engine]')].map(row => row.dataset.engine), ['dsh', 'opencode', 'chatgpt', 'antigravity', 'pi'])
  const harness = () => find('[data-engine=dsh]')
  await until(() => harness().querySelector('.setting-status').textContent === '要登录')
  assert.match(harness().textContent, /内置.*已内置，登录 DeepSeek 账号或填写密钥后可用/)
  // Nothing chosen and nothing usable: no model is shown, so none looks like a broken choice.
  await until(() => find('#default-model')?.textContent === '暂无可用模型')
  assert.equal(find('#default-model').disabled, true)
  assert.ok(!find('.setting-text small[data-tone=error]'))
  const type = (selector, value) => {
    const node = find(selector)
    node.focus()
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(node, value)
    node.dispatchEvent(new window.Event('input', { bubbles: true }))
  }
  await click('填写')
  type('#key-entry', 'synthetic-credential')
  assert.equal(sent('preferences/key').length, 0)
  await click('保存')
  await until(() => !find('#key-entry') && find('[data-provider=deepseek-official] .vora-select')?.textContent === '由 DeepSeek Harness 运行')
  assert.equal(sent('preferences/key')[0][1].key, 'synthetic-credential')
  assert.equal(document.body.textContent.includes('synthetic-credential'), false)
  await until(() => !find('#default-model').disabled && find('#default-model').textContent === 'Fixture A')
  await until(() => harness().querySelector('small').textContent === '运行 1 个密钥' && harness().querySelector('.setting-status').textContent === '已连接')
  window.Element.prototype.scrollIntoView = () => {}
  find('#default-model').dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'ArrowDown' }))
  const other = await until(() => [...document.querySelectorAll('[role=option]')].find(option => option.textContent === 'Fixture B'))
  other.focus()
  other.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }))
  await until(() => find('#default-model').textContent === 'Fixture B')
  assert.deepEqual(sent('preferences/model/select')[0][1], official('fixture-b'))
  // A key opens onto its models; starring one and making one the default happen in its row.
  const deepseekRow = () => find('[data-provider=deepseek-official]')
  deepseekRow().querySelector('.setting-item-head').click()
  const model = id => deepseekRow().querySelector(`[data-model=${id}]`)
  await until(() => model('fixture-b')?.querySelector('.model-default').textContent === '默认')
  model('fixture-a').querySelector('.model-star').click()
  await until(() => model('fixture-a').querySelector('.model-star').getAttribute('aria-pressed') === 'true')
  assert.deepEqual(sent('partners/model/favorite')[0][1], { ...official('fixture-a'), favorite: true })
  model('fixture-a').querySelector('.model-default button').click()
  await until(() => model('fixture-a').querySelector('.model-default').textContent === '默认' && find('#default-model').textContent === 'Fixture A')
  assert.equal(document.activeElement, model('fixture-a').querySelector('.model-star'), 'the focus stays in the row')
  await until(() => !model('fixture-b').querySelector('.model-default button').disabled)
  model('fixture-b').querySelector('.model-default button').click()
  await until(() => find('#default-model').textContent === 'Fixture B')
  // What runs a key is chosen on its row, Pi only once it is installed.
  const engine = () => deepseekRow().querySelector('.setting-item-action .vora-select')
  const options = async () => {
    await until(() => !engine().disabled)
    engine().dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'ArrowDown' }))
    return until(() => { const shown = [...document.querySelectorAll('[role=option]')]; return shown.length === 2 && shown })
  }
  const [, unavailable] = await options()
  assert.equal(unavailable.textContent, '由 Pi 运行（未安装）')
  assert.equal(unavailable.getAttribute('aria-disabled'), 'true')
  unavailable.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }))
  await until(() => !find('[role=option]'))
  const piRow = () => find('[data-engine=pi]')
  ;[...piRow().querySelectorAll('button')].find(node => node.textContent === '安装').click()
  await until(() => piRow().textContent.includes('已安装') && piRow().textContent.includes('在下方选择由它运行的密钥'))
  assert.ok(!piRow().querySelector('button:not(.vora-help)'), 'nothing to disconnect or set')
  const [, available] = await options()
  available.focus()
  available.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }))
  await until(() => engine().textContent === '由 Pi 运行' && piRow().textContent.includes('运行 1 个密钥'))
  assert.deepEqual(sent('preferences/provider/engine')[0][1], { name: 'deepseek-official', engine: 'pi' })
  assert.ok(!harness().textContent.includes('个密钥'))
  entries[0].engine = 'dsh'
  deepseekRow().querySelector('.setting-item-head').click()
  await until(() => !deepseekRow().querySelector('.setting-item-details'))
  await click('添加')
  await until(() => find('#add-provider'))
  find('#add-provider').requestSubmit()
  await until(() => document.querySelectorAll('#add-provider [aria-invalid=true]').length === 4)
  assert.equal(sent('preferences/provider/add').length, 0)
  for (const [name, value] of Object.entries({ name: 'example', url: 'https://api.example.test/v1', key: 'fixture', models: 'a,b' })) {
    type('#add-provider [name=' + name + ']', value)
  }
  find('#add-provider').requestSubmit()
  await until(() => !find('#add-provider') && find('[data-provider=example]'))
  assert.deepEqual(sent('preferences/provider/add')[0][1], { name: 'example', url: 'https://api.example.test/v1', key: 'fixture', api: 'openai-completions', models: ['a','b'], revision: 1 })
  find('[data-provider=example] .setting-item-head').click()
  const removal = row => [...find(row).querySelectorAll('.setting-item-details button')].find(node => node.textContent === '移除')
  ;(await until(() => removal('[data-provider=example]')?.disabled === false && removal('[data-provider=example]'))).click()
  const confirm = await until(() => find('[role=dialog] [data-variant=danger]'))
  assert.equal(sent('preferences/provider/remove').length, 0)
  confirm.click()
  await until(() => !find('[data-provider=example]'))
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
  await until(() => harness()?.querySelector('small').textContent === 'DeepSeek 账号余额 ¥ 10.00，运行 1 个密钥')
  assert.equal(document.querySelectorAll('[data-sources=keys] .setting-item').length, 2)
  harness().querySelector('.setting-item-toggle').click()
  // A long list shows its first eight and folds the rest; the key's models stay with the key.
  await until(() => harness().querySelectorAll('[data-model]').length === 8)
  assert.match(harness().querySelector('.model-list header').textContent, /可用模型10 个/)
  await click('其余 2 个')
  assert.equal(harness().querySelectorAll('[data-model]').length, 10)
  await click('打开')
  assert.equal(sent('desktop/openSettingsDocument').length, 1)
  await click('用量明细')
  assert.equal(sent('desktop/deepseek/usage').length, 1)
  await click('退出登录')
  await until(() => button('登录'))
  // Removing the key leaves the choice in place and says what new tasks take meanwhile.
  deepseekRow().querySelector('.setting-item-head').click()
  ;(await until(() => removal('[data-provider=deepseek-official]')?.disabled === false && removal('[data-provider=deepseek-official]'))).click()
  ;(await until(() => find('[role=dialog] [data-variant=danger]'))).click()
  const defaultError = () => find('.model-preferences > .setting-row small[data-tone=error]')?.textContent
  await until(() => defaultError() === 'DeepSeek API 现在不可用，请换一个模型')
  assert.equal(find('#default-model').textContent, 'fixture-b')
  await window.session.signOut()
  await until(() => !find('.vora-account-picture'))
  await click('恢复使用')
  await until(() => defaultError() === 'DeepSeek API 现在不可用，先用 GPT')
  ;(await until(() => find('[data-engine=chatgpt] .setting-item-toggle'))).click()
  await until(() => find('[data-engine=chatgpt] [data-model=gpt] small')?.textContent === '快速实惠，适合简单任务')
  ;(await until(() => find('[data-engine=chatgpt] [role=switch]'))).click()
  await until(() => codex.ownConfig)
  ;[...find('[data-engine=chatgpt]').querySelectorAll('button')].find(node => node.textContent === '断开').click()
  await until(() => defaultError() === 'DeepSeek API 现在不可用，请换一个模型')
  assert.equal(codex.state, 'disconnected')
  // OpenCode runs without an account too: signing in is offered in its details, with the code to confirm in the browser.
  opencode = { state: 'connected', version: '2.6.7', account: false, names: [], usage: null, ownConfig: false, failure: null }
  window.dispatchEvent(new window.Event('focus'))
  const row = text => [...document.querySelectorAll('[data-sources=engines] .setting-item')].find(item => item.textContent.includes('OpenCode') && item.textContent.includes(text))
  ;(await until(() => row('正在用免费模型'))).querySelector('.setting-item-toggle').click()
  ;(await until(() => [...row('OpenCode 账号')?.querySelectorAll('button') ?? []].find(node => node.textContent === '登录'))).click()
  await until(() => row('在浏览器里确认代码 HX-42…'))
  assert.deepEqual(sent('partners/engines/opencode/start')[0][1], { task: 'login' })
  const listed = sent('preferences/default-model').length
  opencode = { ...opencode, state: 'connected', step: null, account: true, names: ['OpenCode'], usage: [{ label: '5 小时额度', usedPercent: 12.5, resetsAt: null }] }
  ;(await until(() => row('已登录 OpenCode 账号')?.querySelector('.setting-item-toggle'))).click()
  await until(() => row('5 小时额度'))
  assert.ok(!row('登录后可用你的套餐和余额'), 'signed in, it is not offered again')
  assert.ok(sent('preferences/default-model').length > listed, 'what the account adds is read')
  assert.equal(button('开通').getAttribute('aria-disabled'), 'true')
  // An account Vora's own models are open to has them in that row, with today's share, and DeepSeek Harness runs them without a key.
  vora = { state: 'open', usage: { usedPercent: 12.4, resetsAt: 1 } }
  await window.session.refresh()
  const own = () => find('[data-provider=vora]')
  ;(await until(() => own()?.querySelector('.setting-item-head'))).click()
  await until(() => own().querySelector('[data-model=flash]'))
  assert.match(own().textContent, /Vora 模型内测期间不扣积分内测今日用量已用 12%，0 点恢复/)
  assert.equal(button('开通'), undefined)
  await until(() => harness().querySelector('small').textContent === '运行 Vora 模型')
  assert(!harness().querySelector('[data-model=flash]'))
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
