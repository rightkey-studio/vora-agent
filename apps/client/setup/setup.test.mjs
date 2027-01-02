/** The first pages against a Host in memory: every state of an engine in words, the tasks the user starts, and both ways from the welcome into the app. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { accountClientPlugin } from '../account/build.mjs'
import { appearanceClientPlugin } from '../appearance/build.mjs'
import { buttonOf, harnessOf, lineOf, noticeOf, recommended, rowOf, waitingLine } from './engines.mjs'
import { beginSetup, keepStep } from './progress.mjs'
import { createSetup } from './store.mjs'
import { MODES, QUESTIONS, lineOf as surveyLine, recommend } from './survey.mjs'

const missing = { state: 'missing', command: 'install it', installable: true, failure: null }
const none = { dsh: { state: 'signed-out', failure: null }, chatgpt: { state: 'missing', program: null }, opencode: missing, antigravity: missing, pi: { ...missing, node: { version: '24.9.0', ready: true, minimum: '22.19.0' } } }
const connected = { state: 'connected', version: '1.2.3', names: [] }
const view = (engines, rest) => ({ engines: { ...none, ...engines }, defaults: { sources: [], current: null }, last: null, waiting: null, stopping: null, region: null, unlisted: 0, ...rest })
const model = { engine: 'opencode', provider: 'opencode', model: 'free' }

test('Windows installs, cancels and retries managed engines without a terminal or a separate Node.js download', () => {
  for (const id of ['opencode', 'antigravity', 'pi']) {
    const state = fields => view({ [id]: { state: 'missing', managed: true, installable: true, ...fields } }, { last: id })
    const row = (fields, lang = 'zh') => rowOf(id, state(fields), lang)
    assert.deepEqual(row().action, { task: 'install', label: '安装' })
    assert.match(row().sub, /仅供 Vora 使用/u)
    assert.doesNotMatch(noticeOf(state(), 'zh').text, /Node/u)
    const old = { state: 'outdated', version: '1', minimum: '2' }
    assert.deepEqual(row(old).action, { task: 'update', label: '更新' })
    for (const [task, running, initial] of [['install', 'installing', {}], ['update', 'updating', old]]) {
      const progress = { state: running, step: '校验中' }
      assert.deepEqual(buttonOf(state(progress)), { words: 'enterEarly', primary: false })
      assert.deepEqual(row(progress).action, { task: 'cancel', label: '取消' })
      assert.equal(row(progress, 'en').sub, 'Verifying…')
      const failure = { kind: task, message: 'network' }
      assert.deepEqual(row({ ...initial, failure }, 'en').action, { task, label: 'Retry' })
      assert.match(row({ ...initial, failure }).sub, /network/u)
    }
  }
})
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
    pi: common.filter(({ state, failure }) => !['signed-out', 'signing-in'].includes(state) && failure?.kind !== 'login')
      .flatMap(state => [{ version: '24.9.0', ready: true }, { version: '20.1.0', ready: false }, { version: null, ready: false }].map(node => ({ ...state, node }))),
  }
  for (const lang of ['zh', 'en']) for (const [id, list] of Object.entries(states)) for (const state of list) for (const waiting of ['chatgpt', 'pi'].includes(id) ? [null, id] : [null]) for (const last of waiting ? [id] : [null, id]) for (const region of [null, 'CN', 'HK', 'MO']) {
    const now = view({ [id]: state }, { waiting, last, region }), row = rowOf(id, now, lang), notice = noticeOf(now, lang)
    const said = [row.sub, row.status[0], row.action?.label ?? 'none', lineOf({ ...now, looking: false, mode: 'work' }, lang), notice.text, notice.action.label, waitingLine(now, lang)]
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

test('Where a maker does not offer its engine, the row says so and nothing is recommended', () => {
  const signedOut = { state: 'signed-out', failure: null, program: { app: 'ChatGPT' } }, installed = view({ chatgpt: signedOut, antigravity: signedOut, opencode: { ...missing, state: 'unread' } }, { region: 'CN' })
  assert.equal(rowOf('chatgpt', installed, 'zh').sub, 'OpenAI 未向中国大陆开放，可能无法使用')
  assert.equal(rowOf('antigravity', installed, 'zh').sub, 'Google 未向中国大陆开放，可能无法使用')
  assert.equal(rowOf('chatgpt', installed, 'zh').action.task, 'open', 'it is not kept from the user')
  assert.equal(recommended(installed), null)
  assert.equal(noticeOf(installed, 'zh').text, '还没有可用的模型')
  const abroad = { ...installed, region: 'HK' }
  assert.match(rowOf('chatgpt', abroad, 'zh').sub, /中国香港/u)
  assert.equal(recommended(abroad), 'antigravity', 'Google leaves out the mainland only')
  assert.equal(recommended({ ...installed, region: null }), 'chatgpt')
  assert.doesNotMatch(rowOf('chatgpt', view({ chatgpt: { state: 'connected', plan: 'Plus' } }, { region: 'CN' }), 'zh').sub, /开放/u)
})

test('Pi asks for the Node.js it needs before it can be installed', () => {
  const pi = node => view({ pi: { ...missing, node } }), old = rowOf('pi', pi({ version: '20.1.0', ready: false }), 'zh')
  assert.equal(old.sub, '当前 Node.js 20.1.0，需要 22.19 或更高版本')
  assert.deepEqual(old.action, { label: '下载 Node.js', task: 'node', url: 'https://nodejs.org/zh-cn/download' })
  assert.equal(rowOf('pi', pi({ version: null, ready: false }), 'zh').action.task, 'node')
  assert.equal(rowOf('pi', pi({ version: '22.19.0', ready: true }), 'zh').action.task, 'install')
})

test('The button says whether one can begin, and is heavy only once a model answers', () => {
  const at = (engines, rest) => buttonOf({ ...view(engines, rest), looking: false, mode: 'work' }), later = { words: 'later', primary: false }, enter = { words: 'enter', primary: false }
  assert.equal(buttonOf({ ...view(), looking: true, mode: 'work' }), null)
  assert.deepEqual(at({ opencode: connected }, { defaults: withModel }), { words: 'enter', primary: true })
  assert.deepEqual(at(), later)
  assert.deepEqual(at({ opencode: { ...missing, state: 'installing', step: null } }), enter, 'it brings its own models')
  assert.deepEqual(at({ opencode: connected }), enter, 'its models are being read')
  assert.deepEqual(at({ opencode: connected }, { unlisted: 5 }), later)
  assert.deepEqual(at({ pi: { ...missing, state: 'installing', step: null } }), later, 'it still needs a key')
  assert.deepEqual(buttonOf({ ...view(), looking: false, mode: 'canvas' }), enter)
  assert.deepEqual(buttonOf({ engines: { dsh: null, chatgpt: null, opencode: null, antigravity: null, pi: null }, defaults: null, looking: false, mode: 'work' }), later, 'a Host that never answers holds nobody')
})

test('In the app the chat tells how far it is, and offers the one step that goes on', () => {
  const say = (engines, rest) => { const { text, busy, action } = noticeOf(view(engines, rest), 'zh'); return [text, busy, action.label, action.task] }
  const installing = { ...missing, state: 'installing', step: null }, signedOut = { state: 'signed-out', failure: null }
  assert.deepEqual(say(), ['还没有可用的模型', false, '设置模型', undefined])
  assert.deepEqual(say({ opencode: installing, pi: { ...none.pi, state: 'installing' } }, { last: 'pi' }), ['正在安装 OpenCode', true, '查看', undefined], 'what can be used first comes first')
  assert.deepEqual(say({ antigravity: installing }, { last: 'antigravity' }), ['正在安装 Antigravity CLI，装好后还要登录', true, '查看', undefined])
  assert.deepEqual(say({ antigravity: signedOut }), ['Antigravity CLI 已经装好，登录后就能用', false, '登录', 'login'])
  assert.deepEqual(say({ opencode: { ...missing, failure: { kind: 'install', message: null } } }, { last: 'opencode' }), ['OpenCode 没有装上', false, '重试', 'install'])
  assert.deepEqual(say({ opencode: connected }), ['正在读取 OpenCode 的模型', true, '查看', undefined])
  assert.deepEqual(say({ pi: connected }, { last: 'pi' }), ['Pi 已经装好，填写密钥后就能用', false, '填写密钥', undefined])
  assert.deepEqual(say({ antigravity: signedOut }, { last: 'opencode' })[0], 'Antigravity CLI 已经装好，登录后就能用', 'the last one having nothing to say hides nothing')
  assert.equal(waitingLine(view({ opencode: installing }), 'zh'), 'OpenCode 正在装，装好我们就能开始。')
  assert.equal(waitingLine(view(), 'zh'), '先接一个模型，我们就能开始了。')
})

test('OpenCode answers with its free models while its user signs in', () => {
  const now = view({ opencode: { ...connected, account: false, state: 'signing-in', step: null } }, { defaults: withModel, last: 'opencode' })
  assert.deepEqual(buttonOf({ ...now, looking: false, mode: 'work' }), { words: 'enter', primary: true })
  assert.equal(rowOf('opencode', view({ opencode: { ...connected, account: false } }), 'zh').action.task, 'login')
  assert.equal(rowOf('opencode', view({ opencode: { ...connected, account: true } }), 'zh').action, null)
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
  const told = [], setup = createSetup({ request: state.request, account, accountText: ({ plan }) => plan })
  setup.tell(kind => told.push(kind))
  t.after(() => { leave(); dom.window.close(); if (saved) Object.defineProperty(globalThis, 'window', saved); else delete globalThis.window })
  const leave = setup.watch()
  return { setup, account, told, leave, at: id => setup.getSnapshot().engines[id]?.state }
}

test('Installing follows the Host to a default model, and goes on after the page is left', async t => {
  const state = host(none), { setup, account, leave, at } = storeOn(t, state)
  await until(() => at('opencode') === 'missing')
  state.answers['partners/engines/opencode/start'] = ({ task }) => { assert.equal(task, 'install'); return state.engines.opencode = { ...missing, state: 'installing', step: '下载' } }
  const started = setup.run('opencode', 'install')
  assert.equal(at('opencode'), 'installing', 'the row says so at once')
  await started
  leave()
  assert.equal(account.changed, 0)
  state.engines.opencode = connected
  state.defaults = withModel
  await until(() => at('opencode') === 'connected')
  await until(() => account.changed > 0 && setup.getSnapshot().defaults.current, 'the app reads the models again when the installation is done')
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
  assert.equal(account.changed, 2, 'the app hears of the engine, then of its model')
})

test('Behind the app nobody asks for ever', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const state = host({ ...none, opencode: connected }), { leave } = storeOn(t, state)
  const settle = async () => { for (let turn = 0; turn < 20; turn++) await Promise.resolve() }
  await settle()
  leave()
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
  assert.equal(setup.getSnapshot().waiting, 'chatgpt')
  state.engines.chatgpt = { state: 'connected', account: { plan: 'Plus' } }
  state.defaults = withModel
  await until(() => at('chatgpt') === 'connected' && setup.getSnapshot().defaults.current)
  assert.equal(setup.getSnapshot().waiting, null)
  assert.equal(setup.getSnapshot().engines.chatgpt.plan, 'Plus')
})

test('Node.js is the user\'s to install: its page opens, and Pi is looked at again when they come back', async t => {
  const old = { ...missing, node: { version: null, ready: false } }, state = host({ ...none, pi: old }), { setup, at } = storeOn(t, state), opened = []
  state.answers['desktop/openExternal'] = ({ url }) => { opened.push(url); return true }
  await until(() => at('pi') === 'missing')
  await setup.run('pi', 'node', 'https://nodejs.org/zh-cn/download')
  assert.deepEqual(opened, ['https://nodejs.org/zh-cn/download'])
  assert.equal(rowOf('pi', setup.getSnapshot(), 'zh').status[0], '等待安装')
  window.dispatchEvent(new window.Event('focus'))
  await until(() => state.calls.filter(call => call === 'partners/engines/pi').length === 2)
  assert.equal(setup.getSnapshot().waiting, 'pi', 'not there yet')
  state.engines.pi = none.pi
  window.dispatchEvent(new window.Event('focus'))
  await until(() => setup.getSnapshot().waiting === null)
  assert.equal(rowOf('pi', setup.getSnapshot(), 'zh').action.task, 'install')
})

test('Where the network comes out is asked again each time the user comes back', async t => {
  const state = host(none), { setup } = storeOn(t, state)
  state.answers['desktop/region'] = () => 'CN'
  window.dispatchEvent(new window.Event('focus'))
  await until(() => setup.getSnapshot().region === 'CN')
  state.answers['desktop/region'] = () => { throw new Error('offline') }
  window.dispatchEvent(new window.Event('focus'))
  await until(() => setup.getSnapshot().region === null)
})

const page = () => build({
  stdin: { contents: `
    import React from 'react'
    import { createRoot } from 'react-dom/client'
    import { UIProvider } from '../../../packages/ui/index.jsx'
    import { Login, session } from '../account/index.jsx'
    import { Setup, beginSetup } from './index.jsx'
    // Which release sends everybody through again is for a test to say, not for release.json.
    window.show = ({ first, again = false, round = '0.1.0', lang: began = 'zh' }) => {
      const root = createRoot(document.querySelector('.app-shell'), { onUncaughtError: error => window.failures.push(error.message) }), start = again ? 'open' : beginSetup(first, session, round)
      function App() {
        const [lang, onLang] = React.useState(began), [mode, setMode] = React.useState(localStorage.mode ?? 'work'), enter = next => { localStorage.mode = next; setMode(next) }
        return <><Login lang={lang} /><Setup start={start} again={again} lang={lang} onLang={onLang} desk={{ mode, enter, change: next => { enter(next); window.opened.push(next) } }} preferences={{ seasonal: true, reduced: true }} /></>
      }
      root.render(<UIProvider><App /></UIProvider>)
      window.leave = () => root.unmount()
    }
  `, resolveDir: import.meta.dirname, loader: 'jsx' },
  plugins: [accountClientPlugin, appearanceClientPlugin].map(plugin => plugin(() => {})), jsx: 'automatic',
  write: false, bundle: true, outdir: 'out', platform: 'browser', format: 'iife', loader: { '.ttf': 'file', '.woff2': 'file', '.svg': 'file', '.png': 'file', '.webp': 'file', '.mp4': 'file' },
})
const bundled = page().then(result => result.outputFiles.find(file => file.path.endsWith('.js')).text)

/** The pages in a window of their own. `account` is what the Host says about the Vora account. `restart` loads them again, with what the app kept. */
async function open(t, { storage = {}, motion = 'reduced' } = {}) {
  const script = await bundled
  const { window } = new JSDOM(`<html lang="zh" data-motion="${motion}"><body><div class="app-shell"></div></body></html>`, { url: 'http://localhost/', pretendToBeVisual: true, runScripts: 'outside-only' })
  t.after(() => { window.leave(); window.close() })
  const state = host(none), { document } = window, account = { status: 'signed-out', methods: { email: true, providers: [] } }, sent = []
  Object.assign(state.answers, {
    'preferences/models': () => ({ status: 'signed-out', entries: [{ name: 'deepseek-official', label: 'DeepSeek', configured: false, models: [] }] }),
    'account/session/get': () => ({ ok: true, value: { ...account } }), 'account/session/skip': () => ({ ok: true, value: Object.assign(account, { guest: true }) }),
    'desktop/survey/submit': payload => { sent.push(JSON.parse(JSON.stringify(payload))); return true },
  })
  for (const [key, value] of Object.entries(storage)) window.localStorage.setItem(key, value)
  Object.assign(window, { failures: [], opened: [], matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), fetch: async () => { throw new Error('no art') }, ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    vora: { request: state.request, subscribe: () => () => {} } })
  window.console.error = () => {}
  window.eval(script)
  const text = () => document.querySelector('.setup')?.textContent.replaceAll('\u00a0', ' ') ?? '', button = name => [...document.querySelectorAll('.setup button, .vora-stage button')].find(node => node.textContent.startsWith(name))
  const press = async name => { await until(() => button(name) && !button(name).hasAttribute('aria-disabled'), name); button(name).click() }
  const speak = async name => {
    document.querySelector('.setup-language').dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true, button: 0 }))
    const item = () => [...document.querySelectorAll('[role=menuitem]')].find(node => node.textContent === name)
    await until(item, 'the languages')
    assert.equal(document.querySelector('[role=menuitem][aria-current]').textContent, document.querySelector('.setup-language').textContent)
    item().click()
    await until(() => !document.querySelector('[role=menu]') && document.querySelector('.setup-language').textContent === name, name)
  }
  return { window, document, state, account, sent, text, button, press, speak, stage: () => document.querySelector('.vora-stage:not([data-closing])') }
}
async function answer({ press, text }, ...answers) {
  await press('开始')
  for (const [at, chosen] of answers.entries()) {
    await until(() => text().includes(['哪些领域', '想先让我帮你', '用 AI 多吗', '从哪里知道'][at]))
    for (const name of [chosen].flat()) await press(name)
    await press('继续')
  }
}

