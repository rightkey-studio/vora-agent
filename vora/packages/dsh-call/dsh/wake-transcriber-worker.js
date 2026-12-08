import { parentPort, workerData } from 'node:worker_threads'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import sherpa from 'sherpa-onnx-node'
import { WAKE_ASR_DIRECTORY, WAKE_ASR_HASHES } from './local-assets.js'

const emit = event => parentPort.postMessage(event)
try {
  const directory = join(workerData.directory, WAKE_ASR_DIRECTORY)
  // Corrupt ONNX data can abort inside the addon, so validate before native load.
  for (const [name, hash] of Object.entries(WAKE_ASR_HASHES)) {
    if (createHash('sha256').update(readFileSync(join(directory, name))).digest('hex') !== hash) throw Error('model integrity')
  }
  const recognizer = new sherpa.OfflineRecognizer({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    // Short Hi/嗨 greetings are often misclassified as Japanese in auto mode.
    modelConfig: { senseVoice: { model: join(directory, 'model.int8.onnx'), language: 'zh', useInverseTextNormalization: 0 }, tokens: join(directory, 'tokens.txt'), numThreads: 1, provider: 'cpu', debug: 0 },
    decodingMethod: 'greedy_search',
  })
  const vad = new sherpa.Vad({ sileroVad: { model: join(directory, 'silero_vad.onnx'), threshold: .35, minSilenceDuration: .5, minSpeechDuration: .12, windowSize: 512, maxSpeechDuration: 8 }, sampleRate: 16000, numThreads: 1, provider: 'cpu', debug: 0 }, 20)
  let window = new Float32Array(512), used = 0, received = 0, segments = 0
  const drain = () => {
    while (!vad.isEmpty()) {
      const segment = vad.front(false)
      vad.pop()
      if (++segments > 40) continue
      const start = segment.start / 16000, end = Math.min(received, segment.start + segment.samples.length) / 16000
      let peakLevel = 0
      for (let offset = 0; offset < segment.samples.length; offset += 320) {
        let energy = 0
        const count = Math.min(320, segment.samples.length - offset)
        for (let i = 0; i < count; i++) energy += segment.samples[offset + i] ** 2
        peakLevel = Math.max(peakLevel, Math.sqrt(energy / count))
      }
      emit({ type: 'segment', id: segments, start, end, peakLevel, status: 'processing', text: '' })
      const stream = recognizer.createStream()
      stream.acceptWaveform({ sampleRate: 16000, samples: segment.samples })
      recognizer.decode(stream)
      emit({ type: 'segment', id: segments, start, end, peakLevel, status: 'finished', text: (recognizer.getResult(stream).text || '').slice(0, 1000) })
    }
  }
  parentPort.on('message', message => {
    try {
      if (message.type === 'close') { parentPort.close(); return }
      if (message.type === 'finish') {
        if (used) vad.acceptWaveform(window)
        vad.flush(); drain(); emit({ type: 'done' }); parentPort.close(); return
      }
      if (message.type !== 'frame' || received >= 240000) return
      const audio = Buffer.from(message.audio)
      if (audio.length !== 640) throw Error('invalid PCM')
      received += 320
      for (let i = 0; i < 320; i++) {
        window[used++] = audio.readInt16LE(i * 2) / 32768
        if (used === 512) { vad.acceptWaveform(window); window = new Float32Array(512); used = 0 }
      }
      drain()
    } catch { emit({ type: 'error', message: '本地转写失败，唤醒检测结果仍可查看。' }); parentPort.close() }
  })
  emit({ type: 'ready' })
} catch {
  emit({ type: 'error', message: '本地转写模型缺失或校验失败，请运行 npm run setup:call-diagnostics。唤醒检测仍可使用。' })
  parentPort.close()
}
