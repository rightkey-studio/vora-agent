import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { installDom } from './partner-settings-client.mjs'
import { settingsRuntime, settle, until } from './partner-settings-fixture.mjs'

const NO_SHORTCUTS = Object.freeze([])

// The assistantApps contract on the page (partners-plan §9): a product page
// opened from HiEva sits over Eva's chat, and its companion window is Eva's
// canonical session. The generated client bundle runs in jsdom over the
// partner RPC on a scripted engine: what is typed in the companion reaches
// Eva's canonical session through the partner store, the launcher shows her
// working, full screen is her own chat, and nothing goes to the retired Main
// or to the DSH Session her engine runs. `--desktop` mounts the shell's
// session binding (Desktop 0.2.1) instead of the Web session list.
const require = createRequire(import.meta.url)
const desktop = process.argv.includes('--desktop')
const isolation = createCheckEnvironment('check-assistant-companion')
// Every failure, the first assertions included, still removes the isolated copy.
const cleanups = [() => isolation.remove()]
process.on('exit', () => { for (const cleanup of cleanups.splice(0).reverse()) cleanup() })
const runtime = await settingsRuntime(join(isolation.pluginsHome, 'assistant'))
const { registry, conductor, engine, rpc } = runtime
const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: 'http://127.0.0.1:19431/', pretendToBeVisual: true })
installDom(dom)
const React = require('react')
const { createRoot } = require('react-dom/client')
const h = React.createElement
const act = async action => { await action(); await settle(10) }
const $ = selector => document.querySelector(selector)
const click = element => act(async () => { assert.ok(element, 'the element to click exists'); element.focus?.(); element.click() })

const eva = registry.create({ name: 'Eva', kind: 'default' })
const other = registry.create({ name: 'hx-test-乙' })
const calls = []
const connection = {
  rpc: {
    async call(_channel, endpoint, payload, signal) {
      calls.push({ endpoint, payload })
      if (!endpoint.startsWith('partners/')) {
        const values = { 'pins/list': { workspaceIds: [] }, 'navigation/get': { collapsed: { partners: false }, apps: { order: [], placement: { health: 'top' } } } }
        if (!Object.hasOwn(values, endpoint)) return { ok: false, error: { code: 'bad-request', message: 'unknown Assistant endpoint: ' + endpoint, details: {} } }
        return { ok: true, value: values[endpoint] }
      }
      try { return { ok: true, value: await rpc(endpoint, structuredClone(payload), signal) } } catch (error) { return { ok: false, error: { code: error.code ?? 'error', message: error.message, details: {} } } }
    },
  },
}
const registrations = []
const selectedPanels = []
const openedSessions = []
const disposers = []
// Store snapshots are stable objects, as the shell's stores give them.
const bindingSnapshot = { key: null }
const sessionSnapshot = { ids: [], byId: {}, ...(desktop ? {} : { current: null }) }
const workspaceSnapshot = { items: [], phase: 'ready' }
const selection = { getSnapshot: () => bindingSnapshot, subscribe: () => () => {} }
const scope = {
  connection,
  sessions: { list: { getSnapshot: () => sessionSnapshot, subscribe: () => () => {} }, refresh: async () => {} },
  workspaces: { list: { getSnapshot: () => workspaceSnapshot, subscribe: () => () => {} } },
  layout: { beginNavigation: () => new AbortController().signal, selectPanel: id => selectedPanels.push(id) },
  shortcuts: { catalog: { subscribe: () => () => {}, getSnapshot: () => NO_SHORTCUTS } },
  locale: { bind: () => key => key },
  remote: { agentPresets: {} },
  slots: {
    // The official workspace browser, so the HiEva sidebar with its product buttons is composed around it.
    entries: name => (name === 'sidebar.workspaces' ? [{ component: () => null }] : []),
    subscribe: () => () => {},
    inject(name, install) { if (['main', 'sidebar.workspaces'].includes(name)) { const result = install(); if (result?.[Symbol.iterator]) [...result] } },
    register(options, component) { registrations.push({ options, component }); return () => {} },
  },
  get: name => {
    if (name === 'uiSession') return desktop ? { current: selection } : undefined
    if (name === 'uiWorkspace') return { openSession: id => openedSessions.push(id) }
    return undefined
  },
  effect(register) { disposers.push(register()) },
}
let definition
dom.window.__ModuleLoader__ = { load(value) { definition = value } }
new Function('window', fs.readFileSync(new URL('../packages/dsh-assistant/dsh/client.js', import.meta.url), 'utf8'))(dom.window)
const primitives = { MarkdownText: props => h('div', null, props.text), Tooltip: props => props.children, Menu: () => null, Modal: () => null, Toast: () => null }
const provided = {}
definition.factory(name => (name === '@deepseek-ai/dsh-client-ui-primitives' ? primitives : require(name))).apply({ provide(name, value) { provided[name] = value }, inject(_names, activate) { activate(scope) } })
const apps = provided.assistantApps
const panel = registrations.find(entry => entry.options.name === 'main' && entry.options.key === 'assistant-partner')
const sidebar = registrations.find(entry => entry.options.name === 'sidebar.workspaces')
assert.ok(panel && sidebar && apps, 'the HiEva panel, sidebar and the product page registry exist')
assert.equal(registrations.some(entry => entry.options.name === 'main.conversation.presentation'), false, 'product pages no longer wrap a DSH conversation')

