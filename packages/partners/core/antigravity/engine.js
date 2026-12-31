// The Antigravity engine: one partner session is one session of the user's own
// `agy`, driven over the Agent Client Protocol (host.js). `agy` signs in by
// itself; this module never reads its credentials (partners-plan §3 rule 7).
//
// What `agy` does that shapes this engine, all observed on 1.6.2:
// - A prompt sent while another runs joins it: the earlier one returns at once
//   and the later one carries the turn on, so a turn ends with its last prompt.
// - A background command it calls a daemon outlives the turn, and when it ends
//   the model speaks again with no prompt open. That is a turn of its own here.
// - A prompt returns once the sub-agents it sent off are done, and a stop
//   reaches them.
// - Its built-in commands are read only from a prompt that is nothing else, and
//   every turn here opens with the clock, so a user's `/word` stays words.
// - It cannot take a partner's skills one by one, so its instructions name them
//   and a leading `/name` puts the skill's text into the turn.
// - Its plan mode is one of its modes, in the place of the approval ones. The
//   plan is a file it writes in its own data, and it goes on by it once the
//   mode is another (seen on 1.6.4).

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AcpError } from '../acp/client.js'
import { AcpSession, optionOf } from '../acp/session.js'
import { EngineError } from '../engine/interface.js'
import { deletesFiles } from '../engine/delete-commands.js'
import { PARTNER_MCP_SERVER } from '../engine/partner-mcp.js'
import { PERMISSION_ASK, PERMISSION_AUTO, PERMISSION_FULL, permissionOf } from '../engine/permissions.js'
import { ProgramEngine, unlessAborted } from '../engine/program-engine.js'
import { isInside, skillsText, textBlock } from '../engine/program-session.js'
import { addUsage } from '../engine/program-translator.js'
import { clockText, partnerInstructions, replacedInstructions } from '../engine/turn-input.js'
import { AGY_MINIMUM_VERSION, agySignedIn, agyVersion, versionAtLeast } from './cli.js'
import { AGY_SANDBOX_VERSION, AntigravityHost, agySessionsDir } from './host.js'
import { AntigravitySubAgents, conversationOf } from './sub-agents.js'
import { AntigravityTranslator, classifyAgyError, partnerToolOf } from './translator.js'

export const ANTIGRAVITY_ENGINE_ID = 'antigravity'
/** The one source of these models: the user's own Antigravity sign-in. */
export const ANTIGRAVITY_SOURCE = Object.freeze({ id: 'antigravity', name: 'Antigravity CLI' })

/**
 * In milliseconds. `turn` bounds what precedes a prompt, never the work itself; `control` a stop or a close.
 * `quiet`: a turn `agy` opened by itself has no end of its own, so it ends this long after the usage that follows its
 * last reply, or `unanswered` after its last sign of life. `idle` and `linger`: a session's worker holds some 200 MB,
 * so one unused this long is let go and resumed when it is next needed, as is the process once it serves none.
 */
export const ANTIGRAVITY_TIMEOUTS = Object.freeze({ start: 30_000, session: 60_000, control: 10_000, quiet: 1_500, unanswered: 120_000, idle: 10 * 60_000, linger: 60_000, models: 6 * 60 * 60_000, skills: 60_000 })

const MODES = Object.freeze({ [PERMISSION_ASK]: 'accept-edits', [PERMISSION_AUTO]: 'auto', [PERMISSION_FULL]: 'accept-edits' })

// `agy`'s own commands and skills; what else a session lists comes from the project or the user's setup.
const BUILT_IN_COMMANDS = new Set(['goal', 'compact', 'schedule', 'browser', 'plan', 'grill-me', 'teamwork', 'learn', 'boost', 'agy-customizations', 'antigravity-guide', 'run-workflow', 'swarm', 'usage'])
const NATIVE_TOOLS = Object.freeze([
  { name: 'run_command', description: '在这台电脑上执行命令，可以放到后台，受审批约束。' },
  { name: 'read_file', description: '读取文件。' },
  { name: 'write_file', description: '写入文件。' },
  { name: 'edit_file', description: '修改文件。' },
  { name: 'grep', description: '在文件里搜索。' },
  { name: 'search_web', description: '网页搜索。' },
  { name: 'read_url', description: '读取网页。' },
  { name: 'invoke_subagent', description: '把一件事交给子代理，包括生成图片。' },
])
// A session is let go when idle, so what `agy` would do in it later never happens.
const HOST_NOTE = '不要用 schedule 安排以后的工作：这段会话空闲后会关闭，到时不会执行。'

