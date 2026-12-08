import { randomUUID } from 'node:crypto'

const DURATION_MS = 15 * 60 * 1000
const keyOf = (sessionId, window) => JSON.stringify([sessionId, window.pid, window.process_instance])
export class DesktopAuthority {
  constructor() { this.pending = new Map(); this.grants = new Map(); this.disposed = false }
  snapshot() {
    const visible = item => ({ id: item.id, app: item.window.app_name, title: item.window.title, purpose: item.purpose, capabilities: item.capabilities, provider: item.provider, expiresAt: item.expiresAt })
    return { pending: [...this.pending.values()].map(visible), grants: [...this.grants.values()].map(visible) }
  }
  require(sessionId, window, capability, provider) {
    if (this.disposed) throw Error('应用控制已卸载')
    const grant = this.grants.get(keyOf(sessionId, window))
    if (!grant || grant.expiresAt <= Date.now() || !grant.capabilities.includes(capability) || grant.controller.signal.aborted || provider && JSON.stringify(provider) !== JSON.stringify(grant.provider)) throw Error('此会话尚未获准使用该能力或视觉模型；请调用 agent_desktop_authorize 并等待用户确认')
    return grant.controller.signal
  }
  request(sessionId, window, purpose, capabilities, provider, signal) {
    if (this.disposed) throw Error('应用控制已卸载')
    signal.throwIfAborted()
    const existing = this.grants.get(keyOf(sessionId, window))
    if (existing && existing.expiresAt > Date.now() && capabilities.every(kind => existing.capabilities.includes(kind)) && (!capabilities.includes('capture') || JSON.stringify(provider) === JSON.stringify(existing.provider))) return Promise.resolve({ authorized: true, app: window.app_name, expiresAt: existing.expiresAt })
    if (this.pending.size >= 8) throw Error('待确认的应用控制请求过多')
    return new Promise((resolve, reject) => {
      const id = randomUUID()
      const finish = (error, result) => { this.pending.delete(id); signal.removeEventListener('abort', cancel); error ? reject(error) : resolve(result) }
      const cancel = () => finish(signal.reason ?? Error('授权请求已取消'))
      this.pending.set(id, { id, sessionId, window, purpose, capabilities, provider, finish })
      signal.addEventListener('abort', cancel, { once: true })
      if (signal.aborted) cancel()
    })
  }
  handle(endpoint, payload) {
    if (this.disposed) throw Error('应用控制已卸载')
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || Object.keys(payload).length !== 1 || typeof payload.id !== 'string') throw Error('应用授权请求格式无效')
    if (endpoint === 'control/revoke') {
      const pair = [...this.grants].find(([, grant]) => grant.id === payload.id)
      if (!pair) throw Error('该授权已结束')
      this.revoke(pair[0]); return this.snapshot()
    }
    const request = this.pending.get(payload.id)
    if (!request) throw Error('该控制请求已结束，请重新发起')
    if (endpoint === 'control/deny') request.finish(Error('用户拒绝了应用控制请求'))
    else if (endpoint === 'control/approve') {
      const key = keyOf(request.sessionId, request.window)
      this.revoke(key)
      const grant = { ...request, controller: new AbortController(), expiresAt: Date.now() + DURATION_MS }
      grant.timer = setTimeout(() => this.revoke(key), DURATION_MS); grant.timer.unref?.()
      this.grants.set(key, grant)
      request.finish(null, { authorized: true, app: request.window.app_name, expiresAt: grant.expiresAt })
    } else throw Error('未知应用授权操作')
    return this.snapshot()
  }
  revoke(key) {
    const grant = this.grants.get(key)
    if (!grant) return
    this.grants.delete(key); clearTimeout(grant.timer); grant.controller.abort(Error('应用控制授权已结束'))
  }
  revokeSession(sessionId) {
    for (const [key, grant] of this.grants) if (grant.sessionId === sessionId) this.revoke(key)
    for (const request of [...this.pending.values()]) if (request.sessionId === sessionId) request.finish(Error('DSH 会话已结束'))
  }
  dispose() {
    this.disposed = true
    for (const key of [...this.grants.keys()]) this.revoke(key)
    for (const request of [...this.pending.values()]) request.finish(Error('应用控制已卸载'))
  }
}
