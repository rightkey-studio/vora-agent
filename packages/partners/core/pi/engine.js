// The Pi engine: one partner session is one session of the user's own `pi`,
// driven over its RPC mode. Pi has no plan and no account: it runs on the API
// keys the user gave to it in Settings → Model engines, handed to each process as it
// starts and written nowhere (cli.js, bridge.js).
//
// What Pi does that shapes this engine, read in the docs and source of 1.10 and
// tried on it:
// - A process is one session, so each partner session has its own.
// - It asks before nothing. The extension Vora loads into it (bridge.js) asks
//   here before every tool call, and a session without it is not used.
// - Commands it runs get its environment, so the extension removes the keys
//   from there before the first one.
// - A prompt is answered when it is taken; `agent_settled` says that nothing
//   goes on by itself, retries and handed-in inputs included. An input shows as
//   a user message once the model is about to read it.
// - `--session-id` makes a session that is not there, so a lost one shows as
//   one without messages.
// - It never speaks again by itself after a turn.

import { randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EngineError } from '../engine/interface.js'
import { PERMISSION_ASK, PERMISSION_FULL } from '../engine/permissions.js'
import { versionAtLeast } from '../engine/program-cli.js'
import { ProgramEngine, quickModel, unlessAborted } from '../engine/program-engine.js'
import { CANCELLED, ProgramSession, isInside, skillsText } from '../engine/program-session.js'
import { addUsage } from '../engine/program-translator.js'
import { createStdioTransport } from '../engine/stdio-transport.js'
import { clockText, partnerInstructions } from '../engine/turn-input.js'
import { readOwnedText, writeTextAtomic } from '../partners/files.js'
import { PI_MINIMUM_VERSION, piEnv, piExecutable, piVersion } from './cli.js'
import { PiClient } from './client.js'
import { piContext } from './context.js'
import { PiTranslator, classifyPiError, describeCall, isPartnerTool } from './translator.js'

export const PI_ENGINE_ID = 'pi'
export const PI_SOURCE = Object.freeze({ id: 'pi', name: 'Pi' })

/**
 * In milliseconds. `start` is a cold start; `control` bounds a setting, a stop or a close. `idle`: a session unused
 * this long is let go and resumed when it is next needed. `quiet` and `unanswered` are for programs that speak by themselves.
 */
export const PI_TIMEOUTS = Object.freeze({ start: 30_000, control: 10_000, quiet: 5_000, unanswered: 120_000, idle: 10 * 60_000, models: 24 * 60 * 60_000 })

const BRIDGE = readFileSync(new URL('./bridge.js', import.meta.url), 'utf8')
const BRIDGE_CALL = 'vora:call'
// Nothing the user or a project set up for Pi: their extensions would run outside Vora's approvals. A project's AGENTS.md still applies.
const ISOLATED = Object.freeze(['--mode', 'rpc', '--no-extensions', '--no-skills', '--no-prompt-templates', '--no-themes', '--no-approve'])
const INSTRUCTIONS = 'instructions'
const SESSIONS = 'sessions'
const TEXT_LIMIT = 1024 * 1024
const LEVELS = Object.freeze(['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'])
// Pi offers these two only where the model names a value for them.
const NAMED_LEVELS = new Set(['xhigh', 'max'])
const DEFAULT_LEVELS = Object.freeze(['medium', 'high'])
const NOTHING_TO_COMPACT_RE = /nothing to compact|already compacted/i

const READING = new Set(['read', 'grep', 'find', 'ls'])
const WRITING = new Set(['write', 'edit'])
const NATIVE_TOOLS = Object.freeze([
  { name: 'bash', description: '在这台电脑上执行命令，受审批约束。' },
  { name: 'read', description: '读取文件。' },
  { name: 'write', description: '写入文件。' },
  { name: 'edit', description: '修改文件。' },
])

const toolNames = tools => tools.map(tool => tool.name).sort().join('\n')

