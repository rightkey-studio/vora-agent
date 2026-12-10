import { assistantAppsFixture } from './assistant-apps-fixture.mjs'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { HealthStore } from '../packages/dsh-health/dsh/store.js'
import { HealthDomain } from '../packages/dsh-health/dsh/domain.js'
import { HealthCoordinator, createHealthRpcHandler } from '../packages/dsh-health/dsh/index.js'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import { TrainingDetails } from '../packages/dsh-health/dsh/training-view.js'
import { NutritionDetails } from '../packages/dsh-health/dsh/nutrition-view.js'
import { renderToStaticMarkup } from 'react-dom/server'
import { progressValue, nutrientProgress } from '../packages/dsh-health/dsh/progress.js'
import { CSS } from '../packages/dsh-health/dsh/styles.js'

assert.deepEqual(progressValue(3, 6), { ratio: .5, percent: 50, over: false })
assert.deepEqual(progressValue(9, 6), { ratio: 1, percent: 150, over: true })
for (const target of [0, null, undefined, '', -1, Infinity]) assert.equal(progressValue(3, target).ratio, null)
assert.equal(progressValue(null, 100).ratio, null, 'unknown is not zero')
assert.equal(progressValue(0, 100).ratio, 0)
assert.equal(nutrientProgress('25', { comparator: 'max', upper: '20' }).over, true)
assert.equal(nutrientProgress('25', { comparator: 'min', value: '20' }).over, false)
assert.equal(nutrientProgress('25', { comparator: 'range', lower: '20', upper: '30' }).over, false)
assert.equal(nutrientProgress('31', { comparator: 'range', lower: '20', upper: '30' }).over, true)