// What a command call says that this engine can read; one that says more is asked about.
const COMMAND_ARGUMENTS = new Set(['CommandLine', 'Cwd', 'WaitMsBeforeAsync', 'IsDaemon', 'BypassSandbox', 'toolAction', 'toolSummary'])

const LEAVES_SANDBOX = '这条命令要在沙盒外运行，可以联网，也可以改动项目外的文件。'
const MAY_DELETE = '这条命令可能会删除文件。'

/**
 * Why a command `agy` runs in its sandbox still needs an answer: it leaves the sandbox, is seen to delete files, or says
 * something this engine cannot read (''); null when it needs none.
 */
export function commandConcern(args) {
  if (Object.keys(args ?? {}).some(key => !COMMAND_ARGUMENTS.has(key))) return ''
  if (args?.BypassSandbox !== undefined && args.BypassSandbox !== false) return LEAVES_SANDBOX
  return deletesFiles(args?.CommandLine) ? MAY_DELETE : null
}

const PLAN_MODE = 'plan'
const PLAN_FILE = 'implementation_plan.md'
// `agy` tells the user to open the plan with a command of its own and to agree in words; Vora has a page and a button for both.
const PLAN_NOTE = '现在是计划模式：可以查看和提问，不要改动任何东西。计划写进 implementation_plan.md，用用户的语言写，小标题也是。Vora 会把它展示给用户，并提供「开始执行」按钮；写好后用一句话结束这一轮，不要复述计划，不要让用户使用 /artifact，也不要让用户回复同意。'

const toolNames = tools => tools.map(tool => tool.name).sort().join('\n')
const isMissing = error => error?.rpcCode === AcpError.notFound || /failed to read session|session not found/i.test(error?.message ?? '')

/** What a session is told beyond `agy`'s own instructions. */
export function sessionInstructions(spec) {
  return [partnerInstructions(spec.prompt()), skillsText(spec.skills()), HOST_NOTE].filter(Boolean).join('\n\n')
}

class AntigravitySession extends AcpSession {
  otherSuffix = '_other'
  compactPrompt = [textBlock('/compact')]

  constructor(engine, spec) {
    super(engine, spec)
    this.host = null
    this.agents = null
    this.config = { model: null, effort: null, mode: null }
    // The instructions the session has, and those it was opened with, which a compaction keeps.
    this.delivered = ''
    this.configured = ''
    // The folders beyond the working directory it was opened with.
    this.roots = []
    // Whether its tools or folders changed since it was opened.
    this.outdated = false
    this.used = 0
  }

  // A session with background commands stays: letting it go would end them.
  get background() { return this.translator.calls.size > 0 || [...this.agents.runs.values()].some(run => run.translator.calls.size > 0) }
  get working() { return super.working || this.agents.working }
  get stale() { return this.host !== null && !this.engine.isCurrent(this.host) }

  get brainDir() { return join(agySessionsDir(this.engine.dataDir), 'brain') }
  // Where it writes the plan of this session.
  get planPath() { return join(this.brainDir, this.id, PLAN_FILE) }

  ownsCall(call) { return partnerToolOf(call) !== null || this.translator.writesPlan(call) }
  agentOf(call) { return this.agents?.runOf(call.toolCallId) ?? null }
  // A command in the sandbox can do no more than what needs no answer; that of a sub-agent nobody knows is asked about.
  concernOf(call) {
    if (!this.host?.sandboxed || call.name !== 'run_command') return ''
    const concern = commandConcern(call.args)
    return concern === null && conversationOf(call.toolCallId) !== null && this.agentOf(call) === null ? '' : concern
  }
  // While a sub-agent has not reported, the model has more to say.
  replied(update) { return super.replied(update) && !this.agents.open }