/** What a session is told beyond Pi's own instructions. */
export function sessionInstructions(spec) {
  const roots = spec.writableRoots().filter(root => root !== spec.workingDir)
  return [partnerInstructions(spec.prompt()), skillsText(spec.skills()), roots.length ? `除了当前目录，这些文件夹也可以读写：\n${roots.map(root => `- ${root}`).join('\n')}` : ''].filter(Boolean).join('\n\n')
}

/** Where a path given to one of Pi's file tools leads, as Pi resolves it. */
function placeOf(path, workingDir) {
  if (path === '~') return homedir()
  if (/^~[/\\]/.test(path)) return join(homedir(), path.slice(2))
  if (path.startsWith('file://')) {
    try { return fileURLToPath(path) } catch { return null } // Pi refuses it too.
  }
  return resolve(workingDir, path)
}

/** Whether a file, there already or not, is in one of `roots`: a new one is where the nearest folder above it is. */
function belongsTo(path, roots) {
  let place = path
  try {
    while (!lstatSync(place, { throwIfNoEntry: false }) && dirname(place) !== place) place = dirname(place)
  } catch {
    return false // What cannot be looked at is for the user to decide.
  }
  return isInside(place, roots)
}

class PiSession extends ProgramSession {
  background = false
  compactPrompt = null

  constructor(engine, spec) {
    super(engine, spec)
    this.client = null
    this.instructionsPath = join(engine.dataDir, INSTRUCTIONS, `${randomUUID()}.md`)
    this.instructions = null
    this.sessionFile = null
    this.config = { model: null, effort: null }
    // Whether its tools or the user's keys changed since it was opened.
    this.outdated = false
    // Inputs handed to the running turn and not read yet, in their order.
    this.unread = []
  }

  get stale() { return this.loaded && this.outdated }

  // ── the native session ─────────────────────────────────────────────────────

  /** Opens a new session, or the one with `nativeId`, on a process of its own. */
  async attach(nativeId = null) {
    this.outdated = false
    this.writeInstructions()
    const id = nativeId ?? randomUUID()
    const { client, state } = await this.engine.launch({
      args: ['--session-dir', join(this.engine.dataDir, SESSIONS), '--session-id', id, ...(this.spec.chatOnly ? ['--no-builtin-tools'] : [])],
      cwd: this.spec.workingDir,
      setup: { instructions: this.instructionsPath, ...(this.route ? { mcp: this.route.piServer() } : {}) },
      onClient: opening => { this.client = opening },
      onEvent: (event, from) => { if (this.client === from) this.event(event) },
      onExit: (error, from) => { if (this.client === from) this.exited(error) },
    }).catch(error => {
      this.client = null
      throw error
    })
    if (nativeId && this.history && !state.messageCount) {
      this.client = null
      await client.close().catch(error => this.engine.logger.warn('pi did not exit', { message: error.message }))
      throw new EngineError('native-missing', 'Pi 对话已不存在')
    }
    this.id ??= state.sessionId
    this.sessionFile = state.sessionFile ?? null
    this.config = { model: null, effort: null }
    this.translator ??= new PiTranslator({ sessionId: this.id, emit: event => this.emit(event), model: () => this.config.model })
    this.loaded = true
    this.awaitIdle()
  }

  // Read by the extension before each run.
  writeInstructions() {
    const instructions = sessionInstructions(this.spec)
    if (instructions === this.instructions) return
    mkdirSync(dirname(this.instructionsPath), { recursive: true, mode: 0o700 })
    writeTextAtomic(this.instructionsPath, `${instructions}\n`, TEXT_LIMIT)
    this.instructions = instructions
  }

  async load() {
    clearTimeout(this.idleTimer)
    await this.releasing
    if (this.loaded && !this.outdated) return
    await this.release()
    await this.attach(this.id)
  }

  // Ends the session's process; the session stays in its file and is resumed by its ID.
  release() {
    clearTimeout(this.idleTimer)
    const { client } = this
    if (!this.loaded) {
      // Closed while its process still starts: ending that fails the opening.
      if (!this.closed || !client) return this.releasing ?? Promise.resolve()
      this.client = null
      return client.close()
    }
    this.loaded = false
    this.client = null
    this.unread = []
    this.translator?.dropCalls()
    this.releasing = client.close()
      .catch(error => this.engine.logger.warn('pi did not exit', { message: error.message }))
      .then(() => { this.releasing = null })
    return this.releasing
  }

