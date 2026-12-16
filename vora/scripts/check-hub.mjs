import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { __test as hub } from '../packages/dsh-hub/dsh/index.js'

const plugin = {
  id: 'agent-desktop',
  schema: {
    fields: [
      { key: 'prompt', type: 'textarea', maxLength: 20, emptyUsesDefault: true },
    ],
  },
}

const config = { 'agent-desktop': { prompt: 'old prompt', untouched: 'keep me' } }
hub.applyConfigPatch(plugin, { prompt: 'line one\nline two' }, config)
assert.equal(config['agent-desktop'].prompt, 'line one\nline two')
assert.equal(config['agent-desktop'].untouched, 'keep me')

const boundedNumberPlugin = { id: 'dsh-remote', schema: { fields: [{ key: 'maxDevices', type: 'number', min: 1, max: 16 }] } }
const boundedNumberConfig = {}
hub.applyConfigPatch(boundedNumberPlugin, { maxDevices: 4 }, boundedNumberConfig)
assert.equal(boundedNumberConfig['dsh-remote'].maxDevices, 4)
assert.throws(() => hub.applyConfigPatch(boundedNumberPlugin, { maxDevices: 0 }, boundedNumberConfig), /out of range/)
assert.throws(() => hub.applyConfigPatch(boundedNumberPlugin, { maxDevices: 17 }, boundedNumberConfig), /out of range/)

// No range is assumed: a number field must declare its own, and every package's number fields do, around their default.
assert.throws(() => hub.applyConfigPatch({ id: 'p', schema: { fields: [{ key: 'n', type: 'number' }] } }, { n: 2 }, {}), /declares no range/)
const { readdir } = await import('node:fs/promises')
const ALLOWED_PLUGIN_STAGES = new Set(['beta'])
for (const name of await readdir(new URL('../packages/', import.meta.url))) {
  const manifest = JSON.parse(await readFile(new URL(`../packages/${name}/package.json`, import.meta.url), 'utf8').catch(() => '{}'))
  const stage = manifest.dsh?.meta?.stage
  assert.ok(stage === undefined || ALLOWED_PLUGIN_STAGES.has(stage), `${name} declares unsupported dsh.meta.stage: ${stage}`)
  for (const field of manifest.dsh?.meta?.configSchema?.fields ?? []) {
    if (field.type !== 'number') continue
    assert.ok(Number.isSafeInteger(field.min) && Number.isSafeInteger(field.max) && field.min <= field.default && field.default <= field.max, `${name}.${field.key} declares a range holding its default`)
  }
}

hub.applyConfigPatch(plugin, { prompt: '  \n  ' }, config)
assert.equal('prompt' in config['agent-desktop'], false)
assert.equal(config['agent-desktop'].untouched, 'keep me')

assert.throws(
  () => hub.applyConfigPatch(plugin, { prompt: 'x'.repeat(21) }, config),
  /prompt is too long/,
)
assert.throws(
  () => hub.applyConfigPatch(plugin, { prompt: 42 }, config),
  /prompt must be a string/,
)

const promptField = { key: 'prompt', type: 'textarea', default: 'built-in', emptyUsesDefault: true }
assert.equal(hub.publicConfigValue(promptField, {}), 'built-in')
assert.equal(hub.publicConfigValue(promptField, { prompt: '  \n' }), 'built-in')
assert.equal(hub.publicConfigValue(promptField, { prompt: 'custom' }), 'custom')
assert.equal(hub.publicConfigValue(promptField, { prompt: null }), 'built-in')
assert.equal(hub.isManagedPlugin('hub'), false)
assert.equal(hub.isManagedPlugin('assistant'), true)
assert.equal(hub.isManagedPlugin('agent-desktop'), true)

// 回归：DSH 0.1.2 起 pluginInventory.list() 是异步 Remote；漏 await 会在
// Promise 上读 entries 静默得到空列表，而不是报错。
const fakeInventory = {
  list: async () => ({
    entries: [
      { entryId: 'include:dsh-agent-desktop', moduleName: '@dsh-plugins/dsh-agent-desktop', enabled: true, fiberPhase: 'active' },
      { entryId: 'include:dsh-hub', moduleName: '@dsh-plugins/dsh-hub', enabled: true, fiberPhase: 'active' },
      { entryId: 'include:market', moduleName: 'dshmarket', enabled: true, fiberPhase: 'active' },
      { entryId: 'include:gone', moduleName: '@dsh-plugins/not-installed', enabled: true, fiberPhase: null },
    ],
  }),
}
const fakeCtx = { get: (name) => (name === 'pluginInventory' ? fakeInventory : undefined) }
const discovered = await hub.discoverPlugins(fakeCtx, {})
assert.deepEqual(discovered.map((row) => row.id), ['agent-desktop'])
assert.equal(discovered[0].package, '@dsh-plugins/dsh-agent-desktop')
assert.equal(discovered[0].fiberPhase, 'active')
assert.equal(discovered[0].enabled, true)
assert.deepEqual(await hub.discoverPlugins({ get: () => undefined }, {}), [])

// A stale private switch must never override the Loader in either direction.
assert.equal((await hub.discoverPlugins(fakeCtx, { plugins: { 'agent-desktop': { enabled: false } } }))[0].enabled, true)
const disabledCtx = { get: () => ({ list: async () => ({ entries: [
  { entryId: 'include:dsh-agent-desktop', moduleName: '@dsh-plugins/dsh-agent-desktop', enabled: false, fiberPhase: null },
] }) }) }
assert.equal((await hub.discoverPlugins(disabledCtx, {}))[0].enabled, false)

