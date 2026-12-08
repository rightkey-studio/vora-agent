import sherpa from 'sherpa-onnx-node'
import { join } from 'node:path'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { KWS_FILES } from './local-assets.js'
import { prepareWakeConfig } from './wake-keywords.js'
import { wakeAudioSettings, WAKE_MATCH_THRESHOLD } from './wake-config.js'

export class WakeDetector {
  constructor(directory, config = prepareWakeConfig()) {
    this.minimumLevel = 10 ** (wakeAudioSettings(config).wakeMinDbfs / 20)
    const tokens = new Set(readFileSync(join(directory, KWS_FILES[3]), 'utf8').trim().split('\n').map(line => line.split(' ')[0]))
    for (const line of config.keywords.trim().split('\n')) {
      for (const token of line.split(' ').filter(value => !/^[#@:]/.test(value))) {
        if (!tokens.has(token)) throw new Error('本地唤醒模型不支持发音：' + token)
      }
    }
    const temporary = mkdtempSync(join(tmpdir(), 'dsh-wake-'))
    try {
      const file = join(temporary, 'keywords.txt')
      writeFileSync(file, config.keywords, { mode: 0o600 })
      this.spotter = new sherpa.KeywordSpotter({
        featConfig: { sampleRate: 16000, featureDim: 80 },
        modelConfig: { transducer: { encoder: join(directory, KWS_FILES[0]), decoder: join(directory, KWS_FILES[1]), joiner: join(directory, KWS_FILES[2]) }, tokens: join(directory, KWS_FILES[3]), numThreads: 1, provider: 'cpu', debug: 0 },
        keywordsFile: file, maxActivePaths: 4, numTrailingBlanks: 1, keywordsScore: 1, keywordsThreshold: WAKE_MATCH_THRESHOLD,
      })
    } finally { rmSync(temporary, { recursive: true, force: true }) }
    this.reset()
  }
  // sherpa.reset retains feature frames and their cursor. A resumed microphone
  // segment needs a new stream so the next wake does not inherit old audio.
  reset() { this.stream = this.spotter.createStream(); this.inputLevels = [] }
  accept(frame, sequence) {
    const bytes = Buffer.from(frame), samples = new Float32Array(bytes.length / 2)
    let energy = 0
    for (let i = 0; i < samples.length; i++) {
      const value = bytes.readInt16LE(i * 2) / 32768
      energy += value * value
      samples[i] = value
    }
    this.inputLevels.push(Math.sqrt(energy / samples.length))
    if (this.inputLevels.length > 100) this.inputLevels.shift()
    this.stream.acceptWaveform({ sampleRate: 16000, samples })
    while (this.spotter.isReady(this.stream)) this.spotter.decode(this.stream)
    const result = this.spotter.getResult(this.stream)
    if (result.keyword) {
      // Absolute sherpa timestamps drift after silence; token-to-token duration does not.
      // Include the matched phrase and decoder lookahead, never the idle segment.
      const stamps = result.timestamps ?? []
      const duration = stamps.length > 1 ? Math.max(0, stamps.at(-1) - stamps[0]) : 0
      const startSequence = Math.max(0, sequence - Math.min(499, Math.ceil(duration * 50) + 19))
      const inputLevel = Math.max(...this.inputLevels)
      this.spotter.reset(this.stream); this.inputLevels = []
      return { keyword: result.keyword.replaceAll('_', ' '), startSequence, inputLevel, belowVolume: inputLevel < this.minimumLevel }
    }
    return null
  }
}
