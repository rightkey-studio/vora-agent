/** 接引擎 against a Host in memory: every state in words, the tasks the user starts, and the page from the light to the last button. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { accountClientPlugin } from '../account/build.mjs'
import { appearanceClientPlugin } from '../appearance/build.mjs'
import { preferencesClientPlugin } from '../preferences/build.mjs'
import { harnessOf, lineOf, recommended, rowOf } from './engines.mjs'
import { createSetup } from './store.mjs'

const missing = { state: 'missing', command: 'install it', installable: true, failure: null }
const none = { dsh: { state: 'signed-out', failure: null }, chatgpt: { state: 'missing', program: null }, opencode: missing, antigravity: missing, pi: missing }
const connected = { state: 'connected', version: '1.2.3', names: [] }
const view = (engines, rest) => ({ engines: { ...none, ...engines }, defaults: { sources: [], current: null }, last: null, waiting: false, unlisted: 0, ...rest })
const model = { engine: 'opencode', provider: 'opencode', model: 'free' }
const withModel = { sources: [{ engine: 'opencode', id: 'opencode', name: 'OpenCode', models: [{ id: 'free', name: 'Free' }] }], current: model, chosen: null }

test('Every state the Host reports has words in both languages', () => {
  const common = [missing, { ...missing, installable: false }, { ...missing, app: true }, { ...missing, state: 'installing', step: null }, { ...missing, state: 'installing', step: '下载' },
    { ...missing, failure: { kind: 'install', message: null } }, { ...missing, failure: { kind: 'install', message: '没有网络' } },
    { state: 'outdated', version: '1.0.0', minimum: '2.0.0', failure: null }, { state: 'outdated', version: '1.0.0', minimum: '2.0.0', installable: false, failure: null },
    { state: 'outdated', version: '1.0.0', minimum: '2.0.0', failure: { kind: 'update', message: null } }, { state: 'updating', step: null },
    { state: 'signed-out', failure: null }, { state: 'signed-out', failure: { kind: 'login', message: null } }, { state: 'signing-in', step: null },
    { state: 'unavailable', message: '起不来' }, { state: 'disconnected' }, { state: 'unread' }, connected]
  const program = { app: 'ChatGPT', loginCommand: 'codex login' }
  const states = {
    dsh: [none.dsh, { state: 'signed-out', failure: { kind: 'login', message: null } }, { state: 'signing-in' }, { state: 'connected', signedIn: true, keys: 0 }, { state: 'connected', signedIn: false, keys: 1 }, { state: 'unread' }],
    chatgpt: [none.chatgpt, { state: 'signed-out', program }, { state: 'signed-out', program: { ...program, app: null } }, { state: 'unavailable', message: '起不来' }, { state: 'disconnected' }, { state: 'unread' }, { state: 'connected', plan: 'Plus' }, { state: 'connected', plan: null }],
    opencode: [...common, { ...connected, names: ['OpenCode'] }], antigravity: common,
    // Pi has no account of its own.
    pi: common.filter(({ state, failure }) => !['signed-out', 'signing-in'].includes(state) && failure?.kind !== 'login'),
  }
  for (const lang of ['zh', 'en']) for (const [id, list] of Object.entries(states)) for (const state of list) for (const waiting of [false, true]) for (const last of [null, id]) {
    const now = view({ [id]: state }, { waiting, last }), row = rowOf(id, now, lang), said = [row.sub, row.status[0], row.action?.label ?? 'none', lineOf({ ...now, looking: false, mode: 'work' }, lang)]
    for (const words of said) assert.ok(typeof words === 'string' && words && !/undefined|null|=>/u.test(words), `${lang} ${id} ${JSON.stringify(state)}: ${said.join(' | ')}`)
  }
})

test('One way is recommended: the shortest to a first model', () => {
  const signedOut = { state: 'signed-out', failure: null }
  assert.equal(recommended(view()), 'opencode')
  assert.equal(recommended(view({ antigravity: signedOut })), 'antigravity')
  assert.equal(recommended(view({ chatgpt: signedOut, antigravity: signedOut })), 'chatgpt')
  assert.equal(recommended(view({ chatgpt: signedOut, opencode: { state: 'outdated' } })), 'opencode')
  assert.equal(recommended(view({ chatgpt: signedOut, antigravity: signedOut }, { last: 'antigravity' })), 'antigravity')
  assert.equal(recommended(view({ chatgpt: signedOut, opencode: { ...missing, failure: { kind: 'install', message: null } } }, { last: 'opencode' })), 'opencode', 'what failed is tried again')
  assert.equal(recommended(view({ opencode: { state: 'installing' } })), null)
  assert.equal(recommended(view({ opencode: connected })), null)
  assert.equal(recommended(view({ pi: connected })), 'opencode', 'Pi alone has no models')
})

test('A failed request counts as a failed sign-in only after signing in', () => {
  const account = { status: 'signed-out', catalog: { entries: [{ configured: false }] }, attempt: null, error: 'failed', requestError: 'failed' }
  assert.equal(harnessOf(account, false).failure, null)
  assert.equal(harnessOf(account, true).failure.kind, 'login')
  assert.equal(harnessOf({ ...account, error: 'expired', requestError: null }, false).failure.kind, 'login')
  assert.equal(harnessOf({ ...account, status: 'unavailable', error: null, requestError: null }, false), null)
  assert.equal(harnessOf({ ...account, catalog: { entries: [{ configured: true }, { configured: true, engine: 'pi' }] } }, false).keys, 1)
})

const until = async (check, message) => {
  for (let tries = 0; tries < 400; tries++) { if (check()) return; await new Promise(resolve => setTimeout(resolve, 10)) }
  assert.fail(message ?? String(check))
}

/** A Host whose engines and answers a test changes as it goes. */
function host(engines) {
  const state = { engines: structuredClone(engines), defaults: { sources: [], current: null, chosen: null }, calls: [], answers: {} }
  state.request = async (operation, payload) => {
    state.calls.push(operation)
    if (state.answers[operation]) return state.answers[operation](payload)
    if (operation === 'preferences/default-model') return state.defaults
    if (operation === 'partners/engines') return { codex: state.engines.chatgpt }
    const [, id, path] = operation.match(/^partners\/engines\/(\w+)(?:\/(.+))?$/u) ?? []
    if (id && !path) return state.engines[id]
    return {}
  }
  return state
}
function storeOn(t, state) {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'window'), dom = new JSDOM('')
  dom.window.vora = { subscribe: () => () => {} }
  globalThis.window = dom.window
  const account = { subscribe: () => () => {}, getSnapshot: () => ({ status: 'signed-out', catalog: { entries: [] }, attempt: null }), refresh: async () => {}, update: async () => ({}), changed: 0, modelsChanged() { account.changed++ } }
  const told = [], setup = createSetup({ request: state.request, account, accountText: ({ plan }) => plan, notify: kind => told.push(kind) })
  t.after(() => { setup.stop(); dom.window.close(); if (saved) Object.defineProperty(globalThis, 'window', saved); else delete globalThis.window })
  setup.start()
  return { setup, account, told, at: id => setup.getSnapshot().engines[id]?.state }
}

