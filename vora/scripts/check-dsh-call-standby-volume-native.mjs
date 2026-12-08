import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NativeAudio, checkLocalAudio } from '../packages/dsh-call/dsh/native-audio.js'

// Manual acoustic check: an unchanged raw recorder measures an independent
// afplay source. No microphone samples are saved or sent to a service.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const until = async predicate => { for (let i = 0; i < 400; i++) { if (predicate()) return; await wait(25) } throw Error('audio transition timeout') }
await checkLocalAudio()
const directory = await mkdtemp(join(tmpdir(), 'eva-volume-check-'))
const errors = [], levels = []
let measuring = false
const options = { onFrame() {}, onLevel() {}, onOutput() {}, onError: error => errors.push(error) }
const recorder = new NativeAudio({ ...options, deviceId: 'BuiltInMicrophoneDevice', onFrame(frame) {
  if (!measuring) return
  const samples = new Int16Array(frame)
  let re = 0, im = 0
  for (let i = 0; i < samples.length; i++) { const phase = 2 * Math.PI * 880 * i / 16000; re += samples[i] * Math.cos(phase); im += samples[i] * Math.sin(phase) }
  levels.push(Math.hypot(re, im) * 2 / samples.length / 32768)
} })
const media = new NativeAudio(options)
const systemVolume = () => execFileSync('/usr/bin/osascript', ['-e', 'get volume settings'], { encoding: 'utf8' }).trim()
const measure = async name => {
  await wait(1200); levels.length = 0; measuring = true; await wait(1600); measuring = false
  assert.ok(levels.length > 40, 'continuous recorder frames')
  const sorted = [...levels].sort((a, b) => a - b)
  const amplitude = sorted[Math.floor(sorted.length / 2)]
  assert.equal(recorder.echoCancellation, false)
  return { name, amplitude, frames: levels.length }
}
let player
try {
  const before = systemVolume()
  const rate = 48000, samples = rate * 45, wav = Buffer.alloc(44 + samples * 2)
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34)
  wav.write('data', 36); wav.writeUInt32LE(samples * 2, 40)
  for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(32767 * .08 * Math.sin(2 * Math.PI * 880 * i / rate)), 44 + i * 2)
  const path = join(directory, 'reference.wav'); await writeFile(path, wav)
  await recorder.startCapture(); recorder.uplink(true)
  player = spawn('/usr/bin/afplay', [path], { stdio: 'ignore' })
  await wait(3000)
  const results = [await measure('baseline')]
  await media.startCapture(); results.push(await measure('standby'))
  media.play(Buffer.alloc(8 * 24000 * 4).toString('base64'))
  await until(() => media.audioPriority.mode === 'speaking' && media.audioPriority.applied)
  results.push(await measure('speaking'))
  media.clear(); await until(() => media.audioPriority.mode === 'idle' && media.audioPriority.applied)
  await wait(3000)
  results.push(await measure('recovered'))
  await media.close(); results.push(await measure('after-close'))
  for (const result of results) result.relativeDb = Number((20 * Math.log10(result.amplitude / results[0].amplitude)).toFixed(2))
  assert.equal(systemVolume(), before, 'system volume stays unchanged')
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ test: 'standby acoustic volume', microphone: recorder.microphoneName, results, systemVolumeUnchanged: true }))
  assert.ok(results[0].amplitude > .0002, 'reference tone must be audible at the unchanged microphone')
  assert.ok(results[1].relativeDb > -3, 'starting standby does not attenuate the initial baseline by more than 3 dB')
  assert.ok(results[3].relativeDb - results[4].relativeDb > -3 && results[3].relativeDb > -3, 'recovered standby has no residual attenuation against either no-engine reference (3 dB acoustic tolerance)')
  assert.ok(results[2].relativeDb < -5, 'the measurement must distinguish active ducking')
} finally {
  player?.kill('SIGTERM'); await Promise.all([media.close(), recorder.close()]); await rm(directory, { recursive: true, force: true })
}
