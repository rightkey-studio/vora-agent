import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import sherpa from 'sherpa-onnx-node'
import { WAKE_ASR_DIRECTORY, WAKE_ASR_HASHES } from './local-assets.js'

export function speechLevel(samples) {
  let peak = 0, clipped = 0
  for (let offset = 0; offset < samples.length; offset += 320) {
    const count = Math.min(320, samples.length - offset)
    let energy = 0
    for (let i = 0; i < count; i++) {
      const value = samples[offset + i]
      energy += value ** 2
      if (Math.abs(value) >= .999) clipped++
    }
    peak = Math.max(peak, Math.sqrt(energy / count))
  }
  return { peakLevel: peak, peakDbfs: peak > 0 ? 20 * Math.log10(peak) : -100, clipped: clipped / samples.length }
}

// Enrollment and listening share segmentation; ASR is optional display metadata.
export class WakeSegments {
  constructor(directory) {
    this.directory = directory = join(directory, WAKE_ASR_DIRECTORY)
    this.check('silero_vad.onnx')
    this.vad = new sherpa.Vad({ sileroVad: { model: join(directory, 'silero_vad.onnx'), threshold: .35, minSilenceDuration: .5, minSpeechDuration: .12, windowSize: 512, maxSpeechDuration: 6 }, sampleRate: 16000, numThreads: 1, provider: 'cpu', debug: 0 }, 10)
    this.reset()
  }
  check(name) {
    if (createHash('sha256').update(readFileSync(join(this.directory, name))).digest('hex') !== WAKE_ASR_HASHES[name]) throw Error('本地语音模型缺失或校验失败，请运行 npm run setup:call-diagnostics。')
  }
  reset() { this.vad.reset(); this.window = new Float32Array(512); this.used = 0; this.received = 0 }
  accept(audio) {
    const bytes = Buffer.from(audio)
    if (bytes.length !== 640) throw Error('麦克风采样格式错误')
    this.received += 320
    for (let i = 0; i < 320; i++) {
      this.window[this.used++] = bytes.readInt16LE(i * 2) / 32768
      if (this.used === 512) { this.vad.acceptWaveform(this.window); this.window = new Float32Array(512); this.used = 0 }
    }
  }
  finish() { if (this.used) this.vad.acceptWaveform(this.window); this.vad.flush() }
  segments() {
    const result = []
    while (!this.vad.isEmpty()) { result.push(this.vad.front(false)); this.vad.pop() }
    return result
  }
}

export class WakeSpeech extends WakeSegments {
  transcribe(samples) {
    if (!this.recognizer) {
      this.check('model.int8.onnx'); this.check('tokens.txt')
      this.recognizer = new sherpa.OfflineRecognizer({ featConfig: { sampleRate: 16000, featureDim: 80 }, modelConfig: { senseVoice: { model: join(this.directory, 'model.int8.onnx'), language: 'zh', useInverseTextNormalization: 0 }, tokens: join(this.directory, 'tokens.txt'), numThreads: 1, provider: 'cpu', debug: 0 }, decodingMethod: 'greedy_search' })
    }
    const stream = this.recognizer.createStream()
    stream.acceptWaveform({ sampleRate: 16000, samples })
    this.recognizer.decode(stream)
    return (this.recognizer.getResult(stream).text || '').trim().slice(0, 1000)
  }
}