const { setPluginEnabled } = await import('../packages/dsh-hub/dsh/lifecycle.js')
for (const enabled of [false, true]) {
  const result = await setPluginEnabled('@dsh-plugins/dsh-agent-desktop', enabled, async (path, init) => {
    if (path === '/dsh-plugins/hub') return { status: 501 }
    assert.equal(path, '/dsh-market/toggle')
    assert.deepEqual(JSON.parse(init.body), { name: '@dsh-plugins/dsh-agent-desktop', enabled })
    return { ok: true, json: async () => ({ ok: true, refresh: true, patchWrite: { ok: true } }) }
  })
  assert.equal(result.refresh, true)
}
for (const enabled of [false, true]) {
  const result = await setPluginEnabled('@dsh-plugins/dsh-agent-desktop', enabled, async (path, init) => {
    assert.equal(path, '/dsh-plugins/hub')
    assert.deepEqual(JSON.parse(init.body), { action: 'toggle', name: '@dsh-plugins/dsh-agent-desktop', enabled })
    return { ok: true, json: async () => ({ ok: true, management: { application: 'applied' } }) }
  })
  assert.equal(result.management.application, 'applied')
}
await assert.rejects(setPluginEnabled('@dsh-plugins/dsh-agent-desktop', true, async () => ({ ok: true, json: async () => ({ ok: true, management: { application: 'restart-required' } }) })), /请重启 DSH/)
for (const [response, message] of [
  [{ status: 404 }, /插件市场不可用/],
  [{ ok: false, json: async () => ({ error: 'untrusted origin' }) }, /untrusted origin/],
  [{ ok: true, json: async () => ({ ok: false, reason: 'mount failed' }) }, /mount failed/],
  [{ ok: true, json: async () => ({ ok: true, patchWrite: { ok: false, reason: 'read only' } }) }, /read only/],
  [{ ok: true, json: async () => ({ ok: true, restart: true }) }, /请重启 DSH/],
]) {
  await assert.rejects(setPluginEnabled('@dsh-plugins/dsh-agent-desktop', true, async path => path === '/dsh-plugins/hub' ? { status: 501 } : response), message)
}
await assert.rejects(setPluginEnabled('@dsh-plugins/dsh-agent-desktop', true, async () => { throw new Error('offline') }), /offline/)

