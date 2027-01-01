/** Drive the real page of a partner's chat against a fixed Host: what is sent shows at once, and what becomes of it shows on it. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { accountClientPlugin } from '../account/build.mjs'
import { appearanceClientPlugin } from '../appearance/build.mjs'
import { checkSource } from '../../../independent/client.mjs'

const result = await build({
  stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
    import React from 'react'
    import { createRoot } from 'react-dom/client'
    import { Task } from '../Task.jsx'
    import { UIProvider } from '../../../packages/ui/index.jsx'
    const root = createRoot(document.getElementById('root'))
    window.dispose = () => root.unmount()
    root.render(<UIProvider><Task visible lang="zh" notify={() => {}} /></UIProvider>)
  ` },
  plugins: [accountClientPlugin(checkSource), appearanceClientPlugin(checkSource)], write: false, bundle: true, outdir: 'out',
  platform: 'browser', format: 'iife', minify: true,
  loader: { '.ttf': 'file', '.woff2': 'file', '.webp': 'file', '.svg': 'file' },
})
const script = result.outputFiles.find(file => file.path.endsWith('.js')).text

async function until(check) {
  for (let tries = 0; tries < 400; tries++) {
    if (check()) return
    await delay(10)
  }
  assert.fail('Timeout: ' + check)
}

/** A page with one partner, whose Host does with a message what `send` says. */
async function page(t, { messages = [], running = false, send, clear, status = 'unknown', kept, first = null, greeting = null, noted = null, model = 'm', armed, moves, voice }) {
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://fixture.invalid/', pretendToBeVisual: true, runScripts: 'outside-only' })
  const { document } = window
  t.after(() => { window.dispose?.(); window.close() })
  window.matchMedia = query => ({ matches: !(moves && query.includes('reduced-motion')), addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  /** The rows that came in with motion, each with how long it waits unseen before it. */
  const entered = []
  window.Element.prototype.animate = function (frames, options) {
    if (this.dataset.key && frames[0].opacity === 0) entered.push(options.delay)
    return { finished: Promise.resolve() }
  }
  if (kept) window.localStorage.setItem('outbox:clara', JSON.stringify(kept))
  if (armed) window.localStorage.setItem('vora.tour.v1', JSON.stringify(armed))
  const told = new Set(), tell = event => { for (const fn of told) fn(event) }
  const host = { calls: [], chat: { partner: { id: 'clara', name: '知夏', jobTitle: '内容策划', running, status: 'active' }, messages, hasMore: false, interactions: [], work: [],
    first, greeting, noted, cleared: 0, queue: { inputs: [], paused: false }, streaming: { text: '', reasoning: '' }, cursor: { epoch: 'e', seq: 0 } } }
  window.vora = { subscribe: fn => { told.add(fn); return () => told.delete(fn) }, async request(method, payload) {
    host.calls.push([method, payload])
    switch (method) {
      case 'host/status': return { state: 'ready' }
      case 'tasks/draft': return { id: 'clara' }
      case 'draft/get': return { revision: 0, text: '' }
      case 'draft/save': return { revision: payload.revision + 1 }
      case 'partners/chat': return host.chat
      case 'voice/message/audio': case 'voice/message/heard': case 'voice/speech': case 'voice/speech/download': case 'voice/speech/remove': return voice(method, payload)
      case 'partners/warm': case 'partners/interrupt': case 'partners/work/stop': return {}
      case 'partners/status': return { status }
      case 'partners/send': return send(payload)
      case 'partners/clear': return clear()
      case 'partners/respond': case 'partners/greet': case 'partners/first-talk/begin': case 'partners/first-talk/set': case 'desktop/companion/set': case 'desktop/companion/sight': return {}
      case 'workspaces/list': return { workspaces: [] }
      case 'projects/list': return { projects: [] }
      case 'partners/list': return { partners: [] }
      case 'partners/model': return { catalog: { sources: [{ engine: 'dsh', id: 'p', models: [{ id: 'm', name: 'M' }] }] }, picks: { favorites: [], recent: [] }, route: { engine: 'dsh', provider: 'p', model },
        permissionModes: { current: 'ask', options: [{ id: 'ask', name: '请求批准' }, { id: 'full', name: '完全访问' }] } }
      case 'partners/model/describe': return {}
      case 'partners/suggestion': return host.chat.first?.step === 'call' ? { revision: 3, text: '叫我 Castle' } : { revision: null, text: null }
      default: throw Error(method)
    }
  } }
  window.eval(script)
  await until(() => document.getElementById('draft') && !document.getElementById('draft').disabled)
  return { window, document, host, tell, entered, field: () => document.getElementById('draft'), mine: () => [...document.querySelectorAll('.pc-user')].map(node => node.textContent),
    change(patch) { host.chat = { ...host.chat, ...patch }; tell({ type: 'chat-changed', chatId: 'clara' }) },
    say(text) {
      const field = document.getElementById('draft')
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(field, text)
      field.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertText' }))
      field.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' }))
    } }
}

test('a message shows with the press, the composer is free, and one bubble goes from sent to read to answered', async t => {
  const gate = Promise.withResolvers()
  const { document, host, field, mine, change, say } = await page(t, { send: () => gate.promise })
  assert.match(document.querySelector('.pt-empty').textContent, /知夏内容策划/u)
  assert.ok(!document.getElementById('stop'))
  say('在吗')
  await until(() => mine().length)
  assert.deepEqual([mine(), field().value, field().disabled], [['在吗'], '', false])
  const bubble = document.querySelector('.pc-user')
  const { clientId } = host.calls.find(([method]) => method === 'partners/send')[1]
  gate.resolve({ clientId })
  change({ partner: { ...host.chat.partner, running: true }, queue: { inputs: [{ id: 'q', clientId, content: { text: '在吗' }, departing: 'staging' }], paused: false } })
  await until(() => document.querySelector('.pt-under')?.textContent === '已送达')
  const read = { id: 'q', seq: 1, role: 'user', clientId, content: { text: '在吗' }, createdAt: 1 }
  change({ messages: [read], queue: { inputs: [], paused: false } })
  await until(() => document.querySelector('.pt-under')?.textContent === '已读')
  assert.ok(!document.querySelector('.gc-typing'), 'it reads before it writes')
  await until(() => document.querySelector('.gc-typing'))
  assert.ok(!document.querySelector('.pt-under'))
  const typing = document.querySelector('[data-typing]')
  change({ messages: [read, { id: 'a', seq: 2, role: 'assistant', content: { text: '在。\n\n说吧。' }, createdAt: 2 }], partner: { ...host.chat.partner, running: false } })
  await until(() => document.querySelectorAll('.gc-bubble').length === 2)
  assert.deepEqual([...document.querySelectorAll('.gc-bubble')].map(node => node.textContent), ['在。', '说吧。'])
  assert.ok(document.querySelector('.gc-bubble').closest('.pt-row') === typing, 'the typing bubble became the first of them')
  assert.ok(document.querySelector('.pc-user') === bubble, 'and the message kept its own all along')
  assert.deepEqual(mine(), ['在吗'])
})

test('what is said during an answer waits its turn, and there is one way to send it', async t => {
  const { window, document, host, field, change, say } = await page(t, { running: true, send: () => ({}), messages: [{ id: 'm', seq: 1, role: 'user', content: { text: '查天气' }, createdAt: 1 }] })
  change({ queue: { inputs: [], paused: false, steerable: true } })
  await until(() => document.querySelector('.gc-typing'))
  assert.ok(![...document.querySelectorAll('button')].some(button => /插话|立即发送/u.test(button.textContent + button.ariaLabel)))
  say('顺便看看明天')
  await until(() => asked(host, 'partners/send').length === 1)
  const [{ clientId }] = asked(host, 'partners/send')
  change({ queue: { inputs: [{ id: 'q', clientId, content: { text: '顺便看看明天' } }], paused: false, steerable: true } })
  await until(() => document.querySelector('.pc-queue-item'))
  assert.deepEqual([...document.querySelectorAll('.pc-queue-item button')].map(button => button.getAttribute('aria-label')), ['编辑这条消息', '删除这条消息'])
  // The primary modifier has no other way to send.
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(field(), '还有后天')
  field().dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertText' }))
  field().dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', metaKey: true }))
  await until(() => asked(host, 'partners/send').length === 2)
})

test('a message that did not go out stays, with the way to send the same one again', async t => {
  let lost = true
  const { document, host, field, mine, say } = await page(t, { send: () => { if (lost) throw Object.assign(new Error('timeout'), { code: 'timeout' }); return {} } })
  say('第一句')
  await until(() => document.querySelector('.pt-under[data-failed]'))
  assert.match(document.querySelector('.pt-under').textContent, /没发出去重发/u)
  assert.equal(field().value, '')
  say('第二句')
  await until(() => mine().length === 2)
  lost = false
  document.querySelector('.pt-under button').click()
  await until(() => host.calls.filter(([method]) => method === 'partners/send').length === 3)
  const [first, , again] = host.calls.filter(([method]) => method === 'partners/send').map(([, payload]) => ({ ...payload }))
  assert.deepEqual([again.clientId, again.text], [first.clientId, '第一句'])
})

test('what was not sent before a restart is still there, and what arrived after all is not', async t => {
  const { mine } = await page(t, { messages: [{ id: 'm', seq: 1, role: 'user', clientId: 'c1', content: { text: '到了' }, createdAt: 1 }],
    kept: [{ clientId: 'c1', text: '到了', at: 1 }, { clientId: 'c2', text: '没到', at: 2 }] })
  assert.deepEqual(mine(), ['到了', '没到'])
})

test('the bubble says what the partner is at, and stopping stands beside it', async t => {
  const { document, host } = await page(t, { running: true, messages: [{ id: 'm', seq: 1, role: 'user', content: { text: '查天气' }, createdAt: 1 },
    { id: 'u', seq: 2, role: 'tool_use', toolUseId: 't', content: { name: 'web_search', arguments: '{"query":"天气"}' }, createdAt: 2 }] })
  await until(() => document.querySelector('.gc-typing'))
  assert.ok(!document.querySelector('.pc-work'))
  assert.match(document.querySelector('.gc-typing').getAttribute('aria-label'), /知夏 .*天气/u)
  assert.equal(document.querySelector('.gc-typing').textContent, '正在搜索网页')
  document.querySelector('.pt-acts button[aria-label="停下"]').click()
  await until(() => host.calls.some(([method]) => method === 'partners/interrupt'))
})

test('a task in the background keeps the bubble, which says the step, holds a short one, and stops that task alone', async t => {
  const asked = { id: 'm', seq: 1, role: 'user', content: { text: '查天气' }, createdAt: 1 }, told = { id: 'a', seq: 3, role: 'assistant', content: { text: '我来查。', quick: true }, createdAt: 3 }
  const step = (seq, role, toolUseId, content) => ({ id: 's' + seq, seq, role, toolUseId, content: { ...content, work: 'w' }, createdAt: seq })
  const search = step(4, 'tool_use', 't', { name: 'web_search', arguments: '{"query":"上海天气"}' }), found = step(5, 'tool_result', 't', { text: '晴' })
  const task = (...steps) => ({ quick: true, replying: false, messages: [asked, told, ...steps], work: [{ id: 'w', text: '查天气', messageId: 'm', startedAt: 2, waiting: null, steps }] })
  const { document, host, change } = await page(t, { messages: [asked] })
  const words = () => document.querySelector('.gc-typing')?.textContent
  change(task())
  await until(() => words() === '正在思考')
  change(task(search))
  await until(() => words() === '正在搜索网页')
  change(task(search, found))
  await delay(200)
  assert.equal(words(), '正在搜索网页', 'long enough to be read')
  await until(() => words() === '正在思考')
  document.querySelector('[data-typing] button[aria-label="停下"]').click()
  await until(() => host.calls.some(([method, payload]) => method === 'partners/work/stop' && payload.workId === 'w'))
  assert.ok(!host.calls.some(([method]) => method === 'partners/interrupt'))
  change({ ...task(search, found), replying: true })
  await until(() => words() === '正在输入')
  change({ ...task(search), work: [{ ...task(search).work[0], waiting: 'approval' }], interactions: [{ id: 'i', kind: 'approval', toolName: 'exec', reason: 'x' }] })
  await until(() => !document.querySelector('.gc-typing'))
  change({ replying: false, interactions: [], work: [], messages: [asked, told, search, found, step(6, 'assistant', null, { text: '明天晴。' }), step(7, 'notice', null, { kind: 'work-end', outcome: 'completed', text: '查天气', messageId: 'm', startedAt: 2 })] })
  await until(() => said(document).at(-1) === '明天晴。')
  assert.ok(!document.querySelector('.gc-typing'))
})

test('while it thinks, what it thinks can be looked at, and the look stays open when it answers', async t => {
  const asked = { id: 'm', seq: 1, role: 'user', content: { text: '帮我想想' }, createdAt: 1 }
  const { document, host, change } = await page(t, { running: true, messages: [asked] })
  const look = () => document.querySelector('.pt-behind')
  await until(() => document.querySelector('.pt-status button'))
  assert.deepEqual([...document.querySelectorAll('[data-typing] button')].map(node => node.getAttribute('aria-label')), ['知夏 正在输入，查看过程', '停下'])
  document.querySelector('.pt-status button').click()
  await until(look)
  assert.match(look().textContent, /正在工作/u, 'before the first thought there is that it is at work')
  change({ streaming: { text: '', reasoning: '先看预算' } })
  await until(() => look().querySelector('.pc-thought')?.textContent === '先看预算')
  assert.match(look().textContent, /正在思考/u)
  change({ streaming: { text: '', reasoning: '先看预算，再看时间' } })
  await until(() => look().querySelector('.pc-thought').textContent === '先看预算，再看时间')
  assert.deepEqual(said(document), [], 'the talk itself shows only that it is typing')
  const thought = { id: 'h', seq: 2, role: 'thinking', content: { text: '先看预算，再看时间。' }, createdAt: 9001 }
  change({ streaming: { text: '', reasoning: '' }, messages: [asked, thought, { id: 'a', seq: 3, role: 'assistant', content: { text: '想好了。' }, createdAt: 9500 }], partner: { ...host.chat.partner, running: false } })
  await until(() => said(document)[0] === '想好了。')
  assert.match(look().textContent, /思考了 9 秒先看预算，再看时间。/u)
})

const talked = [
  { id: 'm1', seq: 1, role: 'user', clientId: 'c1', content: { text: '你好' }, createdAt: 1000 },
  { id: 'm2', seq: 2, role: 'assistant', content: { text: '在的' }, createdAt: 2000 },
  { id: 'm3', seq: 3, role: 'notice', content: { kind: 'compacted' }, createdAt: 3000 },
]
const button = (document, text) => [...document.querySelectorAll('button')].find(node => node.textContent === text)

test('a chat cleared by the partner is empty here as well, and nothing of it comes back with what is said next', async t => {
  const failed = { clientId: 'lost', text: '没发出去的', quote: null, at: 1, steer: false, lost: false }
  const { document, change, mine } = await page(t, { messages: talked, kept: [failed] })
  assert.deepEqual(mine(), ['你好', '没发出去的'])
  assert.equal(document.body.textContent.includes('压缩'), false, 'a talk has no line about the context')
  change({ interactions: [{ id: 'host:1', kind: 'approval', confirm: 'clear', toolName: 'chat_clear', reason: '原话' }] })
  await until(() => document.getElementById('approval')?.textContent)
  assert.equal(document.getElementById('approval').textContent, '清空聊天记录聊天记录和上下文会删除，知夏 记住的事会保留。取消清空')
  change({ interactions: [], messages: [], cleared: 4 })
  await until(() => document.querySelector('.pt-empty'))
  assert.deepEqual(mine(), [])
  change({ messages: [{ id: 'm5', seq: 5, role: 'user', clientId: 'c5', content: { text: '重新开始' }, createdAt: 5000 }] })
  await until(() => mine().length)
  assert.deepEqual(mine(), ['重新开始'])
})

test('summing up older parts while the user waits is not called typing', async t => {
  const { document, change } = await page(t, { messages: talked })
  change({ compacting: true })
  await until(() => document.querySelector('.gc-typing'))
  assert.equal(document.querySelector('.gc-typing').textContent, '正在回顾之前的聊天')
  change({ compacting: false, replying: true })
  await until(() => document.querySelector('.gc-typing')?.textContent === '正在输入')
})

test('a wish to open a group and its answer stand in the talk after what was said', async t => {
  const said = { id: 'm', seq: 1, role: 'assistant', content: { text: '我想拉上林舟。' }, createdAt: 1 }
  const { document, change } = await page(t, { messages: [said] })
  const kinds = () => [...document.querySelectorAll('.pt-row')].map(node => node.dataset.kind)
  change({ requests: [{ id: 'r', ability: 'groups', partnerId: 'clara', chatId: 'clara', groupId: null, name: '周报', goal: '写完', reason: '两个人快', projectName: null, members: [{ id: 'lin', name: '林舟', duty: '写数据' }], createdAt: 2 }] })
  await until(() => document.querySelector('.gc-wait'))
  assert.deepEqual(kinds(), ['time', 'said', 'ask'])
  assert.equal(document.querySelectorAll('.gc-typing').length, 0, 'nobody writes while the user is asked')
  change({ requests: [], messages: [said, { id: 'n', seq: 2, role: 'notice', source: 'host', content: { kind: 'request-answer', requestId: 'r', ability: 'groups', state: 'granted', made: { kind: 'group', id: 'g' }, name: '周报', text: '' }, createdAt: 3 }] })
  await until(() => !document.querySelector('.gc-wait'))
  assert.deepEqual(kinds(), ['time', 'said', 'other'])
  assert.equal(document.querySelector('[data-kind="other"] .gc-from').textContent, '周报')
})

const WAITING = { step: 'waiting' }
const HELLO = { id: 'h', seq: 1, clientId: 'first-talk:hello', role: 'assistant', content: { text: '你好，我是 Vora。', quick: 1 }, createdAt: 1 }
const ALOUD = { ...HELLO, id: 'v', seq: 2, clientId: 'first-talk:voice', content: { text: '终于见面啦。', quick: 1, spoken: { speaker: 'serena', language: 'zh', recorded: 'hello' } }, voice: { phase: 'ready', seconds: 12.4, levels: Array(36).fill(.5), heard: false } }
const WHO = { ...HELLO, id: 'w', seq: 3, clientId: 'first-talk:who', content: { text: '先认识一下，我该怎么称呼你？', quick: 1 } }
const said = document => [...document.querySelectorAll('.gc-bubble')].filter(node => !node.querySelector('.gc-typing')).map(node => node.textContent)
const asked = (host, name) => host.calls.filter(([method]) => method === name).map(([, payload]) => ({ ...payload }))

test('a new user is spoken to first: a line, a voice message and a question, one after the other, then what to answer is suggested in the composer', async t => {
  const { document, host, change, field, mine } = await page(t, { first: WAITING, moves: true, send: () => new Promise(() => {}) })
  await until(() => asked(host, 'partners/first-talk/begin').length)
  assert.deepEqual(asked(host, 'partners/first-talk/begin'), [{ chatId: 'clara', lang: 'zh', want: '' }])
  change({ messages: [HELLO, ALOUD, WHO], first: { step: 'call' } })
  await until(() => document.querySelector('.gc-typing'))
  assert.ok(!document.querySelector('.pc-composer-suggestion'))
  await until(() => said(document).length === 1 && /正在讲话/u.test(document.querySelector('.gc-typing')?.textContent))
  await until(() => document.querySelector('.pt-voice') && /正在输入/u.test(document.querySelector('.gc-typing')?.textContent))
  await until(() => said(document).length === 3)
  const shown = () => document.querySelector('.pc-composer-suggestion > span')?.textContent
  await until(() => shown() === '叫我 Castle')
  assert.deepEqual([said(document)[0], said(document)[2]], [HELLO.content.text, WHO.content.text])
  document.querySelector('.pc-composer-suggestion > kbd').click()
  await until(() => field().value === '叫我 Castle' && !shown())
  assert.equal(asked(host, 'partners/first-talk/begin').length, 1)
  await until(() => asked(host, 'desktop/companion/set').length)
  assert.deepEqual(asked(host, 'desktop/companion/set'), [{ enabled: true }], 'she comes out on the desktop')
})

test('a new partner is asked for its greeting once, and is seen writing until it came', async t => {
  const { document, host, change } = await page(t, { greeting: 'due' })
  await until(() => asked(host, 'partners/greet').length && document.querySelector('.gc-typing'))
  change({ greeting: 'writing' })
  await delay(50)
  assert.deepEqual([asked(host, 'partners/greet'), said(document)], [[{ chatId: 'clara', lang: 'zh' }], []])
  change({ greeting: null, messages: [{ ...HELLO, clientId: 'greeting', content: { text: '你好，我是林一。', quick: 1 } }] })
  await until(() => said(document).length === 1 && !document.querySelector('.gc-typing'))
  assert.deepEqual(said(document), ['你好，我是林一。'])
})

test('she waits for the tour, and without a model says only what is missing', async t => {
  const touring = await page(t, { first: WAITING, armed: { seen: [] } })
  // As long as she takes to come out on the desktop.
  await delay(2200)
  assert.deepEqual([asked(touring.host, 'partners/first-talk/begin'), asked(touring.host, 'desktop/companion/set')], [[], []])
  const bare = await page(t, { first: WAITING, model: '', armed: { seen: ['work'] } })
  await until(() => said(bare.document).length === 2)
  assert.deepEqual(said(bare.document), ['你好，我是 Vora。', '先接一个模型，我们就能开始了。'])
  assert.deepEqual(asked(bare.host, 'partners/first-talk/begin'), [])
})

test('the card of what she noted changes it where it stands', async t => {
  const { document, host } = await page(t, { messages: [{ id: 'n', seq: 1, role: 'notice', content: { kind: 'first-talk-noted' }, createdAt: 1 }], noted: { call: '老康', style: '', name: '小满' },
    first: { step: 'offers' } })
  await until(() => document.querySelector('.pt-noted'))
  assert.deepEqual([...document.querySelectorAll('.pt-noted dd')].map(node => node.textContent), ['老康', '默认', '小满'])
  document.querySelector('[aria-label="修改称呼你"]').click()
  await until(() => document.querySelector('.pt-noted input'))
  const input = document.querySelector('.pt-noted input')
  input.value = ' 阿堡 '
  input.dispatchEvent(new input.ownerDocument.defaultView.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' }))
  await until(() => asked(host, 'partners/first-talk/set').length)
  assert.deepEqual(asked(host, 'partners/first-talk/set'), [{ chatId: 'clara', call: '阿堡' }])
})

const SPOKEN = { id: 'v', seq: 2, role: 'assistant', content: { text: '在呢。\n\n我一直都在。', quick: 1, spoken: { speaker: 'serena', language: 'zh' } }, createdAt: 2 }
const WISH = { id: 'm', seq: 1, role: 'user', content: { text: '发条语音给我' }, createdAt: 1 }
const READY = { phase: 'ready', seconds: 4.4, levels: Array(36).fill(.5), heard: false }
const voiced = voice => ({ ...SPOKEN, voice })
const labelled = (document, start) => [...document.querySelectorAll('button')].find(node => node.getAttribute('aria-label')?.startsWith(start))
function withSound(window) {
  const sounds = []
  window.URL.createObjectURL = () => 'blob:sound'
  window.URL.revokeObjectURL = () => {}
  window.Audio = class {
    constructor(address) { this.address = address; this.duration = 4.4; this.currentTime = 0; sounds.push(this) }
    async play() { this.onplay() }
    pause() { this.onpause() }
  }
  return sounds
}

test('a voice message is one bubble that plays, pauses, shows its words and is marked until it was played', async t => {
  const { window, document, host, tell, change } = await page(t, { messages: [WISH, voiced(READY)], voice(method) {
    if (method === 'voice/message/audio') return { audio: new Uint8Array(4), mediaType: 'audio/wav' }
    const view = { ...READY, heard: true }
    change({ messages: [WISH, voiced(view)] })
    tell({ type: 'voice.message', chatId: 'clara', id: 'v', view })
    return {}
  } })
  assert.equal(asked(host, 'desktop/companion/sight').at(-1).chatIds.join(), 'clara', 'the desktop knows that this chat is on the page')
  const sounds = withSound(window)
  await until(() => labelled(document, '播放语音'))
  assert.equal(labelled(document, '播放语音').getAttribute('aria-label'), '播放语音，4 秒')
  assert.deepEqual([said(document), Boolean(document.querySelector('.pt-unheard'))], [['0:04'], true])
  labelled(document, '播放语音').click()
  await until(() => labelled(document, '暂停语音'))
  await until(() => !document.querySelector('.pt-unheard'))
  assert.equal(asked(host, 'voice/message/heard').length, 1)
  sounds[0].currentTime = 2.2
  sounds[0].ontimeupdate()
  await until(() => document.querySelectorAll('.pt-wave [data-past]').length === 18)
  labelled(document, '暂停语音').click()
  await until(() => labelled(document, '播放语音'))
  labelled(document, '播放语音').click()
  await until(() => labelled(document, '暂停语音'))
  sounds[0].onended()
  await until(() => labelled(document, '播放语音') && !document.querySelector('.pt-wave [data-past]'))
  assert.equal(sounds.length, 1, 'going on is the same sound')
  document.querySelector('.pt-voice').dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, clientX: 5, clientY: 5 }))
  await until(() => [...document.querySelectorAll('[role="menuitem"]')].some(node => node.textContent === '转文字'))
  const items = [...document.querySelectorAll('[role="menuitem"]')]
  assert.ok(['复制文字', '引用'].every(label => items.some(node => node.textContent === label)))
  items.find(node => node.textContent === '转文字').click()
  await until(() => document.querySelector('.pt-voice-words')?.textContent === '在呢。\n\n我一直都在。')
})

