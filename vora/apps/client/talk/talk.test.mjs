/** Drive the real page of a partner's chat against a fixed Host: what is sent shows at once, and what becomes of it shows on it. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { accountClientPlugin } from '../account/build.mjs'
import { appearanceClientPlugin } from '../appearance/build.mjs'
import { checkSource } from '../../../independent/client.mjs'

const result = await build({
  stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
    import React from 'react'
    import { createRoot } from 'react-dom/client'
    import { Task } from '../Task.jsx'
    import { UIProvider } from '../../../packages/ui/index.jsx'
    const root = createRoot(document.getElementById('root'))
    window.dispose = () => root.unmount()
    root.render(<UIProvider><Task visible lang="zh" notify={() => {}} /></UIProvider>)
  ` },
  plugins: [accountClientPlugin(checkSource), appearanceClientPlugin(checkSource)], write: false, bundle: true, outdir: 'out',
  platform: 'browser', format: 'iife', minify: true,
  loader: { '.ttf': 'file', '.woff2': 'file', '.webp': 'file', '.svg': 'file' },
})
const script = result.outputFiles.find(file => file.path.endsWith('.js')).text

async function until(check) {
  for (let tries = 0; tries < 200; tries++) {
    if (check()) return
    await delay(10)
  }
  assert.fail('Timeout: ' + check)
}

/** A page with one partner, whose Host does with a message what `send` says. */
async function page(t, { messages = [], running = false, send, status = 'unknown', kept }) {
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://fixture.invalid/', pretendToBeVisual: true, runScripts: 'outside-only' })
  const { document } = window
  t.after(() => { window.dispose?.(); window.close() })
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.Element.prototype.animate = () => ({ finished: Promise.resolve() })
  if (kept) window.localStorage.setItem('outbox:clara', JSON.stringify(kept))
  let tell = () => {}
  const host = { calls: [], chat: { partner: { id: 'clara', name: '知夏', jobTitle: '内容策划', running, status: 'active' }, messages, hasMore: false, interactions: [], work: [],
    queue: { inputs: [], paused: false }, streaming: { text: '', reasoning: '' }, cursor: { epoch: 'e', seq: 0 } } }
  window.vora = { subscribe: fn => { tell = fn; return () => {} }, async request(method, payload) {
    host.calls.push([method, payload])
    switch (method) {
      case 'host/status': return { state: 'ready' }
      case 'tasks/draft': return { id: 'clara' }
      case 'draft/get': return { revision: 0, text: '' }
      case 'draft/save': return { revision: payload.revision + 1 }
      case 'partners/chat': return host.chat
      case 'partners/warm': case 'partners/interrupt': return {}
      case 'partners/status': return { status }
      case 'partners/send': return send(payload)
      case 'workspaces/list': return { workspaces: [] }
      case 'projects/list': return { projects: [] }
      case 'partners/list': return { partners: [] }
      case 'partners/model': return { catalog: { sources: [{ engine: 'dsh', id: 'p', models: [{ id: 'm', name: 'M' }] }] }, picks: { favorites: [], recent: [] }, route: { engine: 'dsh', provider: 'p', model: 'm' },
        permissionModes: { current: 'ask', options: [{ id: 'ask', name: '请求批准' }, { id: 'full', name: '完全访问' }] } }
      case 'partners/model/describe': return {}
      default: throw Error(method)
    }
  } }
  window.eval(script)
  await until(() => document.getElementById('draft') && !document.getElementById('draft').disabled)
  return { document, host, field: () => document.getElementById('draft'), mine: () => [...document.querySelectorAll('.pc-user')].map(node => node.textContent),
    change(patch) { host.chat = { ...host.chat, ...patch }; tell({ type: 'chat-changed', chatId: 'clara' }) },
    say(text) {
      const field = document.getElementById('draft')
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(field, text)
      field.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertText' }))
      field.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' }))
    } }
}

