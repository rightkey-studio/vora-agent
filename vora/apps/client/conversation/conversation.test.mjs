/** Keyless conversation acceptance, including the same controller used by the independent renderer. */
import assert from 'node:assert/strict'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Provider as TooltipProvider } from '@radix-ui/react-tooltip'
import { createChatStore } from '../../../packages/partners/ui/chat-store.js'
import { planRequest } from '../../../packages/partners/ui/composer-tools.js'
import { buildTimeline } from '../../../packages/partners/ui/timeline.js'
import { ApiError, validate } from '../../../packages/client-api/index.mjs'
import { QueuePanel } from './Cards.mjs'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { isFile, markAlone, mediaAlone, presented, producedImages, replyAddress, sameFile, shownIn } from './files.mjs'
import { taskSession, mergePage, readGrant } from './session.mjs'
import { setBegins } from '../board/begin.mjs'

const row = (seq, role, content, toolUseId) => ({ id: 'm' + seq, seq, role, content, toolUseId })
const snapshot = messages => ({
  partner: { id: 'p', running: false }, messages, hasMore: false, queue: { inputs: [], paused: false },
  interactions: [], streaming: { text: '', reasoning: '' }, cursor: { epoch: 'e', seq: 0 },
})

test('stored message updates replace tool output in place when replayed, decisions retain their order', async () => {
  const user = row(1, 'user', { text: 'Please open the document' })
  const use = row(2, 'tool_use', { name: 'open' }, 'tool')
  const approval = row(3, 'approval', { outcome: 'rejected', toolName: 'open' })
  const result = row(4, 'tool_result', { text: 'long output' }, 'tool')
  const rewritten = row(4, 'tool_result', { text: 'summary' }, 'tool')
  const assistant = row(5, 'assistant', { text: 'Reply' })
  const messages = [user, use, approval, result, assistant]
  const events = [...messages.slice(1), rewritten].map(message => ({ event: { type: 'message', message } }))
  events.splice(3, 0, { event: { type: 'delta', block: 'text', text: 'Rep' } })
  const page = new EventTarget()
  let replayed
  const done = new Promise(resolve => { replayed = resolve })
  let count = 0
  const store = createChatStore({
    document: page, onActivity: replayed,
    call(op, payload, signal) {
      validate(op, payload)
      if (op === 'partners/chat') return snapshot([user])
      if (++count === 1) return { cursor: { epoch: 'e', seq: events.length }, events }
      return new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }))
    },
  })
  const stop = store.watch('p')
  try {
    await done
    assert.equal(store.get('p').streaming.text, '')
    const expected = [user, use, approval, rewritten, assistant]
    assert.deepEqual(store.get('p').messages, expected)
    assert.deepEqual(mergePage(messages, [rewritten, assistant]), expected)
    const timeline = buildTimeline(store.get('p').messages)
    assert.deepEqual(timeline.map(item => item.kind), ['user', 'work', 'assistant'])
    assert.equal(timeline[1].steps.length, 1)
    assert.equal(timeline[1].steps[0].result.content.text, 'summary')
    assert.deepEqual(timeline[1].decisions.map(item => item.message.id), ['m3'])
  } finally { stop(); store.dispose() }
})

test('an empty new conversation asks for its draft again to follow the default model, a written one does not', async t => {
  const page = sessionPage(t)
  const drafts = []
  const chats = {
    empty: { task: { id: 'empty', project: null }, messages: [] },
    project: { task: { id: 'project', project: { id: 'w' } }, messages: [] },
    written: { task: { id: 'written', project: null }, messages: [row(1, 'user', { text: 'hi' })] },
    partner: { messages: [] },
  }
  page.vora = { subscribe: () => () => {}, async request(op, value) {
    validate(op, value)
    switch (op) {
      case 'host/status': return { state: 'ready' }
      case 'workspaces/list': return { workspaces: [] }
      case 'projects/list': return { projects: [] }
      case 'tasks/draft': drafts.push(value); return { id: value.projectId ? 'project' : 'empty' }
      case 'draft/get': return { revision: 0, text: '' }
      case 'partners/chat': return { ...snapshot([]), ...chats[value.chatId] }
      default: throw new Error('unexpected operation ' + op)
    }
  } }
  let view
  const session = taskSession(value => { view = value }, () => {}, () => true)
  t.after(() => session.dispose())
  await new Promise(resolve => setImmediate(resolve))
  const asked = async id => {
    await session.change(id)
    drafts.length = 0
    await session.followDefault()
    return [...drafts]
  }
  assert.deepEqual(await asked('empty'), [{}])
  assert.deepEqual(await asked('project'), [{ projectId: 'w' }])
  assert.deepEqual(await asked('written'), [])
  assert.deepEqual(await asked('partner'), [])
  const { opened } = view
  await session.change('partner')
  assert.equal(view.opened, opened + 1, 'opening the same conversation again reads its model anew')
})

