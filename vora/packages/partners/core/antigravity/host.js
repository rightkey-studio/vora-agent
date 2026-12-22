// The `agy acp` process every partner session of this computer runs on, and
// where it keeps its data. `--process-per-session` gives each session a worker
// of its own: in one process `agy` 1.6.2 applies the rules (AGENTS.md) and
// skills of every open session's folder to all of them. It runs in a folder of
// its own for the same reason: the folder it starts in counts for every session.
//
// Its data (sessions, settings) stays in `dataDir`, apart from the user's own
// Antigravity. With the user's own setup kept, `agy` reads the user's
// `~/.gemini` and still keeps the sessions in `dataDir`, so a session goes on
// when the setting changes. The sign-in is in the system keychain either way.

import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, relative } from 'node:path'
import { ACP_PROTOCOL_VERSION, AcpClient } from '../acp/client.js'
import { resolveCodexProxyEnv } from '../codex/proxy.js'
import { EngineError } from '../engine/interface.js'
import { createStdioTransport } from '../engine/stdio-transport.js'

const SESSIONS = 'antigravity-cli'
const CLIENT_INFO = Object.freeze({ name: 'vora', title: 'Vora', version: '1' })
const CLIENT_CAPABILITIES = Object.freeze({ fs: { readTextFile: false, writeTextFile: false }, terminal: false, elicitation: { form: {} } })

/** Where `agy` keeps the sessions and what it makes for them, whichever setup it runs with. */
export const agySessionsDir = dataDir => join(dataDir, SESSIONS)

/**
 * The program's arguments; `null` when the user's own setup cannot be kept: `agy` takes the sessions' folder only
 * relative to `~/.gemini`, and none leads to another Windows drive.
 * @param {{ dataDir: string, ownConfig: boolean, home?: string }} options
 */
export function agyArguments({ dataDir, ownConfig, home = homedir() }) {
  if (!ownConfig) return ['acp', '--process-per-session', `--gemini-dir=${dataDir}`]
  const userDir = join(home, '.gemini')
  const sessions = relative(userDir, agySessionsDir(dataDir))
  return isAbsolute(sessions) ? null : ['acp', '--process-per-session', `--gemini-dir=${userDir}`, `--app-data-dir=${sessions}`]
}

export class AntigravityHost {
  /**
   * @param {object} options
   * @param {string} options.binaryPath
   * @param {string} options.dataDir
   * @param {boolean} options.ownConfig
   * @param {NodeJS.ProcessEnv} options.env
   * @param {string} [options.home]
   * @param {import('../codex/app-server/client.js').Logger} options.logger
   * @param {number} options.startTimeoutMs
   * @param {(host: AntigravityHost) => void} options.onUnused - no session is open and none is being opened or closed.
   */
  constructor({ binaryPath, dataDir, ownConfig, env, home, logger, startTimeoutMs, onUnused }) {
    Object.assign(this, { binaryPath, dataDir, ownConfig, env, home, logger, startTimeoutMs, onUnused })
    // Session ID → who hears about it: `update(update)`, `request(method, params)`, `exited(error)`.
    this.sessions = new Map()
    // Session ID → the commands it lists, and who waits for them; `agy` sends them right after a session opens.
    this.commands = new Map()
    this.commandWaits = new Map()
    this.users = 0
    this.lingerTimer = null
    this.client = null
    this.starting = null
    this.closed = false
  }

  get busy() { return this.users > 0 || this.sessions.size > 0 }

  /** Runs `work` with the process kept for it. */
  async use(work) {
    clearTimeout(this.lingerTimer)
    this.users += 1
    try {
      return await work()
    } finally {
      this.users -= 1
      if (!this.busy && !this.closed) this.onUnused(this)
    }
  }

  notified(method, params) {
    if (method !== 'session/update' || !params?.update) return
    const { sessionId, update } = params
    if (update.sessionUpdate === 'available_commands_update') {
      this.commands.set(sessionId, update.availableCommands ?? [])
      this.commandWaits.get(sessionId)?.()
    }
    this.sessions.get(sessionId)?.update(update)
  }

  /** The commands of a session just opened; none when `agy` lists none in time. */
  async commandsOf(sessionId, timeoutMs) {
    if (!this.commands.has(sessionId)) {
      await new Promise(resolve => {
        const timer = setTimeout(resolve, timeoutMs)
        this.commandWaits.set(sessionId, () => { clearTimeout(timer); resolve() })
      })
      this.commandWaits.delete(sessionId)
    }
    return this.commands.get(sessionId) ?? []
  }

  /** Starts the process on first use, and again after it exited. */
  start() {
    if (this.closed) return Promise.reject(new EngineError('engine-closed', 'Antigravity 已关闭'))
    this.starting ??= this.open().catch(error => {
      this.starting = null
      throw error
    })
    return this.starting
  }

  async open() {
    const args = agyArguments(this)
    if (!args) throw new EngineError('own-config-unavailable', '你的 Antigravity 配置和 Vora 的数据不在同一个磁盘，不能沿用')
    const cwd = join(this.dataDir, 'run')
    mkdirSync(cwd, { recursive: true, mode: 0o700 })
    const client = new AcpClient({
      createTransport: () => createStdioTransport({ binaryPath: this.binaryPath, args, cwd, env: resolveCodexProxyEnv(this.env) }),
      onNotification: (method, params) => this.notified(method, params),
      onRequest: async (method, params) => {
        const session = this.sessions.get(params?.sessionId)
        if (!session) throw new Error(`no session for ${method}`)
        return session.request(method, params)
      },
      onExit: error => this.exited(client, error),
      logger: this.logger,
    })
    this.client = client
    try {
      await client.request('initialize', { protocolVersion: ACP_PROTOCOL_VERSION, clientCapabilities: CLIENT_CAPABILITIES, clientInfo: CLIENT_INFO }, { timeoutMs: this.startTimeoutMs })
      return client
    } catch (error) {
      await client.close().catch(closeError => this.logger.warn('agy did not exit', { message: closeError.message }))
      throw error
    }
  }

  exited(client, error) {
    if (this.client !== client) return
    this.logger.warn('agy exited', { message: error.message })
    this.client = null
    this.starting = null
    const sessions = [...this.sessions.values()]
    this.sessions.clear()
    this.commands.clear()
    for (const session of sessions) session.exited(error)
    if (!this.busy && !this.closed) this.onUnused(this)
  }

  async request(method, params, options) {
    const client = await this.start()
    if (method === 'session/close') this.commands.delete(params.sessionId)
    return client.request(method, params, options)
  }

  notify(method, params) {
    this.client?.notify(method, params)
  }

  /** Ends the process; its sessions are resumed on another one. */
  async close() {
    this.closed = true
    const { client, starting } = this
    this.client = null
    this.sessions.clear()
    await starting?.catch(() => {}) // A start that failed has closed its own client.
    await client?.close()
  }
}
