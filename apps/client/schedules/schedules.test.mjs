/** The scheduled tasks as the user reads and changes them. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { transformSync } from 'esbuild'
import { JSDOM } from 'jsdom'
import { fromDsh, grouped, lateText, nextOf, repeatText, toDsh, whenText } from './words.mjs'

const at = (...parts) => new Date(...parts).getTime()
// Monday, half past ten.
const NOW = at(2026, 11, 28, 10, 30), DAY = 86_400_000

test('a time is said by the day nearest to it', () => {
  assert.deepEqual([NOW, NOW + DAY, NOW - DAY].map(time => whenText(time, 'zh', NOW)), ['今天 10:30', '明天 10:30', '昨天 10:30'])
  assert.equal(whenText(at(2026, 11, 31, 9), 'zh', NOW), '周四 09:00')
  assert.equal(whenText(at(2027, 0, 9, 9), 'zh', NOW), '2027年1月9日 09:00')
  assert.equal(whenText(at(2026, 11, 29, 9), 'en', NOW), 'Tomorrow 09:00')
  assert.deepEqual([lateText(at(2026, 11, 28, 9), NOW, 'zh'), lateText(at(2026, 11, 25, 17), NOW, 'zh')], ['（补 09:00）', '（补周五 17:00）'])
})

test('a rule reads as a person says it', () => {
  const say = rule => repeatText(rule, 'zh', NOW)
  assert.deepEqual([{ repeat: 'day', time: '09:00' }, { repeat: 'work', time: '09:00' }, { repeat: 'week', time: '09:00', days: [5, 1] }, { repeat: 'month', time: '09:00', monthDay: 5 }, { repeat: 'every', minutes: 120 }, { repeat: 'once', date: '2026-12-29', time: '09:00' }, null].map(say),
    ['每天', '工作日', '每周一五', '每月 5 号', '每 2 小时', '明天', '自定义周期'])
})

const task = (id, nextAt, more) => ({ id, nextAt, resting: null, createdAt: 0, runs: [], ...more })
test('everyone’s are kept by the day they are due, and those that rest come last', () => {
  const tasks = [task('late', NOW + 5 * DAY), task('off', null), task('soon', NOW + 1), task('next', NOW + DAY), task('asleep', NOW - DAY, { resting: 'partner' })]
  assert.deepEqual(grouped(tasks, { lang: 'zh', now: NOW }).map(({ name, tasks }) => [name, tasks.map(row => row.id)]), [['今天', ['soon']], ['明天', ['next']], ['之后', ['late']], ['已暂停', ['off', 'asleep']]])
  assert.equal(nextOf(tasks).id, 'soon')
  assert.equal(nextOf([tasks[1], tasks[4]]), null)
})

test('what DSH kept from before is in the same list, in plain words', () => {
  const row = more => ({ id: 'd', title: '看天气', prompt: '看一眼天气', status: 'active', scheduledAt: new Date(NOW + DAY).toISOString(), target: { kind: 'session', chatId: 'lin' }, ...more })
  const read = more => fromDsh(row(more), id => id === 'lin', new Map([['chat', '首页改版']]))
  assert.deepEqual([read({ kind: 'daily', time: '09:00' }).rule, read({ kind: 'weekly', time: '09:00', weekdays: [1, 2, 3, 4, 5] }).rule, read({ kind: 'cron', expression: '30 8 * * 1' }).rule, read({ kind: 'cron', expression: '*/5 * * * *' }).rule],
    [{ repeat: 'day', time: '09:00' }, { repeat: 'work', time: '09:00' }, { repeat: 'week', time: '08:30', days: [1] }, null])
  const own = read({ kind: 'daily', time: '09:00' }), other = read({ kind: 'daily', time: '09:00', status: 'paused', target: { kind: 'session', chatId: 'chat' } })
  assert.deepEqual([own.partnerId, own.conversation, own.nextAt, other.partnerId, other.conversation, other.nextAt], ['lin', null, NOW + DAY, null, '首页改版', null])
  assert.equal(read({ kind: 'at', status: 'ended' }), null)
  assert.deepEqual(toDsh({ repeat: 'work', time: '09:00' }, 'Asia/Shanghai'), { kind: 'weekly', weekly: { time: '09:00', time_zone: 'Asia/Shanghai', weekdays: [1, 2, 3, 4, 5] } })
})

