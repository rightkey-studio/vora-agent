import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'
import test from 'node:test'
import { dshUsage } from '../../../runtime-adapter/dsh-context.mjs'
import { codexUsage } from '../codex/context.js'
import { temporary } from '../groups/test-kit.mjs'
import { UsageLog } from './usage-log.js'

const message = (clientId, at = 1) => ({ clientId, engine: 'e', model: 'm', at })
const brief = row => [row.model, row.used, row.window, row.input, row.cached, row.output, row.requests, row.total]

test('the requests of a message add up, and the last one says how full the window is', t => {
  const root = temporary(t, 'usage-')
  const log = new UsageLog(root)
  log.add(message('one'), { used: 110, window: 1000, input: 100, cached: 40, output: 10 })
  log.add(message('one', 2), { used: 220, input: 200, cached: 90, output: 20 })
  log.settle()
  appendFileSync(log.path, '\n{"clientId":"cut')
  // An engine that only says how full it is.
  log.add(message('two', 3), { used: 300, window: 1000 })
  log.settle()
  const reopened = new UsageLog(root)
  assert.deepEqual(brief(reopened.get('one')), ['m', 220, 1000, 200, 90, 30, 2, { input: 300, cached: 130 }])
  assert.deepEqual(brief(reopened.get('two')), ['m', 300, 1000, null, null, 0, 0, { input: 0, cached: 0 }])
  assert.equal(reopened.latest.clientId, 'two')
  reopened.restore([{ ...reopened.get('two'), used: 1 }, { ...reopened.get('two'), clientId: 'zero', at: 0 }])
  assert.deepEqual([reopened.get('two').used, new UsageLog(root).get('zero').at], [300, 0], 'what was counted here stays')
  reopened.clear()
  assert.equal(new UsageLog(root).latest, null)
})

test('what Codex counted is read by the input, and a count it repeats is one request', () => {
  const event = payload => ({ timestamp: '2026-12-30T00:00:01.000Z', type: 'event_msg', payload })
  const count = (total, input, cached, output) => event({ type: 'token_count', info: { total_token_usage: { total_tokens: total }, last_token_usage: { input_tokens: input, cached_input_tokens: cached, output_tokens: output, total_tokens: input + output }, model_context_window: 1000 } })
  const rollout = [
    { type: 'turn_context', payload: { model: 'gpt' } }, event({ type: 'task_started' }), event({ type: 'item_completed', item: { type: 'UserMessage', client_id: 'one' } }),
    count(110, 100, 0, 10), count(110, 100, 0, 10), count(330, 200, 100, 20), event({ type: 'token_count', info: null }),
    event({ type: 'task_started' }), count(400, 60, 0, 10),
  ].map(row => JSON.stringify(row)).join('\n')
  const rows = codexUsage(rollout)
  assert.deepEqual([...rows.keys()], ['one'], 'a compaction has no message')
  assert.deepEqual(brief(rows.get('one')), ['gpt', 220, 1000, 200, 100, 30, 2, { input: 300, cached: 100 }])
})

test('what DSH counted leaves the cache out of its input, and is put back', () => {
  const rows = dshUsage([
    { type: 'request/header', time: 1, data: { header: { config: { model: 'v4' } } } },
    { type: 'user/message', time: 1, data: { id: 'one', source: { kind: 'user' } } },
    { type: 'assistant/message', time: 5, data: { usage: { inputTokens: 10, cacheReadTokens: 90, outputTokens: 5, totalTokens: 105 } } },
    { type: 'assistant/message', time: 6, data: {} },
  ])
  assert.deepEqual(brief(rows.get('one')), ['v4', 105, null, 100, 90, 5, 1, { input: 100, cached: 90 }])
})
