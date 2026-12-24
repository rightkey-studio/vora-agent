import assert from 'node:assert/strict'
import test from 'node:test'
import { dshContext } from './dsh-context.mjs'

test('a DSH log is read up to the first answer, with a compacted range replaced', () => {
  let seq = 0
  const event = (type, data, surfaceOp = 'append') => ({ seq: ++seq, type, data, ...(surfaceOp ? { surfaceOp } : {}) })
  const user = (id, text, source = { kind: 'user' }) => event('user/message', { id, content: [{ type: 'text', text }], source })
  const answer = text => event('assistant/message', { message: { content: [{ type: 'text', text }] }, usage: { inputTokens: 4, cacheReadTokens: 6 } })
  const events = [
    event('system/message', { message: { content: 'BASE' } }),
    event('request/header', { header: { tools: [{ name: 'bash', description: 'runs', parameters: {} }], config: { model: 'ds' } } }, null),
    event('turn/start', {}, null), user('one', 'first'), answer('A1'), event('turn/end', {}, null),
    event('user/message', { id: 'sum', content: 'SUM', source: { kind: 'plugin', plugin: 'compaction' } }, { startSeq: 4, endSeq: 5 }),
    event('turn/start', {}, null), user('clock', 'noon', { kind: 'plugin', plugin: 'time-context' }), user('hand', 'over', { kind: 'plugin', plugin: 'vora-handoff' }),
    user('two', 'second'), answer('A2'), event('turn/end', {}, null),
  ]
  const context = dshContext(events, 'two', { handoff: 'vora-handoff' })
  assert.deepEqual(context.entries.map(row => [row.section, row.kind, row.name ?? row.text]), [
    ['before', 'tool', 'bash'], ['before', 'base', 'BASE'], ['before', 'summary', 'SUM'], ['now', 'clock', 'noon'], ['now', 'handoff', 'over'], ['now', 'input', 'second'], ['after', 'assistant', 'A2'],
  ])
  assert.deepEqual([context.model, context.inputTokens], ['ds', 10])
  assert.equal(dshContext(events, 'gone', { handoff: '' }), null)
})
