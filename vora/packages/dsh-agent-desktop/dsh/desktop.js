import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { DESKTOP_ROOT } from './paths.js'
import { resolveNative, UPSTREAM_VERSION } from '../native/runtime.js'

export { UPSTREAM_VERSION } from '../native/runtime.js'
export const COMMANDS = Object.freeze([
  'list-apps', 'list-windows', 'list-surfaces', 'snapshot', 'find', 'get', 'is', 'wait', 'status', 'version', 'permissions',
  'click', 'right-click', 'type', 'set-value', 'clear', 'focus', 'select', 'toggle', 'check', 'uncheck', 'expand', 'collapse', 'scroll', 'scroll-to',
  'launch', 'close-app', 'focus-window', 'resize-window', 'move-window', 'minimize', 'maximize', 'restore',
])
export const HELP_TOPICS = Object.freeze({ overview: null, observation: 'commands-observation', interaction: 'commands-interaction', system: 'commands-system', workflows: 'workflows', macos: 'macos' })
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const forbidden = new Set(['headed', 'xy', 'session', 'agent_id', 'agent-id', 'home', 'out', 'output', 'output_path', 'screenshot', 'screenshots', 'trace', 'cursor', 'cdp', 'cwd', 'env', 'args', 'notification'])

export function validateCommand(input) {
  if (!object(input) || Object.keys(input).some(key => !['command', 'args'].includes(key)) || !COMMANDS.includes(input.command)) throw Error('不支持的桌面命令')
  const args = input.args ?? {}
  if (!object(args)) throw Error('args 必须是上游命令的参数对象')
  for (const key of Object.keys(args)) {
    if (forbidden.has(key.replaceAll('-', '_')) || forbidden.has(key)) throw Error(`本插件不允许参数 ${key}`)
  }
  if (input.command === 'permissions' && Object.keys(args).length) throw Error('权限工具只允许无参数的只读查询；请在界面授权')
  return { command: input.command, args }
}

export function sessionHome(id, root = DESKTOP_ROOT) {
  if (typeof id !== 'string' || !id || id.length > 160) throw Error('桌面工具需要真实 DSH 会话身份')
  return join(root, 'sessions', createHash('sha256').update(id).digest('hex'))
}

export function nativeEnvironment(home, helper, inherited = process.env) {
  const env = Object.fromEntries(Object.entries(inherited).filter(([key]) => !key.startsWith('AGENT_DESKTOP_')))
  return { ...env, AGENT_DESKTOP_HOME: home, AGENT_DESKTOP_MACOS_HELPER_PATH: helper }
}

export async function resolveRuntime() {
  if (process.platform !== 'darwin' || !['arm64', 'x64'].includes(process.arch)) throw Error('桌面控制仅支持 macOS arm64/x64 宿主')
  return resolveNative(process.arch)
}