  // The model and effort of the route, set where they differ. Permissions are answered here, by the route as it is.
  async configure() {
    this.writeInstructions()
    const { native, model, effort } = await this.engine.runningRoute(this.spec.currentRoute())
    if (model !== this.config.model) {
      await this.client.request('set_model', native, { timeoutMs: this.timeouts.control }).catch(error => {
        this.engine.forgetModels()
        throw new EngineError('model-unavailable', `Pi 现在不能用这个模型：${error.message}`, { cause: error })
      })
      // Another model may take another effort by itself.
      this.config = { model, effort: null }
    }
    if (effort && effort !== this.config.effort) {
      await this.client.request('set_thinking_level', { level: effort }, { timeoutMs: this.timeouts.control })
      this.config.effort = effort
    }
  }

  // ── turns ──────────────────────────────────────────────────────────────────

  static message(blocks) {
    const images = blocks.filter(block => block.type === 'image')
    return { message: blocks.filter(block => block.type === 'text').map(block => block.text).join('\n\n'), ...(images.length ? { images } : {}) }
  }

  prompt(turn, blocks) {
    if (turn.kind === 'compaction') {
      this.client.request('compact').then(() => this.endTurn(turn, 'completed'), error => this.notCompacted(turn, error))
      return
    }
    turn.ended = null
    turn.promptUnread = true
    this.client.request('prompt', PiSession.message(blocks)).catch(error => { if (this.turn === turn) this.refuseTurn(turn, error) })
  }

  notCompacted(turn, error) {
    if (turn.interruptRequested) this.endTurn(turn, 'interrupted')
    else this.failTurn(turn, NOTHING_TO_COMPACT_RE.test(error.message) ? new EngineError('nothing-to-compact', error.message) : error)
  }

  async compact() {
    try {
      return await super.compact()
    } catch (error) {
      if (error.code === 'nothing-to-compact') return { compacted: false }
      throw error
    }
  }

  async deliverSteer(turn, input) {
    turn.steering ??= new Set()
    // Known before Pi answers: the model may read it at once.
    this.unread.push(input)
    const handing = this.client.request('steer', PiSession.message(this.steerBlocks(input)), { timeoutMs: this.timeouts.control })
    turn.steering.add(handing)
    try {
      await handing
    } catch (error) {
      this.unread = this.unread.filter(row => row !== input)
      throw new EngineError('steer-refused', `Pi 没有收下插话：${error.message}`, { cause: error })
    } finally {
      turn.steering.delete(handing)
    }
  }

  steerBlocks(input) { return [{ type: 'text', text: clockText(input.timeZone) }, ...this.inputBlocks(input)] }

  /** Pi has nothing left to do for the turn. */
  async settled(turn, { aborted }) {
    await Promise.allSettled(turn.steering ?? [])
    if (this.turn !== turn) return
    const { stopReason, errorMessage } = turn.ended ?? {}
    if (aborted || turn.interruptRequested) {
      this.unread = []
      this.endTurn(turn, 'interrupted')
      return
    }
    const waiting = this.unread.splice(0)
    // Handed in as the turn ended, they would wait in Pi for the next prompt.
    if (waiting.length) await this.client.request('clear_queue', {}, { timeoutMs: this.timeouts.control }).catch(error => this.engine.logger.warn('pi queue not cleared', { message: error.message }))
    if (this.turn !== turn) return
    if (stopReason === 'error') this.failTurn(turn, new Error(errorMessage || 'Pi 本轮出错'))
    else if (waiting.length && !turn.interruptRequested) {
      for (const input of waiting) this.steered(turn, input)
      this.prompt(turn, waiting.flatMap(input => this.steerBlocks(input)))
    } else if (stopReason === 'length') this.endTurn(turn, 'error', { code: 'pi-max-tokens', message: 'Pi 的回复达到长度上限，没有写完。' })
    else this.endTurn(turn, turn.interruptRequested ? 'interrupted' : 'completed')
  }

