// OpenCode's own local API, from a server of ours (`opencode serve --stdio`):
// its models, skills, connections, plan usage, one-shot replies and signing in.
// The server lives as long as this process holds its input open, listens on
// the loopback interface only and takes a password made for it. Credentials
// stay inside OpenCode: this module asks whether a connection exists, never for
// what is in it.

import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { silentLogger } from '../codex/app-server/client.js'
import { createStdioTransport } from '../engine/stdio-transport.js'
import { opencodeEnv } from './cli.js'

const ACCOUNT = 'opencode'
// A sign-in of Claude Code's is for Claude Code alone; OpenCode running on it is not ours to offer.
const LEFT_OUT = new Set(['claude-agent'])

const offered = model => model.enabled && !LEFT_OUT.has(model.providerID) && model.status !== 'deprecated' && model.capabilities.tools !== false

/** In milliseconds. `start`: a cold start; `settle`: how long its plugins may take to give the models; `linger`: how long an unused server is kept. */
export const SERVICE_TIMEOUTS = Object.freeze({ start: 60_000, request: 20_000, settle: 8_000, poll: 200, login: 2_000, linger: 60_000 })

export class OpencodeService {
  /**
   * @param {object} options
   * @param {string} options.binaryPath
   * @param {string} options.dataDir
   * @param {NodeJS.ProcessEnv} [options.env]
   * @param {() => boolean} [options.ownConfig]
   * @param {import('../codex/app-server/client.js').Logger} [options.logger]
   * @param {Partial<typeof SERVICE_TIMEOUTS>} [options.timeouts]
   */
  constructor({ binaryPath, dataDir, env = process.env, ownConfig = () => false, logger = silentLogger, timeouts }) {
    Object.assign(this, { binaryPath, dataDir, env, ownConfig, logger })
    this.timeouts = { ...SERVICE_TIMEOUTS, ...timeouts }
    this.server = null
    this.users = 0
    this.lingerTimer = null
    this.closed = false
  }

  /** Runs `work` with the server kept for it. */
  async use(work) {
    if (this.closed) throw new Error('OpenCode 已关闭')
    clearTimeout(this.lingerTimer)
    this.users += 1
    try {
      return await work()
    } finally {
      this.users -= 1
      if (!this.users && !this.closed) {
        this.lingerTimer = setTimeout(() => this.renew(), this.timeouts.linger)
        this.lingerTimer.unref?.()
      }
    }
  }

  get runDir() {
    const path = join(this.dataDir, 'run')
    mkdirSync(path, { recursive: true, mode: 0o700 })
    return path
  }

  start() {
    this.server ??= this.launch()
    return this.server.ready
  }

