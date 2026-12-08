import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { COMPANION_PROTOCOL, CONTROL_ENDPOINTS, decodeMessage, sameRun } from './protocol.js'

import { verifyCompanion, prepareCompanion } from './artifact.js'
export { SOURCE, verifyCompanion } from './artifact.js'
export class CompanionManager {
  constructor({ local, presentation, settings, directory, pageURL, desktop = process.platform === 'darwin' && Boolean(process.versions.electron), launch = spawn, verify = verifyCompanion, prepare = prepareCompanion, openUI = () => spawn('/usr/bin/open', ['dsh://open'], { stdio: 'ignore' }).unref(), now = Date.now }) {
    Object.assign(this, { local, presentation, settings, directory, pageURL, desktop, launch, verify, prepare, openUI, now })
    this.requiresRecovery = false; this.process = null; this.closed = false; this.phase = 'app'; this.reason = ''; this.config = { characterEnabled: true, presentationMode: 'auto' }
    this.crashes = []; this.sequence = 0; this.generation = randomUUID(); this.commands = new Map(); this.intent = null; this.immersive = null; this.hidden = false
    this.lastCommandSequence = 0; this.lastSettingsAt = 0; this.pending = null; this.timer = setInterval(() => this.tick().catch(error => this.fail(error)), 250); this.timer.unref?.()
  }
  fail(error) { this.reason = error.message || String(error) }
  state() {
    const immersive = this.immersive?.expiresAt > this.now()
    return { protocol: COMPANION_PROTOCOL, generation: this.generation, phase: this.phase, reason: this.reason, systemSupported: this.desktop, systemAvailable: this.phase === 'running', canRecover: this.desktop, hidden: this.hidden, immersive, visible: this.phase === 'running' && !this.hidden && !immersive, characterEnabled: this.config.characterEnabled, presentationMode: this.config.presentationMode,
      presentation: this.presentation.snapshot(),
      uiRequest: this.intent && this.intent.expiresAt > this.now() ? { ...this.intent } : null }
  }
  setHidden(hidden) {
    if (typeof hidden !== 'boolean') throw Error('悬浮窗口显示状态无效')
    this.hidden = hidden; this.publish(); return this.state()
  }
  async ensureRunning(signal) {
    signal?.throwIfAborted()
    if (!this.desktop) throw Error('当前环境不支持系统级语音助手')
    await this.ensure({ retry: ['fallback', 'blocked'].includes(this.phase) })
    const deadline = Date.now() + 11000
    while (!this.closed && ['preparing', 'starting'].includes(this.phase) && Date.now() < deadline) await delay(50, undefined, { signal })
    signal?.throwIfAborted()
    if (this.closed || this.phase !== 'running') throw Error(this.reason || (this.config.presentationMode === 'app' ? '当前设置使用应用内悬浮，请先启用系统悬浮' : '系统级语音助手尚未就绪，请稍后重试'))
  }
  async ensure(payload = {}) {
    if (this.closed) throw Error('桌面悬浮服务已关闭')
    this.config = await this.settings()
    const system = this.config.presentationMode === 'system' || this.config.presentationMode === 'auto' && this.desktop
    if (!system || !this.desktop) {
      await this.stop()
      this.requiresRecovery = false
      this.phase = 'app'; this.reason = system ? '当前桌面版本暂不支持桌面悬浮' : ''
      return this.state()
    }
    if (this.pending) { await this.pending; return this.state() }
    if (this.process && this.phase === 'starting') return this.state()
    if (payload.retry !== true && (this.phase === 'blocked' || this.requiresRecovery)) return this.state()
    if (payload.retry === true || !this.process) {
      this.pending = Promise.resolve().then(async () => {
        if (payload.retry === true) {
          await this.stop(); this.crashes = []; this.reason = ''; this.requiresRecovery = false
        }
        await this.start()
      }).catch(error => {
        if (!this.closed && this.config.presentationMode !== 'app') {
          this.phase = 'fallback'; this.requiresRecovery = true; this.fail(error)
        }
      }).finally(() => { this.pending = null })
    }
    await this.pending
    return this.state()
  }
  async start() {
    if (this.closed || !this.desktop || this.config.presentationMode === 'app') return
    this.phase = 'preparing'; this.reason = ''
    let binary
    try { binary = await this.verify(this.directory) }
    catch {
      await this.prepare(this.directory)
      binary = await this.verify(this.directory)
    }
    if (this.closed || !this.desktop || this.config.presentationMode === 'app') return
    const parsed = new URL(this.pageURL)
    if (parsed.protocol !== 'http:' || parsed.hostname !== '127.0.0.1') throw Error('悬浮页面必须使用实际本机地址')
    const child = this.launch(binary, [], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, DSH_COMPANION_PROTOCOL: COMPANION_PROTOCOL } })
    this.process = child; this.phase = 'starting'; this.commands.clear(); this.lastMetrics = null; this.lastTest = null; this.lastCommandSequence = 0; this.generation = randomUUID(); this.sequence = 0
    let hello = false, buffer = '', intentional = false
    const deadline = setTimeout(() => { if (this.phase !== 'running' && this.process === child) { this.reason = '系统悬浮页面初始化超时'; child.kill() } }, 10000); deadline.unref?.()
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })
    // Protocol reads are bounded before parsing, including unterminated lines.
    child.stdout.on('data', data => { buffer += data.toString(); const index = buffer.lastIndexOf('\n'); if (index >= 0) buffer = buffer.slice(index + 1); if (Buffer.byteLength(buffer) > 1048576) { this.reason = '悬浮程序消息超过限制'; child.kill() } })
    child.stdin.on('error', error => { if (this.process === child) { this.fail(error); child.kill() } })
    child.stderr.on('data', () => {})
    const exited = error => {
      if (error && this.process === child) this.fail(error)
      clearTimeout(deadline); lines.close()
      if (this.process !== child) return
      this.process = null; this.immersive = null; this.intent = null
      if (intentional || this.closed) return
      this.crashes = [...this.crashes.filter(time => this.now() - time < 60000), this.now()]
      this.phase = this.crashes.length >= 3 ? 'blocked' : 'fallback'
      this.reason = this.phase === 'blocked' ? '系统悬浮程序在一分钟内异常退出三次，已停止自动重启' + (this.reason ? '：' + this.reason : '') : this.reason || '系统悬浮程序异常退出，已恢复应用内浮层'
      if (this.phase !== 'blocked') { const retry = setTimeout(() => this.ensure().catch(error => this.fail(error)), 1000); retry.unref?.() }
    }
    child.once('error', exited)
    child.once('exit', () => exited())
    child.stopCompanion = () => { intentional = true; child.stdin.end(); const timer = setTimeout(() => child.kill(), 1500); timer.unref?.(); child.once('exit', () => clearTimeout(timer)) }
    lines.on('line', line => {
      if (this.process !== child) return
      try {
        const message = decodeMessage(line)
        if (message.type === 'hello') {
          if (hello) throw Error('悬浮程序重复握手')
          hello = true
          this.send({ type: 'initialize', pageURL: this.pageURL, position: this.presentation.snapshot().systemPosition })
        } else if (!hello) throw Error('悬浮程序尚未握手')
        else if (message.type === 'ready') { clearTimeout(deadline); this.phase = 'running'; this.reason = ''; this.publish() }
        else if (message.type === 'control') this.control(message).catch(error => this.fail(error))
        else if (message.type === 'ui') this.requestUI().catch(error => this.fail(error))
        else if (message.type === 'main') this.openUI()
        else if (message.type === 'view') this.presentation.update({ patch: { ...(Number.isFinite(message.scale) ? { appScale: message.scale } : {}), ...(typeof message.model === 'string' ? { view: { model: message.model } } : {}) } }).catch(error => this.fail(error))
        else if (message.type === 'position') this.presentation.update({ patch: { systemPosition: message.position } }).catch(error => this.fail(error))
        else if (message.type === 'visibility') this.setHidden(message.hidden)
        else if (message.type === 'failed') { this.reason = message.reason || '原生页面已终止'; child.kill() }
        else if (message.type === 'metrics') { if (message.value?.testResult !== undefined || message.value?.screenshot !== undefined) this.lastTest = message.value; else this.lastMetrics = message.value }
      } catch (error) { this.fail(error); child.kill() }
    })
  }
  send(message) { if (this.process?.stdin.writable) this.process.stdin.write(JSON.stringify({ protocol: COMPANION_PROTOCOL, ...message }) + '\n') }
  publish() {
    if (!this.process || this.phase !== 'running') return
    const voice = this.local.state({})
    this.send({ type: 'snapshot', generation: this.generation, sequence: ++this.sequence, voice: { ...voice, events: [] }, presentation: this.presentation.snapshot(), config: this.config, visible: this.state().visible, reason: this.reason })
  }
  async control(message) {
    const child = this.process, generation = this.generation
    if (typeof message.id !== 'string' || !/^[0-9]{1,12}$/.test(message.id)) throw Error('悬浮控制标识无效')
    if (!this.commands.has(message.id)) {
      const index = Number(message.id)
      if (index <= this.lastCommandSequence) { this.send({ type: 'receipt', id: message.id, ok: false, error: '控制标识已过期，请核对当前状态' }); return }
      this.lastCommandSequence = index
      if (this.commands.size >= 128) this.commands.delete(this.commands.keys().next().value)
      const execute = async () => {
        try {
          if (!CONTROL_ENDPOINTS.has(message.endpoint)) throw Error('系统窗口不支持此操作，请在 DSH 页面处理')
          if (message.generation !== this.generation || !sameRun(message.run, this.local.state({}).run)) throw Error('通话状态已更新，请读取状态后重新操作')
          const payload = message.payload || {}
          const allowedKeys = message.endpoint === 'voice/start' || message.endpoint === 'voice/attention' ? ['attention'] : message.endpoint === 'voice/select-microphone' ? ['deviceId'] : []
          if (Object.keys(payload).some(key => !allowedKeys.includes(key))) throw Error('悬浮控制参数无效')
          if (message.endpoint === 'voice/select-microphone' && (typeof payload.deviceId !== 'string' || payload.deviceId.length > 512)) throw Error('输入设备无效')
          const value = await this.local.handle(message.endpoint, payload)
          // Device enumeration returns an array. State snapshots need their
          // event queue stripped before crossing into the native window.
          const response = Array.isArray(value) ? value : value && typeof value === 'object' ? { ...value, events: [] } : value
          return { type: 'receipt', id: message.id, ok: true, value: response }
        } catch (error) { return { type: 'receipt', id: message.id, ok: false, error: error.message } }
      }
      this.commands.set(message.id, execute())
    }
    const receipt = await this.commands.get(message.id)
    if (this.process === child && this.generation === generation) this.send(receipt)
    this.publish()
  }
  async requestUI() {
    if (this.intent && this.intent.expiresAt > this.now()) return
    this.intent = { id: randomUUID(), token: randomUUID(), expiresAt: this.now() + 15000, owner: null }
    await this.openUI(); this.publish()
  }
  ack(payload) {
    const intent = this.intent
    if (!intent || payload.id !== intent.id || payload.token !== intent.token || intent.expiresAt <= this.now() || typeof payload.clientId !== 'string') throw Error('界面请求已过期')
    if (intent.owner && intent.owner !== payload.clientId) throw Error('界面请求已由另一个测试客户端处理')
    if (payload.stage === 'claim') intent.owner = payload.clientId
    else if (payload.stage === 'open' && intent.owner === payload.clientId) { this.immersive = { clientId: payload.clientId, expiresAt: this.now() + 5000 }; this.intent = null }
    else throw Error('界面请求确认顺序错误')
    this.publish(); return this.state()
  }
  heartbeat(payload) {
    if (typeof payload.clientId !== 'string' || payload.clientId.length > 80) throw Error('界面身份无效')
    if (payload.immersive === true) {
      if (!this.immersive || this.immersive.clientId === payload.clientId || this.immersive.expiresAt <= this.now()) this.immersive = { clientId: payload.clientId, expiresAt: this.now() + 5000 }
    } else if (this.immersive?.clientId === payload.clientId) this.immersive = null
    this.publish(); return this.state()
  }
  async tick() {
    if (this.closed) return
    if (this.now() - this.lastSettingsAt >= 2000) { this.lastSettingsAt = this.now(); await this.ensure() }
    if (this.intent?.expiresAt <= this.now()) this.intent = null
    if (this.immersive?.expiresAt <= this.now()) this.immersive = null
    this.publish()
  }
  async stop() {
    const child = this.process
    if (!child) return
    this.process = null
    await new Promise(resolve => {
      const deadline = setTimeout(() => { child.kill('SIGKILL'); resolve() }, 2000)
      child.once('exit', () => { clearTimeout(deadline); resolve() })
      child.stopCompanion()
    })
  }
  async close() { this.closed = true; clearInterval(this.timer); await this.pending; await this.stop() }
}