test('a returning guest sees the loading shell until the account answers, without a login portrait', async t => {
  const { window, document, state, stage } = await open(t, { storage: { navWidth: '312' } })
  const pending = Promise.withResolvers()
  state.answers['account/session/get'] = () => pending.promise
  window.show({ first: false })
  await until(() => document.querySelector('.startup-shell .vora-loader'))
  assert.equal(stage().querySelector('.startup-shell').style.getPropertyValue('--nav-width'), '312px')
  assert.match(stage().textContent, /加载中/)
  assert.equal(stage().querySelector('.vora-stage-portrait'), null)
  pending.resolve({ ok: true, value: { status: 'signed-out', guest: true } })
  await until(() => !stage())
  assert.equal(document.querySelector('.vora-stage-portrait'), null)
  assert.deepEqual(window.failures, [])
})

test('Whoever used the app before is left alone', async t => {
  const { window, document, stage } = await open(t)
  window.show({ first: false })
  await until(() => stage()?.querySelector('input'))
  assert.equal(document.querySelector('.setup'), null)
  assert.deepEqual(window.failures, [])
})

test('From the questions to an engine without an account', async t => {
  const first = await open(t), { window, document, state, sent, text, button, press, stage } = first
  window.show({ first: true })
  await until(() => button('开始'))
  assert.equal(stage(), null, 'nobody is asked to sign in first')
  assert.equal(document.querySelector('.app-shell').inert, true)
  assert.ok(document.documentElement.hasAttribute('data-setup'))
  await press('开始')
  await until(() => button('继续'))
  assert.equal(button('继续').getAttribute('aria-disabled'), 'true')
  button('继续').click()
  await press('自媒体')
  await press('继续')
  await until(() => text().includes('做内容既要追节奏'))
  await press('返回')
  await until(() => document.querySelector('[role=checkbox][aria-checked=true]')?.textContent === '自媒体', 'the answer is kept')
  await press('技术开发')
  await until(() => document.querySelectorAll('[role=checkbox][aria-checked=true]').length === 2, 'the first question takes several')
  await press('继续')
  await until(() => text().includes('这几个领域我都能搭把手'))
  await press('随便看看')
  await press('编程与软件')
  await until(() => document.querySelectorAll('[role=checkbox][aria-checked=true]').length === 1, 'looking around stands alone')
  await press('继续')
  await press('熟悉编程工具')
  await press('继续')
  await press('朋友推荐')
  assert.equal(sent.length, 0)
  await press('继续')
  await until(() => text().includes('建议先从全能模式'))
  assert.equal(state.calls.filter(call => call.startsWith('partners/')).length, 0, 'the engines are not looked for yet')
  await press('进入全能模式')
  await until(() => text().includes('推荐先装'))
  assert.deepEqual(sent, [{ version: 2, answers: { job: ['media', 'dev'], want: ['code'], aiLevel: ['advanced'], from: ['friend'] }, lang: 'zh' }])
  assert.equal(stage(), null, 'and nobody is asked to sign in afterwards')
  assert.ok(state.calls.includes('account/session/skip'))
  assert.equal(document.querySelectorAll('.setup-engine[data-phase=known]').length, 5)
  assert.equal(document.querySelector('[data-best]').dataset.engine, 'opencode')
  assert.equal([...document.querySelectorAll('.setup-engine')].map(node => node.dataset.engine).join(), 'dsh,opencode,chatgpt,antigravity,pi')
  assert.equal(document.querySelectorAll('.setup-engine .vora-help').length, 5)
  assert.ok(button('稍后设置'))
  state.answers['partners/engines/opencode/start'] = () => state.engines.opencode = { ...missing, state: 'installing', step: '下载' }
  await press('安装')
  await until(() => text().includes('下载…') && button('取消'))
  assert.equal(document.querySelector('#setup-done').textContent, '开始使用')
  assert.equal(document.querySelector('#setup-done').dataset.variant, 'secondary')
  state.engines.opencode = connected
  state.defaults = withModel
  await until(() => document.querySelector('#setup-done').dataset.variant === 'primary')
  assert.match(text(), /OpenCode.*接好了/u)
  assert.match(text(), /来自 OpenCode，以后可以在设置里换/u)
  await press('开始使用')
  await until(() => !document.querySelector('.setup'))
  assert.notEqual(document.querySelector('.app-shell').inert, true)
  assert.ok(!document.documentElement.hasAttribute('data-setup'))
  assert.deepEqual(window.opened, ['work'])
  assert.equal(window.localStorage.getItem('vora.setup.v1'), 'done')
  assert.deepEqual(window.failures, [])
})