  launch() {
    const password = randomBytes(32).toString('base64url')
    const transport = createStdioTransport({
      binaryPath: this.binaryPath, args: ['serve', '--stdio', '--port', '0'], cwd: this.runDir,
      env: { ...opencodeEnv({ env: this.env, dataDir: this.dataDir, ownConfig: this.ownConfig() }), OPENCODE_PASSWORD: password },
    })
    const server = { transport }
    let stderr = ''
    transport.onStderr(line => { stderr = line.slice(0, 500) })
    server.ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('OpenCode 启动超时')), this.timeouts.start)
      transport.onLine(line => {
        let url
        try { ({ url } = JSON.parse(line)) } catch { return } // Only the ready line is JSON.
        if (typeof url !== 'string') return
        clearTimeout(timer)
        resolve({ url, authorization: `Basic ${Buffer.from(`opencode:${password}`).toString('base64')}` })
      })
      transport.onClose(({ reason }) => {
        clearTimeout(timer)
        if (this.server === server) this.server = null
        reject(new Error([`OpenCode 没有启动：${reason}`, stderr].filter(Boolean).join('；')))
      })
    })
    server.ready.catch(() => { void this.stop(server) }) // Each request hears of it by itself.
    return server
  }

  async stop(server) {
    if (this.server === server) this.server = null
    await server.transport.close().catch(error => this.logger.warn('opencode server did not exit', { message: error.message }))
  }

  /** Later requests go to a new server, which reads the setup again. */
  renew() {
    clearTimeout(this.lingerTimer)
    const { server } = this
    return server ? this.stop(server) : Promise.resolve()
  }

  close() {
    this.closed = true
    return this.renew()
  }

  /**
   * One API request; the answer's JSON, null when it has none. A refusal throws with OpenCode's words and `status`.
   * @param {'GET' | 'POST' | 'DELETE'} method
   * @param {string} path
   * @param {{ directory?: string, body?: object, signal?: AbortSignal }} [options] - `directory`: the folder the request is about.
   */
  request(method, path, { directory, body, signal = AbortSignal.timeout(this.timeouts.request) } = {}) {
    return this.use(async () => {
      const { url, authorization } = await this.start()
      const target = new URL(path, url)
      if (directory) target.searchParams.set('location[directory]', directory)
      const response = await fetch(target, { method, signal, headers: { authorization, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
      const words = await response.text()
      let value = null
      try { value = words ? JSON.parse(words) : null } catch { /* An error page is told by its status. */ }
      if (response.ok) return value
      throw Object.assign(new Error(value?.message ?? value?.data?.message ?? `HTTP ${response.status}`), { status: response.status, errorName: value?._tag ?? value?.name })
    })
  }

  // What a folder offers, once the plugins that provide it are there: until then OpenCode lists nothing.
  async settled(directory) {
    const end = Date.now() + this.timeouts.settle
    while (!(await this.request('GET', '/api/plugin', { directory })).data.length && Date.now() < end) await sleep(this.timeouts.poll)
  }

  /** The models a partner can use now, with their providers and the one OpenCode starts on. */
  models() {
    return this.use(async () => {
      const directory = this.runDir
      await this.settled(directory)
      // A provider may still be asking its server which models there are: the list is taken once it stops changing.
      const end = Date.now() + this.timeouts.settle
      let models = []
      let before
      do {
        before = models.length
        models = (await this.request('GET', '/api/model', { directory })).data.filter(offered)
        if (models.length && models.length === before) break
        await sleep(this.timeouts.poll)
      } while (Date.now() < end)
      const [providers, preferred] = await Promise.all([this.request('GET', '/api/provider', { directory }), this.request('GET', '/api/model/default', { directory })])
      return { models, providers: providers.data, preferred: preferred.data ?? null }
    })
  }

  async skills(directory) {
    return this.use(async () => {
      await this.settled(directory)
      return (await this.request('GET', '/api/skill', { directory })).data
    })
  }

  /** What is connected, by name, and whether the user's OpenCode account is. */
  async connections() {
    return this.use(async () => {
      const directory = this.runDir
      await this.settled(directory)
      const connected = (await this.request('GET', '/api/integration', { directory })).data.filter(row => row.connections.length && !LEFT_OUT.has(row.id))
      return { account: connected.some(row => row.id === ACCOUNT), names: connected.map(row => row.name) }
    })
  }

  /** The account's plan usage; null without an account. */
  async usage() {
    return (await this.request('GET', '/api/experimental/usage/limits', { directory: this.runDir })).data
  }

  /**
   * One reply to `prompt`, with no session and no tools.
   * @param {{ prompt: string, model: { providerID: string, id: string, variant?: string }, signal: AbortSignal }} request
   */
  async generate({ prompt, model, signal }) {
    return (await this.request('POST', '/api/experimental/generate/text', { body: { prompt, model }, signal })).data.text
  }

  /**
   * Signs in to the user's OpenCode account: `open` gets the page to do it on, and OpenCode keeps what comes back.
   * @param {{ onStep: (step: string) => void, open: (url: string) => Promise<void> }} options
   * @returns {import('../engine/program-cli.js').ProgramTask}
   */
  login({ onStep, open }) {
    const abort = new AbortController()
    const work = this.use(async () => {
      const directory = this.runDir
      const path = `/api/integration/${ACCOUNT}`
      await this.settled(directory)
      const { data: account } = await this.request('GET', path, { directory })
      const method = account.methods.find(row => row.type === 'oauth')
      if (!method) throw new Error('这个版本的 OpenCode 不能从这里登录')
      const { data: attempt } = await this.request('POST', `${path}/connect/oauth`, { directory, body: { methodID: method.id } })
      const attemptPath = `${path}/connect/oauth/${encodeURIComponent(attempt.attemptID)}`
      try {
        if (abort.signal.aborted) return { ok: false, message: null }
        if (new URL(attempt.url).protocol !== 'https:') throw new Error('OpenCode 给的登录地址不安全')
        await open(attempt.url)
        const code = /code:\s*(\S+)/i.exec(attempt.instructions)?.[1]
        onStep(code ? `在浏览器里确认代码 ${code}` : '在浏览器里登录')
        for (;;) {
          await sleep(this.timeouts.login, undefined, { signal: abort.signal })
          const { data: state } = await this.request('GET', attemptPath, { directory })
          if (state.status === 'complete') return { ok: true, message: null }
          if (state.status === 'failed') return { ok: false, message: state.message }
          if (state.status === 'expired') return { ok: false, message: '登录超时，请重新登录' }
        }
      } finally {
        if (abort.signal.aborted) await this.request('DELETE', attemptPath, { directory }).catch(error => this.logger.warn('opencode sign-in not cancelled', { message: error.message }))
      }
    })
    return { done: work.catch(error => ({ ok: false, message: abort.signal.aborted ? null : error.message })), cancel: () => abort.abort() }
  }
}

const METERS = Object.freeze({ rolling: '5 小时额度', weekly: '本周额度', monthly: '本月额度' })

/**
 * The account's limits as the settings row shows them: the windows of an OpenCode Go plan, then the monthly budgets a
 * workspace sets. `resetsAt` is in seconds.
 * @param {any} info - `OpencodeService.usage`.
 * @returns {{ label: string, usedPercent: number, resetsAt: number }[]}
 */
export function usageMeters(info) {
  const meter = (label, percent, resetsAt) => ({ label, usedPercent: Math.max(0, Math.min(100, percent)), resetsAt: Math.floor(resetsAt / 1000) })
  return [
    ...Object.entries(METERS).filter(([key]) => info?.go?.[key]).map(([key, label]) => meter(label, info.go[key].percent, info.go[key].resetsAt)),
    ...(info?.budgets ?? []).filter(budget => budget.limit > 0).map(budget => meter('本月预算', budget.spent / budget.limit * 100, budget.resetsAt)),
  ]
}