  // What waits in Pi's queue would go on after the stop.
  stopNative() {
    const { client } = this
    this.unread = []
    for (const command of ['clear_queue', 'abort']) client?.request(command).catch(error => this.engine.logger.warn('pi did not stop', { command, message: error.message }))
  }

  // The model and effort of a turn stay what it began with; another permission mode counts from the next call on.
  routeChanged() { return true }

  // The folders and what the partner is told are read as they are now. Pi lists the partner's tools when it opens the
  // session, so others need it opened again.
  refresh() {
    this.writeInstructions()
    const tools = this.route && this.spec.tools()
    if (!tools || toolNames(tools) === toolNames([...this.route.tools.values()])) return
    this.route.setTools(tools)
    this.outdated = true
  }

  async nativeTools() { return NATIVE_TOOLS }

  // ── what Pi reports ────────────────────────────────────────────────────────

  event(event) {
    if (event.type === 'extension_ui_request') {
      void this.dialog(event)
      return
    }
    const { turn } = this
    if (this.closed || !turn || turn.kind === 'compaction') return
    switch (event.type) {
      case 'message_start':
        if (event.message.role === 'user') this.userMessage(turn)
        else if (event.message.role === 'assistant') {
          this.handed(turn)
          this.translator.begin()
        }
        return
      case 'auto_retry_start':
        this.retrying(event.errorMessage, event.delayMs)
        return
      case 'auto_retry_end':
        if (event.success) this.gotThrough()
        return
      case 'message_update':
        this.gotThrough()
        this.translator.block(event.assistantMessageEvent)
        return
      case 'message_end':
        if (event.message.role === 'assistant') this.replyEnded(turn, event.message)
        return
      case 'tool_execution_start':
        this.translator.callStarted(event)
        return
      case 'tool_execution_end':
        this.translator.callEnded(event)
        return
      case 'agent_settled':
        void this.settled(turn, event)
        return
      default:
    }
  }

  // The first of a prompt is the prompt itself; each other is an input handed in, now read.
  userMessage(turn) {
    if (turn.promptUnread) turn.promptUnread = false
    else if (this.unread.length) this.steered(turn, this.unread.shift())
  }

  replyEnded(turn, { stopReason, errorMessage, usage }) {
    // Pi writes the session's file from its first reply on.
    this.history = true
    turn.ended = { stopReason, errorMessage }
    if (usage?.totalTokens) turn.usage = addUsage(turn.usage, { inputTokens: usage.input + usage.cacheWrite, cachedReadTokens: usage.cacheRead, outputTokens: usage.output })
    if (!usage?.totalTokens) return
    const { model } = this.spec.currentRoute()
    const window = this.engine.listed?.models.find(row => row.id === model)?.window ?? null
    this.emit({ type: 'usage', used: usage.totalTokens, window, input: usage.input + usage.cacheRead + usage.cacheWrite, cached: usage.cacheRead, output: usage.output })
  }

  // Pi waits for the answer. Only Vora's own extension is loaded, so any other dialog is Pi's own and is declined.
  async dialog({ id, method, title, message }) {
    const { client } = this
    if (!['confirm', 'select', 'input', 'editor'].includes(method)) return
    let confirmed = false
    try {
      confirmed = method === 'confirm' && title === BRIDGE_CALL && await this.allows(JSON.parse(message))
    } catch (error) {
      this.engine.logger.error('pi call not decided', { message: error.message })
    }
    client?.answer(id, confirmed ? { confirmed } : { cancelled: true })
  }

  async allows(call) {
    const { turn } = this
    if (this.closed || !turn || turn.interruptRequested || turn.kind === 'compaction') return false
    const own = isPartnerTool(call.name)
    const reading = READING.has(call.name)
    const place = !own && (reading || WRITING.has(call.name)) ? placeOf(String(call.input?.path ?? '.'), this.spec.workingDir) : null
    // As the other engines do: in the session's own folders it reads and edits without asking.
    if (place && !this.spec.chatOnly && belongsTo(place, [this.spec.workingDir, ...this.spec.writableRoots()])) return true
    const decision = await this.decide({ id: call.id, call: describeCall(call), title: call.name, own, reads: reading && place ? [place] : [] })
    return decision !== CANCELLED && decision === 'allow'
  }

