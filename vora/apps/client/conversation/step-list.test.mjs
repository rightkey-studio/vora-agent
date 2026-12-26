/** The agent's list of steps: reading it, its place in the conversation, and when it stands open. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildTimeline } from '../../../packages/partners/ui/timeline.js'
import { StepList } from './Steps.mjs'
import { countOf, foldLists, listOf, openList, taskList } from './step-list.mjs'

const row = (seq, role, content, toolUseId) => ({ id: 'm' + seq, seq, role, content, toolUseId, createdAt: seq * 1000 })
const said = (seq, text, extra) => row(seq, 'user', { text, ...extra })
const plan = (seq, ...statuses) => row(seq, 'tool_use', { name: 'update_plan', arguments: { plan: statuses.map((status, index) => ({ step: 's' + index, status })) } }, 't' + seq)
const ok = (seq, of, isError = false) => row(seq, 'tool_result', { text: '', isError }, 't' + of)
const states = found => found && found.list.map(step => step.state).join(' ')
const stopped = seq => row(seq, 'notice', { kind: 'interrupted' })

test('every engine\'s list reads the same, and nothing else reads as one', () => {
  const list = (name, args, result) => listOf({ use: { content: { name, arguments: args } }, result })
  assert.deepEqual(list('update_plan', { plan: [{ step: 'a', status: 'completed' }, { step: 'b', status: 'inProgress' }, { step: 'c', status: 'failed' }] }),
    [{ text: 'a', state: 'done' }, { text: 'b', state: 'doing' }, { text: 'c', state: 'failed' }])
  assert.deepEqual(list('todo_write', '{"todos":[{"content":" a ","status":"in_progress"},{"content":"b","status":"cancelled"},{"content":"c","status":"new"}]}'),
    [{ text: 'a', state: 'doing' }, { text: 'b', state: 'dropped' }, { text: 'c', state: 'todo' }])
  assert.equal(list('todo_write', { todos: [] }, { content: { isError: true } }), null)
  for (const [name, args] of [['bash', { plan: [] }], ['update_plan', 'not json'], ['toString', {}], [undefined, {}]]) assert.equal(list(name, args), null)
  assert.deepEqual(countOf([{ state: 'done' }, { state: 'dropped' }, { state: 'failed' }, { state: 'todo' }]), { done: 1, total: 3 })
})

const long = [said(1, 'x'), plan(2, 'in_progress', 'pending'), ok(3, 2), row(4, 'assistant', { text: 'one' }), plan(5, 'completed', 'in_progress'), ok(6, 5),
  row(7, 'assistant', { text: 'two' }), row(8, 'tool_use', { name: 'bash', arguments: {} }, 't8'), ok(9, 8), plan(10, 'completed', 'completed'), ok(11, 10),
  said(12, 'y'), row(13, 'thinking', { text: 'hm' }), plan(14, 'pending', 'pending'), ok(15, 14)]
const folded = rows => foldLists(buildTimeline(rows))

test('a turn shows its list once, before the work it began in and as it last stood', () => {
  const items = folded(long)
  assert.deepEqual(items.map(item => item.kind), ['user', 'steps', 'assistant', 'assistant', 'work', 'user', 'steps', 'work'])
  assert.deepEqual(items.flatMap(item => item.seqs), long.map(message => message.seq), 'every row keeps its place')
  assert.equal(states(items[1]), 'done done')
  assert.deepEqual(items[4].steps.map(step => step.kind), ['tool'])
  assert.deepEqual(items[7].steps.map(step => step.kind), ['thinking'])
  assert.equal(states(items[6]), 'todo todo')
  const plain = buildTimeline([said(1, 'x')])
  assert.equal(foldLists(plain), plain)
})

test('one step is no list, and a refused or emptied one changes nothing', () => {
  assert.deepEqual(folded([said(1, 'x'), plan(2, 'in_progress'), ok(3, 2)]).map(item => item.kind), ['user'])
  const turn = [said(1, 'x'), plan(2, 'completed', 'in_progress'), ok(3, 2)]
  assert.equal(states(folded([...turn, plan(4), ok(5, 4)]).find(item => item.kind === 'steps')), 'done doing')
  assert.equal(states(folded([...turn, plan(4, 'pending', 'pending'), ok(5, 4, true)]).find(item => item.kind === 'steps')), 'done doing')
  assert.equal(taskList([plan(1, 'pending', 'pending'), plan(2, 'completed', 'pending')]).map(step => step.state).join(' '), 'done todo')
})

test('a list is open while its turn runs, and stays so where the turn was stopped', () => {
  const turn = [said(1, 'x'), plan(2, 'completed', 'in_progress'), ok(3, 2)]
  const open = (rows, live) => states(openList(folded(rows), live))
  assert.equal(open(turn, true), 'done doing')
  assert.equal(open([...turn, said(4, 'y', { steer: true })], true), 'done doing')
  assert.equal(open([...turn, said(4, 'y')], true), null)
  assert.equal(open(turn, false), null, 'a turn that ended folds it, a step left unticked or not')
  for (const end of [stopped(4), row(4, 'error', { kind: 'turn-failed', code: 'x' })]) {
    assert.equal(open([...turn, end], false), 'done doing')
    assert.equal(open([...turn, end, said(5, '继续')], true), null)
  }
  assert.equal(open([said(1, 'x'), plan(2, 'completed', 'completed'), stopped(3)], false), null, 'nothing is left of it')
})

test('the row says how many are done, and all of them once open', () => {
  const steps = [{ text: '看代码', state: 'done' }, { text: '改样式', state: 'doing' }, { text: '补测试', state: 'todo' }, { text: '不做了', state: 'dropped' }]
  const row = (going, lang = 'zh') => renderToStaticMarkup(h(StepList, { steps, going, lang }))
  assert.match(row(true), /步骤.*aria-label="完成 1 步，共 3 步">1\/3<.*看代码.*aria-current="step".*改样式/)
  assert.match(row(false), /aria-expanded="false".*1\/3/)
  assert.doesNotMatch(row(false), /看代码/)
  assert.match(row(false, 'en'), /Steps/)
})
