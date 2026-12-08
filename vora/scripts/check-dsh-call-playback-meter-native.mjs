import assert from 'node:assert/strict'
import { NativeAudio, checkLocalAudio } from '../packages/dsh-call/dsh/native-audio.js'

// Explicit device integration check: plays synthetic tones, never sends microphone audio.
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const until = async (predicate, timeout = 6000) => {
  const deadline = Date.now() + timeout
  while (!predicate()) { if (Date.now() > deadline) throw new Error('native playback meter timed out'); await wait(25) }
}
const pcm = (seconds, amplitude) => {
  const buffer = Buffer.alloc(Math.round(seconds * 24000) * 4)
  for (let i = 0; i < buffer.length / 4; i++) buffer.writeFloatLE(amplitude * Math.sin(i * 2 * Math.PI * 440 / 24000), i * 4)
  return buffer.toString('base64')
}
const meters = [], legacy = [], errors = []
const media = new NativeAudio({ onFrame() {}, onLevel() {}, onOutput: level => legacy.push(level), onError: error => errors.push(error) })
const receive = media.receive.bind(media)
media.receive = event => {
  if (event.type === 'playback-meter') meters.push({ level: event.level, time: event.time, epoch: event.epoch, queued: media.sources.size })
  receive(event)
}
try {
  await checkLocalAudio()
  await media.startCapture()
  await media.microphone(true)
  assert.equal(media.playbackSnapshot().playbackMeterSupported, true, 'the installed native bridge advertises output telemetry')
  await wait(200)
  meters.length = 0
  for (const [chunks, amplitude] of [[8, .2], [8, 0], [8, .2], [4, 0]]) {
    for (let i = 0; i < chunks; i++) media.play(pcm(.1, amplitude))
  }
  assert.equal(legacy.at(-1), 0, 'all audio is queued immediately and legacy RMS already reflects the silent tail')
  await until(() => !media.sources.size)
  const firstSound = meters.findIndex(row => row.queued > 0 && row.level > .05)
  const silence = meters.findIndex((row, index) => index > firstSound && row.queued > 0 && row.level < .005)
  const secondSound = meters.findIndex((row, index) => index > silence && row.queued > 0 && row.level > .05)
  assert.ok(firstSound >= 0 && silence > firstSound && secondSound > silence, 'mixer telemetry follows tone, internal silence and resumed tone after the entire stream has been queued')
  assert.equal(media.playbackSnapshot().playbackLevel, 0, 'played completion closes the visual meter')
  const waveformSamples = meters.length
  media.play(pcm(3, .2))
  await until(() => media.playbackSnapshot().playbackLevel > .05)
  media.mute(true)
  assert.equal(media.playbackSnapshot().playbackLevel, 0)
  await wait(800)
  assert.ok(meters.slice(-2).every(row => row.epoch === media.playbackEpoch && row.time > 0 && row.level < .005), 'the real mixer output becomes silent after player volume is muted')
  media.mute(false)
  await until(() => media.playbackSnapshot().playbackLevel > .05)
  media.clear()
  assert.equal(media.playbackSnapshot().playbackLevel, 0)
  await wait(800)
  assert.ok(meters.slice(-2).every(row => row.epoch === media.playbackEpoch && row.time > 0 && row.level < .005), 'clearing scheduled playback leaves actual mixer output silent')
  assert.equal(errors.length, 0)
  assert.ok(media.capturedFrames > 0, 'the original native input pipeline continues to produce frames')
  console.log(JSON.stringify({ test: 'native output meter', waveformSamples, observedToneSilenceTone: true, peakRms: Math.max(...meters.map(row => row.level)), mutedOutputSilent: true, clearedOutputSilent: true, captureContinued: true }))
} finally {
  await media.close()
  assert.equal(media.playbackSnapshot().playbackLevel, 0)
}
