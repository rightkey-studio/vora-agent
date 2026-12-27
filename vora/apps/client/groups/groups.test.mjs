import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { applyEvent, asksOf, foundIn, fromSnapshot, isBusy, lacksAsking, mentionAt, mentionsIn, plain, readersOf, rowsOf, workOf } from './state.mjs'
import { forgetGroup, groupSession } from './session.mjs'

const user = { kind: 'user' }
const lin = { kind: 'partner', id: 'lin', name: '林一' }
const ming = { kind: 'partner', id: 'ming', name: '周明澈' }
const said = (seq, author, text, more = {}) => ({ id: 'm' + seq, seq, clientId: 'c' + seq, author, content: { text }, mentions: [], answersId: null, quoteId: null, createdAt: seq, ...more })
const read = (messageId, partnerId, state, more = {}) => ({ messageId, partnerId, state, verdict: null, reason: '', late: false, wrong: false, updatedAt: 1, ...more })
const job = (id, partnerId, messageId, more = {}) => ({ id, partnerId, messageId, title: '测登录', state: 'running', done: 1, total: 3, createdAt: 1, attention: null, ...more })
const group = { id: 'g', name: '功能测试', halt: null, members: [{ id: 'lin', name: '林一' }, { id: 'ming', name: '周明澈' }] }
const snapshot = (messages, more = {}) => ({ group, messages, hasMore: false, work: [], reporting: [], asking: null, cursor: { epoch: 'e', seq: 0 }, ...more })
const after = (state, ...events) => events.reduce(applyEvent, state)

test('an answer takes the place of the line that said it was being written', () => {
  const start = fromSnapshot(snapshot([said(1, user, '在吗', { reads: [read('m1', 'lin', 'typing'), read('m1', 'ming', 'passed')] })]))
  assert.deepEqual(rowsOf(start).map(row => [row.kind, row.key, row.typing]), [['mine', 'm1', undefined], ['line', 'turn:lin:m1', 'typing']])
  assert.ok(isBusy(start))
  const answered = after(start, { type: 'message', message: said(2, lin, '在', { answersId: 'm1' }) })
  assert.deepEqual(rowsOf(answered).map(row => [row.kind, row.key, row.typing]), [['mine', 'm1', undefined], ['line', 'turn:lin:m1', undefined]])
  const settled = after(answered, { type: 'read', read: read('m1', 'lin', 'done') })
  assert.ok(!isBusy(settled))
  assert.deepEqual(readersOf(settled.messages[0]).rows.map(row => row.mark), ['done', 'no'])
})

test('a partner that answers several messages at once writes one line, for the latest', () => {
  const state = fromSnapshot(snapshot([said(1, user, '一', { reads: [read('m1', 'lin', 'later')] }), said(2, user, '二', { reads: [read('m2', 'lin', 'later')] })]))
  assert.deepEqual(rowsOf(state).filter(row => row.kind === 'line').map(row => [row.key, row.typing, row.from]), [['turn:lin:m2', 'later', 'm2']])
  assert.ok(!isBusy(state), 'who waits for the limit cannot be stopped')
})

test('a report being written is a line of its own, unless the same partner answers already', () => {
  const state = fromSnapshot(snapshot([said(1, user, '一', { reads: [read('m1', 'lin', 'typing')] })], { reporting: [{ partnerId: 'lin', workId: 'w', state: 'typing' }, { partnerId: 'ming', workId: 'x', state: 'typing' }] }))
  assert.deepEqual(rowsOf(state).filter(row => row.kind === 'line').map(row => row.key), ['turn:lin:m1', 'report:ming'])
  const over = after(state, { type: 'reporting', partnerId: 'ming', reporting: null })
  assert.equal(over.reporting.size, 1)
})

test('a face stands where the speaker changes and at an answer that quotes', () => {
  const state = fromSnapshot(snapshot([said(1, lin, '一'), said(2, lin, '二'), said(3, ming, '三'), said(4, ming, '四', { quoteId: 'm1' }), said(5, ming, '五', { quoteId: 'gone' })]))
  const rows = rowsOf(state)
  assert.deepEqual(rows.map(row => row.first), [true, false, true, true, true])
  assert.equal(rows[3].quote.message.id, 'm1')
  assert.deepEqual(rows[4].quote, { id: 'gone', message: null })
})

