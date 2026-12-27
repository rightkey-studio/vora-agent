/** What the board shows, where a card may go, and that nothing the user does is sent twice. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { withTask } from './begin.mjs'
import { COLUMNS, actionsOf, allowedFor, applyEvent, beginOf, columnsOf, facesOf, guess, lineOf, moveOf, placeBefore } from './state.mjs'
import { boardSession } from './session.mjs'
import { strings } from '../locale.mjs'

const lin = { kind: 'partner', id: 'lin', name: '林一' }, me = { kind: 'user' }
const ask = (kind, more = {}) => ({ kind, text: '', taskId: 'a', title: '任务 a', returns: 0, ...more })
const task = (id, column, more = {}) => ({ id, parentId: null, kind: 'task', title: '任务 ' + id, goal: '', steps: '', owner: lin, assignedBy: null, raisedBy: null, crew: [], projectId: null, groupId: null, chatId: null, column,
  dropped: false, returns: 0, dueAt: null, position: 0, now: null, ask: null, result: null, children: null, source: null, createdAt: 1, updatedAt: 1, closedAt: null, ...more })
const board = (...rows) => new Map(rows.map(row => [row.id, row]))
const names = columns => Object.fromEntries(Object.entries(columns).map(([id, rows]) => [id, rows.map(row => row.task.id)]))

test('each task stands in the column the Host says, in the user\'s order, and what is done by when it was done', () => {
  const tasks = board(task('a', 'todo', { position: 2 }), task('b', 'todo', { position: -1 }), task('c', 'confirm'), task('d', 'done', { closedAt: 5, position: -9 }), task('e', 'done', { closedAt: 9 }))
  assert.deepEqual(names(columnsOf(tasks)), { confirm: ['c'], doing: [], todo: ['b', 'a'], done: ['e', 'd'] })
})

test('a part stands in the card of its task, and on its own once that one is gone', () => {
  const tasks = board(task('big', 'doing', { children: { done: 1, total: 2 } }), task('two', 'todo', { parentId: 'big', createdAt: 2 }), task('one', 'done', { parentId: 'big', createdAt: 1 }))
  const { doing, todo, done } = columnsOf(tasks)
  assert.deepEqual([doing[0].parts.map(row => row.id), todo.length, done.length], [['one', 'two'], 0, 0])
  assert.deepEqual(names(columnsOf(applyEvent(tasks, { type: 'removed', taskId: 'big' }))), { confirm: [], doing: [], todo: ['two'], done: ['one'] })
})

test('a search finds titles, who works on it and bugs, also inside a task; a project leaves out the others', () => {
  const tasks = board(task('a', 'todo', { title: '写登录用例', projectId: 'p' }), task('b', 'doing', { owner: null, crew: ['ming'] }), task('bug', 'todo', { parentId: 'b', kind: 'bug', title: '一直转圈' }))
  const found = filter => names(columnsOf(tasks, { nameOf: id => id === 'ming' ? '周明澈' : '', ...filter }))
  assert.deepEqual(found({ query: ' 登录 ' }), { confirm: [], doing: [], todo: ['a'], done: [] })
  assert.deepEqual(found({ query: '明澈' }).doing, ['b'])
  assert.deepEqual(found({ query: '林一' }), { confirm: [], doing: ['b'], todo: ['a'], done: [] }, 'who does a part of it counts')
  assert.equal(columnsOf(tasks, { query: 'BUG' }).doing[0].within, true)
  assert.deepEqual(found({ projectId: 'p' }), { confirm: [], doing: [], todo: ['a'], done: [] })
})

test('a card goes only where the move means something: starting it, or accepting what came back', () => {
  const allowed = (column, more) => allowedFor(task('a', column, more))
  assert.deepEqual(allowed('todo'), ['doing', 'todo'])
  assert.deepEqual(allowed('confirm', { ask: ask('review') }), ['confirm', 'done'])
  // Nobody puts a task under way, back among those that wait, or among those done, by hand.
  assert.deepEqual(allowed('doing'), ['doing'])
  assert.deepEqual(allowed('done'), [])
  assert.deepEqual(allowed('todo', { owner: me }), ['todo', 'done'], 'the user\'s own is not started, only finished')
  assert.equal(moveOf(task('a', 'todo', { owner: me }), 'done'), 'finish')
  assert.deepEqual(allowed('todo', { owner: null }), ['doing', 'todo', 'done'], 'with nobody\'s name on it Vora takes it, or the user has done it already')
  for (const kind of ['request', 'approval', 'question', 'plan', 'held', 'talked', 'returns', 'interrupted']) assert.deepEqual(allowed('confirm', { ask: ask(kind) }), ['confirm'], kind + ' is answered in the conversation')
  assert.deepEqual(allowed('confirm', { ask: ask('review', { taskId: 'part' }) }), ['confirm'], 'accepting a part does not accept the whole')
  for (const from of COLUMNS) for (const to of COLUMNS) {
    if (!allowed(from, { ask: ask('review') }).includes(to)) assert.equal(moveOf(task('a', from, { ask: ask('review') }), to), null, from + ' to ' + to)
  }
})

test('the menu of a card has what its move does, and what no move does', () => {
  const of = (column, more) => actionsOf(task('a', column, more)).join()
  assert.equal(of('todo'), 'start,assign,drop')
  assert.equal(of('todo', { owner: me }), 'finish,assign,drop')
  assert.equal(of('todo', { owner: null }), 'start,finish,assign,drop')
  assert.equal(of('doing'), 'drop', 'once begun it changes hands no more')
  assert.equal(of('doing', { groupId: 'g' }), 'goal,drop')
  assert.equal(of('confirm', { ask: ask('review') }), 'accept,drop')
  assert.equal(of('done'), 'reopen,delete')
})

test('put below what is on show, a card comes right after it, not after what is folded', () => {
  const all = ['a', 'b', 'c', 'd'].map((id, position) => task(id, 'todo', { position }))
  assert.equal(placeBefore(all, ['a', 'b'], 'a', null), 'c')
  assert.equal(placeBefore(all, ['a', 'b', 'c', 'd'], 'a', null), null)
  assert.equal(placeBefore(all, ['a', 'b'], 'b', 'a'), 'a')
  const tasks = board(...all), order = before => names(columnsOf(guess(tasks, 'a', { before }))).todo.join('')
  assert.deepEqual([order('c'), order(null), order('b')], ['bacd', 'bcda', 'abcd'])
})

test('one line says how a task stands', () => {
  const t = strings.zh.board, say = (column, more) => lineOf(task('a', column, more), t, { nameOf: id => id === 'ming' ? '周明澈' : '', ago: () => '昨天', due: () => '周三前' })
  const now = more => ({ now: { kind: 'working', text: '', partnerId: null, done: null, total: null, ...more } })
  assert.equal(say('todo', { dueAt: 1 }), '林一 · 周三前')
  assert.equal(say('todo', { owner: me }), '')
  assert.equal(say('doing', now({ text: '正在测两台设备登录', done: 8, total: 22 })), '正在测两台设备登录 8/22')
  assert.equal(say('doing', now({ kind: 'waiting', partnerId: 'ming' })), t.now.waiting('周明澈'))
  assert.equal(say('doing', { returns: 2, ...now({ kind: 'returned' }) }), t.now.returned(2))
  assert.equal(say('doing'), t.now.working)
  assert.equal(say('confirm', { ask: ask('review', { text: '三张都换了场景' }) }), t.asks.review + '：三张都换了场景')
  assert.equal(say('confirm', { ask: ask('returns', { taskId: 'part', title: '一直转圈', returns: 3, text: '原因' }) }), t.asks.returns(3) + '：一直转圈', 'of a part its name')
  assert.equal(say('done', { closedAt: 1 }), '昨天')
  assert.equal(say('done', { dropped: true }), t.dropped)
  for (const lang of ['zh', 'en']) for (const kind of ['request', 'approval', 'question', 'plan', 'held', 'talked', 'review', 'interrupted']) assert.ok(strings[lang].board.asks[kind], lang + ' ' + kind)
  assert.deepEqual(facesOf(task('a', 'doing', { crew: ['ming', 'lin', 'x', 'y'] })), ['lin', 'ming', 'x'])
})

const settle = () => new Promise(resolve => setTimeout(resolve, 5))
/** A Host with two tasks. `answers` holds what is asked until the test lets it go. */
function start(context, answers = {}) {
  const sent = [], polls = [], listeners = new Set()
  let view
  globalThis.window = { vora: {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
    async request(op, payload) {
      if (op === 'host/status') return { state: 'ready', generation: 1 }
      if (op === 'board/list') return { tasks: [task('a', 'todo'), task('b', 'confirm', { position: 1, ask: ask('review', { taskId: 'b' }) })], cursor: 1 }
      if (op === 'board/events') return new Promise((resolve, reject) => polls.push({ resolve, reject }))
      sent.push([op, payload])
      return answers[op]?.(payload)
    },
  } }
  const session = boardSession(next => { view = next })
  context.after(() => session.dispose())
  return { session, sent, columnOf: id => view.tasks.get(id)?.column, view: () => view, push: (...events) => polls.shift().resolve({ cursor: 2, events: events.map(event => ({ event })) }), emit: event => listeners.forEach(listener => listener(event)) }
}