  exited() {
    this.client = null
    this.unread = []
    super.exited()
  }

  async teardown() {
    await super.teardown()
    rmSync(this.instructionsPath, { force: true })
    // One that only talked is never resumed.
    if (this.spec.chatOnly && this.sessionFile) rmSync(this.sessionFile, { force: true })
  }
}

// Pi reads a leading `!` as a command to run and `$` as a variable to put in.
const literal = key => key.split('$').join('$$').replace(/^!/, () => '$!')

/** Pi's own ID of a source: a provider it knows by itself, or one of the user's, kept apart from those. */
const nativeProvider = ({ id, catalog }) => catalog ?? `vora-${id}`

const FREE = Object.freeze({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })

/** One of the user's keys as Pi registers it. */
function providerOf(source) {
  const { name, key, api, url, models } = source
  const config = source.catalog ? { apiKey: literal(key) } : {
    name, baseUrl: url, api, apiKey: literal(key),
    // No price is known for them, and Vora shows none.
    models: models.map(model => ({ ...model, reasoning: false, cost: FREE })),
  }
  return { id: nativeProvider(source), config }
}

const effortsOf = ({ reasoning, thinkingLevelMap = {} }) => (reasoning ? LEVELS.filter(level => (NAMED_LEVELS.has(level) ? typeof thinkingLevelMap[level] === 'string' : thinkingLevelMap[level] !== null)) : [])
const defaultEffort = efforts => DEFAULT_LEVELS.find(level => efforts.includes(level)) ?? efforts.at(-1)

/**
 * @typedef {object} PiKey - one API key the user gave to Pi.
 * @property {string} id - the source's ID, the same as for the built-in engine.
 * @property {string} name
 * @property {string} key
 * @property {string} [catalog] - a provider Pi knows with its models; without it the endpoint is given:
 * @property {'openai-completions' | 'openai-responses' | 'anthropic-messages'} [api]
 * @property {string} [url]
 * @property {{ id: string, name: string, contextWindow: number, maxTokens: number, input: string[] }[]} [models]
 */
export class PiEngine extends ProgramEngine {
  id = PI_ENGINE_ID
  source = PI_SOURCE
  capabilities = Object.freeze({ steer: true, imageInput: true, nativeCompaction: true, nativeSubagents: false, mcp: true, plan: false })
  // The models are those of the user's keys, so the catalog names the quick one.
  auxiliaryDefault = null

  /**
   * @param {ConstructorParameters<typeof ProgramEngine>[0] & { args?: string[], keys: () => Promise<PiKey[]>, timeouts?: Partial<typeof PI_TIMEOUTS> }} options -
   *   `binaryPath` and `args` are of the official `pi` (cli.js); `keys` are read again for each process; call `renew` when they change.
   */
  constructor({ args = [], keys, timeouts, ...options }) {
    super({ ...options, timeouts: { ...PI_TIMEOUTS, ...timeouts } })
    this.args = args
    this.keys = keys
    // What a process that ended without closing its sessions left.
    rmSync(join(this.dataDir, INSTRUCTIONS), { recursive: true, force: true })
    // Pi loads its extension from a real file, which a packaged Vora has none of.
    this.bridgePath = join(this.dataDir, 'bridge.js')
    mkdirSync(this.dataDir, { recursive: true, mode: 0o700 })
    if (readOwnedText(this.bridgePath) !== BRIDGE) writeTextAtomic(this.bridgePath, BRIDGE, TEXT_LIMIT)
  }

  createSession(spec) { return new PiSession(this, spec) }
  classify(error) { return classifyPiError(error) }