test('the bars of a voice message move it: by a press, by dragging and with the keys', async t => {
  const { window, document } = await page(t, { messages: [WISH, voiced({ ...READY, heard: true })], voice: method => method === 'voice/message/audio' ? { audio: new Uint8Array(4), mediaType: 'audio/wav' } : {} })
  const sounds = withSound(window), captured = new Set()
  await until(() => document.querySelector('.pt-wave'))
  const wave = document.querySelector('.pt-wave'), past = () => document.querySelectorAll('.pt-wave [data-past]').length
  wave.getBoundingClientRect = () => ({ left: 100, width: 360 })
  Object.assign(wave, { setPointerCapture: id => captured.add(id), hasPointerCapture: id => captured.has(id) })
  const point = (type, clientX, button = 0) => wave.dispatchEvent(Object.assign(new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX, button }), { pointerId: 1 }))
  const release = x => { point('pointerup', x); captured.clear(); point('lostpointercapture', x) }
  point('pointerdown', 285, 2)
  point('pointerup', 285, 2)
  assert.equal(sounds.length, 0, 'the right button opens the menu')
  point('pointerdown', 285)
  await until(() => past() === 18)
  assert.equal(sounds.length, 0, 'it is moved once it is let go')
  release(285)
  await until(() => labelled(document, '暂停语音') && sounds.length)
  assert.equal(sounds[0].currentTime, 2.2)
  point('pointerdown', 285)
  point('pointermove', 900)
  await until(() => past() === 35)
  assert.equal(sounds[0].currentTime, 2.2)
  point('pointermove', 40)
  await until(() => past() === 0)
  release(40)
  await until(() => wave.getAttribute('aria-valuetext') === '0:00')
  assert.deepEqual([sounds.length, sounds[0].currentTime], [1, 0], 'left of the bars is the very beginning')
  const press = key => wave.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key }))
  press('End')
  await until(() => past() === 35)
  press('ArrowLeft')
  await until(() => past() === 34)
  press('Home')
  await until(() => past() === 0)
  assert.equal(sounds[0].currentTime, 0)
})

