/** Drive the real Task, SuggestingInput and session controller against an isolated draft transport. */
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
  for (let tries = 0; tries < 100; tries++) {
    if (check()) return
    await delay(10)
  }
  assert.fail('Timeout: ' + check)
}

for (const kind of ['task', 'partner']) test('typed and composing text survives a pending ' + kind + ' draft', async t => {
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://fixture.invalid/', pretendToBeVisual: true, runScripts: 'outside-only' })
  const { document } = window
  t.after(() => { window.dispose?.(); window.close() })
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  const drafts = []
  const warms = []
  let sends = 0
  let conflict = false
  const pending = Promise.withResolvers()
  const subject = { id: kind, name: 'Vora', running: false, status: 'active' }
  const chat = { [kind]: subject, messages: [], hasMore: false, queue: { inputs: [], paused: false },
    interactions: [], streaming: { text: '', reasoning: '' }, cursor: { epoch: 'e', seq: 0 } }
  window.vora = {
    subscribe: () => () => {},
    async request(method, payload) {
      switch (method) {
        case 'host/status': return { state: 'ready' }
        case 'tasks/draft': return { id: kind }
        case 'draft/get': return { revision: 0, text: '' }
        case 'partners/chat': return chat
        case 'workspaces/list': return { workspaces: [] }
        case 'projects/list': return { projects: [] }
        case 'partners/model': return { catalog: { sources: [] }, permissionModes: { current: 'ask', options: [{ id: 'ask', name: '请求批准' }, { id: 'auto', name: '自动审核' }] }, picks: { favorites: [], recent: [] }, route: { engine: 'dsh' } }
        case 'partners/send': sends++; return {}
        case 'partners/warm': warms.push(payload.chatId); return {}
        case 'draft/save':
          await pending.promise
          if (conflict) throw Object.assign(new Error('conflict'), { code: 'conflict' })
          drafts.push(payload.text)
          return { revision: payload.revision + 1 }
        default: throw Error(method)
      }
    },
  }
  window.eval(script)
  const input = () => document.getElementById('draft')
  await until(() => input() && !input().disabled)
  await until(() => document.getElementById('model-setup')?.textContent === '设置模型')
  // A conversation outside any project asks first and offers no other mode; a partner's modes are behind the button of its heading.
  if (kind === 'partner') {
    const menu = document.getElementById('partner-menu')
    menu.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }))
    await until(() => document.querySelector('[role="menu"]')?.textContent.includes('审批方式请求批准'))
    assert.ok(document.getElementById('partner-settings'))
    document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }))
    // The menu hands the focus back a tick after it is gone; the field takes it only then.
    await until(() => !document.querySelector('[role="menu"]') && document.activeElement === menu)
  } else assert.doesNotMatch(document.body.textContent, /请求批准/u)
  const field = input()
  field.focus()
  function type(value, isComposing = false) {
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(field, value)
    field.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: isComposing ? 'insertCompositionText' : 'insertText', isComposing }))
    assert.ok(input() === field, 'the field was replaced')
    assert.equal(field.value, value)
  }
  for (const text of ['a', 'ab', 'abc']) type(text)
  await delay(10)
  assert.equal(field.value, 'abc')
  field.dispatchEvent(new window.CompositionEvent('compositionstart', { bubbles: true }))
  await delay(10)
  type('abcn', true)
  type('abcni', true)
  field.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key: 'Enter', isComposing: true, keyCode: 229 }))
  type('abc你', true)
  field.dispatchEvent(new window.CompositionEvent('compositionend', { bubbles: true, data: '你' }))
  await delay(10)
  assert.equal(field.value, 'abc你')
  pending.resolve()
  await until(() => drafts.at(-1) === 'abc你')
  assert.deepEqual(drafts, ['abc', 'abc你'])
  assert.deepEqual(warms, [kind], 'the first word has the session open, once')
  assert.equal(sends, 0)
  assert.ok(document.activeElement === field, 'the focus went to ' + (document.activeElement?.id || document.activeElement?.className))
  assert.equal(field.value, 'abc你')
  assert.equal(document.getElementById('status').textContent, '')
  conflict = true
  type('abc你好')
  await until(() => document.getElementById('status').textContent.includes('草稿已更改'))
  assert.equal(field.value, 'abc你好')
  const paste = Object.assign(new window.Event('paste', { bubbles: true, cancelable: true }), {
    clipboardData: { files: [new window.File(['x'], '街拍.png', { type: 'image/png' }), new window.File(['x'], '说明.txt', { type: 'text/plain' })] } })
  field.dispatchEvent(paste)
  await until(() => document.querySelectorAll('.pc-thumb-slot, .pc-file').length === 2)
  for (const item of document.querySelectorAll('.pc-thumb-slot, .pc-file')) assert.ok(item.closest('.pc-composer'), 'outside the input')
  document.querySelector('.pc-thumb-remove').click()
  await until(() => !document.querySelector('.pc-thumb-slot'))
  assert.ok(document.querySelector('.pc-file'))
})

