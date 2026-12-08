import { WakeExampleMatcher, EXAMPLE_DISTANCE_LIMIT } from './wake-example.js'
import { speechLevel } from './wake-speech.js'

export class WakeExampleDetector {
  constructor(segments, acoustics, config) {
    this.speech = segments; this.acoustics = acoustics
    this.matcher = new WakeExampleMatcher(config.calibration.entries)
    this.minimumLevel = 10 ** (config.wakeMinDbfs / 20)
    this.reset()
  }
  reset() { this.speech.reset(); this.firstSequence = null }
  async accept(audio, sequence) {
    this.firstSequence ??= sequence
    this.speech.accept(audio)
    const results = []
    for (const segment of this.speech.segments()) {
      const level = speechLevel(segment.samples)
      let match = null, error = ''
      try { match = this.matcher.match(await this.acoustics.extract(segment.samples)) }
      catch (failure) { error = failure.message }
      const comparison = { start: this.firstSequence * .02 + segment.start / 16000, end: this.firstSequence * .02 + (segment.start + segment.samples.length) / 16000, ...match, limit: EXAMPLE_DISTANCE_LIMIT, error }
      results.push({ comparison, ...(match?.matched ? { keyword: match.phrase, startSequence: this.firstSequence + Math.floor(segment.start / 320), inputLevel: level.peakLevel, belowVolume: level.peakLevel < this.minimumLevel } : {}) })
    }
    return results
  }
}
