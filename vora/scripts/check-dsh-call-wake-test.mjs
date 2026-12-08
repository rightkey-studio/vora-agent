import assert from 'node:assert/strict'
import { NativeAudio } from '../packages/dsh-call/dsh/native-audio.js'
import { VoiceHost } from '../packages/dsh-call/dsh/voice-host.js'
import { prepareWakeConfig } from '../packages/dsh-call/dsh/wake-keywords.js'
import { WakeDetector } from '../packages/dsh-call/dsh/wake-detector.js'
import { mock } from 'node:test'
import { EventEmitter } from 'node:events'
import { WakeTranscriber } from '../packages/dsh-call/dsh/wake-transcriber.js'
import { WakeTestDetails } from '../packages/dsh-call/dsh/wake-settings.js'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
// Help text renders inline in this stand-in for the Super DSH panel kit.
const ui = { Section: ({ title, help, children }) => React.createElement('section', null, React.createElement('h4', null, title), help && React.createElement('span', null, help), children) }
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const commands = [], wakes = [], frames = []
const transcribers = []
const audio = new NativeAudio({ wakeConfig: prepareWakeConfig(), onWake: hit => wakes.push(hit), onFrame: frame => frames.push(frame), onLevel() {}, onOutput() {}, onError: error => { throw Error(error) }, createTranscriber: ({ onEvent }) => {
  const instance = { onEvent, frames: 0, push() { this.frames++ }, finish() { this.finishing = true }, close() { this.closed = true } }
  transcribers.push(instance); return instance
} })
audio.worker = { send: message => commands.push(message), async terminate() {} }
audio.workerReady = true
audio.standby(true)
const pcm = Buffer.alloc(640)
for (let i = 0; i < pcm.length; i += 2) pcm.writeInt16LE(20000, i)
const frame = () => audio.receive({ type: 'frame', audio: pcm.toString('base64'), time: Date.now(), sequence: commands.length, level: .61 })
const hit = () => ({ revision: audio.wakeRevision, keyword: 'hi, Eva', startSequence: 0 })
try {
  audio.startWakeTest('first')
  assert.throws(() => audio.startWakeTest('overlap'), /正在进行/)
  frame(); audio.detectedWake(hit()); audio.detectedWake(hit())
  const firstTranscript = transcribers[0]
  firstTranscript.onEvent({ type: 'ready' })
  firstTranscript.onEvent({ type: 'segment', id: 1, start: 0, end: 1, text: '你好', status: 'finished' })
  assert.equal(firstTranscript.frames, 1)
  assert.equal(audio.wakeTest.transcription.segments[0].text, '你好')
  assert.equal(audio.wakeTest.detections.length, 2)
  assert.equal(audio.wakeSnapshot().wakeTest.hits, 2)
  assert.equal(audio.mode, 'standby')
  assert.equal(wakes.length, 0); assert.equal(frames.length, 0)
  const copy = audio.wakeSnapshot(); copy.wakeTest.hits = 99
  assert.equal(audio.wakeSnapshot().wakeTest.hits, 2)
  audio.stopWakeTest('different'); assert.equal(audio.wakeTest.status, 'running')
  const stale = hit()
  audio.stopWakeTest('first'); audio.detectedWake(stale)
  assert.equal(firstTranscript.finishing, true)
  firstTranscript.onEvent({ type: 'done' })
  assert.equal(audio.wakeTest.transcription.status, 'finished', 'the last segment may complete after capture stops')
  assert.equal(wakes.length, 0, 'test results arriving after stop cannot wake the cloud')
  audio.detectedWake(hit()); assert.equal(wakes.length, 1, 'normal wake resumes after the test')
  audio.standby(true)
  audio.startWakeTest('mute'); await audio.microphone(true)
  firstTranscript.onEvent({ type: 'segment', id: 2, text: 'late' })
  assert.deepEqual(audio.wakeTest.transcription.segments, [], 'a previous test cannot add speech to a new test')
  assert.equal(transcribers.at(-1).closed, true, 'mute releases ASR')
  assert.equal(audio.wakeTest.status, 'finished')
  assert.throws(() => audio.startWakeTest('muted'), /打开麦克风/)
  audio.detectedWake(hit()); assert.equal(wakes.length, 1)
  await audio.microphone(false)
  audio.startWakeTest('mode'); audio.standby(false)
  assert.equal(audio.wakeTest.status, 'finished')
  assert.throws(() => audio.startWakeTest('conversation'), /聆听/)
  audio.standby(true)
  audio.startWakeTest('clear')
  const cleared = transcribers.at(-1)
  audio.clearWakeTest('old'); assert.equal(audio.wakeTest.id, 'clear')
  audio.clearWakeTest('clear')
  cleared.onEvent({ type: 'segment', id: 1, text: 'private late text' })
  assert.equal(cleared.closed, true)
  assert.equal(audio.wakeSnapshot().wakeTest, null, 'leaving the settings page clears all diagnostic text')
  mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  audio.startWakeTest('timeout'); const expired = hit()
  mock.timers.tick(15000)
  assert.equal(audio.wakeTest.status, 'finished')
  audio.detectedWake(expired); assert.equal(wakes.length, 1)
  mock.timers.reset()
  audio.startWakeTest('closed'); await audio.close()
  assert.equal(audio.wakeTest.status, 'finished'); assert.equal(audio.wakeSnapshot().wakeReady, false)
} finally { mock.timers.reset(); await audio.close() }

