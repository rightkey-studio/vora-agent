import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sherpa from 'sherpa-onnx-node'
import { WakeDetector } from '../packages/dsh-call/dsh/wake-detector.js'
import { NativeAudio } from '../packages/dsh-call/dsh/native-audio.js'
import { prepareWakeConfig } from '../packages/dsh-call/dsh/wake-keywords.js'
import { LOCAL_RUNTIME, KWS_MODEL } from '../packages/dsh-call/dsh/local-assets.js'

const execute = promisify(execFile), directory = await mkdtemp(join(tmpdir(), 'dsh-wake-check-'))
let native
try {
  const detector = new WakeDetector(join(LOCAL_RUNTIME, KWS_MODEL))
  const legacy = new WakeDetector(join(LOCAL_RUNTIME, KWS_MODEL), { keywords: 'h āi y ī w á #0.4 @嗨伊娃\nHH AY1 IY1 V AH0 #0.4 @Hi_Eva\nHH AY1 EY1 V AH0 #0.4 @Hi_Eva\nh āi IY1 V AH0 #0.4 @嗨Eva\nHH EY1 IY1 V AH0 #0.4 @Hey_Eva\nHH EY1 EY1 V AH0 #0.4 @Hey_Eva\n' })
  let sequence = 0, sampleIndex = 0
  const frames = function* (samples) {
    for (let offset = 0; offset < samples.length + 16000; offset += 320) {
      const frame = Buffer.alloc(640)
      for (let i = 0; i < 320; i++) frame.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((samples[offset + i] || 0) * 32767))), i * 2)
      yield frame
    }
  }
  const feed = (samples, target = detector) => {
    const hits = []
    for (const frame of frames(samples)) {
      const hit = target.accept(frame, sequence++)
      if (hit) hits.push({ ...hit, detectedSequence: sequence - 1 })
    }
    return hits
  }
  const standby = target => {
    target.reset()
    for (let i = 0; i < 50; i++) target.accept(Buffer.alloc(640), sequence++)
  }
  const synth = async (text, voice = 'Tingting') => {
    const path = join(directory, String(sampleIndex++) + '.wav')
    await execute('/usr/bin/say', ['-v', voice, '-o', path, '--file-format=WAVE', '--data-format=LEI16@16000', text])
    const wave = sherpa.readWave(path)
    assert.equal(wave.sampleRate, 16000)
    assert.ok(wave.samples.length > 3200 && wave.samples.some(value => Math.abs(value) > .001), 'system synthesis returned empty/silent audio; allow local speech synthesis outside the sandbox')
    return wave.samples
  }
  const positives = [
    ['伊万'], ['你好伊万'], ['伊万在吗'], ['嗨，伊万'], ['伊娃'], ['你好伊娃'], ['嗨，伊娃'],
    ['Eva', 'Samantha'], ['Hi Eva', 'Samantha'], ['Hello Eva', 'Samantha'], ['Hey Eva', 'Samantha'], ['Ivan', 'Samantha'], ['Hello Ivan', 'Samantha'],
  ]
  const results = []
  for (const [text, voice] of positives) {
    const samples = await synth(text, voice)
    standby(detector); standby(legacy)
    const hits = feed(samples), oldHits = feed(samples, legacy)
    results.push({ text, hits: hits.map(hit => hit.keyword), legacyHits: oldHits.map(hit => hit.keyword) })
    assert.ok(hits.length, 'missing wake: ' + text)
  }
  const negative = await synth('今天晚上吃什么，我们先看一会儿视频。你好小明。嘿，小爱同学。打开客厅的灯。')
  standby(detector); assert.equal(feed(negative).length, 0, 'unrelated speech must not wake this fixture')
  const englishNegative = await synth('Hello everyone. What is the weather today? Turn on the light. Hey Siri.', 'Samantha')
  standby(detector); assert.equal(feed(englishNegative).length, 0)
  const greeting = await synth('Hi Eva', 'Samantha')
  const phraseDetector = new WakeDetector(join(LOCAL_RUNTIME, KWS_MODEL), prepareWakeConfig({ wakeWords: 'hi, Eva' }))
  standby(phraseDetector)
  assert.ok(feed(greeting, phraseDetector).some(hit => hit.keyword === 'hi, Eva'), 'a configured greeting preserves its display label and is recognized after standby')
  const fullGreetings = new WakeDetector(join(LOCAL_RUNTIME, KWS_MODEL), prepareWakeConfig({ wakeWords: 'Hi, Eva\n嗨，Eva\n嗨，伊万\n嗨，伊娃' }))
  for (const [text, voice] of [['Hi Eva', 'Samantha'], ['嗨，伊万', 'Tingting'], ['嗨，伊娃', 'Tingting']]) {
    standby(fullGreetings)
    assert.ok(feed(await synth(text, voice), fullGreetings).length, 'configured full greetings need bilingual pronunciation variants: ' + text)
  }
  const positive = await synth('伊万，请告诉我一加一等于几。')
  detector.reset()
  const zero = Buffer.alloc(640), start = performance.now(), baseline = process.memoryUsage().rss
  for (let i = 0; i < 90000; i++) assert.equal(detector.accept(zero, sequence++), null)
  const boundary = sequence, afterStandby = feed(positive)
  assert.equal(afterStandby.length, 1, 'wake still works after 30 minutes of audio')
  assert.ok(afterStandby[0].startSequence >= boundary, 'silence resets cannot point the wake buffer into old background audio')
  assert.ok(afterStandby[0].detectedSequence - afterStandby[0].startSequence > 19, 'retain the full keyword, not just its last syllable')
  assert.ok(afterStandby[0].detectedSequence - afterStandby[0].startSequence <= 499, 'wake lookback is bounded')

  const custom = prepareWakeConfig({ wakeWords: '小明\nAlice' }), failures = [], wakes = []
  native = new NativeAudio({ wakeConfig: prepareWakeConfig(), onFrame() {}, onLevel() {}, onOutput() {}, onError: message => failures.push(message), onWake: hit => wakes.push(hit) })
  await native.startDetector(); native.standby(true)
  await native.configureWake(custom)
  await native.configureWake({ ...custom, wakeMinDbfs: -30 })
  assert.equal(native.wakeConfig.wakeMinDbfs, -30, 'volume-threshold changes reach the actual Worker')
  await native.configureWake(custom)
  const send = async samples => {
    const withStandby = new Float32Array(16000 + samples.length)
    withStandby.set(samples, 16000)
    for (const audio of frames(withStandby)) {
      native.receive({ type: 'frame', audio: audio.toString('base64'), sequence: sequence++, level: .1, time: Date.now() })
      await new Promise(resolve => setTimeout(resolve, 20))
    }
  }
  await send(await synth('伊万'))
  assert.equal(wakes.length, 0, 'custom settings replace the default detector')
  await native.configureWake({ ...custom, wakeMinDbfs: 0 })
  native.startWakeTest('volume-filter')
  await send(await synth('你好小明'))
  await send(await synth('你好小明'))
  assert.equal(native.wakeTest.hits, 0)
  assert.equal(native.wakeTest.belowVolumeHits, 2, 'a blocked candidate must leave the Worker listening for the next phrase')
  assert.ok(native.wakeTest.processedFrames > 0, 'test progress counts actual Worker consumption')
  assert.equal(wakes.length, 0)
  await native.configureWake(custom)
  assert.equal(native.wakeTest.status, 'finished', 'changing the volume gate ends the previous test')
  native.startWakeTest('worker-test')
  await send(await synth('你好小明'))
  await send(await synth('你好小明'))
  assert.equal(native.wakeTest.hits, 2, 'test mode rearms the actual Worker for repeat recognition')
  assert.equal(wakes.length, 0, 'test detections never invoke the cloud wake callback')
  native.stopWakeTest('worker-test')
  await send(await synth('你好小明'))
  assert.equal(wakes.length, 1, 'the actual Worker applies new keywords without closing capture')
  assert.equal(native.diagnostics().wakeDetections, 1)
  assert.ok(native.diagnostics().wakeProcessedFrames > 0)
  native.standby(true)
  const workingConfig = native.wakeConfig
  const invalid = { ...custom, keywords: 'invalid_token @bad\n' }
  await assert.rejects(native.configureWake(invalid), /不支持发音/)
  assert.equal(native.wakeConfig, workingConfig, 'a rejected configuration retains the actual working detector configuration')
  await native.microphone(true); await send(await synth('Hello Alice', 'Samantha')); assert.equal(wakes.length, 1)
  await native.microphone(false); await send(await synth('Hello Alice', 'Samantha')); assert.equal(wakes.length, 2, 'wake recovers after mic mute')
  native.standby(true)
  const closing = native.configureWake(prepareWakeConfig())
  const rejected = assert.rejects(closing, /音频已关闭/)
  await native.close(); await rejected
  assert.deepEqual(failures, [])
  console.log(JSON.stringify({ results, configuredGreeting: true, testModeRepeatHits: 2, simulatedStandbyMinutes: 30, processingSeconds: +((performance.now() - start) / 1000).toFixed(1), rssGrowthMiB: +((process.memoryUsage().rss - baseline) / 1048576).toFixed(1), negativeDetections: 0, workerHotUpdate: true, microphoneRecovery: true }, null, 2))
} finally { await native?.close(); await rm(directory, { recursive: true, force: true }) }
