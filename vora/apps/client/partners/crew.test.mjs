/** Who does a project task, as its picker, its timeline and the project's dialog show it. */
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
const { UIProvider, ContextMenu } = await import('../../../packages/ui/index.jsx')
const { CrewPicker, crewMenu } = await import('./crew.jsx')
const { Timeline } = await import('../conversation/Timeline.jsx')
const { ProjectDialog } = await import('../projects/ProjectDialog.jsx')

const lin = { id: 'lin', name: '林舟', avatar: 'gallery:mochi', description: '内容运营' }
const qiao = { id: 'qiao', name: '老乔', avatar: 'gallery:mochi', description: '' }
const everyone = { lang: 'zh', partners: [qiao, lin], linked: [lin] }
const settled = () => act(() => new Promise(resolve => setTimeout(resolve, 20)))
const texts = selector => [...document.querySelectorAll(selector)].map(node => node.textContent)
async function mount(t, node) {
  const place = document.querySelector('main').appendChild(document.createElement('div'))
  const root = createRoot(place)
  const remove = () => { if (place.isConnected) act(() => root.unmount()); place.remove() }
  t.after(remove)
  await act(async () => root.render(h(UIProvider, null, node)))
  await settled()
  return remove
}
const press = (node, key) => act(() => { node.focus(); node.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })) })

test('the picker begins with no partner and the partners of the project, and says that choosing someone else adds them to it', async t => {
  const chosen = []
  await mount(t, h(CrewPicker, { ...everyone, current: null, onChoose: id => chosen.push(id), onCreate: () => chosen.push('create') }))
  const trigger = document.querySelector('#crew')
  assert.equal(trigger.textContent, '未关联伙伴')
  await press(trigger, 'Enter')
  await settled()
  assert.deepEqual(texts('[role=menu] :is([role=menuitem], .vora-menu-label)'), ['未关联伙伴', '林舟内容运营', '选中后加入项目', '老乔', '新建伙伴…'])
  assert.equal(document.querySelector('#crew-none').getAttribute('aria-current'), 'true')
  await act(() => document.querySelector('#crew-none').click())
  assert.deepEqual(chosen, [], 'choosing whoever does it already changes nothing')
  await press(trigger, 'Enter')
  await settled()
  await act(() => document.querySelector('#crew-qiao').click())
  assert.deepEqual(chosen, ['qiao'])
})

test('a chosen partner shows as a face alone, named for a screen reader', async t => {
  await mount(t, h(CrewPicker, { ...everyone, current: lin, onChoose() {} }))
  const trigger = document.querySelector('#crew')
  assert.equal(trigger.getAttribute('aria-label'), '关联伙伴：林舟')
  assert.equal(trigger.textContent, '')
  assert.ok(trigger.querySelector('.dshp-assistant-avatar:not(.crew-none)'))
})

test('a task\'s own menu offers the same choices one level down, and none while it runs', async t => {
  const open = async disabled => {
    const remove = await mount(t, h(ContextMenu, { items: [{ ...crewMenu({ ...everyone, current: lin, onChoose() {} }), disabled }] }, h('button', { id: 'task' }, '会话')))
    await act(() => document.querySelector('#task').dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
    await settled()
    const entry = document.querySelector('[role=menuitem]')
    assert.equal(entry.textContent, '关联伙伴')
    await press(entry, 'ArrowRight')
    await settled()
    const rows = texts('.crew-menu [role=menuitem]')
    remove()
    return rows
  }
  assert.deepEqual(await open(false), ['未关联伙伴', '林舟内容运营', '老乔'])
  assert.deepEqual(await open(true), [])
})

test('every reply keeps the face and name of whoever gave it when a task changes hands', async t => {
  let seq = 0
  const row = (role, content) => ({ id: 'm' + ++seq, seq, role, content, createdAt: seq * 1000 })
  const change = content => row('agent_switch', { reason: 'partner-change', handoff: '[交接] 内容', ...content })
  const gone = { ...lin, id: 'gone', name: '走了的' }
  const messages = [
    row('user', { text: '一' }), row('assistant', { text: '甲' }),
    change({ cause: 'chosen', from: null, to: { ...gone, name: '旧名' } }),
    row('user', { text: '二' }), row('assistant', { text: '乙' }),
    change({ cause: 'chosen', from: gone, to: qiao }),
    change({ cause: 'deleted', from: qiao, to: null }),
    row('user', { text: '三', quote: { messageId: 'm5', text: '乙', role: 'assistant' } }), row('assistant', { text: '丙' }),
  ]
  window.vora = { request: async () => ({ turns: [] }), subscribe: () => () => {} }
  const chat = { task: { id: 't', partner: null, project: { id: 'p' } }, messages, interactions: [], queue: { inputs: [] }, streaming: { text: '', reasoning: '' } }
  const show = async chat => mount(t, h(Timeline, { chat, chatId: 't', partners: [lin], store: {}, t: {}, lang: 'zh', notify() {}, live: false }))
  await show(chat)
  assert.deepEqual(texts('[role=separator] > span'), ['已关联 旧名', '老乔 已删除，对话不再关联伙伴'], 'changes nobody spoke between show as the last one')
  const faces = [...document.querySelectorAll('.pc-side[data-role=assistant] > :first-child')]
  assert.deepEqual(faces.map(node => node.classList.contains('crew-none')), [true, false, true])
  assert.match(document.querySelector('.pc-quote, blockquote, [class*=quote]').textContent, /走了的/)
  await act(() => document.querySelector('[aria-controls=pc-handoff-m3]').click())
  assert.equal(document.querySelector('#pc-handoff-m3').textContent, '[交接] 内容')
})

test('the project dialog explains what a partner brings, and asks before one with chats is taken off', async t => {
  const project = { id: 'p', name: '官网', folders: [], partners: [lin, qiao] }, updates = []
  window.vora = { subscribe: () => () => {}, request: async (op, payload) => op === 'partners/list' ? { partners: [lin, qiao] }
    : op === 'projects/update' ? (updates.push(payload), { ...project, ...payload, partners: [lin, qiao].filter(row => payload.partners.includes(row.id)) })
    : { tasks: [{ id: 'a', project: { id: 'p' }, partner: lin }, { id: 'b', project: { id: 'other' }, partner: lin }, { id: 'c', project: { id: 'p' }, partner: null }] } }
  await mount(t, h(ProjectDialog, { mode: 'edit', project, lang: 'zh', close() {}, notify: assert.fail, avatars: null }))
  const help = document.querySelector('[aria-label=伙伴的说明]')
  await act(() => { document.querySelector('.project-add-folder').focus(); help.focus() })
  assert.match(document.querySelector('[role=tooltip]').textContent, /人格、记忆和能力/)
  await act(() => help.click())
  assert.ok(document.querySelector('[role=tooltip]'), 'a press keeps the explanation open')
  // One without chats goes at once.
  await act(async () => document.querySelector('[aria-label="移除 ' + qiao.name + '"]').click())
  assert.deepEqual(updates.splice(0), [{ projectId: 'p', partners: [lin.id] }])
  assert.equal(document.querySelector('.vora-kept').textContent, '已保存')
  await act(async () => document.querySelector('[aria-label="移除 林舟"]').click())
  assert.deepEqual(updates, [])
  const question = [...document.querySelectorAll('[role=dialog]')].at(-1)
  assert.match(question.textContent, /移除 林舟？.*TA 在这个项目里的 1 个对话会变为未关联伙伴。/)
  await act(async () => [...question.querySelectorAll('button')].find(node => node.textContent === '移除').click())
  assert.deepEqual(updates, [{ projectId: 'p', partners: [] }])
})
