/** The engine rows of the settings in every state the Host reports, with only the fields that state has. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { accountClientPlugin } from '../account/build.mjs'

const missing = { state: 'missing', command: 'install it', installable: true, failure: null }
const installed = { version: '1.2.3', path: '/bin/x', ownConfig: false, failure: null }
const common = [
  [missing, '未安装'], [{ ...missing, installable: false }, '复制安装命令'], [{ ...missing, state: 'installing', step: null }, '安装中'],
  [{ ...missing, failure: { kind: 'install', message: '没有网络' } }, '安装失败：没有网络'],
  [{ ...installed, state: 'outdated', minimum: '2.0.0', installable: true }, '需要 2.0.0 以上'], [{ ...installed, state: 'updating', minimum: '2.0.0', step: null }, '更新中'],
  [{ ...installed, state: 'unavailable', message: '起不来' }, '起不来'], [{ state: 'unread' }, '读取失败'],
]
const account = [[{ ...installed, state: 'signed-out' }, '要登录'], [{ ...installed, state: 'signing-in', step: null }, '登录中'], [{ state: 'disconnected' }, '恢复使用']]
const program = { app: 'ChatGPT', loginCommand: 'codex login' }
const states = {
  chatgpt: [[{ state: 'missing' }, '下载 ChatGPT'], [{ state: 'signed-out', program }, '打开 ChatGPT'], [{ state: 'signed-out', program: { ...program, app: null } }, '复制登录命令'], [{ state: 'disconnected' }, '恢复使用'],
    [{ state: 'connected', plan: 'ChatGPT Plus，a@b.c', ownConfig: true, usage: { primary: { minutes: 300, usedPercent: 38, resetsAt: null } } }, 'ChatGPT Plus，a@b.c', '5 小时额度', '带上你在 Codex 里装的插件']],
  antigravity: [...common, ...account, [{ ...installed, state: 'connected', usage: [{ label: '本周额度', usedPercent: 2, resetsAt: null }] }, '已用 Google 账号登录，agy 1.2.3', '本周额度', '沿用我的 Antigravity CLI 配置']],
  opencode: [...common, ...account, [{ ...installed, state: 'connected', account: false, names: [], usage: null }, '正在用免费模型', '登录后可用你的套餐和余额'],
    [{ ...installed, state: 'connected', account: true, names: ['OpenCode', 'Kimi'], usage: null }, '已登录 OpenCode 账号，已接入 Kimi', '沿用我的 OpenCode 配置'],
    [{ ...installed, state: 'signing-in', step: '在浏览器里确认代码 HX-42', account: false, names: [], usage: null }, '在浏览器里确认代码 HX-42…', '沿用我的 OpenCode 配置']],
  pi: [...common.map(([state, words]) => [{ node: { version: '24.9.0', ready: true }, ...state }, words]),
    [{ ...missing, node: { version: '20.1.0', ready: false } }, '当前 Node.js 20.1.0，需要 22.19 或更高版本'], [{ ...missing, installable: false, node: { version: null, ready: false } }, '下载 Node.js'], [{ ...installed, state: 'connected' }, '在下方选择由它运行的密钥']],
}

async function rows(t) {
  const result = await build({
    stdin: { contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { flushSync } from 'react-dom'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { EngineRows } from './EngineRows.jsx'
      import { ModelSources } from './ModelList.jsx'
      const none = { dsh: { state: 'signed-out', failure: null }, chatgpt: { state: 'missing' }, opencode: null, antigravity: null, pi: null }
      const root = createRoot(document.getElementById('root'), { onUncaughtError: error => window.failures.push(error.message) })
      window.show = (engines, { lang = 'zh', keys = [], sources = [], key = 'one', ...rest } = {}) => flushSync(() => root.render(<UIProvider key={key}>
        <ModelSources.Provider value={{ lang, sources: [], favorites: [] }}><EngineRows {...{ lang, keys }} notify={() => {}} view={{ engines: { ...none, ...engines }, defaults: { sources, current: null }, last: null, waiting: null, stopping: null, region: null, unlisted: 0, ...rest }} /></ModelSources.Provider></UIProvider>))
    `, resolveDir: import.meta.dirname, loader: 'jsx' },
    plugins: [accountClientPlugin(() => {})], write: false, bundle: true, outdir: 'out', platform: 'browser', format: 'iife', loader: { '.ttf': 'file', '.woff2': 'file' },
  })
  const { window } = new JSDOM('<html lang="zh"><body><div id="root"></div></body></html>', { pretendToBeVisual: true, runScripts: 'outside-only' })
  t.after(() => window.close())
  window.failures = []
  window.vora = { subscribe: () => () => {}, request: async () => ({ plugins: [], extensions: [], builtins: [], presets: [] }) }
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.eval(result.outputFiles.find(file => file.path.endsWith('.js')).text)
  return { window, row: id => window.document.querySelector(`[data-engine=${id}]`) }
}
const settle = () => new Promise(resolve => setTimeout(resolve, 20))

test('Settings offers native Pi and describes its key instead of a Node.js prerequisite', async t => {
  const { window, row } = await rows(t)
  for (const [lang, button] of [['zh', '安装'], ['en', 'Install']]) {
    window.show({ pi: { state: 'missing', installable: true, managed: true } }, { lang })
    assert.deepEqual(window.failures, [])
    assert.equal(row('pi').querySelector('[data-variant=secondary]').textContent, button)
    const description = row('pi').querySelector('.vora-help').getAttribute('aria-description')
    assert.match(description, /Windows/u)
    assert.doesNotMatch(description, /Node/u)
  }
})

test('An engine row shows every state it can be in, and a connected one opens onto its account, quota and setup', async t => {
  const { window, row } = await rows(t)
  let at = 0
  for (const lang of ['zh', 'en']) for (const [id, list] of Object.entries(states)) for (const [state, words, ...inside] of list) {
    window.show({ [id]: state }, { lang, key: String(++at) })
    assert.deepEqual(window.failures, [])
    row(id).querySelector('.setting-item-toggle')?.click()
    await settle()
    const text = row(id).textContent
    if (lang === 'zh') for (const part of [words, ...inside]) assert.ok(text.includes(part), `${id} ${state.state}: ${text}`)
    assert.equal(Boolean(row(id).querySelector('.setting-item-details')), inside.length > 0, `${id} ${state.state}`)
    assert.doesNotMatch(text, /undefined|null|\[object/)
  }
  assert.deepEqual(window.failures, [])
})

test('One engine is pointed out while none works, and the light tells only what happens while the page is open', async t => {
  const { window, row } = await rows(t), pi = { ...missing, node: { version: null, ready: false } }
  const light = id => row(id).querySelector('.setup-edge')?.dataset.tone, primary = () => [...window.document.querySelectorAll('[data-variant=primary]')].map(node => node.textContent)
  window.show({ opencode: missing })
  assert.deepEqual([light('pi'), light('chatgpt'), primary()], ['busy', undefined, []], 'nothing is recommended while one is still looked for')
  const all = { opencode: missing, antigravity: missing, pi }
  window.show(all)
  assert.deepEqual([primary(), row('opencode').dataset.best, row('opencode').textContent.includes('推荐')], [['安装'], 'true', true])
  window.show({ ...all, opencode: { ...missing, state: 'installing', step: '下载中' } })
  assert.deepEqual([light('opencode'), primary(), row('opencode').querySelector('.setup-now').textContent], ['busy', [], '下载中…'])
  const connected = { ...installed, state: 'connected', account: false, names: [], usage: null }
  window.show({ ...all, opencode: connected })
  await settle()
  assert.deepEqual([light('opencode'), primary()], ['done', []])
  // Opened again, what works already is simply there.
  window.show({ ...all, opencode: connected }, { key: 'again' })
  await settle()
  assert.deepEqual([light('opencode'), window.document.querySelectorAll('.setup-now').length], [undefined, 0])
})
