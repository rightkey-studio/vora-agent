import FFT from 'fft.js'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { KWS_MODEL, KWS_FILES } from './local-assets.js'

import { EXAMPLE_DIM as FEATURE_DIM, EXAMPLE_MAX_FRAMES as MAX_FEATURE_FRAMES } from './wake-example.js'
const encoderHash = '2ca84d6bfe73e1ea3c9c49f600f7cad1c9ddd423c53c906b8bfe802444dd78d5'
let ort
const fft = new FFT(512)
const window = Float64Array.from({ length: 400 }, (_, i) => (.5 - .5 * Math.cos(2 * Math.PI * i / 399)) ** .85)
const mel = hz => 1127 * Math.log1p(hz / 700)
const low = mel(20), step = (mel(7600) - low) / 81
const filters = Array.from({ length: 80 }, (_, i) => Float64Array.from({ length: 257 }, (_, k) => Math.max(0, 1 - Math.abs((mel(k * 16000 / 512) - low) / step - i - 1))))

// Matches Kaldi's 25 ms Povey window, 10 ms shift, reflected edges and log floor.
export function wakeFbank(samples) {
  if (!samples.length) return new Float32Array()
  const count = Math.floor((samples.length + 80) / 160), result = new Float32Array(count * 80)
  const input = new Float64Array(512), spectrum = fft.createComplexArray(), power = new Float64Array(257)
  for (let frame = 0; frame < count; frame++) {
    let mean = 0
    for (let j = 0; j < 400; j++) {
      let index = frame * 160 - 120 + j
      while (index < 0 || index >= samples.length) index = index < 0 ? -index - 1 : 2 * samples.length - 1 - index
      input[j] = samples[index]; mean += input[j]
    }
    mean /= 400
    for (let j = 399; j >= 0; j--) input[j] = ((input[j] - mean) - .97 * (input[Math.max(0, j - 1)] - mean)) * window[j]
    fft.realTransform(spectrum, input)
    for (let k = 0; k <= 256; k++) power[k] = spectrum[k * 2] ** 2 + spectrum[k * 2 + 1] ** 2
    for (let m = 0; m < 80; m++) {
      let energy = 0
      for (let k = 0; k <= 256; k++) energy += filters[m][k] * power[k]
      result[frame * 80 + m] = Math.log(Math.max(1.1920928955078125e-7, energy))
    }
  }
  return result
}

function prepareAudio(samples) {
  if (samples.length < 1600 || samples.length > 112000 || !samples.every(Number.isFinite)) throw Error('录音长度或采样无效')
  const levels = []
  for (let i = 0; i < samples.length; i += 320) {
    let sum = 0, count = Math.min(320, samples.length - i)
    for (let j = 0; j < count; j++) sum += samples[i + j] ** 2
    levels.push(Math.sqrt(sum / count))
  }
  const peak = Math.max(...levels)
  if (peak < 1e-6) throw Error('没有有效的说话声，请重录这一遍')
  const active = levels.map((v, i) => v > peak * .04 ? i : -1).filter(i => i >= 0)
  const start = Math.max(0, (active[0] - 2) * 320), end = Math.min(samples.length, (active.at(-1) + 3) * 320)
  const sorted = [...levels].sort((a, b) => a - b), position = (sorted.length - 1) * .8
  const reference = sorted[Math.floor(position)] * (1 - position % 1) + sorted[Math.ceil(position)] * (position % 1)
  // Normalization affects feature extraction only; volume gating uses the original PCM.
  const gain = Math.min(1000, .08 / Math.max(reference, 1e-7))
  const audio = new Float32Array(end - start + 6400)
  for (let i = start; i < end; i++) audio[i - start + 1600] = samples[i] * gain
  return { audio, endFrame: Math.floor((end - start + 1600) / 640) }
}

export class WakeAcoustics {
  static async create(directory) {
    // Set before loading native ORT. Production callers also set this at fork.
    process.env.ORT_DISABLE_TELEMETRY = '1'
    ort ||= await import('onnxruntime-node')
    const file = join(directory, KWS_MODEL, KWS_FILES[0])
    const bytes = await readFile(file)
    if (createHash('sha256').update(bytes).digest('hex') !== encoderHash) throw Error('声学模型校验失败，请运行 npm run setup:call-local')
    const session = await ort.InferenceSession.create(bytes, { executionProviders: ['cpu'], intraOpNumThreads: 1, interOpNumThreads: 1 })
    return new WakeAcoustics(session)
  }
  constructor(session) { this.session = session }
  async extract(samples) {
    const { audio, endFrame } = prepareAudio(samples), bank = wakeFbank(audio)
    let states = {}
    for (let i = 0; i < 6; i++) {
      const left = [64, 32, 16, 8, 16, 32][i], heads = i === 3 ? 8 : 4
      const shapes = { [`cached_key_${i}`]: [left, 1, heads * 32], [`cached_nonlin_attn_${i}`]: [1, 1, left, 96], [`cached_val1_${i}`]: [left, 1, heads * 12], [`cached_val2_${i}`]: [left, 1, heads * 12], [`cached_conv1_${i}`]: [1, 128, 7], [`cached_conv2_${i}`]: [1, 128, 7] }
      for (const [name, shape] of Object.entries(shapes)) states[name] = new ort.Tensor('float32', new Float32Array(shape.reduce((a, b) => a * b, 1)), shape)
    }
    states.embed_states = new ort.Tensor('float32', new Float32Array(128 * 3 * 19), [1, 128, 3, 19])
    states.processed_lens = new ort.Tensor('int64', new BigInt64Array(1), [1])
    const frames = []
    for (let offset = 0; offset + 29 <= bank.length / 80; offset += 16) {
      const output = await this.session.run({ x: new ort.Tensor('float32', bank.slice(offset * 80, (offset + 29) * 80), [1, 29, 80]), ...states })
      for (let i = 0; i < output.encoder_out.data.length; i += FEATURE_DIM) frames.push(Float32Array.from(output.encoder_out.data.subarray(i, i + FEATURE_DIM)))
      states = Object.fromEntries(Object.keys(states).map(name => [name, output[`new_${name}`]]))
    }
    const selected = frames.slice(2, Math.max(3, endFrame))
    if (selected.length < 5 || selected.length > MAX_FEATURE_FRAMES) throw Error('请说一个约半秒到五秒的简短叫法')
    return selected.map(frame => {
      const norm = Math.sqrt(frame.reduce((sum, v) => sum + v * v, 0))
      if (!Number.isFinite(norm) || norm < 1e-8) throw Error('未提取到有效发音特征，请重录')
      return Float32Array.from(frame, value => value / norm)
    })
  }
  async close() { await this.session.release() }
}