test('the first voice message offers the download in its place and turns into the message there', async t => {
  const missing = { phase: 'missing', loaded: 0, total: 873_894_144 }
  const { document, host, tell, change } = await page(t, { messages: [WISH, voiced({ phase: 'model' })], voice: method => method === 'voice/speech/download' ? { ...missing, phase: 'downloading' } : missing })
  await until(() => document.querySelector('.pt-install .pc-card-actions'))
  assert.match(document.querySelector('.pt-install').textContent, /约 874 MB，只需下载一次/u)
  assert.equal(asked(host, 'voice/speech/download').length, 0, 'nothing is downloaded unasked')
  button(document, '下载').click()
  await until(() => button(document, '取消下载'))
  const row = document.querySelector('.pt-install').closest('.pt-row')
  tell({ type: 'voice.speech', model: { ...missing, phase: 'downloading', loaded: 437_000_000 } })
  await until(() => document.querySelector('.pt-install').textContent.includes('437 MB / 874 MB'))
  const stands = view => { change({ messages: [WISH, voiced(view)] }); tell({ type: 'voice.message', chatId: 'clara', id: 'v', view }) }
  stands({ phase: 'making', offered: true })
  await until(() => document.querySelector('.gc-typing')?.textContent === '正在讲话')
  stands(READY)
  await until(() => labelled(document, '播放语音'))
  assert.ok(document.querySelector('.pt-voice').closest('.pt-row') === row)
})

