/** What the page of a group shows of its work: what waits for the user, and where work came from. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { transformSync } from 'esbuild'
import { JSDOM } from 'jsdom'

const { window } = new JSDOM('<main></main>', { pretendToBeVisual: true, url: 'http://localhost/' })
for (const key of ['window', 'document', 'localStorage', 'Node', 'NodeFilter', 'HTMLFormElement', 'HTMLInputElement', 'HTMLSelectElement', 'DocumentFragment', 'Element', 'HTMLElement', 'CustomEvent', 'Event', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  globalThis[key] = window[key]
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
window.HTMLElement.prototype.scrollIntoView = () => {}
window.vora = { request: async () => ({ partners: [], hidden: [] }), subscribe: () => () => {} }
registerHooks({
  load(url, context, next) {
    if (/\.(css|svg|webp|png|woff2|ttf)$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ""' }
    if (!url.endsWith('.jsx')) return next(url, context)
    return { format: 'module', shortCircuit: true, source: transformSync(readFileSync(new URL(url), 'utf8'), { loader: 'jsx', jsx: 'automatic', format: 'esm' }).code }
  },
})
const { act, createElement: h } = await import('react')
const { createRoot } = await import('react-dom/client')
const { UIProvider } = await import('../../../packages/ui/index.jsx')
const { strings } = await import('../locale.mjs')
const { CrewProvider } = await import('./parts.jsx')
const { Waiting, wantOf } = await import('./Waiting.jsx')
const { Handed } = await import('./Handed.jsx')
const { fileFinder } = await import('./Attached.jsx')

const lin = { id: 'lin', name: '林一', avatar: 'gallery:mochi', description: '' }
const t = strings.zh.group
const text = selector => document.querySelector(selector)?.textContent
const button = label => [...document.querySelectorAll('button')].find(node => node.textContent === label)
async function mount(context, node) {
  const place = document.querySelector('main').appendChild(document.createElement('div'))
  const root = createRoot(place)
  const draw = async node => act(async () => { root.render(h(UIProvider, null, h(CrewProvider, { partners: [lin] }, node))) })
  context.after(() => { act(() => root.unmount()); place.remove() })
  await draw(node)
  return draw
}

test('an approval says in the partner\'s words what it is for, and shows the act itself', () => {
  const bash = { name: 'bash', arguments: { command: 'npm test', description: '跑登录用例' } }
  assert.deepEqual(wantOf({ toolName: 'bash', reason: 'escalate sandbox to danger-full-access: 跑登录用例', call: bash }), { want: 'command', what: 'npm test', aim: '跑登录用例', why: '', outside: true })
  assert.deepEqual(wantOf({ toolName: 'bash', reason: '要连测试环境', call: bash }), { want: 'command', what: 'npm test', aim: '跑登录用例', why: '要连测试环境', outside: false })
  // Engines that name what they are about in the reason bring no call.
  assert.deepEqual(wantOf({ toolName: 'shell', reason: '命令：rm -rf dist' }), { want: 'command', what: 'rm -rf dist', aim: '', why: '', outside: false })
  assert.deepEqual(wantOf({ toolName: 'publish', reason: '发到预发' }), { want: 'other', what: 'publish', aim: '', why: '发到预发', outside: false })
  // Nothing says what this is about, so everything it was called with is shown.
  const { want, what } = wantOf({ toolName: 'mcp__site__publish', reason: '', call: { name: 'mcp__site__publish', arguments: { site: '预发' } } })
  assert.deepEqual([want, what], ['other', 'mcp__site__publish\n{\n  "site": "预发"\n}'])
})

test('one thing waits at a time, is answered once in the chat it names, and can be answered again when that failed', async context => {
  const work = { id: 'w', partnerId: 'lin', title: '登录用例' }
  const ask = id => ({ id: 'w:' + id, kind: 'approval', partnerId: 'lin', work, chatId: 'chat', interaction: { id, kind: 'approval', toolName: 'bash', reason: '', call: { name: 'bash', arguments: { command: 'run ' + id } } } })
  const calls = [], reports = []
  let answer
  const request = (...call) => { calls.push(call); return new Promise((resolve, reject) => { answer = { resolve, reject } }) }
  const act_ = { nameOf: () => '林一', report: error => reports.push(error.message), openWork: row => calls.push(['open', row.id]) }
  const draw = await mount(context, h(Waiting, { asks: [ask('a'), ask('b')], t, act: act_, request }))
  assert.equal(text('.pc-code'), 'run a')
  assert.equal(text('.gc-pager small'), '1/2')
  await act(async () => document.querySelector(`[aria-label="${t.nextAsk}"]`).click())
  assert.equal(text('.pc-code'), 'run b')
  await act(async () => { button(t.allow).click() })
  await act(async () => { button(t.allow).click(); button(t.reject).click() })
  assert.deepEqual(calls, [['partners/respond', { chatId: 'chat', interactionId: 'b', answer: { decision: 'allow' } }]])
  await act(async () => answer.reject(Error('没送到')))
  assert.deepEqual(reports, ['没送到'])
  await act(async () => { button(t.allow).click() })
  assert.equal(calls.length, 2)
  // Settled, the one that is left takes its place.
  await draw(h(Waiting, { asks: [ask('a')], t, act: act_, request }))
  assert.equal(text('.pc-code'), 'run a')
  assert.equal(document.querySelector('.gc-pager'), null)
  // What is on show stays when something comes in before it.
  await draw(h(Waiting, { asks: [ask('new'), ask('a'), ask('c')], t, act: act_, request }))
  assert.deepEqual([text('.pc-code'), text('.gc-pager small')], ['run a', '2/3'])
  await draw(h(Waiting, { asks: [ask('new'), ask('c')], t, act: act_, request }))
  assert.equal(text('.pc-code'), 'run c', 'settled, the next one takes its place')
  await act(async () => { button(t.look).click() })
  assert.deepEqual(calls.at(-1), ['open', 'w'])
})

test('work of a group stands under who handed it over, with the words as they were said', async context => {
  const opened = []
  const content = { kind: 'group-work', group: { groupId: 'g', groupName: '功能测试' }, by: null, again: false, said: [{ id: 'm1', author: { kind: 'user' }, text: '@林一 跑一遍', images: [], files: [] }] }
  const draw = await mount(context, h(Handed, { message: { seq: 3, content }, partners: [lin], lang: 'zh', onOpenGroup: id => opened.push(id) }))
  assert.equal(text('.pc-divider'), '你在「功能测试」里交办')
  assert.equal(text('.pc-user'), '@林一 跑一遍')
  assert.equal(text('.pc-user .gc-at'), '@林一')
  await act(async () => document.querySelector('.gc-from').click())
  assert.deepEqual(opened, ['g'])
  // A partner that was renamed since goes by its name of today; one that is gone keeps the one it had.
  const from = (id, name) => ({ ...content, by: { id, name }, said: [{ id: 'm2', author: { kind: 'partner', id, name }, text: '给你', images: [], files: [] }] })
  await draw(h(Handed, { message: { seq: 3, content: from('lin', '旧名') }, partners: [lin], lang: 'zh', onOpenGroup() {} }))
  assert.match(text('.pc-divider'), /^林一在/)
  assert.equal(text('.gc-name'), '林一')
  await draw(h(Handed, { message: { seq: 3, content: from('gone', '周明澈') }, partners: [lin], lang: 'zh', onOpenGroup() {} }))
  assert.match(text('.pc-divider'), /^周明澈在/)
})

test('an address in a message finds only what that message brought', () => {
  const messages = { m1: { id: 'm1', groupId: 'g', content: { files: [{ path: '/work/报告.md', name: '报告.md' }, { id: 'f1', name: '用例.xlsx' }] } }, m2: { id: 'm2', groupId: 'g', content: {} } }
  const find = fileFinder(id => messages[id])
  assert.deepEqual(find('m1', '/work/报告.md'), { groupId: 'g', messageId: 'm1', attachment: { path: '/work/报告.md' } })
  assert.deepEqual(find('m1', '用例.xlsx'), { groupId: 'g', messageId: 'm1', attachment: { id: 'f1' } })
  assert.equal(find('m1', '/etc/passwd'), null)
  assert.equal(find('m2', '/work/报告.md'), null)
  assert.equal(find('m1', '/work/报告.md'), find('m1', '/work/报告.md'), 'the same object, so it is looked up once')
})