  // ── the native session ─────────────────────────────────────────────────────

  /** Opens a new session, or the one with `nativeId`. */
  async attach(nativeId = null) {
    const host = this.engine.currentHost(await this.wantsSandbox())
    const instructions = sessionInstructions(this.spec)
    const roots = this.spec.writableRoots()
    const params = {
      cwd: this.spec.workingDir, mcpServers: this.route ? [this.route.acpServer()] : [],
      ...(roots.length ? { additionalDirectories: roots } : {}),
      _meta: { antigravity: { systemPrompt: { append: instructions }, ...(this.route ? { eagerMcpServers: [PARTNER_MCP_SERVER] } : {}) } },
    }
    await host.use(async () => {
      if (nativeId) host.sessions.set(nativeId, this)
      let response
      try {
        response = await host.request(nativeId ? 'session/resume' : 'session/new', nativeId ? { sessionId: nativeId, ...params } : params, { timeoutMs: this.timeouts.session })
      } catch (error) {
        if (nativeId) host.sessions.delete(nativeId)
        if (nativeId && isMissing(error)) throw new EngineError('native-missing', 'Antigravity CLI 对话已不存在', { cause: error })
        throw this.engine.failure(error)
      }
      this.id ??= response.sessionId
      host.sessions.set(this.id, this)
      this.host = host
      this.loaded = true
      this.readConfig(response.configOptions)
      this.config.mode = response.modes?.currentModeId ?? null
    })
    const emit = event => this.emit(event)
    const { brainDir } = this
    const translate = (write, model) => new AntigravityTranslator({
      sessionId: this.id, emit: write, model, ownsImage: path => isInside(path, [brainDir]), planPath: this.planPath,
      onDelegated: ({ id, given, sender }) => this.agents.sentOff(id, given, sender),
    })
    this.translator ??= translate(emit, () => this.config.model)
    this.agents ??= new AntigravitySubAgents({ sessionId: this.id, brainDir, emit, translate: write => translate(write, () => null) })
    this.configured = instructions
    this.delivered = instructions
    this.roots = roots
    this.outdated = false
    this.used = 0
    this.awaitIdle()
  }

  readConfig(options) {
    if (!options) return
    this.config.model = optionOf(options, 'model')?.currentValue ?? this.config.model
    this.config.effort = optionOf(options, 'thought_level')?.currentValue ?? null
  }

  // Whether the turn that runs, or else the next one, plans.
  get plans() { return this.turn?.plan ?? Boolean(this.spec.currentRoute().plan) }

  // Only what asks before leaving its folders is sandboxed: full access leaves them unasked, `agy`'s reviewer sets the
  // sandbox by itself, and a turn that plans must not find a rule that lets it write.
  async wantsSandbox() {
    const route = this.spec.currentRoute()
    return !this.spec.chatOnly && !this.plans && permissionOf(route, await this.engine.permissionModes()) === PERMISSION_ASK && this.engine.canSandbox()
  }

  // Whether the session is on the process its next turn needs. Its background commands would end with a move, so it
  // stays while they run, unless the turn plans: on either process what leaves the folders is asked about.
  async placed() {
    if (await this.wantsSandbox() === this.host.sandboxed) return true
    return this.background && !this.plans
  }

  // Ready for a prompt on the engine's current process with the session's current tools and folders.
  async load() {
    clearTimeout(this.idleTimer)
    await this.releasing
    if (this.loaded && !this.stale && !this.outdated && await this.placed()) return
    await this.release()
    await this.attach(this.id)
  }

  // Lets the session go; it stays in `agy`'s records and is resumed by its ID.
  release() {
    clearTimeout(this.idleTimer)
    if (!this.loaded) return this.releasing ?? Promise.resolve()
    const { host } = this
    this.loaded = false
    this.host = null
    host.sessions.delete(this.id)
    this.translator.dropCalls()
    this.agents.drop()
    this.releasing = host.use(() => host.request('session/close', { sessionId: this.id }, { timeoutMs: this.timeouts.control }))
      .catch(error => this.engine.logger.warn('agy session not closed', { message: error.message }))
      .then(() => { this.releasing = null })
    return this.releasing
  }