// Exercise the real PCM adapter without loading an acoustic model.
let accepted
const detector = Object.create(WakeDetector.prototype)
detector.minimumLevel = 10 ** (-60 / 20); detector.inputLevels = []
detector.stream = { acceptWaveform: data => { accepted = data.samples } }
let candidate = {}
detector.spotter = { createStream: () => ({ acceptWaveform: data => { accepted = data.samples } }), isReady: () => false, getResult: () => candidate, reset() {} }
const input = Buffer.from([0, 32, 0, 224, 0, 96, 0, 160]), original = Buffer.from(input)
detector.accept(input, 1)
assert.deepEqual([...accepted], [.25, -.25, .75, -.75])
assert.deepEqual(input, original, 'the decibel threshold cannot amplify or mutate microphone input')
const quiet = Buffer.alloc(640), loud = Buffer.alloc(640)
for (let i = 0; i < 640; i += 2) { quiet.writeInt16LE(1000, i); loud.writeInt16LE(20000, i) }
candidate = { keyword: 'hi_Eva' }
detector.minimumLevel = 10 ** (-20 / 20); detector.reset()
assert.equal(detector.accept(quiet, 2).belowVolume, true, 'a matched but quiet phrase is blocked')
assert.equal(detector.accept(loud, 3).belowVolume, false, 'louder speech is admitted after a blocked candidate')
detector.minimumLevel = 10 ** (-60 / 20)
assert.equal(detector.accept(quiet, 5).belowVolume, false, 'a lower dB threshold admits quiet matched phrases')
detector.minimumLevel = 1
assert.equal(detector.accept(loud, 6).belowVolume, true, '0 dBFS remains a real full-scale threshold')
candidate = {}; detector.minimumLevel = .1; detector.reset()
detector.accept(loud, 6)
for (let sequence = 7; sequence < 107; sequence++) detector.accept(quiet, sequence)
candidate = { keyword: 'hi_Eva' }
assert.equal(detector.accept(quiet, 107).belowVolume, true, 'an old loud sound cannot admit a later quiet phrase')
detector.accept(loud, 108); detector.reset()
assert.equal(detector.accept(quiet, 109).belowVolume, true, 'reset clears the volume window')