test('Installing follows the Host to a default model, and goes on after the page is left', async t => {
  const state = host(none), { setup, account, at } = storeOn(t, state)
  await until(() => at('opencode') === 'missing')
  state.answers['partners/engines/opencode/start'] = ({ task }) => { assert.equal(task, 'install'); return state.engines.opencode = { ...missing, state: 'installing', step: '下载' } }
  const started = setup.run('opencode', 'install')
  assert.equal(at('opencode'), 'installing', 'the row says so at once')
  await started
  setup.leave()
  assert.equal(account.changed, 1)
  state.engines.opencode = connected
  state.defaults = withModel
  await until(() => at('opencode') === 'connected')
  await until(() => account.changed === 2, 'the app reads the models again when the installation is done')
  const asked = state.calls.length
  await new Promise(resolve => setTimeout(resolve, 1200))
  assert.equal(state.calls.length, asked, 'then nobody asks any more')
})

test('A cancelled installation is stopped after it started, however fast the user is', async t => {
  const state = host(none), { setup, at } = storeOn(t, state), order = []
  await until(() => at('opencode') === 'missing')
  state.answers['partners/engines/opencode/start'] = async () => { await new Promise(resolve => setTimeout(resolve, 40)); order.push('start'); return { ...missing, state: 'installing', step: null } }
  state.answers['partners/engines/opencode/cancel'] = async () => { order.push('cancel'); return missing }
  void setup.run('opencode', 'install')
  await setup.run('opencode', 'cancel')
  assert.deepEqual(order, ['start', 'cancel'])
  assert.equal(at('opencode'), 'missing')
  assert.equal(setup.getSnapshot().stopping, null)
})