test('work stands under the message that began it, and keeps what it asks until it ends', () => {
  const attention = { chatId: 'w', interactions: [{ id: 'i', kind: 'approval', reason: '命令：npm test' }], plan: null, held: null }
  const start = fromSnapshot(snapshot([said(1, lin, '好，我去跑')]))
  const running = after(start, { type: 'work', work: job('w', 'lin', 'm1') }, { type: 'attention', workId: 'w', attention }, { type: 'work', work: job('w', 'lin', 'm1', { done: 2 }) })
  assert.equal(rowsOf(running)[0].work[0].done, 2)
  assert.deepEqual(asksOf(running).map(ask => [ask.kind, ask.id, ask.chatId]), [['approval', 'w:i', 'w']])
  assert.equal(workOf(running, 'lin').id, 'w')
  const over = after(running, { type: 'work', work: job('w', 'lin', 'm1', { state: 'done' }) })
  assert.deepEqual(asksOf(over), [])
  assert.equal(workOf(over, 'lin'), null)
})

test('what waits for the user: a single choice by buttons, the rest by a form, a plan, a queue on hold, a long talk', () => {
  const ask = (id, createdAt, attention) => job(id, 'lin', 'm1', { createdAt, attention: { chatId: id, interactions: [], plan: null, held: null, ...attention } })
  const question = (options, multiSelect = false) => ({ id: 'q' + options.length + multiSelect, kind: 'question', questions: [{ id: 'q', question: '？', options, multiSelect }] })
  const state = fromSnapshot(snapshot([], { group: { ...group, halt: 'asking' }, asking: { partners: ['lin', 'ming'], count: 10 }, work: [
    ask('late', 9, { held: { reason: 'host-restart' } }), ask('b', 2, { interactions: [question([{ label: '是' }]), question([{ label: '是' }], true), question([])] }), ask('c', 3, { plan: { id: 'p', title: '计划' } }),
  ] }))
  assert.deepEqual(asksOf(state).map(row => row.kind), ['choice', 'question', 'question', 'plan', 'held', 'asking'])
  assert.ok(!lacksAsking(state))
  const went = after(state, { type: 'group', group })
  assert.equal(asksOf(went).at(-1).kind, 'held')
  assert.ok(lacksAsking(after(went, { type: 'group', group: { ...group, halt: 'asking' } })), 'who talks on is not known from the event')
})

test('a read of a message that is not loaded changes nothing, and failures come first', () => {
  const state = fromSnapshot(snapshot([said(1, user, '一', { reads: [read('m1', 'ming', 'unread'), read('m1', 'lin', 'failed', { reason: '没有额度' })] })]))
  const same = after(state, { type: 'read', read: read('other', 'lin', 'done') })
  assert.deepEqual(same.messages, state.messages)
  const { rows, seen, failed } = readersOf(state.messages[0])
  assert.deepEqual([rows.map(row => row.mark), seen, failed.length], [['failed', 'unread'], 1, 1])
})

test('names after an @ are found while typing and marked once sent', () => {
  assert.deepEqual(mentionAt('问 @周', 4, group.members), { start: 2, end: 4, rows: [group.members[1]] })
  assert.equal(mentionAt('@', 1, group.members).rows.length, 2)
  assert.equal(mentionAt('@林一', 3, group.members), null)
  assert.equal(mentionAt('@林 一', 4, group.members), null)
  assert.equal(mentionAt('@谁', 2, group.members), null)
  const names = ['Ann', 'Ann Lee', '林一']
  assert.deepEqual(mentionsIn('@ann lee 和 ＠林一ok，别管 @Anna 和 me@ann', names).filter(part => part.named).map(part => part.text), ['@ann lee', '＠林一'])
  assert.deepEqual(mentionsIn('没有人', names), [{ text: '没有人' }])
})

test('a searched word is shown with what stands before it', () => {
  assert.deepEqual(foundIn('短 句\n子', '句'), ['短 ', '句', ' 子'])
  const [before, found] = foundIn('一'.repeat(60) + 'KEY', 'key')
  assert.deepEqual([before.length, found], [25, 'KEY'])
})

// ── the session ──

