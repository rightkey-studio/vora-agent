/** The connectors settings page as it is used, over the Host's own connector module and scripted connections. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { checkSource } from '../../../independent/client.mjs'
import { ConnectorFailure } from '../../host/connectors/connection.mjs'
import { createConnectors } from '../../host/connectors/index.mjs'
import { validate } from '../../../packages/client-api/index.mjs'
import { accountClientPlugin } from '../account/build.mjs'

const KEY = 'sample-key-0123456789'

test('connectors are added three ways, repaired where they fail, and never show a key', async t => {
  const result = await build({
    stdin: { contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { UIProvider } from '../../../packages/ui/index.jsx'
      import { session } from '../account/index.jsx'
      import { Connectors } from './index.jsx'
      session.requestSignIn = () => window.log.push('sign-in')
      const root = createRoot(document.getElementById('root'))
      window.unmount = () => root.unmount()
      root.render(<UIProvider><Connectors lang="zh" notify={value => window.log.push(value)} close={() => window.log.push('close')} /></UIProvider>)
    `, resolveDir: import.meta.dirname, loader: 'jsx' },
    plugins: [accountClientPlugin(checkSource)], write: false, bundle: true, outdir: 'out', platform: 'browser', format: 'iife', minify: true, loader: { '.ttf': 'file', '.woff2': 'file', '.webp': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl' },
  })
  const root = mkdtempSync(join(tmpdir(), 'vora-connectors-page-'))
  const { window } = new JSDOM('<html lang="zh"><body><div id="root"></div></body></html>', { pretendToBeVisual: true, runScripts: 'outside-only' })
  const { document } = window
  const listeners = new Set(), sent = []
  const connectors = createConnectors({
    file: join(root, 'connectors.json'), origin: 'https://vora.test', retryDelays: [60_000], account: { signedIn: false, accessToken: async () => '' },
    emit: () => { for (const listener of listeners) listener({ type: 'connectors.changed' }) },
    open: async spec => {
      if (spec.url && (await spec.headers()).Authorization !== 'Bearer ' + KEY) throw new ConnectorFailure('unauthorized', '')
      if (spec.command === 'missing') throw new ConnectorFailure('command-missing', 'missing')
      return { tools: Array.from({ length: 14 }, (_, index) => ({ name: 'tool_' + index, inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } })), close: async () => {}, call: async () => ({ content: [] }) }
    },
  })
  t.after(async () => { window.unmount?.(); window.close(); await connectors.close(); rmSync(root, { recursive: true, force: true, maxRetries: 5 }) })
  window.log = []
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.HTMLElement.prototype.scrollIntoView = () => {}
  window.vora = {
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener) },
    async request(operation, input) {
      const payload = JSON.parse(JSON.stringify(input))
      if (operation === 'account/session/get') return { ok: true, value: { status: 'signed-out' } }
      if (operation === 'partners/list') return { partners: [{ id: 'p1', name: '伙伴甲', kind: 'default', avatar: '' }, { id: 'p2', name: '伙伴乙', kind: 'default', avatar: '' }], hidden: [] }
      if (operation === 'partners/connectors') return { connectors: connectors.list().map(row => ({ ...row, enabled: payload.partnerId === 'p1' })) }
      sent.push([operation, payload])
      validate(operation, payload)
      return JSON.parse(JSON.stringify(await connectors.request(operation, payload)))
    },
  }
  const find = selector => document.querySelector(selector)
  const row = name => find(`[data-connector="${name}"]`)
  const button = (text, scope = document) => [...scope.querySelectorAll('button')].find(element => element.textContent.trim() === text)
  async function until(condition) {
    for (let attempt = 0; attempt < 200; attempt++) {
      if (condition()) return condition()
      await delay(10)
    }
    assert.fail(String(condition) + ' · ' + document.body.textContent.slice(-400))
  }
  const click = async find => { const element = typeof find === 'function' ? await until(find) : find; assert.ok(Boolean(element), 'the element to click exists'); element.focus(); element.click(); await delay(20) }
  const type = async (name, value) => {
    const node = find(`.connector-editor [name=${name}]`)
    node.focus()
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node), 'value').set.call(node, value)
    node.dispatchEvent(new window.Event('input', { bubbles: true }))
    await delay(5)
  }
  const kind = text => click([...document.querySelectorAll('.connector-editor [role=radio]')].find(element => element.textContent === text))
  const submit = () => click(find('.connector-submit'))
  const alerts = async expected => {
    const shown = () => [...document.querySelectorAll('.connector-editor em[role=alert]')].map(element => element.textContent)
    await until(() => shown().join() === expected.join())
  }
  // A failed assertion on an element would print the whole document, for minutes.
  const focused = selector => until(() => document.activeElement === find(selector))

  window.eval(result.outputFiles.find(file => file.path.endsWith('.js')).text)
  // Vora comes first and asks for the sign-in the account already has.
  await until(() => row('Vora'))
  assert.match(row('Vora').textContent, /未登录/)
  assert.match(document.body.textContent, /还没有添加连接器/)
  await click(button('登录', row('Vora')))
  assert.deepEqual(window.log.splice(0), ['close', 'sign-in'])

  // A remote service: mistakes are marked on their fields and nothing is sent.
  await click(find('#add-connector'))
  await submit()
  await alerts(['不能为空', '不能为空'])
  await focused('.connector-editor [name=name]')
  await type('name', 'vora')
  await type('remote', 'http://example.org/mcp')
  await submit()
  await alerts(['已有同名的连接器', '请输入 https 开头的完整地址'])
  await type('name', 'Notion')
  await type('remote', 'https://mcp.example.org/mcp')
  await alerts([])
  assert(!sent.some(([operation]) => operation === 'connectors/add'))
  await submit()
  await until(() => !find('.connector-editor') && button('填写密钥', row('Notion')))
  assert.match(row('Notion').textContent, /需要密钥/)

  // The missing key is asked for where it is missing, and is never drawn.
  await click(button('填写密钥', row('Notion')))
  await focused('.connector-editor [name=key]')
  assert.equal(find('.connector-editor [name=key]').type, 'password')
  assert.equal([...document.querySelectorAll('.connector-editor [role=radio]')].length, 2, 'an existing one is not replaced by a pasted block')
  await type('key', KEY)
  await submit()
  await until(() => /已连接/.test(row('Notion').textContent))
  await click(row('Notion').querySelector('.setting-item-head'))
  await until(() => row('Notion').querySelector('.connector-users > span'))
  assert.equal(row('Notion').querySelector('.connector-users').textContent, '伙伴甲', 'only the partners that have it on')
  assert.equal(row('Notion').querySelectorAll('code').length, 12)
  await click(button('另外 2 个', row('Notion')))
  assert.equal(row('Notion').querySelectorAll('code').length, 14)
  assert(!document.documentElement.outerHTML.includes(KEY))

  // Editing keeps the key unless a new one is typed.
  await click(button('编辑', row('Notion')))
  assert.equal(find('.connector-editor [name=key]').value, '')
  assert.equal(find('.connector-editor [name=key]').placeholder, '输入新密钥可替换')
  await type('name', '笔记')
  await submit()
  await until(() => row('笔记') && /已连接/.test(row('笔记').textContent))
  assert.deepEqual(sent.findLast(([operation]) => operation === 'connectors/update')[1].connector, { name: '笔记', url: 'https://mcp.example.org/mcp' })

  // A local program: its variables are kept by name, values stay on the Host.
  await click(find('#add-connector'))
  await kind('本机程序')
  await type('name', '浏览器')
  await type('local', 'missing "a')
  await type('env', 'API_KEY')
  await submit()
  await alerts(['引号没有成对', '「API_KEY」这一行要写成 名称=值'])
  await type('local', 'missing --headless')
  await type('env', 'API_KEY=' + KEY)
  await submit()
  await until(() => row('浏览器') && /没有找到 missing，请先安装/.test(row('浏览器').textContent))
  await click(row('浏览器').querySelector('.setting-item-head'))
  await click(button('编辑', row('浏览器')))
  assert.equal(find('.connector-editor [name=env]').value, 'API_KEY=')
  await type('local', 'node server.mjs')
  await submit()
  await until(() => /已连接/.test(row('浏览器').textContent))
  assert.deepEqual(sent.findLast(([operation]) => operation === 'connectors/update')[1].connector.env, [{ name: 'API_KEY', value: null }])

  // A pasted block says what is wrong with it, then adds all it holds.
  await click(find('#add-connector'))
  await kind('粘贴配置')
  for (const [text, message] of [['{', '不是完整的 JSON'], ['{}', '没有找到 mcpServers'], [JSON.stringify({ mcpServers: { 笔记: { command: 'a' } } }), '已有同名的连接器：笔记']]) {
    await type('config', text)
    await submit()
    await alerts([message])
  }
  await type('config', JSON.stringify({ mcpServers: { one: { command: 'node', args: ['one.mjs'] }, two: { command: 'node', args: ['two.mjs'] } } }))
  assert.equal(find('.connector-submit').textContent.trim(), '添加 2 个')
  await submit()
  await until(() => row('one') && row('two') && /已连接/.test(row('two').textContent))

  // Disconnecting keeps it, removing asks first.
  await click(button('断开', row('one')))
  await until(() => /未连接/.test(row('one').textContent) && button('连接', row('one')))
  await click(row('two').querySelector('.setting-item-head'))
  await click(button('移除', row('two')))
  const asked = await until(() => find('.vora-dialog'))
  assert.match(asked.textContent, /移除 two/)
  await click(button('移除', asked))
  await until(() => !row('two'))
  assert.deepEqual(window.log.splice(0), ['已添加', '已保存', '已保存', '已添加', '已保存', '已添加', '已移除 two'])
  assert(!document.documentElement.outerHTML.includes(KEY))
})