const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: 'http://localhost/', pretendToBeVisual: true })
for (const key of ['window', 'document', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'NodeFilter', 'DocumentFragment', 'Event', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'MutationObserver', 'getComputedStyle']) globalThis[key] = dom.window[key]
for (const key of Object.getOwnPropertyNames(dom.window).filter(key => /^(HTML.*Element|SVGElement|PointerEvent|FocusEvent)$/.test(key))) globalThis[key] = dom.window[key]
globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window)
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window)
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
globalThis.IntersectionObserver = class { observe() {} disconnect() {} }
// Scripted focus is recorded so a test can read whether focus came back with a ring (KB-198).
// Focusing the element that already has focus changes nothing in a browser, so it is not recorded.
const focusCalls = []
const nativeFocus = HTMLElement.prototype.focus
HTMLElement.prototype.focus = function (options) {
  if (this !== document.activeElement) focusCalls.push({ element: this, options })
  return nativeFocus.call(this, options)
}
const focusVisibleOf = element => focusCalls.findLast(entry => entry.element === element)?.options?.focusVisible
HTMLElement.prototype.scrollIntoView = function () { if (this.matches('[data-date],[data-health-month]')) throw new Error('Calendar must not scroll ancestor surfaces') }
HTMLElement.prototype.hasPointerCapture = () => false
HTMLElement.prototype.setPointerCapture = function () {}
HTMLElement.prototype.releasePointerCapture = function () {}
// The client reads "today" from the wall clock. Pin it to mid-month, month end, a Saturday month end (the next grid starts on
// the 1st and drops it), a Sunday month end, year end, a Saturday year end and a leap day; CLI arguments replace this list.
const PINNED_TODAYS = process.argv.length > 2 ? process.argv.slice(2) : ['2026-10-15', '2026-09-30', '2026-10-31', '2026-05-31', '2026-12-31', '2022-12-31', '2028-02-29']
const RealDate = Date, isoDay = value => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
let clockOffset = 0
const clockNow = () => RealDate.now() + clockOffset
globalThis.Date = new Proxy(RealDate, {
  construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [clockNow()], newTarget),
  apply: () => new RealDate(clockNow()).toString(),
  get: (target, property, receiver) => property === 'now' ? clockNow : Reflect.get(target, property, receiver),
})
function pinToday(date) {
  const [year, month, day] = date.split('-').map(Number), noon = new RealDate(year, month - 1, day, 12)
  assert.equal(isoDay(noon), date, `Pinned today must be a valid YYYY-MM-DD: ${date}`)
  clockOffset = noon.getTime() - RealDate.now()
}
const require = createRequire(import.meta.url), React = require('react'), { createRoot } = require('react-dom/client'), { act } = React
let client
window.__ModuleLoader__ = { load({ factory }) { client = factory(require) } }
// Exercise the exact Loader artifact, including the DayPicker default Select adapter.
new Function('window', await readFile(new URL('../packages/dsh-health/dsh/client.js', import.meta.url), 'utf8'))(window)
assert.equal(client.trainingMetric({ completedSets: 12, plannedSets: 0, sessionCount: 1 }, 20).ratio, .6)
assert.equal(client.trainingMetric({ completedSets: 12, plannedSets: 0, sessionCount: 1 }, 20).label, '12组')
assert.equal(client.trainingMetric({ completedSets: 8, plannedSets: 16, sessionCount: 1 }, 20).ratio, .5)
assert.equal(client.trainingMetric({ completedSets: 20, plannedSets: 16, sessionCount: 1 }, 20).label, '20/16组')
assert.equal(client.trainingMetric({ completedSets: 0, plannedSets: 0, sessionCount: 1, unknownSets: true }, 20).label, '组数未记')
assert.equal(client.trainingMetric({ completedSets: 8, unknownSets: true, sessionCount: 1 }, 20).label, '8+组')
assert.equal(client.trainingMetric({ completedSets: 0, plannedSets: 0, inferredCount: 1 }, 20), null)
assert.equal(client.trainingMetric({ status: 'rest', completedSets: 0, sessionCount: 1 }, 20), null)
assert.deepEqual(client.calendarRange('2026-09'), { from: '2026-08-30', to: '2026-10-10' })
assert.equal(client.calendarRange('1900-01').from, '1900-01-01')
assert.equal(client.calendarRange('2199-12').to, '2199-12-31')
assert.deepEqual(client.calendarRange('2028-02'), { from: '2028-01-30', to: '2028-03-11' })
assert.equal(client.lunarLabel(new Date(2026, 8, 25)), '十五')
assert.equal(client.lunarLabel(new Date(2026, 8, 11)), '八月')
const assistantApps = await assistantAppsFixture(window)
const summary = { plannedSets: 6, completedSets: 3 }
const nutrition = { known: { protein_g: '25', carbohydrate_g: '60' }, covered: { protein_g: 1, carbohydrate_g: 2 }, unknownItems: 0, targets: { protein_g: { value: '50' }, carbohydrate_g: { value: '100' } } }
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
const find = (selector, text) => { const el = [...document.querySelectorAll(selector)].find(el => text === undefined || el.textContent.trim() === text); assert.ok(el, `Missing ${selector} ${text}`); return el }
// click() is a keyboard activation (detail 0); a pointer click counts the presses.
const click = async el => { await act(async () => el.click()); await settle() }
const pointerClick = async el => { await act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))); await settle() }
const key = async (el, key) => { await act(async () => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))); await settle() }
const renderTraining = training => new JSDOM(renderToStaticMarkup(React.createElement(TrainingDetails, { training }))).window.document
const legacy = { name: '自重深蹲', sets: Array.from({ length: 4 }, () => ({ reps: 30, status: 'completed', note: '自重' })) }
const shoulder = { name: '三角肌中束（水瓶）', sets: [{ count: 4, reps: 30, status: 'completed' }] }
const legacyData = { sessions: [{ status: 'completed', items: [legacy, shoulder] }] }
const snapshot = JSON.stringify(legacyData)
const projection = renderTraining(legacyData)
assert.equal(projection.querySelector('.dshp-health-dose').textContent, '4 组 × 30 次 · 自重')
for (const part of ['肩', '腿']) assert.equal([...projection.querySelectorAll('[role="checkbox"]')].find(x => x.textContent === part).getAttribute('aria-checked'), 'true')
assert.equal(JSON.stringify(legacyData), snapshot, 'legacy presentation must not mutate records')
const planned = { status: 'planned', items: [{ ...legacy, sets: [{ count: 6, reps: 30, status: 'planned' }] }] }
const paired = renderTraining({ plans: [planned], sessions: [legacyData.sessions[0]] })
assert.equal(paired.querySelectorAll('.dshp-health-action-row').length, 2)
assert.match(paired.querySelector('.dshp-health-completion').textContent, /4 \/ 6 组/)
const ambiguous = renderTraining({ plans: [planned, planned], sessions: [legacyData.sessions[0]] })
assert.equal(ambiguous.querySelectorAll('.dshp-health-action-row').length, 4, 'ambiguous plans remain separate')
const unconfirmed = renderTraining({ sessions: [{ ...legacyData.sessions[0], evidence: { basis: 'inferred' } }] })
assert.equal(unconfirmed.querySelectorAll('[aria-checked="true"]').length, 0)
assert.equal(unconfirmed.querySelectorAll('.dshp-health-set-dots').length, 0)
const partial = new JSDOM(renderToStaticMarkup(React.createElement(NutritionDetails, { meals: { summary: { known: { protein_g: '25' }, targets: { protein_g: { value: '20' } }, missing: { protein_g: ['未知食材'] } } } }))).window.document
assert.equal(partial.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'), '100')
assert.match(partial.querySelector('[role="progressbar"]').getAttribute('aria-valuetext'), /已知摄入.*125%/)
assert.match(partial.body.textContent, /营养摄入/)
assert.doesNotMatch(partial.body.textContent, /已知小计|每日小计/)
assert.match(partial.querySelector('.dshp-health-nutrient-goal').textContent, /20 g/)
assert.match(projection.querySelector('.dshp-health-energy-value').textContent, /待估算/)
const energySession = { status: 'completed', items: [], energyEstimate: { weightKg: '70', weightDate: '2026-09-28', weightSource: '用户实报', segments: [{ activity: '抗阻', minutesMin: '40', minutesMax: '60', durationBasis: 'estimated', met: '3.5', metSource: '2024 Compendium 02054', assumptions: '按节奏和休息估算' }] } }
assert.match(renderTraining({ sessions: [energySession] }).querySelector('.dshp-health-energy-value').textContent, /≈ 117–175 kcal/)
assert.match(renderTraining({ sessions: [energySession, { status: 'in_progress', items: [] }] }).querySelector('.dshp-health-training-energy').textContent, /部分已知/)
assert.match(renderTraining({ sessions: [{ ...energySession, evidence: { basis: 'inferred' } }] }).querySelector('.dshp-health-energy-value').textContent, /待估算/)
assert.equal(renderTraining({ sessions: [{ status: 'rest', items: [] }] }).querySelector('.dshp-health-energy-value').textContent, '0 kcal')
assert.equal(projection.querySelector('.dshp-health-training-stats').children.length, 3)
assert.equal(projection.querySelector('.dshp-health-training-stats .dshp-health-training-energy')?.getAttribute('aria-label'), '训练消耗')
assert.equal(projection.querySelectorAll('.dshp-health-training-energy').length, 1)
const foodData = { intakes: [
  { mealType: 'lunch', items: [
    { name: '挂面', quantity: '150', unit: 'g', nutrients: { carbohydrate_g: '111.6', sodium_mg: '0' }, note: '干重，标签折算' },
    { name: '鸡蛋', quantity: '1', unit: '个', nutrients: { protein_g: '6' }, estimated: true },
    { name: '酱料', nutrients: { sodium_mg: '999' }, nutritionExcluded: '主动不计' },
    { name: '未食用食物', status: 'not_consumed', quantity: '20', unit: 'g', nutrients: { protein_g: '3' } },
  ] },
  { mealType: 'dinner', evidence: { basis: 'inferred' }, items: [{ name: '待确认食物', quantity: '30', unit: 'g' }] },
], plans: [{ id: 'food-plan', mealType: 'snack', items: [{ name: '计划食物', quantity: '40', unit: 'g' }] }] }
const foodSnapshot = JSON.stringify(foodData)
const foods = new JSDOM(renderToStaticMarkup(React.createElement(NutritionDetails, { meals: foodData }))).window.document
const foodRows = [...foods.querySelectorAll('.dshp-health-food')]
assert.equal(foodRows.length, 6)
assert.deepEqual([...foodRows[0].querySelectorAll('td')].map(cell => cell.textContent), ['—', '—', '111.6', '—', '—', '0'], 'already portion-scaled nutrients must not be multiplied; unknown and zero remain distinct')
assert.match(foodRows[0].textContent, /150 g/)
assert.match(foodRows[1].textContent, /1 个/)
assert.ok(foodRows[1].querySelector('[aria-label="营养估算"]'))
assert.doesNotMatch(foodRows[1].textContent, /50 g/, 'egg net weight must not be invented')
assert.ok([...foodRows[2].querySelectorAll('td')].every(cell => cell.textContent === '未计'))
assert.match(foodRows[2].textContent, /未计入/)
assert.equal(foodRows[2].querySelector('[title]').title, '主动不计')
for (const [index, state] of [[3, '未食用'], [4, '待确认'], [5, '计划']]) assert.match(foodRows[index].textContent, new RegExp(state))
assert.equal(foods.querySelector('[aria-label="食物营养明细"]').tabIndex, 0)
assert.equal(JSON.stringify(foodData), foodSnapshot, 'nutrition detail must not alter ledger snapshots')
assert.equal(foods.querySelector('.dshp-health-food-source,.dshp-health-food-state,.dshp-health-food-legend'), null, 'notes and metadata must not occupy extra rows')
assert.ok(foods.querySelector('[aria-label="营养明细说明"]'))
assert.equal(foodRows[0].querySelector('th').textContent, '能量 kcal')
const shares = new JSDOM(renderToStaticMarkup(React.createElement(NutritionDetails, { meals: {
  summary: { known: { energy_kcal: '1000' } }, intakes: [{ items: [
    { name: '食物', nutrients: { energy_kcal: '250' } },
    { name: '零能量', nutrients: { energy_kcal: '0' } },
    { name: '未记录' },
    { name: '未计', nutritionExcluded: '不计入', nutrients: { energy_kcal: '250' } },
    { name: '未食用', status: 'not_consumed', nutrients: { energy_kcal: '250' } },
  ] }], plans: [{ items: [{ name: '计划', nutrients: { energy_kcal: '250' } }] }],
} }))).window.document
assert.deepEqual([...shares.querySelectorAll('.dshp-health-food-share')].map(el => el.textContent.trim()), ['25.0%', '0.0%'], 'only consumed, counted food contributes to the known daily energy subtotal')
assert.equal(foods.querySelector('.dshp-health-food-share'), null, 'missing denominator must not manufacture an energy share')

const bodyIcons = renderTraining({ sessions: [{ status: 'completed', items: [
  { name: '直臂下压', bodyParts: ['背'], sets: [] }, { name: '蝴蝶机后束', bodyParts: ['肩'], sets: [] }, { name: '屈臂动作', bodyParts: ['臂'], sets: [] },
  { name: '划船', bodyParts: ['核心'], sets: [] }, { name: '未命名动作', bodyParts: [], sets: [] },
] }] })
assert.deepEqual([...bodyIcons.querySelectorAll('.dshp-health-action-parts')].map(el => el.textContent), ['背', '肩', '臂', '核心', ''], 'explicit body parts override name inference; unknown stays unknown')
assert.equal(bodyIcons.querySelectorAll('.dshp-health-parts svg').length, 7)
assert.equal(bodyIcons.querySelectorAll('.dshp-health-action-parts svg').length, 4)
async function checkCalendarFlow(date) {
  pinToday(date)
  const [year, month, day] = date.split('-').map(Number), nextDate = isoDay(new RealDate(year, month - 1, day + 1))
  const detail = { date, training: { summary }, meals: { summary: nutrition, intakes: [{ id: 'meal', items: [{ id: 'one', name: '测试食材' }, { id: 'two', name: '测试食材二' }] }] }, body: {}, goals: {} }
  const root = createRoot(document.getElementById('app')), cleanups = [], writes = []
  let App, failDay = false, failRange = false, pendingRanges = null, liveRpc, store
  const tempRoot = mkdtempSync(join(tmpdir(), 'health-client-flow-'))
  try {
    await act(async () => client.apply({ inject(_, run) { run({ effect(fn) { const cleanup = fn(); if (cleanup) cleanups.push(cleanup) }, assistantApps: { ...assistantApps, register(app) { App = app.component; root.render(React.createElement(app.component, { active: true })); return () => {} } }, connection: { rpc: { async call(channel, endpoint, payload) {
      if (liveRpc) return liveRpc(endpoint, payload)
      if (endpoint === 'changes/version') return { ok: true, value: { cursor: 0 } }
      if (endpoint === 'calendar/range') {
        if (pendingRanges) return new Promise(resolve => pendingRanges.push({ resolve, payload }))
        if (failRange) return { ok: false, error: { message: '日历读取失败' } }
        return { ok: true, value: { days: [{ date, training: { completedSets: 12, plannedSets: 0, sessionCount: 1, status: 'completed' } }] } }
      }
      if (endpoint === 'day/get' && failDay) return { ok: false, error: { message: '读取失败' } }
      if (endpoint === 'day/get') return { ok: true, value: { ...detail, date: payload.date } }
      writes.push({ endpoint, payload }); return { ok: false, error: { message: 'Unexpected write' } }
    } } } }) } }))
    await settle()
    const calendar = find('.dshp-health-calendar-surface')
    assert.equal(calendar.querySelectorAll('.rdp-month').length, 1)
    assert.equal(calendar.querySelectorAll('button[data-date]').length, 42)
    assert.equal(calendar.querySelectorAll('.rdp-weekday')[0].textContent, '周日')
    assert.match(find(`[data-date="${date}"] .dshp-health-training-meter`).textContent, /12组/)
    assert.equal(find(`[data-date="${date}"] .dshp-health-training-meter`).getAttribute('role'), 'img', 'unplanned volume is not target progress')
    const heading = find('.dshp-health-month-label').textContent
    await act(async () => calendar.dispatchEvent(new Event('scroll', { bubbles: true })))
    assert.equal(find('.dshp-health-month-label').textContent, heading, 'scroll does not change month')
    await click(find('[aria-label="下一月"]'))
    assert.notEqual(find('.dshp-health-month-label').textContent, heading)
    assert.equal(calendar.querySelectorAll('.rdp-month').length, 1)
    await click(find('button', '今天'))
    assert.equal(find('.dshp-health-month-label').textContent, heading)
    pendingRanges = []
    await click(find('[aria-label="下一月"]'))
    await click(find('[aria-label="上一月"]'))
    assert.equal(pendingRanges.length, 2)
    const requests = pendingRanges
    pendingRanges = null
    await act(async () => requests[1].resolve({ ok: true, value: { days: [{ date, training: { status: 'rest' } }] } }))
    await settle()
    await act(async () => requests[0].resolve({ ok: true, value: { days: [{ date, training: { status: 'skipped' } }] } }))
    await settle()
    assert.match(find(`[data-date="${date}"]`).textContent, /休息/)
    assert.doesNotMatch(find(`[data-date="${date}"]`).textContent, /未练/, 'late month response cannot overwrite current data')
    failRange = true
    await click(find('[aria-label="下一月"]'))
    assert.match(find('[role="alert"]').textContent, /记录加载失败/)
    assert.equal(calendar.querySelectorAll('button[data-date]').length, 42, 'read failure preserves calendar navigation')
    failRange = false
    await click(find('button', '重试'))
    assert.equal(document.querySelector('[role="alert"]'), null)
    await click(find('button', '今天'))
    const outside = find('button[data-outside="true"]')
    const outsideDate = outside.dataset.date
    await click(outside)
    assert.ok(find('.dshp-health-day-navigation time').dateTime === outsideDate)
    await click(find('[aria-label="关闭日期详情"]'))
    await click(find('button', '今天'))
    const dayButton = find(`[data-date="${date}"]`)
    await act(async () => dayButton.focus())
    await key(dayButton, 'ArrowRight')
    assert.equal(document.activeElement.dataset.date, nextDate, 'DayPicker owns keyboard navigation')
    assert.equal(find('.dshp-health-month-label').textContent, `${nextDate.slice(0, 4)}年${Number(nextDate.slice(5, 7))}月`, 'focus crossing a month end shows that month')
    await click(find('button', '今天'))
    failDay = true
    await click(find(`[data-date="${date}"]`))
    assert.match(find('[role="dialog"] [role="alert"]').textContent, /读取失败/)
    failDay = false
    await click(find('button', '重试'))
    assert.equal(document.querySelectorAll('[role="tab"],input,textarea,select').length, 0)
    assert.equal(document.querySelectorAll('.dshp-health-detail-panel').length, 2)
    assert.equal(find('[aria-label="蛋白质摄入进度"]').getAttribute('aria-valuenow'), '50')
    assert.equal(writes.length, 0)
    store = new HealthStore(join(tempRoot, 'health.sqlite'))
    const health = new HealthDomain(store)
    liveRpc = createHealthRpcHandler(new HealthCoordinator(health))
    const training = health.saveFact('training_actual', { date, requestId: 'ui-training', items: [
      { name: '高位下拉', bodyParts: ['背'], sets: [{ count: 4, repsMin: 8, repsMax: 12, weightMode: 'unknown', status: 'completed' }] },
      { name: '绳索后束', bodyParts: ['肩'], sets: [{ count: 4, reps: 10, status: 'completed' }] },
      { name: '二头弯举', bodyParts: ['臂'], sets: [{ count: null, status: 'completed' }] },
    ] })
    const plan = health.saveFact('meal_plan', { date, requestId: 'ui-plan', mealType: 'dinner', items: [{ name: '测试燕麦', quantity: '100', unit: 'g', nutrients: { protein_g: '10', carbohydrate_g: '60' } }] })
    health.saveFact('meal_actual', { date, requestId: 'ui-inferred', mealType: 'dinner', planId: plan.entityId, evidence: { basis: 'inferred', reason: '测试近期线索' }, items: plan.canonicalData.items })
    await click(find('[aria-label="关闭日期详情"]'))
    await click(find(`[data-date="${date}"]`))
    assert.equal(document.querySelectorAll('.dshp-health-action-row').length, 3)
    for (const part of ['肩', '背', '臂']) assert.equal(find('[role="checkbox"]', part).getAttribute('aria-checked'), 'true')
    assert.equal(find('[role="checkbox"]', '胸').getAttribute('aria-checked'), 'false')
    assert.match(find('.dshp-health-dose').textContent, /4 组 × 8–12 次/)
    assert.match(find('.dshp-health-training-stats').textContent, /部分未记/)
    assert.match(find('.dshp-health-nutrition').textContent, /待确认/)
    assert.equal(health.getDay(date).summary.nutrition.known.protein_g, null)
    assert.equal(document.querySelectorAll('input,textarea,select,[role="tab"]').length, 0, 'detail is read-only')
    assert.ok(![...document.querySelectorAll('button')].some(x => /保存|更正|确认吃了/.test(x.textContent)))
    assert.equal(health.getDay(date).training.sessions[0].id, training.entityId)
    assert.equal(health.getDay(date).training.sessions[0].items[2].sets[0].count, null)
    const priorCursor = health.latestCursor()
    health.saveFact('meal_actual', { date, requestId: 'live-external-meal', mealType: 'lunch', items: [{ name: '外部提交的午餐', quantity: '150', unit: 'g', nutrients: { protein_g: '16.8' } }] })
    assert.ok(health.latestCursor() > priorCursor)
    await act(async () => window.dispatchEvent(new Event('focus')))
    await settle()
    assert.match(find('.dshp-health-food-scroll').textContent, /外部提交的午餐/)
    assert.equal(find('.dshp-health-nutrient-card:nth-child(2) strong').textContent, '16.8')
    assert.equal(document.querySelectorAll('[role="dialog"]').length, 1, 'external write refresh preserves the open dialog')
    assert.ok(document.querySelector('[data-dshp-health] [role="dialog"]'), 'detail stays inside the app surface so the companion remains above it')
    assert.notEqual(document.querySelector('[role="dialog"]').getAttribute('aria-modal'), 'true', 'native companion must remain interactive while reading the day')
    await act(async () => root.render(React.createElement(App, { active: false })))
    assert.equal(document.querySelector('[role="dialog"]'), null, 'inactive app releases its dialog and keyboard layer')
    await act(async () => root.render(React.createElement(App, { active: true }))); await settle()
    assert.ok(document.querySelector('[role="dialog"]'), 'returning to the app restores the selected date')
    await click(find('[aria-label="后一天"]'))
    assert.match(find('.dshp-health-training-detail').textContent, /暂无训练记录/)
    assert.match(find('.dshp-health-nutrition').textContent, /暂无饮食记录/)
    assert.ok([...document.querySelectorAll('.dshp-health-nutrient-number strong')].every(x => x.textContent === '—'))
    await click(find('[aria-label="前一天"]'))
    await key(document.activeElement, 'Escape')
    assert.equal(document.querySelector('[role="dialog"]'), null)
    assert.equal(writes.length, 0, 'navigation never writes business records')
    assert.equal(document.activeElement.dataset.date, date, 'closing detail returns focus to the selected day')
    assert.equal(focusVisibleOf(document.activeElement), true, 'a keyboard-opened detail hands focus back with a ring')
    await pointerClick(find(`[data-date="${date}"]`))
    assert.equal(document.activeElement, document.querySelector('.dshp-health-dialog'), 'a pointer open focuses the panel, not 前一天')
    await key(document.activeElement, 'ArrowRight')
    await key(document.activeElement, 'Escape')
    assert.equal(document.activeElement.dataset.date, date)
    assert.equal(focusVisibleOf(document.activeElement), false, 'after a pointer open the day takes focus back without a ring')
  } finally {
    await act(async () => root.unmount())
    cleanups.reverse().forEach(fn => fn())
    store?.close()
    rmSync(tempRoot, { recursive: true, force: true })
  }
}
try {
  for (const date of PINNED_TODAYS) await checkCalendarFlow(date)
  assert.match(CSS, /\.dshp-health-dialog:focus-visible\{outline:none\}/, 'the day panel never draws a ring')
  console.log(`health client checks passed for today = ${PINNED_TODAYS.join(', ')}: single month, outside dates, library keyboard navigation, late response rejection, read retry; read-only detail, both panels, body part union, grouped/range/unknown sets, inferred exclusion, empty day, date navigation, Escape and no writes`)
} finally {
  dom.window.close()
}