let host
beforeEach(() => {
  const kept = new Map()
  globalThis.localStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: key => { kept.delete(key) } }
  host = { listeners: new Set(), calls: [], messages: [said(1, user, '一')], waiting: null, answers: {} }
  globalThis.window = { vora: {
    subscribe: listener => { host.listeners.add(listener); return () => host.listeners.delete(listener) },
    async request(op, payload) {
      host.calls.push([op, payload])
      const answer = host.answers[op]
      if (answer) return answer(payload)
      if (op === 'host/status') return { state: 'ready', generation: 1 }
      if (op === 'groups/open') return payload.beforeSeq ? { messages: host.messages.filter(row => row.seq < payload.beforeSeq).slice(-2), hasMore: host.messages.some(row => row.seq < payload.beforeSeq - 2) }
        : snapshot(host.messages.slice(-2), { hasMore: host.messages.length > 2 })
      if (op === 'groups/events') return new Promise((resolve, reject) => { host.waiting = { resolve, reject } })
      throw Object.assign(Error(op), { code: 'unsupported-operation' })
    },
  } }
})
afterEach(() => { forgetGroup('g'); delete globalThis.window; delete globalThis.localStorage })

const settle = async () => { for (let turn = 0; turn < 40; turn += 1) await Promise.resolve() }
function start(id = 'g') {
  const views = []
  const session = groupSession(id, view => views.push(view))
  return { session, now: () => views.at(-1), ids: () => views.at(-1).state.messages.map(row => row.id) }
}
const refuse = code => () => Promise.reject(Object.assign(Error(code), { code }))
const push = (...events) => { const { resolve } = host.waiting; resolve({ cursor: { epoch: 'e', seq: 1 }, events: events.map((event, seq) => ({ seq, event })) }) }

test('follows the group, and reads its loaded past again when events were missed', async () => {
  host.messages = [1, 2, 3, 4, 5].map(seq => said(seq, user, String(seq)))
  const { session, now, ids } = start()
  await settle()
  assert.deepEqual(ids(), ['m4', 'm5'])
  await session.older()
  assert.deepEqual(ids(), ['m2', 'm3', 'm4', 'm5'])
  push({ type: 'message', message: said(6, lin, '六') })
  await settle()
  assert.equal(ids().at(-1), 'm6')
  host.messages = [...host.messages.map(row => ({ ...row, content: { text: row.content.text + '改' } })), said(6, lin, '六'), said(7, lin, '七')]
  host.waiting.resolve({ reset: true })
  await settle()
  assert.deepEqual([ids()[0], ids().at(-1), now().state.messages.find(row => row.id === 'm3').content.text], ['m2', 'm7', '3改'])
  session.dispose()
})

test('a jump reads back to the message', async () => {
  host.messages = [1, 2, 3, 4, 5, 6, 7].map(seq => said(seq, user, String(seq)))
  const { session, ids } = start()
  await settle()
  host.answers['groups/open'] = refuse('timeout')
  assert.equal(await session.reach('m2'), null, 'not read is not missing')
  delete host.answers['groups/open']
  assert.deepEqual(await Promise.all([session.reach('m2'), session.reach('m2')]), [true, true], 'asked twice, both wait')
  assert.equal(ids()[0], 'm2')
  assert.equal(await session.reach('nowhere'), false)
  session.dispose()
})

test('a message that failed is sent again as the same one, and an edited one as another', async () => {
  const { session, now } = start()
  await settle()
  session.save('你好')
  host.answers['groups/send'] = refuse('timeout')
  await session.send()
  assert.deepEqual([now().status, now().text, now().sending], ['undelivered', '你好', false])
  await session.send()
  session.save('你好呀')
  await session.send()
  const sent = host.calls.filter(([op]) => op === 'groups/send').map(([, { clientId }]) => clientId)
  assert.equal(sent[0], sent[1])
  assert.notEqual(sent[1], sent[2])
  host.answers['groups/send'] = async ({ clientId, text }) => ({ message: said(2, user, text, { clientId }) })
  await session.send()
  assert.deepEqual([now().text, now().status, now().state.messages.length, localStorage.getItem('groupDraft:g')], ['', '', 2, null])
  session.dispose()
})

test('what a button says goes into the group and leaves the composer alone', async () => {
  const { session, now } = start()
  await settle()
  session.save('还没写完')
  host.answers['groups/send'] = async ({ clientId, text }) => ({ message: said(2, user, text, { clientId }) })
  await session.say('上线', 'c1')
  const { groupId: _group, ...sent } = host.calls.findLast(([op]) => op === 'groups/send')[1]
  assert.deepEqual(sent, { clientId: 'c1', text: '上线' })
  assert.deepEqual([now().text, now().state.messages.at(-1).content.text], ['还没写完', '上线'])
  session.dispose()
})