  /**
   * Starts a Pi and waits until it answers with Vora's extension at work; one that does not is ended.
   * @param {object} options
   * @param {string[]} options.args
   * @param {string} options.cwd
   * @param {object} options.setup - what bridge.js reads, beside the keys.
   * @param {(event: object, client: PiClient) => void} options.onEvent
   * @param {(error: Error, client: PiClient) => void} [options.onExit]
   * @param {(client: PiClient) => void} [options.onClient] - gets the client before Pi has answered.
   */
  async launch({ args, cwd, setup, onEvent, onExit = () => {}, onClient = () => {} }) {
    const providers = (await this.keys()).map(providerOf)
    const env = await piEnv({ env: this.env, dataDir: this.dataDir, binaryPath: this.binaryPath, args: this.args, setup: { providers, ...setup } })
    const client = new PiClient({
      createTransport: () => createStdioTransport({
        binaryPath: piExecutable(this.binaryPath, this.args, env), cwd,
        args: [...this.args, ...ISOLATED, ...(setup.mcp ? ['-e', 'builtin:mcp'] : []), '-e', this.bridgePath, ...args],
        env,
      }),
      onEvent: event => onEvent(event, client),
      onExit: error => onExit(error, client),
      logger: this.logger,
    })
    onClient(client)
    try {
      const [state, { commands }] = await Promise.all([client.request('get_state', {}, { timeoutMs: this.timeouts.start }), client.request('get_commands', {}, { timeoutMs: this.timeouts.start })])
      // Without it Pi would run every tool call unasked.
      if (!commands.some(command => command.name === 'vora')) throw new EngineError('unavailable', 'Pi 没有加载 Vora 的扩展')
      return { client, state }
    } catch (error) {
      await client.close().catch(closeError => this.logger.warn('pi did not exit', { message: closeError.message }))
      throw this.failure(error)
    }
  }

  /** The user's keys changed or Pi was updated: every session moves to a new process, a running one after its turn. */
  renew() {
    this.forgetModels()
    for (const handle of this.handles) {
      handle.outdated = true
      if (!handle.running) void handle.release()
    }
  }

  // ── models ─────────────────────────────────────────────────────────────────

  async askModels() {
    const { version, message } = await piVersion({ path: this.binaryPath, args: this.args }, { env: this.env })
    if (!version) throw new EngineError('unavailable', message)
    if (!versionAtLeast(version, PI_MINIMUM_VERSION)) throw new EngineError('outdated', `Pi ${version} 太旧，需要 ${PI_MINIMUM_VERSION} 以上`)
    const sources = await this.keys()
    const { client } = await this.launch({ args: ['--no-session', '--no-tools'], cwd: this.runDir(), setup: {}, onEvent: () => {} })
    try {
      const { models: offered } = await client.request('get_available_models', {}, { timeoutMs: this.timeouts.control })
      const models = sources.flatMap(source => offered.filter(model => model.provider === nativeProvider(source)).map(({ id, name, ...model }) => ({ provider: source.id, native: model.provider, id, name: name || id, window: model.contextWindow ?? null, efforts: effortsOf(model) })))
      return { at: Date.now(), models, names: Object.fromEntries(sources.map(({ id, name }) => [id, name])) }
    } finally {
      await client.close().catch(error => this.logger.warn('pi did not exit', { message: error.message }))
    }
  }

  // A list kept from before the keys changed, while no Pi was attached, is not used.
  async models() {
    const ids = (await this.keys()).map(key => key.id)
    const known = this.listed ??= this.storedModels()
    if (known && JSON.stringify(Object.keys(known.names)) !== JSON.stringify(ids)) this.forgetModels()
    return super.models()
  }

  sourcesOf({ models, names }) {
    return Object.entries(names).map(([id, name]) => ({ id, name, models: models.filter(model => model.provider === id).map(({ id: model, name }) => ({ id: model, name })) })).filter(source => source.models.length)
  }

  defaultOf({ models }) {
    const chosen = this.preferredModel()
    const { provider, id } = models.find(model => model.provider === chosen?.provider && model.id === chosen.model) ?? models[0]
    return { provider, model: id }
  }

