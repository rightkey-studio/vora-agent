import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mock } from 'node:test'
import { mkdtemp, readFile, rm, realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import sherpa from 'sherpa-onnx-node'
import { WakeCalibration } from '../packages/dsh-call/dsh/wake-calibration.js'
import { calibrationMatches, ENROLLMENT_MODEL, enrolledEntry } from '../packages/dsh-call/dsh/wake-calibration-config.js'
import { prepareWakeConfig } from '../packages/dsh-call/dsh/wake-keywords.js'
import { NativeAudio } from '../packages/dsh-call/dsh/native-audio.js'
import { VoiceHost } from '../packages/dsh-call/dsh/voice-host.js'
import { CallStore } from '../packages/dsh-call/dsh/store.js'
import { WakeCalibrationPanel } from '../packages/dsh-call/dsh/wake-calibration-view.js'
import { WakePanel, WAKE_SETTINGS_CSS } from '../packages/dsh-call/dsh/wake-settings.js'
// Stand-in for the kit Super DSH passes to dsh-plugins.panel.
const ui = { Button: ({ variant, size, ...props }) => React.createElement('button', { type: 'button', ...props }), Help: ({ text }) => text ? React.createElement('span', { className: 'help' }, text) : null, Section: ({ title, help, actions, children }) => React.createElement('section', { 'aria-label': title }, React.createElement('h4', null, title), help && React.createElement('span', { className: 'help' }, help), actions, children), Row: ({ label, help, value, children }) => React.createElement('div', { className: 'row' }, React.createElement('span', null, label), help && React.createElement('span', { className: 'help' }, help), value, children) }
import { WakeExampleDetector } from '../packages/dsh-call/dsh/wake-example-detector.js'
import { encodeExample } from '../packages/dsh-call/dsh/wake-example.js'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { JSDOM } from 'jsdom'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const until = async (predicate, message) => { const end = Date.now() + 60000; while (!predicate()) { if (Date.now() > end) throw Error(message); await wait(10) } }
const config = prepareWakeConfig({ wakeWords: 'Hi Eva', wakeMinDbfs: -60 })
const frames = axis => Array.from({ length: 12 }, () => Float32Array.from({ length: 320 }, (_, i) => i === axis ? 1 : 0))
const examples = [0, 1, 2].map(axis => encodeExample(frames(axis)))
const profile = { version: 3, model: ENROLLMENT_MODEL, deviceId: 'fixture', entries: [enrolledEntry(['太一吧。', '嗨一娃', '太一吧。'], examples)], createdAt: 1 }
assert.deepEqual(profile.entries[0].transcripts, ['太一吧。', '嗨一娃', '太一吧。'])
assert.equal(profile.entries[0].examples.length, 3)
assert.equal(calibrationMatches(profile, 'fixture'), true)
for (const altered of [{ ...profile, model: 'old' }, { ...profile, version: 2 }, { ...profile, entries: {} }, { ...profile, entries: [null] }, { ...profile, entries: [{ ...profile.entries[0], examples: examples.slice(0, 2) }] }]) assert.equal(calibrationMatches(altered, 'fixture'), false)
assert.equal(calibrationMatches(profile, 'other-mic'), false)
assert.equal(enrolledEntry(['', '', ''], examples).phrase, '叫法 1', 'failed ASR cannot block enrollment')

let axis = 0
const speech = { reset() {}, accept() {}, segments: () => [{ start: 0, samples: new Float32Array(16000).fill(.1) }], transcribe() { throw Error('ASR must never gate wake') } }
const acoustics = { extract: async () => frames(axis) }
const learned = new WakeExampleDetector(speech, acoustics, { ...config, calibration: profile })
for (axis = 0; axis < 3; axis++) assert.equal((await learned.accept(Buffer.alloc(640), 0))[0].keyword, '太一吧。', 'every recorded acoustic example can wake')
axis = 3
assert.equal((await learned.accept(Buffer.alloc(640), 0))[0].keyword, undefined, 'unrelated sound must fail regardless of the display label')
axis = 0
assert.equal((await new WakeExampleDetector(speech, acoustics, { ...config, wakeMinDbfs: 0, calibration: profile }).accept(Buffer.alloc(640), 0))[0].belowVolume, true)

const fakeProcess = () => { const child = new EventEmitter(); child.messages = []; child.send = message => child.messages.push(message); child.kill = () => { child.killed = true }; return child }
const worker = fakeProcess()
let ends = 0
const calibration = new WakeCalibration({ id: 'unit', config, deviceId: 'fixture', onEnd: () => { ends++ }, createProcess: () => worker })
worker.emit('message', { type: 'state', state: { phase: 'recording' } })
calibration.push(Buffer.alloc(640), 1); calibration.push(Buffer.alloc(640), 3)
assert.equal(calibration.closed, true); assert.equal(ends, 1)
worker.emit('message', { type: 'profile', entries: profile.entries, step: 3, samples: [] })
assert.equal(calibration.profile, null, 'late output cannot resurrect cancelled enrollment')
mock.timers.enable({ apis: ['setTimeout'] })
const timeout = new WakeCalibration({ id: 'timeout', config, deviceId: 'fixture', createProcess: fakeProcess })
mock.timers.tick(30000); assert.equal(timeout.closed, true); mock.timers.reset()

const directory = await realpath(await mkdtemp(join(tmpdir(), 'wake-calibration-check-')))
const store = await new CallStore(join(directory, 'state.json')).load()
const local = new VoiceHost({ store, settings: async () => ({ wakeWords: 'Hi Eva', wakeMinDbfs: -60 }), identity: async () => ({ persona: '', userProfile: '' }) })
local.surface = { id: 'page', seenAt: Date.now() }
let wakes = 0, uplink = 0
const audio = new NativeAudio({ wakeConfig: config, onWake() { wakes++ }, onFrame() { uplink++ }, onLevel() {}, onOutput() {}, onError: message => { throw Error(message) }, createCalibration: options => {
  const child = fakeProcess(), instance = new WakeCalibration({ ...options, createProcess: () => child }); instance.fake = child; return instance
} })
audio.worker = { send(message) { if (message.type === 'configure') queueMicrotask(() => audio.wakeRequests.get(message.requestId)?.resolve()) }, async terminate() {} }
audio.workerReady = true; audio.actualDeviceId = 'fixture'; audio.standby(true)
local.session.media = audio; local.session.update({ phase: 'active', attention: 'listening', micOff: false })
const payload = { surfaceId: 'page', id: 'unit' }
try {
  await assert.rejects(local.handle('voice/wake-calibration-start', { ...payload, surfaceId: 'other' }), /当前语音/)
  await local.handle('voice/wake-calibration-start', payload)
  const pending = audio.calibration
  pending.fake.emit('message', { type: 'state', state: { phase: 'ready', step: 0 } })
  await assert.rejects(local.handle('voice/wake-calibration-record', { ...payload, step: 1 }), /步骤/)
  await local.handle('voice/wake-calibration-record', { ...payload, step: 0 })
  await assert.rejects(local.handle('voice/wake-calibration-record', { ...payload, step: 0 }), /步骤/)
  assert.equal(local.state({ surfaceId: 'other' }).state.wakeCalibration, null)
  assert.equal(local.state(payload).state.wakeCalibration.phase, 'recording')
  assert.throws(() => audio.startWakeTest('overlap'), /完成或退出校准/)
  audio.detectedWake({ revision: audio.wakeRevision, keyword: 'Hi Eva' }); assert.equal(wakes, 0)
  await audio.microphone(true); assert.equal(pending.closed, true); assert.equal(pending.profile, null)
  await audio.microphone(false)
  audio.cancelCalibration()
  await local.handle('voice/wake-calibration-start', payload)
  const enrollment = audio.calibration, update = store.update.bind(store)
  store.update = async () => { throw Error('disk full') }
  enrollment.fake.emit('message', { type: 'profile', entries: profile.entries, step: 3, samples: [] })
  await until(() => enrollment.state.phase === 'save-error', 'failed save was not reported')
  assert.match(enrollment.state.error, /disk full/)
  assert.equal(audio.wakeConfig.calibrationApplied, false); assert.equal(store.state.wakeCalibration, undefined)
  assert.equal(enrollment.closed, false)
  store.update = update
  await local.handle('voice/wake-calibration-retry', payload)
  assert.equal(enrollment.state.savedCount, 1)
  assert.equal(audio.wakeConfig.calibrationApplied, true)
  assert.equal(local.state(payload).state.wake.hint, '太一吧。')
  const disk = JSON.parse(await readFile(store.file, 'utf8'))
  assert.deepEqual(Object.keys(disk.wakeCalibration).sort(), ['createdAt', 'deviceId', 'entries', 'model', 'version'])
  assert.equal(JSON.stringify(disk).includes('samples'), false)
  await local.handle('voice/wake-calibration-cancel', payload)
  assert.equal(audio.calibration, null)
  assert.equal(audio.wakeConfig.calibrationApplied, true, 'ending after the first three keeps the saved call')
  await local.refreshWake()
  const stableRevision = audio.wakeRevision
  await audio.configureWake(audio.baseWakeConfig)
  assert.equal(audio.wakeRevision, stableRevision, 'unchanged refresh cannot interrupt an utterance')
  audio.actualDeviceId = 'other-mic'; await audio.configureWake(audio.baseWakeConfig)
  assert.equal(audio.wakeConfig.calibrationApplied, false)
  audio.actualDeviceId = 'fixture'; await audio.configureWake(audio.baseWakeConfig)
  assert.equal(audio.wakeConfig.calibrationApplied, true)
  await local.handle('voice/wake-calibration-reset', payload)
  assert.equal(audio.wakeConfig.calibrationApplied, false); assert.equal(store.state.wakeCalibration, undefined)
  assert.equal(local.state(payload).state.wake.hint, 'Hi Eva')
  await local.handle('voice/wake-calibration-start', payload)
  const cancelled = audio.calibration
  const acknowledge = audio.worker.send
  let pendingConfiguration
  audio.worker.send = message => { if (message.type === 'configure') pendingConfiguration = message.requestId }
  cancelled.fake.emit('message', { type: 'profile', entries: profile.entries, step: 3, samples: [] })
  await until(() => pendingConfiguration, 'configuration acknowledgement was not requested')
  local.detach('page'); assert.equal(audio.calibration, null)
  audio.worker.send = acknowledge
  audio.wakeRequests.get(pendingConfiguration).resolve()
  await until(() => !local.calibrationSaving, 'cancelled save did not settle')
  assert.equal(store.state.wakeCalibration, undefined, 'ownership loss before decoder acknowledgement prevents persistence')
  assert.equal(audio.wakeConfig.calibrationApplied, false, 'cancelled configuration rolls back')
  cancelled.fake.emit('message', { type: 'profile', entries: profile.entries, step: 3, samples: [] })
  assert.equal(store.state.wakeCalibration, undefined)
  const markup = renderToStaticMarkup(React.createElement(WakeCalibrationPanel, { ui, client: { snapshot: () => ({}), rpc: async () => {} }, state: { wakeCalibration: { phase: 'complete', step: 9, savedCount: 3, samples: [{ group: 0, take: 1, text: '<img onerror=x>' }] } }, ready: true }))
  assert.ok(!markup.includes('<img')); assert.match(markup, /三个叫法已自动保存/); assert.doesNotMatch(markup, /应用校准/)
  assert.equal(wakes, 0); assert.equal(uplink, 0)
} finally { local.session.media = null; local.session.update({ phase: 'idle' }); await local.close(); await audio.close(); await rm(directory, { recursive: true, force: true }) }
console.log('Enrollment checks passed: three acoustic examples override text, ASR-independent matching, owner/step fences, timeout, automatic save, disk failure rollback/retry, partial completion, device binding, privacy, hint/reset')

const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost:3080/', pretendToBeVisual: true })
for (const key of ['window', 'document', 'HTMLElement', 'Event', 'MouseEvent']) globalThis[key] = dom.window[key]
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { act } = React, uiRoot = createRoot(document.getElementById('root')), requests = []
let uiState = { wake: { names: ['Hi Eva'] } }, startId
const client = { surfaceId: 'page', snapshot: () => uiState, async rpc(endpoint, payload) { requests.push({ endpoint, payload }) }, async command(endpoint, payload) { requests.push({ endpoint, payload }); if (endpoint.endsWith('-cancel')) uiState = { ...uiState, wakeCalibration: null, wakeCalibrated: true } } }
const render = async () => act(async () => uiRoot.render(React.createElement(WakeCalibrationPanel, { ui, client, state: uiState, ready: true, start: async id => { startId = id } })))
const click = async text => {
  const button = [...document.querySelectorAll('button')].find(node => node.textContent === text)
  assert.ok(button && !button.disabled, `button is available: ${text}`)
  await act(async () => button.click())
}
try {
  await render(); await click('开始录入')
  assert.equal(document.querySelectorAll('input').length, 0, 'enrollment never asks for a textual target')
  assert.doesNotMatch(document.body.textContent, /Hi Eva/)
  await click('开始录入'); assert.ok(startId)
  for (let step = 0; step < 9; step++) {
    uiState = { ...uiState, wakeCalibration: { id: startId, step, phase: 'ready', savedCount: Math.floor(step / 3), samples: [], error: step === 2 ? '请重录' : '' } }
    await render()
    assert.match(document.activeElement.textContent, /叫法/)
    assert.ok(document.activeElement.matches('.dsh-calibration-phrase'))
    assert.match(WAKE_SETTINGS_CSS, /\.dsh-calibration-phrase:focus-visible\{outline:none\}/, 'the step phrase receives focus but never draws a ring')
    await click(step === 2 ? '重录这一遍' : `开始第 ${step % 3 + 1} 遍`)
    assert.equal(requests.at(-1).payload.step, step)
    uiState = { ...uiState, wakeCalibration: { ...uiState.wakeCalibration, phase: 'recording', progress: .5 } }
    await render(); assert.ok(document.querySelector('progress'))
    assert.equal([...document.querySelectorAll('button')].some(node => node.textContent.startsWith('开始第')), false)
  }
  uiState = { ...uiState, wakeCalibration: { ...uiState.wakeCalibration, step: 9, savedCount: 3, phase: 'complete' } }
  await render(); assert.match(document.body.textContent, /三个叫法已自动保存/)
  await click('完成'); await render(); await click('重新录入'); await click('开始录入')
  await act(async () => uiRoot.unmount())
  assert.equal(requests.at(-1).endpoint, 'voice/wake-calibration-cancel')
  assert.equal(requests.at(-1).payload.id, startId)
  // The panel lives in the dsh-call card: the card owns saving, and a test always measures saved settings.
  const listening = { phase: 'active', attention: 'listening', wakeReady: true, micOff: false, wake: { hint: '伊万' } }
  const panelClient = { surfaceId: 'page', surfaceOwned: true, subscribe: () => () => {}, snapshot: () => listening, rpc: async () => {}, async command(endpoint, payload) { requests.push({ endpoint, payload }) } }
  const saves = []
  let saveFails = true
  const save = async () => { saves.push(Date.now()); if (saveFails) throw Error('revision conflict') }
  const panelRoot = createRoot(document.body.appendChild(document.createElement('div')))
  const renderPanel = (draft, dirty) => act(async () => panelRoot.render(React.createElement(WakePanel, { client: panelClient, draft, dirty, save, ui })))
  await renderPanel({ wakeWords: 'Eva\n伊娃' }, true)
  assert.match(document.body.textContent, /当前叫法[^“]*“伊万”。“Eva”/, 'the hint follows the unsaved draft')
  const before = requests.length
  await click('保存并测试')
  assert.equal(saves.length, 1); assert.equal(requests.length, before, 'a failed save never starts a test against stale settings')
  saveFails = false
  await click('保存并测试')
  assert.equal(saves.length, 2); assert.equal(requests.at(-1).endpoint, 'voice/wake-test-start')
  await renderPanel({ wakeWords: '' }, false)
  await click('开始测试')
  assert.equal(saves.length, 2, 'a clean form tests without saving')
  await act(async () => panelRoot.unmount())
} finally { dom.window.close() }
console.log('Enrollment UI checks passed: zero text inputs, nine ordered captures, retry, progress, focus, automatic save, unmount cancellation and save-before-test from the Super DSH card')

if (process.argv.includes('--real')) {
  const run = promisify(execFile), root = await realpath(await mkdtemp(join(tmpdir(), 'wake-enrollment-model-')))
  let media, local, sequence = 0, normalWakes = 0, uplink = 0
  try {
    const synth = async (text, rate = 180) => {
      const file = join(root, 'speech.wav')
      await run('/usr/bin/say', ['-v', 'Tingting', '-r', String(rate), '-o', file, '--file-format=WAVE', '--data-format=LEI16@16000', text])
      const samples = sherpa.readWave(file).samples
      assert.ok(samples.some(value => Math.abs(value) > .001), 'speech synthesis produced silence; run with local speech access')
      return samples
    }
    const phrases = ['嗨伊娃', '伊娃', '你好小猫']
    const takes = []
    for (const phrase of phrases) for (const rate of [160, 180, 200]) takes.push(await synth(phrase, rate))
    const holdout = []
    for (const phrase of phrases) holdout.push(await synth(phrase, 170))
    const negatives = []
    for (const phrase of ['今天天气很好', '打开客厅的灯', '你好小明', '我说的是你好小猫', '帮我查一下明天的天气']) negatives.push(await synth(phrase))
    const store = await new CallStore(join(root, 'state.json')).load()
    // An impossible volume requirement and unrelated preset must not block enrollment.
    const base = prepareWakeConfig({ wakeWords: 'Hello Eva', wakeMinDbfs: 0 })
    local = new VoiceHost({ store, settings: async () => ({ wakeWords: 'Hello Eva', wakeMinDbfs: media?.baseWakeConfig.wakeMinDbfs ?? 0 }), identity: async () => ({ persona: '', userProfile: '' }) })
    local.surface = { id: 'page', seenAt: Date.now() }
    media = new NativeAudio({ wakeConfig: base, onWake() { normalWakes++ }, onFrame() { uplink++ }, onLevel() {}, onOutput() {}, onError: message => { throw Error(message) } })
    await media.startDetector(); media.actualDeviceId = 'fixture'; media.standby(true)
    local.session.media = media; local.session.update({ phase: 'active', attention: 'listening', micOff: false })
    await local.handle('voice/wake-calibration-start', { surfaceId: 'page', id: 'real' })
    const session = media.calibration
    const feed = async (samples, { realtime = false, gain = 1, padding = 16000 } = {}) => {
      const audio = new Float32Array(samples.length + padding + 4000); audio.set(samples, 4000)
      for (let offset = 0; offset < audio.length; offset += 320) {
        const pcm = Buffer.alloc(640); let energy = 0
        for (let i = 0; i < 320; i++) { const value = (audio[offset + i] || 0) * gain; energy += value ** 2; pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(value * 32768))), i * 2) }
        local.surface.seenAt = Date.now()
        media.receive({ type: 'frame', audio: pcm.toString('base64'), sequence: sequence++, time: Date.now(), level: Math.sqrt(energy / 320) })
        await wait(realtime ? 20 : 1)
      }
    }
    await until(() => session.state.phase === 'ready' || session.closed, 'engine load timeout')
    assert.equal(session.closed, false, session.state.error)
    session.record(0); await feed(new Float32Array(112000), { padding: 0 })
    await until(() => session.state.phase === 'ready' || session.closed, 'silent take timeout')
    assert.match(session.state.error, /没有检测到/); assert.equal(session.state.step, 0)
    for (let step = 0; step < 9; step++) {
      session.record(step)
      await feed(takes[step])
      await until(() => session.state.phase === 'ready' || session.closed || session.state.phase === 'save-error', 'take or save timeout')
      assert.equal(session.state.error, '')
      assert.equal(session.state.step, step + 1)
      if ((step + 1) % 3 === 0) {
        assert.equal(store.state.wakeCalibration.entries.length, (step + 1) / 3, 'every group is persisted automatically')
        assert.equal(session.state.savedCount, (step + 1) / 3)
      }
    }
    assert.equal(session.state.phase, 'complete')
    assert.equal(session.released, true)
    assert.equal(normalWakes, 0); assert.equal(uplink, 0)
    assert.equal(calibrationMatches(session.profile, 'fixture'), true)
    assert.equal(media.publicWake().hint, session.profile.entries[0].phrase)
    const saved = new CallStore(join(root, 'state.json')); await saved.load()
    assert.deepEqual(saved.state.wakeCalibration, session.profile)
    media.cancelCalibration()
    await media.configureWake({ ...media.baseWakeConfig, wakeMinDbfs: -60 })
    // Separate synthesis at a held-out rate; actual Worker -> NativeAudio, repeated resume.
    for (let cycle = 0; cycle < 6; cycle++) {
      media.standby(true)
      await feed(holdout[cycle % 3], { realtime: true })
      await until(() => normalWakes === cycle + 1, `held-out phrase failed at cycle ${cycle + 1}: ${phrases[cycle % 3]}`)
    }
    media.standby(true)
    for (const sample of negatives) await feed(sample, { realtime: true })
    await until(() => media.workerPending === 0, 'negative speech drain timeout')
    assert.equal(normalWakes, 6, 'ordinary speech and an enrolled phrase inside a longer sentence must not wake')
    await media.configureWake({ ...media.baseWakeConfig, wakeMinDbfs: 0 })
    await feed(holdout[0], { realtime: true })
    await until(() => media.workerPending === 0, 'volume gate drain timeout')
    assert.equal(normalWakes, 6)
    assert.equal(uplink, 0)
    await media.configureWake({ ...media.baseWakeConfig, wakeMinDbfs: -60 })
    media.startWakeTest('learned-test')
    for (const sample of holdout.slice(0, 2)) await feed(sample, { realtime: true })
    await until(() => media.wakeTest.hits === 2, 'learned test mode did not register two independent hits')
    assert.equal(normalWakes, 6, 'test detection never becomes a normal wake')
    await until(() => media.wakeTest.transcription.segments.filter(item => item.status === 'finished').length === 2, 'independent transcription did not finish')
    assert.equal(media.wakeTest.comparisons.length, 2)
    const [first, second] = media.wakeTest.transcription.segments
    assert.ok(second.start > first.end, 'diagnostic timestamps continue across test wake resets')
    assert.equal(media.wakeTest.learned, true)
    media.clearWakeTest('learned-test')
    console.log(JSON.stringify({ model: ENROLLMENT_MODEL, recorded: session.state.samples.map(sample => sample.text), saved: saved.state.wakeCalibration.entries.map(entry => ({ phrase: entry.phrase, examples: entry.examples.length })), heldOutWakeCycles: normalWakes, negativeUtterances: negatives.length, volumeGate: true, uplink }, null, 2))
  } finally { if (local) { local.session.media = null; local.session.update({ phase: 'idle' }); await local.close() } await media?.close(); await rm(root, { recursive: true, force: true }) }
}