const secretFields = ['mossApiKey']
const secretConfig = { ...Object.fromEntries(secretFields.map((key) => [key, `sensitive-${key}`])), webSearchApiKey: 'retired-search-secret', enableWebSearch: true }
const secretCtx = { get: () => ({ list: async () => ({ entries: [
  { moduleName: '@dsh-plugins/dsh-call', enabled: true },
] }) }) }
const [callPlugin] = await hub.discoverPlugins(secretCtx, { 'dsh-call': secretConfig })
assert.ok(!callPlugin.schema.fields.some(field => ['enableWebSearch', 'webSearchType', 'webSearchApiKey'].includes(field.key)))
assert.ok(!JSON.stringify(callPlugin).includes('retired-search-secret'))
for (const key of secretFields) {
  assert.equal(callPlugin.config[key], undefined)
  assert.equal(callPlugin.hasSecrets[key], true)
  assert.ok(!JSON.stringify(callPlugin).includes(secretConfig[key]))
  assert.equal(hub.publicConfigValue({ key, type: 'secret', default: 'secret-default' }, secretConfig), undefined)
}
const callConfig = { 'dsh-call': { ...secretConfig } }
hub.applyConfigPatch(callPlugin, { mossApiKey: '' }, callConfig)
assert.equal(callConfig['dsh-call'].mossApiKey, secretConfig.mossApiKey)
assert.throws(() => hub.applyConfigPatch(callPlugin, { mossApiKey: 'x'.repeat(16001) }, callConfig), /too long/)
const clientBundle = await readFile(new URL('../packages/dsh-hub/dsh/client.js', import.meta.url), 'utf8')
assert.match(clientBundle, /Generated from packages\/dsh-hub\/dsh\/client\.source\.js/)
assert.match(clientBundle, /window\.__ModuleLoader__\.load/)
// Settings form behaviour, exercised on the generated client in a DOM.
{
  const { JSDOM } = await import('jsdom')
  const { runInNewContext } = await import('node:vm')
  const { createRequire } = await import('node:module')
  const dom = new JSDOM('<!doctype html><html lang="zh-CN"><head></head><body><div id="app"></div></body></html>', { url: 'http://127.0.0.1/', pretendToBeVisual: true })
  const keys = ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'NodeFilter', 'DocumentFragment', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'PointerEvent', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLFormElement', 'HTMLSelectElement', 'HTMLButtonElement', 'DOMRect', 'ResizeObserver']
  for (const key of keys) Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true })
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  // react-dom decides input-event support when it loads, so the DOM globals must exist first.
  const require = createRequire(import.meta.url), React = require('react'), { createRoot } = require('react-dom/client')
  const field = (key, extra) => ({ key, label: key, ...extra })
  const demoFields = [
    field('route', { type: 'select', default: 'a', options: [{ value: 'a' }, { value: 'b' }] }),
    field('internal', { type: 'text', hidden: true }),
    field('onlyB', { type: 'text', default: '', visibleWhen: { key: 'route', in: ['b'] } }),
    field('count', { type: 'number', default: 3, min: 1, max: 10 }),
    field('rule', { type: 'textarea', default: 'built-in', emptyUsesDefault: true, contextRule: 'rule', group: '规则' }),
  ]
  const plugin = (id, extra) => ({ id, package: '@dsh-plugins/' + id, name: id, layer: 'interaction', enabled: true, revision: 1, contextRpc: null, contextError: null, panel: null, placement: 'plugins', hasSecrets: {}, config: {}, ...extra })
  let summary = { plugins: [
    plugin('demo', { schema: { fields: demoFields }, config: { route: 'a', count: 5, rule: 'custom' } }),
    plugin('demo-b', { schema: { fields: demoFields }, config: { route: 'b', count: 3, rule: 'built-in' } }),
    plugin('panel-only', { layer: 'control', schema: null, panel: {} }),
    plugin('owned', { layer: 'platform', panel: {}, schema: { fields: [field('accent', { type: 'text', control: 'panel', default: '#FF6A00', pattern: '^#[0-9A-F]{6}$' }), field('level', { type: 'number', control: 'panel', default: 40, min: 0, max: 100 })] }, config: { accent: '#FF6A00', level: 40 } }),
    plugin('grouped', { schema: { fields: [field('words', { type: 'textarea', default: '', group: '本地唤醒' })] }, panel: { group: '本地唤醒' } }),
    plugin('keyed', { schema: { fields: [field('apiKey', { type: 'secret' })] }, hasSecrets: { apiKey: false } }),
    plugin('prompts', { layer: 'product', schema: { contextRulesHidden: true, fields: [field('rule', { type: 'textarea', default: 'x', emptyUsesDefault: true, contextRule: 'rule' })] } }),
    plugin('beta-demo', { layer: 'product', stage: 'beta', schema: null }),
    plugin('voice-demo', { placement: 'voice', panel: {}, schema: { fields: [field('greeting', { type: 'text', default: 'hi' })] } }),
    plugin('theme-demo', { placement: 'appearance', panel: {}, schema: { fields: [field('greeting', { type: 'text', default: 'hi' })] } }),
    plugin('vora', { placement: 'hidden', layer: 'platform' }),
  ] }
  const posts = []
  // Stands in for the host: a save merges the patch (an empty default-following rule clears its override) and bumps
  // the revision; count 9 stands for any value the host refuses.
  // The changelog route (./updates.js) answers from a fixture; its own rules are checked on the Host above.
  const changelogEntry = (version, title, body) => ({ version, date: '2026-12-09', time: '12:00:00', type: 'fix', title, body })
  const updates = { current: '0.1.2', shell: '0.1.2', plugins: '0.1.2', entries: [changelogEntry('0.1.2', '新版本标题', '一句话\n- 分点甲'), changelogEntry('0.1.1', '旧版本标题', '旧的')] }
  updates.unseen = updates.entries.slice(0, 1)
  const updatesPosts = []
  const fetch = async (path, init) => {
    if (path === '/dsh-plugins/hub/updates') {
      if (init?.method === 'POST') updatesPosts.push(JSON.parse(init.body))
      return { ok: true, json: async () => (init?.method === 'POST' ? { ok: true } : updates) }
    }
    if (init?.method === 'POST') {
      const body = JSON.parse(init.body); posts.push(body)
      // A runaway save loop stalls here instead of spinning forever, so the assertions after it report the loop.
      if (posts.length > 200) return new Promise(() => {})
      const row = summary.plugins.find(item => item.id === body.plugin)
      if (body.config.count === 9) return { ok: false, json: async () => ({ error: 'refused by host' }) }
      const config = { ...row.config, ...body.config }
      for (const [key, value] of Object.entries(body.config)) if (value === '') delete config[key]
      summary = { plugins: summary.plugins.map(item => item === row ? { ...row, config, revision: row.revision + 1 } : item) }
      return { ok: true, json: async () => summary }
    }
    if (pollDelay) { const snapshot = summary; await new Promise(resolve => setTimeout(resolve, pollDelay)); return { ok: true, json: async () => snapshot } }
    return { ok: true, json: async () => summary }
  }
  let pollDelay = 0
  let registration
  dom.window.__ModuleLoader__ = { load(value) { registration = value } }
  runInNewContext(clientBundle, { ...Object.fromEntries(keys.map(key => [key, globalThis[key]])), console, setTimeout, clearTimeout, setInterval, clearInterval, AbortSignal, fetch })
  const registered = new Map()
  const scope = {
    slots: { inject(_name, generator) { for (const _ of generator()); }, register(value, component) { registered.set(value.name + ':' + value.id, { value, component }); return () => {} } },
    locale: { register: () => () => {}, bind: () => key => key },
    connection: { rpc: { call: async () => ({ ok: true, value: {} }) } },
  }
  // Stand-in for the host's primitives, which the client build leaves external.
  const primitives = { Switch: ({ checked, disabled, label, onChange }) => React.createElement('button', { type: 'button', role: 'switch', 'aria-checked': checked, 'aria-label': label, disabled, onClick: () => onChange(!checked) }) }
  registration.factory(name => (name === '@deepseek-ai/dsh-client-ui-primitives' ? primitives : require(name))).apply({ inject: (_deps, run) => run(scope), effect: run => run() })
  const { value: options, component: Section } = registered.get('settings.plugins.tab:vora')
  assert.equal(JSON.stringify(options.children), JSON.stringify({ 'dsh-plugins.panel': { kind: 'keyed', scope: 'root' } }))
  // Each page that hosts plugin settings declares its own panel slot; one slot has one declarer.
  assert.deepEqual(Object.keys(registered.get('settings.section:voice').value.children), ['dsh-plugins.panel.voice'])
  assert.deepEqual(Object.keys(registered.get('settings.appearance.item:vora-theme').value.children), ['dsh-plugins.panel.appearance'])
  assert.deepEqual(Object.keys(registered.get('settings.personalization.item:assistant').value.children), ['dsh-plugins.panel.personalization'])
  assert.deepEqual(Object.keys(registered.get('settings.section:vora-updates').value.children), ['settings.updates.item'])
  {
    // 通用 › 通知 exists before the feature, switched off and marked as not available yet.
    const host = document.body.appendChild(document.createElement('div'))
    const notifications = createRoot(host)
    await React.act(async () => notifications.render(React.createElement(registered.get('settings.general.item:notifications').component)))
    assert.equal(host.textContent, 'notificationsnotReadynotificationsHint', 'title, the not-ready badge and the hint (the stub locale returns keys)')
    assert.equal(host.querySelector('[role="switch"]').disabled, true)
    await React.act(async () => notifications.unmount()); host.remove()
  }
  for (const id of ['general', 'appearance', 'personalization', 'models', 'voice', 'plugins', 'vora-updates']) {
    assert.ok(registered.has('settings.section.icon:' + id), `${id} has a nav icon`)
  }
  assert.equal(registered.has('settings.section:dsh-plugins'), false, 'there is no separate Vora page; plugins share the Plugins page')
  {
    // Changelog (vora/docs/dsh-plugin/updates.md): the settings section lists every entry with the running version;
    // the one-time dialog waits for the login stage to leave, shows only the unseen entries and records them on close.
    const host = document.body.appendChild(document.createElement('div'))
    const updatesRoot = createRoot(host)
    const pause = () => React.act(async () => { await new Promise(resolve => setTimeout(resolve, 10)) })
    const updateItems = []
    const updatesSlot = (key, owner) => { updateItems.push(key); return React.createElement('div', { 'data-slot': key }) }
    await React.act(async () => updatesRoot.render(React.createElement(registered.get('settings.section:vora-updates').component, { renderSlot: updatesSlot })))
    await pause()
    assert.match(host.textContent, /当前版本0\.1\.2/)
    assert.deepEqual([...new Set(updateItems)], ['settings.updates.item'], 'the update channel row renders on the changelog page')
    assert.ok(host.textContent.includes('新版本标题') && host.textContent.includes('旧版本标题'), 'settings lists every entry')
    assert.equal(host.querySelectorAll('.dshp-log li li').length, 1, 'bullet lines become list items')
    document.documentElement.setAttribute('data-vora-gate', '')
    await React.act(async () => updatesRoot.render(React.createElement(registered.get('shell.overlay:dsh-hub-whatsnew').component)))
    await pause()
    assert.equal(document.querySelector('.dshp-whatsnew'), null, 'no dialog over the login stage')
    document.documentElement.removeAttribute('data-vora-gate')
    await pause()
    const dialog = document.querySelector('.dshp-whatsnew')
    assert.ok(dialog?.textContent.includes('更新公告') && dialog.textContent.includes('新版本标题') && !dialog.textContent.includes('旧版本标题'), 'the dialog opens on the newest unseen entry, one version at a time')
    assert.ok(dialog.querySelector('.dshp-version-trigger'), 'a version switcher sits in the corner')
    const confirm = [...dialog.querySelectorAll('button')].find(button => button.textContent === '我知道了')
    assert.notEqual(document.activeElement, confirm, 'opening does not move focus')
    await React.act(async () => confirm.click())
    await pause()
    assert.equal(document.querySelector('.dshp-whatsnew'), null)
    assert.deepEqual(updatesPosts, [{ action: 'seen', version: '0.1.2' }])
    await React.act(async () => updatesRoot.unmount())
    host.remove()
  }
  const panels = []
  const renderSlot = (key, owner, opts) => { panels.push({ key, owner, opts }); return React.createElement('div', { 'data-panel': opts.entryKey }, 'panel:' + opts.entryKey) }
  const root = createRoot(document.getElementById('app'))
  const settle = (ms = 10) => React.act(async () => { await new Promise(resolve => setTimeout(resolve, ms)) })
  const card = id => document.getElementById('dshp-plugin-' + id)
  const buttonIn = (node, text) => [...node.querySelectorAll('button')].find(item => item.textContent === text || item.getAttribute('aria-label')?.startsWith(text))
  const click = async (node, text) => { const target = buttonIn(node, text); assert.ok(target, text); await React.act(async () => target.click()); await settle() }
  const type = async (node, label, value) => {
    const input = node.querySelector(`[aria-label="${label}"]`); assert.ok(input, label)
    const prototype = input.tagName === 'TEXTAREA' ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype
    await React.act(async () => { Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value); input.dispatchEvent(new dom.window.Event('input', { bubbles: true })) })
  }
  const value = (node, label) => node.querySelector(`[aria-label="${label}"]`).value
  const leave = async (node, label) => { await React.act(async () => node.querySelector(`[aria-label="${label}"]`).dispatchEvent(new dom.window.FocusEvent('focusout', { bubbles: true }))); await settle() }
  const config = id => JSON.parse(JSON.stringify(posts.at(-1))).plugin === id ? JSON.parse(JSON.stringify(posts.at(-1).config)) : null
  const toggle = async node => { await React.act(async () => node.querySelector('button.dshp-card-toggle').click()); await settle() }
  try {
    await React.act(async () => root.render(React.createElement(Section, { renderSlot })))
    await settle()
    const demo = card('demo')
    assert.equal(document.querySelector('.dshp-footer'), null, 'form actions no longer sit at the bottom')
    assert.equal(demo.querySelector('.dshp-card-actions'), null, 'a collapsed clean card shows no form actions')
    await toggle(demo)
    const header = demo.querySelector('.dshp-card-header')
    assert.ok(buttonIn(header, '恢复默认'), 'restore defaults sits on the plugin row')
    assert.equal(buttonIn(header, '保存'), undefined, 'there is no save action: settings apply as they change')
    assert.equal(buttonIn(header, '放弃修改'), undefined)
    assert.equal(demo.querySelector('[aria-label="internal"]'), null, 'hidden fields are declared, not hard-coded')
    assert.equal(demo.querySelector('[aria-label="onlyB"]'), null)
    assert.ok(card('demo-b').querySelector('.dshp-card-toggle'))
    const order = [...header.querySelectorAll('button')].map(node => node.textContent || node.getAttribute('aria-label'))
    assert.match(order.at(-1), /^demo：禁用$/, 'the switch is pinned to the far right')
    assert.match(order.at(-2), /^demo：收起$/, 'the chevron sits directly left of the switch')
    assert.equal(order.at(-3), '恢复默认', 'restore defaults sits left of the chevron')
    await type(demo, 'count', ''); await leave(demo, 'count')
    assert.match(demo.textContent, /请输入整数/)
    assert.equal(posts.length, 0, 'an empty number is never saved as 0')
    assert.ok(demo.querySelector('.dshp-unsaved'), 'an edit that cannot apply is marked unsaved')
    await type(demo, 'count', '11'); await leave(demo, 'count')
    assert.match(demo.textContent, /取值范围 1–10/); assert.equal(posts.length, 0)
    await type(demo, 'count', '7')
    assert.equal(posts.length, 0, 'a typed value waits until the user pauses or leaves the field')
    await leave(demo, 'count')
    assert.deepEqual(JSON.parse(JSON.stringify(posts.at(-1))), { action: 'save-config', plugin: 'demo', config: { count: 7 } }, 'leaving the field saves only that edit, merged by the host without a revision')
    assert.match(header.textContent, /已保存/); assert.equal(demo.querySelector('.dshp-unsaved'), null)
    assert.equal(value(demo, 'count'), '7', 'the stored value replaces the edit')
    await type(demo, 'count', '8'); await settle(700)
    assert.deepEqual(config('demo'), { count: 8 }, 'pausing saves the value')
    await type(demo, 'count', '2'); await type(demo, 'count', '4'); await settle(700)
    assert.equal(posts.length, 3, 'typing is coalesced into one save'); assert.deepEqual(config('demo'), { count: 4 })
    await click(header, '恢复默认')
    assert.equal(posts.length, 3, 'restoring defaults asks for confirmation first')
    await click(header, '确认恢复默认')
    assert.deepEqual(config('demo'), { count: 3, rule: '' }, 'confirmed defaults apply at once; a default rule clears its override')
    assert.deepEqual([value(demo, 'count'), value(demo, 'rule')], ['3', 'built-in'])
    assert.equal(buttonIn(header, '恢复默认').disabled, true, 'nothing to restore at defaults')
    await type(demo, 'count', '9'); await leave(demo, 'count')
    assert.match(demo.querySelector('[role="alert"]').textContent, /refused by host/)
    assert.ok(demo.querySelector('.dshp-unsaved'), 'a failed save keeps the edit')
    const attempts = posts.length
    await settle(50)
    assert.equal(posts.length, attempts, 'a rejected value is not retried in a loop')
    await toggle(demo)
    assert.ok(demo.querySelector('.dshp-unsaved'), 'the failure stays visible when collapsed')
    await click(demo, '重试')
    assert.equal(posts.length, attempts + 1, 'retry sends it again')
    await toggle(demo)
    await type(demo, 'count', '6'); await leave(demo, 'count')
    assert.deepEqual(config('demo'), { count: 6 }); assert.equal(demo.querySelector('[role="alert"]'), null)
    await type(demo, 'count', '5')
    await React.act(async () => root.render(React.createElement(Section, { renderSlot, key: 'reload' }))); await settle()
    assert.deepEqual(config('demo'), { count: 5 }, 'closing the settings saves a value still being typed')
    const live = card('demo')
    await toggle(live)
    pollDelay = 80
    await React.act(async () => window.dispatchEvent(new dom.window.Event('focus')))
    await type(live, 'count', '7'); await leave(live, 'count')
    await settle(150); pollDelay = 0
    assert.deepEqual([config('demo'), value(live, 'count')], [{ count: 7 }, '7'], 'a poll that started before a save cannot roll the card back')
    const panelOnly = card('panel-only')
    await toggle(panelOnly)
    const call = panels.findLast(item => item.opts.entryKey === 'panel-only')
    assert.equal(call.key, 'dsh-plugins.panel')
    assert.equal(typeof call.owner.save, 'function'); assert.equal(call.owner.dirty, false)
    assert.equal(typeof call.owner.ui.Button, 'function'); assert.equal(typeof call.owner.ui.Section, 'function')
    assert.equal(buttonIn(panelOnly.querySelector('.dshp-card-header'), '恢复默认'), undefined, 'a panel without schema fields has no form actions')
    // Panel-owned fields: the panel renders them and edits through setField, which applies them at once.
    const owned = card('owned')
    await toggle(owned)
    assert.equal(owned.querySelector('[aria-label="accent"]'), null, 'a panel-controlled field gets no form row')
    const ownedPanel = () => panels.findLast(item => item.opts.entryKey === 'owned').owner
    assert.equal(typeof ownedPanel().ui.Range, 'function')
    const before = posts.length
    await React.act(async () => { ownedPanel().setField('accent', '#3B76F6'); ownedPanel().setField('level', 70) })
    await settle()
    assert.equal(posts.length, before + 1, 'edits in one event are saved together')
    assert.deepEqual(config('owned'), { accent: '#3B76F6', level: 70 })
    assert.deepEqual([ownedPanel().draft.accent, ownedPanel().draft.level, ownedPanel().dirty], ['#3B76F6', 70, false])
    await React.act(async () => ownedPanel().setField('accent', '#3b76f6')); await settle()
    assert.equal(posts.length, before + 1, 'a value outside the declared pattern is not saved')
    let rejected = ''
    await React.act(async () => { ownedPanel().save().catch(error => { rejected = error.message }) }); await settle()
    assert.match(rejected, /修正后自动保存/, 'a panel waiting on the save learns that an edit cannot apply')
    const grouped = card('grouped')
    await toggle(grouped)
    const group = grouped.querySelector('details.dshp-config-group')
    assert.equal(group.querySelector('summary').textContent, '本地唤醒')
    assert.ok(group.querySelector('[data-panel="grouped"]'), 'a grouped panel renders inside its schema group')
    await type(grouped, 'words', 'hey')
    let stored = false
    await React.act(async () => { panels.findLast(item => item.opts.entryKey === 'grouped').owner.save().then(() => { stored = true }) }); await settle()
    assert.deepEqual([stored, config('grouped')], [true, { words: 'hey' }], 'a panel save stores a value still being typed, then settles')
    const keyed = card('keyed')
    await toggle(keyed)
    const sent = posts.length
    await type(keyed, 'apiKey', 'sk-part'); await settle(700)
    assert.equal(posts.length, sent, 'a secret is never saved while it is being entered')
    assert.ok(keyed.querySelector('.dshp-unsaved'), 'a secret still being entered is marked unsaved')
    await type(keyed, 'apiKey', 'sk-full'); await leave(keyed, 'apiKey')
    assert.deepEqual(config('keyed'), { apiKey: 'sk-full' }, 'leaving the field saves the secret')
    assert.equal(value(keyed, 'apiKey'), '', 'a stored secret leaves the field empty')
    const prompts = card('prompts')
    assert.equal(prompts.querySelector('button.dshp-card-toggle'), null, 'plugin-owned prompt rules leave nothing to configure here')
    assert.equal(card('beta-demo').querySelector('.dshp-row-main .dshp-badge[data-stage="beta"]')?.textContent, 'Beta', 'a beta plugin shows the Beta badge beside its name')
    assert.equal(card('demo').querySelector('[data-stage]'), null, 'a plugin without a stage shows no stage badge')
    assert.equal(card('voice-demo'), null, 'a plugin with a page of its own is not on the Plugins page')
    assert.equal(card('vora'), null, 'a hidden plugin is not in settings')
    assert.deepEqual([...document.querySelectorAll('.dshp-layer-heading')].map(node => node.textContent), ['插件应用', '扩展能力'])
    // The voice page is locked across platforms until dsh-call is ready.
    await React.act(async () => root.render(React.createElement(registered.get('settings.section:voice').component, { renderSlot }))); await settle()
    assert.equal(card('voice-demo'), null, 'locked voice page does not mount dsh-call settings')
    assert.ok(document.body.textContent.includes('voiceSwitch') && document.body.textContent.includes('notReady') && document.body.textContent.includes('voiceNotReadyHint'))
    assert.equal(document.querySelector('[role="switch"]').disabled, true)
    // Placed pages (e.g. appearance): the same card, always open, its panel through the page's own slot.
    await React.act(async () => root.render(React.createElement(registered.get('settings.appearance.item:vora-theme').component, { renderSlot }))); await settle()
    const placed = card('theme-demo')
    assert.ok(placed.querySelector('[aria-label="greeting"]'), 'a placed card shows its settings without expanding')
    assert.equal(placed.querySelector('.dshp-card-header [aria-expanded]'), null, 'a placed card has no collapse chevron')
    assert.equal(panels.findLast(item => item.opts.entryKey === 'theme-demo').key, 'dsh-plugins.panel.appearance')
    assert.equal(card('demo'), null)
  } finally {
    await React.act(async () => root.unmount()); dom.window.close()
  }
}

