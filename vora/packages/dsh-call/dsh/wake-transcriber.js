import { Worker } from 'node:worker_threads'
import { LOCAL_RUNTIME } from './local-assets.js'

// A test owns this worker. Its PCM and transcripts never enter the call ledger.
export class WakeTranscriber {
  constructor({ directory = LOCAL_RUNTIME, onEvent, createWorker = options => new Worker(new URL('./wake-transcriber-worker.js', import.meta.url), options) }) {
    this.onEvent = onEvent; this.closed = false; this.frames = 0
    this.worker = createWorker({ workerData: { directory } })
    this.worker.on('message', event => {
      if (this.closed) return
      this.onEvent(event)
      if (event.type === 'done' || event.type === 'error') this.close()
    })
    this.worker.on('error', () => this.fail('本地转写引擎异常，唤醒检测仍继续。'))
    this.worker.on('exit', () => { if (!this.closed) this.fail('本地转写提前结束，唤醒检测仍继续。') })
    this.timer = setTimeout(() => this.fail('本地转写超时，已释放测试资源。'), 30000)
    this.timer.unref?.()
  }
  push(audio) {
    if (this.closed || this.finishing) return
    if (++this.frames > 750) return
    this.worker.postMessage({ type: 'frame', audio })
  }
  finish() {
    if (this.closed || this.finishing) return
    this.finishing = true
    this.worker.postMessage({ type: 'finish' })
  }
  fail(message) { if (!this.closed) { this.onEvent({ type: 'error', message }); this.close() } }
  close() {
    if (this.closed) return
    this.closed = true; clearTimeout(this.timer)
    if (this.worker instanceof Worker && this.worker.threadId !== -1) this.worker.postMessage({ type: 'close' })
    else this.worker.terminate().catch(() => {})
  }
}
