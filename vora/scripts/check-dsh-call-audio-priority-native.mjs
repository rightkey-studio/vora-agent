import assert from 'node:assert/strict'
import { NativeAudio, checkLocalAudio } from '../packages/dsh-call/dsh/native-audio.js'

// Hardware-only: synthetic playback and local input consumption, with no cloud connection.
// An optional directory selects a separately compiled audio-bridge without replacing the installed runtime.
const directory = process.argv[2]
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const until = async (predicate, label, timeout = 8000) => {
  const deadline = Date.now() + timeout
  while (!predicate()) {
    if (Date.now() > deadline) throw Error('native audio priority timeout: ' + label)
    await wait(25)
  }
}
const pcm = seconds => {
  const data = Buffer.alloc(Math.round(seconds * 24000) * 4)
  for (let index = 0; index < data.length / 4; index++) data.writeFloatLE(.03 * Math.sin(index * 2 * Math.PI * 440 / 24000), index * 4)
  return data.toString('base64')
}
const errors = [], checks = [], events = []
const media = new NativeAudio({ ...(directory ? { directory } : {}), onFrame() {}, onLevel() {}, onOutput() {}, onError: error => errors.push(error) })
const receive = media.receive.bind(media)
media.receive = event => { if (['audio-priority', 'played', 'ready', 'capture-configured', 'device-changed'].includes(event.type)) events.push({at:Date.now(),...event}); receive(event) }
const expectPriority = async (mode, name) => {
  await until(() => media.audioPriority.mode === mode && media.audioPriority.applied, name)
  const state = media.diagnostics()
  assert.equal(state.echoCancellation, mode !== 'idle', 'standby releases voice processing; conversation and playback restore it')
  assert.equal(state.audioPriority.voiceProcessing, mode !== 'idle')
  assert.equal(state.audioPriority.advanced, mode === 'listening')
  assert.equal(state.audioPriority.duckingLevel, mode === 'idle' ? 0 : 30)
  checks.push(name)
}

try {
  if (!directory) await checkLocalAudio()
  await media.startCapture()
  media.uplink(true)
  await expectPriority('idle', 'initial capture has no voice-processing ducking')
  media.setAudioPriority('listening')
  await expectPriority('listening', 'speech-driven advanced ducking')
  const captureBefore = media.capturedFrames
  await until(() => media.capturedFrames > captureBefore + 10, 'capture survives priority update')
  await media.microphone(true)
  await expectPriority('idle', 'microphone mute releases listening priority')
  await media.microphone(false)
  await expectPriority('listening', 'unmute restores requested listening policy')
  media.setAudioPriority('idle')
  await expectPriority('idle', 'quiet attention releases voice-processing ducking')
  media.play(pcm(.4)); media.play(pcm(.4))
  await expectPriority('speaking', 'local playback overrides idle before completion')
  assert.ok(media.sources.size > 0)
  await until(() => !media.sources.size, 'actual playback drains')
  await expectPriority('idle', 'actual playback completion releases priority')
  assert.ok(events.findIndex(event => event.type === 'audio-priority' && event.priority.mode === 'speaking') < events.findIndex(event => event.type === 'played'), 'ducking precedes the first completed audio buffer')
  media.play(pcm(1.5))
  await expectPriority('speaking', 'second playback acquires priority')
  media.mute(true)
  await until(() => media.audioPriority.mode === 'idle', 'output mute lowers playback priority')
  assert.equal(media.audioPriority.applied, false, 'a muted queue preserves playback but cannot claim full ducking release before it drains')
  media.mute(false)
  await expectPriority('speaking', 'unmute reacquires priority while audio remains queued')
  media.clear()
  await expectPriority('idle', 'clear releases playback priority')
  media.play(pcm(1))
  await expectPriority('speaking', 'new playback survives canceled old callbacks')
  await wait(150)
  assert.equal(media.audioPriority.mode, 'speaking')
  media.setAudioPriority('listening')
  await until(() => !media.sources.size, 'playback before listening resume')
  await expectPriority('listening', 'playback completion restores requested listening')
  await media.resume()
  await expectPriority('listening', 'device restart preserves requested priority')
  await media.microphone(true)
  await media.resume()
  await expectPriority('idle', 'muted restart cannot acquire listening priority')
  await media.microphone(false)
  await expectPriority('listening', 'restarted input can restore listening')
  const previousDevice = media.deviceId
  await assert.rejects(media.microphone(false, 'dsh-test-unavailable-input'), /所选麦克风不可用/)
  assert.equal(media.deviceId, previousDevice)
  await expectPriority('listening', 'failed device selection restores policy on the previous device')
  media.setAudioPriority('speaking')
  await expectPriority('idle', 'cloud speaking intent alone cannot keep other audio ducked')
  const beforeIdle = media.capturedFrames
  await until(() => media.capturedFrames > beforeIdle + 100, 'raw standby keeps consuming microphone frames')
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ test: 'native audio priority', checks, externalLoudnessMeasured: false }))
} catch (error) {
  console.error(JSON.stringify({ nativeEvents: events.slice(-16), input: media.diagnostics(), pending: media.sources.size, errors }))
  throw error
} finally {
  await media.close()
  assert.equal(media.diagnostics().audioPriority.mode, 'idle')
  assert.ok(!media.child?.pid || media.child.exitCode !== null || media.child.signalCode !== null, 'closing releases the voice-processing engine')
}
