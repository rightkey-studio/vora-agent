import test from 'node:test'
import assert from 'node:assert/strict'
import { buildTimeline, opensTurn } from '../../../packages/partners/ui/timeline.js'
import { foldWork, withoutModelNotes, workItem, workNotes } from './work-rows.mjs'
import { turnEdges } from './work-text.mjs'

let seq = 0
const row = (role, content, extra = {}) => ({ id: 'm' + ++seq, seq, role, content, createdAt: seq * 1000, ...extra })
const said = (role, text) => row(role, { text, quick: true })
const step = (role, content, toolUseId) => row(role, { ...content, work: 'w' }, { toolUseId })
function task(ask, { outcome = 'completed', reply = '好了', between = [] } = {}) {
  const facts = { text: ask.content.text, messageId: ask.id }
  return [
    row('notice', { kind: 'work', work: 'w', ...facts }),
    step('assistant', { text: '先看报告' }), step('tool_use', { name: 'bash', arguments: '{}' }, 't'), ...between.slice(0, 1), step('tool_result', { name: 'bash', text: 'ok' }, 't'), ...between.slice(1),
    ...(reply ? [step('assistant', { text: reply })] : []),
    ...(outcome === 'error' ? [step('error', { kind: 'turn-failed', code: 'quota', message: '用完了' })] : []),
    ...(outcome === 'interrupted' ? [step('notice', { kind: 'interrupted' })] : []),
    ...(outcome ? [row('notice', { kind: 'work-end', work: 'w', outcome, startedAt: ask.createdAt + 1, ...facts })] : []),
  ]
}
const view = rows => rows.map(({ role, content }) => [role, content.text ?? content.kind])

test('without tasks the messages are left as they are', () => {
  const rows = [said('user', '你好'), said('assistant', '你好')]
  assert.equal(foldWork(rows), rows)
})

test('a partner\'s chat does not tell where its model or engine changed, but other rebuilds it does', () => {
  const rows = [said('user', '你好'), row('notice', { kind: 'model-change', modelName: 'B' }), row('agent_switch', { reason: 'engine-switch' }), row('agent_switch', { reason: 'context-overflow' }), said('assistant', '在')]
  assert.deepEqual(withoutModelNotes(rows).map(({ content }) => content.text ?? content.reason), ['你好', 'context-overflow', '在'])
})

test('what a group handed over stands before the work done for it, while it goes on and after', () => {
  const handed = row('notice', { kind: 'group-work', work: 'w', text: '跑用例', said: [] })
  const steps = [step('tool_use', { name: 'bash', arguments: '{}' }, 't'), step('tool_result', { name: 'bash', text: 'ok' }, 't')]
  assert.deepEqual(foldWork([handed, ...steps], [{ id: 'w' }]), [handed])
  const rows = foldWork([handed, ...steps, step('assistant', { text: '跑完了' }), row('notice', { kind: 'work-end', work: 'w', outcome: 'completed', text: '跑用例', startedAt: handed.createdAt })])
  assert.deepEqual([rows[0], rows[1].content.text, rows[1].content.task.item.steps.length, rows.length], [handed, '跑完了', 1, 2])
  // Nor is the answer to its wish for a group a step of what it does next.
  const answered = row('notice', { kind: 'request-answer', work: 'w', ability: 'groups', state: 'granted', made: { kind: 'group', id: 'g' }, name: '登录测试', text: '用户同意了' })
  assert.deepEqual(foldWork([answered, ...steps], [{ id: 'w' }]), [answered])
  assert.equal(opensTurn(buildTimeline([answered])[0]), true)
})

test('a finished task is one message with its work folded in, and quotes nothing right after the request', () => {
  const ask = said('user', '查覆盖率')
  const rows = foldWork([ask, said('assistant', '我去看'), ...task(ask)])
  assert.deepEqual(view(rows), [['user', '查覆盖率'], ['assistant', '我去看'], ['assistant', '好了']])
  const { task: done, interrupted } = rows[2].content
  assert.deepEqual([done.quote, interrupted, done.item.steps.map(entry => entry.kind)], [null, undefined, ['thinking', 'tool']])
  assert(done.item.steps[1].result, 'a call and its result stay one step whatever was said between them')
  const items = buildTimeline(rows)
  const { first, last } = turnEdges(items, false, new Set())
  assert(first.has(rows[2].id) && last.has(rows[1].id) && last.has(rows[2].id), 'it answers with its own face and actions')
})

test('it quotes the request when the user said something else meanwhile, and stands where it ended', () => {
  const ask = said('user', '查覆盖率')
  const rows = foldWork([ask, ...task(ask, { between: [said('user', '在吗'), said('assistant', '在')] })])
  assert.deepEqual(view(rows).map(([, text]) => text), ['查覆盖率', '在吗', '在', '好了'])
  assert.deepEqual(rows.at(-1).content.task.quote, { text: '查覆盖率', messageId: ask.id })
})

test('a stopped one says so and a failed one keeps its error, both without a result', () => {
  for (const outcome of ['interrupted', null]) {
    const ask = said('user', '查覆盖率')
    const rows = foldWork([ask, ...task(ask, { outcome, reply: '写到一半' })])
    assert.deepEqual([rows.length, rows[1].content.text, rows[1].content.interrupted], [2, '', true], String(outcome))
    assert(rows[1].content.task.item.steps.some(entry => entry.message?.content.text === '写到一半'))
  }
  const ask = said('user', '查覆盖率')
  const rows = foldWork([ask, ...task(ask, { outcome: 'error', reply: null })])
  assert.deepEqual(rows.map(entry => entry.role), ['user', 'assistant', 'error'])
  assert.deepEqual([rows[1].content.interrupted, rows[2].content.asked], [undefined, ask.id])
})

test('the task under way is not in the conversation; what was added to it is noted in its steps', () => {
  const ask = said('user', '查覆盖率')
  const more = said('user', '只看伙伴模块')
  const steps = [...task(ask, { outcome: null, reply: null }), row('notice', { kind: 'work-note', work: 'w', text: more.content.text, messageId: more.id })]
  assert.deepEqual(view(foldWork([ask, more, ...steps], [{ id: 'w', steps }])), [['user', '查覆盖率'], ['user', '只看伙伴模块']])
  assert.deepEqual([workItem('w', steps).steps.length, workNotes(steps).length], [2, 1])
})