test('another conversation comes forward once it is read, and the last one does when it cannot be', async t => {
  const page = sessionPage(t)
  let release
  page.vora = { subscribe: () => () => {}, async request(op, value) {
    validate(op, value)
    switch (op) {
      case 'host/status': return { state: 'ready' }
      case 'workspaces/list': return { workspaces: [] }
      case 'projects/list': return { projects: [] }
      case 'tasks/draft': return { id: 'first' }
      case 'draft/get': return { revision: 0, text: '' }
      case 'partners/chat':
        if (value.chatId === 'gone') throw Object.assign(new Error(), { code: 'not-found' })
        if (value.chatId === 'slow') await new Promise(resolve => { release = resolve })
        return snapshot([])
      default: throw new Error('unexpected operation ' + op)
    }
  } }
  let view
  const shown = []
  const session = taskSession(value => { view = value }, () => shown.push(view.id), () => true)
  t.after(() => session.dispose())
  const settled = () => new Promise(resolve => setImmediate(resolve))
  await settled()
  assert.deepEqual(shown, [])

  const opening = session.change('slow')
  await settled()
  assert.deepEqual(shown, [], 'the last one stays out of sight meanwhile')
  release()
  await opening
  assert.deepEqual(shown, ['slow'])

  const slow = session.change('slow')
  await settled()
  const { chatId } = session
  await session.change('other')
  release()
  await slow
  assert.deepEqual(shown, ['slow', 'other'], 'one that was given up for another never comes forward')
  assert.equal(chatId, 'slow')

  await session.change(undefined, true)
  assert.deepEqual(shown, ['slow', 'other'], 'behind a group it stays there')

  await assert.rejects(session.change('gone'))
  assert.deepEqual(shown, ['slow', 'other', 'first'])
  assert.equal(view.id, 'first')
})

test('a suggestion is asked for once per answer, and one for an earlier answer or another conversation is dropped', async t => {
  const page = sessionPage(t)
  const chats = { a: [row(1, 'user', { text: 'hi' }), row(2, 'assistant', { text: 'ok' })], b: [row(5, 'assistant', { text: 'yes' })] }
  const asked = []
  let answer
  page.vora = { subscribe: () => () => {}, async request(op, value) {
    validate(op, value)
    switch (op) {
      case 'host/status': return { state: 'ready' }
      case 'workspaces/list': return { workspaces: [] }
      case 'projects/list': return { projects: [] }
      case 'tasks/draft': return { id: 'a' }
      case 'draft/get': return { revision: 0, text: '' }
      case 'partners/chat': return { ...snapshot([]), messages: chats[value.chatId] }
      case 'partners/suggestion': asked.push(value.chatId); return new Promise(resolve => { answer = resolve })
      default: throw new Error('unexpected operation ' + op)
    }
  } }
  let view
  const session = taskSession(value => { view = value }, () => {}, () => true)
  t.after(() => session.dispose())
  await new Promise(resolve => setImmediate(resolve))
  await session.change('a')
  const first = session.suggest()
  await session.suggest()
  assert.deepEqual(asked, ['a'])
  answer({ revision: 2, text: '接着做' })
  await first
  assert.deepEqual(view.suggestion, { revision: 2, texts: ['接着做'] })
  chats.a.push(row(3, 'assistant', { text: 'more' }))
  await session.refresh()
  const late = session.suggest()
  await session.change('b')
  assert.equal(view.suggestion, null)
  answer({ revision: 3, text: '晚了' })
  await late
  assert.equal(view.suggestion, null)
  const none = session.suggest()
  answer({ revision: null, text: null })
  await none
  assert.equal(view.suggestion, null)
})

