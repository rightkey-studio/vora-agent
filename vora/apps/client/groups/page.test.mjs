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
const { act, createElement: h, useState } = await import('react')
const { createRoot } = await import('react-dom/client')
const { UIProvider } = await import('../../../packages/ui/index.jsx')
const { strings } = await import('../locale.mjs')
const { CrewProvider, GroupFace } = await import('./parts.jsx')
const { Waiting, wantOf } = await import('./Waiting.jsx')
const { Answered, Handed, Opened } = await import('./Handed.jsx')
const { fileFinder } = await import('./Attached.jsx')
const { Members, Projects } = await import('./Choices.jsx')
const { ReplyContext } = await import('../conversation/ReplyFile.jsx')
const { FacePicker, GLYPHS } = await import('./FacePicker.jsx')
const { Brief, Job } = await import('./Line.jsx')
const { PreviewSlot, Previews, dropPreview, usePreviewed } = await import('../conversation/Preview.jsx')
const { FaceStrip, Few, gathered } = await import('../rail-rows.jsx')

const lin = { id: 'lin', name: '林一', avatar: 'gallery:mochi', description: '' }
const t = strings.zh.group
const text = selector => document.querySelector(selector)?.textContent
const button = label => [...document.querySelectorAll('button')].find(node => node.textContent === label)
async function mount(context, node) {
  const place = document.querySelector('main').appendChild(document.createElement('div'))
  const root = createRoot(place)
  const draw = async node => act(async () => { root.render(h(UIProvider, null, h(ReplyContext.Provider, { value: { t: {} } }, h(CrewProvider, { partners: [lin] }, node)))) })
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
  assert.ok(!document.querySelector('.gc-pager'))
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
  assert.equal(text('.pc-divider'), '你在「功能测试」里的交办')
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

test('members are ticked on the left and taken out on the right, and a group keeps the least it needs', async context => {
  const partners = [lin, { ...lin, id: 'zhou', name: '周明澈' }, { ...lin, id: 'he', name: '何苗' }]
  const Form = ({ keep }) => { const [value, onChange] = useState(['lin']); return h(Members, { partners, value, onChange, keep, t }) }
  await mount(context, h(Form, { keep: 2 }))
  const box = name => document.querySelector(`[role=checkbox][aria-label="${name}"]`)
  await act(async () => box('周明澈').click())
  assert.deepEqual([...document.querySelectorAll('.gc-columns li')].map(row => row.textContent), ['林一', '周明澈'])
  // Two are left: neither can go, and someone else still can come.
  assert.deepEqual([box('林一').disabled, box('何苗').disabled], [true, false])
  await act(async () => box('何苗').click())
  await act(async () => box('林一').click())
  assert.deepEqual([...document.querySelectorAll('.gc-columns li')].map(row => row.textContent), ['周明澈', '何苗'])
})

test('a group takes several projects, each once, in the order they were chosen', async context => {
  let chosen
  const Form = () => { const [value, onChange] = useState([]); chosen = value; return h(Projects, { projects: [{ id: 'a', name: '商城' }, { id: 'b', name: '官网' }], value, onChange, t }) }
  await mount(context, h(Form))
  await act(async () => { document.querySelector('.gc-field input').focus(); document.querySelector('.gc-field input').click() })
  const pick = name => act(async () => document.querySelector(`[role=menuitemcheckbox][aria-label="${name}"]`).click())
  await pick('官网')
  await pick('商城')
  assert.deepEqual(chosen, ['b', 'a'])
  await pick('官网')
  assert.deepEqual(chosen, ['a'])
})

test('a line of work says where it went and offers the ways to look at it that have room', async context => {
  const calls = []
  const act_ = roomy => ({ roomy, openWork: work => calls.push(['page', work.id]), openBeside: work => calls.push(['beside', work.id]), openWindow: work => calls.push(['window', work.id]) })
  const work = { id: 'w', sessionId: 'w', partnerId: 'lin', title: '登录用例', state: 'done' }
  const draw = await mount(context, h(Job, { work, t, act: act_(true) }))
  assert.match(text('.gc-job'), /^已派发到新会话登录用例/)
  for (const node of document.querySelectorAll('.gc-work button')) await act(async () => node.click())
  assert.deepEqual(calls, [['page', 'w'], ['beside', 'w'], ['window', 'w']])
  await draw(h(Job, { work: { ...work, sessionId: 'lin' }, t, act: act_(false) }))
  assert.match(text('.gc-job'), /^已派发到私聊/)
  assert.deepEqual([...document.querySelectorAll('.gc-ways button')].map(node => node.getAttribute('aria-label')), [t.openWindow])
})

test('a conversation is drawn once and goes along to the place that asked for it last', async context => {
  const lost = [], drawn = []
  const View = () => { useState(() => { drawn.push('new') }); return h('textarea') }
  const Seen = () => h('output', null, String(usePreviewed('c')))
  const page = (tab, window) => h('div', null,
    tab && h('section', { id: 'tab' }, h(PreviewSlot, { chatId: 'c', place: 'tab', visible: true, onLost: () => lost.push('tab') })),
    window && h('section', { id: 'window' }, h(PreviewSlot, { chatId: 'c', place: 'window', visible: true, onLost: () => lost.push('window') })),
    h(Previews, { draw: ({ place }) => h('div', { 'data-place': place }, h(View)) }), h(Seen))
  const draw = await mount(context, page(true, false))
  document.querySelector('#tab textarea').value = '写到一半'
  await draw(page(true, true))
  assert.deepEqual(lost, ['tab'])
  assert.equal(document.querySelector('#window [data-place=window] textarea').value, '写到一半')
  // The tab goes away without taking what is no longer its own.
  await draw(page(false, true))
  assert.ok(document.querySelector('#window textarea'))
  assert.deepEqual([drawn, text('output')], [['new'], 'true'])
  dropPreview('c')
  assert.deepEqual(lost, ['tab', 'window'])
  await draw(page(false, false))
  assert.ok(!document.querySelector('textarea'))
  assert.equal(text('output'), 'false')
})

test('the sidebar shows the first few, whatever matters now, and one entry for what a group handed out', async context => {
  const words = strings.zh
  const rows = Array.from({ length: 18 }, (_, index) => ({ kept: index === 9, draw: () => h('p', { key: index }, String(index)) }))
  const shown = () => [...document.querySelectorAll('p')].map(row => row.textContent).join(' ')
  await mount(context, h(Few, { rows, t: words }))
  assert.equal(shown(), '0 1 2 3 4 9')
  await act(async () => button(words.showMore(10)).click())
  assert.equal(shown(), '0 1 2 3 4 5 6 7 8 9 10 11 12 13 14')
  await act(async () => button(words.showMore(3)).click())
  await act(async () => button(words.showFewer).click())
  assert.equal(shown(), '0 1 2 3 4 9')
  const group = { id: 'g', name: '测试组' }, tasks = [{ id: 1, group }, { id: 2, group: null }, { id: 3, group }]
  assert.deepEqual(gathered(tasks), [{ group, tasks: [tasks[0], tasks[2]] }, { task: tasks[1] }])
})

test('a folded group still says which of its faces waits for the user', async context => {
  const opened = []
  await mount(context, h(FaceStrip, { items: [{ id: 'a', name: '甲', face: 'A' }, { id: 'b', name: '乙', face: 'B', wants: true, running: true }], current: 'a', open: id => opened.push(id), t: strings.zh }))
  const [a, b] = document.querySelectorAll('.partner-strip button')
  assert.deepEqual([a.getAttribute('aria-current'), a.getAttribute('aria-label'), b.getAttribute('aria-label')], ['page', '甲', '乙，' + strings.zh.wantsYou])
  assert.ok(b.querySelector('.face-wants'))
  await act(async () => b.click())
  assert.deepEqual(opened, ['b'])
})

test('a group is given a glyph or words, and a colour that stays when the other changes', async context => {
  const worn = []
  function Worn({ from }) {
    const [avatar, setAvatar] = useState(from)
    return h('div', null, h(GroupFace, { id: 'g', avatar }), h(FacePicker, { avatar, t, onChange: next => { worn.push(next); setAvatar(next) } }))
  }
  await mount(context, h(Worn, { from: 'icon:group:255' }))
  const pick = label => act(async () => document.querySelector(`[aria-label="${label}"]`).click())
  const tab = kind => act(async () => document.querySelector(`[data-value=${kind}]`).click())
  const type = (value, composing) => act(async () => {
    const input = document.querySelector('.gc-picker input')
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value)
    input.dispatchEvent(new window.InputEvent('input', { bubbles: true, isComposing: composing }))
  })
  assert.ok([...document.querySelectorAll('.gc-glyphs button svg')].every(glyph => glyph.childElementCount), 'every glyph is drawn')
  assert.equal(document.querySelector('.gc-glyphs [aria-checked=true]').getAttribute('aria-label'), t.glyphs.group)
  await pick(t.glyphs.test)
  await pick(t.colours[4])
  assert.deepEqual(worn, ['icon:test:255', 'icon:test:58'])
  await tab('text')
  assert.equal(worn.length, 2, 'looking at the words changes nothing')
  await type('deng', true)
  assert.equal(worn.length, 2, 'nor do letters still being composed')
  await type('登录功能测试')
  assert.equal(worn.at(-1), 'text:58:登录功能')
  assert.deepEqual([...document.querySelectorAll('.gc-tile b span')].map(node => node.textContent), ['登录', '功能'])
  await pick(t.colours[0])
  assert.equal(worn.at(-1), 'text:255:登录功能')
  await type('')
  assert.equal(worn.at(-1), 'icon:test:255', 'without words the glyph is back')
})