test('a voice message whose sound cannot be made is read', async t => {
  const { document } = await page(t, { messages: [WISH, voiced({ phase: 'failed' })] })
  await until(() => said(document)[0]?.includes('我一直都在'))
  assert.equal(document.querySelector('.pt-voice'), null)
})

test('a voice message comes out of the one bubble that says it is speaking, however its turn goes on', async t => {
  const { window, document, host, change, tell } = await page(t, { messages: [WISH], running: true })
  const bubbles = () => [...document.querySelectorAll('.gc-bubble')].map(node => node.querySelector('.gc-typing')?.textContent ?? (node.matches('.pt-voice') ? '语音' : node.textContent))
  await until(() => bubbles()[0] === '正在输入')
  const seen = []
  const note = () => { const now = bubbles().join('|'); if (seen.at(-1) !== now) seen.push(now) }
  new window.MutationObserver(note).observe(document.querySelector('.pt-talk'), { childList: true, subtree: true, characterData: true })
  const row = document.querySelector('[data-typing]')
  change({ messages: [WISH, voiced({ phase: 'making' })] })
  await until(() => bubbles()[0] === '正在讲话')
  change({ partner: { ...host.chat.partner, running: false } })
  await delay(150)
  change({ partner: { ...host.chat.partner, running: true }, messages: [WISH, voiced(READY)] })
  tell({ type: 'voice.message', chatId: 'clara', id: 'v', view: READY })
  await until(() => bubbles()[0] === '语音')
  await delay(200)
  assert.deepEqual(seen, ['正在讲话', '语音'], 'one at a time, and none in between')
  assert.ok(document.querySelector('.pt-voice').closest('.pt-row') === row)
})

