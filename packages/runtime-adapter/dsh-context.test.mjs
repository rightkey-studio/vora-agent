import assert from 'node:assert/strict'
import test from 'node:test'
import { dshContext, dshUsage } from './dsh-context.mjs'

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

test('what DSH counted leaves the cache out of its input, and is put back', () => {
  const rows = dshUsage([
    { type: 'request/header', time: 1, data: { header: { config: { model: 'v4' } } } },
    { type: 'user/message', time: 1, data: { id: 'one', source: { kind: 'user' } } },
    { type: 'assistant/message', time: 5, data: { usage: { inputTokens: 10, cacheReadTokens: 90, outputTokens: 5, totalTokens: 105 } } },
    { type: 'assistant/message', time: 6, data: {} },
  ])
  const { model, used, window, input, cached, output, requests, total } = rows.get('one')
  assert.deepEqual([model, used, window, input, cached, output, requests, total], ['v4', 105, null, 100, 90, 5, 1, { input: 100, cached: 90 }])
})