test('A new installation draws everything once under the loading window, before its first page', async t => {
  const { window, document, text, press } = await open(t, { motion: 'full' })
  // jsdom schedules frames with system timers, whose resolution can be coarser than a frame.
  const frame = window.requestAnimationFrame
  let busy = true, stamp = window.performance.now()
  window.requestAnimationFrame = run => frame.call(window, () => run(stamp += busy ? 50 : 16))
  const cover = () => document.querySelector('.setup-cover'), warm = () => document.querySelector('.setup-warm'), parts = []
  window.show({ first: true })
  await until(() => warm())
  new window.MutationObserver(() => { const part = warm()?.dataset.part; if (part && part !== parts.at(-1)) parts.push(part) }).observe(cover(), { subtree: true, attributes: true, attributeFilter: ['data-part'] })
  assert.match(cover().querySelector('.startup-detail').textContent, /正在准备界面/)
  assert.ok(warm().hasAttribute('inert') && warm().getAttribute('aria-hidden') === 'true')
  parts.push(warm().dataset.part)
  await new Promise(resolve => setTimeout(resolve, 300))
  assert.equal(parts.length, 1, 'a part stays until the window keeps up')
  assert.equal(document.querySelector('.setup-stage'), null, 'no page is shown yet')
  assert.ok(document.querySelector('.setup-corner').hidden)
  busy = false
  await until(() => document.querySelector('.setup-stage'))
  assert.deepEqual(parts, ['app', 'question', 'canvas', 'work', 'glow', 'sweep', 'engines', 'tour'])
  assert.equal(warm(), null)
  await until(() => !cover())
  await press('开始')
  await until(() => text().includes('哪些领域'))
  assert.equal(cover(), null)
  assert.deepEqual(window.failures, [])
})