test('A request the Host refuses leaves the reason on the row, one that cannot be read says so', async t => {
  const state = host(none)
  state.answers['partners/engines/pi'] = () => { throw new Error('closed') }
  const { setup, at } = storeOn(t, state)
  await until(() => at('pi') === 'unread' && at('opencode') === 'missing')
  state.answers['partners/engines/opencode/start'] = () => { throw new Error('closed') }
  await setup.run('opencode', 'install')
  assert.deepEqual(setup.getSnapshot().engines.opencode.failure, { kind: 'install', message: null })
  delete state.answers['partners/engines/pi']
  await setup.run('pi', 'check')
  assert.equal(at('pi'), 'missing')
})

test('An engine that names no model is asked again, and after a while the page says so', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const state = host({ ...none, opencode: connected }), { setup, account } = storeOn(t, state), line = () => lineOf({ ...setup.getSnapshot(), looking: false, mode: 'work' }, 'zh')
  const settle = async () => { for (let turn = 0; turn < 20; turn++) await Promise.resolve() }
  await settle()
  assert.match(line(), /正在==读取它的模型/u)
  for (let turn = 0; turn < 5; turn++) { t.mock.timers.tick(3000); await settle() }
  assert.match(line(), /检查一下网络/u)
  state.defaults = withModel
  t.mock.timers.tick(3000)
  await settle()
  assert.match(line(), /找到了/u)
  setup.leave()
  assert.equal(account.changed, 1)
})

test('Behind the app nobody asks for ever', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const state = host({ ...none, opencode: connected }), { setup } = storeOn(t, state)
  const settle = async () => { for (let turn = 0; turn < 20; turn++) await Promise.resolve() }
  await settle()
  setup.leave()
  for (let turn = 0; turn < 8; turn++) { t.mock.timers.tick(3000); await settle() }
  const asked = state.calls.length
  for (let turn = 0; turn < 8; turn++) { t.mock.timers.tick(3000); await settle() }
  assert.equal(state.calls.length, asked)
})

test('ChatGPT is connected by itself once the user signed in there', async t => {
  const state = host({ ...none, chatgpt: { state: 'signed-out', program: { app: 'ChatGPT', loginCommand: 'x' } } }), { setup, at } = storeOn(t, state)
  await until(() => at('chatgpt') === 'signed-out')
  await setup.run('chatgpt', 'open')
  assert.ok(state.calls.includes('partners/engines/codex/open-app'))
  assert.equal(setup.getSnapshot().waiting, true)
  state.engines.chatgpt = { state: 'connected', account: { plan: 'Plus' } }
  await until(() => at('chatgpt') === 'connected')
  assert.equal(setup.getSnapshot().waiting, false)
  assert.equal(setup.getSnapshot().engines.chatgpt.plan, 'Plus')
})

