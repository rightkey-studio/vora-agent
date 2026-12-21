import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { GALLERY } from '../packages/dsh-assistant/core/partners/avatar-gallery.js'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { PNG, settingsRuntime, settle, until } from './partner-settings-fixture.mjs'

const NO_SHORTCUTS = Object.freeze([])

const require = createRequire(import.meta.url)
const GROUPS = ['资料', '性格', '记忆', '关联项目', '工作方式', '能力', '历史检索', '高级']
const MANAGE = ['在侧栏隐藏', '置顶']

// The settings as the user meets them: the generated client bundle mounted
// in jsdom over the partner RPC on a scripted engine.
export async function checkSettingsClient() {
  const isolation = createCheckEnvironment('check-partner-settings-client')
  const runtime = await settingsRuntime(join(isolation.pluginsHome, 'assistant'))
  const { registry, conductor, engine, engines, rpc, registered, picks } = runtime
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: 'http://127.0.0.1:19431/', pretendToBeVisual: true })
  installDom(dom)
  const React = require('react')
  const { createRoot } = require('react-dom/client')
  const h = React.createElement
  const act = async action => { await action(); await settle(10) }
  const calls = []
  const connection = {
    rpc: {
      async call(_channel, endpoint, payload, signal) {
        calls.push({ endpoint, payload })
        if (!endpoint.startsWith('partners/')) {
          const values = { 'navigation/get': { collapsed: { partners: false }, apps: { order: [], placement: {} } } }
          return { ok: true, value: values[endpoint] ?? {} }
        }
        try { return { ok: true, value: await rpc(endpoint, structuredClone(payload), signal) } } catch (error) { return { ok: false, error: { code: error.code ?? 'error', message: error.message, details: {} } } }
      },
    },
  }
  const registrations = []
  const disposers = []
  const scope = {
    connection,
    sessions: { list: { getSnapshot: () => ({ ids: [], byId: {}, current: null }), subscribe: () => () => {} }, refresh: async () => {} },
    workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
    layout: { beginNavigation: () => new AbortController().signal, selectPanel() {} },
    shortcuts: { catalog: { subscribe: () => () => {}, getSnapshot: () => NO_SHORTCUTS } },
    locale: { bind: () => key => key },
    remote: { session: {}, agentPresets: {} },
    slots: {
      entries: () => [],
      subscribe: () => () => {},
      inject(name, install) { if (name === 'main' || name === 'vora.models.sources') [...install()] },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
    get: () => undefined,
    effect(register) { disposers.push(register()) },
  }
  let definition
  dom.window.__ModuleLoader__ = { load(value) { definition = value } }
  new Function('window', fs.readFileSync(new URL('../packages/dsh-assistant/dsh/client.js', import.meta.url), 'utf8'))(dom.window)
  const primitives = { MarkdownText: props => h('div', null, props.text), Tooltip: props => props.children, Menu: () => null, Modal: () => null, Toast: () => null }
  definition.factory(name => (name === '@deepseek-ai/dsh-client-ui-primitives' ? primitives : require(name))).apply({ provide() {}, inject(_names, activate) { activate(scope) } })
  const panel = registrations.find(entry => entry.options.name === 'main' && entry.options.key === 'assistant-partner')

  const $ = selector => document.querySelector(selector)
  const $$ = selector => [...document.querySelectorAll(selector)]
  const byText = (selector, text) => $$(selector).find(element => (text instanceof RegExp ? text.test(element.textContent) : element.textContent.trim() === text))
  const click = element => act(async () => {
    assert.ok(element, 'the element to click exists')
    element.focus?.()
    element.click()
  })
  const type = (element, value) => act(async () => {
    element.focus()
    const setter = Object.getOwnPropertyDescriptor(element instanceof dom.window.HTMLTextAreaElement ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype, 'value').set
    setter.call(element, value)
    element.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
  })
  const blur = element => act(async () => { element.blur() })
  const key = (element, name) => act(async () => { element.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })) })
  // Radix hands Esc to the top layer only, and a layer starts and stops being the top one in React effects that run
  // after its DOM appears or goes: an Esc pressed in between reaches the wrong layer or none (seen on the slower CI
  // runner). A layer takes pointer events in the update that makes it the top one; one more turn of the event loop
  // runs the effect that starts listening for Esc.
  const pressEsc = async selector => {
    await until(() => $(selector) && $(selector).style.pointerEvents !== 'none', `${selector} on top`)
    await new Promise(resolve => setImmediate(resolve))
    await key($(selector), 'Escape')
  }
  // Esc goes back a page before it closes the drawer: each press waits for its
  // own effect, so the next one meets the page it is meant for.
  const closeDrawer = async () => {
    if ($('.pc-drawer-head [aria-label="返回设置"]')) {
      await pressEsc('.pc-drawer')
      await until(() => !$('.pc-drawer-head [aria-label="返回设置"]'), 'the settings home')
    }
    await pressEsc('.pc-drawer')
    await until(() => !$('.pc-drawer'), 'the drawer closed')
  }
  const openGroup = async label => {
    if (!byText('.pc-group-name', label)) await click($('.pc-drawer-head [aria-label="返回设置"]'))
    await click(byText('.pc-group-row', new RegExp(`^${label}`)))
    await until(() => $('.pc-drawer-title')?.textContent === label, `the ${label} page`)
  }
  const choose = async (label, option) => {
    await key($(`[role="combobox"][aria-label="${label}"]`), 'Enter')
    await until(() => $('[role="listbox"]'), `the ${label} options`)
    const options = $$('[role="option"]').map(element => element.textContent)
    await click(byText('[role="option"]', option))
    return options
  }
  const noNativeSelect = () => assert.equal($('select'), null, 'no native <select> is rendered')

  const eva = registry.create({ name: 'Vora', kind: 'default' })
  registry.setHidden(eva.id, true)
  const root = createRoot(document.getElementById('app'))
  try {
    // AC2: with nothing visible, the panel offers a new partner; a held name is refused with the reason, a free one opens its chat.
    await act(async () => root.render(h(panel.component)))
    await until(() => byText('.pc-empty-page button', '新建伙伴'), 'the empty panel')
    await click(byText('.pc-empty-page button', '新建伙伴'))
    await until(() => $('.pc-dialog input'), 'the new partner dialog')
    // Cindy's create dialog: the gallery with one face chosen at random.
    const offered = $$('.pc-dialog [role="radio"]')
    assert.equal(offered.length, GALLERY.length, 'every gallery face')
    assert.equal(offered.filter(face => face.getAttribute('aria-checked') === 'true').length, 1, 'one face is preselected')
    for (const name of [' vora', 'ＶＯＲＡ']) {
      await type($('.pc-dialog input'), name)
      await click(byText('.pc-dialog button', '创建'))
      await until(() => $('.pc-dialog .pc-field-error'), `the refusal of ${name}`)
      assert.match($('.pc-dialog .pc-field-error').textContent, /已有同名伙伴「Vora」/)
      assert.equal($('.pc-dialog input').getAttribute('aria-invalid'), 'true')
    }
    assert.equal(registry.list({ includeHidden: true }).length, 1, 'nothing was created')
    await type($('.pc-dialog input'), 'hx-test-界面')
    await key($('.pc-dialog input'), 'Enter')
    await until(() => $('.dshp-partner-chat[data-partner]') && !$('.pc-dialog'), 'the new chat')
    const partner = registry.list().find(row => row.name === 'hx-test-界面')
    assert.equal($('.dshp-partner-chat').dataset.partner, partner.id)
    assert.equal($('.pc-title').textContent, 'hx-test-界面')
    assert.match(partner.avatar, /^gallery:[a-z-]+$/, 'the chosen face is saved with the partner')
    assert.equal(partner.version, 1, 'creating is one profile version')
    const home = registry.home(partner.id).root

    // AC3: Cindy's groups in her order, the management rows on the home page, no pause.
    await click($('.pc-bar [aria-label="伙伴设置"]'))
    await until(() => $$('.pc-group-name').length, 'the settings drawer')
    assert.deepEqual($$('.pc-group-name').map(element => element.textContent), GROUPS, 'the partner\'s groups')
    assert.deepEqual($$('.pc-manage .pc-setting-label > span:first-child').map(element => element.textContent), [...MANAGE, '永久删除'])
    assert.ok(!$('[role="switch"][aria-label="暂停"]'), 'pausing is not offered')
    assert.equal($('.pc-drawer').getAttribute('role'), 'dialog')

    // The local Codex is a row of Settings · Models (dsh-vora's list), mounted here in a stand-in for that list's row shell.
    const source = registrations.find(entry => entry.options.name === 'vora.models.sources' && entry.options.id === 'local-codex')
    const shell = {
      SourceRow: ({ name, sub, status, action, children }) => h('section', { className: 'src', 'aria-label': name, 'data-tone': status[1] },
        h('span', { className: 'src-sub' }, sub), h('span', { className: 'src-status' }, status[0]),
        action ? h('button', { type: 'button', className: 'src-action', onClick: action.run }, action.label) : null, children),
      Meter: ({ label, usedPercent, note }) => h('p', { className: 'src-meter' }, `${label} ${usedPercent}% ${note ?? ''}`),
      SwitchRow: ({ label, note, checked, onCheckedChange }) => h('button', { type: 'button', role: 'switch', 'aria-label': label, 'aria-checked': String(checked), title: note, onClick: () => onCheckedChange(!checked) }),
    }
    const sourceHost = document.createElement('div')
    document.body.append(sourceHost)
    const sourceRoot = createRoot(sourceHost)
    await act(async () => sourceRoot.render(h(source.component, shell)))
    const row = () => sourceHost.querySelector('.src')
    const status = () => row()?.querySelector('.src-status').textContent
    const action = () => row().querySelector('.src-action')
    await until(() => status() === '已连接', 'the Codex row')
    assert.equal(row().querySelector('.src-sub').textContent, 'ChatGPT Plus，hx@example.invalid')
    // The user's own Codex setup: left out until switched on.
    const ownConfig = () => row().querySelector('[role="switch"][aria-label="沿用我的 Codex 配置"]')
    assert.equal(ownConfig().getAttribute('aria-checked'), 'false')
    await click(ownConfig())
    await until(() => ownConfig().getAttribute('aria-checked') === 'true', 'the user’s setup kept')
    assert.equal(engines.codex.ownConfig, true)
    await click(ownConfig())
    await until(() => ownConfig().getAttribute('aria-checked') === 'false', 'left out again')
    // Disconnecting is undone by 恢复使用 and never touches Codex's own sign-in.
    await click(action())
    await until(() => status() === '已断开', 'Codex disconnected')
    assert.equal(engines.codex.state, 'disconnected')
    await click(action())
    await until(() => status() === '已连接', 'Codex restored')
    // Signed out: the desktop app opens; without one, the login command is copied.
    engines.codex = { ...engines.codex, state: 'signed-out', account: null }
    await act(async () => dom.window.dispatchEvent(new dom.window.Event('focus')))
    await until(() => status() === '要重新登录', 'the signed-out row')
    assert.equal(action().textContent, '打开 ChatGPT')
    await click(action())
    await until(() => engines.opened === 1, 'the desktop app opened')
    let copied = null
    Object.defineProperty(dom.window.navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied = text } } })
    engines.codex = { ...engines.codex, program: { ...engines.codex.program, app: null, loginCommand: '/usr/local/bin/codex login' } }
    await act(async () => dom.window.dispatchEvent(new dom.window.Event('focus')))
    await until(() => action().textContent === '复制登录命令', 'the CLI sign-in')
    await click(action())
    await until(() => action().textContent === '已复制', 'the command copied')
    assert.equal(copied, '/usr/local/bin/codex login')
    engines.codex = { state: 'missing', program: null, account: null, partners: [] }
    await act(async () => dom.window.dispatchEvent(new dom.window.Event('focus')))
    await until(() => status() === '未安装', 'Codex missing')
    assert.equal(action().textContent, '下载 ChatGPT')
    await act(async () => sourceRoot.unmount())
    sourceHost.remove()
    engines.codex = { state: 'connected', program: { path: '/usr/local/bin/codex', app: null, loginCommand: '/usr/local/bin/codex login' }, account: { type: 'chatgpt', email: 'hx@example.invalid', plan: 'plus' }, partners: [] }

    // AC3: a gallery face and an upload; the upload lands in the partner home and shows in the chat.
    await openGroup('资料')
    const faces = $$('.pc-gallery [role="radio"]')
    assert.equal(faces.length, GALLERY.length + 1, 'the default look and every gallery face')
    // U-029: every control on the page without visible text names itself in a tooltip on keyboard focus.
    const textless = $$('.pc-drawer button, .pc-drawer [role="radio"]').filter(element => !element.textContent.trim())
    assert.ok(textless.length >= faces.length + 2, 'the faces, back and close have no visible text')
    for (const element of textless) {
      const label = element.getAttribute('aria-label')
      assert.ok(label, 'a control without visible text has an accessible name')
      await act(async () => element.focus())
      await until(() => $$('[role="tooltip"]').some(tip => tip.textContent === label), `the tooltip of ${label}`)
      await act(async () => element.blur())
    }
    const picked = faces.map(face => face.getAttribute('aria-checked'))
    assert.equal(picked.filter(value => value === 'true').length, 1, 'focusing a face does not choose it')
    // Arrow keys move between faces showing each name and choose nothing; every choice is a profile version.
    const browsed = registry.get(partner.id).version
    await act(async () => faces[0].focus())
    await key(faces[0], 'ArrowRight')
    assert.equal(document.activeElement, faces[1], 'the arrow key moves to the next face')
    await until(() => $$('[role="tooltip"]').some(tip => tip.textContent === faces[1].getAttribute('aria-label')), 'the name of the face the arrow key reached')
    assert.equal(registry.get(partner.id).version, browsed, 'browsing by arrow key saves nothing')
    await act(async () => faces[1].blur())
    const target = faces.findIndex((face, index) => index > 0 && face.getAttribute('aria-checked') === 'false')
    const previous = registry.get(partner.id).avatar
    await click(faces[target])
    await until(() => registry.get(partner.id).avatar !== previous && registry.get(partner.id).avatar.startsWith('gallery:'), 'the gallery face saved')
    await until(() => $('.pc-bar .dshp-assistant-avatar')?.dataset.tone === 'gallery', 'the chat shows the face')
    const picker = $('.pc-avatar-picker input[type="file"]')
    const file = new dom.window.File([Buffer.from(PNG, 'base64')], 'face.png', { type: 'image/png' })
    Object.defineProperty(picker, 'files', { value: [file], configurable: true })
    await act(async () => picker.dispatchEvent(new dom.window.Event('change', { bubbles: true })))
    await until(() => registry.get(partner.id).avatar.startsWith('upload:'), 'the upload saved')
    assert.deepEqual(fs.readdirSync(join(home, 'avatars')), [registry.get(partner.id).avatar.slice('upload:'.length)])
    await until(() => $('.pc-bar .dshp-assistant-avatar img')?.src.startsWith('data:image/png;base64,'), 'the chat shows the upload')
    const nameField = byText('.pc-field', /^名字/).querySelector('input')
    await type(nameField, 'vora')
    await blur(nameField)
    await until(() => byText('.pc-field', /^名字/).querySelector('.pc-field-error'), 'the rename refusal')
    assert.match(byText('.pc-field', /^名字/).querySelector('.pc-field-error').textContent, /已有同名伙伴/)
    await type(nameField, 'hx-test-界面')
    await blur(nameField)
    await until(() => !byText('.pc-field', /^名字/).querySelector('.pc-field-error'), 'the name back')
    // AC4: typing pauses 1.2 s, then saves once: one version for the burst, and the field says so.
    const typed = registry.get(partner.id).version
    const intro = byText('.pc-field', /^简介/).querySelector('textarea')
    await type(intro, 'hx-停')
    await type(intro, 'hx-停顿')
    await type(intro, 'hx-停顿自动保存')
    await settle(600)
    assert.equal(registry.get(partner.id).version, typed, 'nothing is saved while typing')
    await until(() => registry.get(partner.id).description === 'hx-停顿自动保存', 'the pause saved')
    assert.equal(registry.get(partner.id).version, typed + 1, 'one save is one version')
    await until(() => byText('.pc-save-status', '已保存'), 'the saved status')
    // An edit still in the field when the page goes away (Esc goes back a page) is saved on the way out.
    await type(intro, 'hx-界面里写的简介')
    await key($('.pc-drawer'), 'Escape')
    await until(() => registry.get(partner.id).description === 'hx-界面里写的简介' && $$('.pc-group-name').length === GROUPS.length, 'the description saved on leaving the page')

    // AC5: one sentence in 性格 is one version more and the SOUL file.
    await openGroup('性格')
    const version = registry.get(partner.id).version
    const soul = $('.pc-settings-page textarea')
    await type(soul, 'hx-界面里改的性格：先听再说。')
    await blur(soul)
    await until(() => fs.readFileSync(join(home, 'SOUL.md'), 'utf8') === 'hx-界面里改的性格：先听再说。', 'SOUL.md written')
    assert.equal(registry.get(partner.id).version, version + 1)
    assert.ok(conductor.prompt(partner.id).persona.includes('hx-界面里改的性格：先听再说。'))

    // AC5: the memory page: switch, 关于我, search, one entry edited and deleted, no clear-all.
    registry.memory(partner.id).write({ type: 'user', name: 'tea', title: 'hx-喜欢茶', body: '用户喜欢喝茶。' })
    registry.memory(partner.id).write({ type: 'project', name: 'trip', title: 'hx-旅行计划', body: '下个月去成都。' })
    registry.memory(partner.id).writeUser('hx-它认识的你：住在杭州。')
    await openGroup('记忆')
    await until(() => $$('.pc-memory-entry').length === 2, 'the memory list')
    assert.equal(byText('.pc-field', /^关于我的记忆/).querySelector('textarea').value, 'hx-它认识的你：住在杭州。')
    assert.ok(!byText('.pc-settings-page button', /清空/), 'there is no clear-all')
    await type($('input[aria-label="搜索记忆"]'), '成都')
    await until(() => $$('.pc-memory-entry').length === 1 && $('.pc-memory-title').textContent === 'hx-旅行计划', 'the search narrows the list')
    await type($('input[aria-label="搜索记忆"]'), '')
    await until(() => $$('.pc-memory-entry').length === 2, 'the full list again')
    await click(byText('.pc-memory-head', /hx-喜欢茶/))
    const body = byText('.pc-memory-body .pc-field', /^内容/).querySelector('textarea')
    await type(body, '用户喜欢喝龙井。')
    await blur(body)
    await until(() => fs.readFileSync(join(home, 'memories/user_tea.md'), 'utf8').includes('用户喜欢喝龙井。'), 'the entry edited')
    await click(byText('.pc-memory-actions button', '删除这条记忆'))
    await until(() => $('[role="alertdialog"]'), 'the delete confirmation')
    assert.match($('[role="alertdialog"]').textContent, /hx-test-界面之后不会再参考「hx-喜欢茶」/)
    await click(byText('[role="alertdialog"] button', '删除'))
    await until(() => $$('.pc-memory-entry').length === 1, 'one entry deleted')
    assert.deepEqual(registry.memory(partner.id).list().map(entry => entry.filename), ['project_trip.md'])
    const memoryOn = registry.get(partner.id).version
    await click($('[role="switch"][aria-label="开启记忆"]'))
    await until(() => byText('.pc-setting-note', '已关闭，不会读取或保存记忆'), 'memory switched off')
    assert.equal(registry.get(partner.id).version, memoryOn + 1)
    assert.ok(!conductor.prompt(partner.id).memory.includes('<memory-index>'), 'the index stays out of the prompt')
    await click($('[role="switch"][aria-label="开启记忆"]'))
    await until(() => registry.capabilities(partner.id).memory?.enabled === true, 'memory back on')

    // AC7: the composer's toolbar chooses the model and its effort from the engine's routes only (no native
    // select), and the timeline says who answers from then on; the drawer keeps only the work mode.
    await closeDrawer()
    // The model panel: a search over every source, a rail of views, rows that open a model's efforts beside them; a star and a choice are kept for every partner.
    const modelTrigger = () => $('.pc-composer .pc-model-trigger[role="combobox"]')
    const openModels = async () => {
      await click(modelTrigger())
      await until(() => $('.pc-model-panel [role="listbox"]'), 'the model panel')
    }
    // The efforts of the model shown open beside its row; choosing one closes the panel.
    const chooseEffort = async option => {
      await openModels()
      const row = $('.pc-model-panel [role="option"][data-selected]')
      await act(async () => { row.dispatchEvent(new dom.window.PointerEvent('pointerover', { bubbles: true })) })
      await until(() => $('.pc-model-efforts'), 'the efforts beside the row')
      const options = $$('.pc-model-efforts [role="menuitemradio"]').map(element => element.textContent)
      await click(byText('.pc-model-efforts [role="menuitemradio"]', option))
      await until(() => !$('.pc-model-panel'), 'the panel closed by the effort')
      return options
    }
    const rows = () => $$('.pc-model-panel [role="option"]').map(row => [row.querySelector('.pc-model-title').textContent, row.querySelector('.pc-model-note')?.textContent ?? ''])
    const view = async label => {
      await click(byText('.pc-model-view', label))
      await until(() => byText('.pc-model-view', label).getAttribute('aria-pressed') === 'true', `the ${label} view`)
    }
    await until(modelTrigger, 'the model trigger in the toolbar')
    assert.equal(modelTrigger().textContent, '桩模型甲', 'the trigger shows the model alone, the fallback before any choice')
    assert.equal(modelTrigger().getAttribute('aria-label'), '模型：桩模型甲', 'a model without efforts names no effort')
    noNativeSelect()
    await openModels()
    assert.equal(document.activeElement, $('.pc-model-panel input[aria-label="搜索模型"]'), 'the search takes the focus')
    assert.deepEqual($$('.pc-model-view').map(button => button.textContent), ['最近', '收藏', '全部', '桩来源'])
    assert.deepEqual(rows(), [['桩模型甲', ''], ['桩模型乙', '']])
    assert.equal($('.pc-model-panel').textContent.includes('低'), false, 'the rows of other models name no effort')
    assert.deepEqual($$('.pc-model-panel [role="option"]').map(row => Boolean(row.querySelector('.pc-model-more'))), [false, true], 'only a model with efforts opens them')
    assert.equal($('.pc-model-panel [role="option"][data-selected]').textContent, '桩模型甲', 'the current model is marked')
    await view('最近')
    assert.equal($('.pc-model-panel .pc-suggest-empty').textContent, '还没有选过模型')
    await view('收藏')
    assert.equal($('.pc-model-panel .pc-suggest-empty').textContent, '点模型右侧的星标收藏')
    await view('全部')
    await type($('.pc-model-panel input[aria-label="搜索模型"]'), '乙')
    await until(() => rows().length === 1, 'the search narrows the rows')
    assert.deepEqual(rows(), [['桩模型乙', '桩来源']], "a search names each row's source")
    assert.ok($$('.pc-model-view').every(button => button.getAttribute('aria-pressed') === 'false'), 'a search is not one view')
    await click($('.pc-model-panel [aria-label="收藏 桩模型乙"]'))
    await until(() => $('.pc-model-panel [aria-label="取消收藏 桩模型乙"]')?.getAttribute('aria-pressed') === 'true', 'the star kept')
    assert.ok($('.pc-model-panel'), 'starring leaves the panel open')
    await click(byText('.pc-model-panel [role="option"]', /^桩模型乙/))
    await until(() => registry.session(partner.canonicalSessionId).route?.model === 'hx-model-b', 'the model saved')
    await until(() => !$('.pc-model-panel'), 'the panel closed')
    await until(() => byText('.pc-divider', '之后由 桩模型乙 回答'), 'the model change noted in the timeline')
    assert.equal(registry.session(partner.canonicalSessionId).route.reasoningEffort, undefined, 'a chosen model takes its default effort')
    await until(() => modelTrigger().textContent === '桩模型乙低', 'the trigger shows the model default effort after the name')
    assert.equal(modelTrigger().getAttribute('aria-label'), '模型：桩模型乙，思考档位：低')
    await openModels()
    await view('最近')
    assert.deepEqual(rows().map(row => row[0]), ['桩模型乙'])
    await view('收藏')
    assert.deepEqual(rows().map(row => row[0]), ['桩模型乙'])
    await key($('.pc-model-panel input'), 'Escape')
    await until(() => !$('.pc-model-panel'), 'Esc closes the panel')
    assert.deepEqual(await chooseEffort('高'), ['低默认', '高'], 'the model default is marked among the efforts')
    await until(() => registry.session(partner.canonicalSessionId).route?.reasoningEffort === 'high', 'the effort saved')
    await until(() => byText('.pc-divider', '之后由 桩模型乙 回答（思考档位 高）'), 'the effort change noted')
    assert.equal(modelTrigger().textContent, '桩模型乙高')
    assert.equal(registry.messages(partner.canonicalSessionId).filter(row => row.content.kind === 'model-change').length, 2, 'one note per change')
    await chooseEffort('高')
    assert.equal(registry.messages(partner.canonicalSessionId).filter(row => row.content.kind === 'model-change').length, 2, 'choosing the current effort again notes nothing')
    await chooseEffort('低默认')
    await until(() => registry.messages(partner.canonicalSessionId).filter(row => row.content.kind === 'model-change').length === 3, 'back to the default noted')
    assert.equal(registry.session(partner.canonicalSessionId).route.reasoningEffort, undefined, 'the default is chosen by naming no effort')
    // The permission mode: full access is asked about every time it is entered and taken only on a yes; any other
    // mode is taken at once. The toolbar shows the mode, full access in the warning tone, and the timeline notes it.
    const permission = () => $('.pc-composer [role="combobox"][aria-label="审批方式"]')
    const routePermission = () => registry.session(partner.canonicalSessionId).route?.permission
    assert.equal(permission().textContent, '请求批准')
    assert.deepEqual(await choose('审批方式', '完全访问可改任意文件、联网执行命令，不再询问'), ['请求批准工作区内可读写，越界的操作先问你', '完全访问可改任意文件、联网执行命令，不再询问'], 'each mode says what it allows; one the engine does not offer is not listed')
    await until(() => byText('.pc-dialog-title', '开启完全访问？'), 'the full access confirmation')
    assert.equal(routePermission(), undefined, 'nothing changes before the answer')
    await click(byText('.pc-dialog button', '先不开'))
    await until(() => !$('.pc-dialog'), 'the declined confirmation')
    assert.deepEqual([routePermission(), permission().textContent, permission().dataset.tone], [undefined, '请求批准', undefined], 'declined, the mode stays')
    await choose('审批方式', '完全访问可改任意文件、联网执行命令，不再询问')
    await until(() => byText('.pc-dialog-title', '开启完全访问？'), 'asked again')
    await click(byText('.pc-dialog button', '开启'))
    await until(() => routePermission() === 'full' && !$('.pc-dialog'), 'full access taken')
    await until(() => byText('.pc-divider', '审批方式改为「完全访问」'), 'the permission change noted')
    assert.deepEqual([permission().textContent, permission().dataset.tone], ['完全访问', 'caution'])
    await choose('审批方式', '请求批准工作区内可读写，越界的操作先问你')
    await until(() => routePermission() === undefined && permission().textContent === '请求批准', 'back to asking without a confirmation')
    assert.equal($('.pc-dialog'), null)
    noNativeSelect()
    // A model the partner chooses itself (self_profile_update) shows in the toolbar, and a later effort change keeps it.
    await rpc('partners/model/set', { chatId: partner.id, provider: 'hx-source', model: 'hx-model-a' })
    await until(() => modelTrigger().textContent === '桩模型甲', 'the toolbar following a model chosen elsewhere')
    await rpc('partners/model/set', { chatId: partner.id, provider: 'hx-source', model: 'hx-model-b' })
    await until(() => modelTrigger().textContent === '桩模型乙低', 'and back')
    await chooseEffort('高')
    await until(() => registry.session(partner.canonicalSessionId).route?.reasoningEffort === 'high', 'the effort saved')
    assert.equal(registry.session(partner.canonicalSessionId).route.model, 'hx-model-b', 'an effort change starts from the model shown')
    await chooseEffort('低默认')
    await until(() => registry.session(partner.canonicalSessionId).route.reasoningEffort === undefined, 'the default again')
    noNativeSelect()

    // `/` at the start of a word lists the skills a `/name` loads; Enter puts the chosen one in place of the word.
    const input = $('.pc-composer textarea')
    // A bare `/` lists the commands and the skills in two labelled groups, commands first.
    await type(input, '/')
    await until(() => $$('.pc-suggest [role="group"]').length === 2, 'the two groups')
    assert.deepEqual($$('.pc-suggest [role="group"]').map(group => [group.querySelector('.pc-suggest-label').textContent, [...group.querySelectorAll('[role="option"] .pc-menu-text > span:first-child')].map(name => name.textContent)]),
      [['命令', ['/compact']], ['技能', ['/hx-shared-skill']]])
    assert.equal($$('.pc-suggest .pc-menu-separator').length, 1, 'a line between the groups')
    assert.equal($('.pc-suggest').getAttribute('aria-label'), '命令与技能')
    await type(input, 'hx 用 /hx')
    await until(() => byText('[role="option"]', /\/hx-shared-skill/), 'the skill suggestion')
    assert.equal(input.getAttribute('aria-expanded'), 'true')
    await key(input, 'Enter')
    await until(() => input.value === 'hx 用 /hx-shared-skill ', 'the skill inserted')
    assert.equal(engine.handles.length, 0, 'picking a suggestion sends nothing')
    // Esc closes the list and keeps the words; without a list, Esc leaves the draft alone too.
    await type(input, 'hx /')
    await until(() => $('[role="option"]'), 'the list again')
    await key(input, 'Escape')
    await until(() => input.getAttribute('aria-expanded') !== 'true', 'the list closed')
    assert.equal(input.value, 'hx /')
    await key(input, 'Escape')
    assert.equal(input.value, 'hx /', 'Esc never clears the draft')
    // Without a list, Home and End stay the textarea's own: Base UI's input would jump over the whole message.
    await type(input, 'hx 第一行\nhx 第二行')
    input.setSelectionRange(input.value.length, input.value.length)
    await key(input, 'Home')
    assert.equal(input.selectionStart, input.value.length, 'Home is left to the textarea')
    await type(input, '')
    await click($('.pc-bar [aria-label="伙伴设置"]'))
    await until(() => $$('.pc-group-name').length, 'the settings drawer again')
    await openGroup('工作方式')
    await until(() => $('[role="combobox"][aria-label="工作方式"]'), 'the work mode Select')
    // The auxiliary model sits beside it: the engine default shown, another listed model chosen in place.
    await until(() => $('[role="combobox"][aria-label="辅助模型"]')?.textContent.includes('桩模型甲'), 'the auxiliary model Select')
    assert.deepEqual(await choose('辅助模型', '桩模型乙'), ['桩模型甲', '桩模型乙'])
    await until(() => registry.capabilities(partner.id).auxiliary?.model === 'hx-model-b', 'the stored auxiliary model')
    await until(() => $('[role="combobox"][aria-label="辅助模型"]').textContent.includes('桩模型乙'), 'the Select showing the choice')
    assert.ok(!$('.pc-drawer [aria-label="模型"]'), 'the drawer no longer chooses the model')
    await conductor.send(partner.id, { text: 'hx-先聊一轮', clientId: 'hx-ui-1' })
    await until(() => engine.handles.length === 1 && engine.handles[0].sent.length === 1, 'a native session')
    engine.handles[0].finish()
    const before = registry.session(partner.canonicalSessionId)
    await choose('工作方式', '桩方式')
    await until(() => $('[role="alertdialog"]'), 'the risk notice')
    assert.match($('[role="alertdialog"]').textContent, /新开一段底层会话.*只带上最近几轮原话.*工具调用的细节不会带过去/)
    assert.doesNotMatch($('[role="alertdialog"]').textContent, /这一轮会停止/, 'an idle partner has no turn to stop')
    await click(byText('[role="alertdialog"] button', '取消'))
    await until(() => !$('[role="alertdialog"]'), 'the notice closed')
    const cancelled = registry.session(partner.canonicalSessionId)
    assert.deepEqual([cancelled.route, cancelled.engineSessionId], [before.route, before.engineSessionId], 'cancelling keeps the route and the native session')
    assert.equal(calls.filter(call => call.endpoint === 'partners/work-mode/set').length, 0)
    // While a turn runs, the notice says the change stops it, as a restart would.
    await conductor.send(partner.id, { text: 'hx-换方式时在跑', clientId: 'hx-ui-1b' })
    await until(() => $('.pc-composer [aria-label="停止这一轮"]'), 'the running turn in the chat')
    await choose('工作方式', '桩方式')
    await until(() => $('[role="alertdialog"]'), 'the risk notice again')
    assert.match($('[role="alertdialog"]').textContent, /正在进行的这一轮会停止。/)
    await click(byText('[role="alertdialog"] button', '更换'))
    assert.equal(engine.handles[0].interrupts, 1, 'the change stopped the running turn')
    await until(() => registry.session(partner.canonicalSessionId).route.preset === 'hx-mode' && !$('[role="alertdialog"]'), 'the work mode changed')
    assert.notEqual(registry.session(partner.canonicalSessionId).engineSessionId, before.engineSessionId)
    assert.equal(registry.get(partner.id).canonicalSessionId, before.id)

    // The divider lands in the timeline behind the drawer.
    await closeDrawer()
    await until(() => byText('.pc-divider', /已重建上下文：更换工作方式/), 'the divider')

    // AC4: the switches of 能力 and 关联项目 write the profile and workbench.json.
    await click($('.pc-bar [aria-label="伙伴设置"]'))
    await openGroup('能力')
    await until(() => $('[role="switch"][aria-label="hx-shared-skill"]'), 'the skill switches')
    // The tools by source: each group folded to a count, opened into one line per tool.
    await until(() => byText('.pc-memory-head', /伙伴工具/), 'the tool groups')
    const partnerGroup = byText('.pc-memory-head', /伙伴工具/)
    assert.equal(partnerGroup.getAttribute('aria-expanded'), 'false')
    assert.match(partnerGroup.textContent, /\d+ 个工具伙伴/)
    await click(partnerGroup)
    assert.equal(partnerGroup.getAttribute('aria-expanded'), 'true')
    assert.ok([...document.querySelectorAll('.pc-tool-name')].some(node => node.textContent === 'memory_list'), 'opened, the group names its tools')
    await click(partnerGroup)
    await click($('[role="switch"][aria-label="hx-shared-skill"]'))
    await until(() => registry.capabilities(partner.id).skills?.disabled?.includes('hx-shared-skill'), 'the skill switched off')
    assert.equal($('[role="switch"][aria-label="hx-shared-skill"]').getAttribute('aria-checked'), 'false')
    // AC5: a skill the partner saved for itself is listed as its own and can be deleted.
    registry.home(partner.id).ownSkills.save({ name: 'hx-own-skill', description: 'hx-它自己学会的做法', content: '先列清单。' })
    await openGroup('关联项目')
    await openGroup('能力')
    await until(() => $('[aria-label="删除技能 hx-own-skill"]'), 'its own skill')
    assert.ok(!$('[aria-label="删除技能 hx-shared-skill"]'), 'a shared skill cannot be deleted')
    await click($('[aria-label="删除技能 hx-own-skill"]'))
    await until(() => $('[role="alertdialog"]'), 'the skill delete confirmation')
    await click(byText('[role="alertdialog"] button', '删除'))
    await until(() => !$('[aria-label="删除技能 hx-own-skill"]') && !fs.existsSync(join(home, 'skills/hx-own-skill')), 'its own skill deleted')
    // The history page searches this partner's past messages.
    await openGroup('历史检索')
    await type($('input[aria-label="搜索伙伴历史"]'), 'hx-先聊')
    await click(byText('.pc-search-form button', '搜索'))
    await until(() => byText('.pc-history-text', 'hx-先聊一轮'), 'the history hit')
    await openGroup('高级')
    await until(() => byText('.pc-folder-path', home), 'the partner folder')
    await openGroup('关联项目')
    await until(() => $('[role="switch"][aria-label="hx-项目甲"]'), 'the project switches')
    await click($('[role="switch"][aria-label="hx-项目甲"]'))
    await until(() => JSON.parse(fs.readFileSync(join(home, 'workbench.json'), 'utf8')).directories.some(row => row.path === registered[0].path), 'the project linked')

    // The files and folders `@` and the + can refer to.
    fs.mkdirSync(join(registered[0].path, 'docs'), { recursive: true })
    fs.writeFileSync(join(registered[0].path, 'docs', 'hx-guide.md'), 'hx\n')
    fs.mkdirSync(join(registered[0].path, 'node_modules', 'hx-dep'), { recursive: true })
    fs.writeFileSync(join(registered[1].path, 'hx-unlinked.md'), 'hx\n')
    fs.symlinkSync(registered[1].path, join(registered[0].path, 'hx-link'))
    await click($('.pc-drawer-head [aria-label="关闭设置"]'))
    const composer = $('.pc-composer textarea')
    const field = () => $('.pc-suggest-field')
    const panelGroups = () => $$('.pc-suggest [role="group"]').map(group => [group.querySelector('.pc-suggest-label')?.textContent ?? null, [...group.querySelectorAll('[role="option"] .pc-menu-text > span:first-child')].map(name => name.textContent)])
    const rootGroups = [['添加', ['添加文件、图片或视频…']], ['目录', ['hx-项目甲', '添加目录…']]]
    // An `@` typed as a word opens the + panel itself, as Cindy's, its search
    // field taking the keys: with nothing typed, 添加 (files from this computer)
    // and 目录 (the linked projects, each a reference, and adding another).
    await type(composer, '看看 @')
    await until(() => field() && document.activeElement === field() && JSON.stringify(panelGroups()) === JSON.stringify(rootGroups), 'the panel opened by @, its field focused')
    assert.ok($('.pc-suggest > .pc-glide'), 'one highlight layer glides over the rows')
    // Searching lists the files of the linked projects only, a match on the name first.
    await type(field(), 'd')
    await until(() => byText('[role="option"]', 'README.md'), 'the project files')
    assert.deepEqual($$('[role="option"]').map(element => element.textContent), ['docs/', 'README.md', 'docs/hx-guide.md'], 'links, dependencies and unlinked projects are left out')
    await type(field(), 'guide')
    await until(() => $$('[role="option"]').length === 1, 'the filtered files')
    await key(field(), 'Enter')
    await until(() => composer.value === '看看 @hx-项目甲/docs/hx-guide.md ' && !$('.pc-suggest'), 'the @ replaced by the reference')
    // Closed without a choice, the @ stays as written.
    await type(composer, '看看 ')
    await type(composer, '看看 @')
    await until(() => field(), 'the panel again')
    await key(field(), 'Escape')
    await until(() => !$('.pc-suggest'), 'the panel closed')
    assert.equal(composer.value, '看看 @')
    // The + opens the very same panel; its choice goes at the end of the draft.
    await type(composer, '看这个')
    await composer.blur()
    await click($('.pc-composer [aria-label="添加"]'))
    await until(() => field() && JSON.stringify(panelGroups()) === JSON.stringify(rootGroups), 'the + panel')
    await type(field(), 'guide')
    await until(() => byText('[role="option"]', 'docs/hx-guide.md'), 'the search result')
    await key(field(), 'Enter')
    await until(() => composer.value === '看这个 @hx-项目甲/docs/hx-guide.md ' && !$('.pc-suggest'), 'the reference written at the end')
    // 添加目录… asks the host's folder chooser: the folder is registered and linked, and listed at once; the @ goes.
    fs.mkdirSync(join(isolation.root, 'hx-新目录'), { recursive: true })
    picks.push({ id: 'w-c', name: 'hx-新目录', path: join(isolation.root, 'hx-新目录') })
    await type(composer, '看这个 ')
    await type(composer, '看这个 @')
    await until(() => byText('[role="option"]', /添加目录/), 'the add directory row')
    await click(byText('[role="option"]', /添加目录/))
    await until(() => registry.home(partner.id).workbench.projects().some(project => project.name === 'hx-新目录'), 'the picked folder linked')
    assert.equal(composer.value, '看这个 ', 'an action takes its @ away')
    await type(composer, '看这个 @')
    await until(() => JSON.stringify(panelGroups()[1]) === JSON.stringify(['目录', ['hx-项目甲', 'hx-新目录', '添加目录…']]), 'the new directory listed')
    // A cancelled chooser changes nothing; a directory row's × unlinks it.
    await click(byText('[role="option"]', /添加目录/))
    await type(composer, '看这个 @')
    await until(() => panelGroups().length === 2, 'the panel again')
    await click($('[aria-label="移除目录 hx-新目录"]'))
    await until(() => !registry.home(partner.id).workbench.projects().some(project => project.name === 'hx-新目录'), 'the directory unlinked')
    await key(field(), 'Escape')
    await type(composer, '看这个 ')
    // 添加文件、图片或视频… opens this computer's chooser for any file: a document becomes a file of the message.
    const filePicker = $('.pc-composer input[type=file]')
    assert.equal(filePicker.hasAttribute('accept'), false, 'any file can be chosen')
    let chooserOpened = 0
    filePicker.click = () => { chooserOpened += 1 }
    await type(composer, '看这个 @')
    await until(() => byText('[role="option"]', /添加文件/), 'the attach row')
    await click(byText('[role="option"]', /添加文件/))
    assert.equal(chooserOpened, 1, 'the chooser opened')
    Object.defineProperty(filePicker, 'files', { value: [new dom.window.File(['hx 文档内容'], 'hx-说明.md', { type: 'text/markdown' })], configurable: true })
    await act(async () => { filePicker.dispatchEvent(new dom.window.Event('change', { bubbles: true })) })
    await until(() => byText('.pc-composer .pc-file-name', 'hx-说明.md'), 'the file in the draft')
    await type(composer, '帮我看看这份说明')
    const filesBefore = engine.handles.at(-1)?.sent.length ?? 0
    await key(composer, 'Enter')
    await until(() => registry.messages(partner.canonicalSessionId).some(row => row.role === 'user' && row.content.files?.[0]?.name === 'hx-说明.md'), 'the file stored with the message')
    const sent = registry.messages(partner.canonicalSessionId).findLast(row => row.role === 'user')
    assert.equal(registry.home(partner.id).attachments.readFile(sent.content.files[0]).toString(), 'hx 文档内容', 'the bytes are kept verbatim in the partner home')
    await until(() => (engine.handles.at(-1)?.sent.length ?? 0) > filesBefore, 'the turn handed over')
    assert.deepEqual(engine.handles.at(-1).sent.at(-1).staged.files.map(file => Buffer.from(file.data).toString()), ['hx 文档内容'], 'the file is staged with the engine')
    await until(() => byText('.pc-user .pc-file-name', 'hx-说明.md'), 'the file shown in the timeline')
    engine.handles.at(-1).finish()
    await type(composer, '')
    await click($('.pc-bar [aria-label="伙伴设置"]'))

    // D-052: no pause entry; a partner left paused gets a resume row on the home page.
    await until(() => $('.pc-manage'), 'the management area')
    await act(async () => { await rpc('partners/pause', { partnerId: partner.id, paused: true }) })
    await click($('.pc-drawer-head [aria-label="关闭设置"]'))
    await click($('.pc-bar [aria-label="伙伴设置"]'))
    await until(() => byText('.pc-manage button', '恢复'), 'the resume row')
    await click(byText('.pc-manage button', '恢复'))
    await until(() => registry.get(partner.id).status === 'active' && !byText('.pc-manage button', '恢复'), 'resumed')
    await click($('[role="switch"][aria-label="在侧栏隐藏"]'))
    await until(() => registry.get(partner.id).hiddenAt !== null, 'hidden')
    await click($('[role="switch"][aria-label="在侧栏隐藏"]'))
    await click($('[role="switch"][aria-label="置顶"]'))
    await until(() => registry.get(partner.id).pinnedAt !== null && registry.get(partner.id).hiddenAt === null, 'pinned and shown')

    // Context compaction is the chat's /compact, no longer a settings row:
    // the / list offers it first as 上下文压缩; while a turn runs it is refused
    // with a notice and the draft is cleared; between turns (this engine has no
    // compaction of its own) the context is rebuilt and the timeline says so.
    await click($('.pc-drawer-head [aria-label="关闭设置"]'))
    const handles = engine.handles.length
    const running = engine.handles.at(-1)
    await conductor.send(partner.id, { text: 'hx-压缩前在跑', clientId: 'hx-ui-2' })
    await until(() => running.running, 'a running turn')
    await type(composer, '/comp')
    await until(() => $$('[role="option"]').length === 1, 'the command in the / list')
    assert.equal($('[role="option"]').textContent, '/compact上下文压缩')
    await key(composer, 'Enter')
    assert.equal(composer.value, '/compact ', 'Enter picks the command')
    await type(composer, '看 /compact')
    await until(() => $('.pc-suggest-empty, [role="option"]'), 'the list for a later word')
    assert.equal($$('[role="option"]').some(element => element.textContent.startsWith('/compact')), false, 'a command is offered only at the start of the draft')
    await type(composer, '/compact ')
    await key(composer, 'Enter')
    await until(() => byText('.pc-error[role="alert"]', /这一轮还没结束，结束后再压缩/), 'the refusal while a turn runs')
    assert.equal(composer.value, '', 'running a command clears the draft')
    assert.equal(engine.handles.length, handles, 'a refused compaction leaves the session alone')
    running.finish()
    await until(() => !running.running && $('.pc-composer-main')?.dataset.mode === 'call', 'the turn over')
    await type(composer, '/compact')
    await key(composer, 'Enter')
    await key(composer, 'Enter')
    await until(() => engine.handles.length === handles + 1, 'the rebuilt context')
    await until(() => byText('.pc-divider', /已重建上下文：上下文压缩/), 'the divider')
    assert.equal(calls.filter(call => call.endpoint === 'partners/send' && /\/compact/.test(call.payload.text ?? '')).length, 0, 'the command is never sent as a message')
    await click($('.pc-bar [aria-label="伙伴设置"]'))
    await until(() => $('.pc-manage'), 'the management area again')

    // AC3: deleting says what goes in Cindy's words; Vora can be hidden and shown again, never deleted.
    registry.setHidden(eva.id, false)
    await click(byText('.pc-setting-row button', '删除'))
    await until(() => $('[role="alertdialog"]'), 'the delete confirmation')
    assert.match($('[role="alertdialog"]').textContent, /永久删除伙伴删除 hx-test-界面 后，这位伙伴的资料、性格、记忆、工作区和在 Vora 里的聊天记录将被删除，无法撤销。DSH 原生会话仍保留在官方会话列表。/)
    await click(byText('[role="alertdialog"] button', '永久删除'))
    await until(() => !fs.existsSync(home), 'the partner home removed')
    assert.throws(() => registry.get(partner.id), /不存在/)
    await until(() => $('.dshp-partner-chat')?.dataset.partner === eva.id && !$('.pc-drawer'), 'the panel moves on to Vora')
    await click($('.pc-bar [aria-label="伙伴设置"]'))
    await until(() => $('.pc-manage'), 'Vora\'s management area')
    assert.deepEqual($$('.pc-manage .pc-setting-label > span:first-child').map(element => element.textContent), MANAGE, 'Vora cannot be deleted')
    await click($('[role="switch"][aria-label="在侧栏隐藏"]'))
    await until(() => registry.get(eva.id).hiddenAt !== null, 'Vora hidden')
    await click($('[role="switch"][aria-label="在侧栏隐藏"]'))
    await until(() => registry.get(eva.id).hiddenAt === null, 'Vora shown again')
  } finally {
    await act(async () => root.unmount())
    for (const dispose of disposers) dispose?.()
    await runtime.close()
    isolation.remove()
  }
}

// The page stays installed for the rest of the process: React keeps timers
// that read `window` after the last render.
export function installDom(dom) {
  const globals = ['window', 'document', 'navigator', 'HTMLElement', 'HTMLTextAreaElement', 'HTMLInputElement', 'HTMLButtonElement', 'Element', 'Node', 'NodeFilter', 'DocumentFragment', 'Event', 'KeyboardEvent', 'MouseEvent', 'FocusEvent', 'PointerEvent', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'FileReader', 'File', 'DOMRect', ...Object.getOwnPropertyNames(dom.window).filter(key => /^(HTML.*Element|SVG.*Element)$/.test(key))]
  for (const key of globals) if (dom.window[key]) Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true })
  globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window)
  globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window)
  globalThis.CSS = { escape: value => value }
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  dom.window.ResizeObserver = globalThis.ResizeObserver
  dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  dom.window.HTMLElement.prototype.scrollIntoView = function () {}
  dom.window.HTMLElement.prototype.hasPointerCapture = () => false
  dom.window.HTMLElement.prototype.setPointerCapture = function () {}
  dom.window.HTMLElement.prototype.releasePointerCapture = function () {}
}
