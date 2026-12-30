import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { GALLERY } from '../packages/partners/core/partners/avatar-gallery.js'
import { faceSpeaker } from '../packages/partners/core/partners/face-voices.js'
import { DEFAULT_SOUL } from '../packages/partners/core/partners/home.js'
import { TEMPLATES, fromTemplate } from '../apps/client/partners/templates.mjs'
import { VOICES } from '../apps/client/voice/speakers.mjs'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { PNG, settingsRuntime, settle, until } from './partner-settings-fixture.mjs'

const require = createRequire(import.meta.url)
const PAGES = ['资料', '环境', '能力', '模型', '音色', '记忆', '聊天记录', '高级']

// The dialogs as the client ships them, with the React they run on.
async function bundledDialogs(directory) {
  const outfile = join(directory, 'dialogs.mjs')
  await build({
    absWorkingDir: resolve(import.meta.dirname, '..'), outfile, bundle: true, format: 'esm', platform: 'browser', jsx: 'automatic', logLevel: 'error',
    stdin: { resolveDir: resolve(import.meta.dirname, '../apps/client'), loader: 'js', contents: `
      export { default as React } from 'react'
      export { createRoot } from 'react-dom/client'
      export { UIProvider } from '../../packages/ui/index.jsx'
      export { AvatarCache, PartnerAvatar, createAvatarCache } from '../../packages/partners/ui/avatars.js'
      export { CreatePartner } from './partners/CreatePartner.jsx'
      export { PartnerSettings } from './partners/PartnerSettings.jsx'` },
    loader: { '.css': 'empty', '.webp': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl' },
  })
  return import(pathToFileURL(outfile))
}

// Creating a partner and its settings as the user meets them, and the Codex row of Settings · Model engines that apps/client
// mounts, in jsdom over the partner RPC on a scripted engine. A small page stands in for the conversation page
// (apps/client/conversation/Actions.jsx): it opens the dialogs and takes the same callbacks.
export async function checkSettingsClient() {
  const isolation = createCheckEnvironment('check-partner-settings-client')
  const runtime = await settingsRuntime(join(isolation.dataHome, 'assistant'))
  const { registry, conductor, engine, engines, connectors, rpc, registered } = runtime
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: 'http://127.0.0.1:19431/', pretendToBeVisual: true })
  installDom(dom)
  const events = new Set()
  dom.window.vora = { subscribe: listener => { events.add(listener); return () => events.delete(listener) } }
  const { React, createRoot, UIProvider, AvatarCache, PartnerAvatar, createAvatarCache, CreatePartner, PartnerSettings } = await bundledDialogs(isolation.root)
  const h = React.createElement
  const act = async action => { await action(); await settle(10) }
  const calls = []
  const call = async (endpoint, payload) => {
    calls.push({ endpoint, payload })
    return rpc(endpoint, structuredClone(payload), new AbortController().signal)
  }
  const avatars = createAvatarCache(partnerId => call('partners/avatar', { partnerId }))
  const visited = []
  function Page() {
    const [partnerId, setPartnerId] = React.useState(null)
    const [profile, setProfile] = React.useState(null)
    const [dialog, setDialog] = React.useState(null)
    const [running, setRunning] = React.useState(false)
    React.useEffect(() => partnerId ? conductor.subscribe(partnerId, () => setRunning(conductor.activity(partnerId).running)) : undefined, [partnerId])
    const close = () => setDialog(null)
    return h(AvatarCache.Provider, { value: avatars }, h(UIProvider, null, h('main', { className: 'page', 'data-partner': partnerId ?? undefined, 'data-running': running },
      h('button', { type: 'button', className: 'page-create', onClick: () => setDialog('create') }, '新建伙伴'),
      partnerId ? h('button', { type: 'button', className: 'page-settings', onClick: () => setDialog('manage') }, '伙伴设置') : null,
      profile ? h(PartnerAvatar, { partner: profile }) : null,
      dialog === 'create' ? h(CreatePartner, { call, lang: 'zh', onClose: close, onCreated: partner => { setPartnerId(partner.id); setProfile(partner) } }) : null,
      dialog === 'manage' ? h(PartnerSettings, { key: partnerId, partnerId, call, lang: 'zh', activity: { running, queued: 0 }, onClose: close, onProfile: setProfile, onVisit: page => visited.push(page), onDeleted: () => { close(); setProfile(null); setPartnerId(eva.id) } }) : null)))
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
  const dialogs = () => $$('.vora-dialog[data-state="open"]')
  const button = (text, scope = document) => [...scope.querySelectorAll('button')].find(element => element.textContent.trim() === text)
  const closeSettings = async () => {
    await click($('.partner-settings > header [aria-label="关闭"]'))
    await until(() => !$('.partner-settings'), 'the settings closed')
  }
  const openPage = async label => {
    await click(byText('.partner-settings nav button', label))
    await until(() => byText('.partner-settings nav button', label).getAttribute('aria-pressed') === 'true' && !$('.partner-page [role="status"]'), `the ${label} page`)
  }
  // A question about a step sits over the settings; `answer` presses one of its buttons.
  const asked = async title => {
    await until(() => dialogs().length === 2 && title.test(dialogs()[1].textContent), `the question ${title}`)
    return dialogs()[1]
  }
  const answer = async label => {
    await click(button(label, dialogs()[1]))
    await until(() => dialogs().length === 1, 'the question answered')
  }
  const chooseMode = async option => {
    await key(part('工作方式') ?? $('.model-line [aria-label="工作方式"]'), 'Enter')
    await until(() => $('[role="listbox"]'), 'the ways of working')
    const options = $$('[role="option"]').map(element => element.textContent)
    const target = byText('[role="option"]', new RegExp('^' + option))
    await act(async () => { target.dispatchEvent(new dom.window.PointerEvent('pointermove', { bubbles: true })); target.focus() })
    await key(document.activeElement, 'Enter')
    await until(() => !$('[role="listbox"]') && !$('[data-held]'), 'the options closed, and their control let go')
    return options
  }
  // The controls of a line name what they have chosen: 「模型：X」. `row` tells the work model's line from the quick one's.
  const lineOf = label => byText('.setting-row, .setting-group', new RegExp('^' + label))?.querySelector('.model-line')
  const part = (label, row = '工作模型') => [...(lineOf(row)?.querySelectorAll('button') ?? [])].find(element => element.getAttribute('aria-label')?.startsWith(label + '：'))
  const partOf = (label, row) => part(label, row)?.getAttribute('aria-label').slice(label.length + 1)
  const pickModel = async (row, name) => {
    await click(part('模型', row))
    await until(() => byText('.pc-model-row', new RegExp('^' + name)), 'the models')
    await click(byText('.pc-model-row', new RegExp('^' + name)))
    await until(() => !$('.pc-model-row'), 'the models closed')
  }
  const menu = async (trigger, entry) => {
    await act(async () => trigger.focus())
    await key(trigger, 'Enter')
    await until(() => $('[role="menu"]'), 'the menu')
    const entries = $$('[role="menuitem"]').map(element => element.textContent)
    await click(byText('[role="menuitem"]', entry))
    return entries
  }
  const upload = async () => {
    await click($('[aria-label="更换头像"]'))
    const picker = $('.partner-faces input[type="file"]')
    Object.defineProperty(picker, 'files', { value: [new dom.window.File([Buffer.from(PNG, 'base64')], 'face.png', { type: 'image/png' })], configurable: true })
    await act(async () => picker.dispatchEvent(new dom.window.Event('change', { bubbles: true })))
  }
  const field = label => [...document.querySelectorAll('.project-field')].find(element => element.firstElementChild.firstChild.textContent === label)
  const input = label => field(label).querySelector('input, textarea')
  const switchOf = label => $(`[role="switch"][aria-label="${label}"]`)

  const eva = registry.create({ name: 'Vora', kind: 'default' })
  registry.setHidden(eva.id, true)
  const projects = registered.map(folder => registry.createProject({ name: folder.name, folders: [folder.path] }))
  const linked = partnerId => registry.partnerProjects(partnerId).map(project => project.name)
  const skillOf = app => { const directory = join(isolation.root, app + '-skill'); fs.mkdirSync(directory, { recursive: true }); fs.writeFileSync(join(directory, 'SKILL.md'), `---\nname: ${app}-skill\ndescription: hx ${app} 带来的技能\n---\n正文。\n`); return directory }
  for (const app of ['hx-app-a', 'hx-app-b']) conductor.products.provide(app === 'hx-app-a' ? '应用甲' : '应用乙', { id: app, description: 'hx-说明', tools: [], skills: [skillOf(app)] })
  const root = createRoot(document.getElementById('app'))
  try {
    // Creating: a name is all it needs, everything it could have starts on, and the model is the one new tasks take.
    await act(async () => root.render(h(Page)))
    await click($('.page-create'))
    const value = label => byText('.partner-choices .setting-row', new RegExp('^' + label))?.querySelector('.partner-value')
    await until(() => value('能力')?.disabled === false && $('.model-line'), 'the new partner dialog')
    const create = () => $('.partner-submit')
    assert.ok(document.activeElement === $('.partner-name'), 'typing goes into the name')
    assert.ok(create().disabled, 'nothing to create without a name')
    assert.equal(value('能力').textContent, '2 个应用、3 项技能、2 个连接器')
    assert.equal(partOf('模型', '模型'), '桩模型甲')
    assert.equal(partOf('工作方式', '模型'), '标准模式')
    assert.ok(!part('思考强度', '模型'), 'a model without efforts offers none')
    // A template fills in who the partner is; Esc leaves the templates, not the form.
    await click(button('模板'))
    await until(() => $('.partner-templates'), 'the templates')
    const templates = () => $$('.partner-templates [data-template]')
    assert.equal(templates().length, TEMPLATES.length)
    await key(document.activeElement, 'Escape')
    await until(() => !$('.partner-templates'), 'back at the form')
    assert.equal($('.partner-name').value, '')
    await click(button('模板'))
    await until(() => $('.partner-templates'), 'the templates again')
    await click(byText('.partner-templates .vora-segmented [role="radio"]', '开发'))
    assert.deepEqual(templates().map(row => row.dataset.template), TEMPLATES.filter(row => row.group === 'build').map(row => row.id))
    await act(async () => templates()[0].focus())
    await key(templates()[0], 'ArrowDown')
    assert.equal(templates()[1].getAttribute('aria-checked'), 'true')
    assert.ok(document.activeElement === templates()[1])
    const chosen = fromTemplate(TEMPLATES.find(row => row.id === templates()[1].dataset.template))
    assert.equal($('.partner-template h3').textContent, chosen.name)
    await click($('.partner-templates .partner-submit'))
    await until(() => !$('.partner-templates'), 'the form filled in')
    assert.equal($('.partner-name').value, chosen.name)
    assert.deepEqual([input('岗位').value, input('岗位职责').value], [chosen.jobTitle, chosen.description])
    assert.equal(value('性格').textContent, '已填写')
    await click(value('性格'))
    assert.equal($('[aria-label="性格与说话习惯"]').value, chosen.soul)
    await key(document.activeElement, 'Escape')
    await until(() => value('性格'), 'back at the form')
    // The voice goes with the avatar until one is chosen; then another template leaves it.
    const voiceOf = avatar => VOICES.find(row => row.id === faceSpeaker(avatar)).name.zh
    assert.equal(value('音色').textContent, voiceOf(chosen.avatar))
    const useTemplate = async id => {
      await click(button('模板'))
      await until(() => $('.partner-templates'), 'the templates')
      await click($(`.partner-templates [data-template="${id}"]`))
      await click($('.partner-templates .partner-submit'))
      await until(() => !$('.partner-templates'), 'the form filled in')
    }
    await useTemplate('theo')
    assert.equal(value('音色').textContent, '低沉男声')
    await click(value('音色'))
    await click($('[aria-label="使用 清亮女声"]'))
    await key(document.activeElement, 'Escape')
    await until(() => value('音色'), 'back at the form')
    await useTemplate(chosen.avatar.slice('gallery:'.length))
    assert.equal(value('音色').textContent, '清亮女声', 'the user’s own choice stays')
    // A held name is refused on the name, and what was filled in stays.
    await type(input('岗位职责'), 'hx-新建时写的职责')
    for (const name of [' vora', 'ＶＯＲＡ']) {
      await type($('.partner-name'), name)
      await click(create())
      await until(() => $('.partner-who [role="alert"]'), `the refusal of ${name}`)
      assert.match($('.partner-who [role="alert"]').textContent, /已有同名伙伴/)
      assert.equal($('.partner-name').getAttribute('aria-invalid'), 'true')
    }
    assert.equal(registry.list({ includeHidden: true }).length, 1, 'nothing was created')
    await type($('.partner-name'), 'hx-test-界面')
    assert.ok(!$('.partner-who [role="alert"]'), 'typing takes the refusal away')
    // Projects are linked as chips; an App switched off takes its skill along.
    assert.deepEqual((await menu(button('关联项目'), 'hx-项目甲')).toSorted(), ['hx-项目乙', 'hx-项目甲', '新建项目…'].toSorted())
    assert.equal($('.link-chip').textContent, 'hx-项目甲')
    await click(value('能力'))
    await click(switchOf('应用乙'))
    await click(byText('[role="radio"]', '技能'))
    assert.deepEqual($$('.partner-capabilities [role="switch"]').map(element => element.getAttribute('aria-label')).sort(), ['hx-app-a-skill', 'hx-shared-skill'])
    await click(switchOf('hx-shared-skill'))
    await click(byText('[role="radio"]', '连接器'))
    assert.deepEqual($$('.partner-capabilities [role="switch"]').map(element => element.getAttribute('aria-label')), ['Vora', 'hx-连接器'], 'a connector that is not usable now can still be switched')
    assert.match(byText('.partner-capabilities .setting-item', /^Vora/).textContent, /未登录/)
    assert.ok(!button('管理连接器'), 'leaving for the settings would lose what was filled in')
    await click(switchOf('hx-连接器'))
    // Esc leaves the capabilities, not the dialog.
    await key(document.activeElement, 'Escape')
    await until(() => $('.partner-value'), 'back at the form')
    assert.equal(value('能力').textContent, '1 个应用、1 项技能、1 个连接器')
    await pickModel('模型', '桩模型乙')
    await until(() => partOf('思考强度', '模型') === '低', 'the efforts of the chosen model, on its default')
    await click(part('思考强度', '模型'))
    await until(() => $('.pc-effort input[type="range"]'), 'the slider')
    await key($('.pc-effort input[type="range"]'), 'ArrowRight')
    await until(() => partOf('思考强度', '模型') === '高', 'the higher effort')
    await settle(500)
    await key($('.pc-effort input[type="range"]'), 'Escape')
    await until(() => !$('.pc-effort'), 'the slider closed')
    assert.ok($('.partner-create'), 'Esc took the slider alone')
    // A new project is asked of the shell, which hands it back once it exists.
    const asking = new Promise(done => window.addEventListener('vora:create-project', event => done(event.detail), { once: true }))
    await menu(button('关联项目'), '新建项目…')
    const made = registry.createProject({ name: 'hx-新项目', folders: [registered[1].path] })
    const link = await asking
    await act(async () => { window.dispatchEvent(new window.Event('vora:roster-change')); link(made) })
    await until(() => $$('.link-chip').length === 2, 'the new project linked')
    await key($('.partner-name'), 'Enter')
    assert.ok($('.partner-create'), 'Enter alone creates nothing')
    await act(async () => $('.partner-name').dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true, cancelable: true })))
    await until(() => $('.page[data-partner]') && !$('.partner-create'), 'the new partner on the page')
    const partner = registry.list().find(row => row.name === 'hx-test-界面')
    assert.equal(registry.capabilities(partner.id).speaker, 'vivian')
    const home = registry.home(partner.id).root
    assert.equal($('.page').dataset.partner, partner.id)
    assert.match(partner.avatar, /^gallery:[a-z-]+$/, 'a face is chosen for it')
    assert.deepEqual([partner.jobTitle, partner.description], [chosen.jobTitle, 'hx-新建时写的职责'])
    assert.equal(partner.version, 1, 'creating is one profile version')
    assert.equal(partner.avatar, chosen.avatar)
    assert.equal(registry.home(partner.id).readSoul(), chosen.soul, 'the personality of the template is its SOUL.md')
    assert.deepEqual(linked(partner.id).sort(), ['hx-新项目', 'hx-项目甲'])
    const created = registry.capabilities(partner.id)
    assert.deepEqual([created.apps.disabled, created.skills.disabled, created.connectors.disabled], [['hx-app-b'], ['hx-shared-skill'], ['hx-notion']])
    assert.deepEqual(calls.findLast(row => row.endpoint === 'partners/create').payload.model, { engine: 'hx-scripted', provider: 'hx-source', model: 'hx-model-b', reasoningEffort: 'high', preset: 'standard' })
    assert.equal(created.quick.enabled, true, 'it answers right away from the start')

    await click($('.page-settings'))
    await until(() => $('.partner-name'), 'the settings')
    assert.deepEqual($$('.partner-settings nav button').map(element => element.textContent), PAGES)

    // The local Codex as Settings · Model engines follows it (apps/client/setup/store.mjs), over the real partner RPC.
    const [{ createSetup }, { rowOf }, { accountText }] = await Promise.all([import('../apps/client/setup/store.mjs'), import('../apps/client/setup/engines.mjs'), import('../packages/partners/ui/codex-source.js')])
    const reported = []
    const setup = createSetup({ accountText, account: { subscribe: () => () => {}, getSnapshot: () => ({ status: 'signed-out', catalog: { entries: [] }, attempt: null }), refresh() {}, modelsChanged() {} },
      request: (operation, payload) => /^partners\/engines(?:\/codex\/|$)/u.test(operation) ? call(operation, payload) : Promise.reject(Error(operation)) })
    setup.tell(kind => reported.push(kind))
    const leave = setup.watch()
    const codex = () => setup.getSnapshot().engines.chatgpt
    const shown = () => codex() && rowOf('chatgpt', setup.getSnapshot(), 'zh')
    const focus = () => act(async () => dom.window.dispatchEvent(new dom.window.Event('focus')))
    await until(() => shown()?.status[0] === '已连接', 'the Codex row')
    assert.equal(shown().sub, 'ChatGPT Plus，hx@example.invalid')
    // The user's own Codex setup: left out until switched on.
    assert.equal(codex().ownConfig, false)
    await act(() => setup.change('chatgpt', 'own-config', { enabled: true }))
    assert.deepEqual([codex().ownConfig, engines.codex.ownConfig], [true, true])
    await act(() => setup.change('chatgpt', 'own-config', { enabled: false }))
    assert.equal(codex().ownConfig, false, 'left out again')
    // Disconnecting is undone by 恢复使用 and never touches Codex's own sign-in.
    await act(() => setup.change('chatgpt', 'disconnect'))
    assert.deepEqual([shown().status[0], shown().action.label, engines.codex.state], ['已断开', '恢复使用', 'disconnected'])
    await act(() => setup.run('chatgpt', shown().action.task))
    await until(() => shown().status[0] === '已连接', 'Codex restored')
    // Signed out: the desktop app opens; without one, the login command is copied.
    engines.codex = { ...engines.codex, state: 'signed-out', account: null }
    await focus()
    await until(() => shown().status[0] === '要登录', 'the signed-out row')
    assert.equal(shown().action.label, '打开 ChatGPT')
    await act(() => setup.run('chatgpt', shown().action.task))
    await until(() => engines.opened === 1, 'the desktop app opened')
    let copied = null
    Object.defineProperty(dom.window.navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied = text } } })
    engines.codex = { ...engines.codex, program: { ...engines.codex.program, app: null, loginCommand: '/usr/local/bin/codex login' } }
    await focus()
    await until(() => shown().action.label === '复制登录命令', 'the CLI sign-in')
    await act(() => setup.run('chatgpt', shown().action.task))
    assert.deepEqual([copied, reported], ['/usr/local/bin/codex login', ['copied']])
    engines.codex = { state: 'missing', program: null, account: null, partners: [] }
    await focus()
    await until(() => shown().action.label === '下载 ChatGPT', 'Codex missing')
    leave()
    engines.codex = { state: 'connected', program: { path: '/usr/local/bin/codex', app: null, loginCommand: '/usr/local/bin/codex login' }, account: { type: 'chatgpt', email: 'hx@example.invalid', plan: 'plus' }, partners: [] }

    // The portrait: every control without visible text names itself, arrow keys only look, and choosing saves.
    await click($('[aria-label="更换头像"]'))
    await until(() => $('.partner-faces'), 'the gallery')
    const faces = $$('.partner-faces [role="radio"]')
    assert.equal(faces.length, GALLERY.length, 'only Vora has a portrait of its own to go back to')
    for (const element of [...faces, ...$$('.partner-settings button')].filter(element => !element.textContent.trim())) {
      assert.ok(element.getAttribute('aria-label'), 'a control without visible text has an accessible name')
    }
    const browsed = registry.get(partner.id)
    await act(async () => faces[0].focus())
    await key(faces[0], 'ArrowRight')
    await settle(20)
    assert.ok(document.activeElement === faces[1], 'the arrow key moves to the next face')
    await until(() => $$('[role="tooltip"]').some(tip => tip.textContent === faces[1].getAttribute('aria-label')), 'the name of the face the arrow key reached')
    assert.equal(registry.get(partner.id).version, browsed.version, 'browsing by arrow key saves nothing')
    await click(faces.find(face => face.getAttribute('aria-checked') === 'false'))
    await until(() => registry.get(partner.id).avatar !== browsed.avatar && !$('.partner-faces'), 'the gallery face saved')
    await upload()
    await until(() => registry.get(partner.id).avatar.startsWith('upload:'), 'the upload saved')
    assert.deepEqual(fs.readdirSync(join(home, 'avatars')), [registry.get(partner.id).avatar.slice('upload:'.length)])
    await until(() => $('.page > .dshp-assistant-avatar img')?.src.startsWith('data:image/png;base64,'), 'the page shows the upload')
    // A refused name stays with the reason, an empty one goes back.
    const nameField = () => $('.partner-name')
    await type(nameField(), 'vora')
    await blur(nameField())
    await until(() => $('.partner-who [role="alert"]'), 'the rename refusal')
    assert.equal(nameField().value, 'vora')
    await type(nameField(), ' ')
    await blur(nameField())
    assert.equal(nameField().value, 'hx-test-界面')
    // Text is saved on leaving the field, one version each, and with it when the page or the dialog goes away.
    const typed = registry.get(partner.id).version
    await type(input('岗位职责'), 'hx-停顿')
    assert.equal(registry.get(partner.id).version, typed, 'nothing is saved while typing')
    await blur(input('岗位职责'))
    await until(() => registry.get(partner.id).description === 'hx-停顿', 'the description saved')
    assert.equal(registry.get(partner.id).version, typed + 1, 'one save is one version')
    await type(input('岗位'), 'hx-测试工程师')
    await key(input('岗位'), 'Enter')
    await until(() => registry.get(partner.id).jobTitle === 'hx-测试工程师', 'the job title saved on Enter')
    await type(input('岗位职责'), 'hx-界面里写的职责')
    await openPage('环境')
    await until(() => registry.get(partner.id).description === 'hx-界面里写的职责', 'the description saved on leaving the page')
    await openPage('资料')
    // The personality of its template can be edited; clearing it leaves the packaged text, which is the model's and shows as empty.
    assert.equal(input('性格与说话习惯').value, chosen.soul)
    await type(input('性格与说话习惯'), 'hx-界面里改的性格：先听再说。')
    await closeSettings()
    await until(() => fs.readFileSync(join(home, 'SOUL.md'), 'utf8') === 'hx-界面里改的性格：先听再说。', 'SOUL.md written on closing')
    assert.ok(conductor.prompt(partner.id).persona.includes('hx-界面里改的性格：先听再说。'))
    await click($('.page-settings'))
    await until(() => field('性格与说话习惯') && input('性格与说话习惯').value, 'the saved text')
    await type(input('性格与说话习惯'), '')
    await blur(input('性格与说话习惯'))
    await until(() => fs.readFileSync(join(home, 'SOUL.md'), 'utf8') === DEFAULT_SOUL, 'the packaged text back')
    assert.equal(input('性格与说话习惯').value, '')
    // An edit made elsewhere meanwhile is not overwritten: the newest shows, and saving again goes through.
    await act(async () => { registry.update(partner.id, { soul: 'hx-别处改的性格' }) })
    await type(input('岗位职责'), 'hx-撞上了')
    await blur(input('岗位职责'))
    await until(() => field('岗位职责').querySelector('[role="alert"]'), 'the conflict')
    assert.equal(input('性格与说话习惯').value, 'hx-别处改的性格')
    assert.equal(input('岗位职责').value, 'hx-撞上了')
    await blur(input('岗位职责'))
    await act(async () => { input('岗位职责').focus() })
    await blur(input('岗位职责'))
    await until(() => registry.get(partner.id).description === 'hx-撞上了' && !field('岗位职责').querySelector('[role="alert"]'), 'saved the second time')

    // Projects: linking and removing one, with its folders in the details.
    await openPage('环境')
    await until(() => $$('.partner-page .setting-item').length === 2, 'the linked projects')
    await click(byText('.setting-item-head', /hx-项目甲/))
    assert.equal($('.partner-path').textContent, registered[0].path)
    await menu(button('关联项目'), 'hx-项目乙')
    await until(() => linked(partner.id).includes('hx-项目乙') && $$('.partner-page .setting-item').length === 3, 'the project linked')
    await click(button('移除', byText('.setting-item', /hx-项目甲/)))
    await until(() => !linked(partner.id).includes('hx-项目甲') && $$('.partner-page .setting-item').length === 2, 'the project removed')

    // Capabilities: an App brings its skills back, all of a kind go at once, and only its own skill can be deleted.
    registry.home(partner.id).ownSkills.save({ name: 'hx-own-skill', description: 'hx-它自己学会的做法', content: '先列清单。' })
    await openPage('能力')
    await until(() => switchOf('应用乙')?.getAttribute('aria-checked') === 'false', 'the switched-off App')
    await click(switchOf('应用乙'))
    await until(() => !registry.capabilities(partner.id).apps?.disabled?.length, 'the App back on')
    await click(byText('[role="radio"]', '技能'))
    await until(() => switchOf('hx-app-b-skill') && switchOf('hx-own-skill'), 'its skill back and its own')
    await click(switchOf('hx-shared-skill'))
    await until(() => !registry.capabilities(partner.id).skills?.disabled?.length, 'the shared skill on')
    const batch = registry.get(partner.id).version
    await click(button('全部关闭'))
    await until(() => registry.capabilities(partner.id).skills?.disabled?.length === 4, 'every skill off')
    assert.equal(registry.get(partner.id).version, batch + 1, 'switching all is one version')
    await click(button('全部开启'))
    assert.ok(!byText('.setting-item', /^hx-shared-skill/).querySelector('[aria-expanded]'), 'a shared skill offers no deletion')
    await click(byText('.setting-item-head', /^hx-own-skill/))
    await click(button('删除', byText('.setting-item', /^hx-own-skill/)))
    await asked(/删除技能「hx-own-skill」/)
    await answer('删除')
    await until(() => !switchOf('hx-own-skill') && !fs.existsSync(join(home, 'skills/hx-own-skill')), 'its own skill deleted')

    // Connectors: the switch reaches the partner alone, a new one shows up while the page is open, and managing them leaves for the settings.
    await click(byText('[role="radio"]', '连接器'))
    await until(() => switchOf('hx-连接器')?.getAttribute('aria-checked') === 'false', 'the connector switched off when it was created')
    await click(switchOf('hx-连接器'))
    await until(() => !registry.capabilities(partner.id).connectors?.disabled?.length, 'the connector back on')
    connectors.set([...connectors.rows, { id: 'hx-later', name: 'hx-后来的', kind: 'local', builtin: false, status: 'on', count: 1 }])
    await act(async () => { for (const listener of events) listener({ type: 'connectors.changed' }) })
    await until(() => switchOf('hx-后来的')?.getAttribute('aria-checked') === 'true', 'a connector added later is on')
    await click(button('全部关闭'))
    await until(() => registry.capabilities(partner.id).connectors?.disabled?.length === 3, 'every connector off')
    await click(button('管理连接器'))
    await until(() => !$('.partner-settings'), 'the settings closed for the connectors page')
    assert.deepEqual(visited, ['connectors'])
    visited.length = 0
    await click($('.page-settings'))
    await until(() => $('.partner-settings'), 'the settings again')

    // The model page: quick replies and their model in place, and a new way of working only after the notice.
    await openPage('模型')
    await until(() => lineOf('快速模型') && partOf('模型', '快速模型') === '桩模型甲', 'the quick model')
    assert.equal($('[role="switch"][aria-label="快速模型"]').getAttribute('aria-checked'), 'true', 'on from the start')
    await pickModel('快速模型', '桩模型乙')
    await until(() => registry.capabilities(partner.id).quick.route?.reasoningEffort === 'low' && partOf('模型', '快速模型') === '桩模型乙', 'the stored quick model on its low effort')
    await click($('[role="switch"][aria-label="快速模型"]'))
    await until(() => registry.capabilities(partner.id).quick.enabled === false, 'quick replies off')
    await pickModel('工作模型', '桩模型甲')
    await until(() => registry.session(partner.canonicalSessionId).route.model === 'hx-model-a' && !part('思考强度') && part('思考强度', '快速模型'), 'the model changed')
    await conductor.send(partner.id, { text: 'hx-先聊一轮', clientId: 'hx-ui-1' })
    await until(() => engine.handles.length === 1 && engine.handles[0].sent.length === 1, 'a native session')
    engine.handles[0].finish()
    await until(() => $('.page').dataset.running === 'false', 'the turn over')
    const before = registry.session(partner.canonicalSessionId)
    await chooseMode('桩方式')
    assert.match((await asked(/换成「桩方式」/)).textContent, /新开一段底层会话.*只带上最近几轮原话.*工具调用的细节不会带过去/)
    assert.doesNotMatch(dialogs()[1].textContent, /这一轮会停止/, 'an idle partner has no turn to stop')
    await answer('取消')
    const cancelled = registry.session(partner.canonicalSessionId)
    assert.deepEqual([cancelled.route, cancelled.engineSessionId], [before.route, before.engineSessionId], 'cancelling keeps the route and the native session')
    await conductor.send(partner.id, { text: 'hx-换方式时在跑', clientId: 'hx-ui-1b' })
    await until(() => $('.page').dataset.running === 'true', 'the running turn on the page')
    await chooseMode('桩方式')
    assert.match((await asked(/换成「桩方式」/)).textContent, /正在进行的这一轮会停止。/)
    await answer('更换')
    assert.equal(engine.handles[0].interrupts, 1, 'the change stopped the running turn')
    const after = registry.session(partner.canonicalSessionId)
    assert.equal(after.route.preset, 'hx-mode')
    assert.notEqual(after.engineSessionId, before.engineSessionId)
    assert.ok(registry.messages(partner.canonicalSessionId).some(row => row.role === 'agent_switch' && row.engineSessionId !== before.engineSessionId), 'the change is noted in the timeline')

    // Memory: the switch, search, and one entry edited and deleted.
    registry.memory(partner.id).write({ type: 'user', name: 'tea', title: 'hx-喜欢茶', body: '用户喜欢喝茶。' })
    registry.memory(partner.id).write({ type: 'project', name: 'trip', title: 'hx-旅行计划', body: '下个月去成都。' })
    await openPage('记忆')
    await until(() => $$('.partner-page .setting-item').length === 2, 'the memory list')
    await type($('[aria-label="搜索记忆"]'), '成都')
    assert.deepEqual($$('.partner-page .setting-item').map(element => /hx-旅行计划/.test(element.textContent)), [true])
    await type($('[aria-label="搜索记忆"]'), '')
    await click(byText('.setting-item-head', /hx-喜欢茶/))
    // The title and the text right after each other: the second names the entry the first one left.
    await type(input('标题'), 'hx-喜欢龙井')
    await act(async () => input('内容').focus())
    await type(input('内容'), '用户喜欢喝龙井。')
    await blur(input('内容'))
    await until(() => { const text = fs.readFileSync(join(home, 'memories/user_tea.md'), 'utf8'); return text.includes('用户喜欢喝龙井。') && text.includes('hx-喜欢龙井') }, 'the entry edited')
    await click(button('删除', byText('.setting-item', /hx-喜欢龙井/)))
    assert.match((await asked(/删除这条记忆/)).textContent, /hx-test-界面之后不会再参考「hx-喜欢龙井」/)
    await answer('删除')
    await until(() => $$('.partner-page .setting-item').length === 1, 'one entry deleted')
    assert.deepEqual(registry.memory(partner.id).list().map(entry => entry.filename), ['project_trip.md'])
    await click(switchOf('开启记忆'))
    await until(() => $('.partner-page').textContent.includes('已关闭，不会读取或保存记忆') && registry.capabilities(partner.id).memory?.enabled === false, 'memory switched off')
    assert.ok(!conductor.prompt(partner.id).memory.includes('<memory-index>'), 'the index stays out of the prompt')
    await click(switchOf('开启记忆'))
    await until(() => registry.capabilities(partner.id).memory?.enabled === true, 'memory back on')

    await openPage('聊天记录')
    await type($('[aria-label="搜索和它聊过的内容"]'), 'hx-先聊')
    await click(button('搜索'))
    await until(() => byText('.partner-hit p', 'hx-先聊一轮'), 'the history hit')

    // Management: a paused partner can be resumed, none can be paused here.
    await openPage('高级')
    await until(() => $('.partner-page').textContent.includes(home), 'the partner folder')
    assert.ok(!button('恢复'), 'pausing is not offered')
    await closeSettings()
    await act(async () => { await rpc('partners/pause', { partnerId: partner.id, paused: true }) })
    await click($('.page-settings'))
    await openPage('高级')
    await until(() => button('恢复'), 'the resume row')
    await click(button('恢复'))
    await until(() => registry.get(partner.id).status === 'active' && !button('恢复'), 'resumed')
    await click(switchOf('在侧栏隐藏'))
    await until(() => registry.get(partner.id).hiddenAt !== null && switchOf('在侧栏隐藏').getAttribute('aria-checked') === 'true', 'hidden')
    await click(switchOf('在侧栏隐藏'))
    await click(switchOf('置顶'))
    await until(() => registry.get(partner.id).pinnedAt !== null && registry.get(partner.id).hiddenAt === null, 'pinned and shown')
    registry.setHidden(eva.id, false)
    await click(button('删除'))
    assert.match((await asked(/删除「hx-test-界面」/)).textContent, /无法恢复。关联的项目不受影响。/)
    await click(button('删除', dialogs()[1]))
    await until(() => !fs.existsSync(home), 'the partner home removed')
    assert.throws(() => registry.get(partner.id), /不存在/)
    assert.equal(registry.projects().length, projects.length + 1, 'its projects stay')
    await until(() => $('.page')?.dataset.partner === eva.id && !$('.partner-settings'), 'the page moves on to Vora')

    // Vora can go back to its own portrait and be hidden, never deleted.
    await click($('.page-settings'))
    await until(() => $('.partner-name'), 'the settings of Vora')
    await click($('[aria-label="更换头像"]'))
    assert.equal($$('.partner-faces [role="radio"]').length, GALLERY.length + 1)
    await openPage('高级')
    assert.ok(!button('删除'), 'Vora cannot be deleted')
    await click(switchOf('在侧栏隐藏'))
    await until(() => registry.get(eva.id).hiddenAt !== null, 'Vora hidden')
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