  // The model, effort and mode of the route, set where they differ.
  async configure(turn) {
    const { model, effort, mode: approvals } = await this.engine.runningRoute(this.spec.currentRoute())
    const mode = turn.plan ? PLAN_MODE : approvals
    const set = async (configId, value) => {
      const { configOptions } = await this.host.request('session/set_config_option', { sessionId: this.id, configId, value }, { timeoutMs: this.timeouts.control })
      this.readConfig(configOptions)
    }
    if (model && model !== this.config.model) {
      await set('model', model).catch(error => {
        this.engine.forgetModels()
        throw new EngineError('model-unavailable', `Antigravity CLI 现在不能用这个模型：${error.message}`, { cause: error })
      })
    }
    if (effort && effort !== this.config.effort) await set('thought_level', effort)
    const setMode = async modeId => {
      if (modeId === this.config.mode) return
      await this.host.request('session/set_mode', { sessionId: this.id, modeId }, { timeoutMs: this.timeouts.control })
      this.config.mode = modeId
    }
    await setMode(mode).catch(error => {
      if (mode !== MODES[PERMISSION_AUTO]) throw error
      // An account without `agy`'s own reviewer is asked instead.
      this.engine.logger.warn('agy refused the auto mode', { message: error.message })
      return setMode(MODES[PERMISSION_ASK])
    })
  }

  // ── turns ──────────────────────────────────────────────────────────────────

  preamble(turn) {
    turn.planBefore = turn.plan ? this.readPlan() : null
    const note = turn.plan ? [textBlock(PLAN_NOTE)] : []
    const instructions = sessionInstructions(this.spec)
    if (instructions === this.delivered) return note
    this.delivered = instructions
    return [textBlock(replacedInstructions(instructions)), ...note]
  }

  readPlan() {
    try { return readFileSync(this.planPath, 'utf8') } catch { return null } // No plan written yet.
  }

  // The file as the turn left it, when the turn wrote it.
  planOf({ planBefore }) {
    const plan = this.readPlan()
    return plan === planBefore ? null : plan
  }

  prompt(turn, blocks, steered = null) {
    const entry = { steered }
    turn.prompts ??= new Set()
    turn.prompts.add(entry)
    this.history = true
    this.host.request('session/prompt', { sessionId: this.id, prompt: blocks })
      .then(result => this.answered(turn, entry, result), error => this.refused(turn, entry, error))
  }

  // A prompt returned: with a later one open, `agy` has taken that one up and the turn goes on.
  answered(turn, entry, { stopReason, usage } = {}) {
    if (this.turn !== turn) return
    turn.prompts.delete(entry)
    this.handed(turn)
    if (usage) turn.usage = addUsage(turn.usage, usage)
    if (stopReason === 'cancelled') turn.cancelled = true
    if (turn.prompts.size) {
      if (!turn.cancelled) this.steerRead(turn)
      return
    }
    this.finishTurn(turn, turn.cancelled ? 'cancelled' : stopReason)
  }

  refused(turn, entry, error) {
    if (this.turn !== turn) return
    turn.prompts.delete(entry)
    if (turn.prompts.size) {
      this.engine.logger.warn('agy refused a steered input', { message: error.message })
      return
    }
    this.refuseTurn(turn, isMissing(error) ? new EngineError('native-missing', this.missingMessage) : error)
  }

  async deliverSteer(turn, input) {
    const alone = turn.kind === 'wake'
    if (alone) this.takeOver(turn)
    this.prompt(turn, [textBlock(clockText(input.timeZone)), ...this.inputBlocks(input)], input)
    // No earlier prompt will return to say that this one was taken up.
    if (alone) this.steerRead(turn)
  }

  // The oldest input handed in and not read yet is read from here on.
  steerRead(turn) {
    const entry = [...turn.prompts].find(row => row.steered)
    if (!entry) return
    const { steered } = entry
    entry.steered = null
    this.steered(turn, steered)
  }

  stopNative() {
    this.host?.notify('session/cancel', { sessionId: this.id })
  }

