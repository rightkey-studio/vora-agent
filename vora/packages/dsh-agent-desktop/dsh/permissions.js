import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { batchEntry } from './desktop.js'

const runFile = promisify(execFile)
export const ACCESSIBILITY_SETTINGS = 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility'
export const SCREEN_SETTINGS = 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture'

export class DesktopPermissions {
  constructor(desktop, { supported = process.platform === 'darwin', openSettings = (signal, kind) => runFile('/usr/bin/open', [kind === 'screen_recording' ? SCREEN_SETTINGS : ACCESSIBILITY_SETTINGS], { signal, timeout: 10000 }), host = process.execPath.includes('DeepSeek Harness.app/') ? 'DeepSeek Harness' : '启动 DSH 的终端或宿主' } = {}) {
    this.desktop = desktop; this.supported = supported; this.openSettings = openSettings; this.host = host
    this.lifetime = new AbortController(); this.permissions = null; this.visible = false
    this.required = []; this.suppressed = false; this.revision = 0; this.requesting = false; this.error = ''
  }
  dispose() { this.lifetime.abort() }
  snapshot() {
    return { supported: this.supported, host: this.host, permissions: this.permissions && { ...this.permissions }, visible: this.visible, required: [...this.required], revision: this.revision, requesting: this.requesting, error: this.error }
  }
  async check(signal) {
    this.lifetime.signal.throwIfAborted()
    if (!this.supported) return this.snapshot()
    const active = AbortSignal.any([this.lifetime.signal, ...(signal ? [signal] : [])])
    const result = batchEntry(await this.desktop.permissions(active))
    active.throwIfAborted()
    const state = result?.data?.accessibility?.state
    if (!result.ok || !['granted', 'denied', 'unknown'].includes(state)) throw Error('无法核验当前 DSH 宿主的无障碍权限')
    this.permissions = { accessibility: state === 'granted', screen_recording: result.data.screen_recording?.state === 'granted' }
    this.error = ''
    if (this.required.every(kind => this.permissions[kind])) { this.visible = false; this.suppressed = false }
    return this.snapshot()
  }
  async observe(result, signal, kind = 'accessibility') {
    if (batchEntry(result)?.error?.code !== 'PERM_DENIED') return
    await this.need(kind, signal)
  }
  async need(kind, signal) {
    try { await this.check(signal) }
    catch (error) {
      this.lifetime.signal.throwIfAborted(); signal?.throwIfAborted()
      this.permissions = null; this.error = error.message
    }
    if (this.permissions?.[kind] !== true) {
      if (!this.required.includes(kind)) { this.required.push(kind); this.suppressed = false }
      if (!this.visible && !this.suppressed) { this.visible = true; this.revision++ }
    }
  }
  async handle(endpoint, payload, signal) {
    this.lifetime.signal.throwIfAborted()
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || Object.keys(payload).some(key => endpoint !== 'request' || key !== 'kind') || payload.kind !== undefined && !['accessibility', 'screen_recording'].includes(payload.kind)) throw Error('权限请求参数无效')
    if (endpoint === 'state') return this.snapshot()
    if (endpoint === 'check') return this.check(signal)
    if (endpoint === 'dismiss') { this.suppressed = true; this.visible = false; return this.snapshot() }
    if (endpoint !== 'request') throw Error('未知权限操作')
    if (!this.supported) throw Error('无障碍授权仅适用于 macOS 宿主')
    if (this.requesting) throw Error('系统授权正在处理，请完成后重新检查')
    this.requesting = true
    try {
      const active = AbortSignal.any([this.lifetime.signal, ...(signal ? [signal] : [])])
      await this.openSettings(active, payload.kind ?? 'accessibility')
      active.throwIfAborted()
    } finally { this.requesting = false }
    return this.snapshot()
  }
}