test('having spoken it does not go on typing until its turn ends, unless it does something', async t => {
  const answer = { id: 'a', seq: 2, role: 'assistant', content: { text: '好的' }, createdAt: 2 }
  const { document, change } = await page(t, { messages: [WISH], running: true })
  await until(() => document.querySelector('.gc-typing'))
  change({ messages: [WISH, answer] })
  await until(() => said(document)[0] === '好的')
  await delay(200)
  assert.ok(!document.querySelector('.gc-typing'))
  change({ messages: [WISH, answer, { id: 'u', seq: 3, role: 'tool_use', toolUseId: 't', content: { name: 'web_search', arguments: '{"query":"天气"}' }, createdAt: 3 }] })
  await until(() => document.querySelector('.gc-typing')?.textContent === '正在搜索网页')
  change({ messages: [WISH, answer, { id: 'u', seq: 3, role: 'tool_use', toolUseId: 't', content: { name: 'web_search', arguments: '{"query":"天气"}' }, createdAt: 3 }, { id: 'r', seq: 4, role: 'tool_result', toolUseId: 't', content: { text: '晴' }, createdAt: 4 }] })
  await until(() => document.querySelector('.gc-typing')?.textContent === '正在思考')
  change({ messages: [WISH, answer], streaming: { text: '还有', reasoning: '' } })
  await until(() => document.querySelector('.gc-typing')?.textContent === '正在输入')
})