  // Instructions told since the session was opened were part of what is now summarized.
  compacted() {
    this.delivered = this.configured
  }

  // `agy` takes its mode before a turn. Full access is answered here, by the
  // route as it is, so only a change of that mode waits for the next turn.
  routeChanged() {
    return !this.running || MODES[this.spec.currentRoute().permission ?? PERMISSION_ASK] === this.config.mode
  }

  // `agy` lists a session's MCP tools and takes its folders when it opens the session, so others need it opened again.
  // Skills are read for every turn.
  refresh() {
    if (!this.route) return
    const tools = this.spec.tools()
    if (toolNames(tools) !== toolNames([...this.route.tools.values()])) {
      this.route.setTools(tools)
      this.outdated = true
    }
    if (this.spec.writableRoots().join('\n') !== this.roots.join('\n')) this.outdated = true
  }

  async nativeTools() { return NATIVE_TOOLS }

  // ── what `agy` reports ─────────────────────────────────────────────────────

  noted(update) {
    // What a sub-agent reported reads before what the model says to it.
    if (this.turn) this.agents?.collect()
    if (update.sessionUpdate === 'config_option_update') this.readConfig(update.configOptions)
    else if (update.sessionUpdate === 'current_mode_update') this.config.mode = update.currentModeId
    else if (update.sessionUpdate === 'usage_update') this.measure(update.used)
  }

  // `agy` compacts by itself too and says so only by using much less of the window.
  measure(used) {
    if (!Number.isFinite(used)) return
    if (used < this.used * 0.6) this.compacted()
    this.used = used
  }

  endTurn(turn, outcome, error, fault) {
    if (this.turn === turn && outcome === 'completed') {
      this.agents?.collect()
      this.agents?.settle()
    } else if (this.turn === turn) this.agents?.stop()
    super.endTurn(turn, outcome, error, fault)
  }

  exited() {
    this.host = null
    this.agents?.drop()
    super.exited()
  }
}

export class AntigravityEngine extends ProgramEngine {
  id = ANTIGRAVITY_ENGINE_ID
  source = ANTIGRAVITY_SOURCE
  capabilities = Object.freeze({ steer: true, imageInput: true, nativeCompaction: true, nativeSubagents: true, mcp: true, plan: true })
  // The one Gemini model on every plan.
  auxiliaryDefault = Object.freeze({ provider: ANTIGRAVITY_SOURCE.id, model: 'gemini-4-hydrogen' })

  /**
   * @param {ConstructorParameters<typeof ProgramEngine>[0] & { home?: string, platform?: NodeJS.Platform, timeouts?: Partial<typeof ANTIGRAVITY_TIMEOUTS> }} options -
   *   `binaryPath` is the official `agy` (cli.js), `dataDir` where it keeps the partners' sessions (host.js), and `home`
   *   the user's home, instead of the system's answer.
   */
  constructor({ home, platform = process.platform, timeouts, ...options }) {
    super({ ...options, timeouts: { ...ANTIGRAVITY_TIMEOUTS, ...timeouts } })
    this.home = home
    this.platform = platform
    // The processes new and reopened sessions run on, by whether they are sandboxed; an earlier one ends when its last
    // session has left it.
    this.current = new Map()
    this.hosts = new Set()
    this.sandbox = null
    this.skillLists = new Map()
  }

  createSession(spec) { return new AntigravitySession(this, spec) }
  classify(error) { return classifyAgyError(error) }

  /**
   * Whether `agy` can keep a session's commands in its sandbox. Seen to work only on macOS, and with the user's own
   * setup what the sandbox lets through is theirs to set, so elsewhere every command is asked about.
   */
  async canSandbox() {
    if (this.platform !== 'darwin' || this.ownConfig()) return false
    this.sandbox ??= agyVersion(this.binaryPath, { env: this.env }).then(({ version }) => Boolean(version) && versionAtLeast(version, AGY_SANDBOX_VERSION))
    return this.sandbox
  }

  isCurrent(host) { return this.current.get(host.sandboxed) === host }