let configured, revision = 0
let settings = { wakeWords: 'hi, Eva', wakeMinDbfs: -45 }
const local = new VoiceHost({ store: { state: {} }, settings: async () => settings, identity: async () => ({ persona: '', userProfile: '' }) })
const testMedia = { configureWake: async config => { configured = config; revision++ }, startWakeTest(id) { this.id = id }, stopWakeTest(id) { if (!id || id === this.id) this.id = null }, clearWakeTest(id) { this.stopWakeTest(id) }, wakeSnapshot() { return { wakeTest: { transcript: 'private test speech' } } } }
local.surface = { id: 'page', seenAt: Date.now() }
local.session.media = testMedia
local.session.update({ phase: 'active', attention: 'listening', micOff: false })
try {
  await assert.rejects(local.handle('voice/wake-test-start', { surfaceId: 'old', id: 'one' }), /当前语音/)
  await local.handle('voice/wake-test-start', { surfaceId: 'page', id: 'one' })
  assert.equal(local.state({ surfaceId: 'page' }).state.wakeTest.transcript, 'private test speech')
  assert.equal(local.state({ surfaceId: 'other' }).state.wakeTest, null, 'only the test owner sees speech diagnostics')
  assert.equal(configured.wakeMinDbfs, -45)
  assert.equal(local.state({}).state.wake.hint, 'hi, Eva')
  await local.refreshWake(); assert.equal(revision, 1, 'unchanged settings must not reset the decoder')
  settings = { ...settings, ruleGreeting: '自然地回应呼唤' }
  await local.refreshWake(); assert.equal(revision, 1, 'greeting edits cannot reset or disable local recognition')
  settings = { ...settings, wakeMinDbfs: -50 }
  await local.refreshWake(); assert.equal(revision, 2)
  assert.equal(configured.wakeMinDbfs, -50)
  local.wakeError = 'temporary settings read failure'
  await local.refreshWake(); assert.equal(local.wakeError, '', 'restoring the last working configuration clears transient errors')
  local.detach('page'); assert.equal(testMedia.id, null, 'losing the test page ends the test')
  local.surface = { id: 'page', seenAt: Date.now() }; local.session.update({ attention: 'conversation' })
  await assert.rejects(local.handle('voice/wake-test-start', { surfaceId: 'page', id: 'one' }), /聆听/)
} finally { local.session.media = null; local.session.update({ phase: 'idle' }); await local.close() }

const diagnosticEvents = [], fakeWorker = new EventEmitter()
fakeWorker.postMessage = () => {}
fakeWorker.terminate = async () => { fakeWorker.terminated = true }
const transcriber = new WakeTranscriber({ createWorker: () => fakeWorker, onEvent: event => diagnosticEvents.push(event) })
fakeWorker.emit('error', Error('fixture failure'))
fakeWorker.emit('message', { type: 'segment', text: 'late result' })
assert.equal(diagnosticEvents.length, 1)
assert.equal(diagnosticEvents[0].type, 'error')
assert.equal(fakeWorker.terminated, true, 'diagnostic failure releases only its own worker')

const missingDirectory = await mkdtemp(join(tmpdir(), 'dsh-missing-asr-'))
let missingTranscriber
try {
  const error = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('missing model timeout')), 5000)
    missingTranscriber = new WakeTranscriber({ directory: missingDirectory, onEvent: event => { if (event.type === 'error') { clearTimeout(timer); resolve(event) } } })
  })
  assert.match(error.message, /模型缺失或校验失败/)
  assert.equal(missingTranscriber.closed, true)
} finally { missingTranscriber?.close(); await rm(missingDirectory, { recursive: true, force: true }) }

const markup = renderToStaticMarkup(React.createElement(WakeTestDetails, { ui, test: { minDbfs: -30, transcription: { status: 'finished', segments: [{ id: 1, start: 1, end: 2, peakLevel: .01, status: 'finished', text: '<img src=x onerror=alert(1)>' }, { id: 2, start: 3, end: 4, status: 'finished', peakLevel: .01, text: '' }] }, detections: [{ seconds: 2, keyword: 'Hi Eva', inputLevel: .01, belowVolume: true }] } }))
assert.ok(markup.includes('&lt;img') && !markup.includes('<img'), 'recognized text is rendered as text, never HTML')
assert.match(markup, /听到的文字（ASR）/)
assert.match(markup, /检测到语音，但未转写出文字/)
assert.match(markup, /低于 -30 dBFS，未唤醒/)
const enrolledIdle = renderToStaticMarkup(React.createElement(WakeTestDetails, { ui, learned: true }))
assert.match(enrolledIdle, /文字仅供参考，不决定唤醒/)
assert.match(enrolledIdle, /发音匹配/)
assert.match(enrolledIdle, /等待说话/)
const enrolledResult = renderToStaticMarkup(React.createElement(WakeTestDetails, { ui, test: { learned: true, comparisons: [{ start: 1, phrase: 'Hi Eva', distances: [.1, .2, .3], matched: true }] } }))
assert.match(enrolledResult, /90%/)
assert.match(enrolledResult, /80%/)
assert.match(enrolledResult, /70%/)
console.log('Wake test checks passed: PCM integrity and decibel threshold, repeat hits with zero cloud wake/uplink, stop/timeout/mute/mode/close fences, settings application and page ownership')
