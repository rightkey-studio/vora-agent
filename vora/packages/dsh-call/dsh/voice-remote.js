export class VoiceRemote {
  constructor(rpc) {
    this.rpc = rpc; this.listeners = new Set(); this.disposed = false; this.run = null; this.pageReady = false; this.bootstrapInstance = null
    this.state = { phase: 'idle', attention: 'conversation', error: '', microphoneId: '', microphoneName: '', localLevel: 0, remoteLevel: 0, tasks: [], taskCounts: { active: 0, pendingNotification: 0 }, local: true }
    this.ready = this.attach().catch(error => this.update({ error: error.message, connectionUnavailable: true }))
    this.timer = setInterval(() => this.poll(), 250)
  }
  subscribe = fn => { this.listeners.add(fn); return () => this.listeners.delete(fn) }
  snapshot = () => this.state
  update(patch) { this.state = { ...this.state, ...patch }; for (const fn of this.listeners) fn() }
  valid(run) { return Boolean(run && this.run === run && !this.disposed && !run.canceled && this.surfaceOwned) }
  async attach() {
    if (this.attaching) return this.attaching
    this.attaching = this.attachSurface()
    try { await this.attaching } finally { this.attaching = null }
  }
  async attachSurface() {
    const result = await this.rpc('voice/attach', {})
    if (this.disposed) { await this.rpc('voice/detach', { surfaceId: result.surfaceId }); return }
    this.surfaceId = result.surfaceId; this.instanceId = result.instanceId; this.snapshotSequence = 0; this.bootstrapRetryAt = 0; this.apply(result)
  }
  apply(result) {
    if (this.disposed) return
    if (result.instanceId !== this.instanceId || result.snapshotSequence <= this.snapshotSequence) return
    this.snapshotSequence = result.snapshotSequence
    const info = result.run
    if (this.run && (!info || this.run.info.callId !== info.callId)) {
      this.run.canceled = true; this.run = null
    }
    if (info) {
      if (!this.run) this.run = { info, round: info.round, canceled: false }
      else { this.run.info = info; this.run.round = info.round }
    }
    this.surfaceOwned = result.surfaceOwned
    this.update({ ...result.state, connectionUnavailable: false })
    this.ensureListening()
  }
  async poll() {
    if (this.polling || this.disposed || this.attaching) return
    this.polling = true
    try {
      if (!this.surfaceId) { await this.attach(); return }
      const result = await this.rpc('voice/state', { surfaceId: this.surfaceId })
      if (result.instanceId !== this.instanceId || result.surfaceAvailable) await this.attach()
      else this.apply(result)
    }
    catch (error) { if (!this.disposed) this.update({ error: error.message, connectionUnavailable: true }) }
    finally { this.polling = false }
  }
  async command(endpoint, payload = {}) {
    await this.ready
    if (this.disposed) return
    try {
      const result = await this.rpc(endpoint, { ...payload, surfaceId: this.surfaceId })
      if (result?.state) this.apply(result)
      return result
    } catch (error) { this.update({ error: error.message }); throw error }
  }
  setPageReady(ready) { this.pageReady = ready; this.ensureListening() }
  async ensureListening() {
    if (!this.pageReady || !this.instanceId || this.disposed || this.ensuring || Date.now() < (this.bootstrapRetryAt || 0) || this.bootstrapInstance === this.instanceId) return
    const instance = this.instanceId, revision = this.bootstrapRevision || 0
    this.bootstrapInstance = instance
    this.ensuring = true
    try {
      const result = await this.rpc('voice/ensure-listening', { surfaceId: this.surfaceId })
      if (this.disposed || this.instanceId !== instance || (this.bootstrapRevision || 0) !== revision) return
      if (result.deferred) { this.bootstrapInstance = null; this.bootstrapRetryAt = Date.now() + 1000 }
      this.apply(result)
    } catch (error) { if (!this.disposed && this.instanceId === instance && (this.bootstrapRevision || 0) === revision) this.update({ error: error.message }) }
    finally { this.ensuring = false }
  }
  start(attention = 'conversation') { return this.command('voice/start', { attention }).catch(() => {}) }
  stop() { this.bootstrapRevision = (this.bootstrapRevision || 0) + 1; this.bootstrapInstance = this.instanceId; return this.command('voice/stop').catch(() => {}) }
  setAttention(attention) { return this.command('voice/attention', { attention }).catch(() => {}) }
  mute() { return this.command('voice/mute').catch(() => {}) }
  mic() { return this.command('voice/microphone').catch(() => {}) }
  resumeAudio() { return this.command('voice/resume') }
  selectMicrophone(deviceId) { return this.command('voice/select-microphone', { deviceId }) }
  inputDevices() { return this.command('voice/devices') }
  control(action, payload = {}) { return this.command('voice/control', { ...payload, action }) }
  async dispose() {
    if (this.disposed) return
    this.disposed = true; clearInterval(this.timer)
    this.listeners.clear()
    if (this.surfaceId) await this.rpc('voice/detach', { surfaceId: this.surfaceId }).catch(() => {})
  }
}
