/**
 * One dictation: sound comes in while the user speaks, and the words so far come out. The recognizer takes whole
 * stretches only, so the latest stretch is recognized again and again; once it is long, the part up to a pause is
 * settled and not looked at again (after Cindy's LocalSherpaAsrProvider, see NOTICE).
 */
import { join, unfinished } from './words.mjs'

export const SAMPLE_RATE = 16_000
const seconds = count => Math.round(count * SAMPLE_RATE)
const LONG = seconds(12), LEAST = seconds(6), FIRST = seconds(.4)
const PAUSE = seconds(.2), STEP = seconds(.02)

/** @returns {number} The middle of the quietest moment between `LEAST` and the end. */
export function pauseIn(sound) {
  let at = sound.length, quietest = Infinity
  for (let from = LEAST; from + PAUSE <= sound.length; from += STEP) {
    let energy = 0
    for (let i = from; i < from + PAUSE; i++) energy += sound[i] * sound[i]
    if (energy <= quietest) { quietest = energy; at = from + PAUSE / 2 }
  }
  return at
}

/**
 * @param {object} options
 * @param {(sound: Int16Array) => Promise<string>} options.transcribe One call at a time.
 * @param {(words: string) => void} options.tell Hears the words so far whenever they change.
 * @param {(error: Error) => void} options.fail Hears once that recognizing does not work; the dictation is over then.
 * @param {number} options.limit The most sound taken, in seconds; what comes after it is dropped.
 * @returns {{ add: (sound: Int16Array) => void, finish: () => Promise<string>, cancel: () => void }} `finish` resolves with the words of the whole dictation.
 */
export function createDictation({ transcribe, tell, fail, limit, everyMs = 700 }) {
  const settled = []
  let sound = new Int16Array(seconds(30)), heard = 0, from = 0, seen = 0, told = '', failures = 0, over = false, working = null

  /** The words so far. Sound that arrived while the recognizer was still loading is caught up on here. */
  async function recognize() {
    while (heard - from >= LONG) {
      const end = from + pauseIn(sound.subarray(from, from + LONG))
      settled.push(await transcribe(sound.slice(from, end)))
      from = end
    }
    seen = heard
    return heard > from ? transcribe(sound.slice(from, heard)) : ''
  }
  async function look() {
    try {
      const latest = await recognize(), words = join([...settled, unfinished(latest)])
      failures = 0
      if (over || !words || words === told) return
      told = words
      tell(words)
    } catch (error) {
      // The recording is still here, so a recognizer that broke down gets a second try.
      if (over || ++failures < 2) return
      over = true
      clearInterval(timer)
      fail(error)
    }
  }
  const timer = setInterval(() => {
    if (working || heard < FIRST || heard === seen && !failures) return
    working = look().finally(() => { working = null })
  }, everyMs)

  return {
    add(more) {
      const taken = more.subarray(0, Math.max(0, seconds(limit) - heard))
      if (heard + taken.length > sound.length) {
        const larger = new Int16Array(Math.max(sound.length * 2, heard + taken.length))
        larger.set(sound.subarray(0, heard))
        sound = larger
      }
      sound.set(taken, heard)
      heard += taken.length
    },
    async finish() {
      over = true
      clearInterval(timer)
      await working
      const latest = await recognize().catch(recognize)
      return join([...settled, latest])
    },
    cancel() {
      over = true
      clearInterval(timer)
    },
  }
}
