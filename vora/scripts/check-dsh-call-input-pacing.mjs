import assert from 'node:assert/strict'
import { NativeAudio } from '../packages/dsh-call/dsh/native-audio.js'

const original = { setTimeout, clearTimeout, dateNow: Date.now, performanceNow: Object.getOwnPropertyDescriptor(performance, 'now') }
let now = 0, nextTimer = 0
const epoch = Date.now(), timers = new Map()
const sent = [], failures = []
let media
try {
  Date.now = () => epoch + now
  Object.defineProperty(performance, 'now', { configurable: true, value: () => now })
  globalThis.setTimeout = (fn, delay = 0) => {
    const id = ++nextTimer
    // An 8 ms busy event loop is ordinary scheduling jitter, not a capture outage.
    timers.set(id, { at: now + Math.max(0, delay) + 8, fn })
    return id
  }
  globalThis.clearTimeout = id => timers.delete(id)
  const advance = to => {
    for (;;) {
      const first = [...timers].sort((a, b) => a[1].at - b[1].at)[0]
      if (!first || first[1].at > to) break
      now = Math.max(now, first[1].at); timers.delete(first[0]); first[1].fn()
    }
    now = to
  }
  media = new NativeAudio({ onFrame: frame => sent.push({ at: now, sequence: Buffer.from(frame).readUInt32LE() }), onLevel() {}, onOutput() {}, onError: error => failures.push(error), onStandby: error => failures.push(error) })
  const capture = sequence => {
    const pcm = Buffer.alloc(640); pcm.writeUInt32LE(sequence)
    media.receive({ type: 'frame', time: Date.now(), sequence, level: 0, audio: pcm.toString('base64') })
  }
  media.uplink(true)
  for (let sequence = 0; sequence < 1500; sequence++) {
    advance(sequence * 20); capture(sequence)
  }
  advance(30000)
  const delays = sent.map(frame => frame.at - frame.sequence * 20)
  console.log(JSON.stringify({ simulatedSeconds: 30, sentFrames: sent.length, queuedSeconds: media.queue.length * .02, maxDelayMs: Math.max(...delays) }))
  assert.ok(Math.max(...delays) <= 40, 'timer lateness must not accumulate into seconds of end-of-speech delay')
  assert.equal(sent.length, 1500, 'quiet frames must reach the provider continuously and without loss')
  assert.deepEqual(sent.map(frame => frame.sequence), Array.from({ length: 1500 }, (_, i) => i))
  assert.deepEqual(failures, [])

  // An empty queue must forget its deadline, including after a long microphone gap.
  advance(90000); capture(1500); advance(90020)
  assert.equal(sent.at(-1).sequence, 1500)
  assert.equal(sent.at(-1).at, 90008)
  assert.equal(timers.size, 0)

  // Wake/connection pre-roll is intentional: retain every frame and its normal cadence.
  media.standby(false)
  const firstBuffered = sent.length
  for (let sequence = 1501; sequence < 1601; sequence++) {
    advance(90020 + (sequence - 1501) * 20); capture(sequence)
  }
  const connectedAt = now
  media.uplink(true); advance(connectedAt + 2020)
  const buffered = sent.slice(firstBuffered)
  assert.equal(buffered.length, 100)
  assert.equal(buffered[0].sequence, 1501)
  assert.ok(buffered.every((frame, i) => !i || frame.at - buffered[i - 1].at === 20), 'connection pre-roll must not burst or change the audio rate')

  // A suspended Host cannot dump stale queued speech into a new real-time input.
  const beforeStall = sent.length, beforeDropped = media.droppedFrames
  for (let sequence = 1601; sequence < 1607; sequence++) capture(sequence)
  now += 1000
  capture(1607)
  advance(now + 40)
  assert.deepEqual(sent.slice(beforeStall).map(frame => frame.sequence), [1607])
  assert.equal(media.droppedFrames - beforeDropped, 6)
  assert.equal(media.queue.length, 0)

  // Stopping or muting cancels a pending frame; resuming starts a fresh schedule.
  capture(1608); media.standby(true); advance(now + 40)
  assert.equal(sent.at(-1).sequence, 1607)
  media.standby(false); capture(1609); media.uplink(true)
  await media.microphone(true); advance(now + 40)
  assert.equal(sent.at(-1).sequence, 1607)
  await media.microphone(false); capture(1610); advance(now + 40)
  assert.equal(sent.at(-1).sequence, 1610)
  capture(1611); await media.close(); advance(now + 40)
  assert.equal(sent.at(-1).sequence, 1610)
  assert.equal(timers.size, 0)
} finally {
  media?.standby(true)
  globalThis.setTimeout = original.setTimeout; globalThis.clearTimeout = original.clearTimeout; Date.now = original.dateNow
  if (original.performanceNow) Object.defineProperty(performance, 'now', original.performanceNow)
  else delete performance.now
}
console.log('Native audio input pacing passed: jitter, silence, pre-roll, stalls, frame ordering, standby, mute, resume and close')