test('a card goes at once, is asked for once, and stands where the Host says in the end', async context => {
  let done
  const { session, sent, columnOf, push } = start(context, { 'board/start': () => new Promise(resolve => { done = resolve }) })
  await settle()
  const first = session.act('board/start', { taskId: 'a' }, { column: 'doing' })
  assert.equal(columnOf('a'), 'doing')
  assert.equal(await session.act('board/start', { taskId: 'a' }, { column: 'doing' }), undefined)
  assert.deepEqual(sent, [['board/start', { taskId: 'a' }]])
  // An older change of the task arrives first: the card stays.
  push({ type: 'task', task: task('a', 'todo', { title: '改了名' }) })
  await settle()
  assert.equal(columnOf('a'), 'doing')
  done({ kind: 'chat', chatId: 'lin', draft: '' })
  assert.equal((await first).chatId, 'lin')
  assert.equal(columnOf('a'), 'doing', 'the Host has not said so yet')
  push({ type: 'task', task: task('a', 'confirm', { ask: ask('approval') }) }, { type: 'task', task: task('a', 'doing') })
  await settle()
  assert.equal(columnOf('a'), 'doing')
  push({ type: 'task', task: task('a', 'confirm', { ask: ask('approval') }) })
  await settle()
  assert.equal(columnOf('a'), 'confirm', 'nothing holds the card any longer')
})

