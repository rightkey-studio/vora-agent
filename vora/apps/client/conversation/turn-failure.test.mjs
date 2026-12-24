/** Unit and jsdom rendering tests for guided turn-failure cards. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import React from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { buildTimeline } from '../../../packages/partners/ui/timeline.js'
import { HostNote } from './Cards.mjs'
import { turnFailure } from './turn-failure.mjs'

test('turnFailure classifies quota, rate-limit, credential and sign-in codes by engine', () => {
  const codexQuota = turnFailure({ kind: 'turn-failed', code: 'codex-usage-limit-exceeded', message: 'limit' }, 'codex')
  assert.deepEqual(codexQuota, {
    kind: 'quota',
    title: 'ChatGPT 额度已用完',
    hint: '',
    action: { id: 'switch-model', label: '换个模型' },
  })

  for (const code of ['QUOTA', 'ACCOUNT_QUOTA', 'HTTP_402']) {
    const result = turnFailure({ kind: 'turn-failed', code }, 'dsh')
    assert.equal(result?.kind, 'quota')
    assert.equal(result?.title, '当前模型 额度已用完')
    assert.equal(result?.action.id, 'switch-model')
  }

  for (const code of ['RATE_LIMIT', 'HTTP_429']) {
    const result = turnFailure({ kind: 'turn-failed', code }, 'dsh')
    assert.equal(result?.kind, 'rate-limit')
    assert.equal(result?.title, '当前模型 暂时被限流')
    assert.equal(result?.action.id, 'switch-model')
  }

  for (const code of ['MISSING_CREDENTIAL', 'INVALID_CREDENTIAL', 'AUTH', 'HTTP_401']) {
    const result = turnFailure({ kind: 'turn-failed', code }, 'dsh')
    assert.equal(result?.kind, 'credential')
    assert.equal(result?.title, '当前模型 密钥缺失或无效')
    assert.deepEqual(result?.action, { id: 'setup', label: '去设置' })
  }

  const dshSignIn = turnFailure({ kind: 'turn-failed', code: 'ACCOUNT_SIGN_IN_REQUIRED' }, 'dsh')
  assert.equal(dshSignIn?.kind, 'sign-in')
  assert.deepEqual(dshSignIn?.action, { id: 'setup', label: '去登录' })

  const codexSignIn = turnFailure({ kind: 'turn-failed', code: 'ACCOUNT_TOKEN_INVALID' }, 'codex')
  assert.equal(codexSignIn?.kind, 'sign-in')
  assert.equal(codexSignIn?.title, 'ChatGPT 登录已失效')
  assert.deepEqual(codexSignIn?.action, { id: 'engines', label: '去登录' })

  const agyQuota = turnFailure({ kind: 'turn-failed', code: 'QUOTA' }, 'antigravity')
  assert.equal(agyQuota?.title, 'Antigravity 额度已用完')
  const opencodeSignIn = turnFailure({ kind: 'turn-failed', code: 'ACCOUNT_SIGN_IN_REQUIRED' }, 'opencode')
  assert.equal(opencodeSignIn?.title, 'OpenCode 登录已失效')
  assert.equal(opencodeSignIn?.action.id, 'engines')

  assert.equal(turnFailure({ kind: 'turn-failed', code: 'UNKNOWN', message: 'boom' }, 'dsh'), null)
  assert.equal(turnFailure({ kind: 'turn-failed', code: 'codex-error', message: 'boom' }, 'codex'), null)
  assert.equal(turnFailure(null, 'dsh'), null)
})

test('HostNote renders the quota title, the recovery time and the switch-model button without the raw message', t => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://127.0.0.1/' })
  const globals = ['window', 'document', 'HTMLElement', 'Node', 'SVGElement', 'MouseEvent', 'Event']
  const previous = Object.fromEntries(globals.map(key => [key, globalThis[key]]))
  for (const key of globals) globalThis[key] = dom.window[key]
  const container = dom.window.document.getElementById('root')
  const root = createRoot(container)
  t.after(() => {
    flushSync(() => root.unmount())
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
    dom.window.close()
  })

  const raw = "You've hit your usage limit. Visit https://chatgpt.com/settings/usage to purchase more credits or try again at Dec 22nd, 2026 4:27 PM."
  const [item] = buildTimeline([{
    id: 'err-1', seq: 1, role: 'error', engine: 'codex',
    content: { kind: 'turn-failed', code: 'codex-usage-limit-exceeded', message: raw },
  }])
  const actions = []
  flushSync(() => {
    root.render(React.createElement(HostNote, { item, partnerName: 'Vora', onFailureAction: id => actions.push(id) }))
  })

  assert.match(container.textContent, /ChatGPT 额度已用完/)
  assert.match(container.textContent, /12 月 22 日 16:27 恢复/)
  assert.ok(!container.textContent.includes('usage limit'), 'keeps the raw provider text out of the card')
  const button = container.querySelector('button')
  assert.equal(button?.textContent, '换个模型')
  flushSync(() => { button.click() })
  assert.deepEqual(actions, ['switch-model'])

  const [unknownItem] = buildTimeline([{
    id: 'err-2', seq: 2, role: 'error', engine: 'dsh',
    content: { kind: 'turn-failed', code: 'UNKNOWN', message: 'something odd' },
  }])
  flushSync(() => {
    root.render(React.createElement(HostNote, { item: unknownItem, partnerName: 'Vora', onFailureAction: id => actions.push(id) }))
  })
  assert.equal(container.textContent, '这一轮没有完成')
  assert.equal(container.querySelector('button'), null)
})

test('a turn refused by a conversation in use elsewhere offers to go on in a new one', () => {
  assert.deepEqual(turnFailure({ kind: 'turn-failed', code: 'thread-in-use', message: 'x' }, 'codex')?.action, { id: 'continue', label: '新开对话继续' })
})

test('a permission mode says when the running turn does not take it', t => {
  const dom = new JSDOM('<div id="root"></div>')
  const { window, document } = globalThis
  Object.assign(globalThis, { window: dom.window, document: dom.window.document })
  t.after(() => Object.assign(globalThis, { window, document }))
  const container = dom.window.document.getElementById('root')
  const root = createRoot(container)
  const shown = content => {
    const [item] = buildTimeline([{ id: 'n', seq: 1, createdAt: 1, role: 'notice', content: { kind: 'permission-change', ...content } }])
    flushSync(() => root.render(React.createElement(HostNote, { item })))
    return container.textContent
  }
  assert.equal(shown({ permission: 'auto', permissionName: '帮我批准' }), '审批方式改为「帮我批准」')
  assert.equal(shown({ permission: 'full', permissionName: '完全访问', nextTurn: true }), '审批方式改为「完全访问」，下一轮生效')
})

test('a conversation and the one that goes on from it link to each other', t => {
  const dom = new JSDOM('<div id="root"></div>')
  const { window, document } = globalThis
  Object.assign(globalThis, { window: dom.window, document: dom.window.document })
  t.after(() => Object.assign(globalThis, { window, document }))
  const container = dom.window.document.getElementById('root')
  const root = createRoot(container)
  const opened = []
  const show = message => flushSync(() => root.render(React.createElement(HostNote, { item: buildTimeline([{ id: 'n', seq: 1, createdAt: 1, ...message }])[0], onOpenChat: id => opened.push(id) })))
  show({ role: 'notice', content: { kind: 'continued-in', chatId: 'new', title: '头像 · 续' } })
  assert.equal(container.textContent, '已在新对话中继续：头像 · 续')
  container.querySelector('.pc-chat-link').click()
  show({ role: 'agent_switch', content: { reason: 'continued', from: { chatId: 'old', title: '' }, handoff: '[交接]' } })
  assert.equal(container.textContent, '接续自：未命名对话查看交接')
  container.querySelector('.pc-chat-link').click()
  assert.deepEqual(opened, ['new', 'old'])
  root.unmount()
})