test('every glyph and colour on offer has a name in both languages', () => {
  for (const { group } of Object.values(strings)) {
    assert.deepEqual(Object.keys(group.glyphs), GLYPHS)
    assert.equal(group.colours.length, 8)
  }
})

const settling = (ask, more) => ({ id: 'a', kind: ask.kind, partnerId: 'lin', task: { id: 't', title: '登录测完', result: { text: '可以上线' }, ask: { taskId: 't', title: '登录测完', returns: 3, text: '', ...ask }, ...more } })
const deeds = { nameOf: id => id === 'lin' ? '林一' : '', openWork() {}, report() {} }
const write = (node, value) => act(async () => {
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(node, value)
  node.dispatchEvent(new window.Event('input', { bubbles: true }))
})

test('a request to open a group says who does what, and is answered once', async context => {
  const asked = { id: 'q', ability: 'groups', partnerId: 'lin', groupId: null, name: '登录测试', goal: '给出结论', reason: '一个人做不完', members: [{ id: 'chong', name: '阿冲', duty: '跑用例' }] }
  const sent = []
  const waiting = asked => h(Waiting, { asks: [{ id: 'request:q', kind: 'request', partnerId: 'lin', asked }], t, act: deeds, request: async (...args) => { sent.push(args) } })
  const draw = await mount(context, waiting(asked))
  assert.equal(text('.gc-wait h3'), t.asksToOpen('林一', '登录测试'))
  assert.equal(text('.gc-called li'), '阿冲跑用例')
  assert.match(text('.gc-ask'), /一个人做不完.*给出结论$/)
  assert.deepEqual([...document.querySelectorAll('.pc-card-actions button')].map(node => node.textContent), [t.reject, t.allowOnce, t.allowAlways])
  await act(async () => { button(t.allowAlways).click(); button(t.allowAlways).click() })
  await act(async () => button(t.reject).click())
  assert.deepEqual(sent, [['partners/request/answer', { requestId: 'q', decision: 'always' }]])
  await draw(waiting({ ...asked, projectName: '登录页示例' }))
  assert.equal([...document.querySelectorAll('.gc-ask .pc-card-text')].at(-1).textContent, t.project + '登录页示例')
  await draw(waiting({ ...asked, groupId: 'g' }))
  assert.equal(text('.gc-wait h3'), t.asksToAdd('林一', '登录测试'))
})