test('Nothing is drawn ahead without motion or for a repeat', async t => {
  for (const [motion, options] of [['reduced', { first: true }], ['full', { first: false, again: true }]]) {
    const { window, document, account } = await open(t, { motion })
    if (options.again) account.guest = true
    window.show(options)
    // jsdom runs no animations, so the loading shell never says that it has faded.
    await until(() => {
      document.querySelector('.vora-stage[data-closing]')?.dispatchEvent(new window.Event('animationend', { bubbles: true }))
      return document.querySelector('.setup-stage')
    })
    assert.equal(document.querySelector('.setup-cover'), null, motion)
  }
})

test('A release sends everybody through once more, whoever is signed in too, and shows both tours again', async t => {
  const kept = { 'vora.setup.v1': 'done', 'vora.tour.v1': '{"seen":["work","canvas"]}', mode: 'canvas' }
  const shown = await open(t, { storage: kept }), { window, document, state, account, text, press, stage } = shown
  Object.assign(account, { status: 'signed-in', account: { email: 'a@b.c' } })
  window.show({ first: false, round: '9.0.0' })
  await answer(shown, '技术开发', ['编程与软件'], '熟悉编程工具', '朋友推荐')
  await press('进入全能模式')
  await until(() => text().includes('推荐先装'))
  assert.equal(stage(), null)
  assert.equal(account.status, 'signed-in', 'nobody is signed out by it')
  await press('稍后设置')
  await until(() => !document.querySelector('.setup'))
  assert.deepEqual(window.opened, ['work'], 'out of the canvas it was left in')
  assert.equal(window.localStorage.getItem('vora.tour.v1'), '{"seen":[]}')
  assert.equal(state.calls.filter(call => call === 'desktop/survey/submit').length, 1)
  assert.deepEqual(window.failures, [])
})