  currentHost(sandboxed = false) {
    if (this.closed) throw new EngineError('engine-closed', 'Antigravity CLI 已关闭')
    let host = this.current.get(sandboxed)
    if (!host) {
      host = new AntigravityHost({
        binaryPath: this.binaryPath, dataDir: this.dataDir, ownConfig: this.ownConfig(), sandboxed, env: this.env, home: this.home, logger: this.logger,
        startTimeoutMs: this.timeouts.start, onUnused: host => this.unused(host),
      })
      this.current.set(sandboxed, host)
      this.hosts.add(host)
    }
    return host
  }

  // Called when a process serves nobody any more.
  unused(host) {
    clearTimeout(host.lingerTimer)
    const end = () => {
      if (host.busy) return
      if (this.isCurrent(host)) this.current.delete(host.sandboxed)
      this.hosts.delete(host)
      host.close().catch(error => this.logger.warn('agy did not exit', { message: error.message }))
    }
    if (!this.isCurrent(host)) end()
    else {
      host.lingerTimer = setTimeout(end, this.timeouts.linger)
      host.lingerTimer.unref?.()
    }
  }

  /** The user's setup was kept or left out, or `agy` was updated: every session moves to a new process, a running one after its turn. */
  renew() {
    const hosts = [...this.current.values()]
    this.current.clear()
    this.sandbox = null
    this.skillLists.clear()
    this.forgetModels()
    for (const handle of this.handles) if (hosts.includes(handle.host) && !handle.running) void handle.release()
    for (const host of hosts) if (!host.busy) this.unused(host)
  }

  // A session of its own that no partner sees, closed when `run` is done.
  async withSession({ cwd, system = '', listener = {} }, run) {
    const host = this.currentHost()
    return host.use(async () => {
      const response = await host.request('session/new', { cwd, mcpServers: [], ...(system ? { _meta: { antigravity: { systemPrompt: { append: system } } } } : {}) }, { timeoutMs: this.timeouts.session })
      const { sessionId } = response
      host.sessions.set(sessionId, { update() {}, exited() {}, request: async () => { throw new Error('nobody answers this session') }, ...listener })
      try {
        return await run({ host, response, sessionId, request: (method, params, options) => host.request(method, { sessionId, ...params }, options) })
      } finally {
        host.sessions.delete(sessionId)
        await host.request('session/close', { sessionId }, { timeoutMs: this.timeouts.control }).catch(error => this.logger.warn('agy session not closed', { message: error.message }))
      }
    })
  }

  // ── models ─────────────────────────────────────────────────────────────────

  // Listing the models opens a session and asks it about each one, some seconds in all.
  async askModels() {
    const [{ version, message }, signedIn] = await Promise.all([agyVersion(this.binaryPath, { env: this.env }), agySignedIn(this.binaryPath, { env: this.env })])
    if (!version) throw new EngineError('unavailable', message)
    if (!versionAtLeast(version, AGY_MINIMUM_VERSION)) throw new EngineError('outdated', `Antigravity CLI ${version} 太旧，需要 ${AGY_MINIMUM_VERSION} 以上`)
    if (!signedIn) return null
    return this.withSession({ cwd: this.runDir() }, async ({ response, request }) => {
      const option = optionOf(response.configOptions, 'model')
      const models = []
      for (const { value, name, description } of option?.options ?? []) {
        const { configOptions } = await request('session/set_config_option', { configId: 'model', value }, { timeoutMs: this.timeouts.control })
        const effort = optionOf(configOptions, 'thought_level')
        models.push({ id: value, name: name ?? value, ...(description ? { description } : {}), efforts: (effort?.options ?? []).map(row => row.value), ...(effort?.currentValue ? { defaultEffort: effort.currentValue } : {}) })
      }
      return { at: Date.now(), models, current: option?.currentValue ?? null }
    }).catch(error => { throw this.failure(error) })
  }

  defaultOf({ models, current }) {
    const model = (models.find(row => row.id === this.preferredModel()?.model) ?? models.find(row => row.id === current) ?? models[0]).id
    return { provider: ANTIGRAVITY_SOURCE.id, model }
  }

