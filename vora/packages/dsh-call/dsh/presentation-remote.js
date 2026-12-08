import { normalizeView } from '../visual/preferences.js'
const KEYS = ['eva-immersive-view-v1', 'dsh-call-position', 'dsh-call-character-scale']
export class PresentationRemote {
  constructor(rpc, storage = localStorage) {
    this.rpc = rpc; this.storage = storage; this.clientId = crypto.randomUUID(); this.closed = false; this.immersive = false
    this.value = { view: normalizeView(), appPosition: { x: 1, y: .83 }, appScale: 1, initialized: false, revision: 0, companion: { phase: 'app', characterEnabled: true, reason: '' } }
    this.listeners = new Set(); this.openListeners = new Set(); this.tail = Promise.resolve(); this.polling = false; this.pendingWrites = 0
    this.startup = this.initialize().catch(error => this.update({ error: error.message }))
    this.timer = setInterval(() => this.refresh(), 1000)
  }
  subscribe = listener => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  snapshot = () => this.value
  update(patch) { if (this.closed) return; this.value = { ...this.value, ...patch }; for (const listener of this.listeners) listener() }
  async initialize() {
    let value = await this.rpc('visual/get-view', {})
    if (!value.initialized) {
      const read = key => { try { return JSON.parse(this.storage.getItem(key)) } catch { return null } }
      const legacy = { view: normalizeView(read(KEYS[0])), appPosition: read(KEYS[1]) || this.value.appPosition, appScale: read(KEYS[2]) || 1 }
      const migrated = await this.rpc('visual/set-view', { migrate: true, patch: legacy })
      value = await this.rpc('visual/get-view', {})
      if (value.initialized && value.revision === migrated.revision && JSON.stringify(value.view) === JSON.stringify(legacy.view) && value.appScale === Math.max(.5, Math.min(2, legacy.appScale)) && value.appPosition.x === Math.max(0, Math.min(1, legacy.appPosition.x)) && value.appPosition.y === Math.max(0, Math.min(1, legacy.appPosition.y))) {
        for (const key of KEYS) { try { this.storage.removeItem(key) } catch { /* A read-only browser retains its legacy copy. */ } }
      }
    }
    this.update(value)
    this.update({ companion: await this.rpc('companion/ensure', {}) })
    await this.refresh()
  }
  set(patch) {
    this.pendingWrites++
    const result = this.tail.then(async () => {
      const value = await this.rpc('visual/set-view', { patch })
      this.update({ ...value, error: '' }); return value
    }).finally(() => { this.pendingWrites-- })
    this.tail = result.catch(error => this.update({ error: error.message }))
    return result
  }
  async refresh() {
    if (this.closed || this.polling) return
    this.polling = true
    try {
      const companion = await this.rpc('companion/state', { clientId: this.clientId, immersive: this.immersive })
      const view = companion.presentation
      this.update({ ...(!this.pendingWrites && view?.revision >= this.value.revision ? view : {}), companion })
      const request = companion.uiRequest
      if (request && (!request.owner || request.owner === this.clientId) && this.handledRequest !== request.id) {
        this.handledRequest = request.id
        await this.rpc('companion/ack-ui', { id: request.id, token: request.token, clientId: this.clientId, stage: 'claim' })
        if (!this.closed && this.openListeners.size) {
          await this.rpc('companion/ack-ui', { id: request.id, token: request.token, clientId: this.clientId, stage: 'open' })
          this.immersive = true
          for (const listener of this.openListeners) listener()
        }
      }
    } catch (error) { this.update({ error: error.message }) }
    finally { this.polling = false }
  }
  async setImmersive(value) {
    this.immersive = value
    const companion = await this.rpc('companion/state', { clientId: this.clientId, immersive: value })
    this.update({ companion })
  }
  retry = () => {
    if (this.recovery) return this.recovery
    this.update({ recovering: true, recoveryError: '' })
    this.recovery = Promise.resolve().then(async () => {
      try { this.update({ companion: await this.rpc('companion/ensure', { retry: true }) }) }
      catch (error) { this.update({ recoveryError: error.message }) }
    }).finally(() => { this.recovery = null; this.update({ recovering: false }) })
    return this.recovery
  }
  reload = () => {
    if (this.reloading) return this.reloading
    this.update({ reloading: true })
    this.reloading = this.initialize().then(() => this.update({ error: '' })).catch(error => this.update({ error: error.message })).finally(() => {
      this.reloading = null; this.update({ reloading: false })
    })
    return this.reloading
  }
  onOpen = listener => { this.openListeners.add(listener); return () => this.openListeners.delete(listener) }
  dispose() { this.closed = true; clearInterval(this.timer); this.listeners.clear(); this.openListeners.clear(); this.rpc('companion/state', { clientId: this.clientId, immersive: false }).catch(() => {}) }
}