test('a message that arrived although its answer was lost leaves the composer, here or after opening again', async () => {
  let { session, now } = start()
  await settle()
  session.save('你好')
  host.answers['groups/send'] = refuse('timeout')
  await session.send()
  const { clientId } = host.calls.at(-1)[1]
  push({ type: 'message', message: said(2, user, '你好', { clientId }) })
  await settle()
  assert.deepEqual([now().text, now().status], ['', ''])
  session.save('第二条')
  await session.send()
  host.messages.push(said(2, user, '你好', { clientId }), said(3, user, '第二条', { clientId: host.calls.at(-1)[1].clientId }))
  session.dispose();
  ({ session, now } = start())
  await settle()
  assert.equal(now().text, '')
  session.dispose()
})

test('what went with a message is gone with the window, and the message that arrived does not wait to be sent again', async () => {
  localStorage.setItem('groupDraft:other', '看这个')
  localStorage.setItem('groupSend:other', JSON.stringify({ clientId: 'gone', signature: 'with a picture', text: '看这个' }))
  host.messages = [said(1, user, '看这个', { clientId: 'gone' })]
  const { session, now } = start('other')
  await settle()
  assert.equal(now().text, '')
  session.dispose()
  forgetGroup('other')
})

test('words typed while the lost message turns up stay', async () => {
  const { session, now } = start()
  await settle()
  session.save('你好')
  host.answers['groups/send'] = refuse('timeout')
  await session.send()
  const { clientId } = host.calls.at(-1)[1]
  session.save('你好，另外')
  push({ type: 'message', message: said(2, user, '你好', { clientId }) })
  await settle()
  assert.equal(now().text, '你好，另外')
  session.dispose()
})

test('a refused message says why and is a new one next time', async () => {
  const { session, now } = start()
  await settle()
  session.save('你好')
  host.answers['groups/send'] = refuse('invalid-attachment')
  await session.send()
  assert.match(now().status, /附件/u)
  await session.send()
  const sent = host.calls.filter(([op]) => op === 'groups/send').map(([, { clientId }]) => clientId)
  assert.notEqual(sent[0], sent[1])
  session.dispose()
})

test('the draft and the last page are there at once when the group is opened again', async () => {
  let { session, now } = start()
  await settle()
  session.save('写到一半')
  session.modify({ quote: { messageId: 'm1', text: '一' } })
  session.dispose();
  ({ session, now } = start())
  assert.deepEqual([now().text, now().quote.messageId, now().state.messages.length, now().ready], ['写到一半', 'm1', 1, false])
  await settle()
  assert.ok(now().ready)
  session.dispose()
})

test('a summary keeps the words of links and tables, not their marks', () => {
  assert.equal(plain('看 [结果说明](https://example.com/a)\n\n| 模块 | 通过 |\n| --- | :---: |\n| 登录 | 20/22 |'), '看 结果说明 模块 通过 登录 20/22')
  assert.equal(plain('- 一 --- 二'), '- 一 --- 二')
  assert.ok(!plain('密钥是 `sk-' + 'a1b2'.repeat(8) + '`').includes('a1b2'))
})

test('a Host that goes away and comes back is followed again; a timeout only asks again', async () => {
  const { session, now } = start()
  await settle()
  host.waiting.reject(Object.assign(Error('timeout'), { code: 'timeout' }))
  await settle()
  assert.ok(!now().failed)
  for (const listener of host.listeners) listener({ type: 'host.status', state: 'disconnected' })
  assert.deepEqual([now().connection, now().failed, now().ready], ['offline', true, false])
  host.messages.push(said(2, lin, '二'))
  for (const listener of host.listeners) listener({ type: 'host.status', state: 'ready', generation: 2 })
  await settle()
  assert.deepEqual([now().connection, now().failed, now().ready, now().state.messages.length], ['ready', false, true, 2])
  session.dispose()
  assert.equal(host.listeners.size, 0)
})

test('a group deleted before it was opened says so instead of trying on', async () => {
  host.answers['groups/open'] = refuse('not-found')
  const { now } = start()
  await settle()
  assert.deepEqual([now().gone, now().state, host.listeners.size], [true, null, 0])
})

