import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { DesktopPermissions } from '../packages/dsh-agent-desktop/dsh/permissions.js'
import { DesktopAuthority } from '../packages/dsh-agent-desktop/dsh/authority.js'

const dom = new JSDOM('<!doctype html><html><head></head><body><button id="origin">原焦点</button><div id="root"></div></body></html>', { url: 'http://127.0.0.1:3080', pretendToBeVisual: true })
for (const key of ['window', 'document', 'MutationObserver', 'Node', 'NodeFilter', 'HTMLElement', 'HTMLInputElement', 'CustomEvent', 'Event', 'KeyboardEvent', 'MouseEvent', 'getComputedStyle']) globalThis[key] = dom.window[key]
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { apply } = await import('../packages/dsh-agent-desktop/dsh/client.source.js')
let granted = false, fail = false, checks = 0, opens = 0, openedKind
const authority = new DesktopAuthority()
const service = new DesktopPermissions({ permissions: async () => {
  checks++; return { ok: true, data: { results: [{ ok: true, data: { accessibility: { state: granted ? 'granted' : 'denied' } } }] } }
} }, { supported: true, host: 'DeepSeek Harness', openSettings: async (_signal, kind) => { if (fail) throw Error('系统设置暂时无法打开'); opens++; openedKind = kind } })
const registrations = new Map(), cleanups = [], endpoints = []
const ctx = { slots: { inject(_name, factory) { for (const cleanup of factory()) cleanups.push(cleanup) }, register(props, component) { registrations.set(props.name, component); return () => registrations.delete(props.name) } },
  connection: { rpc: { async call(channel, endpoint, payload) {
    assert.equal(channel, '/dsh-agent-desktop-permissions'); endpoints.push(endpoint)
    try {
      const state = endpoint.startsWith('control/') ? (authority.handle(endpoint, payload), service.snapshot()) : await service.handle(endpoint, payload)
      return { ok: true, value: { ...state, control: authority.snapshot() } }
    }
    catch (error) { return { ok: false, error: { message: error.message } } }
  } } }, effect(fn) { cleanups.push(fn()) } }
apply(ctx)
const root = createRoot(document.getElementById('root'))
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 1100)) })
const click = text => act(async () => { const button = [...document.querySelectorAll('button')].find(node => node.textContent === text); assert.ok(button, text); button.click(); await new Promise(resolve => setTimeout(resolve, 20)) })
const denied = { ok: false, error: { code: 'PERM_DENIED' } }
// Stand-in for the kit Super DSH passes to dsh-plugins.panel.
const ui = { Button: ({ variant, size, ...props }) => React.createElement('button', { type: 'button', ...props }), Section: ({ title, actions, children }) => React.createElement('section', { 'aria-label': title }, actions, children), Row: ({ label, value, children }) => React.createElement('div', { className: 'row' }, React.createElement('span', null, label), value, children) }
const panel = () => React.createElement(registrations.get('dsh-plugins.panel'), { ui })
try {
  await act(async () => root.render(React.createElement(registrations.get('shell.overlay'))))
  assert.equal(document.querySelector('[role="dialog"]'), null)
  assert.equal(checks, 0); assert.equal(opens, 0, 'mounting never queries or requests native access')
  document.getElementById('origin').focus()
  await service.observe(denied); await settle()
  let dialog = document.querySelector('[role="dialog"]')
  assert.ok(dialog); assert.match(dialog.textContent, /辅助功能/); assert.doesNotMatch(dialog.textContent, /录屏|系统录音|Automation/)
  assert.match(dialog.textContent, /DeepSeek Harness/); assert.match(dialog.textContent, /点击 \+/)
  assert.ok(dialog.contains(document.activeElement), 'focus enters the modal')
  fail = true; await click('前往授权')
  assert.match(document.querySelector('[role="alert"]').textContent, /系统设置暂时无法打开/)
  await settle()
  assert.match(document.querySelector('[role="alert"]').textContent, /系统设置暂时无法打开/, 'background state polling must preserve user-action errors')
  assert.ok(document.querySelector('[role="dialog"]'), 'failed settings launches remain actionable')
  fail = false; await click('前往授权')
  assert.equal(openedKind, 'accessibility')
  assert.equal(opens, 1); assert.ok(document.querySelector('[role="dialog"]'), 'opening Settings is not authorization')
  await click('稍后'); await settle()
  assert.equal(document.querySelector('[role="dialog"]'), null)
  await service.observe(denied); await settle()
  assert.equal(document.querySelector('[role="dialog"]'), null, 'snoozed access does not nag on repeated tool failures')
  await act(async () => root.render(panel()))
  await click('前往授权'); granted = true; await click('重新检查')
  assert.equal([...document.querySelectorAll('button')].filter(node => node.textContent === '前往授权').length, 1, 'a granted permission drops its action')
  assert.ok([...document.querySelectorAll('.row')].some(row => row.textContent.includes('辅助功能') && row.textContent.includes('已授权')))
  assert.ok(endpoints.every(endpoint => ['state', 'request', 'dismiss', 'check'].includes(endpoint)), 'UI recovery cannot replay application actions')
  granted = false; await service.observe(denied)
  await act(async () => root.render(React.createElement(registrations.get('shell.overlay')))); await settle()
  dialog = document.querySelector('[role="dialog"]'); assert.ok(dialog)
  await act(async () => { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise(resolve => setTimeout(resolve, 20)) })
  await settle(); assert.equal(document.querySelector('[role="dialog"]'), null)
  const window = { pid: 1, process_instance: 'one', app_name: '测试应用', title: '搜索窗口' }
  const request = authority.request('session', window, '搜索歌曲', ['input', 'capture'], { provider: 'DSH', model: 'configured-vision' }, new AbortController().signal)
  await settle()
  dialog = document.querySelector('[role="dialog"]')
  assert.match(dialog.textContent, /测试应用/); assert.match(dialog.textContent, /搜索歌曲/)
  assert.match(dialog.textContent, /DSH\/configured-vision/); assert.match(dialog.textContent, /15 分钟/)
  assert.ok(dialog.contains(document.activeElement))
  await click('允许本次任务'); await request; await settle()
  assert.equal(document.querySelector('[role="dialog"]'), null)
  await act(async () => root.render(panel()))
  await click('撤销'); assert.equal(authority.grants.size, 0)
  await act(async () => root.render(React.createElement(registrations.get('shell.overlay'))))
  const deniedRequest = authority.request('session', window, '再次操作', ['input'], null, new AbortController().signal)
  const deniedCheck = assert.rejects(deniedRequest, /用户拒绝/)
  await settle(); await click('拒绝'); await deniedCheck
  await service.need('screen_recording'); await settle()
  dialog = document.querySelector('[role="dialog"]'); assert.match(dialog.textContent, /屏幕录制/)
  await act(async () => { [...dialog.querySelectorAll('.dsh-agent-desktop-permission-row')].find(row => row.textContent.includes('屏幕录制')).querySelector('button').click(); await new Promise(resolve => setTimeout(resolve, 20)) })
  assert.equal(openedKind, 'screen_recording')
} finally {
  await act(async () => root.unmount()); cleanups.reverse().forEach(fn => fn()); service.dispose(); authority.dispose()
  assert.equal(document.querySelector('style'), null); dom.window.close()
}
console.log('Agent Desktop permission UI passed: lazy AX/capture guide, user-scoped consent, model display, revoke/deny, focus, failure recovery, Escape and disposal')
