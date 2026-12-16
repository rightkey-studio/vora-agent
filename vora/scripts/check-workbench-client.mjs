import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { JSDOM } from 'jsdom'
import { assistantAppsFixture } from './assistant-apps-fixture.mjs'
import { createRpcHandler } from '../packages/dsh-workbench/dsh/rpc.js'
import { WORKBENCH_CSS } from '../packages/dsh-workbench/dsh/ui/styles.js'
import { createWorkbenchFixture, LONG_TITLE } from './workbench-fixture.mjs'

// Runs the generated client.js through the real ModuleLoader factory (KB-112)
// against the real RPC and domain on an in-memory database, and tries to break
// it: failures, late and external writes, deletions, keyboard layers.
const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: 'http://127.0.0.1:3092/', pretendToBeVisual: true })
const browserGlobals = ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'Element', 'Node', 'NodeFilter', 'DocumentFragment', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'PointerEvent', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'localStorage', 'DOMRect', 'Storage', ...Object.getOwnPropertyNames(dom.window).filter((key) => /^(HTML.*Element|SVG.*Element)$/.test(key))]
for (const key of browserGlobals) Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window)
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window)
const resizeCallbacks = new Set()
globalThis.ResizeObserver = class { constructor(callback) { this.callback = callback } observe() { resizeCallbacks.add(this.callback) } unobserve() {} disconnect() { resizeCallbacks.delete(this.callback) } }
dom.window.ResizeObserver = globalThis.ResizeObserver
let surfaceWidth = 1280
const rect = (width) => ({ x: 0, y: 0, top: 0, left: 0, right: width, bottom: 900, width, height: 900, toJSON() {} })
HTMLElement.prototype.getBoundingClientRect = function () { return this.classList?.contains('dshp-workbench') ? rect(surfaceWidth) : rect(0) }
HTMLElement.prototype.scrollIntoView = function () {}
HTMLElement.prototype.hasPointerCapture = () => false
HTMLElement.prototype.setPointerCapture = function () {}
HTMLElement.prototype.releasePointerCapture = function () {}

const require = createRequire(import.meta.url)
const React = require('react')
const { createRoot } = require('react-dom/client')
const { act } = React
const consoleErrors = []
const originalError = console.error
console.error = (...args) => {
  const text = args.map(String).join(' ')
  // Watch ticks land between act() scopes by design; everything else counts.
  if (!/not wrapped in act/.test(text)) consoleErrors.push(text)
}

const fixture = await createWorkbenchFixture()
const { workbench, items: seeded, actors } = fixture
let handle = createRpcHandler(fixture.rpc)
const calls = []
const faults = new Map()
const gates = new Map()
function gate(endpoint) {
  let release
  const promise = new Promise((resolve) => { release = resolve })
  gates.set(endpoint, promise)
  return () => { gates.delete(endpoint); release() }
}
const rpc = {
  async call(channel, endpoint, payload, signal) {
    assert.equal(channel, '/dsh-organizer')
    calls.push({ endpoint, payload })
    if (gates.has(endpoint)) await gates.get(endpoint)
    const fault = faults.get(endpoint)
    if (fault !== undefined) {
      if (fault.once) faults.delete(endpoint)
      return { ok: false, error: { code: 'bad-request', message: fault.message, details: { domainCode: fault.code ?? 'unavailable', issues: [] } } }
    }
    return handle(endpoint, payload, signal)
  },
}

const assistantApps = await assistantAppsFixture(window)
// Scripted focus is recorded so a test can read whether focus came back with a ring (KB-198).
// Focusing the element that already has focus changes nothing in a browser, so it is not recorded.
const focusCalls = []
const nativeFocus = window.HTMLElement.prototype.focus
window.HTMLElement.prototype.focus = function (options) {
  if (this !== document.activeElement) focusCalls.push({ element: this, options })
  return nativeFocus.call(this, options)
}
const focusVisibleOf = (element) => focusCalls.findLast((entry) => entry.element === element)?.options?.focusVisible

let registration
window.__ModuleLoader__ = { load(value) { registration = value } }
const context = { console, document, window, AbortController, AbortSignal, crypto, Intl, URL, Blob, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, ResizeObserver, requestAnimationFrame, cancelAnimationFrame, performance, TextEncoder, TextDecoder }
for (const key of browserGlobals) context[key] = globalThis[key]
runInNewContext(await readFile(new URL('../packages/dsh-workbench/dsh/client.js', import.meta.url), 'utf8'), context)
assert.equal(registration.id, '@dsh-plugins/dsh-workbench')
const client = registration.factory(require)

const root = createRoot(document.getElementById('app'))
const cleanups = []
let app
const hostEscapes = []
window.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !event.defaultPrevented) hostEscapes.push(event) })
await act(async () => client.apply({ inject(names, run) {
  assert.deepEqual([...names], ['assistantApps', 'connection'])
  run({
    connection: { rpc },
    assistantApps: { ...assistantApps, register(descriptor) { app = descriptor; return () => { app = null } } },
    effect(fn) { const cleanup = fn(); if (typeof cleanup === 'function') cleanups.push(cleanup) },
  })
} }))
assert.equal(app.id, 'dsh-workbench')
assert.equal(app.label, '工作台')
assert.equal(app.companionConversation, true)
assert.ok(document.querySelector('style[data-plugin-css="@dsh-plugins/dsh-workbench/client.css"]'))

const h = React.createElement
const tick = () => new Promise((resolve) => setTimeout(resolve, 0))
async function settle(rounds = 6) { for (let index = 0; index < rounds; index++) await act(async () => { await tick(); await tick() }) }
async function mount() {
  await act(async () => root.render(h('section', { 'data-assistant-app-active': 'true', key: Math.random() }, h(app.component, { active: true }))))
  await settle()
}
const all = (selector, scope = document) => [...scope.querySelectorAll(selector)]
// Element boundaries count as spaces, as a reader would see separate pieces.
function text(node) {
  const parts = []
  const walk = (parent) => {
    for (const child of parent.childNodes) {
      if (child.nodeType === 3) parts.push(child.nodeValue)
      else { parts.push(' '); walk(child); parts.push(' ') }
    }
  }
  walk(node)
  return parts.join('').replace(/\s+/g, ' ').trim()
}
function find(selector, match, scope = document) {
  const node = all(selector, scope).find((entry) => match === undefined || (match instanceof RegExp ? match.test(text(entry)) : text(entry) === match))
  assert.ok(node, `missing ${selector} ${match ?? ''}`)
  return node
}
const byLabel = (label) => find(`[aria-label="${label}"]`)
const main = () => document.querySelector('main.dshp-workbench')
// click() is a keyboard activation (detail 0); a pointer click presses first and counts the presses.
async function click(node) { await act(async () => { node.click() }); await settle() }
// Radix menus and selects open on the press itself.
async function pointerPress(node) {
  await act(async () => { node.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' })) })
  await settle()
}
async function pointerClick(node) {
  await act(async () => {
    node.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' }))
    node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
  })
  await settle()
}
async function key(node, name, init = {}) {
  let event
  await act(async () => {
    event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init })
    node.dispatchEvent(event)
  })
  await settle()
  return event
}
async function tab(label) {
  const trigger = find('[role="tab"]', label)
  await act(async () => { trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })) })
  await settle()
}
async function openMenu(trigger) { await key(trigger, 'Enter'); return find('[role="menu"]') }
async function poke() {
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  await settle(10)
}
// A write made elsewhere that this screen has not polled yet. The app polls `changes/version` every second, so
// the poll is held (after in-flight refreshes settle) until the stale write has been tried; otherwise a poll that
// lands between the two loads the latest version and the write is no longer stale.
async function unseenElsewhere(write, run) {
  const release = gate('changes/version')
  await settle()
  try { write(); await run() } finally { release(); await settle() }
}
const rowTitles = (scope = document) => all('.wb-row-title-text', scope).map(text)
const listPanel = () => find('.wb-list-panel')
const detail = () => document.querySelector('.wb-detail')
// Compared as a boolean: inspecting a jsdom node for the failure message walks the whole document.
const noNativeSelect = () => assert.equal(document.querySelector('select') === null, true, 'no native <select> is ever rendered')
const item = (ref) => workbench.getItem({ itemId: ref }).item