test('words after /plan are sent with plan mode on', async t => {
  assert.equal(planRequest('/plan 加一个导出按钮\n要支持 CSV'), '加一个导出按钮\n要支持 CSV')
  assert.deepEqual(['/plan ', '/planet x', '先 /plan x'].map(planRequest), [null, null, null])
  const page = sessionPage(t)
  const done = []
  let on = false
  page.vora = { subscribe: () => () => {}, async request(op, value) {
    validate(op, value)
    switch (op) {
      case 'host/status': return { state: 'ready' }
      case 'workspaces/list': return { workspaces: [] }
      case 'projects/list': return { projects: [] }
      case 'tasks/draft': return { id: 'a' }
      case 'draft/get': return { revision: 0, text: '' }
      case 'draft/save': return { revision: 1 }
      case 'partners/chat': return { ...snapshot([]), plan: { on, engine: 'codex', supported: true } }
      case 'partners/plan/set': on = value.on; done.push(op); return { on, engine: 'codex', supported: true }
      case 'partners/send': done.push(value.text); return { clientId: value.clientId, duplicate: false }
      default: throw new Error('unexpected operation ' + op)
    }
  } }
  let view
  const session = taskSession(value => { view = value }, () => {}, () => true)
  t.after(() => session.dispose())
  await new Promise(resolve => setImmediate(resolve))
  await session.change('a')
  await session.save('/plan 改首页')
  await session.planFor('改首页')
  assert.deepEqual(done, ['partners/plan/set', '改首页'])
  assert.equal(view.text, '')
  await session.planFor('改标题')
  assert.deepEqual(done.slice(2), ['改标题'], 'plan mode is on already')
})

test('words written for a task begin it once: sending names the task, a failure keeps it, taking it off sends plain words', async t => {
  const page = sessionPage(t), sent = []
  let fail = true
  page.vora = { subscribe: () => () => {}, async request(op, value) {
    validate(op, value)
    switch (op) {
      case 'host/status': return { state: 'ready' }
      case 'workspaces/list': return { workspaces: [] }
      case 'projects/list': return { projects: [] }
      case 'tasks/draft': return { id: 'a' }
      case 'draft/get': return { revision: 0, text: '' }
      case 'draft/save': return { revision: 1 }
      case 'partners/chat': return snapshot([])
      case 'partners/send':
        sent.push(value.taskId ?? null)
        if (fail) throw Object.assign(new Error('refused'), { code: 'model-unavailable' })
        return { clientId: value.clientId, duplicate: false }
      default: throw new Error('unexpected operation ' + op)
    }
  } }
  let view
  const session = taskSession(value => { view = value }, () => {}, () => true)
  t.after(() => session.dispose())
  await new Promise(resolve => setImmediate(resolve))
  await session.change('a')
  setBegins('a', { taskId: 't1', title: '测登录', text: '做这件任务' })
  await session.save('做这件任务')
  await session.send()
  assert.equal(view.begins?.taskId, 't1', 'refused, so it is still to begin')
  fail = false
  await session.send()
  assert.equal(view.begins, null)
  await session.save('再说一句')
  await session.send()
  setBegins('a', { taskId: 't2', title: '测支付', text: '做这件任务' })
  await session.save('做这件任务')
  await session.detach()
  assert.deepEqual([view.begins, view.text], [null, ''])
  assert.deepEqual(sent, ['t1', 't1', null])
})

test('editing a queued message holds the input, preserves stored attachments and restores the earlier draft', async () => {
  const calls = []
  const store = createChatStore({ document: new EventTarget(), call(op, value) {
    calls.push([op, validate(op, value)])
    return { heldMs: 60000 }
  } })
  const content = {
    text: 'queued', images: [{ id: 'a'.repeat(64), mediaType: 'image/png', name: 'img.png' }],
    files: [{ id: 'b'.repeat(64), name: 'file.md' }], quote: { messageId: 'm1' },
  }
  try {
    store.updateDraft('p', draft => ({ ...draft, text: 'not sent yet' }))
    assert.equal(await store.startEdit('p', { id: 'i', content }), true)
    assert.equal(await store.startEdit('p', { id: 'other', content }), false)
    store.updateDraft('p', draft => ({ ...draft, text: 'edited' }))
    assert.equal(await store.submit('p'), true)
    assert.equal(store.draft('p').text, 'not sent yet')
    assert.deepEqual(calls[1], ['partners/queue/edit', { chatId: 'p', inputId: 'i', ...content, text: 'edited' }])
    await store.startEdit('p', { id: 'i', content })
    store.cancelEdit('p')
    await new Promise(resolve => setImmediate(resolve))
    await store.removeQueued('p', 'i')
    await store.resumeQueue('p')
    assert.deepEqual(calls.map(([op]) => op.split('/').at(-1)), ['hold', 'edit', 'hold', 'release', 'remove', 'resume'])
  } finally { store.dispose() }
})