test('Asked for once more, all of it is shown, nothing is sent, and the next start is as before', async t => {
  const kept = { 'vora.setup.v1': 'done', 'vora.tour.v1': '{"seen":["work","canvas"]}', mode: 'canvas' }
  const shown = await open(t, { storage: kept }), { window, document, sent, account, text, press, stage } = shown
  Object.assign(account, { status: 'signed-in', account: { email: 'a@b.c' } })
  window.show({ first: false, again: true })
  await answer(shown, '技术开发', ['编程与软件'], '熟悉编程工具', '朋友推荐')
  assert.equal(window.localStorage.getItem('vora.setup.v1'), 'done', 'left half-way it does not come back')
  await press('进入全能模式')
  await until(() => text().includes('推荐先装'))
  assert.equal(stage(), null)
  await press('稍后设置')
  await until(() => !document.querySelector('.setup'))
  assert.deepEqual(sent, [], 'the answers are not counted twice')
  assert.equal(window.localStorage.getItem('vora.tour.v1'), '{"seen":[]}', 'the tour of the window follows')
  assert.deepEqual(window.opened, ['work'])
  assert.deepEqual(window.failures, [])
})

test('A repeat is left with Escape or its cross, and the app is as it was', async t => {
  const kept = { 'vora.setup.v1': 'done', 'vora.tour.v1': '{"seen":["work","canvas"]}', mode: 'canvas' }
  for (const leave of [
    ({ window }) => window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
    ({ document }) => document.querySelector('#setup-quit').click(),
  ]) {
    const shown = await open(t, { storage: kept }), { window, document } = shown
    shown.account.guest = true
    window.show({ first: false, again: true })
    await answer(shown, '技术开发')
    leave(shown)
    await until(() => !document.querySelector('.setup'))
    assert.notEqual(document.querySelector('.app-shell').inert, true)
    assert.deepEqual([window.opened, window.localStorage.mode, window.localStorage.getItem('vora.tour.v1')], [[], 'canvas', kept['vora.tour.v1']])
    assert.deepEqual(window.failures, [])
  }
  const first = await open(t)
  first.window.show({ first: true })
  await until(() => first.button('开始'))
  assert.equal(first.document.querySelector('#setup-quit'), null, 'a new installation goes through')
  first.window.dispatchEvent(new first.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await new Promise(resolve => setTimeout(resolve, 400))
  assert.ok(first.document.querySelector('.setup'))
})

test('Which installations a release sends through again', () => {
  const kept = new Map(), before = globalThis.localStorage
  globalThis.localStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value) } }
  const held = [], session = { hold: () => held.push('hold'), requestFor: reason => held.push(reason) }
  try {
    kept.set('vora.setup.v1', 'done')
    assert.equal(beginSetup(false, session, '0.1.13'), 'done', 'a release that asks for nothing')
    assert.equal(beginSetup(false, session, '0.1.15'), 'open')
    keepStep('engines')
    assert.equal(beginSetup(false, session, '0.1.15'), 'engines', 'left half-way it goes on there')
    keepStep('done')
    assert.equal(beginSetup(false, session, '0.1.15'), 'done', 'once is enough, in the releases after it too')
    assert.equal(beginSetup(false, session, '0.1.13'), 'done', 'back to a version before it')
    assert.equal(beginSetup(false, session, '0.2.0'), 'open', 'and the next one that asks')
    kept.clear()
    assert.equal(beginSetup(true, session, '0.2.0'), 'open')
    keepStep('done')
    assert.equal(beginSetup(false, session, '0.2.0'), 'done', 'a new installation has just been through')
    assert.deepEqual(held, ['hold', 'hold', 'hold'])
  } finally { globalThis.localStorage = before }
})

