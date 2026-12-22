import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { GALLERY } from '../packages/partners/core/partners/avatar-gallery.js'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { PNG, settingsRuntime, settle, until } from './partner-settings-fixture.mjs'

const require = createRequire(import.meta.url)
const GROUPS = ['资料', '性格', '记忆', '关联项目', '工作方式', '能力', '历史检索', '高级']
const MANAGE = ['在侧栏隐藏', '置顶']

// The settings as the user meets them: the create dialog, the settings drawer
// and the Codex row of Settings · Models that apps/client mounts, in jsdom over
// the partner RPC on a scripted engine. A small page stands in for the
// conversation page (apps/client/conversation/Actions.jsx): it opens the dialog
// and the drawer and takes the same callbacks.
export async function checkSettingsClient() {
  const isolation = createCheckEnvironment('check-partner-settings-client')
  const runtime = await settingsRuntime(join(isolation.pluginsHome, 'assistant'))
  const { registry, conductor, engine, engines, rpc, registered } = runtime
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: 'http://127.0.0.1:19431/', pretendToBeVisual: true })
  installDom(dom)
  const React = require('react')
  const { createRoot } = require('react-dom/client')
  const h = React.createElement
  const act = async action => { await action(); await settle(10) }
  const calls = []
  const call = async (endpoint, payload) => {
    calls.push({ endpoint, payload })
    return rpc(endpoint, structuredClone(payload), new AbortController().signal)
  }
  const { CreatePartnerDialog, SettingsDrawer } = await import('../packages/partners/ui/settings.js')
  const { CodexSource } = await import('../packages/partners/ui/codex-source.js')
  const { AvatarCache, PartnerAvatar, createAvatarCache } = await import('../packages/partners/ui/avatars.js')
  const { TooltipProvider } = await import('../packages/partners/ui/controls.js')
  const avatars = createAvatarCache(partnerId => call('partners/avatar', { partnerId }))
  function Page() {
    const [partnerId, setPartnerId] = React.useState(null)
    const [profile, setProfile] = React.useState(null)
    const [dialog, setDialog] = React.useState(null)
    const [running, setRunning] = React.useState(false)
    React.useEffect(() => partnerId ? conductor.subscribe(partnerId, () => setRunning(conductor.activity(partnerId).running)) : undefined, [partnerId])
    const close = open => { if (!open) setDialog(null) }
    return h(AvatarCache.Provider, { value: avatars }, h(TooltipProvider, null, h('main', { className: 'page', 'data-partner': partnerId ?? undefined, 'data-running': running },
      h('button', { type: 'button', className: 'page-create', onClick: () => setDialog('create') }, '新建伙伴'),
      partnerId ? h('button', { type: 'button', className: 'page-settings', onClick: () => setDialog('manage') }, '伙伴设置') : null,
      profile ? h(PartnerAvatar, { partner: profile }) : null,
      h(CreatePartnerDialog, { open: dialog === 'create', onOpenChange: close, call, onCreated: partner => { setPartnerId(partner.id); setProfile(partner) } }),
      partnerId ? h(SettingsDrawer, { open: dialog === 'manage', onOpenChange: close, partnerId, call, activity: { running, queued: 0 }, onProfile: setProfile, onDeleted: () => { setDialog(null); setProfile(null); setPartnerId(eva.id) } }) : null)))
  }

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
    // AC2: a held name is refused with the reason, a free one is created and handed to the page.
    await act(async () => root.render(h(Page)))
    await click($('.page-create'))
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
    await until(() => $('.page[data-partner]') && !$('.pc-dialog'), 'the new partner on the page')
    const partner = registry.list().find(row => row.name === 'hx-test-界面')
    assert.equal($('.page').dataset.partner, partner.id)
    assert.match(partner.avatar, /^gallery:[a-z-]+$/, 'the chosen face is saved with the partner')
    assert.equal(partner.version, 1, 'creating is one profile version')
    const home = registry.home(partner.id).root

    // AC3: Cindy's groups in her order, the management rows on the home page, no pause.
    await click($('.page-settings'))
    await until(() => $$('.pc-group-name').length, 'the settings drawer')
    assert.deepEqual($$('.pc-group-name').map(element => element.textContent), GROUPS, 'the partner\'s groups')
    assert.deepEqual($$('.pc-manage .pc-setting-label > span:first-child').map(element => element.textContent), [...MANAGE, '永久删除'])
    assert.ok(!$('[role="switch"][aria-label="暂停"]'), 'pausing is not offered')
    assert.equal($('.pc-drawer').getAttribute('role'), 'dialog')

    // The local Codex is a row of Settings · Models (apps/client/account), mounted here in a stand-in for that list's row shell.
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
    await act(async () => sourceRoot.render(h(CodexSource, { call, ...shell })))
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

    // AC3: a gallery face and an upload; the upload lands in the partner home and shows on the page.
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
    await until(() => $('.page > .dshp-assistant-avatar')?.dataset.tone === 'gallery', 'the page shows the face')
    const picker = $('.pc-avatar-picker input[type="file"]')
    const file = new dom.window.File([Buffer.from(PNG, 'base64')], 'face.png', { type: 'image/png' })
    Object.defineProperty(picker, 'files', { value: [file], configurable: true })
    await act(async () => picker.dispatchEvent(new dom.window.Event('change', { bubbles: true })))
    await until(() => registry.get(partner.id).avatar.startsWith('upload:'), 'the upload saved')
    assert.deepEqual(fs.readdirSync(join(home, 'avatars')), [registry.get(partner.id).avatar.slice('upload:'.length)])
    await until(() => $('.page > .dshp-assistant-avatar img')?.src.startsWith('data:image/png;base64,'), 'the page shows the upload')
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

    // AC7: the drawer keeps only the work mode and the auxiliary model; the model itself is chosen in the composer.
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
    await until(() => $('.page').dataset.running === 'true', 'the running turn on the page')
    await choose('工作方式', '桩方式')
    await until(() => $('[role="alertdialog"]'), 'the risk notice again')
    assert.match($('[role="alertdialog"]').textContent, /正在进行的这一轮会停止。/)
    await click(byText('[role="alertdialog"] button', '更换'))
    assert.equal(engine.handles[0].interrupts, 1, 'the change stopped the running turn')
    await until(() => registry.session(partner.canonicalSessionId).route.preset === 'hx-mode' && !$('[role="alertdialog"]'), 'the work mode changed')
    assert.notEqual(registry.session(partner.canonicalSessionId).engineSessionId, before.engineSessionId)
    assert.equal(registry.get(partner.id).canonicalSessionId, before.id)

    assert.ok(registry.messages(partner.canonicalSessionId).some(row => row.role === 'agent_switch' && row.engineSessionId !== before.engineSessionId), 'the change is noted in the timeline')

    // AC4: the switches of 能力 and 关联项目 write the profile and workbench.json.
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

    await click($('.pc-drawer-head [aria-label="关闭设置"]'))
    await click($('.page-settings'))

    // D-052: no pause entry; a partner left paused gets a resume row on the home page.
    await until(() => $('.pc-manage'), 'the management area')
    await act(async () => { await rpc('partners/pause', { partnerId: partner.id, paused: true }) })
    await click($('.pc-drawer-head [aria-label="关闭设置"]'))
    await click($('.page-settings'))
    await until(() => byText('.pc-manage button', '恢复'), 'the resume row')
    await click(byText('.pc-manage button', '恢复'))
    await until(() => registry.get(partner.id).status === 'active' && !byText('.pc-manage button', '恢复'), 'resumed')
    await click($('[role="switch"][aria-label="在侧栏隐藏"]'))
    await until(() => registry.get(partner.id).hiddenAt !== null, 'hidden')
    await click($('[role="switch"][aria-label="在侧栏隐藏"]'))
    await click($('[role="switch"][aria-label="置顶"]'))
    await until(() => registry.get(partner.id).pinnedAt !== null && registry.get(partner.id).hiddenAt === null, 'pinned and shown')

    // AC3: deleting says what goes in Cindy's words; Vora can be hidden and shown again, never deleted.
    registry.setHidden(eva.id, false)
    await click(byText('.pc-setting-row button', '删除'))
    await until(() => $('[role="alertdialog"]'), 'the delete confirmation')
    assert.match($('[role="alertdialog"]').textContent, /永久删除伙伴删除 hx-test-界面 后，这位伙伴的资料、性格、记忆、工作区和在 Vora 里的聊天记录将被删除，无法撤销。DSH 原生会话仍保留在官方会话列表。/)
    await click(byText('[role="alertdialog"] button', '永久删除'))
    await until(() => !fs.existsSync(home), 'the partner home removed')
    assert.throws(() => registry.get(partner.id), /不存在/)
    await until(() => $('.page')?.dataset.partner === eva.id && !$('.pc-drawer'), 'the page moves on to Vora')
    await click($('.page-settings'))
    await until(() => $('.pc-manage'), 'Vora\'s management area')
    assert.deepEqual($$('.pc-manage .pc-setting-label > span:first-child').map(element => element.textContent), MANAGE, 'Vora cannot be deleted')
    await click($('[role="switch"][aria-label="在侧栏隐藏"]'))
    await until(() => registry.get(eva.id).hiddenAt !== null, 'Vora hidden')
    await click($('[role="switch"][aria-label="在侧栏隐藏"]'))
    await until(() => registry.get(eva.id).hiddenAt === null, 'Vora shown again')
  } finally {
    await act(async () => root.unmount())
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
