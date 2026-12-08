import assert from 'node:assert/strict'
import { NativeAudio } from '../packages/dsh-call/dsh/native-audio.js'

// Hardware acceptance only: consumes microphone samples locally, without recording or cloud upload.
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const until = async predicate => {
  const deadline = Date.now() + 8000
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('未检测到有效麦克风输入，请检查输入设备、系统静音和麦克风权限')
    await wait(40)
  }
}
const deviceId = process.argv[2] || ''
const errors = [], checks = []
const media = new NativeAudio({ deviceId, onFrame() {}, onLevel() {}, onOutput() {}, onError: error => errors.push(error) })
const signal = async name => {
  const after = Date.now()
  await until(() => media.lastSignalAt > after && media.capturedFrames >= 20)
  const input = media.diagnostics()
  assert.ok(input.captureChannels >= 1)
  assert.ok(input.hardwareSampleRate > 0 && input.captureSampleRate > 0)
  assert.equal(input.echoCancellation, input.audioPriority.mode !== 'idle')
  assert.ok(input.deviceId)
  assert.equal(media.inputWarning(), '')
  checks.push({ name, frames: input.capturedFrames, peakLevel: input.peakLevel, captureChannels: input.captureChannels })
}
try {
  await media.startCapture()
  media.uplink(true)
  await signal('start')
  const selected = media.diagnostics().deviceId
  if (deviceId) assert.equal(selected, deviceId, 'the hardware route matches the selected UID')
  await media.microphone(false, deviceId ? '' : selected)
  await signal('switch between default and exact device')
  await media.microphone(true)
  await wait(400)
  assert.equal(media.peakLevel, 0, 'muted samples cannot become valid microphone activity')
  assert.equal(media.inputWarning(), '')
  await media.microphone(true, deviceId)
  await wait(400)
  assert.equal(media.micOff, true, 'switching devices preserves microphone mute')
  assert.equal(media.peakLevel, 0)
  await media.microphone(false)
  await signal('unmute after switching')
  await assert.rejects(media.microphone(false, 'dsh-test-unavailable-input'), /所选麦克风不可用/)
  assert.equal(media.deviceId, deviceId, 'failed selection restores the previous preference')
  assert.equal(media.diagnostics().deviceId, selected)
  await signal('failed device selection rollback')
  for (let index = 0; index < 2; index++) {
    await media.resume()
    await signal('reconnect ' + (index + 1))
  }
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ test: 'native microphone input', microphone: media.microphoneName, checks }))
} finally {
  await media.close()
  assert.equal(media.diagnostics().context, 'closed')
  assert.ok(!media.child?.pid || media.child.exitCode !== null || media.child.signalCode !== null, 'hangup releases the capture process')
}
