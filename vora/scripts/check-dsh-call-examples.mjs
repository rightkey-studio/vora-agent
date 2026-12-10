import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import sherpa from 'sherpa-onnx-node'
import { WakeAcoustics, wakeFbank } from '../packages/dsh-call/dsh/wake-acoustics.js'
import { encodeExample, decodeExample, validExample, exampleDistance, WakeExampleMatcher, EXAMPLE_DISTANCE_LIMIT } from '../packages/dsh-call/dsh/wake-example.js'
import { LOCAL_RUNTIME, ACOUSTIC_MODEL } from '../packages/dsh-call/dsh/local-assets.js'

const vector = axis => Float32Array.from({ length: 320 }, (_, i) => i === axis ? 1 : 0)
const original = Array.from({ length: 20 }, () => vector(0))
const encoded = encodeExample(original)
assert.ok(validExample(encoded))
assert.equal(exampleDistance(original, decodeExample(encoded)), 0)
assert.equal(exampleDistance(original, original.slice(0, 12)), 0, 'speed differences can align')
const changedEnding = original.map((frame, i) => i < 16 ? frame : vector(1))
assert.ok(exampleDistance(original, changedEnding) > EXAMPLE_DISTANCE_LIMIT, 'a shared prefix cannot hide a different ending')
assert.ok(exampleDistance(original, original.slice(0, 5)) > EXAMPLE_DISTANCE_LIMIT, 'a fragment cannot satisfy the full call')
for (const invalid of [null, { ...encoded, frames: 126 }, { ...encoded, features: '' }, { ...encoded, features: 'A'.repeat(encoded.features.length) }, { ...encoded, features: encoded.features + '=' }]) assert.equal(validExample(invalid), false)
assert.throws(() => encodeExample([]), /格式/)
assert.throws(() => encodeExample(Array.from({ length: 5 }, () => new Float32Array(320).fill(NaN))), /格式/)
const matcher = new WakeExampleMatcher([{ phrase: '展示文字随意', examples: [0, 1, 2].map(axis => encodeExample(Array.from({ length: 12 }, () => vector(axis)))) }])
for (let axis = 0; axis < 3; axis++) assert.equal(matcher.match(Array.from({ length: 12 }, () => vector(axis))).matched, true)
assert.equal(matcher.match(Array.from({ length: 12 }, () => vector(3))).matched, false)

// Oracle produced independently by kaldi-native-fbank 1.22.3, not by this JS FFT.
const samples = Float32Array.from({ length: 3200 }, (_, i) => .1 * Math.sin(i * .07) + .03 * Math.cos(i * .23))
const bank = wakeFbank(samples)
for (const [frame, bin, expected] of [[0, 0, -5.92617130279541], [0, 40, -7.481927871704102], [1, 10, -8.981849670410156], [10, 2, -7.615169048309326], [10, 79, -15.942384719848633], [19, 12, -7.129650592803955]]) assert.ok(Math.abs(bank[frame * 80 + bin] - expected) < .001, `Kaldi fbank mismatch at ${frame}/${bin}`)
assert.equal(wakeFbank(new Float32Array()).length, 0)
console.log('Acoustic example checks passed: all three templates, time alignment, different endings, corrupt profiles and independent Kaldi fbank oracle')

if (process.argv.includes('--real')) {
  const directory = await mkdtemp(join(tmpdir(), 'dsh-example-evaluation-')), execute = promisify(execFile)
  let model
  try {
    model = await WakeAcoustics.create(LOCAL_RUNTIME)
    const synth = async (text, rate = 180, voice = 'Tingting') => {
      const file = join(directory, 'speech.wav')
      await execute('/usr/bin/say', ['-v', voice, '-r', String(rate), '-o', file, '--file-format=WAVE', '--data-format=LEI16@16000', text])
      const samples = sherpa.readWave(file).samples
      assert.ok(samples.length && samples.some(value => Math.abs(value) > .001), 'system TTS returned empty audio; local speech access is required')
      return samples
    }
    const words = ['Hi Vora', '伊娃', 'Hello Vora', '你好小猫'], entries = []
    for (const phrase of words) {
      const examples = []
      for (const rate of [150, 180, 210]) examples.push(encodeExample(await model.extract(await synth(phrase, rate))))
      entries.push({ phrase, examples })
    }
    const matcher = new WakeExampleMatcher(entries), results = []
    const evaluate = async (text, kind, samples, expected) => {
      const start = performance.now(), match = matcher.match(await model.extract(samples))
      const result = { text, kind, expected, matched: match.matched, nearest: match.phrase, distance: Number(match.distance.toFixed(4)), ms: Math.round(performance.now() - start) }
      results.push(result)
      if (expected !== null) assert.equal(match.matched, expected, JSON.stringify(result))
    }
    for (const word of words) {
      const heldout = await synth(word, 250)
      await evaluate(word, 'held-out faster speech', heldout, true)
      await evaluate(word, '-30 dB input', Float32Array.from(heldout, value => value * .0316228), true)
    }
    for (const word of ['Hi Vora', 'Hello Vora']) await evaluate(word, 'different synthetic voice', await synth(word, 170, 'Samantha'), true)
    for (const text of ['你好小明', 'Hi Evan', 'Hello everyone', 'Hello evening', 'Hey Siri', '开一下', '下一步', '今天天气很好', '打开客厅的灯', '我说的是你好小猫']) await evaluate(text, 'negative', await synth(text, 250), false)
    // Stress results are reported honestly; noisy speech is not assumed to pass.
    let seed = 7
    const random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296 }
    for (const word of words.slice(0, 3)) {
      const clean = await synth(word, 250), rms = Math.sqrt(clean.reduce((sum, value) => sum + value * value, 0) / clean.length)
      await evaluate(word, '10 dB white-noise SNR', Float32Array.from(clean, value => value + (random() - .5) * Math.sqrt(12) * rms * .316228), null)
    }
    const report = { model: ACOUSTIC_MODEL, method: 'normalized encoder features + DTW with fourth-power local cost', limit: EXAMPLE_DISTANCE_LIMIT, scope: 'synthetic signals only; no microphone or user accuracy claim', results }
    const output = process.argv.find(arg => arg.startsWith('--report='))?.slice(9)
    if (output) await writeFile(output, JSON.stringify(report, null, 2) + '\n')
    console.log(JSON.stringify(report, null, 2))
  } finally { await model?.close(); await rm(directory, { recursive: true, force: true }) }
}
