/**
 * The recognizer, in a process of its own: loading it and recognizing block, and a native failure ends only this one.
 * It runs in the folder of the model. The names it opens are therefore plain ones, whatever the user's folder is called.
 */
import { createRequire } from 'node:module'
import { availableParallelism } from 'node:os'
import { SAMPLE_RATE } from './dictation.mjs'
import { clean } from './words.mjs'

process.on('disconnect', () => process.exit())
const { OfflineRecognizer } = createRequire(import.meta.url)('sherpa-onnx-node')
const recognizer = new OfflineRecognizer({
  featConfig: { sampleRate: SAMPLE_RATE, featureDim: 80 },
  modelConfig: {
    tokens: 'tokens.txt', numThreads: Math.min(2, availableParallelism()), provider: 'cpu', debug: 0,
    // No language named: it tells Chinese and English apart by itself.
    senseVoice: { model: 'model.int8.onnx', language: '', useInverseTextNormalization: 1 },
  },
})

process.on('message', ({ id, sound }) => {
  const stream = recognizer.createStream()
  stream.acceptWaveform({ sampleRate: SAMPLE_RATE, samples: Float32Array.from(sound, value => value / 32768) })
  recognizer.decode(stream)
  process.send({ id, words: clean(recognizer.getResult(stream).text) })
})