test('a card goes back when the Host refuses, and may be tried again', async context => {
  let refuse = true
  const { session, sent, columnOf } = start(context, { 'board/accept': async () => { if (refuse) throw Object.assign(Error(), { code: 'not-found' }); return task('b', 'done', { closedAt: 1 }) } })
  await settle()
  await assert.rejects(session.act('board/accept', { taskId: 'b' }, { column: 'done' }), { code: 'not-found' })
  assert.equal(columnOf('b'), 'confirm')
  refuse = false
  await session.act('board/accept', { taskId: 'b' }, { column: 'done' })
  assert.deepEqual([columnOf('b'), sent.length], ['done', 2])
})

test('the board is read again after the Host was away, and says while it cannot be', async context => {
  const { view, emit, push } = start(context)
  assert.equal(view().ready, false)
  await settle()
  assert.deepEqual([view().ready, view().tasks.size], [true, 2])
  push({ type: 'removed', taskId: 'a' })
  await settle()
  assert.equal(view().tasks.size, 1)
  emit({ type: 'host.status', state: 'disconnected' })
  emit({ type: 'host.status', state: 'ready', generation: 2 })
  await settle()
  assert.equal(view().tasks.size, 2)
})

test('a plan goes out as the user left it, with every row and who does it', () => {
  assert.deepEqual(beginOf([{ id: '1', title: '甲', goal: '', owner: lin, on: true }, { id: '2', title: '乙', goal: '', owner: me, on: false }, { id: '3', title: '丙', goal: '', owner: null, on: true }]),
    [{ id: '1', on: true, owner: { kind: 'partner', id: 'lin' } }, { id: '2', on: false, owner: me }, { id: '3', on: true, owner: null }])
})

test('a task written into the composer keeps what the user typed, and takes the place of one that was not begun', () => {
  const before = { taskId: 'a', title: '甲', text: '做这件任务：「甲」' }
  assert.equal(withTask('', null, '做这件任务：「乙」'), '做这件任务：「乙」')
  assert.equal(withTask('先看这个', null, '做这件任务：「乙」'), '先看这个\n\n做这件任务：「乙」')
  assert.equal(withTask(before.text, before, '做这件任务：「乙」'), '做这件任务：「乙」')
  assert.equal(withTask(before.text + ' 今天要', before, '做这件任务：「乙」'), '今天要\n\n做这件任务：「乙」')
})

test('the line of a card has none of the signs of Markdown', () => {
  const ask = { kind: 'review', taskId: 'a', title: '登录', returns: 0, text: '## 结论\n\n**可以上线** 见 `login.js`' }
  assert.equal(lineOf(task('a', 'confirm', { ask }), strings.zh.board, { nameOf: () => '', ago: () => '', due: () => '' }), strings.zh.board.asks.review + '：结论 可以上线 见 login.js')
})