test('The language is changed on any page, with everything chosen so far kept', async t => {
  const { window, document, sent, text, button, press, speak } = await open(t)
  window.show({ first: true })
  await until(() => button('开始'))
  await speak('English')
  await until(() => button('Start') && !/\p{Script=Han}/u.test(text()), 'the first page is in English')
  await speak('中文')
  await press('开始')
  await press('技术开发')
  await speak('English')
  await until(() => document.querySelector('[role=checkbox][aria-checked=true]') && !/\p{Script=Han}/u.test(text()), 'the answer is kept')
  await speak('中文')
  await press('继续')
  await press('编程与软件')
  await press('继续')
  await press('熟悉编程工具')
  await press('继续')
  await press('朋友推荐')
  await press('继续')
  await press('进入全能模式')
  await until(() => text().includes('推荐先装'))
  assert.equal(sent.length, 1)
  await speak('English')
  await until(() => !/\p{Script=Han}/u.test(text()), 'the engines are in English')
  const want = JSON.parse(window.localStorage.getItem('vora.first.want'))
  assert.equal(want.zh, '编程与软件、产品研发')
  assert.ok(want.en && !/\p{Script=Han}/u.test(want.en), 'she can speak of it in either language')
  assert.equal(sent.length, 1, 'the answers are not sent again')
  assert.deepEqual(window.failures, [])
})

