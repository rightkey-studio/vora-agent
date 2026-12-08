import { spawn, execFile, fork, ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'
import { readFile, access } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { LOCAL_RUNTIME, KWS_MODEL, KWS_FILES } from './local-assets.js'
import { nativeSourceHash } from './native-build.js'
import { WakeTranscriber } from './wake-transcriber.js'
import { WakeCalibration } from './wake-calibration.js'
import { calibrationMatches } from './wake-calibration-config.js'
import { prepareWakeConfig } from './wake-keywords.js'

const execute = promisify(execFile)
export async function checkLocalAudio(directory = LOCAL_RUNTIME, { model = false } = {}) {
  if (process.platform !== 'darwin') throw new Error('本机语音待机当前需要 macOS')
  try {
    const build = JSON.parse(await readFile(join(directory, 'build.json'), 'utf8'))
    const hash = await nativeSourceHash()
    if (build.sourceHash !== hash || build.arch !== process.arch || build.model !== KWS_MODEL) throw new Error('stale')
    await access(join(directory, 'audio-bridge'))
    if (createHash('sha256').update(await readFile(join(directory, 'audio-bridge'))).digest('hex') !== build.binaryHash) throw new Error('invalid audio bridge')
    if (model) {
      // Invalid ONNX files can terminate the process inside the native addon, even in a Worker.
      for (const file of KWS_FILES) {
        if (createHash('sha256').update(await readFile(join(directory, KWS_MODEL, file))).digest('hex') !== build.modelHashes?.[file]) throw new Error('invalid model')
      }
    }
  } catch { throw new Error('本地音频组件未安装或需要更新，请在插件仓库运行 npm run setup:call-local') }
}
export async function inputDevices(directory = LOCAL_RUNTIME) {
  await checkLocalAudio(directory)
  const { stdout } = await execute(join(directory, 'audio-bridge'), ['--devices'], { timeout: 5000, maxBuffer: 64000 })
  return JSON.parse(stdout)
}

export class NativeAudio {
  constructor({ outputSampleRate = 24000, deviceId = '', wakeConfig = prepareWakeConfig(), maxBufferedSeconds = 120, onFrame, onLevel, onOutput, onError, onPlayed = () => {}, onWake = () => {}, onFailure = onError, onStandby = onError, directory = LOCAL_RUNTIME, createTranscriber = options => new WakeTranscriber(options), createCalibration = options => new WakeCalibration(options) }) {
    Object.assign(this, { outputSampleRate, deviceId, wakeConfig, baseWakeConfig: wakeConfig, maxBufferedSeconds, onFrame, onLevel, onOutput, onError, onPlayed, onWake, onFailure, onStandby, directory, createTranscriber, createCalibration })
    this.sources = new Map(); this.nextSource = 0; this.queuedSeconds = 0; this.queue = []; this.ring = []; this.closed = false
    this.wakeRequests = new Map(); this.nextWakeRequest = 0; this.wakeDetections = 0; this.lastWake = null; this.wakeProcessedFrames = 0
    this.mode = 'buffering'; this.wakeRevision = 0; this.workerPending = 0
    this.micOff = false; this.workerReady = false; this.resetCaptureHealth()
    this.playbackEpoch = 0; this.playbackMeterSupported = false; this.playbackMeter = null; this.playbackStartedAt = 0; this.outputMuted = false
    this.audioPriorityMode = 'idle'; this.audioPriority = { mode: 'idle', supported: false, applied: false }
  }
  async start() {
    await checkLocalAudio(this.directory)
    if (this.closed) return
    await this.startDetector()
    if (this.closed) return
    await this.startCapture()
    if (!this.closed) await this.configureWake(this.baseWakeConfig)
  }
  async startDetector() {
    await checkLocalAudio(this.directory, { model: true })
    if (this.closed) return
    this.worker = fork(new URL('./wake-worker.js', import.meta.url), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'], serialization: 'advanced', env: { ...process.env, ORT_DISABLE_TELEMETRY: '1' } })
    const ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('本地唤醒模型加载超时')), 15000)
      this.cancelReady = () => { clearTimeout(timer); reject(new Error('音频已关闭')) }
      this.worker.on('message', message => {
        if (this.closed) return
        if (message.type === 'configured') {
          const request = this.wakeRequests.get(message.requestId)
          if (request) { this.wakeRequests.delete(message.requestId); message.error ? request.reject(new Error(message.error)) : request.resolve() }
          return
        }
        if (message.type === 'ready') { this.workerReady = true; clearTimeout(timer); resolve(); this.setWakeMode(); return }
        if (message.revision !== this.wakeRevision) return
        if (message.type === 'processed') {
          this.workerPending = Math.max(0, this.workerPending - 1); this.wakeProcessedFrames++
          if (this.wakeTest?.status === 'running') this.wakeTest.processedFrames++
        }
        if (message.type === 'comparison' && this.wakeTest?.status === 'running') {
          const offset = (this.wakeTest.firstSequence || 0) * .02
          this.wakeTest.comparisons.push({ ...message.comparison, start: Math.max(0, message.comparison.start - offset), end: Math.max(0, message.comparison.end - offset) })
          if (this.wakeTest.comparisons.length > 40) this.wakeTest.comparisons.shift()
        }
        if (message.type === 'wake-blocked' && this.wakeTest?.status === 'running') { this.wakeTest.belowVolumeHits++; this.recordWakeDetection(message) }
        if (message.type === 'wake' && this.mode === 'standby' && !this.micOff) {
          this.detectedWake(message)
        }
      })
      this.worker.once('error', error => { clearTimeout(timer); reject(error); if (!this.closed) this.fail('本地唤醒引擎异常：' + error.message) })
      this.worker.once('exit', code => { clearTimeout(timer); if (!this.closed) { reject(new Error('本地唤醒引擎已退出')); this.fail('本地唤醒引擎已退出：' + code) } })
    })
    this.worker.send({ directory: join(this.directory, KWS_MODEL), config: this.wakeConfig }, error => { if (error && !this.closed) this.fail('本地唤醒进程已断开') })
    try { await ready } finally { this.cancelReady = null }
  }
  detectedWake(message) {
    if (this.closed || message.revision !== this.wakeRevision || this.mode !== 'standby' || this.micOff) return
    if (this.calibration && !this.calibration.closed) return
    if (this.wakeTest?.status === 'running') {
      this.recordWakeDetection(message)
      this.wakeTest.hits++; this.wakeTest.lastHit = { keyword: message.keyword, at: Date.now() }
      this.setWakeMode()
      return
    }
    this.lastWake = { keyword: message.keyword, at: Date.now() }; this.wakeDetections++
    this.mode = 'buffering'; this.wakeCaptured = true
    this.queue = this.ring.filter(frame => frame.sequence >= message.startSequence)
    this.ring = []; this.setWakeMode()
    this.onWake({ keyword: message.keyword })
  }
  recordWakeDetection(message) {
    const test = this.wakeTest
    if (!test || test.status !== 'running') return
    test.detections.push({ keyword: message.keyword, seconds: Number.isSafeInteger(message.sequence) && test.firstSequence !== undefined ? (message.sequence - test.firstSequence + 1) * .02 : test.frames * .02, inputLevel: message.inputLevel ?? 0, belowVolume: Boolean(message.belowVolume) })
    if (test.detections.length > 50) test.detections.shift()
  }
  async configureWake(base, { preserveCalibration = false } = {}) {
    if (this.closed) throw new Error('音频已关闭')
    const calibrated = calibrationMatches(base.calibration, this.actualDeviceId)
    const config = { ...base, calibrationApplied: calibrated }
    const signature = value => JSON.stringify([value.keywords, value.wakeMinDbfs, value.calibrationApplied === true ? value.calibration.entries : null])
    const changed = signature(this.wakeConfig) !== signature(config)
    if (changed) {
      if (!preserveCalibration) this.cancelCalibration('唤醒设置已改变，请重新校准。')
      this.stopWakeTest(undefined, '设置已改变，请重新测试', { finishTranscription: false })
      if (!this.workerReady) throw new Error('本地唤醒引擎尚未就绪')
      const requestId = ++this.nextWakeRequest
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { this.wakeRequests.delete(requestId); reject(new Error('唤醒词更新超时')) }, 15000)
        this.wakeRequests.set(requestId, { resolve: () => { clearTimeout(timer); resolve() }, reject: error => { clearTimeout(timer); reject(error) } })
        this.worker.send({ type: 'configure', requestId, config })
      })
      if (this.closed) throw new Error('音频已关闭')
    }
    this.baseWakeConfig = base; this.wakeConfig = config
    if (changed) this.setWakeMode()
  }
  startCalibration(id, onProfile) {
    if (this.closed || !this.workerReady || this.mode !== 'standby' || this.micOff || !this.actualDeviceId) throw Error('请先进入聆听模式并打开麦克风')
    if (this.calibration && !this.calibration.closed) throw Error('校准正在进行')
    this.clearWakeTest()
    this.calibration = this.createCalibration({ id, config: this.wakeConfig, deviceId: this.actualDeviceId, directory: this.directory, onProfile, onEnd: () => { this.ring = []; this.setWakeMode() } })
    this.ring = []; this.setWakeMode()
  }
  cancelCalibration(reason = '', id) {
    if (id && this.calibration?.state.id !== id) return
    this.calibration?.stop(reason)
    if (!reason) this.calibration = null
  }
  startWakeTest(id) {
    if (this.closed || !this.workerReady || this.mode !== 'standby' || this.micOff) throw new Error('请先进入聆听模式并打开麦克风')
    if (this.wakeTest?.status === 'running') throw new Error('唤醒测试正在进行')
    if (this.calibration && !this.calibration.closed) throw Error('请先完成或退出校准')
    this.transcriber?.close()
    this.setWakeMode()
    const test = { learned: this.wakeConfig.calibrationApplied, id, status: 'running', startedAt: Date.now(), endsAt: Date.now() + 15000, hits: 0, lastHit: null, peakLevel: 0, frames: 0, processedFrames: 0, belowVolumeHits: 0, detections: [], minDbfs: this.wakeConfig?.wakeMinDbfs ?? -60, transcription: { status: 'loading', segments: [], error: '' } }
    this.wakeTest = test
    test.comparisons = []
    try {
      this.transcriber = this.createTranscriber({ directory: this.directory, onEvent: event => {
        if (this.closed || this.wakeTest !== test || test.transcription.status === 'stopped') return
        const transcript = test.transcription
        if (event.type === 'ready') transcript.status = test.status === 'running' ? 'ready' : 'finishing'
        if (event.type === 'done') transcript.status = 'finished'
        if (event.type === 'error') { transcript.status = 'error'; transcript.error = event.message }
        if (event.type === 'segment') {
          const index = transcript.segments.findIndex(segment => segment.id === event.id)
          if (index >= 0) transcript.segments[index] = event
          else if (transcript.segments.length < 40) transcript.segments.push(event)
        }
      } })
    } catch { test.transcription = { status: 'error', segments: [], error: '无法启动本地转写，唤醒检测仍继续。' } }
    this.wakeTestTimer = setTimeout(() => this.stopWakeTest(id, '测试已结束'), 15000)
    this.wakeTestTimer.unref?.()
  }
  stopWakeTest(id, reason = '测试已停止', { finishTranscription = true } = {}) {
    if (!this.wakeTest || (id && this.wakeTest.id !== id)) return
    if (finishTranscription) {
      this.transcriber?.finish()
      if (['loading', 'ready'].includes(this.wakeTest.transcription.status)) this.wakeTest.transcription.status = 'finishing'
    } else {
      this.transcriber?.close()
      if (!['finished', 'error'].includes(this.wakeTest.transcription.status)) this.wakeTest.transcription.status = 'stopped'
    }
    if (this.wakeTest.status !== 'running') return
    clearTimeout(this.wakeTestTimer)
    Object.assign(this.wakeTest, { status: 'finished', reason, endedAt: Date.now() })
    // Fence late decoder results so test speech cannot become a normal wake.
    this.setWakeMode()
    this.ring = []
  }
  clearWakeTest(id) {
    if (id && this.wakeTest?.id !== id) return
    this.stopWakeTest(id, '测试页面已离开', { finishTranscription: false })
    this.wakeTest = null; this.transcriber = null
  }
  publicWake() {
    const { keywords, calibration, calibrationApplied, ...wake } = this.wakeConfig
    return calibrationApplied ? { ...wake, source: 'recorded', names: calibration.entries.map(entry => entry.phrase), phrases: calibration.entries.map(entry => entry.phrase), hint: calibration.entries[0].phrase, exampleCounts: calibration.entries.map(entry => entry.examples.length) } : { ...wake, ...(calibration?.version === 2 ? { warning: '旧录入只保存了文字。请重新录入三遍，以启用声音匹配；当前使用文字设置。' } : {}) }
  }
  wakeSnapshot() {
    const level = !this.closed && !this.micOff && Date.now() - this.lastFrameAt <= 500 ? this.inputLevel || 0 : 0
    return { wake: this.publicWake(), wakeTest: this.wakeTest ? structuredClone(this.wakeTest) : null, wakeCalibration: this.calibration?.snapshot() || null, wakeCalibrated: this.wakeConfig?.calibrationApplied === true, wakeInputLevel: level, wakeReady: !this.closed && this.workerReady }
  }
  async startCapture() {
    this.child = spawn(join(this.directory, 'audio-bridge'), [], { stdio: ['pipe', 'pipe', 'pipe'] })
    this.child.stdin.on('error', () => { if (!this.closed) this.fail('本机音频连接已断开') })
    this.child.stderr.on('data', () => {})
    this.lines = createInterface({ input: this.child.stdout })
    this.lines.on('line', line => {
      if (this.closed) return
      try { if (line.length > 1400000) throw new Error('过大的音频事件'); this.receive(JSON.parse(line)) }
      catch (error) { this.fail('本机音频数据异常：' + error.message) }
    })
    this.child.once('error', error => this.fail('无法启动本机音频：' + error.message))
    this.child.once('exit', () => { if (!this.closed) this.fail('本机音频组件已退出') })
    await this.startDevice(this.deviceId)
    this.healthTimer = setInterval(() => {
      if (!this.closed && !this.startWaiter && !this.recovering && (this.deviceChanged || (!this.micOff && Date.now() - (this.lastFrameAt || this.captureStartedAt) > 5000))) {
        this.recovering = this.resume().catch(error => this.fail('麦克风恢复失败：' + error.message)).finally(() => { this.recovering = null })
      }
    }, 2000)
  }
  fail(message) { if (this.closed) return; this.startWaiter?.reject(new Error(message)); this.startWaiter = null; this.onFailure(message) }
  startDevice(deviceId) {
    if (this.closed) throw new Error('音频已关闭')
    if (this.startWaiter) throw new Error('麦克风正在切换')
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.startWaiter = null; reject(new Error('麦克风启动超时，请检查系统权限与输入设备')) }, 15000)
      this.startWaiter = { resolve: () => { clearTimeout(timer); resolve() }, reject: error => { clearTimeout(timer); reject(error) } }
      this.setWakeMode()
      this.audioPriority = { mode: 'idle', supported: false, applied: false }
      this.send({ type: 'start', deviceId, outputSampleRate: this.outputSampleRate, meterEpoch: this.invalidatePlaybackMeter(), audioPriority: this.audioPriorityMode, microphoneOff: this.micOff, outputMuted: this.outputMuted })
    })
  }
  send(event) {
    if (this.closed || !this.child?.stdin.writable) return
    if (this.child.stdin.writableLength > 2 * 1024 * 1024) throw new Error('本机音频处理积压')
    this.child.stdin.write(JSON.stringify(event) + '\n')
  }
  receive(event) {
    if (this.closed) return
    if (event.type === 'ready' || event.type === 'capture-configured') {
      if (event.type === 'ready' && !this.startWaiter) return
      this.playbackMeterSupported = event.playbackMeterSupported === true; this.playbackMeter = null
      this.microphoneName = event.microphone; this.echoCancellation = event.echoCancellation
      this.echoCancellationEngine = event.echoCancellationEngine || (event.echoCancellation ? 'apple-voice-processing' : 'none')
      this.echoMetrics = null
      if (this.actualDeviceId && this.actualDeviceId !== event.deviceId) this.cancelCalibration('麦克风已改变，请重新校准。')
      this.actualDeviceId = event.deviceId; this.hardwareSampleRate = event.hardwareSampleRate
      this.captureSampleRate = event.captureSampleRate; this.captureChannels = event.captureChannels
      this.receiveAudioPriority(event.audioPriority)
      this.resetCaptureHealth(); this.deviceChanged = false
      if (event.type === 'ready') { this.startWaiter?.resolve(); this.startWaiter = null }
      return
    }
    if (event.type === 'error') {
      if (this.startWaiter) { this.startWaiter.reject(new Error(event.message)); this.startWaiter = null }
      else this.fail(event.message)
      return
    }
    if (event.type === 'device-changed') { this.cancelCalibration('麦克风已断开，请重新校准。'); this.deviceChanged = true; return }
    if (event.type === 'audio-priority') { this.receiveAudioPriority(event.priority); return }
    if (event.type === 'echo-metrics') {
      if (this.echoCancellation && event.engine === 'webrtc-aec3' && Number.isFinite(event.returnLossEnhancement) && Number.isFinite(event.delayMs) && event.delayMs >= 0) this.echoMetrics = { delayMs: event.delayMs, returnLossEnhancement: event.returnLossEnhancement, at: Date.now() }
      return
    }
    if (event.type === 'playback-meter') {
      if (this.playbackMeterSupported && event.epoch === this.playbackEpoch && Number.isFinite(event.level) && event.level >= 0 && event.level <= 1 && Number.isFinite(event.time) && event.time >= this.playbackStartedAt && Math.abs(Date.now() - event.time) <= 500) this.playbackMeter = { level: event.level, time: event.time }
      return
    }
    if (event.type === 'played') {
      const source = this.sources.get(event.id)
      if (!source) return
      this.sources.delete(event.id); this.queuedSeconds -= source.seconds
      if (!this.sources.size) this.onOutput(0)
      this.onPlayed(event.id)
      return
    }
    if (event.type !== 'frame' || this.startWaiter) return
    const audio = Buffer.from(event.audio, 'base64')
    if (audio.length !== 640 || !Number.isSafeInteger(event.sequence) || !Number.isFinite(event.time) || !Number.isFinite(event.level) || event.level < 0 || event.level > 1) throw new Error('麦克风帧格式错误')
    if (event.time < this.captureStartedAt || Date.now() - event.time > 250) { this.droppedFrames++; return }
    this.lastFrameAt = Date.now(); this.capturedFrames++
    if (this.micOff) return
    this.peakLevel = Math.max(this.peakLevel, event.level)
    if (event.level > 0) this.lastSignalAt = this.lastFrameAt
    const frame = { audio, sequence: event.sequence, level: event.level, time: event.time }
    this.inputLevel = event.level
    if (this.calibration && !this.calibration.closed) { this.calibration.push(audio, event.sequence); this.onLevel(event.level); return }
    if (this.wakeTest?.status === 'running') {
      this.wakeTest.frames++; this.wakeTest.peakLevel = Math.max(this.wakeTest.peakLevel, event.level)
      this.wakeTest.firstSequence ??= event.sequence
      this.transcriber?.push(audio)
    }
    this.onLevel(event.level)
    if (this.mode === 'standby') {
      this.ring.push(frame); if (this.ring.length > 500) this.ring.shift()
      if (this.workerPending > (this.wakeConfig.calibrationApplied ? 150 : 25)) { this.setWakeMode(); this.droppedFrames++; return }
      this.workerPending++; this.worker.send({ type: 'frame', revision: this.wakeRevision, sequence: frame.sequence, audio })
    } else {
      this.queue.push(frame)
      if (this.queue.length > 500) { this.standby(true); this.onStandby('连接时间过长，首句缓存已达到上限，请重新唤醒后再说'); return }
      if (this.mode === 'streaming') this.pump()
    }
  }
  setWakeMode() {
    this.wakeRevision++; this.workerPending = 0
    if (this.workerReady) this.worker.send({ type: 'mode', revision: this.wakeRevision, enabled: this.mode === 'standby' && !this.micOff && !this.startWaiter && !(this.calibration && !this.calibration.closed) })
  }
  standby(value) {
    if (value && this.mode === 'standby') return
    this.stopWakeTest(undefined, '聆听模式已改变', { finishTranscription: false })
    this.cancelCalibration('聆听模式已改变，请重新校准。')
    this.mode = value ? 'standby' : 'buffering'
    if (value || !this.wakeCaptured) this.queue = []
    if (value) this.wakeCaptured = false
    this.ring = []
    clearTimeout(this.pumpTimer); this.pumpTimer = null; this.nextFrameAt = null; this.setWakeMode()
  }
  uplink(enabled) {
    if (!enabled) { clearTimeout(this.pumpTimer); this.pumpTimer = null; return }
    this.stopWakeTest(undefined, '已进入对话', { finishTranscription: false })
    this.cancelCalibration('已进入对话，校准已停止。')
    this.mode = 'streaming'; this.wakeCaptured = false; this.setWakeMode(); this.pump()
  }
  pump() {
    if (this.closed || this.micOff || this.mode !== 'streaming' || this.pumpTimer || !this.queue.length) return
    this.nextFrameAt ??= performance.now()
    this.pumpTimer = setTimeout(() => {
      this.pumpTimer = null
      if (this.closed || this.micOff || this.mode !== 'streaming') return
      const now = performance.now()
      if (now - this.nextFrameAt > 250) {
        const fresh = this.queue.filter(frame => Date.now() - frame.time <= 250)
        this.droppedFrames += this.queue.length - fresh.length
        this.queue = fresh; this.nextFrameAt = now
      }
      const frame = this.queue.shift()
      if (frame) {
        this.lastUplinkFrameAgeMs = Math.max(0, Date.now() - frame.time)
        this.onFrame(frame.audio.buffer.slice(frame.audio.byteOffset, frame.audio.byteOffset + frame.audio.byteLength))
      }
      // Deadlines follow the PCM clock: rebasing every callback accumulates its lateness.
      // A suspended Host drops stale input above instead of replaying a burst on resume.
      this.nextFrameAt = this.queue.length ? this.nextFrameAt + 20 : null
      this.pump()
    }, Math.max(0, this.nextFrameAt - performance.now()))
  }
  play(encoded) {
    const data = Buffer.from(encoded, 'base64')
    if (!data.length || data.length % 4 || data.length > 960000) throw new Error('音频数据格式错误')
    let energy = 0
    for (let i = 0; i < data.length; i += 4) { const value = data.readFloatLE(i); if (!Number.isFinite(value)) throw new Error('音频采样无效'); energy += Math.min(1, Math.max(-1, value)) ** 2 }
    const seconds = data.length / (this.outputSampleRate * 4), queuedSeconds = this.queuedSeconds + seconds
    if (queuedSeconds > this.maxBufferedSeconds) throw Object.assign(new Error('播报超过缓冲上限，已停止本段，继续聆听'), { code: 'AUDIO_BACKLOG', queuedSeconds, limitSeconds: this.maxBufferedSeconds })
    const id = ++this.nextSource
    if (!this.sources.size) { this.playbackMeter = null; this.playbackStartedAt = Date.now() }
    this.sources.set(id, { seconds }); this.queuedSeconds = queuedSeconds
    this.send({ type: 'play', id, audio: encoded }); this.onOutput(Math.sqrt(energy / (data.length / 4)))
    return id
  }
  invalidatePlaybackMeter() { this.playbackMeter = null; this.playbackStartedAt = Date.now(); return ++this.playbackEpoch }
  setAudioPriority(mode) {
    if (!['idle', 'listening', 'speaking'].includes(mode)) throw new Error('无效音频优先级')
    if (this.closed || this.audioPriorityMode === mode) return
    this.audioPriorityMode = mode
    this.send({ type: 'audio-priority', mode })
  }
  receiveAudioPriority(priority) {
    this.audioPriority = { mode: 'idle', supported: false, applied: false }
    if (!priority || !['idle', 'listening', 'speaking'].includes(priority.mode)) return
    const supported = priority.supported === true
    const validConfiguration = priority.voiceProcessing === (priority.mode !== 'idle') && priority.duckingLevel === (priority.mode === 'idle' ? 0 : 30) && priority.advanced === (priority.mode === 'listening')
    this.audioPriority = { mode: priority.mode, supported, applied: supported && priority.applied === true && validConfiguration, ...(supported ? { voiceProcessing: priority.voiceProcessing, advanced: priority.advanced, duckingLevel: priority.duckingLevel } : {}) }
  }
  clear() { this.sources.clear(); this.queuedSeconds = 0; this.send({ type: 'clear', meterEpoch: this.invalidatePlaybackMeter() }); this.onOutput(0) }
  mute(muted) { this.outputMuted = muted; this.send({ type: 'mute', muted, meterEpoch: this.invalidatePlaybackMeter() }) }
  playbackSnapshot(now = Date.now()) {
    const fresh = !this.closed && !this.outputMuted && this.sources.size > 0 && this.playbackMeter && Math.abs(now - this.playbackMeter.time) <= 500
    return { playbackLevel: fresh ? this.playbackMeter.level : 0, playbackLevelAt: fresh ? this.playbackMeter.time : 0, playbackMeterSupported: this.playbackMeterSupported }
  }
  async microphone(off, deviceId = this.deviceId, { forceRestart = false } = {}) {
    if (this.restarting) await this.restarting
    if (this.closed) throw new Error('音频已关闭')
    this.stopWakeTest(undefined, '麦克风状态已改变', { finishTranscription: false })
    this.cancelCalibration('麦克风状态已改变，请重新校准。')
    // A selected identifier can remain unchanged while the native route has
    // disappeared, or while the system-default route has changed. In both
    // cases selecting that same row must rebuild the capture engine.
    const needsRestart = forceRestart || deviceId !== this.deviceId || (deviceId !== '' && this.actualDeviceId !== deviceId)
    if (needsRestart) {
      const previous = this.deviceId
      this.queue = []; this.ring = []; this.setWakeMode(); this.clear()
      try { await this.startDevice(deviceId); if (this.closed) throw new Error('音频已关闭'); this.deviceId = deviceId; await this.configureWake(this.baseWakeConfig) }
      catch (error) {
        if (!this.closed) { try { await this.startDevice(previous) } catch (failure) { this.fail('麦克风恢复失败：' + failure.message) } }
        throw error
      }
    }
    if (this.micOff !== off) this.resetCaptureHealth()
    this.micOff = off; this.queue = []; this.ring = []; this.setWakeMode(); this.send({ type: 'microphone', off })
    if (off) { this.onLevel(0); clearTimeout(this.pumpTimer); this.pumpTimer = null }
  }
  resetCaptureHealth() {
    this.captureStartedAt = Date.now(); this.lastFrameAt = 0; this.lastSignalAt = 0
    this.capturedFrames = 0; this.droppedFrames = 0; this.peakLevel = 0; this.lastUplinkFrameAgeMs = null
  }
  diagnostics() { return { context: this.closed ? 'closed' : 'running', sampleRate: 16000, microphone: this.microphoneName, deviceId: this.actualDeviceId, hardwareSampleRate: this.hardwareSampleRate, captureSampleRate: this.captureSampleRate, captureChannels: this.captureChannels, track: this.closed ? 'ended' : 'live', trackMuted: this.micOff, capturedFrames: this.capturedFrames, droppedFrames: this.droppedFrames, lastFrameAgeMs: this.lastFrameAt ? Date.now() - this.lastFrameAt : null, lastSignalAgeMs: this.lastSignalAt ? Date.now() - this.lastSignalAt : null, peakLevel: this.peakLevel, echoCancellation: this.echoCancellation, echoCancellationEngine: this.echoCancellationEngine, echoMetrics: this.echoMetrics, audioPriority: { ...this.audioPriority, requested: this.audioPriorityMode }, wakeReady: this.workerReady, wakeProcessedFrames: this.wakeProcessedFrames, wakeDetections: this.wakeDetections, lastWake: this.lastWake, wakeWords: this.wakeConfig?.names, wakeSource: this.wakeConfig?.source, mode: this.mode, queuedInputSeconds: this.queue.length * .02, lastUplinkFrameAgeMs: this.lastUplinkFrameAgeMs } }
  inputWarning() {
    if (this.closed || this.micOff || this.startWaiter) return ''
    if (Date.now() - (this.lastFrameAt || this.captureStartedAt) > 5000) return '未收到麦克风采样，请重新连接输入设备'
    if (this.capturedFrames && Date.now() - (this.lastSignalAt || this.captureStartedAt) > 5000) return '麦克风采样全为零，请检查所选输入设备和系统麦克风静音'
    return ''
  }
  resume() {
    if (this.closed) return Promise.resolve()
    if (this.restarting) return this.restarting
    this.stopWakeTest(undefined, '麦克风正在重连', { finishTranscription: false })
    this.cancelCalibration('麦克风正在重连，请重新校准。')
    this.restarting = (async () => {
      this.clear(); this.queue = []; this.ring = []; this.setWakeMode()
      await this.startDevice(this.deviceId)
      if (this.closed) return
      await this.configureWake(this.baseWakeConfig)
      this.setWakeMode()
      this.send({ type: 'microphone', off: this.micOff }); this.deviceChanged = false
    })().finally(() => { this.restarting = null })
    return this.restarting
  }
  async close() {
    if (this.closed) return
    this.stopWakeTest(undefined, '语音已关闭', { finishTranscription: false })
    this.cancelCalibration()
    // A broken or congested command pipe must not leave the native engine ducking other audio.
    try { this.setAudioPriority('idle'); this.clear(); this.send({ type: 'stop' }) } catch {}
    this.closed = true; this.audioPriorityMode = 'idle'; this.sources.clear(); this.queuedSeconds = 0
    this.audioPriority = { mode: 'idle', supported: false, applied: false }
    this.cancelReady?.(); clearInterval(this.healthTimer)
    for (const request of this.wakeRequests.values()) request.reject(new Error('音频已关闭'))
    this.wakeRequests.clear()
    this.startWaiter?.reject(new Error('音频已关闭')); this.startWaiter = null
    clearTimeout(this.pumpTimer); this.queue = []; this.ring = []
    this.lines?.close(); this.child?.stdin.end()
    if (this.child?.pid && this.child.exitCode === null && this.child.signalCode === null) {
      const child = this.child, timer = setTimeout(() => child.kill('SIGKILL'), 1000)
      await new Promise(resolve => child.once('exit', resolve)); clearTimeout(timer)
    }
    if (this.worker instanceof ChildProcess && this.worker.exitCode === null && this.worker.signalCode === null) {
      const child = this.worker, timer = setTimeout(() => child.kill('SIGKILL'), 3000)
      await new Promise(resolve => { child.once('exit', resolve); if (child.connected) child.send({ type: 'close' }, () => {}) })
      clearTimeout(timer)
    } else if (!(this.worker instanceof ChildProcess)) await this.worker?.terminate()
    this.workerReady = false
  }
}
