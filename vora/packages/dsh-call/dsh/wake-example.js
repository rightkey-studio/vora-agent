export const EXAMPLE_DIM = 320
export const EXAMPLE_MAX_FRAMES = 125
export const EXAMPLE_DISTANCE_LIMIT = .28

export function encodeExample(frames) {
  if (!Array.isArray(frames) || frames.length < 5 || frames.length > EXAMPLE_MAX_FRAMES || frames.some(frame => frame.length !== EXAMPLE_DIM || !frame.every(Number.isFinite))) throw Error('发音特征格式无效')
  const bytes = Buffer.alloc(frames.length * EXAMPLE_DIM)
  for (let i = 0; i < frames.length; i++) for (let j = 0; j < EXAMPLE_DIM; j++) bytes.writeInt8(Math.max(-127, Math.min(127, Math.round(frames[i][j] * 127))), i * EXAMPLE_DIM + j)
  return { frames: frames.length, features: bytes.toString('base64') }
}

export function validExample(example) {
  if (!example || !Number.isInteger(example.frames) || example.frames < 5 || example.frames > EXAMPLE_MAX_FRAMES || typeof example.features !== 'string' || example.features.length !== 4 * Math.ceil(example.frames * EXAMPLE_DIM / 3) || !/^[A-Za-z0-9+/]+={0,2}$/.test(example.features)) return false
  const bytes = Buffer.from(example.features, 'base64')
  if (bytes.length !== example.frames * EXAMPLE_DIM || bytes.toString('base64') !== example.features) return false
  for (let i = 0; i < example.frames; i++) {
    let norm = 0
    for (let j = 0; j < EXAMPLE_DIM; j++) norm += bytes.readInt8(i * EXAMPLE_DIM + j) ** 2
    if (norm < 12000 || norm > 21000) return false
  }
  return true
}

export function decodeExample(example) {
  if (!validExample(example)) throw Error('录入的发音特征无效，请重新录入')
  const bytes = Buffer.from(example.features, 'base64')
  return Array.from({ length: example.frames }, (_, i) => {
    const frame = Float32Array.from({ length: EXAMPLE_DIM }, (_, j) => bytes.readInt8(i * EXAMPLE_DIM + j))
    const norm = Math.sqrt(frame.reduce((sum, v) => sum + v * v, 0))
    return Float32Array.from(frame, v => v / norm)
  })
}

// DTW aligns the whole call. Fourth-power costs prevent a different ending from
// disappearing in the average of a long shared prefix (e.g. 小猫 versus 小明).
export function exampleDistance(a, b) {
  const n = a.length, m = b.length
  if (!n || !m || n / m > 2 || m / n > 2) return 1
  let previous = new Float64Array(m + 1).fill(Infinity); previous[0] = 0
  for (let i = 1; i <= n; i++) {
    const current = new Float64Array(m + 1).fill(Infinity)
    for (let j = 1; j <= m; j++) {
      if (Math.abs(i / n - j / m) > .4) continue
      let dot = 0
      for (let k = 0; k < EXAMPLE_DIM; k++) dot += a[i - 1][k] * b[j - 1][k]
      const cost = Math.max(0, Math.min(2, 1 - dot)) ** 4
      current[j] = Math.min(previous[j - 1] + 2 * cost, previous[j] + cost, current[j - 1] + cost)
    }
    previous = current
  }
  return (previous[m] / (n + m)) ** .25
}

export class WakeExampleMatcher {
  constructor(entries) { this.entries = entries.map(entry => ({ phrase: entry.phrase, examples: entry.examples.map(decodeExample) })) }
  match(features) {
    let best = null
    for (const entry of this.entries) {
      const distances = entry.examples.map(example => exampleDistance(example, features))
      const distance = Math.min(...distances)
      if (!best || distance < best.distance) best = { phrase: entry.phrase, distance, distances, matched: distance <= EXAMPLE_DISTANCE_LIMIT }
    }
    return best
  }
}