test('handing work over leaves no gap in the bubble, and what waits is seen and dropped where the work is', async t => {
  const told = { id: 'a', seq: 2, role: 'assistant', content: { text: '好，我去看', quick: true }, createdAt: 2 }
  const queued = [{ id: 'w', text: '查天气', messageId: 'm' }, { id: 'x', text: '订会议室', messageId: 'm' }]
  const { document, host, change } = await page(t, { messages: [WISH], running: true })
  const words = () => document.querySelector('.gc-typing')?.textContent
  change({ quick: true, replying: true, work: queued })
  await until(() => words() === '正在输入')
  change({ messages: [WISH, told] })
  await until(() => words() === '正在思考')
  const row = document.querySelector('[data-typing]')
  change({ replying: false })
  await delay(150)
  assert.equal(document.querySelector('[data-typing]'), row, 'its session still opens')
  change({ work: [{ ...queued[0], startedAt: 5, waiting: null, steps: [] }, queued[1]] })
  await delay(150)
  assert.deepEqual([document.querySelector('[data-typing]') === row, words(), document.querySelectorAll('.gc-typing').length], [true, '正在思考', 1])
  assert.ok(!document.body.textContent.includes('后台任务'))
  assert.ok(!document.body.textContent.includes('订会议室'))
  document.querySelector('.pt-status button').click()
  await until(() => document.querySelector('.pt-next'))
  assert.match(document.querySelector('.pt-behind').textContent, /查天气.*接下来订会议室/u)
  document.querySelector('.pt-next button').click()
  await until(() => host.calls.some(([method, payload]) => method === 'partners/work/stop' && payload.workId === 'x'))
})