try {
  // --- shell, activation focus and the motto lifecycle -----------------------
  const releaseMotto = gate('motto/get')
  await mount()
  assert.deepEqual(all('[role="tab"]').map(text), ['今天', '空间', '回顾'])
  assert.equal(find('[role="tab"][aria-selected="true"]').textContent, '今天')
  assert.equal(find('[role="tablist"]').getAttribute('aria-label'), '工作台视图')
  assert.equal(document.querySelector('.wb-switcher'), null, 'the space switcher belongs to the space page only')
  assert.ok(!all('button').some((node) => text(node).includes('搜索') || node.getAttribute('aria-label')?.includes('搜索')), 'search is not built')
  assert.ok(byLabel('自定义'), 'the top bar opens customization')
  const surface = document.querySelector('[data-assistant-app-active="true"]')
  const activation = surface.querySelector('[data-app-autofocus],input,textarea,select,button,[tabindex]:not([tabindex="-1"])')
  await act(async () => activation.focus())
  assert.equal(document.activeElement, main(), 'the host activation selector lands on the outer main')
  assert.equal(main().getAttribute('tabindex'), '-1')
  assert.equal(main().getAttribute('data-dshp-ui-effect'), 'glass')
  assert.equal(document.querySelector('.wb-motto'), null, 'no motto placeholder while it is loading')
  const day = workbench.workDate()
  const [, month, date] = day.split('-').map(Number)
  assert.match(text(find('.wb-day-title')), new RegExp(`^${month}月${date}日 周[一二三四五六日]$`))
  assert.ok(!text(find('.wb-day')).includes('工作日'))
  releaseMotto()
  await settle()
  assert.equal(text(find('.wb-motto')), '一件一件来，今天也算数。')
  assert.ok(find('.wb-motto .wb-motto-dash'), 'the accent dash leads the motto')

  // --- today: list, cycle line and attention chips ----------------------------
  const today = workbench.today()
  const cycle = workbench.getCycle()
  const expectedToday = new Set([...today.planned, ...today.overdue].map((entry) => entry.title))
  assert.deepEqual(new Set(rowTitles(listPanel())), expectedToday, 'the today list is planned plus overdue')
  const achieved = cycle.items.filter((entry) => ['done', 'fixed'].includes(entry.resolutionId)).length
  const cycleLine = find('.wb-cycle-line')
  assert.match(text(cycleLine), new RegExp(`^第 ${cycle.cycle.number} 期 完成 ${achieved}/${cycle.items.length} (剩 \\d+ 天|最后一天)$`))
  const closedToday = [...expectedToday].filter((title) => [...today.planned, ...today.overdue].find((entry) => entry.title === title).status === 'done').length
  assert.equal(text(find('.wb-list-head .wb-secondary')), `${closedToday} / ${expectedToday.size}`)
  assert.equal(find('.wb-list-head [role="progressbar"]').getAttribute('aria-valuenow'), String(closedToday), 'the meter is labelled by its visible count')
  const reviewChip = find('.wb-chip', `等你验收 ${today.awaitingReview.length}`)
  const staleChip = find('.wb-chip', `停滞超过 ${today.staleDays} 天 ${today.stale.length}`)
  assert.equal(reviewChip.getAttribute('aria-pressed'), 'false')
  await click(reviewChip)
  assert.equal(reviewChip.getAttribute('aria-pressed'), 'true')
  assert.equal(text(find('.wb-list-head .wb-panel-title')), '等你验收')
  assert.deepEqual(new Set(rowTitles(listPanel())), new Set(today.awaitingReview.map((entry) => entry.title)))
  await click(staleChip)
  assert.equal(reviewChip.getAttribute('aria-pressed'), 'false')
  assert.deepEqual(new Set(rowTitles(listPanel())), new Set(today.stale.map((entry) => entry.title)))
  assert.ok(all('.wb-row-meta', listPanel()).every((node) => /^停滞 \d+ 天$/.test(text(node))))
  await click(staleChip)
  assert.equal(text(find('.wb-list-head .wb-panel-title')), '今天')
  const longRow = find('.wb-row', new RegExp(LONG_TITLE.slice(0, 12)), listPanel())
  assert.equal(text(longRow.querySelector('.wb-row-title-text')), LONG_TITLE, 'long titles are truncated by CSS, never in the text')
  for (const rule of ['.wb-row-title-text{flex:1;min-width:0;overflow:hidden;font-size:14px;font-weight:500;text-overflow:ellipsis;white-space:nowrap}', '.wb-detail-title{margin:0;font-size:20px;font-weight:600;line-height:1.35;overflow-wrap:anywhere}', '.wb-pill-value{min-width:0;max-width:200px;overflow:hidden']) {
    assert.ok(WORKBENCH_CSS.includes(rule), `long text rule ${rule}`)
  }
  const tuning = [...today.overdue].find((entry) => entry.title === '整理语音唤醒参数')
  const tuningRow = find('.wb-row', /整理语音唤醒参数/, listPanel())
  assert.equal(text(tuningRow.querySelector('.wb-row-meta')), `原定 ${tuning.plannedDate.slice(5, 7)}/${tuning.plannedDate.slice(8, 10)}`)
  assert.equal(tuningRow.querySelector('.wb-row-status').getAttribute('aria-label'), '状态：处理中')
  assert.ok(find('.wb-row', /生产发布/, listPanel()).querySelector('.wb-row-meta').textContent === '等 2 项依赖')
  assert.ok(find('.wb-row', /唤醒词在电视/, listPanel()).querySelector('[role="img"][aria-label="缺陷，严重度：严重"]'), 'issue rows carry the defect mark with its severity')

  // Row status menus list only the allowed transitions and write through RPC.
  const falseWakeRow = find('.wb-row', /唤醒词在电视/, listPanel())
  let menu = await openMenu(falseWakeRow.querySelector('.wb-row-status'))
  assert.deepEqual(all('[role="menuitem"]', menu).map(text), ['开始', '不做'], 'issues need verification, so todo cannot jump to 完成')
  await click(find('[role="menuitem"]', '开始', menu))
  const falseWake = item([...today.overdue].find((entry) => entry.title === '唤醒词在电视声音里误触发').id)
  assert.equal(falseWake.status, 'doing')
  assert.equal(find('.wb-row', /唤醒词在电视/, listPanel()).querySelector('.wb-row-status').getAttribute('aria-label'), '状态：处理中')
  const checkupRow = find('.wb-row', /预约体检/, listPanel())
  menu = await openMenu(checkupRow.querySelector('.wb-row-status'))
  assert.equal(text(find('[role="group"], .wb-menu-label', '重新打开', menu)), '重新打开')
  assert.deepEqual(all('[role="menuitem"]', menu).map(text), ['待处理', '处理中'])
  await key(document.activeElement, 'Escape')
  assert.equal(document.querySelector('[role="menu"]'), null)
  assert.equal(hostEscapes.length, 0, 'closing a menu never reaches the host')

  // --- advice: failure, retry, busy state and key links -----------------------
  faults.set('advice/generate', { message: '今日建议生成失败：模型超时', code: 'model-failed', once: true })
  const adviceButton = find('button', '今日建议')
  assert.equal(adviceButton.getAttribute('aria-expanded'), 'false')
  await click(adviceButton)
  assert.equal(adviceButton.getAttribute('aria-expanded'), 'true')
  const advicePanel = find('[role="region"][aria-label="今日建议"], section[aria-label="今日建议"]')
  assert.match(text(find('[role="alert"]', /模型超时/, advicePanel)), /模型超时/)
  assert.equal(advicePanel.querySelector('.wb-advice-row'), null)
  const releaseAdvice = gate('advice/generate')
  await click(find('button', '重试', advicePanel))
  assert.equal(find('button', '重试', advicePanel).getAttribute('aria-busy'), 'true', 'retry shows its busy state')
  releaseAdvice()
  await settle()
  assert.equal(advicePanel.querySelector('[role="alert"]'), null, 'a successful retry clears the error')
  const tags = all('.wb-tag', advicePanel).map(text)
  assert.ok(tags.length > 0 && tags.every((tag) => ['优先', '解锁', '收尾', '重新决定', '排进今天'].includes(tag)))
  assert.ok(tags.includes('排进今天'), 'a pick from the unplanned pool shows as its own tag')
  assert.match(text(advicePanel.querySelector('.wb-advice-head')), /^今日建议 \d\d:\d\d 生成 重新生成/)
  const releaseRegenerate = gate('advice/generate')
  await click(find('button', '重新生成', advicePanel))
  assert.equal(find('button', '重新生成', advicePanel).getAttribute('aria-busy'), 'true')
  assert.equal(advicePanel.getAttribute('aria-busy'), 'true')
  releaseRegenerate()
  await settle()
  const keyLink = find('.wb-key-link', undefined, advicePanel)
  await click(keyLink)
  assert.equal(text(find('.wb-detail .wb-key')), text(keyLink), 'an advice key opens that item in the panel')
  await click(byLabel('收起今日建议'))
  assert.equal(adviceButton.getAttribute('aria-expanded'), 'false')
  await click(byLabel('关闭详情'))
  assert.equal(detail(), null)

  // --- space: switcher, project filter, type radiogroup, filter menu ----------
  await tab('空间')
  assert.equal(find('[role="tab"][aria-selected="true"]').textContent, '空间')
  const switcher = find('.wb-switcher')
  assert.equal(switcher.getAttribute('aria-label'), '切换空间，当前 DSH')
  menu = await openMenu(switcher)
  const spaces = workbench.spaceSummaries()
  assert.deepEqual(all('[role="menuitemradio"]', menu).map(text), spaces.map((space) => `${space.name} ${space.openIssueCount > 0 ? `${space.openCount} 项，${space.openIssueCount} 缺陷` : `${space.openCount} 项`}`))
  assert.equal(find('[role="menuitemradio"][aria-checked="true"]', undefined, menu).textContent.startsWith('DSH'), true)
  await click(find('[role="menuitemradio"]', /^Vora/, menu))
  assert.equal(find('.wb-switcher').getAttribute('aria-label'), '切换空间，当前 Vora')
  const vora = spaces.find((space) => space.key === 'VOR')
  const voraItems = workbench.listItems({ spaceId: vora.id, limit: 500 }).items
  const radios = all('[role="radiogroup"][aria-label="按类型筛选"] [role="radio"]')
  assert.deepEqual(radios.map(text), [`全部 ${voraItems.length}`, `任务 ${voraItems.filter((entry) => entry.typeId === 'task').length}`, `缺陷 ${voraItems.filter((entry) => entry.typeId === 'issue').length}`])
  assert.equal(radios[0].getAttribute('aria-checked'), 'true')
  const groupHeads = () => all('.wb-group-head').map((node) => text(node.querySelector('.wb-group-label')))
  assert.deepEqual(groupHeads(), ['处理中', '等待', '待验证', '待处理', '已完成'], 'status groups in working order, waiting split out')
  const doneHead = find('.wb-group-head', /已完成/)
  assert.equal(doneHead.getAttribute('aria-expanded'), 'false', 'finished work starts collapsed')
  const launchRow = find('.wb-row-main', /生产发布/)
  assert.ok(launchRow.closest('.wb-group').querySelector('.wb-group-label').textContent === '等待')
  assert.ok(find('.wb-row-main', /后端：画布/).querySelector('[role="img"][aria-label="执行：Claude Code"]'))
  assert.ok(launchRow.querySelector('[role="img"][aria-label="执行：我"]'))

  const card = find('.wb-project-card', /v1\.6\.0/)
  assert.equal(card.getAttribute('aria-pressed'), 'false')
  await click(card)
  assert.equal(card.getAttribute('aria-pressed'), 'true')
  const pillLabel = '移除筛选：项目 是 v1.6.0：ZKit 并入 Vora'
  assert.ok(byLabel(pillLabel))
  const release = workbench.listProjects({ spaceId: vora.id }).projects.find((project) => project.title.startsWith('v1.6.0'))
  assert.deepEqual(new Set(all('.wb-list-panel .wb-row-title-text').map(text)), new Set(voraItems.filter((entry) => entry.projectId === release.id && entry.status !== 'done').map((entry) => entry.title)))
  assert.equal(text(find('.wb-detail .wb-detail-title')), release.title, 'pressing a card opens the project')
  assert.equal(text(find('.wb-detail .wb-detail-crumbs')), '项目 / Vora')
  assert.match(text(find('.wb-detail')), /成果 Vora 切到新后端/)
  assert.equal(all('.wb-detail .wb-linked-row').length, voraItems.filter((entry) => entry.projectId === release.id).length)
  await click(byLabel(pillLabel))
  assert.equal(card.getAttribute('aria-pressed'), 'false')
  assert.equal(document.querySelector(`[aria-label="${pillLabel}"]`), null)
  assert.equal(all('.wb-group').length, 5)

  await click(radios[2])
  assert.equal(radios[2].getAttribute('aria-checked'), 'true')
  assert.equal(text(find('.wb-empty-line')), '没有符合筛选的工作项', 'a filter that matches nothing is not an empty space')
  await click(radios[0])

  menu = await openMenu(find('button', '筛选'))
  assert.deepEqual(all(':scope > [role="menuitem"]', menu).map((node) => text(node.querySelector('.wb-menu-text'))), ['项目', '状态', '优先级', '执行'])
  assert.ok(find('[role="menuitemcheckbox"]', '本期', menu))
  await click(find('[role="menuitem"]', /^执行/, menu))
  const executorMenu = all('[role="menu"]').find((node) => node !== menu)
  const presentExecutors = workbench.listDefinitions().executors.filter((executor) => voraItems.some((entry) => entry.executor === executor.id)).map((executor) => executor.label)
  assert.deepEqual(all('[role="menuitemcheckbox"] .wb-menu-text', executorMenu).map(text), presentExecutors, 'only executors with work in the space are offered, by name')
  await click(find('[role="menuitemcheckbox"]', /^Claude Code/, executorMenu))
  // The narrowed list re-renders under the menu; one Escape closes both levels.
  await key(document.activeElement, 'Escape')
  assert.equal(document.querySelector('[role="menu"]'), null)
  assert.ok(byLabel('移除筛选：执行 是 Claude Code'))
  assert.deepEqual(all('.wb-list-panel .wb-row-title-text').map(text), voraItems.filter((entry) => entry.executor === 'claude-code' && entry.status !== 'done').map((entry) => entry.title))
  await click(byLabel('移除筛选：执行 是 Claude Code'))
  menu = await openMenu(find('button', '筛选'))
  await click(find('[role="menuitem"]', /^状态/, menu))
  const statusMenu = all('[role="menu"]').find((node) => node !== menu)
  await click(find('[role="menuitemcheckbox"]', /^待验证/, statusMenu))
  assert.ok(document.querySelector('[role="menu"]'), 'checking a condition keeps the menu open for the next one')
  await key(document.activeElement, 'Escape')
  await key(document.activeElement, 'Escape')
  assert.equal(document.querySelector('[role="menu"]'), null)
  assert.ok(byLabel('移除筛选：状态 是 待验证'))
  assert.deepEqual(groupHeads(), ['待验证'])
  await click(byLabel('移除筛选：状态 是 待验证'))
  menu = await openMenu(find('button', '筛选'))
  await click(find('[role="menuitemcheckbox"]', '本期', menu))
  await key(document.activeElement, 'Escape')
  const currentCycle = workbench.ensureCurrentCycle().id
  assert.deepEqual(new Set(all('.wb-list-panel .wb-row-title-text').map(text)), new Set(voraItems.filter((entry) => entry.cycleId === currentCycle && entry.status !== 'done').map((entry) => entry.title)))
  await click(byLabel('移除筛选：周期 是 本期'))

  // The grouping Select is a Radix combobox/listbox; Esc closes only it.
  const groupSelect = find('[role="combobox"][aria-label="分组"]')
  noNativeSelect()
  assert.equal(groupSelect.lastElementChild.matches('svg.wb-chevron[aria-hidden="true"]'), true, 'the Select chevron is the icon itself, not a span line box around it (KB-187)')
  await click(find('.wb-row-main', /生产发布/))
  assert.equal(find('.wb-row-main', /生产发布/).getAttribute('aria-current'), 'true', 'the open row is marked current')
  let escape = await key(groupSelect, 'Enter')
  const listbox = find('[role="listbox"]')
  assert.deepEqual(all('[role="option"]', listbox).map(text), ['状态', '优先级', '项目', '执行'])
  noNativeSelect()
  escape = await key(document.activeElement, 'Escape')
  assert.equal(escape.defaultPrevented, true)
  assert.equal(document.querySelector('[role="listbox"]'), null)
  assert.equal(document.activeElement, groupSelect, 'focus returns to the Select trigger')
  assert.equal(focusVisibleOf(groupSelect), true, 'a keyboard-opened Select hands focus back with a ring')
  await pointerPress(groupSelect)
  assert.ok(find('[role="listbox"]'), 'a pointer press opens the Select')
  await key(document.activeElement, 'Escape')
  assert.equal(document.querySelector('[role="listbox"]'), null)
  assert.ok(document.activeElement === groupSelect, 'focus returns to the Select trigger after a pointer open')
  assert.equal(focusVisibleOf(groupSelect), false, 'Escape after a pointer open hands focus back without a ring')
  assert.ok(detail(), 'closing the Select keeps the detail panel')
  assert.equal(hostEscapes.length, 0)
  await key(groupSelect, 'Enter')
  await click(find('[role="option"]', '项目'))
  assert.deepEqual(groupHeads(), ['发布后：工作流切到 Vora 新接口', 'v1.6.0：ZKit 并入 Vora', '无项目', '已完成'].filter((label) => groupHeads().includes(label)))
  assert.ok(groupHeads().includes('无项目'))
  await key(find('[role="combobox"][aria-label="分组"]'), 'Enter')
  await click(find('[role="option"]', '执行'))
  const executorOrder = workbench.listDefinitions().executors.map((executor) => executor.label)
  assert.deepEqual(groupHeads().filter((label) => label !== '已完成'), executorOrder.filter((label) => groupHeads().includes(label)), 'executor groups follow the definition order')
  assert.ok(groupHeads().includes('Claude Code') && groupHeads().includes('我'), 'each executor is its own group, by name')
  await key(find('[role="combobox"][aria-label="分组"]'), 'Enter')
  await click(find('[role="option"]', '优先级'))
  const openPriorities = new Set(voraItems.filter((entry) => entry.status !== 'done').map((entry) => entry.priority))
  assert.deepEqual(groupHeads().filter((label) => label !== '已完成'), [[1, '紧急'], [2, '高'], [3, '普通'], [4, '低'], [0, '无优先级']].filter(([level]) => openPriorities.has(level)).map(([, label]) => label), 'priority groups run from urgent to none')
  await key(find('[role="combobox"][aria-label="分组"]'), 'Enter')
  await click(find('[role="option"]', '状态'))
  await click(find('.wb-group-head', /已完成/))
  assert.equal(find('.wb-group-head', /已完成/).getAttribute('aria-expanded'), 'true')

  // --- detail: properties, checklist, transitions and review --------------------
  const launch = item(seeded.launch.id)
  assert.equal(text(find('.wb-detail .wb-detail-title')), '生产发布 v1.6.0')
  assert.equal(text(find('.wb-detail .wb-detail-crumbs')), `${launch.key} / v1.6.0：ZKit 并入 Vora`)
  const props = Object.fromEntries(all('.wb-detail .wb-prop').map((node) => [text(node.querySelector('dt')), text(node.querySelector('dd'))]))
  assert.deepEqual(Object.keys(props), ['状态', '执行', '优先级', '计划日期', '项目目标日', '开始日期'], 'empty optional properties are left out; priority, the plan, target and start always show; the finish only once done')
  assert.equal(props['状态'], '等待')
  assert.equal(props['优先级'], '高')
  assert.ok(find('.wb-row-main', /生产发布/).querySelector('[role="img"][aria-label="优先级：高"]'), 'urgent and high work is flagged in the row')

  // Priority changes in its own menu, the way the status does.
  const priorityMenu = await openMenu(find('.wb-detail button[aria-label="优先级：高"]'))
  assert.equal(priorityMenu.getAttribute('aria-label'), '更改优先级')
  assert.deepEqual(all('[role="menuitemradio"] .wb-menu-text', priorityMenu).map(text), ['紧急', '高', '普通', '低', '无'])
  assert.equal(find('[role="menuitemradio"][aria-checked="true"]', undefined, priorityMenu).textContent, '高')
  await click(find('[role="menuitemradio"]', '紧急', priorityMenu))
  assert.equal(item(seeded.launch.id).priority, 1)
  assert.ok(find('.wb-detail button[aria-label="优先级：紧急"]'), 'the detail follows the write')
  assert.ok(find('.wb-row-main', /生产发布/).querySelector('[role="img"][aria-label="优先级：紧急"]'))
  const stalePriority = item(seeded.launch.id)
  assert.equal((await handle('items/set-priority', { itemId: stalePriority.id, expectedVersion: stalePriority.version - 1, priority: 3 })).error.details.domainCode, 'conflict', 'a stale version is refused')
  assert.equal((await handle('items/set-priority', { itemId: stalePriority.id, expectedVersion: stalePriority.version, priority: 7 })).error.details.domainCode, 'bad-request')
  await click(find('[role="menuitemradio"]', '高', await openMenu(find('.wb-detail button[aria-label="优先级：紧急"]'))))
  assert.equal(item(seeded.launch.id).priority, 2)
  assert.equal(props['开始日期'], '未开始')

  // Every date carries an explanation that also opens from the keyboard.
  const planHelp = byLabel('计划日期的说明')
  await act(async () => planHelp.focus())
  await settle()
  assert.match(text(find('[role="tooltip"]')), /打算哪天做/)
  await act(async () => planHelp.blur())
  await settle()

  // The plan is set in place; the project's target date is only shown here.
  const propValue = (name) => text(find('.wb-detail .wb-prop', new RegExp(`^${name} `)).querySelector('dd'))
  const openCalendar = async (name) => {
    await click(find(`.wb-detail .wb-date-trigger[aria-label^="${name}："]`))
    return find('.wb-date-popover')
  }
  const otherDay = (calendar, current) => all('td[data-day]:not(.rdp-outside)', calendar).map((cell) => cell.getAttribute('data-day')).find((day) => day !== current)
  let calendar = await openCalendar('计划日期')
  assert.equal(calendar.getAttribute('aria-label'), '选择计划日期')
  assert.ok(find('[role="grid"]', undefined, calendar), 'the calendar is a grid')
  assert.ok(calendar.contains(document.activeElement) && document.activeElement.matches('.rdp-day_button'), 'focus moves to a day')
  noNativeSelect()
  const planned = otherDay(calendar, launch.plannedDate)
  await click(find(`td[data-day="${planned}"] button`, undefined, calendar))
  assert.equal(document.querySelector('.wb-date-popover'), null, 'choosing a day closes the calendar')
  assert.equal(item(launch.id).plannedDate, planned)
  assert.ok(calls.some((entry) => entry.endpoint === 'items/set-planned-date' && entry.payload.plannedDate === planned))
  assert.equal(propValue('计划日期'), `${Number(planned.slice(5, 7))}月${Number(planned.slice(8, 10))}日`)
  calendar = await openCalendar('计划日期')
  escape = await key(document.activeElement, 'Escape')
  assert.equal(escape.defaultPrevented, true)
  assert.equal(document.querySelector('.wb-date-popover'), null, 'Escape closes only the calendar')
  assert.ok(detail(), 'the detail panel stays open')
  assert.equal(hostEscapes.length, 0)
  const plannedTrigger = find('.wb-detail .wb-date-trigger[aria-label^="计划日期："]')
  assert.equal(document.activeElement, plannedTrigger)
  assert.equal(focusVisibleOf(plannedTrigger), true, 'a keyboard-opened calendar hands focus back with a ring')
  await pointerClick(plannedTrigger)
  calendar = find('.wb-date-popover')
  assert.equal(focusVisibleOf(document.activeElement), false, 'a pointer-opened calendar focuses its day without a ring')
  await key(document.activeElement, 'Escape')
  assert.equal(document.activeElement, plannedTrigger)
  assert.equal(focusVisibleOf(plannedTrigger), false, 'Escape after a pointer open lights nothing up')
  calendar = await openCalendar('计划日期')
  await click(find('button', '清除', calendar))
  assert.equal(item(launch.id).plannedDate, null)
  assert.equal(propValue('计划日期'), '未设置')

  // A required plan is marked while missing and cannot be cleared.
  workbench.updateSettings({ expectedVersion: workbench.getSettings().version, patch: { requirePlannedDate: true } }, actors.ui)
  await poke()
  assert.equal(propValue('计划日期'), '未设置 必填')
  assert.ok(find('.wb-detail .wb-date-trigger[aria-label="计划日期：未设置，必填"]'))
  calendar = await openCalendar('计划日期')
  await click(find(`td[data-day="${planned}"] button`, undefined, calendar))
  assert.equal(item(launch.id).plannedDate, planned)
  calendar = await openCalendar('计划日期')
  await click(find('button', '清除', calendar))
  assert.match(text(find('.wb-detail [role="alert"]')), /计划日期已设为必填/)
  assert.equal(item(launch.id).plannedDate, planned, 'a refused clear writes nothing')
  workbench.updateSettings({ expectedVersion: workbench.getSettings().version, patch: { requirePlannedDate: false } }, actors.ui)

  const releaseId = launch.projectId
  const releaseTarget = workbench.getProject({ projectId: releaseId }).project.targetDate
  assert.equal(propValue('项目目标日'), `${Number(releaseTarget.slice(5, 7))}月${Number(releaseTarget.slice(8, 10))}日`)
  assert.equal(document.querySelector('.wb-detail .wb-date-trigger[aria-label^="项目目标日："]'), null, 'an item never edits its project\'s target')
  // The date endpoints never read a missing date as a clear, and a date takes
  // an item out of「将来也许」.
  const refused = await handle('items/set-planned-date', { itemId: launch.id, expectedVersion: item(launch.id).version })
  assert.deepEqual([refused.ok, refused.error.details.domainCode], [false, 'bad-request'])
  assert.equal(item(launch.id).plannedDate, planned)
  assert.equal((await handle('projects/set-target-date', { projectId: releaseId, expectedVersion: workbench.getProject({ projectId: releaseId }).project.version })).ok, false)
  const somedayItem = workbench.createItem({ spaceId: launch.spaceId, title: '以后再说', someday: true }, actors.ui).item
  const scheduledSomeday = (await handle('items/set-planned-date', { itemId: somedayItem.id, expectedVersion: somedayItem.version, plannedDate: planned })).value.item
  assert.deepEqual([scheduledSomeday.someday, scheduledSomeday.plannedDate], [false, planned])
  workbench.setItemDeleted({ itemId: somedayItem.id, expectedVersion: scheduledSomeday.version, deleted: true }, actors.ui)
  assert.equal(all('.wb-detail .wb-linked-row').length, 2)
  assert.ok(all('.wb-detail .wb-linked-row [role="img"]').some((node) => node.getAttribute('aria-label') === '执行：Claude Code'))
  assert.ok(find('.wb-detail .wb-markdown table'), 'the body renders GFM markdown')
  assert.equal(find('.wb-detail .wb-markdown a').getAttribute('target'), '_blank')
  const stepsHead = () => text(find('.wb-detail .wb-detail-section-head', /子步骤/))
  assert.equal(stepsHead(), '子步骤 1/5')
  const secondStep = find('.wb-detail [role="checkbox"][aria-checked="false"]')
  const secondLabel = text(document.querySelector(`label[for="${secondStep.id}"]`))
  await click(secondStep)
  assert.equal(stepsHead(), '子步骤 2/5')
  assert.equal(item(launch.id).checklist.find((step) => step.text === secondLabel).done, true)
  const activityToggle = find('.wb-detail button', /^动态 \d+ 条$/)
  assert.equal(activityToggle.getAttribute('aria-expanded'), 'false')
  await click(activityToggle)
  assert.match(text(find('.wb-feed')), new RegExp(`你 \\d\\d:\\d\\d 勾选了子步骤「${secondLabel}」`))
  assert.match(text(find('.wb-feed')), /Vora .*创建了这一项/)

  // Following a dependency keeps the panel and moves focus into it.
  // A browser focuses the clicked link before it unmounts.
  const dependencyLink = find('.wb-detail .wb-linked-row', /后端：画布/)
  await act(async () => dependencyLink.focus())
  await click(dependencyLink)
  assert.equal(text(find('.wb-detail .wb-detail-title')), '后端：画布与角色管理')
  assert.ok(detail().contains(document.activeElement), 'focus stays in the panel after its link unmounts')
  const statusTrigger = find('.wb-detail .wb-prop-status')
  menu = await openMenu(statusTrigger)
  assert.deepEqual(all('[role="menuitem"]', menu).map(text), ['放回待处理', '提交验证', '不做'], 'agent work needs verification')
  await click(find('[role="menuitem"]', '提交验证', menu))
  assert.equal(item(seeded.backend.id).status, 'verify')
  // The trigger stays mounted through the request, so focus survives it and
  // the menu does not reopen once the request settles (KB-168).
  assert.ok(find('.wb-detail .wb-prop-status') === statusTrigger, 'the status trigger is not replaced during the request')
  assert.ok(document.activeElement === statusTrigger, 'focus stays on the status trigger after a transition')
  assert.ok(document.querySelector('[role="menu"]') === null, 'the menu does not reopen after the request')
  assert.equal(text(find('.wb-detail .wb-prop dd')), '待验证')
  await click(find('.wb-detail button', '不通过'))
  assert.equal(item(seeded.backend.id).status, 'doing')
  assert.equal(item(seeded.backend.id).verifications.at(-1).result, 'fail')
  menu = await openMenu(find('.wb-detail .wb-prop-status'))
  await click(find('[role="menuitem"]', '提交验证', menu))
  const passButton = find('.wb-detail button', '验收通过')
  await act(async () => passButton.focus())
  await click(passButton)
  assert.equal(item(seeded.backend.id).status, 'done')
  assert.equal(item(seeded.backend.id).resolutionId, 'done')
  assert.ok(item(seeded.backend.id).startedAt !== null && item(seeded.backend.id).completedAt >= item(seeded.backend.id).startedAt)
  for (const name of ['开始日期', '完成日期']) assert.match(text(find('.wb-detail .wb-prop', new RegExp(`^${name} `)).querySelector('dd')), /^\d+月\d+日 \d\d:\d\d$/, `${name} shows the moment`)
  assert.equal(document.querySelector('.wb-detail .wb-review-actions'), null)
  assert.ok(document.activeElement === detail(), 'focus on a removed review button falls back to the panel')
  const hostEscapesBeforeReview = hostEscapes.length
  escape = await key(document.activeElement, 'Escape')
  assert.equal(escape.defaultPrevented, true)
  assert.ok(detail() === null, 'Escape after a verdict closes only the panel')
  assert.equal(hostEscapes.length, hostEscapesBeforeReview)
  await click(find('.wb-row-main', /后端：画布/))

  // A write against a version someone else just changed fails inline and refreshes.
  const frontend = item(seeded.frontend.id)
  await click(find('.wb-detail-crumbs .wb-crumb-link'))
  const projectTarget = find('.wb-detail .wb-date-trigger[aria-label^="目标日："]')
  assert.equal(projectTarget.getAttribute('aria-label'), `目标日：${Number(releaseTarget.slice(5, 7))}月${Number(releaseTarget.slice(8, 10))}日`)
  await click(projectTarget)
  const target = otherDay(find('.wb-date-popover'), releaseTarget)
  await click(find(`td[data-day="${target}"] button`, undefined, find('.wb-date-popover')))
  assert.equal(workbench.getProject({ projectId: releaseId }).project.targetDate, target, 'the project panel edits the target')
  await click(find('.wb-detail .wb-date-trigger[aria-label^="目标日："]'))
  await click(find('button', '清除', find('.wb-date-popover')))
  assert.equal(workbench.getProject({ projectId: releaseId }).project.targetDate, null)
  assert.ok(find('.wb-detail .wb-date-trigger[aria-label="目标日：未设置"]'))
  await click(find('.wb-detail .wb-linked-row', /前端：兼容/))
  await unseenElsewhere(
    () => workbench.addChecklistItem({ itemId: frontend.id, expectedVersion: frontend.version, text: 'Vora 刚加的一步' }, actors.eva),
    () => click(find('.wb-detail button', '验收通过')),
  )
  assert.match(text(find('.wb-detail [role="alert"]')), /已被其他操作修改/)
  assert.equal(item(frontend.id).status, 'verify', 'a conflicting review writes nothing')
  assert.ok(find('.wb-detail .wb-step', /Vora 刚加的一步/), 'the conflict refreshed the panel')
  await click(find('.wb-detail button', '验收通过'))
  assert.equal(item(frontend.id).status, 'done')

  // A project is finished by hand once nothing in it is open, and reopens the
  // same way, through its status menu; without a move the status is plain text.
  const projectStatus = () => find('.wb-detail .wb-prop', /^状态 /).querySelector('dd')
  const projectStatusTrigger = () => projectStatus().querySelector('button.wb-prop-status')
  const projectMoves = async () => {
    const menu = await openMenu(projectStatusTrigger())
    const labels = all('[role="menuitem"]', menu).map(text)
    await key(document.activeElement, 'Escape')
    return labels
  }
  const moveProject = async (label) => { await click(find('[role="menuitem"]', label, await openMenu(projectStatusTrigger()))) }
  await click(find('.wb-detail-crumbs .wb-crumb-link'))
  assert.equal(projectStatusTrigger(), null, 'a project with open items offers no finish')
  assert.equal(projectStatus().querySelector('button'), null, 'no stray action button beside the status')
  assert.ok(projectStatus().querySelector('.wb-status-static'))
  await click(find('.wb-projects button', /^已完成的项目/))
  await click(find('.wb-project-card', /Vora 官网改版/))
  const siteId = () => workbench.listProjects({ spaceId: vora.id, statuses: ['planned', 'active', 'paused', 'done', 'dropped'] }).projects.find((project) => project.title === 'Vora 官网改版').id
  const siteStatus = () => workbench.getProject({ projectId: siteId() }).project.status
  assert.equal(text(projectStatusTrigger()), '已完成')
  assert.deepEqual(await projectMoves(), ['进行中'])
  assert.equal(text(find('.wb-menu-label', undefined, await openMenu(projectStatusTrigger()))), '重新开启', 'reopening is grouped like an item reopen')
  await click(find('[role="menuitem"]', '进行中'))
  assert.equal(siteStatus(), 'active')
  assert.equal(document.activeElement, projectStatusTrigger(), 'focus stays on the status trigger')
  assert.deepEqual(await projectMoves(), ['已完成'], 'a reopened project with nothing open can be finished again')
  // Vora adds work the page has not seen yet: the finish is refused and the panel refreshes.
  let late
  await unseenElsewhere(
    () => { late = workbench.createItem({ spaceId: vora.id, title: '官网补一张截图', projectId: siteId() }, actors.eva).item },
    () => moveProject('已完成'),
  )
  assert.match(text(find('.wb-detail [role="alert"]')), /还有 1 个未结束的工作项/)
  assert.equal(siteStatus(), 'active')
  assert.equal(projectStatusTrigger(), null, 'the refreshed panel drops the finish')
  workbench.setStatus({ itemId: late.id, expectedVersion: item(late.id).version, status: 'done', resolutionId: 'done' }, actors.eva)
  await poke()
  await moveProject('已完成')
  assert.equal(siteStatus(), 'done')
  assert.equal(text(projectStatusTrigger()), '已完成')
  assert.equal((await handle('projects/set-status', { projectId: siteId(), expectedVersion: workbench.getProject({ projectId: siteId() }).project.version, status: 'dropped' })).ok, false, 'dropping needs a decision per open item, so the page never drops')
  await click(find('.wb-project-card', /Vora 官网改版/))
  await click(find('.wb-projects button', /^已完成的项目/))

  // --- live updates without remounting -----------------------------------------
  await click(find('.wb-row-main', /生产发布/))
  assert.equal(find('.wb-detail .wb-linked-row', /后端：画布/).querySelector('[data-state-glyph]').getAttribute('data-state-glyph'), 'done', 'a closed dependency shows its resolution')
  const before = { main: main(), panel: detail(), scroll: find('.wb-content .wb-scroll'), list: find('.wb-list-panel'), title: find('.wb-detail .wb-detail-title') }
  before.scroll.scrollTop = 120
  await click(find('.wb-detail button', /^动态/))
  const external = fixture.external()
  await poke()
  assert.ok(find('.wb-detail .wb-step', new RegExp(external.launch.step)), 'the open detail shows the external step')
  assert.equal(main(), before.main)
  assert.equal(detail(), before.panel, 'the panel is not remounted')
  assert.equal(find('.wb-detail .wb-detail-title'), before.title)
  assert.equal(find('.wb-content .wb-scroll'), before.scroll)
  assert.equal(find('.wb-list-panel'), before.list)
  assert.equal(before.scroll.scrollTop, 120, 'scroll position survives the refresh')
  assert.equal(find('.wb-group-head', /已完成/).getAttribute('aria-expanded'), 'true', 'expanded groups stay expanded')
  assert.equal(find('.wb-detail button', /^动态/).getAttribute('aria-expanded'), 'true')
  assert.match(text(find('.wb-feed')), new RegExp(`Vora .*添加了子步骤「${external.launch.step}」`))
  assert.equal(find('.wb-row-main', /生产发布/).getAttribute('aria-current'), 'true')

  // Deleted under the open panel: a notice, never a silent close.
  const deleting = item(launch.id)
  await openMenu(find('.wb-detail .wb-prop-status'))
  workbench.setItemDeleted({ itemId: deleting.id, expectedVersion: deleting.version, deleted: true }, actors.ui)
  await poke()
  assert.ok(document.querySelector('[role="menu"]') === null, 'an open status menu closes when its item is deleted')
  assert.equal(detail(), before.panel)
  assert.equal(text(find('.wb-detail [role="status"]')), '这一项已删除')
  assert.equal(text(find('.wb-detail .wb-detail-title')), '生产发布 v1.6.0')
  assert.ok(all('.wb-detail [role="checkbox"]').every((node) => node.disabled), 'a deleted item takes no more writes')
  const deletedStatus = find('.wb-detail .wb-prop-status')
  assert.equal(deletedStatus.getAttribute('aria-disabled'), 'true')
  await key(deletedStatus, 'Enter')
  assert.ok(document.querySelector('[role="menu"]') === null, 'a deleted item offers no transitions')
  assert.ok(!all('.wb-row-title-text').some((node) => text(node) === '生产发布 v1.6.0'), 'the list drops the deleted row')

  // Read failures keep the last view and offer a retry.
  const rowsBefore = rowTitles(listPanel())
  faults.set('space/get', { message: '空间读取失败' })
  const idle = voraItems.find((entry) => entry.title === '收藏夹插件对接 Vora 工作流')
  workbench.setStatus({ itemId: idle.id, expectedVersion: item(idle.id).version, status: 'doing' }, actors.eva)
  await poke()
  assert.match(text(find('.wb-notice-bar [role="alert"]')), /空间读取失败/)
  assert.deepEqual(rowTitles(listPanel()), rowsBefore, 'a failed read keeps the previous list')
  faults.delete('space/get')
  await click(find('.wb-notice-bar button', '重试'))
  assert.equal(document.querySelector('.wb-notice-bar'), null)
  assert.equal(find('.wb-row-main', /收藏夹插件/).closest('.wb-group').querySelector('.wb-group-label').textContent, '处理中', 'the retry applies the change it had missed')

  // Esc: the panel claims it from the host; with no panel the host gets it.
  escape = await key(find('.wb-row-main', /后端：画布/), 'Escape')
  assert.equal(escape.defaultPrevented, true)
  assert.equal(detail(), null, 'Esc closes only the panel')
  assert.ok(main().isConnected)
  assert.equal(hostEscapes.length, 0)
  escape = await key(find('.wb-row-main', /后端：画布/), 'Escape')
  assert.equal(escape.defaultPrevented, false, 'without a panel the host may close the app')
  assert.equal(hostEscapes.length, 1)

  // --- narrow width: the panel becomes a sheet over inert content ---------------
  surfaceWidth = 420
  await act(async () => { for (const callback of resizeCallbacks) callback([]) })
  await settle()
  assert.equal(main().getAttribute('data-layout'), 'narrow')
  const opener = find('.wb-row-main', /首页布局定稿/)
  await act(async () => opener.focus())
  await click(opener)
  assert.equal(detail().getAttribute('data-sheet'), 'true')
  assert.ok(find('.wb-content').hasAttribute('inert'), 'the covered page is inert under the sheet')
  assert.equal(document.activeElement, detail(), 'focus moves into the sheet')
  assert.equal(text(find('.wb-detail .wb-prop', /^等待 /)), '等待 等阿杰的设计稿')
  escape = await key(document.activeElement, 'Escape')
  assert.equal(escape.defaultPrevented, true)
  assert.equal(detail(), null)
  assert.equal(find('.wb-content').hasAttribute('inert'), false)
  assert.equal(document.activeElement, find('.wb-row-main', /首页布局定稿/), 'focus returns to the opening row')
  assert.equal(focusVisibleOf(document.activeElement), true, 'a keyboard-opened sheet hands focus back with a ring')
  await pointerClick(find('.wb-row-main', /首页布局定稿/))
  assert.equal(document.activeElement, detail())
  await key(document.activeElement, 'ArrowDown')
  await key(document.activeElement, 'Escape')
  assert.equal(document.activeElement, find('.wb-row-main', /首页布局定稿/))
  assert.equal(focusVisibleOf(document.activeElement), false, 'after a pointer open the row takes focus back without a ring')
  surfaceWidth = 1280
  await act(async () => { for (const callback of resizeCallbacks) callback([]) })
  await settle()
  // Wide too: a pointer open moves focus into the panel, so the next key press rings nothing.
  const wideOpener = find('.wb-row-main', /首页布局定稿/)
  await pointerClick(wideOpener)
  assert.equal(main().getAttribute('data-layout'), 'wide')
  assert.equal(document.activeElement, detail(), 'a pointer open moves focus into the side panel')
  await key(document.activeElement, 'Escape')
  assert.equal(document.activeElement, wideOpener)
  assert.equal(focusVisibleOf(wideOpener), false, 'Escape after a pointer open hands focus back without a ring')
  await act(async () => wideOpener.focus())
  await click(wideOpener)
  assert.equal(document.activeElement, wideOpener, 'a keyboard open leaves focus on the row')
  await key(document.activeElement, 'Escape')

  // --- review: confirm the current cycle, then read-only history ------------------
  const spaceless = (node) => text(node).replace(/\s/g, '')
  const sentence = (stats) => `计划${stats.planned}项，完成${stats.achieved}项，决定不做${stats.resolutions.wont_do ?? 0}项；期间新增${stats.createdDuring}项${(stats.resolutions.fixed ?? 0) > 0 ? `，缺陷关闭${stats.resolutions.fixed}个` : ''}。`
  await tab('今天')
  await click(find('.wb-chip', /期待确认/))
  assert.equal(find('[role="tab"][aria-selected="true"]').textContent, '回顾', 'the today chip leads to the confirmation')
  let current = workbench.getCycle()
  assert.equal(current.awaitingConfirmation, true)
  assert.equal(text(find('.wb-page-title')), `确认第 ${current.cycle.number} 期`)
  assert.equal(spaceless(find('.wb-review-sentence')), sentence(current.previous.snapshot), 'the summary is the frozen previous cycle')
  assert.ok(current.previous.snapshot.bySpace.length > 0)
  assert.equal(all('.wb-review-space').length, current.previous.snapshot.bySpace.length)
  // 不做 closes an item without achieving it, in the sentence and per space alike.
  assert.ok(current.previous.snapshot.resolutions.wont_do > 0)
  assert.equal(all('.wb-review-space dd .wb-num').reduce((sum, node) => sum + Number(text(node)), 0), current.previous.snapshot.achieved, 'the per-space counts add up to the achieved total')
  const carried = current.items.find((entry) => entry.carryCount > 0 && entry.status !== 'done')
  const carriedRow = () => find('.wb-row', new RegExp(carried.title))
  assert.ok(text(carriedRow()).includes(`第 ${carried.carryCount} 次带入`))
  await click(find('button', '将来', carriedRow()))
  assert.ok(text(carriedRow()).includes('放进将来'))
  assert.equal(item(carried.id).someday, false, 'a decision is not written before the confirmation')
  await click(byLabel(`撤销 ${carried.key} 的决定`))
  await click(find('button', '不做', carriedRow()))
  const stalledRow = find('.wb-review-project', /搬家准备/)
  assert.ok(text(stalledRow).includes('没有未结束的工作项'))
  const removable = current.items.find((entry) => entry.carryCount === 0 && entry.status !== 'done')
  const planPanel = () => find('.wb-list-panel', /期计划/)
  await click(byLabel(`从第 ${current.cycle.number} 期移除 ${removable.key}`))
  assert.ok(!rowTitles(planPanel()).includes(removable.title), 'a removed item leaves the plan list')
  const typeGoal = async (value) => {
    const goal = find('#wb-cycle-goal')
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(goal, value)
      goal.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const savedDraft = () => workbench.getCycle().draft
  await typeGoal('  发布 v1.6.0  ')
  // Unsubmitted choices are a draft on the Host: every edit is saved at once,
  // so a reload right after typing brings them back, and nothing reaches the
  // plan before the confirm.
  assert.equal(savedDraft().goal, '  发布 v1.6.0  ', 'typing is saved without waiting for a pause')
  assert.deepEqual(Object.fromEntries(savedDraft().decisions.map((entry) => [entry.itemId, entry.action])), { [carried.id]: 'drop', [removable.id]: 'remove' }, 'undone decisions are not kept')
  assert.deepEqual([item(removable.id).cycleId, item(carried.id).status, workbench.getCycle().cycle.goal], [current.cycle.id, 'todo', null], 'a draft changes nothing in the plan')
  // An external change while the page is gone still turns the restored decision stale.
  workbench.updateItem({ itemId: carried.id, expectedVersion: item(carried.id).version, patch: { priority: 3 } }, actors.eva)
  await mount()
  assert.equal(find('[role="tab"][aria-selected="true"]').textContent, '回顾')
  assert.equal(find('#wb-cycle-goal').value, '  发布 v1.6.0  ', 'the goal comes back after a reload')
  assert.ok(!rowTitles(planPanel()).includes(removable.title), 'a restored removal keeps the item out of the plan')
  assert.ok(text(carriedRow()).includes('决定后已在别处修改，请重新决定'), 'a restored decision is checked against the current version')
  await click(find('button', '不做', carriedRow()))
  // A decision belongs to the version it was made on. Once a change elsewhere
  // reaches the page, the decision is stale: shown as undecided, and a submit
  // fails as a whole instead of applying it to content the person never saw.
  const touched = item(carried.id)
  workbench.updateItem({ itemId: carried.id, expectedVersion: touched.version, patch: { priority: 2 } }, actors.eva)
  await poke()
  assert.ok(text(carriedRow()).includes('决定后已在别处修改，请重新决定'))
  assert.ok(find('button', '不做', carriedRow()), 'a stale decision offers the choices again')
  assert.match(text(find('.wb-review-confirm .wb-field-note')), new RegExp(`${carried.key} 在你决定后被修改`))
  await click(find('button', `确认第 ${current.cycle.number} 期计划`))
  assert.match(text(find('.wb-review [role="alert"]')), /已被其他操作修改/)
  assert.deepEqual([item(removable.id).cycleId, item(carried.id).status, workbench.getCycle({ number: current.cycle.number - 1 }).cycle.reviewedAt], [current.cycle.id, 'todo', null])
  await click(find('button', '不做', carriedRow()))
  assert.ok(text(carriedRow()).includes('不做'))
  assert.equal(document.querySelector('.wb-review-confirm .wb-field-note'), null, 'deciding again clears the notice')
  // A stale removal returns to the plan until it is removed or kept again.
  workbench.updateItem({ itemId: removable.id, expectedVersion: item(removable.id).version, patch: { priority: 3 } }, actors.eva)
  await poke()
  assert.ok(rowTitles(planPanel()).includes(removable.title), 'a stale removal is back in the plan')
  assert.ok(byLabel(`${removable.key} 留在第 ${current.cycle.number} 期`))
  await click(byLabel(`从第 ${current.cycle.number} 期移除 ${removable.key}`))
  assert.ok(!rowTitles(planPanel()).includes(removable.title))
  assert.ok(text(carriedRow()).includes('不做'), 'other decisions survive the refresh')
  await click(find('button', '暂停项目', find('.wb-review-project', /搬家准备/)))
  assert.equal(workbench.listProjects({ spaceId: workbench.spaceSummaries().find((space) => space.key === 'LIFE').id, statuses: ['paused'] }).projects.some((project) => project.title === '搬家准备'), true)
  assert.ok(!all('.wb-review-project').some((node) => /搬家准备/.test(text(node))), 'a paused project leaves the list')
  // A second page that saved a newer draft wins; this page takes it over
  // instead of overwriting it, and says so.
  const other = savedDraft()
  workbench.saveCycleDraft({ cycleId: current.cycle.id, expectedVersion: current.cycle.version, expectedRevision: other.revision, goal: '另一处写的目标', decisions: other.decisions }, { kind: 'human', ref: 'user' })
  await click(byLabel(`撤销 ${carried.key} 的决定`))
  assert.equal(find('#wb-cycle-goal').value, '另一处写的目标')
  assert.ok(text(carriedRow()).includes('不做'), 'the newer draft replaces the change that lost the race')
  assert.equal(text(find('.wb-review-confirm [role="status"]')), '草稿已在另一处更新，已载入最新的草稿')
  assert.equal(savedDraft().goal, '另一处写的目标', 'the losing save wrote nothing')
  // A failed save keeps what was typed and is retried on leaving the field.
  faults.set('cycle/save-draft', { message: '工作台暂时不可用', once: true })
  await typeGoal('  发布 v1.6.0  ')
  assert.equal(text(find('.wb-review-confirm [role="status"]')), '草稿未保存：工作台暂时不可用')
  assert.equal(savedDraft().goal, '另一处写的目标')
  await act(async () => { find('#wb-cycle-goal').dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
  await settle()
  assert.equal(savedDraft().goal, '  发布 v1.6.0  ', 'leaving the field retries the failed save')
  assert.equal(document.querySelector('.wb-review-confirm [role="status"]'), null)
  const draftSaves = () => calls.filter((entry) => entry.endpoint === 'cycle/save-draft').length
  const savesBeforeConfirm = draftSaves()
  await click(find('button', `确认第 ${current.cycle.number} 期计划`))
  assert.equal(workbench.store.one('SELECT COUNT(*) AS count FROM cycle_drafts').count, 0, 'the confirmation replaces the draft')
  await act(async () => { window.dispatchEvent(new Event('pagehide')) })
  await settle()
  assert.equal(draftSaves(), savesBeforeConfirm, 'nothing is saved after the confirmation')
  assert.deepEqual([item(carried.id).status, item(carried.id).resolutionId], ['done', 'wont_do'])
  assert.deepEqual([item(removable.id).cycleId, item(removable.id).plannedDate], [null, null])
  current = workbench.getCycle()
  assert.equal(current.cycle.goal, '发布 v1.6.0')
  assert.equal(current.awaitingConfirmation, false)
  assert.equal(text(find('.wb-page-title')), `第 ${current.cycle.number} 期`)
  assert.ok(text(find('.wb-review-head')).includes('目标：发布 v1.6.0'))
  assert.ok(!all('button').some((node) => /^(确认第|继续带入)/.test(text(node))), 'a confirmed cycle is read-only')
  assert.equal(byLabel('下一期').disabled, true)
  await tab('今天')
  assert.ok(!all('.wb-chip').some((node) => /期待确认/.test(text(node))))
  await tab('回顾')
  await click(byLabel('上一期'))
  const previous = workbench.getCycle({ number: current.cycle.number - 1 })
  assert.equal(text(find('.wb-page-title')), `第 ${previous.cycle.number} 期`)
  assert.equal(spaceless(find('.wb-review-sentence')), sentence(previous.cycle.snapshot))
  await click(find('.wb-row-main', /整理 10 月账单/))
  assert.equal(text(find('.wb-detail .wb-prop dd')), '不做')
  menu = await openMenu(find('.wb-detail .wb-prop-status'))
  assert.equal(text(find('.wb-menu-label', undefined, menu)), '重新打开')
  await key(document.activeElement, 'Escape')
  await click(byLabel('关闭详情'))
  await click(byLabel('下一期'))
  assert.equal(text(find('.wb-page-title')), `第 ${current.cycle.number} 期`)
  await click(find('.wb-review-summary').closest('.wb-review').querySelector('.wb-row-main'))
  assert.ok(detail())
  await click(byLabel('关闭详情'))

  // --- no triage: every item lives in a space ---------------------------------
  assert.ok(!all('button').some((node) => text(node).includes('待分拣') || node.getAttribute('aria-label')?.includes('待分拣')), 'the bar has no triage entry')
  assert.equal((await handle('triage/get', {})).ok, false, 'the triage endpoint is gone')

  // --- defects: track, severity, occurrences, root cause, on-device review --------
  const bugId = seeded.listening.id
  await tab('今天')
  await click(find('.wb-chip', /等你验收/))
  await click(find('.wb-row-main', new RegExp(item(bugId).title)))
  assert.deepEqual(all('.wb-detail .wb-track li').map(text), ['待处理', '处理中', '待验证', '完成'])
  assert.equal(text(find('.wb-detail .wb-track [aria-current="step"]')), '待验证')
  const bugProps = Object.fromEntries(all('.wb-detail .wb-prop').map((node) => [text(node.querySelector('dt')), text(node.querySelector('dd'))]))
  assert.equal(bugProps['严重度'], '阻断')
  assert.match(bugProps['复现'], /^发生 2 次 最近 \d+月\d+日$/)
  assert.equal(text(find('.wb-detail .wb-cause-state')), '推测')
  assert.equal(text(find('#wb-cause-title').closest('section').querySelector('.wb-detail-text')), '第二次退出时没有释放麦克风会话')
  assert.ok(find('.wb-row', new RegExp(item(bugId).title)).querySelector('.wb-severity[aria-label="缺陷，严重度：阻断"]'), 'rows show the severity glyph')
  assert.ok(text(find('.wb-row', new RegExp(item(bugId).title))).includes('等你验收'))
  workbench.addVerification({ itemId: bugId, method: 'ai_claim', result: 'pass', evidence: '我觉得好了' }, actors.eva)
  workbench.addVerification({ itemId: bugId, method: 'auto', result: 'pass', evidence: '回归脚本：连续进入 5 次均可唤醒' }, actors.eva)
  await poke()
  assert.deepEqual(all('.wb-detail .wb-record-result').map(text), ['通过', '不计入'], 'newest first; an AI claim never counts')
  assert.ok(text(find('.wb-detail .wb-records')).includes('Vora自动检查'))
  assert.ok(!all('.wb-detail button').some((node) => text(node) === '验收通过'), 'a defect is reviewed on the device')
  assert.equal(document.querySelector('.wb-detail .wb-review-cause'), null, 'a recorded root cause is not asked again')
  // Without a recorded root cause the person writes it beside the verdict.
  workbench.updateItem({ itemId: bugId, expectedVersion: item(bugId).version, patch: { rootCause: null } }, actors.ui)
  await poke()
  const causeField = find('.wb-detail .wb-review-cause textarea')
  assert.ok(find('.wb-detail .wb-track').nextElementSibling.contains(causeField), 'the verdict sits right under the track')
  assert.equal(find('.wb-detail button', '实机通过').disabled, true, 'a fix cannot pass without a root cause')
  assert.equal(find('.wb-detail button', '不通过').disabled, false)
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(causeField, '  退出时没有释放麦克风会话  ')
    causeField.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await settle()
  await click(find('.wb-detail button', '实机通过'))
  const fixed = item(bugId)
  assert.deepEqual([fixed.status, fixed.resolutionId, fixed.rootCause, fixed.verifications.at(-1).method, fixed.verifications.at(-1).verifierKind], ['done', 'fixed', '退出时没有释放麦克风会话', 'device', 'user'])
  assert.equal(calls.findLast((entry) => entry.endpoint === 'items/review').payload.rootCause, '退出时没有释放麦克风会话')
  assert.equal(text(find('.wb-detail .wb-cause-state')), '已确认')
  assert.equal(text(find('.wb-detail .wb-track [aria-current="step"]')), '已修复')
  await click(byLabel('关闭详情'))

  // --- the remembered view, broken storage, failed motto -------------------------
  await tab('空间')
  assert.deepEqual(JSON.parse(window.localStorage.getItem('dsh-workbench:view')), { page: 'space', spaceId: vora.id })
  faults.set('motto/get', { message: '模型不可用', code: 'model-unavailable' })
  await mount()
  assert.equal(find('[role="tab"][aria-selected="true"]').textContent, '空间')
  assert.equal(find('.wb-switcher').getAttribute('aria-label'), '切换空间，当前 Vora')
  const getItem = Storage.prototype.getItem
  const setItem = Storage.prototype.setItem
  Storage.prototype.getItem = () => { throw new Error('storage blocked') }
  Storage.prototype.setItem = () => { throw new Error('storage blocked') }
  try {
    await mount()
    assert.equal(find('[role="tab"][aria-selected="true"]').textContent, '今天', 'blocked storage falls back to today')
    assert.equal(document.querySelector('.wb-motto'), null, 'a failed motto leaves no line and no fallback text')
    assert.ok(find('.wb-day-title'))
    await tab('回顾')
    assert.ok(find('.wb-review-summary'), 'navigation works without storage')
  } finally {
    Storage.prototype.getItem = getItem
    Storage.prototype.setItem = setItem
  }
  // --- spaces: created from the switcher and from the empty page -----------------
  async function typeInto(field, value) {
    const prototype = field.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    await act(async () => {
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(field, value)
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await settle()
  }
  const dialog = () => document.querySelector('[role="dialog"]')
  const field = (label) => document.getElementById(find('.wb-field-label', label, dialog()).getAttribute('for'))
  const createButton = () => find('button', '创建', dialog())
  async function openCreateFromSwitcher() {
    menu = await openMenu(find('.wb-switcher'))
    assert.deepEqual(all('[role="menuitem"]', menu).map(text), ['新建空间'])
    await click(find('[role="menuitem"]', '新建空间', menu))
    assert.ok(dialog(), 'the switcher menu opens the dialog')
  }
  await mount()
  assert.equal(find('.wb-switcher').getAttribute('aria-label'), '切换空间，当前 Vora')
  await openCreateFromSwitcher()
  assert.equal(text(find('.wb-dialog-title')), '新建空间')
  assert.equal(document.activeElement, field('名称'), 'the dialog focuses its first field')
  assert.equal(createButton().disabled, true, 'name and key are required')
  await act(async () => { find('.wb-overlay').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })) })
  await settle()
  assert.ok(dialog(), 'an outside click never discards the form')
  await typeInto(field('名称'), '质量')
  await typeInto(field('编号前缀'), 'vor')
  assert.equal(field('编号前缀').value, 'VOR', 'keys are typed upper-case')
  assert.equal(text(find('.wb-field-note', undefined, dialog())), '编号形如 VOR-12，建后不能改')
  const spacesBefore = workbench.spaceSummaries().length
  await click(createButton())
  const keyError = find('.wb-field-error', undefined, dialog())
  assert.equal(text(keyError), 'VOR 已被其他空间使用')
  assert.equal(field('编号前缀').getAttribute('aria-invalid'), 'true')
  assert.ok(field('编号前缀').getAttribute('aria-describedby').split(' ').includes(keyError.id), 'the error describes the key field')
  await typeInto(field('编号前缀'), 'Q')
  assert.equal(field('编号前缀').getAttribute('aria-invalid'), null, 'editing the key clears its error')
  await click(createButton())
  assert.equal(text(find('.wb-field-error', undefined, dialog())), '用 2 到 10 位字母或数字，以字母开头')
  assert.equal(workbench.spaceSummaries().length, spacesBefore, 'refused creations write nothing')
  await typeInto(field('编号前缀'), 'QA')
  await typeInto(field(/^简介/), '测试用例与验收记录')
  await click(createButton())
  assert.equal(dialog(), null, 'a created space closes the dialog')
  const qa = workbench.spaceSummaries().find((space) => space.key === 'QA')
  assert.equal(qa.name, '质量')
  assert.equal(workbench.store.one('SELECT brief FROM spaces WHERE id = ?', qa.id).brief, '测试用例与验收记录')
  assert.equal(workbench.auditLog({ recordKind: 'space', recordId: qa.id })[0].actor_kind, 'human')
  assert.equal(find('.wb-switcher').getAttribute('aria-label'), '切换空间，当前 质量', 'the new space opens at once')
  assert.equal(text(find('.wb-empty-line')), '这个空间还没有工作项')
  const escapesBefore = hostEscapes.length
  await openCreateFromSwitcher()
  await typeInto(field('名称'), '草稿')
  await key(document.activeElement, 'Escape')
  assert.equal(dialog(), null)
  assert.equal(hostEscapes.length, escapesBefore, 'closing the dialog never reaches the host')
  assert.equal(document.activeElement, find('.wb-switcher'), 'focus returns to the switcher')
  assert.equal(focusVisibleOf(find('.wb-switcher')), true, 'a keyboard-chosen menu item hands focus back with a ring')
  // Menus hand focus back the way they were opened (KB-198).
  await openMenu(find('.wb-switcher'))
  await key(document.activeElement, 'Escape')
  assert.equal(document.querySelector('[role="menu"]'), null)
  assert.ok(document.activeElement === find('.wb-switcher'), 'Escape returns focus to the switcher')
  assert.equal(focusVisibleOf(find('.wb-switcher')), true, 'a keyboard-opened menu hands focus back with a ring')
  await pointerPress(find('.wb-switcher'))
  assert.ok(find('[role="menu"]'), 'a pointer press opens the menu')
  await key(document.activeElement, 'Escape')
  assert.ok(document.activeElement === find('.wb-switcher'), 'Escape returns focus to the switcher after a pointer open')
  assert.equal(focusVisibleOf(find('.wb-switcher')), false, 'Escape after a pointer open hands focus back without a ring')
  await openCreateFromSwitcher()
  assert.equal(field('名称').value, '', 'a reopened dialog starts empty')
  await click(find('button', '取消', dialog()))
  assert.equal(dialog(), null)
  assert.equal(workbench.spaceSummaries().length, spacesBefore + 1, 'cancelling writes nothing')

  // A fresh database has no space at all; the empty page is the way in.
  const emptyFixture = await createWorkbenchFixture({ empty: true })
  handle = createRpcHandler(emptyFixture.rpc)
  try {
    await mount()
    assert.equal(text(find('.wb-empty-text')), '还没有空间')
    await click(find('.wb-empty-page button', '新建空间'))
    await typeInto(field('名称'), 'Vora')
    await typeInto(field('编号前缀'), 'VOR')
    await click(createButton())
    assert.deepEqual(emptyFixture.workbench.spaceSummaries().map((space) => space.key), ['VOR'])
    assert.equal(find('.wb-switcher').getAttribute('aria-label'), '切换空间，当前 Vora')
    assert.equal(document.activeElement, main(), 'focus lands on the app once the empty page is gone')
  } finally {
    handle = createRpcHandler(fixture.rpc)
    await emptyFixture.close()
  }

  // --- customization: types and fields, cycle, tags and display names ----------
  async function choose(label, option) {
    await key(find(`[role="combobox"][aria-label="${label}"]`), 'Enter')
    await click(find('[role="option"]', option))
  }
  async function commit(input, value) {
    await act(async () => input.focus())
    await typeInto(input, value)
    await act(async () => input.blur())
    await settle()
  }
  const sheet = () => document.querySelector('.wb-customize')
  assert.ok(!WORKBENCH_CSS.includes('[data-state="open"] .wb-chevron'), 'an open dialog never flips the chevrons of the Selects inside it')
  // jsdom has no layout, so the stacking and clipping contract is read from the CSS.
  const layer = (name) => Number(new RegExp(`--wb-layer-${name}:(\\d+)`).exec(WORKBENCH_CSS)?.[1])
  assert.ok(layer('float') > layer('modal') && layer('modal') > layer('scrim'), 'menus and tooltips opened in a dialog sit above it and its scrim')
  for (const selector of ['.wb-menu{', '.wb-tooltip{']) assert.ok(WORKBENCH_CSS.includes(`${selector}z-index:var(--wb-layer-float)`), `${selector} uses the float layer`)
  // jsdom has no layout: menu widths are measured in the preview; here the rule itself is pinned.
  assert.ok(WORKBENCH_CSS.includes('min-width:max(8em,var(--radix-dropdown-menu-trigger-width'), 'menus fit their content, never narrower than the trigger')
  assert.doesNotMatch(WORKBENCH_CSS, /\.wb-menu\{[^}]*min-width:\d+px/, 'no fixed pixel floor that leaves short menus empty')
  assert.equal(WORKBENCH_CSS.match(/z-index:\d/g), null, 'every z-index comes from the layer tokens')
  assert.match(WORKBENCH_CSS, /min-height:0;overflow:clip;/, 'focus can never scroll the root and shift its dialogs')
  assert.match(WORKBENCH_CSS, /\.wb-bar\{[^}]*container:bar\/inline-size/, 'the bar measures the width left after the window-control clearance')
  const saveState = () => text(find('.wb-customize-state'))
  const pane = () => find('.wb-customize-pane[data-state="active"]')
  const typePane = () => find('.wb-type-pane[data-state="active"]')
  const labelled = (label, scope = sheet()) => document.getElementById(find('label', label, scope).getAttribute('for'))
  const switchFor = (label, scope) => document.querySelector(`[role="switch"][aria-labelledby="${find('.wb-setting-label', label, scope).id}"]`)
  const definition = (kind, match) => workbench.listDefinitions()[kind].find(match)
  // Editable names live in inputs, which carry no text of their own.
  function defRow(name) {
    const row = all('.wb-def-row', pane()).find((entry) => all('input', entry).some((input) => input.value === name))
    assert.ok(row, `missing definition row ${name}`)
    return row
  }
  await mount()
  const customizeButton = byLabel('自定义')
  await act(async () => customizeButton.focus())
  await click(customizeButton)
  assert.ok(sheet(), 'the top bar opens the customize dialog')
  assert.equal(text(find('.wb-dialog-title', undefined, sheet())), '自定义')
  assert.deepEqual(all('[role="tab"]', find('[role="tablist"][aria-label="自定义内容"]')).map(text), ['类型', '周期', '必填', '标签', '执行者', '显示名'])
  await act(async () => { find('.wb-overlay').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })) })
  await settle()
  assert.ok(sheet(), 'an outside click never closes customization')

  // Built-in types stay enabled; an issue type always requires verification.
  assert.equal(find('.wb-type-tab[data-state="active"] .wb-type-name').textContent, '任务')
  assert.equal(switchFor('启用', typePane()).disabled, true, 'a built-in type cannot be disabled')
  await tab(/^缺陷/)
  assert.equal(switchFor('完成前必须验证', typePane()).disabled, true)
  assert.deepEqual(all('.wb-field-static', typePane()).map(text), ['严重度', '根因'], 'issue columns are listed as built-in')

  // A new type, a select field, then required and hidden.
  await tab('新建类型')
  assert.equal(find('button', '创建', typePane()).disabled, true)
  await typeInto(labelled('类型名称', typePane()), '需求')
  await click(find('button', '创建', typePane()))
  const feature = definition('types', (type) => type.name === '需求')
  assert.equal(feature.base, 'normal')
  assert.equal(find('.wb-type-tab[data-state="active"] .wb-type-name').textContent, '需求', 'the created type opens')
  assert.equal(saveState(), '已保存')
  await typeInto(labelled('新字段名称', typePane()), '渠道')
  await choose('格式', '单选')
  assert.equal(find('button', '添加字段', typePane()).disabled, true, 'a select field needs options')
  await typeInto(labelled('选项', typePane()), 'Web、iOS、Web')
  await click(find('button', '添加字段', typePane()))
  assert.deepEqual(definition('types', (type) => type.id === feature.id).fields, [{ key: 'field1', label: '渠道', kind: 'select', required: false, hidden: false, options: ['Web', 'iOS'] }])
  await choose('渠道 的要求', '必填')
  assert.equal(definition('types', (type) => type.id === feature.id).fields[0].required, true)
  await commit(find('input[aria-label="字段名称"]', undefined, typePane()), '来源渠道')
  assert.equal(definition('types', (type) => type.id === feature.id).fields[0].label, '来源渠道')
  await commit(find('input[aria-label="来源渠道 的选项"]', undefined, typePane()), 'Web、iOS、Android')
  assert.deepEqual(definition('types', (type) => type.id === feature.id).fields[0].options, ['Web', 'iOS', 'Android'])
  await choose('来源渠道 的要求', '隐藏')
  assert.deepEqual(definition('types', (type) => type.id === feature.id).fields[0], { key: 'field1', label: '来源渠道', kind: 'select', required: false, hidden: true, options: ['Web', 'iOS', 'Android'] })
  await typeInto(labelled('新字段名称', typePane()), '验收人')
  await click(find('button', '添加字段', typePane()))
  assert.equal(definition('types', (type) => type.id === feature.id).fields[1].key, 'field2', 'keys stay unique and stable')
  // A stale version is refused whole and the latest definition is loaded.
  const latest = definition('types', (type) => type.id === feature.id)
  await unseenElsewhere(
    () => workbench.updateType({ typeId: feature.id, expectedVersion: latest.version, patch: { name: '需求单' } }, actors.ui),
    () => choose('验收人 的要求', '必填'))
  assert.equal(saveState(), '保存失败')
  assert.equal(text(find('.wb-customize-notice')), '已被其他操作修改，已载入最新内容')
  assert.equal(definition('types', (type) => type.id === feature.id).fields[1].required, false, 'nothing is written on a conflict')
  assert.equal(find('.wb-type-tab[data-state="active"] .wb-type-name').textContent, '需求单')
  await click(switchFor('启用', typePane()))
  assert.equal(definition('types', (type) => type.id === feature.id).enabled, false)
  assert.match(text(find('.wb-type-tab[data-state="active"] .wb-type-note')), /已停用/)
  assert.ok(!(await handle('space/get', { spaceId: definition('spaces', (space) => space.key === 'VOR').id })).value.types.some((type) => type.id === feature.id), 'a disabled type leaves the space filters')

  // Cycle settings save on change; a refused value never reaches the store.
  await tab('周期')
  await choose('周期长度', '2 周')
  assert.equal(workbench.getSettings().settings.cycleWeeks, 2)
  assert.equal(saveState(), '已保存')
  await choose('一天的分界', '05:30')
  assert.equal(workbench.getSettings().settings.dayStartsAt, '05:30')
  await click(switchFor('期末提示', pane()))
  assert.equal(workbench.getSettings().settings.reviewReminder, false)
  await unseenElsewhere(
    () => workbench.updateSettings({ expectedVersion: workbench.getSettings().version, patch: { carryAlertThreshold: 3 } }, actors.ui),
    () => choose('周期长度', '3 周'))
  assert.equal(workbench.getSettings().settings.cycleWeeks, 2, 'a stale settings write is refused')
  assert.equal(text(find('[role="combobox"][aria-label="带入几次后提醒"]')), '3 次', 'the latest settings are loaded')

  // Required dates are switched here and enforced by the model.
  await tab('必填')
  await click(switchFor('工作项必须有计划日期', pane()))
  assert.equal(workbench.getSettings().settings.requirePlannedDate, true)
  await click(switchFor('项目必须有目标日', pane()))
  assert.equal(workbench.getSettings().settings.requireProjectTargetDate, true)
  await click(switchFor('工作项必须有计划日期', pane()))
  await click(switchFor('项目必须有目标日', pane()))
  assert.equal(workbench.getSettings().settings.requirePlannedDate, false)
  assert.equal(workbench.getSettings().settings.requireProjectTargetDate, false)

  // Tags: create, count, rename everywhere, archive and restore.
  await tab('标签')
  await typeInto(labelled('标签名称', pane()), '前端')
  await key(labelled('标签名称', pane()), 'Enter', { isComposing: true })
  assert.equal(definition('tags', (tag) => tag.label === '前端'), undefined, 'Enter that confirms an IME candidate submits nothing')
  await key(labelled('标签名称', pane()), 'Enter')
  assert.ok(definition('tags', (tag) => tag.label === '前端'), 'Enter submits the inline form')
  noNativeSelect()
  await typeInto(labelled('标签名称', pane()), '前端')
  await click(find('button', '新建标签', pane()))
  assert.match(text(find('.wb-add-error', undefined, pane())), /已存在/)
  // An open item on the today list, so the detail can be opened from there.
  const tagged = workbench.today().planned.find((entry) => entry.status !== 'done')
  workbench.updateItem({ itemId: tagged.id, expectedVersion: item(tagged.id).version, patch: { tags: ['前端'] } }, actors.eva)
  await poke()
  assert.equal(text(defRow('前端').querySelector('.wb-num')), '1 项', 'usage follows outside writes')
  const draftField = find('input[aria-label="标签名称"]', undefined, defRow('前端'))
  await act(async () => draftField.focus())
  await typeInto(draftField, '客户')
  workbench.createTag({ label: '后端' }, actors.ui)
  await poke()
  assert.equal(draftField.value, '客户', 'an outside reload never discards typing')
  await typeInto(draftField, '客户端')
  await act(async () => draftField.blur())
  await settle()
  assert.equal(item(tagged.id).tags[0], '客户端')
  await click(byLabel('归档标签 客户端'))
  assert.equal(text(find('.wb-archived', /已归档的标签/, pane()).querySelector('.wb-def-row .wb-secondary')), '客户端')
  await click(byLabel('恢复标签 客户端'))
  assert.equal(definition('tags', (tag) => tag.label === '客户端').archivedAt, null)
  // A draft begun before an outside rename keeps the version it began on, so
  // it is refused instead of overwriting the rename (KB-174).
  const backend = definition('tags', (tag) => tag.label === '后端')
  const staleField = find('input[aria-label="标签名称"]', undefined, defRow('后端'))
  await act(async () => staleField.focus())
  await typeInto(staleField, '本地草稿')
  workbench.updateTag({ tagId: backend.id, expectedVersion: backend.version, patch: { label: '服务端' } }, actors.ui)
  await poke()
  assert.equal(staleField.value, '本地草稿', 'the reload keeps the draft on screen')
  await act(async () => staleField.blur())
  await settle()
  assert.deepEqual([definition('tags', (tag) => tag.id === backend.id).label, definition('tags', (tag) => tag.id === backend.id).version], ['服务端', backend.version + 1], 'the stale draft writes nothing')
  assert.match(text(staleField.closest('.wb-commit')), /已被其他操作修改/)
  assert.equal(saveState(), '保存失败')

  // Executors: the same list of names, where「我」and DSH are built in.
  await tab('执行者')
  assert.deepEqual(all('.wb-def-list[aria-label="执行者"] input', pane()).map((node) => node.value), workbench.listDefinitions().executors.map((executor) => executor.label))
  assert.equal(text(defRow('DSH').querySelector('.wb-def-meta')), '内置', 'built-in executors cannot be archived')
  assert.equal(defRow('DSH').querySelector('button'), null)
  await typeInto(labelled('执行者名称', pane()), 'Cursor')
  await click(find('button', '新建执行者', pane()))
  const cursorAgent = definition('executors', (executor) => executor.label === 'Cursor')
  assert.ok(cursorAgent, 'a new executor is saved')
  assert.equal(text(defRow('Cursor').querySelector('.wb-num')), '0 项')
  await click(byLabel('归档执行者 Cursor'))
  assert.equal(text(find('.wb-archived', /已归档的执行者/, pane()).querySelector('.wb-def-row .wb-secondary')), 'Cursor')
  assert.notEqual(definition('executors', (executor) => executor.id === cursorAgent.id).archivedAt, null)

  // Display names: spaces and resolutions.
  await tab('显示名')
  await commit(find('input[aria-label="LIFE 的名称"]'), '日常')
  assert.equal(definition('spaces', (space) => space.key === 'LIFE').name, '日常')
  await click(byLabel('归档空间 Vora'))
  assert.match(text(find('.wb-row-error', undefined, pane())), /不能归档/, 'open work keeps a space from being archived')
  assert.equal(definition('spaces', (space) => space.key === 'VOR').archivedAt, null)
  await click(byLabel('归档空间 质量'))
  assert.notEqual(definition('spaces', (space) => space.key === 'QA').archivedAt, null)
  assert.ok(find('.wb-archived', /已归档的空间/, pane()))
  await click(byLabel('恢复空间 质量'))
  assert.equal(definition('spaces', (space) => space.key === 'QA').archivedAt, null)
  assert.equal(document.querySelector('button[aria-label="归档结局 不做"]'), null, 'built-in resolutions are never archived')
  await commit(find('input[aria-label="结局 不做 的显示名"]'), '放弃')
  assert.equal(definition('resolutions', (resolution) => resolution.id === 'wont_do').label, '放弃')
  await commit(find('input[aria-label="结局 放弃 的显示名"]'), '完成')
  assert.match(text(find('input[aria-label="结局 放弃 的显示名"]').closest('.wb-def-row')), /已存在/, 'two resolutions never share a label')
  assert.equal(definition('resolutions', (resolution) => resolution.id === 'wont_do').label, '放弃')
  await typeInto(labelled('结局显示名', pane()), '搁置')
  await click(find('button', '新增结局', pane()))
  const shelved = definition('resolutions', (resolution) => resolution.label === '搁置')
  assert.deepEqual([shelved.outcome, shelved.appliesTo, shelved.builtin], ['not_achieved', 'work', false])
  await click(byLabel('归档结局 搁置'))
  assert.notEqual(definition('resolutions', (resolution) => resolution.id === shelved.id).archivedAt, null)
  noNativeSelect()

  const escapesBeforeCustomize = hostEscapes.length
  await key(document.activeElement, 'Escape')
  assert.equal(sheet(), null)
  assert.equal(hostEscapes.length, escapesBeforeCustomize, 'closing customization never reaches the host')
  assert.equal(document.activeElement, byLabel('自定义'), 'focus returns to the top bar button')
  assert.equal(focusVisibleOf(byLabel('自定义')), true, 'a keyboard-opened dialog hands focus back with a ring')
  await pointerClick(byLabel('自定义'))
  assert.equal(document.activeElement, sheet(), 'a pointer open focuses the panel, not its first tab')
  await key(document.activeElement, 'Escape')
  assert.equal(document.activeElement, byLabel('自定义'))
  assert.equal(focusVisibleOf(byLabel('自定义')), false, 'after a pointer open the button takes focus back without a ring')
  assert.equal(workbench.auditLog({ recordKind: 'type', recordId: feature.id })[0].actor_kind, 'human')

  // Renamed definitions reach every page: the switcher, menus and the detail.
  await tab('今天')
  const renamedMenu = await openMenu(find('.wb-row-status'))
  assert.ok(all('[role="menuitem"]', renamedMenu).some((node) => text(node) === '放弃'), 'the status menu reads the renamed resolution')
  await key(document.activeElement, 'Escape')
  await click(find('.wb-row-main', new RegExp(item(tagged.id).title)))
  assert.deepEqual(all('.wb-detail .wb-tag').map(text), ['客户端'], 'the detail lists the item tags')
  await click(byLabel('关闭详情'))
  await tab('空间')
  const switcherMenu = await openMenu(find('.wb-switcher'))
  assert.ok(all('[role="menuitemradio"]', switcherMenu).some((node) => text(node).startsWith('日常')), 'the switcher shows the new space name')
  await key(document.activeElement, 'Escape')
  noNativeSelect()
  // No focus rings (U-034): nothing draws an outline or glow on focus; a text field only darkens its own border to muted.
  const rings = [...WORKBENCH_CSS.matchAll(/([^{}]*:focus(?:-visible|-within)?[^{}]*)\{([^}]*)\}/g)].filter(([, , body]) => /(?:^|;)\s*outline:\s*(?!none)/.test(body) || /box-shadow/.test(body))
  assert.deepEqual(rings.map(([, selector]) => selector.trim()), [], 'the workbench draws no focus ring')
  assert.match(WORKBENCH_CSS, /\.dshp-workbench \.wb-input:focus,\.dshp-workbench \.wb-textarea:focus\{border-color:var\(--wb-t2\)\}/, 'a text field marks focus with its border only')
  assert.deepEqual(consoleErrors, [], 'no React or runtime errors')
  console.log('workbench client: loader, activation focus, motto, today lists and chips, row and detail transitions, advice retry and busy states with pool picks, priority flags and menu, space switcher, project, status and executor filters with priority and executor groups, type counts, Radix Select layers, checklist, review pass/fail, conflicts, live updates without remount, deletion notice, read retry, Esc layering, narrow sheet, cycle confirmation with per-space achieved counts, review drafts saved on every edit that survive a reload, retry a failed save and lose a race visibly, versioned decisions that go stale on external changes, rollback and paused projects, no triage entry, defect detail with on-device review, space creation, and customization of types, fields, cycle settings, tags, executors, spaces and resolutions passed')
} finally {
  await act(async () => root.unmount())
  for (const cleanup of cleanups.reverse()) cleanup()
  await fixture.close()
  console.error = originalError
  dom.window.close()
}
