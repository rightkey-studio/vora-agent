import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import sherpa from 'sherpa-onnx-node'
import { NativeAudio } from '../packages/dsh-call/dsh/native-audio.js'
import { prepareWakeConfig } from '../packages/dsh-call/dsh/wake-keywords.js'

const run = promisify(execFile), wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const directory = await mkdtemp(join(tmpdir(), 'dsh-transcription-check-'))
let audio, sequence = 0, wakes = 0, uplink = 0
try {
  const phrases = [['Hi Vora', 'Samantha'], ['嗨，伊娃', 'Tingting'], ['今天天气很好', 'Tingting']]
  const samples = []
  for (const [text, voice] of phrases) {
    const file = join(directory, `${samples.length}.wav`)
    await run('/usr/bin/say', ['-v', voice, '-o', file, '--file-format=WAVE', '--data-format=LEI16@16000', text])
    const wave = sherpa.readWave(file)
    assert.equal(wave.sampleRate, 16000)
    assert.ok(wave.samples.length > 3200 && wave.samples.some(sample => Math.abs(sample) > .001), 'speech synthesis must produce actual samples; run outside the sandbox')
    const padded = new Float32Array(16000 + wave.samples.length + 16000)
    padded.set(wave.samples, 16000); samples.push(padded)
  }
  audio = new NativeAudio({ wakeConfig: prepareWakeConfig({ wakeWords: 'Hi Vora' }), onFrame() { uplink++ }, onLevel() {}, onOutput() {}, onError: message => { throw Error(message) }, onWake() { wakes++ } })
  await audio.startDetector(); audio.standby(true)
  const feed = async values => {
    for (let offset = 0; offset < values.length; offset += 320) {
      const pcm = Buffer.alloc(640); let energy = 0
      for (let i = 0; i < 320; i++) { const value = values[offset + i] || 0; energy += value * value; pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(value * 32767))), i * 2) }
      audio.receive({ type: 'frame', audio: pcm.toString('base64'), sequence: sequence++, time: Date.now(), level: Math.sqrt(energy / 320) })
      await wait(20)
    }
  }
  const finish = async id => {
    audio.stopWakeTest(id)
    for (let i = 0; i < 100 && !['finished', 'error'].includes(audio.wakeTest.transcription.status); i++) await wait(100)
    assert.equal(audio.wakeTest.transcription.status, 'finished', audio.wakeTest.transcription.error || 'ASR did not finish')
  }
  audio.startWakeTest('speech')
  for (const phrase of samples) await feed(phrase)
  await finish('speech')
  const result = audio.wakeSnapshot().wakeTest
  assert.ok(result.transcription.segments.length >= 3, 'pauses must produce separate sentence rows')
  assert.ok(result.transcription.segments.every(segment => segment.status === 'finished' && segment.end > segment.start && segment.peakLevel > 0))
  assert.match(result.transcription.segments.map(segment => segment.text).join(' '), /今天天气/)
  assert.match(result.transcription.segments.map(segment => segment.text).join(' '), /嗨/, 'keep name homophones as raw ASR output; do not rewrite them to the configured keyword')
  assert.ok(result.detections.some(hit => hit.keyword === 'Hi Vora' && !hit.belowVolume), 'the real wake decision stays separate from ASR')
  assert.equal(wakes, 0); assert.equal(uplink, 0)
  assert.equal(audio.transcriber.closed, true, 'ASR worker releases its model after finishing')
  audio.clearWakeTest('speech'); assert.equal(audio.wakeSnapshot().wakeTest, null)
  audio.startWakeTest('silence'); await feed(new Float32Array(32000)); await finish('silence')
  assert.deepEqual(audio.wakeTest.transcription.segments, [], 'silence cannot fabricate a sentence')
  console.log(JSON.stringify({ sentences: result.transcription.segments.map(({ text, start, end }) => ({ text, start, end })), wakeDecisions: result.detections, cloudWakes: wakes, uplinkFrames: uplink, silenceRows: 0, modelReleased: true }, null, 2))
} finally { await audio?.close(); await rm(directory, { recursive: true, force: true }) }
