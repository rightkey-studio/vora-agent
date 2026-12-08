import { fork } from 'node:child_process'
import { calibrationKey, ENROLLMENT_MODEL } from './wake-calibration-config.js'

// Calibration owns a process: cancelling native inference must not abort the Host.
export class WakeCalibration {
  constructor({ id, config, deviceId, directory, onEnd, onProfile, createProcess = () => fork(new URL('./wake-calibration-process.js', import.meta.url), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'], serialization: 'advanced', env: { ...process.env, ORT_DISABLE_TELEMETRY: '1' } }) }) {
    this.key = calibrationKey(config); this.deviceId = deviceId; this.onEnd = onEnd; this.onProfile = onProfile; this.closed = false
    this.state = { id, phase: 'loading', entries: [], savedCount: 0, samples: [], step: 0, error: '', progress: 0 }
    this.child = createProcess()
    this.child.on('message', event => {
      if (this.closed) return
      if (event.type === 'state') {
        Object.assign(this.state, event.state)
        this.expectedSequence = null; this.sentFrames = 0
        this.deadline(this.state.phase === 'recording' ? 10000 : ['extracting', 'saving'].includes(this.state.phase) ? 60000 : 120000)
      }
      if (event.type === 'profile') {
        this.profile = { version: 3, model: ENROLLMENT_MODEL, deviceId, entries: event.entries, createdAt: Date.now() }
        Object.assign(this.state, { phase: 'saving', entries: event.entries.map(entry => ({ phrase: entry.phrase })), step: event.step, samples: event.samples, error: '' })
        this.deadline(60000)
        this.save()
      }
      if (event.type === 'error') this.stop(event.message)
    })
    this.child.on('error', () => this.stop('校准引擎异常，请重新开始。'))
    this.child.on('exit', () => { if (!this.released) this.stop('校准引擎提前退出，请重新开始。') })
    this.send({ type: 'initialize', config, directory })
    this.deadline(30000)
  }
  async save() {
    if (this.closed || !['saving', 'save-error'].includes(this.state.phase) || this.saving) return
    this.saving = true; this.state.phase = 'saving'; this.state.error = ''
    try {
      await this.onProfile(this)
      if (this.closed) return
      this.state.savedCount = this.profile.entries.length
      this.send({ type: 'saved' })
      if (this.state.step === 9) {
        this.released = true; this.closed = true; clearTimeout(this.timer)
        this.state.phase = 'complete'; this.onEnd?.()
      } else this.deadline(120000)
    } catch (error) {
      if (!this.closed) { this.state.phase = 'save-error'; this.state.error = '自动保存失败：' + error.message; this.deadline(120000) }
    } finally { this.saving = false }
  }
  deadline(ms) {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.stop('校准已超时，录音已清除，请重新开始。'), ms)
    this.timer.unref?.()
  }
  send(message) {
    if (this.closed || this.released) return
    try { this.child.send(message, error => { if (error && !this.released) this.stop('校准进程已断开，请重新开始。') }) }
    catch { this.stop('校准进程已断开，请重新开始。') }
  }
  record(step) {
    if (this.closed || this.state.phase !== 'ready' || step !== this.state.step) throw Error('请等待当前步骤完成')
    Object.assign(this.state, { phase: 'recording', error: '', progress: 0 })
    this.sentFrames = 0; this.expectedSequence = null; this.deadline(10000)
    this.send({ type: 'record', step })
  }
  push(audio, sequence) {
    if (this.closed || this.state.phase !== 'recording') return
    if (this.expectedSequence !== null && sequence !== this.expectedSequence) { this.stop('麦克风采样中断，请重新开始校准。'); return }
    this.expectedSequence = sequence + 1
    const limit = 350
    if (this.sentFrames >= limit) return
    this.sentFrames++
    this.state.progress = Math.min(1, this.sentFrames / limit)
    this.send({ type: 'frame', audio })
  }
  snapshot() { return structuredClone(this.state) }
  release() { this.released = true; this.child.kill() }
  stop(message = '') {
    if (this.closed) return
    this.closed = true; clearTimeout(this.timer); this.release(); this.profile = null
    this.state = { ...this.state, phase: message ? 'error' : 'cancelled', samples: [], result: undefined, error: message }
    this.onEnd?.()
  }
}
