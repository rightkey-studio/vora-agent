import test from 'node:test'
import assert from 'node:assert/strict'
import { buildTimeline, delegating, everyStep } from './timeline.js'

const row = (seq, role, content = {}, toolUseId) => ({ id: 'm' + seq, seq, role, content, toolUseId })
const sent = (seq, id, agent) => row(seq, 'tool_use', { name: 'subagent', arguments: {}, ...(agent ? { agent } : {}) }, id)

test('what a sub-agent does goes under its call, whatever is said in between', () => {
  const rows = [
    row(1, 'user', { text: 'x' }), sent(2, 'a'), sent(3, 'b'), row(4, 'assistant', { text: '等它们' }),
    row(5, 'tool_use', { name: 'exec', agent: 'a' }, 'c'), row(6, 'approval', { outcome: 'allowed' }), row(7, 'tool_result', { text: 'ok', agent: 'a' }, 'c'),
    sent(8, 'd', 'a'), row(9, 'thinking', { text: '想', agent: 'd' }), row(10, 'tool_result', { text: '完', agent: 'a' }, 'd'), row(11, 'tool_result', { text: '好' }, 'a'),
  ]
  const items = buildTimeline(rows)
  assert.deepEqual(items.map(item => item.kind), ['user', 'work', 'assistant'])
  assert.deepEqual(items.flatMap(item => item.seqs), rows.map(message => message.seq))
  const [first, second] = items[1].steps
  assert.deepEqual([first.result.content.text, first.children.map(step => step.result.content.text), first.children[1].children[0].message.content.text], ['好', ['ok', '完'], '想'])
  assert.equal(second.result, null)
  assert(delegating(items[1].steps) && !delegating([first]))
  assert.equal(everyStep(items[1].steps).length, 5)
})

test('a sub-agent an earlier turn left without a result takes nothing from later ones', () => {
  const items = buildTimeline([row(1, 'user'), sent(2, 'a'), row(3, 'notice', { kind: 'interrupted' }), row(4, 'user'), row(5, 'approval', { outcome: 'allowed' })])
  assert.deepEqual(items.map(item => item.kind), ['user', 'work', 'notice', 'user', 'approval'])
})
