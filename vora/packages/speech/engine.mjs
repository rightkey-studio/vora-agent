/** The recognizer process: started when it is needed, gone after a while without work, since it holds some 800 MB. */
import { fork } from 'node:child_process'
import { join } from 'node:path'

// Native libraries load from real files only, which `asarUnpack` puts beside the archive.
const WORKER = join(import.meta.dirname, 'worker.mjs').replace(/([\\/])app\.asar(?=[\\/])/u, '$1app.asar.unpacked')
const launch = directory => fork(WORKER, [], {
  cwd: directory, execArgv: [], stdio: ['ignore', 'ignore', 'inherit', 'ipc'], serialization: 'advanced', windowsHide: true,
})

/**
 * @param {{ directory: string, idleMs?: number, limitMs?: number, start?: typeof launch }} options `directory` holds the model.
 * @returns {{ warm: () => void, transcribe: (sound: Int16Array) => Promise<string>, close: () => Promise<void> }}
 *   `transcribe` rejects with the code `voice-engine` when the process ends before it answers; the next call starts another.
 */
export function createEngine({ directory, idleMs = 120_000, limitMs = 60_000, start = launch }) {
  let worker = null, idle = null, next = 0

  function rest() {
    clearTimeout(idle)
    idle = setTimeout(() => { void close() }, idleMs)
    idle.unref()
  }
  function open() {
    if (worker) return worker
    const process_ = start(directory), pending = new Map()
    const mine = worker = { process: process_, pending, gone: null }
    mine.gone = new Promise(resolve => {
      const end = why => {
        if (worker === mine) { worker = null; clearTimeout(idle) }
        for (const { reject } of pending.values()) reject(Object.assign(new Error('speech: the recognizer ended: ' + why), { code: 'voice-engine' }))
        pending.clear()
        resolve()
      }
      process_.once('error', error => end(error.message))
      process_.once('exit', (code, signal) => end(signal ?? code))
    })
    process_.on('message', ({ id, words }) => {
      pending.get(id)?.resolve(words)
      pending.delete(id)
      if (!pending.size && worker === mine) rest()
    })
    return mine
  }
  async function close() {
    const mine = worker
    if (!mine) return
    worker = null
    clearTimeout(idle)
    mine.process.kill('SIGKILL')
    await mine.gone
  }
  return {
    warm() { open(); rest() },
    transcribe(sound) {
      const { process: process_, pending } = open(), id = next++
      clearTimeout(idle)
      return new Promise((resolve, reject) => {
        const limit = setTimeout(() => process_.kill('SIGKILL'), limitMs)
        const settle = done => value => { clearTimeout(limit); done(value) }
        pending.set(id, { resolve: settle(resolve), reject: settle(reject) })
        // A process that is gone answers through its exit.
        process_.send({ id, sound }, () => {})
      })
    },
    close,
  }
}