test('a queue held by a conversation in use elsewhere offers to try again, and to go on in a new one where there can be one', () => {
  const words = props => renderToStaticMarkup(React.createElement(TooltipProvider, null, React.createElement(QueuePanel, {
    chat: { queue: { paused: true, reason: 'thread-in-use', inputs: [{ id: 'i', content: { text: 'now' } }] } }, store: {}, chatId: 'p', edit: null, live: false, ...props,
  })))
  const task = words({ onContinue() {} })
  for (const part of ['正在 ChatGPT 或 Codex 中使用，1 条等待发送', '重试', '新开对话继续']) assert.ok(task.includes(part), part)
  assert.ok(!words({}).includes('新开对话'))
})

test('a waiting message can be sent at once only into a turn that takes it, and its click never fails for having been sent', async () => {
  const input = { id: 'i', content: { text: 'now' } }
  const labels = (chat, props) => [...renderToStaticMarkup(React.createElement(TooltipProvider, null, React.createElement(QueuePanel, {
    chat, store: {}, chatId: 'p', edit: null, live: true, ...props,
  }))).matchAll(/aria-label="([^"]+)"/g)].map(match => match[1]).slice(1)
  const waiting = queue => ({ queue: { paused: false, steerable: true, inputs: [input], ...queue } })
  const buttons = (queue, props) => labels(waiting(queue), props)
  const partners = queue => labels({ ...waiting(queue), partner: { id: 'p' } })
  assert.deepEqual(buttons({}), ['立即发送', '编辑这条消息', '删除这条消息'])
  const waits = ['编辑这条消息', '删除这条消息']
  assert.deepEqual(partners({}), waits, 'in a partner\'s own chat it waits its turn')
  assert.deepEqual(buttons({}, { live: false }), waits)
  assert.deepEqual(buttons({ steerable: false }), waits)
  assert.deepEqual(buttons({ paused: true }), waits)
  assert.deepEqual(buttons({}, { edit: { inputId: 'i', phase: 'editing' } }), waits)
  assert.deepEqual(buttons({ inputs: [{ ...input, steering: true }] }), [], 'a message on its way shows in the timeline')
  assert.deepEqual(buttons({ inputs: [{ ...input, departing: 'opening' }] }), [], 'so does one whose session still opens')

  let refusal = null
  const calls = []
  const store = createChatStore({ document: new EventTarget(), async call(op, value) {
    calls.push([op, value])
    if (refusal) throw new ApiError(refusal)
    return { steering: true }
  } })
  try {
    await store.steerQueued('p', 'i')
    assert.deepEqual(calls, [['partners/queue/steer', { chatId: 'p', inputId: 'i' }]])
    refusal = 'input-sent'
    await store.steerQueued('p', 'i')
    assert.equal(store.get('p').notice, '')
    refusal = 'steer-refused'
    await store.steerQueued('p', 'i')
    assert.equal(store.get('p').notice, '没能立即发送，消息还在队列里')
    store.waiting('p', [{ id: 'i' }])
    assert.ok(store.get('p').notice)
    store.waiting('p', [])
    assert.equal(store.get('p').notice, '', 'it is over once the input went')
  } finally { store.dispose() }
})

/** What a page has of an answer, first to last: words, `[address]` for a file shown in place, `(address)` for one that is a link. */
function laid(text) {
  const draw = field => ({ node, [field]: address }) => 'dataAlone' in node.properties ? `\n[${decodeURIComponent(address)}]\n` : `(${decodeURIComponent(address)})`
  const html = renderToStaticMarkup(React.createElement(Markdown, { urlTransform: replyAddress, remarkPlugins: [remarkGfm], rehypePlugins: [markAlone], components: { a: draw('href'), img: draw('src') } }, text))
  return html.replace(/<\/?(?:p|div|li|h\d|td|th)\b[^>]*>/gu, '\n').replace(/<[^>]*>/gu, '').split('\n').map(line => line.trim()).filter(Boolean)
}
const numbers = [1, 2, 3, 4, 5]