test('what a partner did after it spoke is looked at beside its last words', async t => {
  const { document } = await page(t, { messages: [WISH, { id: 'a', seq: 2, role: 'assistant', content: { text: '好。\n\n我记下来。' }, createdAt: 2 },
    { id: 'u', seq: 3, role: 'tool_use', toolUseId: 't', content: { name: 'web_search', arguments: '{"query":"天气"}' }, createdAt: 3 }, { id: 'r', seq: 4, role: 'tool_result', toolUseId: 't', content: { text: '晴' }, createdAt: 4 }] })
  await until(() => said(document).length === 2)
  assert.deepEqual([...document.querySelectorAll('.pt-row')].map(row => row.dataset.kind), ['time', 'mine', 'said', 'said'])
  assert.deepEqual([...document.querySelectorAll('[data-kind="said"]')].map(row => [...row.querySelectorAll('.pt-acts button')].map(node => node.getAttribute('aria-label'))), [['引用'], ['查看过程']])
  document.querySelector('[data-kind="said"] button[aria-label="查看过程"]').click()
  await until(() => document.querySelector('.pt-behind')?.textContent.includes('天气'))
})

test('a cleared screen hides what was said and nothing else, until earlier messages are asked for', async t => {
  const { window, document, host, change, field, mine, say } = await page(t, { messages: talked })
  const hidden = () => window.localStorage.getItem('screen:clara')
  say('/clear')
  await until(() => document.querySelector('.pt-empty'))
  assert.deepEqual([mine(), field().value, hidden()], [[], '', '3'])
  assert.ok(!host.calls.some(([method]) => ['partners/clear', 'partners/send'].includes(method)), 'the Host hears nothing of it')
  change({ messages: [...talked, { id: 'm4', seq: 4, role: 'user', clientId: 'c4', content: { text: '接着说' }, createdAt: 4000 }] })
  await until(() => mine().length)
  assert.deepEqual(mine(), ['接着说'])
  button(document, '更早的消息').click()
  await until(() => mine().length === 2)
  assert.deepEqual([mine(), hidden(), Boolean(button(document, '更早的消息'))], [['你好', '接着说'], null, false])
})