{
  const patterned = { id: 'theme', schema: { fields: [{ key: 'accent', type: 'text', maxLength: 7, pattern: '^#[0-9A-F]{6}$' }] }, contextError: null }
  const config = {}
  hub.applyConfigPatch(patterned, { accent: '#3B76F6' }, config)
  assert.equal(config.theme.accent, '#3B76F6')
  assert.throws(() => hub.applyConfigPatch(patterned, { accent: 'red' }, config), /invalid format/, 'the host enforces the declared pattern')
}

const host = await readFile(new URL('../packages/dsh-hub/dsh/index.js', import.meta.url), 'utf8')
assert.match(host, /readBody\(req, 128 \* 1024\)/)
assert.match(host, /if \(!isManagedPlugin\(id\)\) return null/)
assert.doesNotMatch(host, /toggleable:/)

assert.equal(hub.settingsPanel(undefined), null)
assert.equal(hub.settingsPanel([]), null)
assert.deepEqual(hub.settingsPanel({}), {})
assert.deepEqual(hub.settingsPanel({ group: '本地唤醒', extra: 1 }), { group: '本地唤醒' })
assert.equal(hub.settingsPlacement(undefined), 'plugins')
assert.equal(hub.settingsPlacement('voice'), 'voice')
assert.equal(hub.settingsPlacement('sidebar'), 'plugins', 'an unknown placement falls back to the Plugins page')
assert.equal(hub.pluginStage(undefined), null)
assert.equal(hub.pluginStage('beta'), 'beta')
assert.equal(hub.pluginStage('alpha'), null, 'unknown stages are ignored')
// Every declared panel is registered under the same meta id the card dispatches on, and nothing else claims the slot.
{
  const { readdir } = await import('node:fs/promises')
  for (const name of await readdir(new URL('../packages/', import.meta.url))) {
    const pkg = JSON.parse(await readFile(new URL(`../packages/${name}/package.json`, import.meta.url), 'utf8'))
    const meta = pkg.dsh?.meta
    const source = await readFile(new URL(`../packages/${name}/dsh/client.source.js`, import.meta.url), 'utf8').catch(() => '')
    const placement = hub.settingsPlacement(meta?.settingsPlacement)
    // A hidden plugin keeps its Plugins-page panel, so taking it off the shelf only changes its placement.
    const slot = placement === 'plugins' || placement === 'hidden' ? 'dsh-plugins.panel' : 'dsh-plugins.panel.' + placement
    const registrations = [...source.matchAll(/name: '(dsh-plugins\.panel(?:\.[a-z]+)?)', key: '([^']+)'/g)]
    assert.deepEqual(registrations.map(match => match[2]), meta?.settingsPanel ? [meta.id] : [], `${name} settings panel declaration and registration agree`)
    for (const match of registrations) assert.equal(match[1], slot, `${name} registers its panel on the page its settingsPlacement names`)
    if (name !== 'dsh-hub') assert.doesNotMatch(source, /name: 'settings\.section'/, `${name} contributes settings through its Super DSH card`)
  }
}
const ruleMeta = { contextSchemaVersion: 1, configSchema: { fields: [{ key: 'r', label: 'R', type: 'textarea', contextRule: 'r', contextType: 'rule', contextSlot: 'voice.persona', maxLength: 10, visibleWhen: { key: 'route', in: ['local'] } }] } }
assert.throws(() => hub.contextDefaults(structuredClone(ruleMeta), [{ key: 'r', label: 'R', type: 'rule', slot: 'voice.persona', maxLength: 10, text: 'ok' }]), /不一致/, 'a display condition drift is rejected')
hub.contextDefaults(ruleMeta, [{ key: 'r', label: 'R', type: 'rule', slot: 'voice.persona', maxLength: 10, text: 'ok', visibleWhen: { key: 'route', in: ['local'] } }])
const { contextFields } = await import('./build-context-modules.mjs')
const contextMeta = { id: 'dsh-call', contextSchemaVersion: 1, contextRulesFile: 'prompts/rules.json', configSchema: { fields: [{ key: 'route', type: 'select', options: [{ value: 'cloud' }, { value: 'local' }] }] } }
const contextRow = visibleWhen => [{ key: 'greeting', label: 'P', type: 'rule', slot: 'voice.persona', maxLength: 10, text: 'ok', visibleWhen }]
assert.deepEqual(contextFields(contextRow({ key: 'route', in: ['local'] }), contextMeta)[0].visibleWhen, { key: 'route', in: ['local'] })
for (const bad of [{ key: 'route', in: ['missing'] }, { key: 'nope', in: ['local'] }, { key: 'route', in: [] }, { key: 'route', in: ['local'], notIn: ['cloud'] }]) {
  assert.throws(() => contextFields(contextRow(bad), contextMeta), /显示条件/)
}

