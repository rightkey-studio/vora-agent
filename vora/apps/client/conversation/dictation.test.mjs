/** The two recognizers behind the microphone, with the browser's audio and the Host played by the test. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'

const told = [], asked = [], tracks = [], hearers = new Set(), stored = new Map()
let answer = () => ({}), node = null, recorder = null
globalThis.localStorage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) }
globalThis.window = { vora: { subscribe(hear) { hearers.add(hear); return () => hearers.delete(hear) }, async request(operation, payload) { asked.push([operation, payload]); return answer(operation, payload) } } }
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { async getUserMedia() {
  const track = { stopped: false, stop() { track.stopped = true } }
  tracks.push(track)
  return { getTracks: () => [track] }
} } } })
const wire = { connect() {} }
globalThis.AudioContext = class { constructor(options) { this.options = options } audioWorklet = { async addModule() {} }; createAnalyser() { return { fftSize: 4, getFloatTimeDomainData(samples) { samples.fill(.1) } } } createMediaStreamSource() { return wire } async close() {} }
globalThis.AudioWorkletNode = class { constructor() { node = this } port = { onmessage: null, postMessage: () => { this.port.onmessage({ data: new Int16Array([7]) }); this.port.onmessage({ data: null }) } } }
globalThis.MediaRecorder = class { constructor() { recorder = this } state = 'recording'; start() {} stop() { this.state = 'inactive'; queueMicrotask(() => { this.ondataavailable({ data: new Blob(['opus']) }); this.onstop() }) } }
const { listen } = await import('./dictation.mjs')

function begin(recognizer) {
  stored.set('vora.recognizer', recognizer)
  told.length = asked.length = 0
  return listen(news => told.push(news))
}
const operations = () => asked.map(([operation]) => operation)
const host = event => hearers.forEach(hear => hear(event))

test('the recognizer on this computer gets the sound in order, down to the last sample, before it is asked for the words', async () => {
  answer = operation => operation === 'voice/model' ? { phase: 'ready' } : operation === 'voice/dictation/finish' ? { text: '好的。' } : {}
  const ear = begin('local')
  await delay(20)
  assert.deepEqual(told, [{ state: 'listening' }])
  assert.ok(ear.level() > 0)
  const { id } = asked.find(([operation]) => operation === 'voice/dictation/open')[1]
  node.port.onmessage({ data: new Int16Array([1, 2]) })
  host({ type: 'voice.dictation', id: 'another', text: '不是我的' })
  host({ type: 'voice.dictation', id, text: '好' })
  ear.finish()
  ear.finish()
  await delay(20)
  assert.deepEqual(told.slice(1), [{ state: 'heard', text: '好' }, { state: 'done', text: '好的。' }])
  assert.deepEqual(operations(), ['voice/model', 'voice/dictation/open', 'voice/dictation/audio', 'voice/dictation/audio', 'voice/dictation/finish'])
  assert.deepEqual([...asked[3][1].audio], [7, 0])
  assert.equal(tracks.at(-1).stopped, true)
})

test('without the model nothing is recorded, and what goes wrong here is not put down to MOSS', async () => {
  const before = tracks.length
  answer = () => ({ phase: 'missing' })
  begin('local')
  await delay(20)
  assert.deepEqual([told, tracks.length], [[{ state: 'failed', reason: 'voice-model-missing' }], before])
  answer = operation => { if (operation === 'voice/dictation/audio') throw Object.assign(new Error('gone'), { code: 'lost' }); return { phase: 'ready' } }
  begin('local')
  await delay(20)
  node.port.onmessage({ data: new Int16Array([1]) })
  await delay(20)
  assert.deepEqual(told.at(-1), { state: 'failed', reason: 'voice-stopped' })
  assert.equal(tracks.at(-1).stopped, true)
})

test('after cancelling, nothing is heard any more and the Host drops the sound', async () => {
  answer = () => ({ phase: 'ready' })
  const ear = begin('local')
  await delay(20)
  ear.cancel()
  await delay(20)
  assert.deepEqual([told, operations().at(-1), tracks.at(-1).stopped], [[{ state: 'listening' }], 'voice/dictation/cancel', true])
})

test('MOSS gets the whole recording once it is stopped, also when the microphone was unplugged', async () => {
  answer = operation => operation === 'voice/get' ? { configured: true } : { text: '你好。' }
  begin('moss')
  await delay(20)
  recorder.state = 'inactive'
  tracks.at(-1).onended()
  recorder.ondataavailable({ data: new Blob(['opus']) })
  recorder.onstop()
  await delay(20)
  assert.deepEqual(told, [{ state: 'listening' }, { state: 'done', text: '你好。' }])
  assert.equal(Buffer.from(asked.at(-1)[1].audio).toString(), 'opus')
  answer = operation => operation === 'voice/get' ? { configured: true } : { text: '' }
  const ear = begin('moss')
  ear.finish()
  await delay(20)
  assert.deepEqual(told, [{ state: 'listening' }], 'it was not listening yet when it was asked to end')
  ear.cancel()
})