test('a message shows with the press, the composer is free, and one bubble goes from sent to read to answered', async t => {
  const gate = Promise.withResolvers()
  const { document, host, field, mine, change, say } = await page(t, { send: () => gate.promise })
  assert.match(document.querySelector('.pt-empty').textContent, /知夏内容策划/u)
  assert.equal(document.getElementById('stop'), null)
  say('在吗')
  await until(() => mine().length)
  assert.deepEqual([mine(), field().value, field().disabled], [['在吗'], '', false])
  const bubble = document.querySelector('.pc-user')
  const { clientId } = host.calls.find(([method]) => method === 'partners/send')[1]
  gate.resolve({ clientId })
  change({ partner: { ...host.chat.partner, running: true }, queue: { inputs: [{ id: 'q', clientId, content: { text: '在吗' }, departing: 'staging' }], paused: false } })
  await until(() => document.querySelector('.pt-under')?.textContent === '已送达')
  const read = { id: 'q', seq: 1, role: 'user', clientId, content: { text: '在吗' }, createdAt: 1 }
  change({ messages: [read], queue: { inputs: [], paused: false } })
  await until(() => document.querySelector('.pt-under')?.textContent === '已读')
  assert.equal(document.querySelector('.gc-typing'), null, 'it reads before it writes')
  await until(() => document.querySelector('.gc-typing'))
  assert.equal(document.querySelector('.pt-under'), null)
  const typing = document.querySelector('[data-typing]')
  change({ messages: [read, { id: 'a', seq: 2, role: 'assistant', content: { text: '在。\n\n说吧。' }, createdAt: 2 }], partner: { ...host.chat.partner, running: false } })
  await until(() => document.querySelectorAll('.gc-bubble').length === 2)
  assert.deepEqual([...document.querySelectorAll('.gc-bubble')].map(node => node.textContent), ['在。', '说吧。'])
  assert.equal(document.querySelector('.gc-bubble').closest('.pt-row'), typing, 'the typing bubble became the first of them')
  assert.equal(document.querySelector('.pc-user'), bubble, 'and the message kept its own all along')
  assert.deepEqual(mine(), ['在吗'])
})

test('a message that did not go out stays, with the way to send the same one again', async t => {
  let lost = true
  const { document, host, field, mine, say } = await page(t, { send: () => { if (lost) throw Object.assign(new Error('timeout'), { code: 'timeout' }); return {} } })
  say('第一句')
  await until(() => document.querySelector('.pt-under[data-failed]'))
  assert.match(document.querySelector('.pt-under').textContent, /没发出去重发/u)
  assert.equal(field().value, '')
  say('第二句')
  await until(() => mine().length === 2)
  lost = false
  document.querySelector('.pt-under button').click()
  await until(() => host.calls.filter(([method]) => method === 'partners/send').length === 3)
  const [first, , again] = host.calls.filter(([method]) => method === 'partners/send').map(([, payload]) => payload)
  assert.deepEqual([again.clientId, again.text], [first.clientId, '第一句'])
})

test('what was not sent before a restart is still there, and what arrived after all is not', async t => {
  const { mine } = await page(t, { messages: [{ id: 'm', seq: 1, role: 'user', clientId: 'c1', content: { text: '到了' }, createdAt: 1 }],
    kept: [{ clientId: 'c1', text: '到了', at: 1 }, { clientId: 'c2', text: '没到', at: 2 }] })
  assert.deepEqual(mine(), ['到了', '没到'])
})

test('the work shows as typing alone, and stopping stands beside it', async t => {
  const { document, host } = await page(t, { running: true, messages: [{ id: 'm', seq: 1, role: 'user', content: { text: '查天气' }, createdAt: 1 },
    { id: 'u', seq: 2, role: 'tool_use', toolUseId: 't', content: { name: 'web_search', arguments: '{"query":"天气"}' }, createdAt: 2 }] })
  await until(() => document.querySelector('.gc-typing'))
  assert.equal(document.querySelector('.pc-work'), null)
  assert.match(document.querySelector('.gc-typing').getAttribute('aria-label'), /知夏 .*天气/u)
  document.querySelector('.pt-acts button[aria-label="停下"]').click()
  await until(() => host.calls.some(([method]) => method === 'partners/interrupt'))
})
