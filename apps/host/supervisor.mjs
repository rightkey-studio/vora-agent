/** One authenticated IPC channel per Host process. Requests are never replayed here. */
import { fork } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { ApiError, validate } from '../../packages/client-api/index.mjs'
import { HASH_CONCURRENCY } from './runtime-check.mjs'

const protocol = 1
const failure = code => Object.assign(new Error(code), { code })
const uncertain = operation => /\/(send|steer|create|save|respond|interrupt|compact|clear|set|execute|write|remove|delete|submit|resume)$/.test(operation)

/**
 * Own the child lifetime independently of window reloads and renderer requests. `onInterface` receives who is signed in
 * and the interface token issued with it (packages/account/session.js); it never travels with `emit`, which pages hear.
 * `desktop` answers what Host asks of the app around it, such as a platform's page (apps/desktop/sites.mjs).
 * `onVerified` marks the point at which this child can import the installed engine.
 * A Host that exits is started again at most three times in a row; one that ran for `stableMs` starts the count anew, so
 * exits days apart do not add up in an app that is never quit.
 */
export function createSupervisor({ runtime, home, dataHome = join(home, 'data'), emit = () => {}, onInterface, onVerified, desktop, testMode = false, stableMs = 5 * 60_000 }) {
  if (!isAbsolute(runtime) || !isAbsolute(home) || !isAbsolute(dataHome)) throw failure('invalid-home')
  let state = 'stopped'
  let child, ready, stopped, generation, restart, stable
  let capabilities = []
  let failures = 0
  const pending = new Map()
  const status = () => ({ state, protocol, capabilities: [...capabilities], generation })
  const publish = next => {
    state = next
    emit({ type: 'host.status', ...status() })
  }
  function start() {
    if (state === 'ready' || state === 'starting') return ready
    if (child) return Promise.reject(failure('host-closing'))
    clearTimeout(restart)
    mkdirSync(home, { recursive: true, mode: 0o700 })
    const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1', VORA_LOCAL_AUTH_COMPLETION: '1', DSH_HOME: home, VORA_DATA_HOME: dataHome }
    // A Windows scanner can hold a filesystem worker for each freshly installed file.
    const hostPool = process.platform === 'win32' && env.UV_THREADPOOL_SIZE === undefined
    if (hostPool) env.UV_THREADPOOL_SIZE = String(HASH_CONCURRENCY)
    for (const key of ['NODE_OPTIONS', 'NODE_PATH', 'VORA_DESKTOP_TEST', 'DSH_CLIENT_VERSION', 'DSH_PRIMARY_RUNTIME']) delete env[key]
    if (testMode) env.DSH_VORA_PROVIDER = 'mock'
    const worker = fork(join(import.meta.dirname, 'child.mjs'), [], {
      cwd: home, env, execArgv: ['--no-global-search-paths'], stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
      serialization: 'advanced', windowsHide: true,
    })
    child = worker
    const nonce = randomUUID()
    generation = randomUUID()
    let accept, refuse, done, startupError
    ready = new Promise((resolve, reject) => { accept = resolve; refuse = reject })
    stopped = new Promise(resolve => { done = resolve })
    publish('starting')
    const abort = code => {
      startupError = failure(code)
      worker.kill('SIGKILL')
    }
    const deadline = setTimeout(() => abort('host-timeout'), 60000)
    worker.on('error', () => abort('host-unavailable'))
    worker.once('close', () => {
      clearTimeout(deadline)
      clearTimeout(stable)
      const requested = state === 'stopping'
      child = undefined
      capabilities = []
      for (const call of pending.values()) call.finish(uncertain(call.operation) ? 'unknown-outcome' : 'host-closed')
      publish(requested ? 'stopped' : 'disconnected')
      refuse(startupError ?? failure('host-closed'))
      done()
      if (!requested && !startupError && ++failures <= 3) {
        restart = setTimeout(() => start().catch(error => emit({ type: 'host.error', code: error.code })), 250 * failures)
      }
    })
    worker.on('message', message => {
      if (worker !== child || message?.nonce !== nonce || state === 'stopping') return
      if (message.type === 'failure') return abort(message.code)
      if (message.type === 'verified') return onVerified?.()
      if (message.type === 'interface') return onInterface?.(message.change)
      if (message.type === 'ask') {
        const answer = result => { if (worker.connected) worker.send({ type: 'answer', id: message.id, ...result }) }
        return void desktop(message.operation, message.payload).then(value => answer({ value }), error => answer({ code: error.code ?? 'request-failed' }))
      }
      if (message.type === 'ready' && state === 'starting') {
        if (message.protocol !== protocol || !Array.isArray(message.capabilities)) return abort('protocol-mismatch')
        clearTimeout(deadline)
        capabilities = message.capabilities
        publish('ready')
        stable = setTimeout(() => { failures = 0 }, stableMs)
        stable.unref()
        accept(status())
        return
      }
      if (state !== 'ready') return
      if (message.type === 'event') emit(message.event)
      if (message.type === 'reply') pending.get(message.id)?.finish(message.code, message.value)
    })
    worker.send({ type: 'init', nonce, protocol, runtime, home, testMode, hostPool, withInterface: Boolean(onInterface), withDesktop: Boolean(desktop) })
    return ready
  }

  async function request(operation, payload = {}, signal) {
    validate(operation, payload)
    if (operation === 'host/status') return status()
    if (signal?.aborted) throw new ApiError('cancelled')
    if (state !== 'ready' || !child?.connected) throw new ApiError('host-closed')
    if (!capabilities.includes(operation)) throw new ApiError('unsupported-operation')
    const id = randomUUID()
    const worker = child
    return new Promise((resolve, reject) => {
      const cancel = () => {
        if (worker.connected) worker.send({ type: 'cancel', id })
        finish(uncertain(operation) ? 'unknown-outcome' : signal?.aborted ? 'cancelled' : 'timeout')
      }
      const timer = setTimeout(cancel, 60000)
      function finish(code, value) {
        if (!pending.delete(id)) return
        clearTimeout(timer)
        signal?.removeEventListener('abort', cancel)
        if (code) reject(new ApiError(code))
        else resolve(value)
      }
      pending.set(id, { operation, finish })
      signal?.addEventListener('abort', cancel, { once: true })
      worker.send({ type: 'request', id, operation, payload }, error => {
        if (error) finish(uncertain(operation) ? 'unknown-outcome' : 'host-closed')
      })
    })
  }

  async function stop() {
    clearTimeout(restart)
    if (!child) { publish('stopped'); return }
    if (state === 'stopping') return stopped
    publish('stopping')
    const worker = child
    const timer = setTimeout(() => worker.kill('SIGKILL'), 12000)
    try {
      if (worker.connected) worker.send({ type: 'shutdown' })
      await stopped
    } finally { clearTimeout(timer) }
  }
  return { start, request, stop, ...(testMode && { testPid: () => child?.pid }) }
}