const { window } = new JSDOM('<main></main>', { pretendToBeVisual: true, url: 'http://localhost/' })
for (const key of ['window', 'document', 'localStorage', 'Node', 'NodeFilter', 'HTMLFormElement', 'HTMLInputElement', 'HTMLSelectElement', 'DocumentFragment', 'Element', 'HTMLElement', 'CustomEvent', 'Event', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) globalThis[key] = window[key]
globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
globalThis.DOMRect = { fromRect: rect => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, ...rect }) }
window.HTMLElement.prototype.scrollIntoView = () => {}
registerHooks({
  load(url, context, next) {
    if (/\.(css|svg|webp|png|woff2|ttf)$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ""' }
    if (!url.endsWith('.jsx')) return next(url, context)
    return { format: 'module', shortCircuit: true, source: transformSync(readFileSync(new URL(url), 'utf8'), { loader: 'jsx', jsx: 'automatic', format: 'esm' }).code }
  },
})
const { act, createElement: h } = await import('react')
const { createRoot } = await import('react-dom/client')
const { UIProvider, useToast } = await import('../../../packages/ui/index.jsx')
const { Beside } = await import('./List.jsx')
const { schedules } = await import('./store.mjs')

test('beside a conversation its tasks can be turned off, looked into, done now, and deleted and taken back', async t => {
  const daily = { id: 'one', chatId: 'lin', partnerId: 'lin', conversation: null, title: '整理反馈', words: '整理昨天的反馈', rule: { repeat: 'day', time: '09:00' }, nextAt: Date.now() + DAY, resting: null, createdAt: 1,
    runs: [{ id: 'r', at: Date.now() - DAY, late: false, state: 'failed', messageId: 'm', result: '打不开' }] }
  let tasks = [daily, { ...daily, id: 'two', chatId: 'qiao', partnerId: 'qiao', title: '跑回归', runs: [] }]
  const calls = [], went = [], words = []
  let refused = false
  window.vora = { subscribe: () => () => {}, async request(op, payload) {
    if (!['host/status', 'schedules/list', 'schedules/events', 'automation/list', 'partners/list'].includes(op)) calls.push([op, payload])
    const own = tasks.find(row => row.id === payload?.taskId)
    switch (op) {
      case 'host/status': return { state: 'ready', generation: 1 }
      case 'schedules/list': return { tasks, cursor: { epoch: 'e', seq: 0 } }
      case 'schedules/events': return new Promise(() => {})
      case 'automation/list': return { items: [], chats: [] }
      case 'partners/list': return { partners: [{ id: 'lin', name: '林舟' }, { id: 'qiao', name: '老乔' }], hidden: [] }
      case 'schedules/update': if (refused) throw { code: 'schedule-past' }; return { ...own, ...(payload.rule && { rule: payload.rule }), nextAt: payload.on === false ? null : own.nextAt }
      case 'schedules/restore': return daily
      case 'schedules/run': return { chatId: 'lin', messageId: 'n' }
      default: return {}
    }
  } }
  const place = document.querySelector('main').appendChild(document.createElement('div')), root = createRoot(place)
  const rest = () => act(() => new Promise(done => setTimeout(done, 5)))
  t.after(async () => { await act(() => root.unmount()); place.remove() })
  const Side = () => h(Beside, { lang: 'zh', visible: true, chat: { id: 'lin', name: '林舟', partner: true }, notify: useToast(), openChat: (...to) => went.push(to), compose: async (...to) => { words.push(to) } })
  await act(() => root.render(h(UIProvider, null, h(Side))))
  await rest()
  const titles = () => [...place.querySelectorAll('.sc-cover')].map(node => node.getAttribute('aria-label'))
  const press = async node => { await act(() => node.click()); await rest() }
  const button = (label, from = document) => [...from.querySelectorAll('button,[role=radio]')].find(node => node.textContent === label || node.getAttribute('aria-label') === label)
  assert.deepEqual(titles(), ['整理反馈'], 'its own alone')
  assert.match(place.querySelector('.sc-bad').textContent, /没做成：打不开/u)
  await press(button('全部'))
  assert.deepEqual(titles(), ['整理反馈', '跑回归'])
  assert.match(place.textContent, /明天.*老乔.*第一次 明天/su)
  await press(button('林舟'))

  await press(place.querySelector('.sc-cover'))
  assert.match(place.querySelector('.sc-in').textContent, /整理昨天的反馈昨天 \d\d:\d\d没做成：打不开/u)
  await press(place.querySelector('.sc-run'))
  assert.deepEqual(went, [['lin', 'm']])
  await press(place.querySelector('[role=switch]'))
  assert.deepEqual(calls.at(-1), ['schedules/update', { taskId: 'one', on: false }])
  assert.equal(place.querySelector('[role=switch]').getAttribute('aria-checked'), 'false')
  refused = true
  await press(place.querySelector('[role=switch]'))
  assert.match(document.body.textContent, /这个时间已经过了/u, 'it says why not')
  refused = false

  const menu = async label => {
    await act(() => button('更多：整理反馈', place).dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    const item = [...document.querySelectorAll('[role=menuitem]')].find(node => node.textContent === label)
    await act(() => item.click())
    await rest()
  }
  await menu('改时间')
  await act(() => place.querySelector('form').requestSubmit())
  await rest()
  assert.deepEqual(calls.at(-1), ['schedules/update', { taskId: 'one', rule: { repeat: 'day', time: '09:00' } }])
  assert.ok(!place.querySelector('form'))
  await menu('立即执行')
  assert.deepEqual(went.at(-1), ['lin', 'n'])
  await menu('改内容')
  await press(button('新建', place))
  assert.deepEqual(words, [['lin', '把定时任务「整理反馈」的内容改成：'], ['lin', '每天早上九点，']])
  await menu('删除')
  await act(() => { schedules.set({ tasks: new Map() }) })
  assert.match(place.textContent, /还没有定时任务/u)
  await press(button('撤销'))
  assert.deepEqual([calls.at(-1), titles()], [['schedules/restore', { taskId: 'one' }], ['整理反馈']])
})