test('clearing the chat itself asks first, and the partner keeps only what it remembers', async t => {
  const { document, host, field, mine, say } = await page(t, { messages: talked, clear: () => { host.chat = { ...host.chat, messages: [], cleared: 4 }; return { cleared: true } } })
  say('/reset')
  await until(() => document.querySelector('.vora-dialog'))
  assert.match(document.querySelector('.vora-dialog').textContent, /清空聊天记录聊天记录和上下文会删除，知夏 记住的事会保留。取消清空/u)
  assert.deepEqual([mine(), field().value], [['你好'], ''])
  button(document, '清空').click()
  await until(() => document.querySelector('.pt-empty'))
  assert.equal(host.calls.filter(([method]) => method === 'partners/clear').length, 1)
})

test('what was said before is there at once, and however much comes together is soon in sight', async t => {
  const said = count => Array.from({ length: count }, (_, index) => ({ id: 'm' + index, seq: index + 1, role: 'assistant', author: 'clara', createdAt: 1000 + index, content: { text: '第' + index + '条' } }))
  const { document, host, tell, entered, change, field } = await page(t, { messages: said(40), moves: true })
  const rows = () => document.querySelectorAll('[data-kind="said"]').length
  await until(() => rows() === 40)
  assert.deepEqual(entered, [], 'opened')
  tell({ type: 'host.status', state: 'starting' })
  await until(() => field().disabled)
  host.chat = { ...host.chat, messages: said(80) }
  tell({ type: 'host.status', state: 'ready', generation: 2 })
  await until(() => rows() === 80)
  assert.deepEqual(entered, [], 'read again after the Host was away')
  change({ messages: said(83) })
  await until(() => rows() === 83)
  assert.deepEqual(entered.splice(0), [0, 90, 180])
  change({ messages: said(183) })
  await until(() => rows() === 183)
  assert.equal(entered.length, 100)
  assert.ok(Math.max(...entered) < 500)
})