test('The canvas asks for the account, and opens once an engine is settled', async t => {
  const shown = await open(t), { window, document, state, account, text, press, stage } = shown
  window.show({ first: true })
  await answer(shown, '影视', ['做图'], '经常用来', '小红书')
  await until(() => text().includes('建议先从画布模式'))
  await press('进入画布模式')
  await until(() => stage()?.textContent.includes('画布和出图需要 Vora 账号'))
  assert.equal(state.calls.filter(call => call.startsWith('partners/')).length, 0, 'nothing begins under the login stage')
  assert.equal(window.localStorage.getItem('vora.setup.v1'), 'login')
  Object.assign(account, { status: 'signed-in', account: { email: 'a@b.c' } })
  window.dispatchEvent(new window.Event('focus'))
  await until(() => text().includes('推荐先装'))
  await press('开始使用')
  await until(() => !document.querySelector('.setup'))
  assert.deepEqual(window.opened, ['canvas'])
  assert.deepEqual(window.failures, [])
})

test('The login stage speaks the chosen language, its failures too', async t => {
  const { window, document, state, button, press, speak, stage } = await open(t)
  window.show({ first: true })
  await until(() => button('开始'))
  await speak('English')
  await press('Start')
  for (const step of [1, 2, 3, 4]) {
    await until(() => document.querySelectorAll('.setup-steps [data-on]').length === step)
    await press(document.querySelector('.setup-option').textContent)
    await press('Next')
  }
  await until(() => document.querySelector('.setup-mode'))
  await press(document.querySelector('.setup-foot > button:last-child').textContent)
  await until(() => stage()?.textContent.includes('need a Vora account'))
  assert.doesNotMatch(stage().textContent + stage().querySelector('input').placeholder, /\p{Script=Han}/u)
  state.answers['account/session/send-code'] = () => ({ ok: false, error: { code: 'email-invalid', message: '邮箱格式不对，请检查后重试', details: { field: 'email' } } })
  stage().querySelector('[role=checkbox]').click()
  await press('Send code')
  await until(() => stage().querySelector('[role=alert]')?.textContent === 'Check the email address and try again')
  assert.deepEqual(window.failures, [])
})

test('Closed at the login stage, it asks again next time, and 全能模式 needs no account', async t => {
  const shown = await open(t, { storage: { 'vora.setup.v1': 'login', mode: 'canvas' } }), { window, text, press, sent } = shown
  window.show({ first: false })
  await press('先用全能模式')
  await until(() => text().includes('推荐先装'))
  assert.deepEqual(window.opened, ['work'])
  assert.equal(window.localStorage.getItem('vora.setup.v1'), 'engines')
  assert.equal(sent.length, 0)
  assert.deepEqual(window.failures, [])
})

test('Left at the engines, it comes back to them', async t => {
  const { window, state, account, button } = await open(t, { storage: { 'vora.setup.v1': 'engines' } })
  account.guest = true
  window.show({ first: false })
  await until(() => button('安装'))
  assert.ok(!state.calls.includes('desktop/survey/submit'))
})