const packageJson = JSON.parse(await readFile(new URL('../packages/dsh-hub/package.json', import.meta.url), 'utf8'))
assert.equal(packageJson.dsh.meta.name, 'dsh-hub')

// Settings styles (DESIGN.md §6.2–§6.3, U-034): no focus rings, a text field marks focus only with its own 1px border,
// and the select panel is edgeless thick glass.
const clientSource = await readFile(new URL('../packages/dsh-hub/dsh/client.source.js', import.meta.url), 'utf8')
const focusRules = [...clientSource.matchAll(/([^{}'\n]*:focus(?:-visible|-within)?[^{}'\n]*)\{([^}]*)\}/g)]
assert.deepEqual(focusRules.filter(([, , body]) => /(?:^|;)\s*outline:\s*(?!none)/.test(body) || /box-shadow/.test(body)).map(([, selector]) => selector.trim()), [], 'no focus ring or glow')
// DESIGN.md §6.2: focus only swaps the 1px border for muted, one neutral step darker; the accent is not a focus colour.
assert.ok(focusRules.some(([, selector, body]) => /\.dshp-input:focus\b/.test(selector) && body.trim() === 'border-color:var(--dshp-text-2)'), 'a text field darkens its border to muted on focus')
assert.match(clientSource, /\.dshp-select-popover\{[^}]*border:0;[^}]*background:var\(--dshp-float-surface\)/)
assert.doesNotMatch(clientSource, /--sdsh-/, 'the Hub reads the Vora contract only')

