// Speech seldom fills the scale: this much louder it does.
const GAIN = 5

/** @param {AudioContext} audio @param {AudioNode} source @returns {() => number} How loud the source is now, 0 to 1. */
export function createMeter(audio, source) {
  const meter = audio.createAnalyser(), samples = new Float32Array(meter.fftSize)
  source.connect(meter)
  return () => {
    meter.getFloatTimeDomainData(samples)
    return Math.min(1, GAIN * Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length))
  }
}