  // The session's file holds what each turn's model read (context.js).
  async readContext(nativeId, input) {
    const directory = join(this.dataDir, SESSIONS)
    const file = (await readdir(directory)).find(name => name.endsWith(`_${nativeId}.jsonl`))
    return file ? piContext(await readFile(join(directory, file), 'utf8'), input) : null
  }

  // Without a key of its own it has nothing to list, which is no failure of Pi's.
  async catalog() {
    if (!(await this.keys()).length) return { sources: [], fallback: null, failures: [] }
    const catalog = await super.catalog()
    const small = catalog.fallback && quickModel(this.listed?.models ?? [], catalog.fallback.provider)
    return small ? { ...catalog, small: { provider: small.provider, model: small.id } } : catalog
  }

  async modelOf({ provider, model }) {
    if (!(await this.keys()).some(key => key.id === provider)) return undefined
    return (await this.models()).models.find(row => row.provider === provider && row.id === model)
  }

  // What a turn runs on, always named, so it is what the composer shows.
  async runningRoute(route) {
    const chosen = route.model ? route : (await this.catalog()).fallback
    const model = chosen && await this.modelOf(chosen)
    if (!model) throw new EngineError('model-unavailable', '这个模型的密钥现在不由 Pi 运行。在设置的「模型引擎」里改回来，或换一个模型')
    return { native: { provider: model.native, modelId: model.id }, model: `${model.provider}/${model.id}`, effort: model.efforts.includes(route.reasoningEffort) ? route.reasoningEffort : defaultEffort(model.efforts) ?? null }
  }

  async describeModel(route) {
    const { efforts = [] } = await this.modelOf(route) ?? {}
    return { efforts: efforts.map(id => ({ id, name: id })), ...(efforts.length ? { defaultEffort: defaultEffort(efforts) } : {}) }
  }

  async workModes() { return [] }
  // It has no reviewer of its own that could answer in the user's place.
  async permissionModes() { return [PERMISSION_ASK, PERMISSION_FULL] }
  // It runs without skills of its own finding; the partner's are in its instructions.
  async sharedSkills() { return [] }

  // Pi takes no output limit for a single reply, so `maxTokens` goes unused.
  async completeText({ route, system = '', prompt, signal, onLimited }) {
    signal.throwIfAborted()
    const { native } = await this.runningRoute(route)
    const { efforts } = await this.modelOf(route)
    let client = null
    const answer = Promise.withResolvers()
    let reply = null
    const work = (async () => {
      ({ client } = await this.launch({
        args: ['--no-session', '--no-tools', '--no-context-files'], cwd: this.runDir(), setup: { system },
        onEvent: event => {
          if (event.type === 'message_end' && event.message.role === 'assistant') reply = event.message
          else if (event.type === 'agent_settled') answer.resolve()
          else if (event.type === 'auto_retry_start' && this.failure(new Error(event.errorMessage)).code === 'RATE_LIMIT') onLimited?.(event.delayMs)
        },
        onExit: answer.reject,
        onClient: opening => { client = opening },
      }))
      await client.request('set_model', native, { timeoutMs: this.timeouts.control })
      if (efforts.length) await client.request('set_thinking_level', { level: efforts[0] }, { timeoutMs: this.timeouts.control })
      await client.request('prompt', { message: prompt })
      await answer.promise
      if (reply?.stopReason === 'error') throw new Error(reply.errorMessage || 'Pi 没有返回内容')
      return reply?.content.map(part => (part.type === 'text' ? part.text : '')).join('').trim()
    })()
    answer.promise.catch(() => {}) // Pi may go away before anyone waits for the reply.
    try {
      const text = await unlessAborted(signal, work)
      if (!text) throw new EngineError('empty-response', 'Pi 没有返回内容')
      return text
    } catch (error) {
      signal.throwIfAborted()
      throw this.failure(error)
    } finally {
      await client?.close().catch(error => this.logger.warn('pi did not exit', { message: error.message }))
    }
  }

  // Every process it runs is a session's or ends with its question.
  async stopProgram() {}
}
