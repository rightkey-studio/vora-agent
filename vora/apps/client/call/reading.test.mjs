/** The events of a call: what is kept of them, how they read and how long things took. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { addedLater, count, measure, readEntries } from './reading.mjs'
import { createTraces } from './trace.mjs'

const moss = (at, action, data = {}) => ({ at, from: 'moss', event: { action, data } })

test('answers and interruptions are timed, and speech over the partner that did not stop it is counted', () => {
  const entries = [
    moss(0, 'response.audio.started', { run_id: 'hi' }), moss(900, 'response.ended', { run_id: 'hi' }),
    moss(1000, 'input.speech.started'), moss(2000, 'input.speech.stopped'), moss(3200, 'response.audio.started', { run_id: 'a' }),
    moss(4000, 'input.speech.started'), moss(4500, 'input.speech.stopped'), moss(4800, 'response.audio.stop', { run_id: 'a' }), moss(4801, 'response.interrupted', { run_id: 'a', reason: 'barge-in', text: '今天' }),
    moss(5100, 'response.audio.started', { run_id: 'b' }), moss(6000, 'input.speech.started'), moss(9000, 'response.ended', { run_id: 'b' }),
  ]
  assert.deepEqual(measure(entries), { answers: 2, answer: 600, tries: 2, stops: 1, stop: 800 })
  assert.deepEqual(measure([]), { answers: 0, answer: null, tries: 0, stops: 0, stop: null })
  const rows = readEntries(entries, 'zh')
  assert.deepEqual(rows.map(row => row.during), entries.map((_, index) => index === 5 || index === 10))
  assert.deepEqual([rows[8].label, rows[8].gist], ['被打断', 'barge-in：今天'])
})

test('an event nobody described yet is still listed, by its own name', () => {
  const [row] = readEntries([moss(5, 'something.new', { a: 1 })], 'zh')
  assert.deepEqual([row.label, row.action, row.gist], ['', 'something.new', ''])
  const added = { at: 1, from: 'app', event: { action: 'session.commentary.append', content: '三件事' } }
  assert.deepEqual(addedLater([added, moss(2, 'error')]), [added])
  assert.equal(count([moss(1, 'response.function_call_arguments.done', { name: 'x' }), moss(2, 'response.function_call_arguments.done', { name: 'y' })], 'response.function_call_arguments.done', 'x'), 1)
})

test('events are shown as they come and handed over in bundles, without the words still under way', async () => {
  const asked = []
  let now = 100
  const traces = createTraces({ request: async (operation, payload) => { asked.push([operation, payload]) }, clock: () => now, every: 10 })
  const record = traces.begin({ id: 'c' })
  now = 150
  record.add('moss', { kind: 'control', at: 9, action: 'input.speech.started' })
  record.add('moss', { action: 'input.transcript.updated', data: { text: '你' } })
  record.add('app', { action: 'change_voice', voice_name: 'v' })
  const entries = [{ at: 50, from: 'moss', event: { action: 'input.speech.started', data: {} } }, { at: 50, from: 'app', event: { action: 'change_voice', voice_name: 'v' } }]
  assert.deepEqual(traces.getSnapshot(), { call: { id: 'c' }, entries, live: true })
  await delay(30)
  assert.deepEqual(asked, [['voice/call/log', { callId: 'c', entries }]])
  record.add('moss', { action: 'session.closed', data: { usage: { audio_duration_ms: 5 } } })
  record.close()
  assert.deepEqual([asked.length, traces.getSnapshot().live], [2, false])
})
