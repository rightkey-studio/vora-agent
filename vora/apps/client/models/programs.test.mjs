/** Every program row in every state the Host reports, with only the fields that state has. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { accountClientPlugin } from '../account/build.mjs'

const missing = { state: 'missing', command: 'install it', installable: true }
const installed = { version: '1.2.3', path: '/bin/x' }
const common = [
  [missing, '未安装'], [{ ...missing, installable: false }, '未安装'], [{ ...missing, state: 'installing', step: null }, '安装中'],
  [{ ...missing, failure: { kind: 'install', message: '没有网络' } }, '安装失败：没有网络'],
  [{ ...installed, state: 'outdated', minimum: '2.0.0', installable: true }, '需要 2.0.0 以上'], [{ ...installed, state: 'updating', minimum: '2.0.0', step: null }, '更新中'],
  [{ ...installed, state: 'unavailable', message: '起不来' }, '起不来'],
]
const account = [[{ ...installed, state: 'signed-out' }, '要登录'], [{ ...installed, state: 'signing-in', step: null }, '登录中'], [{ state: 'disconnected' }, '已断开'], [{ ...missing, state: 'disconnected' }, '已断开']]
const states = {
  AntigravitySource: [...common, ...account, [{ ...installed, state: 'connected', usage: [] }, 'agy 1.2.3']],
  OpencodeSource: [...common, ...account, [{ ...installed, state: 'connected', account: false, names: [], usage: null }, '正在用免费模型'], [{ ...installed, state: 'connected', account: true, names: ['OpenCode'], usage: null }, '已接入 OpenCode']],
  PiSource: [...common.map(([state, words]) => [{ node: { version: '24.9.0', ready: true }, ...state }, words]),
    [{ ...missing, node: { version: '20.1.0', ready: false } }, '当前 Node.js 20.1.0，需要 22.19 或更高版本'], [{ ...missing, installable: false, node: { version: null, ready: false } }, '下载 Node.js'], [{ ...installed, state: 'connected' }, '已安装']],
}

test('A program row shows every state it can be in', async t => {
  const result = await build({
    stdin: { contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { SettingItem } from '../../../packages/ui/settings.jsx'
      import * as sources from 'vora-account:programs'
      const Row = () => null
      window.show = (name, state) => {
        const Source = sources[name], node = document.body.appendChild(document.createElement('div'))
        const root = createRoot(node, { onUncaughtError: error => window.failures.push(name + ' ' + state.state + ': ' + error.message) })
        root.render(<UIProvider><Source call={async () => state} SourceRow={SettingItem} Meter={Row} SwitchRow={Row} ActionRow={Row} /></UIProvider>)
        return { node, unmount: () => root.unmount() }
      }
    `, resolveDir: import.meta.dirname, loader: 'jsx' },
    plugins: [accountClientPlugin(() => {})], write: false, bundle: true, outdir: 'out', platform: 'browser', format: 'iife', loader: { '.ttf': 'file', '.woff2': 'file' },
  })
  const { window } = new JSDOM('<html lang="zh"><body></body></html>', { pretendToBeVisual: true, runScripts: 'outside-only' })
  t.after(() => window.close())
  window.failures = []
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.eval(result.outputFiles.find(file => file.path.endsWith('.js')).text)
  for (const [name, rows] of Object.entries(states)) for (const [state, words] of rows) {
    const shown = window.show(name, { failure: null, ownConfig: false, ...state })
    for (let tries = 0; tries < 100 && !shown.node.textContent.includes(words) && !window.failures.length; tries++) await new Promise(resolve => setTimeout(resolve, 10))
    assert.deepEqual(window.failures, [])
    assert.ok(shown.node.textContent.includes(words), `${name} ${state.state}: ${shown.node.textContent}`)
    assert.doesNotMatch(shown.node.textContent, /undefined|null/)
    shown.unmount()
  }
})