test('What can be downloaded beside the engines is ticked as far as the disk has room, and fetched once the user goes on', async t => {
  const { window, document, state, account, text, button, press } = await open(t, { storage: { 'vora.setup.v1': 'engines' } })
  const GB = 1_000_000_000, sent = [], room = { bytes: GB }, model = total => ({ phase: 'missing', loaded: 0, total })
  const option = name => [...document.querySelectorAll('.setup-extra [role=checkbox]')].find(node => node.textContent.startsWith(name)), ticked = () => [...document.querySelectorAll('.setup-extra [aria-checked=true]')].length
  Object.assign(state.answers, {
    'voice/model': () => model(240e6), 'voice/speech': () => model(874e6), 'voice/model/room': () => ({ ...room }),
    'voice/model/download': () => { sent.push('model'); return { ...model(240e6), phase: 'downloading' } }, 'voice/speech/download': () => { sent.push('speech'); return { ...model(874e6), phase: 'queued' } },
  })
  account.guest = true
  window.show({ first: false })
  await until(() => option('语音消息') && button('安装'))
  await until(() => ticked() === 1)
  assert.equal(option('语音输入').getAttribute('aria-checked'), 'true', 'the smaller one fits, both do not')
  assert.match(text(), /建议选上，体验更好。进入后在后台下载，共 240 MB/u)
  option('语音输入').click()
  await until(() => ticked() === 0)
  assert.match(text(), /建议选上，体验更好。以后也能在设置里下载/u)
  option('语音消息').click()
  await until(() => ticked() === 1)
  assert.match(text(), /进入后在后台下载，共 874 MB/u)
  option('语音输入').click()
  await until(() => option('语音输入').textContent.includes('还需要 114 MB'))
  assert.equal(ticked(), 1)
  room.bytes = 2 * GB
  option('语音输入').click()
  await until(() => ticked() === 2)
  assert.match(text(), /共 1\.1 GB/u)
  assert.deepEqual(sent, [])
  await press('稍后设置')
  await until(() => sent.length === 2)
  assert.deepEqual(sent, ['model', 'speech'])
  assert.deepEqual(window.failures, [])
})

test('With room for both voice models both are ticked, and what the user unticks is not fetched', async t => {
  const { window, document, state, account, text, button, press } = await open(t, { storage: { 'vora.setup.v1': 'engines' } })
  const sent = [], model = total => ({ phase: 'missing', loaded: 0, total })
  const options = () => [...document.querySelectorAll('.setup-extra [role=checkbox]')], ticked = () => options().filter(node => node.getAttribute('aria-checked') === 'true').length
  Object.assign(state.answers, {
    'voice/model': () => model(240e6), 'voice/speech': () => model(874e6), 'voice/model/room': () => ({ bytes: 1e12 }),
    'voice/model/download': () => { sent.push('model'); return model(240e6) }, 'voice/speech/download': () => { sent.push('speech'); return model(874e6) },
  })
  account.guest = true
  window.show({ first: false })
  await until(() => button('安装') && ticked() === 2)
  assert.match(text(), /共 1\.1 GB/u)
  options().find(node => node.textContent.startsWith('语音消息')).click()
  await until(() => ticked() === 1)
  await press('稍后设置')
  await until(() => sent.length)
  await new Promise(resolve => setTimeout(resolve, 50))
  assert.deepEqual(sent, ['model'])
  assert.deepEqual(window.failures, [])
})

test('A model that is there or cannot run here is not offered', async t => {
  const { window, document, state, account, button } = await open(t, { storage: { 'vora.setup.v1': 'engines' } })
  Object.assign(state.answers, { 'voice/model': () => ({ phase: 'ready', loaded: 1, total: 1 }), 'voice/speech': () => ({ phase: 'unsupported', loaded: 0, total: 0 }) })
  account.guest = true
  window.show({ first: false })
  await until(() => button('安装'))
  assert.equal(document.querySelector('.setup-extra'), null)
})

test('Every question has words, an icon and a line for every answer before it', () => {
  const icons = readFileSync(new URL('../../../packages/icons/index.jsx', import.meta.url), 'utf8')
  for (const lang of ['zh', 'en']) {
    const words = value => assert.ok(typeof value?.[lang] === 'string' && value[lang], JSON.stringify(value))
    for (const [at, question] of QUESTIONS.entries()) {
      words(question.title)
      for (const option of question.options) {
        words(option.label)
        if (option.sublabel) words(option.sublabel)
        assert.ok(option.icon.startsWith('brand:') || new RegExp(`[ {]${option.icon}: `, 'u').test(icons), option.icon)
      }
      const before = QUESTIONS[at - 1]
      for (const { id } of before?.options ?? [{ id: null }]) assert.match(surveyLine(at, before ? { [before.id]: [id] } : {}, lang), /==/u)
    }
    for (const place of ['welcome', 'choose']) assert.match(surveyLine(place, {}, lang), /==/u)
    for (const mode of MODES) { words(mode.label); words(mode.description) }
  }
})

test('The mode is suggested by a clear lead, and more choices give no advantage', () => {
  assert.equal(recommend({ job: ['film'], want: ['picture'] }).mode, 'canvas')
  assert.equal(recommend({ job: ['dev'], want: ['code', 'docs', 'auto'] }).work, 6)
  assert.deepEqual(recommend({ job: ['design', 'film', 'media'], want: ['look'] }), { canvas: 2, work: 0, mode: 'canvas' })
  assert.equal(recommend({ job: ['design', 'dev'], want: ['look'] }).mode, null)
  assert.equal(recommend({ job: ['other'], want: ['picture', 'code'] }).mode, null)
  assert.equal(recommend({ job: ['media'], want: ['look'] }).mode, null)
})