test('pictures with a heading above and a link to the same file below are shown, each once and in order', () => {
  for (const type of ['webp', 'jpg']) for (const between of ['\n', '\n\n']) {
    const text = numbers.map(n => `**第 ${n} 张**\n![图](/work/.shots/${n}.${type})\n[文件](file:///work/.shots/${n}.${type})`).join(between)
    assert.deepEqual(laid(text), numbers.flatMap(n => [`第 ${n} 张`, `[/work/.shots/${n}.${type}]`]))
    assert.deepEqual(shownIn(text), numbers.map(n => `/work/.shots/${n}.${type}`))
  }
  // One file written in both ways, in one paragraph and in two.
  for (const between of ['\n', '\n\n']) assert.deepEqual(laid(`两种写法：\n![图](/work/a.png)${between}![图](file:///work/a.png)`), ['两种写法：', '[/work/a.png]'])
  assert.deepEqual(laid('![图](/work/a.png)\n[打开文件](file:///work/a.png)'), ['[/work/a.png]'])
  assert.deepEqual(laid('![图](/work/a.png) [打开文件](file:///work/a.png)'), ['[/work/a.png]'])
  assert.deepEqual(laid('好了\n\n![图](/work/a.png)\n\n怎么样'), ['好了', '[/work/a.png]', '怎么样'])
})

test('a picture is shown wherever it stands, and links to other files stay', () => {
  assert.deepEqual(laid('先看 ![图](a.png) 再说。'), ['先看', '[a.png]', '再说。'])
  assert.deepEqual(laid('如图：![图](a.png)。'), ['如图：', '[a.png]'])
  assert.deepEqual(laid('**看 ![图](a.png) 吧**'), ['看', '[a.png]', '吧'])
  assert.deepEqual(laid('# 结果 ![图](a.png)'), ['结果', '[a.png]'])
  assert.deepEqual(laid('![图](a.png)\n[源文件](a.psd)'), ['[a.png]', '(a.psd)'])
  assert.deepEqual(laid('1. 一\n   ![图](a.png)\n   [文件](a.png)\n2. 二 ![图](b.png)'), ['一', '[a.png]', '二', '[b.png]'])
  assert.deepEqual(laid('| 前 | 后 |\n| --- | --- |\n| ![](a.png) | ![](b.png) |'), ['前', '后', '[a.png]', '[b.png]'])
  assert.deepEqual(laid('> ![图](a.png)\n> [文件](a.png)'), ['[a.png]'])
  // In a sentence a second mention stays a link; so does a row of a list of files.
  assert.deepEqual(laid('![图](a.png)\n\n原图在 [这里](a.png)，和 ![它](a.png) 一样。'), ['[a.png]', '原图在 (a.png)，和 (a.png) 一样。'])
  assert.deepEqual(laid('![图](a.png)\n\n- [a.png](a.png)\n- [b.png](b.png)'), ['[a.png]', '(a.png)', '(b.png)'])
  // The link comes first and the picture is still what is shown.
  assert.deepEqual(laid('[one](file:///tmp/one.png)\n\n- ![one](/tmp/one.png)\n- [two](two.png)'), ['[/tmp/one.png]', '(two.png)'])
  // A picture that is a link is both, unless it leads to itself.
  assert.deepEqual(laid('[![a](a.png)](b.html)'), ['[a.png]', '(b.html)'])
  assert.deepEqual(laid('[![a](a.png)](a.png)'), ['[a.png]'])
  assert.deepEqual(laid('![web](https://example.org/a.png)'), ['(https://example.org/a.png)'])
  assert.deepEqual(laid('写成 `![图](a.png)` 就行'), ['写成 ![图](a.png) 就行'])
})

test('a video is shown under a heading, beside a link to it and by itself, but not from within a sentence', () => {
  assert.deepEqual(laid('**第 1 段**\n[视频](/work/a.mp4)\n**第 2 段**\n![视频](/work/b.mov)'), ['第 1 段', '[/work/a.mp4]', '第 2 段', '[/work/b.mov]'])
  assert.deepEqual(laid('![视频](/work/a.mp4)\n[文件](file:///work/a.mp4)'), ['[/work/a.mp4]'])
  assert.deepEqual(laid('**[视频](/work/a.mp4)**'), ['[/work/a.mp4]'])
  assert.deepEqual(laid('[视频](/work/a.mp4)'), ['[/work/a.mp4]'])
  assert.deepEqual(laid('[视频](/work/a.mp4) · [脚本](/work/a.md)'), ['[/work/a.mp4]', '(/work/a.md)'])
  assert.deepEqual(laid('片子在 [这里](/work/a.mp4)。\n\n- [b](b.mp4)'), ['片子在 (/work/a.mp4)。', '(b.mp4)'])
  assert.deepEqual(laid('**[说明](/work/a.md)**'), ['(/work/a.md)'])
})