test('a message whose session still opens shows in the conversation, can be stopped, and leaves the composer free', async t => {
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://fixture.invalid/', pretendToBeVisual: true, runScripts: 'outside-only' })
  const { document } = window
  t.after(() => { window.dispose?.(); window.close() })
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  const calls = []
  const input = { id: 'i', clientId: 'c', content: { text: '继续' } }
  const said = [{ id: 'm1', seq: 1, role: 'user', content: { text: '你好' }, createdAt: 1 }, { id: 'm2', seq: 2, role: 'assistant', content: { text: '在' }, createdAt: 2 }]
  let chat = { task: { id: 'task', running: true, status: 'active' }, replying: true, messages: said, hasMore: false, interactions: [],
    queue: { inputs: [{ ...input, departing: 'opening' }], paused: false, steerable: false }, streaming: { text: '', reasoning: '' }, cursor: { epoch: 'e', seq: 0 } }
  window.vora = {
    subscribe: () => () => {},
    async request(method) {
      calls.push(method)
      switch (method) {
        case 'host/status': return { state: 'ready' }
        case 'tasks/draft': return { id: 'task' }
        case 'draft/get': return { revision: 0, text: '' }
        case 'partners/chat': return chat
        case 'workspaces/list': return { workspaces: [] }
        case 'projects/list': return { projects: [] }
        case 'partners/model': return { catalog: { sources: [] }, picks: { favorites: [], recent: [] }, route: {} }
        case 'partners/interrupt':
          chat = { ...chat, replying: false, task: { ...chat.task, running: false }, queue: { inputs: [input], paused: true, reason: 'stopped', steerable: true } }
          return { interrupted: true }
        default: throw Error(method)
      }
    },
  }
  window.eval(script)
  const messages = () => document.getElementById('messages').textContent
  await until(() => document.getElementById('messages')?.textContent.includes('正在打开会话'))
  assert.match(messages(), /继续.*正在打开会话/u)
  assert.doesNotMatch(messages(), /正在回复/u)
  assert.ok(!document.querySelector('.pc-queue'), 'it is not one of those that wait')
  assert.ok(document.querySelector('.pc-row[data-role="assistant"] .pc-message-actions'), 'the last reply keeps its actions')
  assert.equal(document.getElementById('draft').disabled, false)
  assert.equal(document.getElementById('draft').value, '')
  document.getElementById('stop').click()
  await until(() => document.querySelector('.pc-queue')?.textContent.includes('已暂停，1 条等待发送'))
  assert.doesNotMatch(messages(), /正在打开会话/u)
  assert.equal(calls.filter(method => method === 'partners/interrupt').length, 1)
})

