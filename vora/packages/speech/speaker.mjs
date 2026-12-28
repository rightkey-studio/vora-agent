/** The process that says a text aloud: speech.cpp's worker, started when it is needed and gone after a while without work, since it holds some 1 GB. */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

/** The samples a second of what it says. */
export const SPEAKER_RATE = 24_000
// The program stands outside the archive, where `asarUnpack` puts it; nothing runs from inside.
const PROGRAM = join(import.meta.dirname, 'bin', process.platform === 'win32' ? 'speech.exe' : 'speech').replace(/([\\/])app\.asar(?=[\\/])/u, '$1app.asar.unpacked')
/** @returns {string | null} The program this package came with; there is none for Macs with an Intel processor. */
export const speakerProgram = () => existsSync(PROGRAM) ? PROGRAM : null

const PROTOCOL = 4, SEED = 1
// A text that does not end by itself is a fault of the model, not a long message.
const MAX_SECONDS = 120
const TAIL = 2000

const launch = (program, model, device) => spawn(program, ['worker', model, '--device', device], {
  cwd: dirname(program), env: { ...process.env, SPEECH_NO_UPDATE_CHECK: '1' }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
})
const trouble = (code, detail) => Object.assign(new Error('speech: ' + detail), { code })

/**
 * @param {object} options
 * @param {string} options.program The speech.cpp program.
 * @param {string} options.model The model's file.
 * @param {number} [options.silentMs] How long the process may go without a word while something is asked of it.
 * @returns {{ speak: (request: { text: string, speaker: string, language: string }) => Promise<Int16Array>, close: () => Promise<void> }}
 *   `speak` rejects with the code `voice-engine` when the process does not run, `voice-refused` when the text cannot be said and
 *   `voice-closed` after `close`. What the graphics processor cannot do is done by the main processor from then on.
 */
export function createSpeaker({ program, model, idleMs = 120_000, silentMs = 60_000, start = launch }) {
  let worker = null, idle = null, next = 0, device = 'auto'

  function open() {
    if (worker) return worker
    const child = start(program, model, device), asked = new Map()
    const mine = worker = { child, asked, gone: null, silence: null, closed: false, said: '' }
    const kill = () => child.kill('SIGKILL')
    // It is only waited for while something is asked of it.
    const listen = () => {
      clearTimeout(mine.silence)
      if (asked.size) mine.silence = setTimeout(() => { mine.said += '\nno word for ' + silentMs + ' ms'; kill() }, silentMs)
    }
    mine.listen = listen
    mine.gone = new Promise(resolve => {
      const end = why => {
        clearTimeout(mine.silence)
        if (worker === mine) { worker = null; clearTimeout(idle) }
        for (const { reject } of asked.values()) reject(mine.closed ? trouble('voice-closed', 'the speaker was closed') : trouble('voice-engine', `the speaker ended: ${why} ${mine.said.slice(-TAIL).trim()}`))
        asked.clear()
        resolve()
      }
      child.once('error', error => end(error.message))
      child.once('close', (code, signal) => end(signal ?? code))
    })
    // A process that is gone answers through its end.
    child.stdin.on('error', () => {})
    child.stderr.setEncoding('utf8').on('data', text => { mine.said = (mine.said + text).slice(-TAIL) })
    let rest = ''
    child.stdout.setEncoding('utf8').on('data', text => {
      const lines = (rest + text).split('\n')
      rest = lines.pop()
      for (const line of lines) if (line.trim()) hear(line)
      listen()
    })
    function hear(line) {
      let event
      try { event = JSON.parse(line) } catch { event = null }
      if (!event || event.type === 'fatal' || event.type === 'ready' && (event.protocol !== PROTOCOL || event.model?.sample_rate !== SPEAKER_RATE)) {
        mine.said += '\n' + line.slice(0, TAIL)
        kill()
        return
      }
      const request = asked.get(event.id)
      if (!request) return
      if (event.type === 'chunk') { request.sound.push(Buffer.from(event.pcm, 'base64')); return }
      if (!['end', 'error', 'cancelled'].includes(event.type)) return
      asked.delete(event.id)
      if (!asked.size && worker === mine) rested()
      if (event.type !== 'end') return request.reject(trouble('voice-refused', event.error?.message ?? event.type))
      const sound = Buffer.concat(request.sound)
      if (event.stop !== 'complete' || !sound.length) return request.reject(trouble('voice-refused', `the text was not said to its end: ${event.stop}`))
      request.resolve(new Int16Array(new Uint8Array(sound).buffer))
    }
    return mine
  }
  function rested() {
    clearTimeout(idle)
    idle = setTimeout(() => { void close() }, idleMs)
    idle.unref()
  }
  function ask({ text, speaker, language }) {
    const mine = open(), id = String(next++)
    clearTimeout(idle)
    return new Promise((resolve, reject) => {
      mine.asked.set(id, { resolve, reject, sound: [] })
      mine.listen()
      mine.child.stdin.write(JSON.stringify({ type: 'synthesize', id, text, voice: speaker, language, seed: SEED, max_seconds: MAX_SECONDS }) + '\n')
    })
  }
  async function close() {
    const mine = worker
    if (!mine) return
    worker = null
    clearTimeout(idle)
    mine.closed = true
    mine.child.kill('SIGKILL')
    await mine.gone
  }
  return {
    async speak(request) {
      try { return await ask(request) } catch (error) {
        if (error.code !== 'voice-engine' || device === 'cpu') throw error
        console.warn(error.message)
        device = 'cpu'
        return ask(request)
      }
    },
    close,
  }
}