// Changelog entries and the shown-version record (vora/docs/dsh-plugin/updates.md).
{
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { parseEntry, readChangelog } = await import('../packages/dsh-hub/dsh/changelog.js')
  const { updatesSummary, markSeen, versions } = await import('../packages/dsh-hub/dsh/updates.js')
  const entry = (version, date = '2026-12-10', time = '10:00:00', extra = '') => `---\nversion: ${version}\ndate: ${date}\ntime: ${time}\ntype: fix\ntitle: 标题\n${extra}---\n正文`
  assert.equal(parseEntry(entry('1.0.0').replaceAll('\n', '\r\n'), '1.0.0.md').title, '标题')
  for (const [text, file, rule] of [[entry('1.0.0'), '1.0.1.md', /file name/], [entry('1.0'), '1.0.md', /x\.y\.z/], [entry('1.0.0').replace('fix', 'bug'), '1.0.0.md', /type/],
    [entry('1.0.0', '2026-12-10', '24:00:00'), '1.0.0.md', /time/], [entry('1.0.0').replace('正文', ''), '1.0.0.md', /body/], [entry('1.0.0').replace('标题', '字'.repeat(41)), '1.0.0.md', /title/], ['正文', '1.0.0.md', /front matter/]]) {
    assert.throws(() => parseEntry(text, file), rule)
  }
  // The sectioned format: a summary, then topics of an emoji and title, @authors and one detail.
  const sectioned = body => `---\nversion: 1.0.0\ndate: 2026-12-10\ntime: 10:00:00\nsummary: 一句话摘要\n---\n${body}`
  const parsed = parseEntry(sectioned('## 🔄 更新不再卡住\n@castlexu @ann\n第一行，\n第二行。\n\n## 🪟 Windows 版补齐\n@castlexu\n细节。'), '1.0.0.md')
  assert.deepEqual([parsed.format, parsed.summary, parsed.sections.length], [2, '一句话摘要', 2])
  assert.deepEqual(parsed.sections[0], { emoji: '🔄', title: '更新不再卡住', authors: ['castlexu', 'ann'], detail: '第一行，第二行。' })
  for (const [body, rule] of [['正文', /start with a ## section/], ['## 没有表情\n@a\n细节', /heading/], ['## 🔄 标题\ncastlexu\n细节', /authors/],
    ['## 🔄 标题\n@a', /detail/], ['## 🔄 标题\n@a\n- 列表', /without bullets/], [Array.from({ length: 6 }, () => '## 🔄 标题\n@a\n细节').join('\n'), /1–5 sections/]]) {
    assert.throws(() => parseEntry(sectioned(body), '1.0.0.md'), rule)
  }
  assert.throws(() => parseEntry(sectioned('## 🔄 标题\n@a\n细节').replace('summary', 'type: fix\nsummary'), '1.0.0.md'), /instead of type/)
  readChangelog()
  const directory = await mkdtemp(join(tmpdir(), 'hub-changelog-'))
  try {
    await writeFile(join(directory, '1.0.0.md'), entry('1.0.0'))
    await writeFile(join(directory, '1.0.1.md'), entry('1.0.1', '2026-12-09'))
    assert.throws(() => readChangelog(directory), /released before/, 'versions rise with the release moment')
    await writeFile(join(directory, '1.0.1.md'), entry('1.0.1', '2026-12-11'))
    await writeFile(join(directory, '1.0.2.md'), entry('1.0.2', '2026-12-12'))
    const stateFile = join(directory, 'state', 'updates.json')
    const environment = { VORA_AGENT_SHELL_VERSION: '1.0.1' }
    assert.equal(versions({ VORA_AGENT_SHELL_VERSION: 'junk' }).shell, null)
    const first = updatesSummary({ environment, stateFile, changelogDir: directory })
    assert.deepEqual([first.current, first.entries.map(item => item.version), first.unseen], ['1.0.1', ['1.0.1', '1.0.0'], []], 'a first launch shows nothing and hides entries above the running version')
    await writeFile(stateFile, JSON.stringify({ seen: '1.0.0' }))
    assert.deepEqual(updatesSummary({ environment, stateFile, changelogDir: directory }).unseen.map(item => item.version), ['1.0.1'])
    markSeen('1.0.1', { environment, stateFile })
    markSeen('1.0.0', { environment, stateFile })
    assert.deepEqual(updatesSummary({ environment, stateFile, changelogDir: directory }).unseen, [], 'the record never moves backwards')
    assert.throws(() => markSeen('1.0.2', { environment, stateFile }), /newer/)
    assert.throws(() => markSeen('x', { environment, stateFile }), /invalid/)
    await writeFile(stateFile, '{corrupt')
    assert.deepEqual(updatesSummary({ environment, stateFile, changelogDir: directory }).unseen, [], 'a corrupt record counts as a first launch')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

// Plugin hot updates (vora/docs/dsh-plugin/updates.md): feed checks, download verification and staging.
{
  const { mkdtemp, mkdir, writeFile, readFile, readdir, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { createHash } = await import('node:crypto')
  const { execFileSync } = await import('node:child_process')
  const { createServer } = await import('node:http')
  const { createPluginUpdater, httpGet, parseFeed, parseWindowsProxyServer, proxyBypassed } = await import('../packages/dsh-hub/dsh/plugin-updates.js')
  assert.equal(parseWindowsProxyServer('127.0.0.1:10808', 'https'), 'http://127.0.0.1:10808')
  assert.equal(parseWindowsProxyServer('http=127.0.0.1:8080;https=127.0.0.1:8443', 'https'), 'http://127.0.0.1:8443')
  assert.equal(parseWindowsProxyServer('http=127.0.0.1:8080', 'https'), 'http://127.0.0.1:8080')
  assert.equal(parseWindowsProxyServer('', 'https'), null)
  assert.equal(proxyBypassed('127.0.0.1', []), true)
  assert.equal(proxyBypassed('github.com', ['*.github.com']), true)
  assert.equal(proxyBypassed('objects.githubusercontent.com', ['localhost', '<local>', '*.internal']), false)
  assert.equal(proxyBypassed('intranet', ['<local>']), true)
  const root = await mkdtemp(join(tmpdir(), 'hub-plugin-updates-'))
  // A real HTTP server: the updater's client is node:http, and release assets redirect to a CDN that may close the connection.
  let feed, downloads = 0, corrupt = false
  const tarballs = new Map()
  const server = createServer((request, response) => {
    const path = new URL(request.url, 'http://feed.test').pathname
    if (path === '/plugins.json') return response.writeHead(200, { 'content-type': 'application/json', connection: 'close' }).end(JSON.stringify(feed))
    if (path.startsWith('/release/')) return response.writeHead(302, { location: '/cdn/' + path.slice('/release/'.length) }).end()
    if (path === '/loop') return response.writeHead(302, { location: '/loop' }).end()
    if (path === '/stall') { response.writeHead(200); response.write('x'); return }
    const bytes = tarballs.get(path.slice('/cdn/'.length))
    if (bytes === undefined) return response.writeHead(404).end()
    downloads++
    const body = Buffer.from(bytes)
    if (corrupt) body[body.length - 1] ^= 1
    response.writeHead(200, { 'content-length': body.length, connection: 'close' })
    response.write(body.subarray(0, 10))
    setTimeout(() => response.end(body.subarray(10)), 5)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}`
  try {
    const names = ['@dsh-plugins/dsh-hub', '@dsh-plugins/dsh-theme']
    for (const name of names) {
      const source = join(root, 'source', name.split('/')[1], 'package')
      await mkdir(source, { recursive: true })
      await writeFile(join(source, 'package.json'), JSON.stringify({ name, version: '0.1.3' }))
      const file = join(root, name.split('/')[1] + '.tgz')
      execFileSync('tar', ['-czf', file, '-C', join(source, '..'), 'package'])
      tarballs.set(name.split('/')[1] + '.tgz', await readFile(file))
    }
    const bytesOf = name => tarballs.get(name.split('/')[1] + '.tgz')
    const entry = name => ({ name, url: `${origin}/release/${name.split('/')[1]}.tgz`, sha256: createHash('sha256').update(bytesOf(name)).digest('hex'), size: bytesOf(name).length })
    const feedOf = patch => ({ version: '0.1.3', shell: '0.1.2', required: false, plugins: names.map(entry), ...patch })
    feed = feedOf({})
    const staging = join(root, 'staging')
    const environment = { VORA_AGENT_SHELL_VERSION: '0.1.2', VORA_AGENT_FEED_URL: origin, VORA_AGENT_PLUGIN_STAGING: staging }
    const quiet = { error() {} }
    const updater = createPluginUpdater({ environment, log: quiet })

    assert.equal(createPluginUpdater({ environment: {}, log: quiet }).snapshot().phase, 'off', 'off outside the Desktop')
    for (const bad of [{ version: '1' }, { shell: '0.2.0' }, { required: 'no' }, { plugins: [] }, { plugins: [entry(names[0]), entry(names[0])] },
      { plugins: [{ ...entry(names[0]), name: '@dsh-plugins/../x' }] }, { plugins: [{ ...entry(names[0]), url: 'file:///etc/passwd' }] }, { plugins: [{ ...entry(names[0]), sha256: 'x' }] }]) {
      assert.throws(() => parseFeed(feedOf(bad)), /plugins\.json/)
    }
    // The feed carries the new version's changelog entry, so installed copies can show it before they have it.
    const note = '---\nversion: 0.1.3\ndate: 2026-12-10\ntime: 10:00:00\nsummary: 摘要\n---\n## 🔄 标题\n@a\n细节'
    assert.equal(parseFeed(feedOf({ changelog: note })).entry.sections[0].title, '标题')
    assert.equal(parseFeed(feedOf({})).entry, null)
    assert.throws(() => parseFeed(feedOf({ changelog: note.replace('0.1.3', '0.1.4') })), /changelog: 0\.1\.4\.md|changelog: .*file name/)
    await assert.rejects(httpGet(`${origin}/loop`), /too many redirects/)
    await assert.rejects(httpGet(`${origin}/missing`), /answered 404/)
    await assert.rejects(httpGet('file:///etc/passwd'), /only http/)
    const stalled = await httpGet(`${origin}/stall`, { timeout: 100 })
    await assert.rejects((async () => { for await (const _ of stalled); })(), 'a stalled body times out')
    // Proxied HTTP GET: verifies full-URI forwarding and Proxy-Authorization.
    let seenProxy = null
    const proxyServer = createServer((req, res) => {
      seenProxy = { url: req.url, auth: req.headers['proxy-authorization'] ?? null }
      res.writeHead(200, { 'content-type': 'text/plain' }).end('via-proxy')
    })
    await new Promise(resolve => proxyServer.listen(0, '127.0.0.1', resolve))
    try {
      const proxied = await httpGet('http://example.invalid/feed/plugins.json', { proxy: new URL(`http://u:p@127.0.0.1:${proxyServer.address().port}`) })
      const chunks = []; for await (const c of proxied) chunks.push(c)
      assert.equal(Buffer.concat(chunks).toString('utf8'), 'via-proxy')
      assert.deepEqual(seenProxy, { url: 'http://example.invalid/feed/plugins.json', auth: 'Basic dTpw' })
    } finally { proxyServer.closeAllConnections(); proxyServer.close() }

    await mkdir(join(staging, 'incoming-left-by-a-crash'), { recursive: true })
    const [first, concurrent] = await Promise.all([updater.check(), updater.check()])
    assert.equal(first.phase, 'ready', first.error)
    assert.deepEqual(concurrent, first, 'a check during a check shares it')
    assert.equal(downloads, 2)
    assert.deepEqual((await readdir(staging)).sort(), ['staged'], 'nothing but the staged set is left, crash leftovers included')
    assert.deepEqual(JSON.parse(await readFile(join(staging, 'staged', 'update.json'), 'utf8')), { version: '0.1.3', plugins: names })
    assert.equal(JSON.parse(await readFile(join(staging, 'staged', 'dsh-theme', 'package.json'), 'utf8')).version, '0.1.3')
    assert.equal((await updater.check()).phase, 'ready')
    assert.equal(downloads, 2, 'a staged version is not downloaded again')

    feed = feedOf({ version: '0.1.4', shell: '0.1.4', required: true })
    assert.deepEqual([(await updater.check()).phase, updater.snapshot().required], ['installer', true], 'a newer installer is announced, not downloaded')
    feed = feedOf({ version: '0.1.2' })
    assert.equal((await updater.check()).phase, 'latest')

    await rm(join(staging, 'staged'), { recursive: true })
    feed = feedOf({}); corrupt = true
    const failed = await updater.check()
    assert.deepEqual([failed.phase, failed.error], ['error', '更新下载失败，稍后会再试'])
    assert.deepEqual(await readdir(staging), [], 'a failed download leaves nothing staged')
    corrupt = false
    feed = feedOf({ plugins: [{ ...entry(names[0]), size: entry(names[0]).size - 1 }, entry(names[1])] })
    assert.equal((await updater.check()).phase, 'error', 'a size the feed did not announce is refused')
    const offline = createPluginUpdater({ environment: { ...environment, VORA_AGENT_FEED_URL: 'http://127.0.0.1:1' }, log: quiet })
    assert.equal((await offline.check()).error, '暂时连不上更新服务器，稍后会再试')
  } finally {
    server.closeAllConnections()
    server.close()
    await rm(root, { recursive: true, force: true })
  }
}

console.log('hub checks passed')

// The update card above the account seat (vora/docs/dsh-plugin/updates.md): a staged plugin set wins over the installer.
{
  const { updateCard } = await import('../packages/dsh-hub/dsh/updates-client.js')
  const entry = { version: '0.1.8', format: 2, summary: 's', sections: [] }
  const summary = update => ({ current: '0.1.7', update: { entry, received: 50, total: 100, ...update } })
  assert.deepEqual(updateCard(summary({ phase: 'ready', version: '0.1.8' }), { phase: 'available', version: '0.1.9' }), { version: '0.1.8', entry, action: 'relaunch' })
  assert.deepEqual(updateCard(summary({ phase: 'downloading', version: '0.1.8' }), null), { version: '0.1.8', entry, progress: 50 })
  assert.deepEqual(updateCard(summary({ phase: 'installer', version: '0.1.8' }), null), { version: '0.1.8', entry, action: 'installer' })
  assert.deepEqual(updateCard(summary({ phase: 'latest', version: '0.1.7' }), { phase: 'available', version: '0.1.8' }), { version: '0.1.8', entry, action: 'installer' })
  assert.deepEqual(updateCard(summary({ phase: 'latest', version: '0.1.7' }), { phase: 'error', version: '0.1.8', failure: 'download' }).action, 'retry')
  assert.equal(updateCard(summary({ phase: 'latest', version: '0.1.7' }), { phase: 'available', version: '0.1.7' }), null, 'an installer of the running version is not offered')
  assert.equal(updateCard(summary({ phase: 'latest' }), { phase: 'idle' }), null)
  assert.equal(updateCard(null, null), null)
}
