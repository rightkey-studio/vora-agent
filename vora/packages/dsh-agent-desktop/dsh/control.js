import { randomUUID } from 'node:crypto'
import { readFile, stat, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { batchEntry, sessionHome } from './desktop.js'
import { DesktopAuthority } from './authority.js'

export const PHYSICAL_COMMANDS = ['click', 'right-click', 'double-click', 'triple-click', 'type', 'clear', 'scroll', 'hover', 'drag', 'press', 'mouse-click']
const object = value => value && typeof value === 'object' && !Array.isArray(value)
const fields = (args, allowed) => {
  if (!object(args) || Object.keys(args).some(key => !allowed.includes(key))) throw Error('应用控制参数无效或超出开放范围')
}
const dataOf = result => {
  const entry = batchEntry(result)
  if (!entry?.ok) throw Object.assign(Error(entry?.error?.message || '无法观察目标应用'), { nativeResult: result })
  return entry.data
}
const validBounds = bounds => object(bounds) && ['x', 'y', 'width', 'height'].every(key => Number.isFinite(bounds[key])) && bounds.width > 0 && bounds.height > 0
const sameWindow = (a, b) => a.id === b.id && a.pid === b.pid && a.process_instance === b.process_instance && ['x', 'y', 'width', 'height'].every(key => a.bounds[key] === b.bounds[key])

export class DesktopControl {
  constructor(desktop, permissions, { authority = new DesktopAuthority(), vision = () => null } = {}) {
    this.desktop = desktop; this.permissions = permissions; this.authority = authority; this.vision = vision
    this.frames = new Map(); this.files = new Set(); this.lifetime = new AbortController()
  }
  async window(run, windowId) {
    if (typeof windowId !== 'string' || !windowId || windowId.length > 160) throw Error('请指定观察得到的 window_id')
    const windows = dataOf(await run({ command: 'list-windows', args: {} }))
    if (!Array.isArray(windows)) throw Error('上游窗口列表无效')
    const matches = windows.filter(window => window.id === windowId)
    if (matches.length !== 1) throw Error('目标窗口已关闭或身份不唯一，请重新观察')
    const window = matches[0]
    if (!Number.isInteger(window.pid) || !window.process_instance || !window.app_name || window.minimized || window.visible === false || window.accessible === false || !validBounds(window.bounds)) throw Error('目标窗口缺少可靠身份或当前不可操作，请重新观察')
    return { window, windows }
  }
  async authorize(input, sessionId, signal, agent) {
    fields(input, ['window_id', 'purpose', 'capabilities'])
    sessionHome(sessionId, this.desktop.root)
    if (typeof input.purpose !== 'string' || !input.purpose.trim() || input.purpose.length > 500 || !Array.isArray(input.capabilities) || !input.capabilities.length || input.capabilities.some(kind => !['input', 'capture'].includes(kind)) || new Set(input.capabilities).size !== input.capabilities.length) throw Error('请说明操作目的并选择 input/capture 能力')
    const active = AbortSignal.any([this.lifetime.signal, ...(signal ? [signal] : [])])
    const provider = input.capabilities.includes('capture') ? (await this.vision().resolve(agent, active)).provider : null
    const { window } = await this.desktop.transaction(sessionId, signal, run => this.window(run, input.window_id))
    return this.authority.request(sessionId, window, input.purpose.trim(), input.capabilities, provider, active)
  }
  async physical(input, sessionId, signal) {
    fields(input, ['command', 'args', 'mode'])
    if (input.mode !== 'physical' || !PHYSICAL_COMMANDS.includes(input.command)) throw Error('该命令未开放前台键鼠模式')
    const args = input.args ?? {}
    const allowed = input.command === 'press' ? ['combo', 'window_id'] : input.command === 'mouse-click' ? ['target_id', 'button', 'count'] : input.command === 'drag' ? ['from', 'to', 'snapshot', 'duration', 'drop_delay', 'timeout_ms'] : ['ref_id', 'snapshot', 'text', 'direction', 'amount', 'timeout_ms']
    fields(args, allowed)
    const result = await this.desktop.transaction(sessionId, signal, async (run, active) => {
      let windowId, frame
      if (input.command === 'mouse-click') {
        frame = [...this.frames.values()].find(value => value.sessionId === sessionId && value.targets.has(args.target_id))
        if (!frame || Date.now() - frame.time > 30000) throw Error('视觉目标已过期，请重新调用 agent_desktop_look')
        windowId = frame.window.id
      } else if (input.command === 'press') {
        if (typeof args.combo !== 'string' || !args.combo || args.combo.length > 80) throw Error('按键组合无效')
        windowId = args.window_id
      } else {
        const ref = input.command === 'drag' ? args.from : args.ref_id
        if (typeof ref !== 'string' || !ref.startsWith('@')) throw Error('请使用当前会话观察得到的元素引用')
        const observed = dataOf(await run({ command: 'snapshot', args: { root: ref, ...(args.snapshot ? { snapshot: args.snapshot } : {}), max_depth: 1 } }))
        windowId = observed.window?.id
      }
      const { window, windows } = await this.window(run, windowId)
      const grant = this.authority.require(sessionId, window, 'input')
      const authorized = AbortSignal.any([active, grant])
      authorized.throwIfAborted()
      let request = { command: input.command, args }
      if (input.command === 'press') {
        const peers = windows.filter(peer => peer.app_name === window.app_name && peer.visible !== false && !peer.minimized)
        if (peers.length !== 1) throw Error('此版本按键只能指定应用；该应用有多个窗口，请先保留一个目标窗口')
        dataOf(await run({ command: 'focus-window', args: { window_id: window.id } }, false, authorized))
        const focused = (await this.window(run, window.id)).window
        if (!sameWindow(window, focused) || !focused.is_focused) throw Error('目标窗口未能保持前台，请重新观察')
        request = { command: 'press', args: { app: window.app_name, combo: args.combo } }
      } else if (frame) {
        if (!sameWindow(frame.window, window)) throw Error('截图后的窗口位置或身份已变化，请重新观察')
        const target = frame.targets.get(args.target_id)
        if (target.confidence < 0.85) throw Error('视觉定位不确定，请重新观察或由用户操作')
        if (args.button !== undefined && !['left', 'right', 'middle'].includes(args.button) || args.count !== undefined && ![1, 2, 3].includes(args.count)) throw Error('鼠标点击参数无效')
        dataOf(await run({ command: 'focus-window', args: { window_id: window.id } }, false, authorized))
        const focused = (await this.window(run, window.id)).window
        if (!sameWindow(frame.window, focused) || !focused.is_focused) throw Error('目标窗口未能保持前台或位置已变化，请重新观察')
        const b = target.bounds
        request = { command: 'mouse-click', args: { xy: `${window.bounds.x + (b.x + b.width / 2) * window.bounds.width},${window.bounds.y + (b.y + b.height / 2) * window.bounds.height}`, ...(args.button ? { button: args.button } : {}), ...(args.count ? { count: args.count } : {}) } }
      } else if (input.command === 'drag') {
        if (typeof args.to !== 'string' || !args.to.startsWith('@')) throw Error('拖动终点必须是当前会话的元素引用')
        const end = dataOf(await run({ command: 'snapshot', args: { root: args.to, ...(args.snapshot ? { snapshot: args.snapshot } : {}), max_depth: 1 } }))
        if (end.window?.id !== window.id) throw Error('拖动的起点和终点须位于同一授权窗口')
      }
      // Check the user-owned grant at every native dispatch, including revocation
      // while a previous observation/focus command was still running.
      authorized.throwIfAborted()
      for (const [id, value] of this.frames) if (value.window.pid === window.pid) this.frames.delete(id)
      const result = await run(request, true, authorized)
      return result
    })
    await this.permissions.observe(result, signal)
    return result
  }
  async look(input, sessionId, signal, agent) {
    fields(input, ['window_id', 'target'])
    sessionHome(sessionId, this.desktop.root)
    if (input.target !== undefined && (typeof input.target !== 'string' || input.target.length > 500)) throw Error('视觉目标描述过长或无效')
    const vision = this.vision()
    const active = AbortSignal.any([this.lifetime.signal, ...(signal ? [signal] : [])])
    const prepared = await vision.resolve(agent, active)
    let saved, capturePath
    try {
      saved = await this.desktop.transaction(sessionId, signal, async (run, active, home, capture) => {
        const { window } = await this.window(run, input.window_id)
        const grant = this.authority.require(sessionId, window, 'capture', prepared.provider)
        const authorized = AbortSignal.any([active, grant]); authorized.throwIfAborted()
        const report = dataOf(await run({ command: 'permissions', args: {} }, false, authorized))
        if (report.screen_recording?.state !== 'granted') throw Object.assign(Error('窗口截图需要屏幕录制权限，请在引导中授权后重新发起'), { permissionKind: 'screen_recording' })
        const captureId = randomUUID(), path = join(home, `capture-${captureId}.html`)
        capturePath = path; this.files.add(path)
        dataOf(await capture(window.id, path, authorized))
        if ((await stat(path)).size > 40 * 1024 * 1024) throw Error('上游截图超过界面分析限制')
        const artifactText = await readFile(path, 'utf8')
        const data = artifactText.match(/<script id="debug-data" type="application\/json">([\s\S]*?)<\/script>/)?.[1]
        if (!data) throw Error('上游未导出窗口截图')
        const artifact = JSON.parse(data), image = artifact.after
        if (!artifact.ok || !image?.image?.startsWith('data:image/png;base64,') || image.window?.id !== window.id || !validBounds(image.window?.bounds) || !['x', 'y', 'width', 'height'].every(key => image.window.bounds[key] === window.bounds[key])) throw Error('上游窗口截图失败或窗口已变化：' + (artifact.warning ?? 'invalid_frame'))
        const after = (await this.window(run, window.id)).window
        if (!sameWindow(window, after)) throw Error('截图过程中窗口已变化，请重新观察')
        image.scale_factor = image.width / window.bounds.width
        if (!Number.isFinite(image.scale_factor) || image.scale_factor <= 0 || Math.abs(image.height / window.bounds.height - image.scale_factor) > 0.02) throw Error('截图与窗口尺寸不一致，无法可靠定位控件')
        const bytes = Buffer.from(image.image.slice('data:image/png;base64,'.length), 'base64')
        if (bytes.length > 25 * 1024 * 1024 || bytes.length < 24 || !bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) || bytes.readUInt32BE(16) !== image.width || bytes.readUInt32BE(20) !== image.height) throw Error('上游截图文件无效')
        return { captureId, bytes, window, image, path, authorized, time: Date.now() }
      })
      const evidence = await vision.inspect({ bytes: saved.bytes, target: input.target ?? '' }, prepared, saved.authorized)
      saved.authorized.throwIfAborted()
      const targets = new Map(evidence.targets.map(target => [randomUUID(), target]))
      const frame = { sessionId, window: saved.window, time: saved.time, targets }
      for (const [id, value] of this.frames) if (value.sessionId === sessionId) this.frames.delete(id)
      if (this.frames.size >= 32) this.frames.delete(this.frames.keys().next().value)
      this.frames.set(saved.captureId, frame)
      return { capture_id: saved.captureId, window_id: saved.window.id, model: prepared.provider, expires_at: saved.time + 30000, width: saved.image.width, height: saved.image.height, scale_factor: saved.image.scale_factor, summary: evidence.summary, visible_text: evidence.visible_text, targets: [...targets].map(([target_id, target]) => ({ target_id, ...target })), uncertainty: evidence.uncertainty, evidence: 'visual_model_inference' }
    } catch (error) {
      if (error.permissionKind) await this.permissions.need(error.permissionKind, active)
      else if (error.nativeResult) await this.permissions.observe(error.nativeResult, active)
      throw error
    } finally {
      if (capturePath) { this.files.delete(capturePath); await unlink(capturePath).catch(() => {}) }
    }
  }
  async dispose() {
    this.lifetime.abort(); this.authority.dispose(); this.frames.clear()
    await this.desktop.dispose()
    await Promise.all([...this.files].map(path => unlink(path).catch(() => {}))); this.files.clear()
  }
}