test('work is sent back only with a word on what is wrong, which stays when it does not get there', async context => {
  const sent = [], reported = []
  let refuse = true
  await mount(context, h(Waiting, { asks: [settling({ kind: 'review' })], t, act: { ...deeds, report: error => reported.push(error) }, request: async (...args) => { sent.push(args); if (refuse) throw Error('offline') } }))
  assert.equal(text('.gc-wait h3'), t.finished('林一', '登录测完'))
  assert.match(text('.gc-ask'), /可以上线/)
  await act(async () => button(t.giveBack).click())
  const field = document.querySelector('.gc-wait textarea')
  await act(async () => button(t.giveBack).click())
  await write(field, '   ')
  await act(async () => button(t.giveBack).click())
  assert.deepEqual(sent, [])
  await write(field, ' 第二张换个场景 ')
  await act(async () => { button(t.giveBack).click() })
  assert.equal(reported.length, 1)
  assert.equal(field.value, ' 第二张换个场景 ')
  refuse = false
  await act(async () => { button(t.giveBack).click(); button(t.giveBack).click() })
  await act(async () => button(t.giveBack).click())
  assert.deepEqual(sent.slice(1), [['board/return', { taskId: 't', text: '第二张换个场景' }]])
})

test('work is accepted once; leaving the field for what is wrong brings the choice back', async context => {
  const sent = []
  await mount(context, h(Waiting, { asks: [settling({ kind: 'review' })], t, act: deeds, request: async (...args) => { sent.push(args) } }))
  await act(async () => button(t.giveBack).click())
  await act(async () => document.querySelector('.gc-wait textarea').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  assert.ok(!document.querySelector('.gc-wait textarea'))
  await act(async () => { button(t.accept).click(); button(t.accept).click() })
  assert.deepEqual(sent, [['board/accept', { taskId: 't' }]])
})

test('a bug returned too often is dropped or goes on, also when it is one inside the task of the group', async context => {
  const sent = [], props = { t, act: deeds, request: async (...args) => { sent.push(args) } }
  const draw = await mount(context, h(Waiting, { ...props, asks: [settling({ kind: 'returns', text: '两边差 1 分钟' })] }))
  assert.equal(text('.gc-wait h3'), t.returned('登录测完', 3))
  await draw(h(Waiting, { ...props, asks: [{ ...settling({ kind: 'returns', taskId: 'bug', title: '验证码一直转圈', text: '两边差 1 分钟' }), id: 'b' }] }))
  assert.equal(text('.gc-wait h3'), t.returned('验证码一直转圈', 3))
  await act(async () => button(t.carryOn).click())
  await act(async () => button(t.giveUp).click())
  assert.deepEqual(sent, [['board/carry-on', { taskId: 'bug' }]])
})

test('what the user had said before is shown word for word, as theirs', async context => {
  await mount(context, h(Brief, { message: { id: 'm', groupId: 'g', content: { said: [{ id: 's1', text: '今天测完' }, { id: 's2', text: '先别改线上配置' }] } }, names: [], lang: 'zh', t }))
  assert.equal(document.querySelector('.gc-brief').getAttribute('aria-label'), t.briefed)
  assert.deepEqual([...document.querySelectorAll('.gc-brief .pc-user')].map(node => node.textContent), ['今天测完', '先别改线上配置'])
})

test('the answer to a wish for a group is one line, which leads to the group that was opened', async context => {
  const opened = [], line = (state, made) => h(Answered, { lang: 'zh', onOpenGroup: id => opened.push(id), message: { seq: 1, content: { kind: 'request-answer', ability: 'groups', state, made, name: '登录测试', text: '给伙伴看的话' } } })
  const draw = await mount(context, line('granted', { kind: 'group', id: 'g' }))
  assert.equal(text('.pc-divider'), t.abilities.groups.granted + '登录测试')
  await act(async () => button('登录测试').click())
  assert.deepEqual(opened, ['g'])
  for (const state of ['refused', 'void']) {
    await draw(line(state, null))
    assert.equal(text('.pc-divider'), t.abilities.groups[state] + '登录测试')
    assert.ok(!document.querySelector('.pc-divider button'))
  }
})

test('a wish for a conversation says what for and where; its answer and the conversation lead to each other', async context => {
  const went = [], sent = [], heard = event => went.push(event.detail)
  window.addEventListener('vora:open-conversation', heard)
  context.after(() => window.removeEventListener('vora:open-conversation', heard))
  const asked = { id: 'q', ability: 'conversations', partnerId: 'lin', chatId: 'lin', name: '登录页回归测试', goal: '用例跑完', reason: '要跑很久', projectName: '官网', createdAt: 1 }
  const draw = await mount(context, h(Waiting, { asks: [{ id: 'request:q', kind: 'request', partnerId: 'lin', asked }], t, act: deeds, request: async (...args) => { sent.push(args) } }))
  assert.equal(text('.gc-wait h3'), t.asksToStart('林一', '登录页回归测试'))
  assert.deepEqual([...document.querySelectorAll('.gc-ask .pc-card-text')].map(node => node.textContent), ['要跑很久', t.goal + '用例跑完', t.project + '官网'])
  await act(async () => button(t.allowOnce).click())
  assert.deepEqual(sent, [['partners/request/answer', { requestId: 'q', decision: 'once' }]])
  await draw(h(Answered, { lang: 'zh', onOpenGroup: assert.fail, message: { seq: 1, content: { kind: 'request-answer', ability: 'conversations', state: 'granted', made: { kind: 'conversation', id: 'made' }, name: '登录页回归测试', text: '给伙伴看的话' } } }))
  await act(async () => button('登录页回归测试').click())
  await draw(h(Opened, { lang: 'zh', partners: [lin], message: { seq: 1, content: { kind: 'conversation-opened', title: '登录页回归测试', goal: '用例跑完', from: { id: 'lin', title: '林一' }, by: { id: 'lin', name: '林一' }, said: [{ id: 's', text: '登录页你单独开个对话' }], text: '给伙伴看的话' } } }))
  assert.equal(text('.pc-divider'), t.startedFrom.join('林一'))
  assert.deepEqual([...document.querySelectorAll('.pc-user')].map(node => node.textContent), ['登录页你单独开个对话'])
  assert.ok(!document.body.textContent.includes('给伙伴看的话'))
  await act(async () => button('林一').click())
  assert.deepEqual(went, ['made', 'lin'])
})

test('a project takes the folder only the user picks, along with the yes and never with a no', async context => {
  const sent = [], picked = [null, { path: '/work/site', title: 'site' }]
  const asked = { id: 'q', ability: 'projects', partnerId: 'lin', chatId: 'lin', name: '新官网', reason: '', members: [{ id: 'lin', name: '林一' }], createdAt: 1 }
  const request = async (op, payload) => { if (op === 'desktop/addProject') return picked.shift(); sent.push([op, payload]) }
  const card = id => h(Waiting, { key: id, asks: [{ id: 'request:' + id, kind: 'request', partnerId: 'lin', asked: { ...asked, id } }], t, act: deeds, request })
  const draw = await mount(context, card('q'))
  assert.equal(text('.gc-wait h3'), t.asksForProject('林一', '新官网'))
  await act(async () => button(t.chooseFolder).click())
  assert.ok(button(t.chooseFolder), 'the dialog was closed without one')
  await act(async () => button(t.chooseFolder).click())
  assert.equal(text('.gc-folder'), t.folder + 'site')
  await act(async () => button(t.allowOnce).click())
  picked.push({ path: '/work/site', title: 'site' })
  await draw(card('r'))
  await act(async () => button(t.chooseFolder).click())
  await act(async () => button(t.reject).click())
  assert.deepEqual(sent, [['partners/request/answer', { requestId: 'q', decision: 'once', folders: ['/work/site'] }], ['partners/request/answer', { requestId: 'r', decision: 'refuse' }]])
})

test('a partner to be made is read in full before the yes; what was made is led to, a project only named', async context => {
  const asked = { id: 'q', ability: 'partners', partnerId: 'lin', chatId: 'lin', name: '程骁', reason: '每周都要测', jobTitle: '测试工程师', description: '回归测试', personality: '说话直接', projectName: '', createdAt: 1 }
  const draw = await mount(context, h(Waiting, { asks: [{ id: 'request:q', kind: 'request', partnerId: 'lin', asked }], t, act: deeds, request: async () => {} }))
  assert.equal(text('.gc-wait h3'), t.asksForPartner('林一', '程骁'))
  assert.deepEqual([...document.querySelectorAll('.gc-ask .pc-card-text')].map(node => node.textContent), ['每周都要测', t.jobTitle + '测试工程师', t.duties + '回归测试', t.personality + '说话直接'])
  const line = (ability, kind) => h(Answered, { lang: 'zh', onOpenGroup: assert.fail, message: { seq: 1, content: { kind: 'request-answer', ability, state: 'granted', made: { kind, id: 'made' }, name: '程骁', text: '' } } })
  await draw(line('partners', 'partner'))
  assert.ok(button('程骁'))
  await draw(line('projects', 'project'))
  assert.ok(!button('程骁'))
})

test('work that broke off says why, and goes on or is dropped', async context => {
  const sent = []
  await mount(context, h(Waiting, { asks: [settling({ kind: 'interrupted', text: '应用重启后没有接着做' })], t, act: deeds, request: async (...args) => { sent.push(args) } }))
  assert.equal(text('.gc-wait h3'), t.broken('登录测完'))
  assert.ok(text('.gc-wait').includes('应用重启后没有接着做'))
  assert.ok(button(t.giveUp))
  await act(async () => button(t.goOnWith).click())
  assert.deepEqual(sent, [['board/carry-on', { taskId: 't' }]])
})

test('what the leader asks is answered with a press, said in the group once; without options there is nothing to press', async context => {
  const said = [], reported = []
  let refuse = true
  const led = options => ({ ...settling({ kind: 'question', text: '今晚上线吗？', options }), kind: 'led' })
  const props = { t, act: { ...deeds, report: error => reported.push(error) }, say: async (...args) => { said.push(args); if (refuse) throw Error('offline') } }
  const draw = await mount(context, h(Waiting, { ...props, asks: [led(['上线', '再等一天'])] }))
  assert.equal(text('.gc-wait h3'), t.asksYou('林一', '今晚上线吗？'))
  await act(async () => { button('上线').click() })
  assert.equal(reported.length, 1)
  refuse = false
  await act(async () => { button('上线').click(); button('上线').click() })
  await act(async () => button('再等一天').click())
  assert.deepEqual(said.map(([words]) => words), ['上线', '上线'])
  assert.equal(said[0][1], said[1][1], 'tried again it is the same message')
  await draw(h(Waiting, { ...props, asks: [{ ...led(), id: 'b' }] }))
  assert.equal(text('.gc-wait h3'), t.asksYou('林一', '今晚上线吗？'))
  assert.ok(!document.querySelector('.pc-card-actions'))
})

test('what was handed in reads as it does in a conversation, and a key sent to a program has a name', async context => {
  const draw = await mount(context, h(Waiting, { asks: [settling({ kind: 'review' }, { result: { text: '## 结论\n\n**可以上线**\n\n| 项 | 结果 |\n| --- | --- |\n| 登录 | 通过 |' } })], t, act: deeds, request: async () => {} }))
  assert.equal(text('.gc-ask h2'), '结论')
  assert.equal(text('.gc-ask strong'), '可以上线')
  assert.equal(text('.gc-ask td'), '登录')
  await draw(h(Waiting, { asks: [settling({ kind: 'review' })], above: '可以上线\n', t, act: deeds, request: async () => {} }))
  assert.ok(!document.querySelector('.gc-ask .pc-assistant'), 'what stands right above is not said twice')
  assert.ok(button(t.accept))
  assert.equal(wantOf({ toolName: 'shell', reason: 'Send "\u0003" to the session?' }).why, 'Send "Ctrl+C" to the session?')
})