export class Desktop {
  constructor({ root, spawnProcess = spawn, runtime = resolveRuntime } = {}) {
    this.ownedRoot = root === undefined
    this.root = root ?? join(DESKTOP_ROOT, 'hosts', randomUUID()); this.spawnProcess = spawnProcess; this.runtime = runtime
    this.lifetime = new AbortController(); this.tail = Promise.resolve(); this.ready = null
  }
  async dispose() { this.lifetime.abort(); await this.tail; if (this.ownedRoot) await rm(this.root, { recursive: true, force: true }) }
  async process(runtime, argv, home, signal) {
    signal.throwIfAborted()
    await mkdir(home, { recursive: true, mode: 0o700 })
    signal.throwIfAborted()
    return new Promise((resolve, reject) => {
      let stdout = '', stderr = '', size = 0, failure = null, killTimer
      const child = this.spawnProcess(runtime.binary, argv, { cwd: home, env: nativeEnvironment(home, runtime.helper), stdio: ['ignore', 'pipe', 'pipe'], detached: true })
      const kill = kind => {
        if (!child.pid) return
        try { process.kill(-child.pid, kind) } catch { child.kill(kind) }
      }
      const stop = error => {
        if (failure) return
        failure = error; kill('SIGTERM')
        killTimer = setTimeout(() => kill('SIGKILL'), 1000)
      }
      const abort = () => stop(signal.reason)
      const timeout = setTimeout(() => stop(Error('上游桌面程序超时；结果可能已送达，请先重新观察，勿自动重试动作')), 65000)
      const collect = (chunk, errorStream) => {
        size += Buffer.byteLength(chunk)
        if (size > 5 * 1024 * 1024) { stop(Error('上游结果超过限制；动作结果未知，请缩小查询范围')); return }
        if (errorStream) stderr += chunk.toString(); else stdout += chunk.toString()
      }
      child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8')
      child.stdout.on('data', chunk => collect(chunk, false))
      child.stderr.on('data', chunk => collect(chunk, true))
      child.on('error', error => { failure ??= error })
      child.on('close', code => {
        clearTimeout(timeout); clearTimeout(killTimer); signal.removeEventListener('abort', abort)
        if (failure || signal.aborted) reject(failure ?? signal.reason)
        else resolve({ stdout, stderr, code })
      })
      signal.addEventListener('abort', abort, { once: true })
      if (signal.aborted) abort()
    })
  }
  queued(task, signal) {
    const active = AbortSignal.any([this.lifetime.signal, ...(signal ? [signal] : [])])
    // ponytail: one Host queue deliberately serializes desktop activity across sessions.
    const work = this.tail.then(async () => {
      active.throwIfAborted()
      if (!this.ready) {
        this.ready = (async () => {
          const runtime = await this.runtime()
          const version = await this.process(runtime, ['--version'], join(this.root, 'runtime'), active)
          if (version.code !== 0 || version.stdout.trim() !== `agent-desktop ${UPSTREAM_VERSION}`) throw Error('原生程序版本不匹配，请重新安装官方依赖')
          return runtime
        })().catch(error => { this.ready = null; throw error })
      }
      const runtime = await this.ready
      active.throwIfAborted()
      return task(runtime, active)
    })
    this.tail = work.catch(() => {})
    return work
  }
  command(input, sessionId, signal) {
    const request = validateCommand(input), home = sessionHome(sessionId, this.root)
    return this.batch(request, home, signal)
  }
  batch(request, home, signal) {
    return this.queued((runtime, active) => this.dispatch(runtime, request, home, active), signal)
  }
  async dispatch(runtime, request, home, active, headed = false) {
    const output = await this.process(runtime, [...(headed ? ['--headed'] : []), 'batch', JSON.stringify([request]), '--stop-on-error', '--timeout-ms', '60000'], home, active)
    return this.receipt(output, active)
  }
  receipt(output, active) {
    active.throwIfAborted()
    let value
    try { value = JSON.parse(output.stdout) } catch { throw Error('上游未返回有效回执；动作结果未知，请先读取当前状态，勿自动重发') }
    if (!object(value) || typeof value.ok !== 'boolean') throw Error('上游回执格式无效；动作结果未知，请重新观察')
    return value
  }
  transaction(sessionId, signal, task) {
    const home = sessionHome(sessionId, this.root)
    return this.queued((runtime, active) => {
      const scoped = extra => extra ? AbortSignal.any([active, extra]) : active
      const run = (request, headed = false, extra) => this.dispatch(runtime, request, home, scoped(extra), headed)
      // v0.9.4 batch cannot export a frame without shadows. Its official visual
      // debug export supplies a verified frame and geometry; paths stay Host-owned.
      const capture = async (windowId, path, extra) => this.receipt(await this.process(runtime, ['snapshot', '--window-id', windowId, '--max-depth', '1', '--debug', '--screenshot', path], home, scoped(extra)), scoped(extra))
      return task(run, active, home, capture)
    }, signal)
  }
  permissions(signal) { return this.batch({ command: 'permissions', args: {} }, join(this.root, 'permissions'), signal) }
  help(topic = 'overview', signal) {
    if (!Object.hasOwn(HELP_TOPICS, topic)) throw Error('未知帮助主题')
    return this.queued(async (runtime, active) => {
      const argv = ['skills', 'get', 'desktop', ...(HELP_TOPICS[topic] ? [HELP_TOPICS[topic]] : [])]
      const output = await this.process(runtime, argv, join(this.root, 'runtime'), active)
      active.throwIfAborted()
      if (output.code !== 0) throw Error('无法读取上游内置帮助')
      return { upstream: `agent-desktop@${UPSTREAM_VERSION}`, topic, content: output.stdout }
    }, signal)
  }
}

export function batchEntry(value) { return value?.data?.results?.[0] ?? value }
