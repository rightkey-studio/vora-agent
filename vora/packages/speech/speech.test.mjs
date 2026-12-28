import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createDictation, pauseIn, SAMPLE_RATE } from './dictation.mjs'
import { createEngine } from './engine.mjs'
import { clean, join, unfinished } from './words.mjs'

const sound = (seconds, value = 1000) => new Int16Array(seconds * SAMPLE_RATE).fill(value)

test('what the recognizer writes is made fit to read', () => {
  assert.equal(clean('<|zh|><|NEUTRAL|> 今天  开会。'), '今天 开会。')
  assert.equal(clean('그.'), '', 'a sound without speech')
  assert.equal(clean('。'), '')
  assert.equal(join(['今天开会。', 'Then we leave.', 'Right?', '好。']), '今天开会。Then we leave. Right?好。')
  assert.equal(unfinished('今天开会。'), '今天开会')
  assert.equal(unfinished('好吗？'), '好吗？')
})

test('a long stretch is cut in its quietest moment, never in its first six seconds', () => {
  const long = sound(12)
  long.fill(0, 2 * SAMPLE_RATE, 3 * SAMPLE_RATE)
  long.fill(0, 8 * SAMPLE_RATE, 8.4 * SAMPLE_RATE)
  assert.ok(Math.abs(pauseIn(long) / SAMPLE_RATE - 8.2) < .15)
})

test('words come while the sound does, settled stretches are not recognized again, and the end is recognized once', async () => {
  const lengths = [], told = []
  const dictation = createDictation({ limit: 300, everyMs: 10, fail: assert.fail, tell: words => told.push(words),
    transcribe: async part => { lengths.push(part.length / SAMPLE_RATE); return `s${lengths.length}.` } })
  dictation.add(sound(.2))
  await delay(40)
  assert.deepEqual(lengths, [], 'too short to say anything about')
  dictation.add(sound(1))
  await delay(40)
  assert.deepEqual([lengths, told], [[1.2], ['s1']])
  dictation.add(sound(14))
  await delay(40)
  assert.equal(lengths.length, 3)
  assert.ok(Math.abs(lengths[1] + lengths[2] - 15.2) < .001, 'nothing is left out between two stretches')
  assert.equal(told.at(-1), 's2. s3')
  assert.equal(await dictation.finish(), 's2. s4.')
  assert.equal(lengths[3], lengths[2], 'only the stretch still open')
  await delay(30)
  assert.equal(lengths.length, 4)
})

test('sound from before the recognizer was ready is caught up on', async () => {
  const ready = Promise.withResolvers(), lengths = []
  const dictation = createDictation({ limit: 300, everyMs: 5, fail: assert.fail, tell() {}, transcribe: async part => { await ready.promise; lengths.push(part.length / SAMPLE_RATE); return 'words.' } })
  dictation.add(sound(1))
  await delay(20)
  dictation.add(sound(2))
  const said = dictation.finish()
  ready.resolve()
  assert.equal(await said, 'words.')
  assert.deepEqual(lengths, [1, 3])
})

test('one failure is tried again, two end the dictation, and sound past the limit is dropped', async () => {
  let failing = 1, failed = 0
  const told = [], transcribe = async part => { if (failing-- > 0) throw new Error('gone'); return part.length / SAMPLE_RATE + 's' }
  const once = createDictation({ limit: 2, everyMs: 5, fail: () => failed++, tell: words => told.push(words), transcribe })
  once.add(sound(5))
  await delay(40)
  assert.deepEqual([told, failed], [['2s'], 0])
  failing = 1
  assert.equal(await once.finish(), '2s')
  failing = 9
  const never = createDictation({ limit: 2, everyMs: 5, fail: () => failed++, tell: assert.fail, transcribe })
  never.add(sound(1))
  await delay(40)
  assert.deepEqual([failed, failing], [1, 7])
})

test('the recognizer starts when needed, rests after a while, and starts again after it died', async () => {
  const started = []
  const engine = createEngine({ directory: 'model', idleMs: 40, limitMs: 60, start(directory) {
    const child = Object.assign(new EventEmitter(), { directory, got: [], send(message) { child.got.push(message.id) }, kill() { child.killed = true; child.emit('exit', null, 'SIGKILL') } })
    started.push(child)
    return child
  } })
  engine.warm()
  assert.deepEqual([started.length, started[0].directory], [1, 'model'])
  await delay(70)
  assert.equal(started[0].killed, true, 'nothing to do')
  const words = engine.transcribe(sound(1))
  assert.equal(started.length, 2)
  started[1].emit('message', { id: started[1].got[0], words: '好' })
  assert.equal(await words, '好')
  const lost = engine.transcribe(sound(1))
  started[1].emit('exit', 1, null)
  await assert.rejects(lost, { code: 'voice-engine' })
  await assert.rejects(engine.transcribe(sound(1)), { code: 'voice-engine' }, 'one that never answers is ended')
  assert.equal(started.length, 3)
  const last = engine.transcribe(sound(1))
  await Promise.all([assert.rejects(last, { code: 'voice-engine' }), engine.close()])
})