const root = createRoot(document.getElementById('app'))
const sidebarRoot = createRoot(document.body.appendChild(document.createElement('nav')))
try {
  // Products start in 更多; the saved navigation brings this one to the top level, as 自定义导航 would.
  apps.register({ id: 'health', label: '健身饮食', component: () => h('p', null, '真实业务表面由插件提供'), companionConversation: true })
  apps.register({ id: 'news', label: '资讯热点', component: () => h('p', null, '资讯页') })
  await act(async () => { await until(() => calls.some(call => call.endpoint === 'partners/list'), 'the roster') })
  await act(async () => sidebarRoot.render(h(sidebar.component, { wide: true, useSessions: selector => selector(sessionSnapshot) })))
  // Opening a product page from its navigation row selects the HiEva panel over Eva; no DSH session is opened for it.
  await click($('[data-dshp-assistant-app="health"]'))
  assert.equal(apps.getSnapshot().activeId, 'health')
  assert.deepEqual(selectedPanels, ['assistant-partner'])
  await act(async () => root.render(h(panel.component)))
  await act(async () => { await until(() => $('.dshp-assistant-companion-launcher'), 'the companion launcher') })
  assert.ok($('[data-assistant-app="health"][data-assistant-app-active="true"]'), 'the page is shown')
  assert.equal($('.dshp-partner-chat'), null, 'the page covers the chat')
  const launcher = () => $('.dshp-assistant-companion-launcher')
  assert.equal(launcher().dataset.working, 'false')
  assert.equal(launcher().getAttribute('aria-label'), '打开与 Eva 的小窗')

  // Eva working, whoever started the turn, shows on the launcher; another partner working does not.
  await conductor.send(other.id, { text: 'hx-乙在忙' })
  await act(async () => { await until(() => engine.handles.some(handle => handle.spec.partnerId === other.id && handle.running), 'the other partner to run') })
  await settle(80)
  assert.equal(launcher().dataset.working, 'false', 'another partner cannot light the launcher')
  await conductor.send(eva.id, { text: 'hx-来自语音的一件事' })
  await act(async () => { await until(() => launcher().dataset.working === 'true', 'Eva to be shown working') })
  assert.equal(launcher().querySelectorAll('.dshp-assistant-loading-grid i').length, 9)
  assert.equal(launcher().getAttribute('aria-label'), 'Eva 处理中，打开小窗')
  const evaHandle = engine.handles.find(handle => handle.spec.partnerId === eva.id)
  assert.equal(evaHandle.spec.sessionId, eva.canonicalSessionId)
  await act(async () => evaHandle.finish())
  await act(async () => { await until(() => launcher().dataset.working === 'false', 'the turn to end on the launcher') })

  // The companion is Eva's chat: what is typed there is a send to her canonical session.
  await click(launcher())
  const companion = $('[data-dshp-assistant-conversation-companion="true"]')
  assert.ok(companion, 'the companion window opens')
  assert.equal(companion.querySelector('.dshp-partner-chat').dataset.partner, eva.id)
  assert.equal(apps.getSnapshot().activeId, 'health', 'the page stays open under the companion')
  const input = companion.querySelector('.pc-input')
  await act(async () => { await until(() => document.activeElement === input, 'the composer to take focus') })
  await act(async () => {
    input.focus()
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value').set.call(input, 'hx-把明天的会加进待办')
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
  })
  await click(companion.querySelector('[aria-label="发送"]'))
  await act(async () => { await until(() => evaHandle.sent.length === 2, 'the companion message to reach Eva') })
  const sends = calls.filter(call => call.endpoint === 'partners/send')
  assert.deepEqual(sends.map(call => [call.payload.partnerId, call.payload.text]), [[eva.id, 'hx-把明天的会加进待办']])
  assert.equal(evaHandle.sent[1].text, 'hx-把明天的会加进待办')
  // The companion is the chat that carries the browser zone, so "明天" is the user's tomorrow (KB-226).
  const browserZone = dom.window.Intl.DateTimeFormat().resolvedOptions().timeZone
  assert.ok(browserZone, 'the page has a time zone')
  assert.equal(sends[0].payload.timeZone, browserZone)
  assert.equal(evaHandle.sent[1].timeZone, browserZone, 'the zone reaches Eva\'s engine with the input')
  const timeline = registry.messages(eva.canonicalSessionId).filter(row => row.role === 'user').map(row => row.content.text)
  assert.ok(timeline.includes('hx-把明天的会加进待办'), 'the companion message is in Eva\'s timeline')
  await act(async () => evaHandle.finish())

  // Esc collapses the companion first, then closes the page.
  await act(async () => { window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) })
  assert.equal($('[data-dshp-assistant-conversation-companion="true"]'), null)
  assert.equal(apps.getSnapshot().activeId, 'health')
  await click(launcher())
  // Full screen is Eva's own chat in the panel.
  await click($('[aria-label="全屏打开与 Eva 的对话"]'))
  assert.equal(apps.getSnapshot().activeId, null)
  await act(async () => { await until(() => $('.dshp-partner-chat'), 'Eva\'s chat') })
  assert.equal($('.dshp-partner-chat').dataset.partner, eva.id)
  assert.equal($('[data-dshp-assistant-conversation-companion="true"]'), null)

  // A page without a companion has no launcher; Esc closes it back to Eva's chat.
  await act(async () => apps.open('news'))
  assert.equal(launcher(), null)
  await act(async () => { window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) })
  assert.equal(apps.getSnapshot().activeId, null)

  // Leaving the panel for a DSH session closes the page with it.
  await act(async () => apps.open('health'))
  await act(async () => root.render(null))
  assert.equal(apps.getSnapshot().activeId, null)

  assert.deepEqual(openedSessions, [], 'nothing navigates to a DSH session')
  assert.equal(calls.some(call => ['status', 'main/resolve', 'main/history'].includes(call.endpoint)), false, 'the retired Main endpoints are never called')
  console.log((desktop ? 'Desktop' : 'Web') + ' assistant companion passed: product pages open over Eva from their navigation rows without a DSH session, the launcher shows only Eva working, the companion is Eva\'s chat and its message reaches her canonical session and timeline, Esc collapses then closes, full screen opens her chat, leaving the panel closes the page, and the retired Main endpoints are never called')
} finally {
  await act(async () => { root.unmount(); sidebarRoot.unmount() })
  disposers.reverse().forEach(dispose => dispose?.())
  await runtime.close()
  dom.window.close()
}
