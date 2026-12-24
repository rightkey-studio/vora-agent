// What the engines on an official program the user installed (Antigravity,
// OpenCode, Pi) do alike: opening and keeping sessions, the partners' tools, and
// the list of models, which takes the program seconds to give.

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { silentLogger } from '../codex/app-server/client.js'
import { readOwnedText, writeTextAtomic } from '../partners/files.js'
import { EngineError } from './interface.js'
import { PartnerMcpBridge } from './partner-mcp.js'

const MODELS_FILE = 'models.json'
// One provider can list hundreds of models.
const MODELS_LIMIT = 4 * 1024 * 1024
const QUICK_MODEL_RE = /flash|haiku|mini|nano|lite|fast/i
const SIGN_IN_ACTION = '在设置的「模型供应商」里登录后再打开'
const UPDATE_ACTION = '在设置的「模型供应商」里更新后再打开'

/**
 * A subclass gives `id`, `source` (its name for the user), `createSession(spec)`
 * (a ProgramSession), `attach` on that session, `classify(error)`
 * (program-translator.js), `askModels()`: `{ at, models, … }` as the program
 * lists them now, or null when nobody is signed in, and from such a list
 * `sourcesOf(listed)`, the catalog's sources, and `defaultOf(listed)`, the model
 * of a route that names none.
 */
export class ProgramEngine {
  /**
   * @param {object} options
   * @param {string} options.binaryPath - the official program.
   * @param {string} options.dataDir - absolute; what Vora keeps for this engine.
   * @param {NodeJS.ProcessEnv} [options.env]
   * @param {import('../codex/app-server/client.js').Logger} [options.logger]
   * @param {Record<string, number>} options.timeouts - with `models`, how long a list of models holds.
   * @param {((image: { mediaType: string, data: string }) => Promise<{ mediaType: string, data: string }>) | null} [options.shrinkImage]
   * @param {() => boolean} [options.ownConfig] - whether sessions keep the user's own setup of the program; call `renew` when it changes.
   * @param {() => { provider: string, model: string } | null} [options.preferredModel] - the model the user chose for new tasks when it is one of these.
   */
  constructor({ binaryPath, dataDir, env = process.env, logger = silentLogger, timeouts, shrinkImage = null, ownConfig = () => false, preferredModel = () => null }) {
    if (!binaryPath || !dataDir) throw new TypeError(`${new.target.name} needs its program and a data directory`)
    Object.assign(this, { binaryPath, dataDir, env, logger, shrinkImage, ownConfig, preferredModel })
    this.timeouts = Object.freeze(timeouts)
    this.tools = new PartnerMcpBridge({ logger })
    this.handles = new Set()
    this.listed = null
    this.listing = null
    this.closed = false
  }

  failure(error) {
    if (error instanceof EngineError) return error
    const { code, message } = this.classify(error)
    if (code === 'ACCOUNT_SIGN_IN_REQUIRED') this.forgetModels()
    return new EngineError(code, message, { cause: error })
  }

  // ── sessions ───────────────────────────────────────────────────────────────

  start(spec) { return this.open(spec, null) }

  async resume(spec, nativeId) {
    if ([...this.handles].some(handle => handle.id === nativeId)) throw new EngineError('native-in-use', `${this.source.name} 对话已被其他会话打开`)
    return this.open(spec, nativeId)
  }

  async open(spec, nativeId) {
    if (this.closed) throw new EngineError('engine-closed', `${this.source.name} 已关闭`)
    const handle = this.createSession(spec)
    handle.id = nativeId
    handle.history = nativeId !== null
    this.handles.add(handle)
    try {
      handle.route = spec.tools ? await this.tools.mount(spec.tools(), () => handle.currentTurn()) : null
      await handle.attach(nativeId)
    } catch (error) {
      await handle.close()
      throw error
    }
    return handle
  }

  // ── models ─────────────────────────────────────────────────────────────────

  // The list is kept on disk and shown at once; an old one is read again behind it. `null` when nobody is signed in.
  async models() {
    this.listed ??= this.storedModels()
    if (!this.listed) return this.readModels()
    if (Date.now() - this.listed.at > this.timeouts.models) this.readModels().catch(error => this.logger.warn(`${this.source.name} models not read again`, { message: error.message }))
    return this.listed
  }

  get modelsPath() { return join(this.dataDir, MODELS_FILE) }

  storedModels() {
    try {
      const value = JSON.parse(readOwnedText(this.modelsPath) ?? 'null')
      return Array.isArray(value?.models) && value.models.length && Number.isFinite(value.at) ? value : null
    } catch {
      return null // A list that cannot be read is made again.
    }
  }

  readModels() {
    this.listing ??= this.listModels().finally(() => { this.listing = null })
    return this.listing
  }

  async listModels() {
    const listed = await this.askModels()
    if (!listed) {
      this.forgetModels()
      return null
    }
    if (!listed.models.length) throw new EngineError('unavailable', `${this.source.name} 没有给出模型`)
    this.listed = listed
    writeTextAtomic(this.modelsPath, `${JSON.stringify(listed)}\n`, MODELS_LIMIT)
    return listed
  }

  /** The list may no longer hold (signed out, another account, a model gone): it is asked again when next needed. */
  forgetModels() {
    const known = this.listed ?? this.storedModels()
    this.listed = null
    if (known) writeTextAtomic(this.modelsPath, 'null\n')
  }

  async catalog() {
    const failed = (code, message, action) => ({ sources: [], fallback: null, failures: [{ ...this.source, code, message, ...(action ? { action } : {}) }] })
    try {
      const listed = await this.models()
      if (!listed) return failed('signed-out', `${this.source.name} 还没有登录`, SIGN_IN_ACTION)
      return { sources: this.sourcesOf(listed), fallback: this.defaultOf(listed), failures: [] }
    } catch (error) {
      if (error.code === 'outdated') return failed(error.code, error.message, UPDATE_ACTION)
      return failed('unavailable', `${this.source.name} 没有响应：${error?.message ?? String(error)}`)
    }
  }

  /** A folder for work that belongs to no project. */
  runDir() {
    const path = join(this.dataDir, 'run')
    mkdirSync(path, { recursive: true, mode: 0o700 })
    return path
  }

  // ── the end ────────────────────────────────────────────────────────────────

  /** Closes every session, then what the engine itself runs (`stopProgram`) and the partners' tools. */
  async shutdown() {
    this.closed = true
    await Promise.allSettled([...this.handles].map(handle => handle.close()))
    try {
      await this.stopProgram()
    } finally {
      await this.tools.close()
    }
  }
}

/**
 * The model of a provider that is quick enough to talk beside its others, by the names providers give such models: the newest of them.
 * @param {{ provider: string, id: string, released?: number }[]} models
 */
export const quickModel = (models, provider) => models.filter(model => model.provider === provider && QUICK_MODEL_RE.test(model.id)).sort((a, b) => (b.released ?? 0) - (a.released ?? 0))[0]

/** `work` with its answer cut short when `signal` aborts; aborted work ends on its own. */
export async function unlessAborted(signal, work) {
  let onAbort
  const aborted = new Promise((_, reject) => {
    onAbort = () => reject(signal.reason)
    signal.addEventListener('abort', onAbort, { once: true })
  })
  try {
    return await Promise.race([work, aborted])
  } catch (error) {
    work.catch(() => {})
    signal.throwIfAborted()
    throw error
  } finally {
    signal.removeEventListener('abort', onAbort)
  }
}