test('a deleted group ends the session and leaves nothing behind', async () => {
  const { session, now } = start()
  await settle()
  session.save('没发出去')
  push({ type: 'deleted', groupId: 'g' })
  await settle()
  assert.ok(now().gone)
  assert.equal(host.listeners.size, 0)
  assert.equal(localStorage.getItem('groupDraft:g'), null)
  assert.equal(start().now().state, null)
})

const wanted = { id: 'q', partnerId: 'lin', chatId: 'w', groupId: null, name: '登录测试', goal: '给出结论', reason: '一个人做不完', members: [{ id: 'ming', name: '周明澈', duty: '修 Bug' }], createdAt: 1 }
const back = (kind, more = {}) => ({ id: 't', title: '登录测完', owner: { kind: 'partner', id: 'lin', name: '林一' }, returns: 0, result: null, ask: { kind, text: '', taskId: 't', title: '登录测完', returns: 0 }, ...more })

test('a partner that asks to open a group waits with its work, until the user has answered', () => {
  const attention = { chatId: 'w', interactions: [], plan: null, held: null, requests: [wanted] }
  const asking = after(fromSnapshot(snapshot([said(1, lin, '一')], { work: [job('w', 'lin', 'm1')] })), { type: 'attention', workId: 'w', attention })
  assert.deepEqual(asksOf(asking).map(ask => [ask.id, ask.kind, ask.partnerId, ask.work.id, ask.asked.name]), [['request:q', 'request', 'lin', 'w', '登录测试']])
  assert.deepEqual(asksOf(after(asking, { type: 'attention', workId: 'w', attention: { ...attention, requests: [] } })), [])
})

test('a task of the group is settled there only when it came back to be looked at, was returned too often, or broke off', () => {
  const start = fromSnapshot(snapshot([said(1, lin, '一')], { task: back('review') }))
  assert.deepEqual(asksOf(start).map(ask => [ask.id, ask.kind, ask.partnerId]), [['task:t:review', 'review', 'lin']])
  // Returned and made again, it is another thing to look at: what stood on the card of the last time is gone.
  assert.deepEqual(asksOf(after(start, { type: 'task', task: back('returns', { owner: null }) })).map(ask => [ask.id, ask.partnerId]), [['task:t:returns', null]])
  const part = back('interrupted')
  assert.deepEqual(asksOf(after(start, { type: 'task', task: { ...part, ask: { ...part.ask, taskId: 'bug' } } })).map(ask => [ask.id, ask.partnerId]), [['task:bug:interrupted', null]], 'who does the part is not told')
  for (const task of [back('approval'), { ...back('review'), ask: null }, null]) assert.deepEqual(asksOf(after(start, { type: 'task', task })), [])
  assert.deepEqual(asksOf(fromSnapshot(snapshot([]))), [], 'a group without a task has nothing to settle')
})

test('whoever leads the group asks once about its task; what a part asks has its own card', () => {
  const asking = (text, taskId = 't') => { const task = back('question'); return { ...task, ask: { ...task.ask, taskId, text, options: ['上线', '再等一天'] } } }
  const start = fromSnapshot(snapshot([said(1, lin, '一')], { task: asking('今晚上线吗？') }))
  const [first, ...rest] = asksOf(start)
  assert.deepEqual([first.kind, first.partnerId, rest.length], ['led', 'lin', 0])
  assert.notEqual(asksOf(after(start, { type: 'task', task: asking('先修哪个？') }))[0].id, first.id, 'another question is another card')
  assert.deepEqual(asksOf(after(start, { type: 'task', task: asking('今晚上线吗？', 'part') })), [])
  assert.deepEqual(asksOf(after(start, { type: 'task', task: { ...asking(''), column: 'doing', ask: null } })), [], 'answered, it goes')
})

test('who opened the group and what the user had said before stand apart from what is said in it', () => {
  const host = { kind: 'host' }
  const state = fromSnapshot(snapshot([said(1, host, '', { content: { kind: 'opened', by: lin, members: [ming] } }), said(2, host, '', { content: { kind: 'brief', said: [{ id: 's', text: '今天测完' }] } }), said(3, lin, '好')]))
  assert.deepEqual(rowsOf(state).map(row => row.kind), ['note', 'brief', 'line'])
})