test('what an answer shows is the same whether its tree or its text is read', () => {
  const answers = ['**一**\n![图](/w/1.webp)\n[文件](file:///w/1.webp)', '先看 ![图](a.png) 再说。\n\n[v](v.mp4)', '- [a](a.png)\n- ![b](b.png)', '文字\n[v](v.mp4)\n- [w](w.mp4)', '```\n![图](a.png)\n```\n`![b](b.png)`',
    '1. 一\n\n   ![图](a.png)\n\n    ![c](c.png)', '| ![](a.png) | [b](b.mp4) |\n| --- | --- |\n| [c](c.png) | ![](<d e.png> "题") |', '[![a](a.png)](b.html)', '**[v](v.mp4)**', '    ![图](a.png)']
  for (const text of answers) assert.deepEqual(shownIn(text).toSorted(), laid(text).filter(line => line[0] === '[').map(line => line.slice(1, -1)).toSorted(), text)
  assert.deepEqual(mediaAlone('![图](a.png)\n[文件](a.png)\n\n[v](v.mp4)'), ['a.png', 'v.mp4'])
  for (const text of ['图 ![图](a.png)', '[说明](a.md)', '- ![图](a.png)', '']) assert.equal(mediaAlone(text), null, text)
})

test('addresses of files pass where scripts do not, and one file is known by its full, relative and URL address', () => {
  for (const address of ['file:///tmp/a.png', '/tmp/a.png', 'src/a.ts:12', 'a.ts:12', 'C:/work/a.png', 'C:%5Cwork%5Ca.png', './a#L3']) assert.equal(replyAddress(address), address)
  for (const address of ['javascript:run()', 'data:text/html,x', 'vora-ui://app/']) assert.equal(replyAddress(address), '')
  for (const address of ['', '#top', 'https://example.org/a.png', 'mailto:a@example.org']) assert.equal(isFile(address), false)
  assert(sameFile('file:///work/%E5%9B%BE.png', '/work/图.png'))
  assert(sameFile('/work/out/a.png', './out/a.png'))
  assert(!sameFile('/work/out/ba.png', 'a.png'))
  assert(!sameFile('cover.png', 'v1/cover.png'))
})

test('a picture a tool made is not drawn twice when the answer shows it, and handed over files name their row', () => {
  const images = [{ id: 'one' }, { id: 'two' }]
  const steps = [{ result: { content: { images, text: '图片已保存到 /work/one.png\n图片已保存到 /work/two.png' } } }]
  assert.deepEqual(shownIn('![1](one.png) and ![2](<a b.png>) [3](c.png) ![4](d(1).png)'), ['one.png', 'a b.png', 'd(1).png'])
  assert.deepEqual(producedImages(steps, ['one.png']), [images[1]])
  assert.deepEqual(producedImages(steps), images)
  assert.deepEqual(producedImages([{ result: { content: { images } } }], ['one.png']), images)
  const spoken = [{ result: { content: { images, text: 'Saved "/work/one.png" and /work/two.png.' } } }]
  assert.deepEqual(producedImages(spoken, ['one.png']), images)
  assert.deepEqual(producedImages(spoken, ['one.png', 'two.png']), [])
  const use = { id: 'row', content: { name: 'present', arguments: JSON.stringify({ files: [{ path: 'a b.md' }, { path: 'a b.md' }] }) } }
  assert.deepEqual(presented([{ use }, { use, result: { content: { isError: true } } }]), [])
  assert.deepEqual(presented([{ use, result: { content: {} } }]), [{ messageId: 'row', href: 'a b.md' }])
})

test('file drops cross the bridge in bounded chunks and reject incomplete reads', async () => {
  const file = { name: 'photo.png', fileId: 'f', size: 1024 * 1024 + 3 }
  const reads = []
  const output = await readGrant((operation, payload) => {
    validate(operation, payload)
    reads.push(payload.length)
    return new Uint8Array(payload.length)
  }, file)
  assert.equal(output.type, 'image/png')
  assert.deepEqual(reads, [1024 * 1024, 3])
  await assert.rejects(readGrant(() => new Uint8Array(), file), /transfer-failed/)
})

