/**
 * What the voice input listens with: the microphone, and one of two recognizers (docs/voice). The one on this computer
 * writes while the user still speaks; MOSS gets the recording once it is stopped. Another one is added to `recognizers`.
 */
import { DICTATION_SECONDS } from '../../../packages/client-api/voice.mjs'
import { calls, onLine } from '../call/store.mjs'
import { readKey } from '../voice/key.mjs'
import { openMicrophone } from '../voice/microphone.mjs'
import { chosenRecognizer, recognizer } from '../voice/model.mjs'

const FORMAT = { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 32_000 }
const RATE = 16_000
// Ordinary speech fills the bars.
const GAIN = 5
// Most often the words are there before anyone would read that they are awaited.
const PATIENCE = 300

const trouble = code => Object.assign(new Error(code), { code })
const TOLD = ['voice-model-missing', 'voice-engine']
/** A request of the recognizer on this computer. What went wrong there is never put down to MOSS. */
const ask = (operation, payload) => window.vora.request('voice/dictation/' + operation, payload).catch(error => {
  console.error('dictation failed:', error)
  throw trouble(TOLD.includes(error.code) ? error.code : 'voice-stopped')
})

/**
 * Each has `ready`, which rejects with a code while it cannot be used, and `start`, given the open microphone.
 * `finish` of what `start` returns calls `release` when the microphone is no longer needed and resolves with all that was said.
 */
const recognizers = {
  local: {
    rate: RATE,
    async ready() {
      const { phase } = await recognizer.read().catch(() => { throw trouble('voice-stopped') })
      if (phase !== 'ready') throw trouble('voice-model-missing')
    },
    async start({ audio, source, heard, fail }) {
      const id = crypto.randomUUID()
      await audio.audioWorklet.addModule('dictation-worklet.mjs')
      const taker = new AudioWorkletNode(audio, 'dictation', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' })
      const taken = Promise.withResolvers()
      // One after another: sound has to arrive in the order it was heard.
      let sent = ask('open', { id })
      taker.port.onmessage = ({ data }) => {
        if (!data) return taken.resolve()
        sent = sent.then(() => ask('audio', { id, audio: new Uint8Array(data.buffer) }))
        sent.catch(fail)
      }
      const leave = window.vora.subscribe(event => {
        if (event.type !== 'voice.dictation' || event.id !== id) return
        if (event.code) fail(trouble(TOLD.includes(event.code) ? event.code : 'voice-stopped'))
        else heard(event.text)
      })
      sent.catch(fail)
      source.connect(taker)
      return {
        async finish(release) {
          taker.port.postMessage(null)
          await taken.promise
          release()
          await sent
          return (await ask('finish', { id })).text
        },
        end() { leave() },
        drop() { ask('cancel', { id }).catch(() => {}) },
      }
    },
  },
  moss: {
    async ready() {
      if (!await readKey()) throw trouble('voice-key-missing')
    },
    async start({ stream }) {
      const chunks = [], recorder = new MediaRecorder(stream, FORMAT), stopped = Promise.withResolvers()
      recorder.ondataavailable = ({ data }) => chunks.push(data)
      recorder.onstop = stopped.resolve
      recorder.start()
      return {
        async finish(release) {
          if (recorder.state !== 'inactive') recorder.stop()
          await stopped.promise
          release()
          const audio = new Uint8Array(await new Blob(chunks).arrayBuffer())
          return (await window.vora.request('voice/transcribe', { audio })).text
        },
        end() {},
        drop() {},
      }
    },
  },
}

/**
 * @param {(news: { state: 'listening' | 'writing' } | { state: 'heard', text: string } | { state: 'done', text: string } | { state: 'failed', reason: string }) => void} hear
 *   Told as it goes on, `heard` with all the words so far, and last with what was said or a code of voice/reasons.mjs.
 * @returns {{ level: () => number, finish: () => void, cancel: () => void }} How loud it is now, 0 to 1; once it listens `finish` asks for what was said, after `cancel` nothing is heard.
 */
export function listen(hear) {
  const recognizer = recognizers[chosenRecognizer()]
  let stream = null, audio = null, meter = null, samples = null, work = null, limit = null, stopping = false, over = false

  function release() {
    clearTimeout(limit)
    stream?.getTracks().forEach(track => track.stop())
    void audio?.close()
    stream = audio = meter = null
  }
  function close(news) {
    if (over) return
    over = true
    release()
    work?.end()
    if (news?.state !== 'done') work?.drop()
    if (news) hear(news)
  }
  function level() {
    if (!meter) return 0
    meter.getFloatTimeDomainData(samples)
    return Math.min(1, GAIN * Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length))
  }
  const fail = error => {
    if (!error.code) console.error('dictation failed:', error)
    close({ state: 'failed', reason: error.code ?? 'microphone-failed' })
  }
  async function finish() {
    if (!work || stopping || over) return
    stopping = true
    clearTimeout(limit)
    const slow = setTimeout(() => { if (!over) hear({ state: 'writing' }) }, PATIENCE)
    try {
      const text = await work.finish(release)
      close(text ? { state: 'done', text } : { state: 'failed', reason: 'nothing' })
    } catch (error) { fail(error) }
    clearTimeout(slow)
  }

  async function open() {
    if (onLine(calls.getSnapshot())) throw trouble('calling')
    await recognizer.ready()
    if (over) return
    const opened = await openMicrophone()
    if (over) return opened.getTracks().forEach(track => track.stop())
    stream = opened
    // Unplugged: what was said until then is kept.
    stream.getTracks().forEach(track => { track.onended = finish })
    audio = new AudioContext(recognizer.rate && { sampleRate: recognizer.rate })
    meter = audio.createAnalyser()
    samples = new Float32Array(meter.fftSize)
    const source = audio.createMediaStreamSource(stream)
    source.connect(meter)
    const started = await recognizer.start({ stream, audio, source, fail, heard: text => { if (!over) hear({ state: 'heard', text }) } })
    if (over) { started.end(); return started.drop() }
    work = started
    limit = setTimeout(finish, DICTATION_SECONDS * 1000)
    hear({ state: 'listening' })
  }
  open().catch(fail)

  return { level, finish, cancel() { close() } }
}