test('The page opens for a new installation only, covers the app, and ends with a model', async t => {
  const result = await build({
    stdin: { contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { Setup } from './index.jsx'
      // As the login stage does: it marks itself while the first render is committed.
      const Stage = () => { React.useLayoutEffect(() => { document.documentElement.setAttribute('data-vora-gate', '') }, []); return null }
      window.show = props => {
        const root = createRoot(document.querySelector('.app-shell'), { onUncaughtError: error => window.failures.push(error.message) })
        root.render(<UIProvider>{props.gate && <Stage />}<Setup lang="zh" mode="work" preferences={{ seasonal: true, reduced: true }} {...props} /></UIProvider>)
        return () => root.unmount()
      }
    `, resolveDir: import.meta.dirname, loader: 'jsx' },
    plugins: [accountClientPlugin, appearanceClientPlugin, preferencesClientPlugin].map(plugin => plugin(() => {})), jsx: 'automatic',
    write: false, bundle: true, outdir: 'out', platform: 'browser', format: 'iife', loader: { '.ttf': 'file', '.woff2': 'file', '.svg': 'file', '.png': 'file', '.webp': 'file', '.mp4': 'file' },
  })
  const { window } = new JSDOM('<html lang="zh" data-motion="reduced"><body><div class="app-shell"></div></body></html>', { url: 'http://localhost/', pretendToBeVisual: true, runScripts: 'outside-only' })
  t.after(() => window.close())
  const state = host(none), { document } = window
  state.answers['preferences/models'] = () => ({ status: 'signed-out', entries: [{ name: 'deepseek-official', label: 'DeepSeek', configured: false, models: [] }] })
  Object.assign(window, { failures: [], matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), fetch: async () => { throw new Error('no art') }, ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    vora: { request: state.request, subscribe: () => () => {} } })
  window.console.error = () => {}
  window.eval(result.outputFiles.find(file => file.path.endsWith('.js')).text)
  const text = () => document.querySelector('.setup')?.textContent ?? '', button = name => [...document.querySelectorAll('.setup button')].find(node => node.textContent === name)

  const close = window.show({ first: false })
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.equal(document.querySelector('.setup'), null, 'whoever used the app before is left alone')
  close()
  window.localStorage.clear()

  const leave = window.show({ first: true, gate: true })
  await until(() => document.querySelector('.setup'))
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.equal(document.querySelector('.app-shell').inert, true)
  assert.ok(document.documentElement.hasAttribute('data-setup'))
  assert.equal(document.querySelector('.setup-list'), null, 'nothing begins under the login stage')
  assert.equal(state.calls.length, 0)
  document.documentElement.removeAttribute('data-vora-gate')
  await until(() => text().includes('推荐先装'))
  assert.equal(document.querySelectorAll('.setup-engine[data-phase=known]').length, 5)
  assert.equal(document.querySelector('[data-best]').dataset.engine, 'opencode')
  assert.ok(button('稍后设置'))
  leave()

  const again = window.show({ first: false })
  await until(() => button('安装'), 'left half-way, it comes back')
  state.answers['partners/engines/opencode/start'] = () => state.engines.opencode = { ...missing, state: 'installing', step: '下载' }
  button('安装').click()
  await until(() => text().includes('下载…') && button('取消'))
  state.engines.opencode = connected
  state.defaults = withModel
  await until(() => button('开始使用'))
  assert.match(text(), /OpenCode.*接好了/u)
  assert.match(text(), /来自 OpenCode，以后可以在设置里换/u)
  button('开始使用').click()
  await until(() => !document.querySelector('.setup'))
  assert.notEqual(document.querySelector('.app-shell').inert, true)
  assert.ok(!document.documentElement.hasAttribute('data-setup'))
  again()
  const last = window.show({ first: false })
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.equal(document.querySelector('.setup'), null)
  last()
  assert.deepEqual(window.failures, [])
})