function sessionPage(t) {
  const page = new EventTarget()
  const storage = new Map()
  function provide(key, value) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => { if (previous) Object.defineProperty(globalThis, key, previous); else delete globalThis[key] })
  }
  provide('document', page)
  provide('localStorage', {
    getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key),
  })
  provide('window', page)
  return page
}

test('switching from a project preserves only its own state; an unknown outcome locks the composer until the Host settles it', async t => {
  const page = sessionPage(t)
  const saved = new Map()
  const actions = []
  let status = null
  let whileAsking
  page.vora = { subscribe: () => () => {}, async request(op, value) {
    validate(op, value)
    const id = value.chatId
    actions.push([op, value])
    switch (op) {
      case 'host/status': return { state: 'ready' }
      case 'workspaces/list': return { workspaces: [] }
      case 'projects/list': return { projects: [] }
      case 'tasks/draft': return { id: 'project' }
      case 'draft/get': return saved.get(id) || { revision: 0, text: '' }
      case 'draft/save': {
        assert.equal(value.revision, saved.get(id)?.revision ?? 0)
        const next = { revision: value.revision + 1, text: value.text }
        saved.set(id, next)
        return next
      }
      case 'partners/chat': return Object.freeze(snapshot([]))
      case 'partners/status':
        whileAsking = view.status
        if (!status) throw Object.assign(new Error(), { code: 'host-closed' })
        return { status }
      case 'partners/send': throw Object.assign(new Error(), { code: 'unknown-outcome' })
      case 'partners/steer': return { duplicate: false }
      case 'partners/compact': return { compacted: true }
      case 'partners/continue': return { id: 'next' }
      case 'partners/respond': return {}
      default: throw new Error('unexpected operation ' + op)
    }
  } }
  let view
  const start = async () => {
    const session = taskSession(value => { view = value }, () => {}, () => true)
    await new Promise(resolve => setImmediate(resolve))
    return session
  }
  let session = await start()
  t.after(() => session.dispose())
  await session.save('project draft')
  session.modify({ quote: { messageId: 'q' } })
  await session.change('partner')
  assert.equal(view.draft.quote, null)
  await session.save('partner draft')
  await session.change('project')
  assert.equal(view.text, 'project draft')
  assert.equal(view.draft.quote.messageId, 'q')
  await session.send()
  assert.equal(view.unknown, true)
  await session.send()
  session.dispose()
  session = await start()
  assert.equal(view.unknown, true)
  assert.equal(whileAsking, 'unknown', 'a locked composer says why')
  assert.equal(view.text, 'project draft')
  status = 'accepted'
  await session.query()
  assert.equal(view.text, '')
  assert.equal(view.unknown, false)
  assert.equal(actions.filter(([op]) => op === 'partners/send').length, 1)
  assert.equal(saved.get('partner').text, 'partner draft')
  status = 'unknown'
  await session.query()
  assert.deepEqual([view.unknown, view.status], [false, ''], 'a removed queue entry must not lock the composer')
  await session.save('not taken')
  session.modify({ quote: { messageId: 'q2' } })
  await session.send()
  assert.deepEqual([view.unknown, view.sending, view.status, view.text, view.draft.quote.messageId], [false, false, 'undelivered', 'not taken', 'q2'],
    'a message the Host does not have can be sent again')
  await session.send()
  const attempts = actions.filter(([op, value]) => op === 'partners/send' && value.text === 'not taken')
  assert.equal(new Set(attempts.map(([, value]) => value.clientId)).size, 2)
  session.modify({ quote: null })
  await session.save('/compact')
  const compacting = session.compact()
  assert.equal(view.text, '', 'the command leaves the composer at once')
  await compacting
  assert.equal(view.status, '', 'the conversation itself shows it')
  await Promise.all(['allow', 'reject'].map(decision => session.respond({ id: 'i' }, { decision })))
  assert.equal(actions.filter(([op]) => op === 'partners/respond').length, 1)
  await session.save('left here')
  await session.continueInNew()
  assert.deepEqual([view.id, view.text, saved.get('project').text], ['next', '', 'left here'], 'the new conversation opens; what is typed stays')
})