  // What a turn runs on, always named, so it is what the composer shows.
  async runningRoute(route) {
    const listed = await this.models()
    if (!listed) throw new EngineError('ACCOUNT_SIGN_IN_REQUIRED', 'Antigravity CLI 还没有登录')
    const model = route.model ?? this.defaultOf(listed).model
    const details = listed.models.find(row => row.id === model)
    const effort = details?.efforts.includes(route.reasoningEffort) ? route.reasoningEffort : details?.defaultEffort ?? null
    return { model, effort, mode: MODES[permissionOf(route, await this.permissionModes())] }
  }

  sourcesOf({ models }) {
    return [{ ...ANTIGRAVITY_SOURCE, models: models.map(({ id, name, description }) => ({ id, name, ...(description ? { description } : {}) })) }]
  }

  async describeModel(route) {
    const model = (await this.models())?.models.find(row => row.id === route.model)
    if (!model) return { efforts: [] }
    return { efforts: model.efforts.map(id => ({ id, name: id })), ...(model.defaultEffort ? { defaultEffort: model.defaultEffort } : {}) }
  }

  async workModes() { return [] }
  async permissionModes() { return [PERMISSION_ASK, PERMISSION_AUTO, PERMISSION_FULL] }

  // ── skills ─────────────────────────────────────────────────────────────────

  // The skills `agy` finds by itself for a folder: the project's, and the user's when their setup is kept. It says so
  // only to a session of that folder, just after opening it.
  sharedSkills({ workingDir }) {
    const known = this.skillLists.get(workingDir)
    if (known && Date.now() - known.at < this.timeouts.skills) return known.skills
    const entry = { at: Date.now(), skills: this.askSkills(workingDir) }
    this.skillLists.set(workingDir, entry)
    entry.skills.catch(() => { if (this.skillLists.get(workingDir) === entry) this.skillLists.delete(workingDir) })
    return entry.skills
  }

  async askSkills(workingDir) {
    const commands = await this.withSession({ cwd: workingDir }, ({ host, sessionId }) => host.commandsOf(sessionId, this.timeouts.quiet)).catch(error => { throw this.failure(error) })
    return commands.filter(command => !BUILT_IN_COMMANDS.has(command.name))
      .map(({ name, description = '' }) => ({ name, description, userInvocable: true }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  // ── the auxiliary model ────────────────────────────────────────────────────

  // One reply in a session of its own, at the model's lowest effort, with every tool that asks refused. `agy` takes no
  // output limit, so `maxTokens` goes unused.
  async completeText({ route, system, prompt, signal }) {
    signal.throwIfAborted()
    const details = (await this.models())?.models.find(row => row.id === route.model)
    if (!details) throw new EngineError('model-unavailable', 'Antigravity CLI 现在不能用这个模型')
    let reply = ''
    const listener = { update: update => { if (update?.sessionUpdate === 'agent_message_chunk') reply += update.content?.text ?? '' } }
    const work = this.withSession({ cwd: this.runDir(), system, listener }, async ({ host, sessionId, request }) => {
      const stop = () => host.notify('session/cancel', { sessionId })
      signal.addEventListener('abort', stop, { once: true })
      try {
        signal.throwIfAborted()
        await request('session/set_config_option', { configId: 'model', value: route.model }, { timeoutMs: this.timeouts.control })
        if (details.efforts.length) await request('session/set_config_option', { configId: 'thought_level', value: details.efforts[0] }, { timeoutMs: this.timeouts.control })
        signal.throwIfAborted()
        await request('session/prompt', { prompt: [textBlock(prompt)] })
      } finally {
        signal.removeEventListener('abort', stop)
      }
    })
    await unlessAborted(signal, work).catch(error => {
      signal.throwIfAborted()
      throw this.failure(error)
    })
    if (!reply.trim()) throw new EngineError('empty-response', 'Antigravity CLI 没有返回内容')
    return reply.trim()
  }

  async stopProgram() {
    const hosts = [...this.hosts]
    this.hosts.clear()
    this.current.clear()
    await Promise.all(hosts.map(host => {
      clearTimeout(host.lingerTimer)
      return host.close()
    }))
  }
}