test('an answered round offers what to say next in the empty composer; typing hides it and Tab takes it', async t => {
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://fixture.invalid/', pretendToBeVisual: true, runScripts: 'outside-only' })
  const { document } = window
  t.after(() => { window.dispose?.(); window.close() })
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  let asked = 0
  const said = (seq, role, text) => ({ id: 'm' + seq, seq, role, source: role === 'user' ? 'user' : 'engine', content: { text }, createdAt: seq })
  const chat = { task: { id: 'task', title: '日志', running: false }, messages: [said(1, 'user', '查日志'), said(2, 'assistant', '查到一处报错，要修吗？')], hasMore: false,
    queue: { inputs: [], paused: false }, interactions: [], streaming: { text: '', reasoning: '' }, cursor: { epoch: 'e', seq: 0 } }
  window.vora = { subscribe: () => () => {}, async request(method, payload) {
    switch (method) {
      case 'host/status': return { state: 'ready' }
      case 'tasks/draft': return { id: 'task' }
      case 'draft/get': return { revision: 0, text: '' }
      case 'draft/save': return { revision: payload.revision + 1 }
      case 'partners/chat': return chat
      case 'partners/warm': return {}
      case 'workspaces/list': return { workspaces: [] }
      case 'projects/list': return { projects: [] }
      case 'partners/list': return { partners: [] }
      case 'partners/suggestion': asked++; return { revision: 2, text: '修一下，再跑一遍' }
      case 'partners/model': return { catalog: { sources: [] }, permissionModes: { current: 'ask', options: [{ id: 'ask', name: '请求批准' }] }, picks: { favorites: [], recent: [] }, route: { engine: 'dsh' } }
      default: throw Error(method)
    }
  } }
  window.eval(script)
  const shown = () => document.querySelector('.pc-composer-suggestion > span')?.textContent
  await until(() => shown() === '修一下，再跑一遍')
  const field = document.getElementById('draft')
  assert.deepEqual([field.value, field.placeholder, field.getAttribute('aria-label')], ['', '', '发消息'])
  const type = value => {
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(field, value)
    field.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertText' }))
  }
  const press = init => {
    const event = new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Tab', ...init })
    field.dispatchEvent(event)
    return event.defaultPrevented
  }
  type('别的')
  await until(() => !shown())
  assert.equal(press(), false, 'Tab leaves a composer that holds words')
  type('')
  await until(() => shown())
  assert.equal(press({ shiftKey: true }), false)
  assert.equal(press(), true)
  await until(() => field.value === '修一下，再跑一遍')
  assert.equal(shown(), undefined)
  assert.equal(asked, 1)
})

test('/plan becomes a mark before the words, and Backspace at their start takes it away', async t => {
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://fixture.invalid/', pretendToBeVisual: true, runScripts: 'outside-only' })
  const { document } = window
  t.after(() => { window.dispose?.(); window.close() })
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  const set = []
  const drafts = []
  const plan = { on: false, engine: 'codex', supported: true }
  window.vora = { subscribe: () => () => {}, async request(method, payload) {
    switch (method) {
      case 'host/status': return { state: 'ready' }
      case 'tasks/draft': return { id: 'task' }
      case 'draft/get': return { revision: 0, text: '' }
      case 'draft/save': drafts.push(payload.text); return { revision: payload.revision + 1 }
      case 'partners/chat': return { task: { id: 'task', running: false }, plan: { ...plan }, messages: [], hasMore: false,
        queue: { inputs: [], paused: false }, interactions: [], streaming: { text: '', reasoning: '' }, cursor: { epoch: 'e', seq: 0 } }
      case 'partners/plan/set': set.push(payload.on); plan.on = payload.on; return { ...plan }
      case 'partners/skills': return { skills: [] }
      case 'partners/warm': return {}
      case 'workspaces/list': return { workspaces: [] }
      case 'projects/list': return { projects: [] }
      case 'partners/list': return { partners: [] }
      case 'partners/model': return { catalog: { sources: [] }, permissionModes: { current: 'ask', options: [{ id: 'ask', name: '请求批准' }] }, picks: { favorites: [], recent: [] }, route: { engine: 'codex' } }
      default: throw Error(method)
    }
  } }
  window.eval(script)
  await until(() => document.getElementById('draft') && !document.getElementById('draft').disabled)
  const field = document.getElementById('draft')
  const mark = () => document.querySelector('.pc-composer-field .pc-plan-token')
  field.focus()
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(field, '/plan 改首页')
  field.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }))
  await until(() => mark() && field.value === '改首页')
  await until(() => drafts.at(-1) === '改首页')
  const back = at => {
    field.setSelectionRange(at, at)
    field.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Backspace' }))
  }
  back(1)
  assert.deepEqual(set, [true], 'Backspace among the words is theirs')
  back(0)
  await until(() => !mark())
  assert.deepEqual(set, [true, false])
  assert.equal(field.value, '改首页')
})