test('rapid navigation waits for the final keystroke and ignores stale reads after a switch or reconnect', async t => {
  const page = sessionPage(t)
  const first = Promise.withResolvers()
  const slow = Promise.withResolvers()
  const lost = Promise.withResolvers()
  const drafts = new Map([['new', { text: '旧', revision: 3 }]])
  let firstHost = true
  const tick = () => new Promise(resolve => setImmediate(resolve))
  let emit
  page.vora = {
    subscribe(listener) { emit = listener; return () => {} },
    async request(op, payload) {
      const { chatId, text, revision } = payload
      switch (op) {
        case 'host/status': return { state: 'ready', generation: 'one' }
        case 'tasks/draft': return { id: 'p' }
        case 'partners/chat': return snapshot([])
        case 'workspaces/list': return { workspaces: [] }
      case 'projects/list': return { projects: [] }
        case 'draft/get': return chatId === 'slow' ? slow.promise : drafts.get(chatId) ?? { text: '', revision: 0 }
        case 'draft/save': {
          if (text === 'a') await first.promise
          if (text === '恢复' && firstHost) return lost.promise
          assert.equal(revision, drafts.get(chatId)?.revision ?? 0)
          const next = { text, revision: revision + 1 }
          drafts.set(chatId, next)
          return next
        }
        default: throw new Error(op)
      }
    },
  }
  let view
  const session = taskSession(value => { view = value }, () => {}, () => true)
  t.after(session.dispose)
  await tick()
  const typing = session.save('a')
  await tick()
  const switching = session.change('slow')
  const latest = session.save('abc')
  first.resolve()
  await Promise.all([typing, latest])
  await tick()
  assert.equal(drafts.get('p').text, 'abc')
  await session.change('new')
  slow.reject(new Error('no longer current'))
  await switching
  assert.equal(view.id, 'new')
  assert.equal(view.text, '旧')
  const writing = session.save('恢复')
  await tick()
  emit({ type: 'host.status', state: 'ready', generation: 'one' })
  assert.equal(view.ready, true)
  firstHost = false
  emit({ type: 'host.status', state: 'disconnected', generation: 'one' })
  emit({ type: 'host.status', state: 'ready', generation: 'two' })
  await tick()
  lost.resolve({ revision: 1 })
  await writing
  assert.equal(view.text, '恢复')
  assert.deepEqual(drafts.get('new'), { text: '恢复', revision: 4 })
  await session.change('p')
  assert.equal(view.text, 'abc')
})

test('a view that stays with one conversation leaves the page alone, and hands on what was not sent', async t => {
  const page = sessionPage(t)
  localStorage.setItem('activeChat', 'main')
  const drafts = { c: { revision: 1, text: '写到一半' }, main: { revision: 1, text: '' } }
  const gone = new Set()
  const rosters = [], asked = []
  page.addEventListener('vora:roster-change', () => rosters.push('changed'))
  page.vora = { subscribe: () => () => {}, async request(op, value) {
    validate(op, value)
    switch (op) {
      case 'host/status': return { state: 'ready' }
      case 'workspaces/list': return { workspaces: [] }
      case 'projects/list': return { projects: [] }
      case 'draft/get': return drafts[value.chatId]
      case 'partners/chat':
        if (gone.has(value.chatId)) throw Object.assign(new Error('gone'), { code: 'not-found' })
        return snapshot([])
      default: throw new Error('unexpected operation ' + op)
    }
  } }
  const settle = () => new Promise(resolve => setImmediate(resolve))
  const open = chatId => {
    const got = {}
    got.session = taskSession(value => { got.view = value }, destination => asked.push(destination), () => true, { chatId })
    return got
  }
  const beside = open('c')
  await settle()
  assert.deepEqual([beside.view.id, beside.view.text, localStorage.getItem('activeChat'), rosters], ['c', '写到一半', 'main', []])
  // Another conversation is the page's to open.
  await beside.session.change('other')
  assert.deepEqual([asked, beside.view.id], [['other'], 'c'])
  // Written elsewhere meanwhile, the draft is read again when this comes back in sight.
  drafts.c = { revision: 2, text: '写完了' }
  await beside.session.seen()
  assert.equal(beside.view.text, '写完了')
  const file = { kind: 'new', key: 'f', name: '用例.md', data: 'eA==' }
  beside.session.modify({ files: [file] })
  beside.session.dispose()
  const next = open('c')
  await settle()
  assert.deepEqual(next.view.draft.files, [file])
  next.session.modify({ files: [] })
  next.session.dispose()
  // One that is no more closes instead of falling back to another.
  gone.add('c')
  asked.length = 0
  const last = open('c')
  t.after(() => last.session.dispose())
  await settle()
  assert.deepEqual(asked, [undefined])
})
