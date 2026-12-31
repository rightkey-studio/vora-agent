/** One call over a made-up MOSS and Host: opening, handing over matters, writing down, hanging up. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createDial, refusal } from './session.mjs'

const opened = ({ voice = null, interrupt = 'moss', events = [] } = {}) => ({ grant: 'grant', events, told: { id: 'c', session: { persona: {} }, voice, greeting: '应一声', settings: { interrupt } } })

function setUp({ answers = {}, connect, timings, hasKey = async () => true } = {}) {
  const asked = [], sent = [], news = [], listeners = new Set(), tracks = [{ enabled: true, stopped: 0, stop() { this.stopped++ } }]
  const stream = { getTracks: () => tracks, getAudioTracks: () => tracks }
  const kept = [], output = { gain: { value: 1 }, connect() {} }
  const line = { rings: 0, up: true, hungUp: 0, closed: 0, options: null }
  const call = { sendEvent: event => { if (line.up) sent.push(event); return line.up }, hangup: async () => { line.hungUp++ } }
  const dial = createDial({
    request: async (operation, payload) => {
      asked.push([operation, payload])
      if (answers[operation] instanceof Error) throw answers[operation]
      return answers[operation] ?? { 'voice/call/open': opened(), 'voice/call/cancel': { cancelled: 1 } }[operation] ?? {}
    },
    subscribe: hear => { listeners.add(hear); return () => listeners.delete(hear) },
    hasKey, openMicrophone: async () => stream, ring: () => { line.rings++; return () => { line.rings = 0 } }, trace: told => { kept.push(told.id); return { add: (from, event) => kept.push([from, event.action]), close: () => kept.push('closed') } },
    createAudio: () => ({ createGain: () => output, createMediaStreamSource: () => ({ connect() {} }), createAnalyser: () => ({ fftSize: 2, getFloatTimeDomainData: samples => samples.fill(.1) }), resume: async () => {}, close: async () => { line.closed++ } }),
    connect: connect ?? (async (grant, options) => { line.options = options; return call }),
    timings: { silence: 5000, farewell: 10, voice: 20, ...timings },
  })
  const got = dial('p', item => news.push(item))
  return { got, kept, output, asked, sent, news, line, tracks, listeners, event: (action, data) => line.options.onEvent({ action, data }), host: event => listeners.forEach(hear => hear(event)), of: operation => asked.filter(([name]) => name === operation).map(([, payload]) => payload) }
}

test('it answers in the voice chosen, greets, mutes, and hangs up once with everything given back', async () => {
  const { got, sent, news, line, tracks, listeners, event, of } = setUp({ answers: { 'voice/call/open': opened({ voice: { id: 'v1', name: '暖暖' } }) } })
  got.mute(true)
  await delay(5)
  assert.equal(line.rings, 1)
  assert.deepEqual([tracks[0].enabled, sent, news], [false, [{ action: 'change_voice', voice_name: 'v1' }], []])
  event('voice_changed', { name: 'v1' })
  await delay(5)
  assert.deepEqual([sent[1], news], [{ action: 'response.create', response: { instructions: '应一声' } }, [{ state: 'talking', id: 'c' }]])
  assert.deepEqual([line.options.delegation, line.rings, tracks[0].enabled], ['client', 0, false])
  got.mute(false)
  assert.equal(tracks[0].enabled, true)
  event('output.transcript.done', { run_id: 'r1', text: '喂，你好呀' })
  event('input.transcript.done', { turn: 1, text: '你好' })
  event('input.transcript.revised', { turn: 1, text: '您好' })
  event('output.transcript.done', { run_id: 'r2', text: '今天有三件事要做' })
  event('response.interrupted', { run_id: 'r2', text: '今天有' })
  got.end()
  got.end()
  line.options.onState('ended')
  await delay(5)
  assert.deepEqual(of('voice/call/record'), [{ callId: 'c', id: 'c:0', lines: [{ role: 'assistant', text: '喂，你好呀' }, { role: 'user', text: '您好' }, { role: 'assistant', text: '今天有' }] }])
  assert.deepEqual([of('voice/call/close').length, line.hungUp, line.closed, tracks[0].stopped > 0, listeners.size, news.length], [1, 1, 1, true, 0, 1])
})

test('a voice that is refused leaves the call in the default one, and says so', async () => {
  const { news, event } = setUp({ answers: { 'voice/call/open': opened({ voice: { id: 'gone', name: '旧音色' } }) } })
  await delay(5)
  event('error', { error: { code: 'tts_voice_reference_invalid' } })
  await delay(5)
  assert.deepEqual(news, [{ state: 'talking', id: 'c', reason: 'voice-unchanged' }])
})

test('a matter goes to the partner after what was said, and its answer waits while the line is being repaired', async () => {
  const { asked, sent, line, event, host, of } = setUp()
  await delay(5)
  event('input.transcript.done', { turn: 1, text: '看看今天的待办' })
  event('session.delegation.created', { delegation: { id: 'd1' }, objective: '看看今天的待办' })
  event('session.delegation.created', { delegation: { id: 'd1' }, objective: '看看今天的待办' })
  assert.deepEqual(asked.slice(-2).map(([operation]) => operation), ['voice/call/record', 'voice/call/delegate'])
  assert.equal(of('voice/call/delegate').length, 1)
  host({ type: 'voice.task', callId: 'other', id: 'd1', status: 'completed', text: '不是这通', spoken: true })
  host({ type: 'voice.task', callId: 'c', id: 'd1', status: 'in_progress', text: '还在处理', spoken: true })
  const { event_id: named, ...told } = sent.at(-1)
  assert.ok(named)
  assert.deepEqual(told, { action: 'session.commentary.append', delegation_id: 'd1', status: 'in_progress', content: '还在处理' })
  line.up = false
  host({ type: 'voice.task', callId: 'c', id: 'd1', status: 'completed', text: '三件事', spoken: true })
  assert.equal(sent.at(-1).status, 'in_progress')
  line.up = true
  line.options.onState('active')
  assert.deepEqual([sent.at(-1).status, sent.at(-1).content], ['completed', '三件事'])
  const count = sent.length
  host({ type: 'voice.task', callId: 'c', id: 'd1', status: 'completed', text: '又一次', spoken: true })
  assert.equal(sent.length, count)
})

test('cancelling and saying goodbye are done here, and the tool gets its answer', async () => {
  const { sent, news, line, event, host, of } = setUp()
  await delay(5)
  event('session.delegation.created', { delegation: { id: 'd1' }, objective: '查航班' })
  event('response.function_call_arguments.done', { call_id: 'f1', name: 'cancel_task', arguments: '{}' })
  await delay(5)
  assert.deepEqual(of('voice/call/cancel'), [{ callId: 'c' }])
  assert.deepEqual(sent.at(-1), { action: 'conversation.item.create', item: { type: 'function_call_output', call_id: 'f1', output: '已经停下了' } })
  event('conversation.item.created', { item: { type: 'function_call_output', call_id: 'f1' } })
  assert.deepEqual(sent.at(-1), { action: 'response.create', response: { call_ids: ['f1'] } })
  host({ type: 'voice.task', callId: 'c', id: 'd1', status: 'failed', text: '已取消', spoken: false })
  assert.deepEqual(sent.at(-1), { action: 'session.delegation.cancel', delegation_id: 'd1' })
  event('response.audio.started', { run_id: 'bye' })
  const before = sent.length
  event('response.function_call_arguments.done', { call_id: 'f2', name: 'end_conversation' })
  event('response.done', { response: { output: [{ type: 'function_call', call_id: 'f2', name: 'end_conversation' }] } })
  await delay(1)
  assert.equal(sent.length, before, 'it has said goodbye, so it is not asked to go on')
  event('response.ended', { run_id: 'bye' })
  assert.equal(line.hungUp, 0, 'the goodbye still sounds')
  await delay(25)
  assert.deepEqual([line.hungUp, news.at(-1)], [1, { state: 'over' }])
})

test('asked to hang up before it says goodbye, it says one and the call ends after it', async () => {
  const { sent, news, line, event } = setUp({ timings: { farewell: 20 } })
  await delay(5)
  event('response.audio.started', { run_id: 'r1' })
  event('response.ended', { run_id: 'r1' })
  event('input.transcript.done', { turn: 1, text: '挂了吧' })
  // Some calls are only told in the summary.
  event('response.done', { response: { output: [{ type: 'function_call', call_id: 'f1', name: 'end_conversation' }] } })
  await delay(1)
  assert.deepEqual(sent.at(-1), { action: 'conversation.item.create', item: { type: 'function_call_output', call_id: 'f1', output: '马上挂断，现在道别' } })
  event('conversation.item.created', { item: { type: 'function_call_output', call_id: 'f1' } })
  assert.deepEqual(sent.at(-1), { action: 'response.create', response: { call_ids: ['f1'] } })
  event('response.ended', { run_id: 'tool' })
  event('response.audio.started', { run_id: 'bye' })
  await delay(40)
  assert.equal(line.hungUp, 0, 'the goodbye is not cut short')
  event('response.ended', { run_id: 'bye' })
  await delay(35)
  assert.deepEqual([line.hungUp, news.at(-1)], [1, { state: 'over' }])
})

test('a call that cannot be made, breaks off or falls silent says why and gives the microphone back', async () => {
  const noKey = setUp({ hasKey: async () => false })
  await delay(5)
  assert.deepEqual([noKey.news, noKey.asked], [[{ state: 'failed', reason: 'voice-key-missing' }], []])
  const refused = setUp({ connect: async () => { throw Object.assign(new Error('delegation_unavailable'), { code: 'delegation_unavailable' }) } })
  await delay(5)
  assert.deepEqual([refused.news, refused.tracks[0].stopped > 0, refused.of('voice/call/close').length], [[{ state: 'failed', reason: 'voice-delegation' }], true, 1])
  const alone = setUp()
  await delay(5)
  alone.event('session_attached', { delegation: { type: 'none' } })
  assert.deepEqual(alone.news.at(-1), { state: 'failed', reason: 'voice-delegation' })
  const lost = setUp()
  await delay(5)
  lost.line.options.onState('recovering')
  assert.equal(lost.news.length, 1)
  lost.line.options.onState('disconnected', new Error('gone'))
  assert.deepEqual([lost.news.at(-1), lost.line.hungUp], [{ state: 'failed', reason: 'lost' }, 1])
  const silent = setUp({ timings: { silence: 30 } })
  await delay(60)
  assert.deepEqual(silent.news.at(-1), { state: 'failed', reason: 'silence' })
  const busy = setUp({ timings: { silence: 30 } })
  await delay(5)
  busy.event('session.delegation.created', { delegation: { id: 'd' }, objective: '久一点的事' })
  await delay(80)
  assert.equal(busy.news.length, 1, 'a matter under way keeps the line')
  busy.got.end()
  assert.deepEqual([refusal(new TypeError('fetch')), refusal({ status: 429 }), refusal({ message: 'insufficient_balance' }), refusal({ code: 'x' }), refusal({ code: 'insufficient_drain_budget' })], ['voice-offline', 'voice-busy', 'voice-balance', 'voice-refused', 'voice-refused'])
})

test('hanging up while it still rings leaves nothing open', async () => {
  const { promise, resolve } = Promise.withResolvers()
  const { got, news, line, of, tracks } = setUp({ connect: () => promise })
  await delay(5)
  assert.deepEqual([line.rings, tracks[0].enabled], [1, false], 'the ringing is not sent as speech')
  got.end()
  assert.equal(line.rings, 0)
  let hungUp = 0
  resolve({ hangup: async () => { hungUp++ }, sendEvent: () => true })
  await delay(5)
  assert.deepEqual([news, hungUp, line.closed, of('voice/call/close').length, tracks[0].stopped > 0], [[], 1, 1, 1, true])
})

test('the partner is cut off at once, by the user or by any sound when set so, and is heard again with its next answer', async () => {
  const { got, sent, news, output, event } = setUp({ answers: { 'voice/call/open': opened({ events: [{ action: 'media.input.configure', vad_threshold: 0.3 }] }) } })
  await delay(5)
  assert.deepEqual(sent.map(({ action }) => action), ['media.input.configure', 'response.create'])
  got.interrupt()
  assert.equal(sent.length, 2, 'nobody is speaking')
  event('response.audio.started', { run_id: 'r1' })
  event('input.speech.started')
  assert.deepEqual([sent.length, output.gain.value, news.at(-1)], [2, 1, { speaking: true }], 'MOSS decides')
  got.interrupt()
  assert.deepEqual([sent.at(-1), output.gain.value], [{ action: 'response.cancel', run_id: 'r1' }, 0])
  event('response.audio.stop', { run_id: 'r1' })
  assert.deepEqual(news.at(-1), { speaking: false })
  event('response.audio.started', { run_id: 'r2' })
  assert.equal(output.gain.value, 1)
  got.tune({ interrupt: 'instant' }, [{ action: 'session.update', session: {} }])
  assert.equal(sent.at(-1).action, 'session.update')
  event('input.speech.started')
  assert.deepEqual([sent.at(-1), output.gain.value], [{ action: 'response.cancel', run_id: 'r2' }, 0])
  event('error', { error: { code: 'unknown_run' } })
  assert.equal(output.gain.value, 1, 'a refused interruption does not leave it unheard')
})

test('everything said to MOSS and heard from it is kept, the receipt after hanging up too', async () => {
  const { got, kept, line, event } = setUp()
  await delay(5)
  event('input.speech.started')
  got.end()
  event('session.closed', { usage: {} })
  await delay(5)
  assert.deepEqual(kept, ['c', ['app', 'response.create'], ['moss', 'input.speech.started'], ['moss', 'session.closed'], 'closed'])
  assert.equal(got.send({ action: 'response.cancel' }), false)
  assert.ok(line.options.destination)
})
