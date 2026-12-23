// The Antigravity engine: one partner session is one session of the user's own
// `agy`, driven over the Agent Client Protocol (host.js). `agy` signs in by
// itself; this module never reads its credentials (partners-plan §3 rule 7).
//
// What `agy` does that shapes this engine, all observed on 1.6.2:
// - A prompt sent while another runs joins it: the earlier one returns at once
//   and the later one carries the turn on, so a turn ends with its last prompt.
// - A background command it calls a daemon outlives the turn, and when it ends
//   the model speaks again with no prompt open. That is a turn of its own here.
// - Its built-in commands are read only from a prompt that is nothing else, and
//   every turn here opens with the clock, so a user's `/word` stays words.
// - It cannot take a partner's skills one by one, so its instructions name them
//   and a leading `/name` puts the skill's text into the turn.

import { randomUUID } from 'node:crypto'
import { mkdirSync, realpathSync } from 'node:fs'
import { dirname, join, relative, isAbsolute, sep } from 'node:path'
import { AcpError } from '../acp/client.js'
import { silentLogger } from '../codex/app-server/client.js'
import { EngineError } from '../engine/interface.js'
import { PARTNER_MCP_SERVER, PartnerMcpBridge } from '../engine/partner-mcp.js'
import { PERMISSION_ASK, PERMISSION_AUTO, PERMISSION_FULL, permissionOf } from '../engine/permissions.js'
import { clockText, fitTurnImages, parseLeadingSlash, partnerInstructions, referencedFilesText, replacedInstructions, writeTurnFiles } from '../engine/turn-input.js'
import { readOwnedText, writeTextAtomic } from '../partners/files.js'
import { AGY_MINIMUM_VERSION, agySignedIn, agyVersion, versionAtLeast } from './cli.js'
import { formContent, questionsOf } from './elicitation.js'
import { AntigravityHost, agySessionsDir } from './host.js'
import { AntigravityTranslator, classifyAgyError, describeCall, partnerToolOf } from './translator.js'

export const ANTIGRAVITY_ENGINE_ID = 'antigravity'
/** The one source of these models: the user's own Antigravity sign-in. */
export const ANTIGRAVITY_SOURCE = Object.freeze({ id: 'antigravity', name: 'Antigravity' })

/**
 * In milliseconds. `turn` bounds what precedes a prompt, never the work itself; `control` a stop or a close.
 * `quiet`: a turn `agy` opened by itself has no end of its own, so it ends this long after the usage that follows its
 * last reply, or `unanswered` after its last sign of life. `idle` and `linger`: a session's worker holds some 200 MB,
 * so one unused this long is let go and resumed when it is next needed, as is the process once it serves none.
 */
export const ANTIGRAVITY_TIMEOUTS = Object.freeze({ start: 30_000, session: 60_000, control: 10_000, quiet: 1_500, unanswered: 120_000, idle: 10 * 60_000, linger: 60_000, models: 6 * 60 * 60_000, skills: 60_000 })

const MODES = Object.freeze({ [PERMISSION_ASK]: 'accept-edits', [PERMISSION_AUTO]: 'auto', [PERMISSION_FULL]: 'accept-edits' })
const MODELS_FILE = 'models.json'
const NO_TURN = '这项工具只能在伙伴正在进行的这一轮里用'
const TURN_OVER = '这一轮已经结束'
const EXITED_MESSAGE = 'Antigravity 进程意外退出，这一轮没有完成。再发一条消息会重新连上同一段对话。'
const MISSING_MESSAGE = 'Antigravity 里已经找不到这段对话。伙伴会按聊天记录接上一段新对话，这条消息需要再发一次。'
const SIGN_IN_ACTION = '在设置的「模型供应商」里登录后再打开'
const UPDATE_ACTION = '在设置的「模型供应商」里更新后再打开'
const CANCELLED = Symbol('cancelled')
const STOPPED_REASONS = Object.freeze({
  refusal: ['antigravity-refusal', 'Antigravity 拒绝了这次请求。'],
  max_tokens: ['antigravity-max-tokens', '回复达到长度上限，没有写完。'],
  max_turn_requests: ['antigravity-max-requests', '这一轮的步骤达到上限，没有做完。'],
})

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

const text = value => ({ type: 'text', text: value })
const toolNames = tools => tools.map(tool => tool.name).sort().join('\n')
const isMissing = error => error?.rpcCode === AcpError.notFound || /failed to read session|session not found/i.test(error?.message ?? '')
const optionOf = (options, id) => options?.find(option => option.id === id)

function skillsText({ enabled, disabled }) {
  const parts = []
  if (enabled.length) parts.push(['# 你的技能', '需要用到一项技能时，先读它的文件，再照着做。', ...enabled.map(skill => `- ${skill.name}：${skill.description}（${skill.path}）`)].join('\n'))
  if (disabled.length) parts.push(`用户关闭了这些技能，不要使用：${disabled.join('、')}`)
  return parts.join('\n\n')
}

/** What a session is told beyond `agy`'s own instructions. */
export function sessionInstructions(spec) {
  return [partnerInstructions(spec.prompt()), skillsText(spec.skills()), HOST_NOTE].filter(Boolean).join('\n\n')
}

// Links are followed, so a link inside an allowed folder does not open what it points at.
function isInside(path, roots) {
  const real = value => { try { return realpathSync.native(value) } catch { return null } } // What does not exist is inside nothing.
  const target = real(path)
  return target !== null && roots.some(root => {
    const base = real(root)
    if (base === null) return false
    const inner = relative(base, target)
    return inner !== '..' && !inner.startsWith(`..${sep}`) && !isAbsolute(inner)
  })
}

class AntigravityHandle {
  constructor(engine, spec) {
    this.engine = engine
    this.spec = spec
    this.id = null
    // Where the session reaches the partner's tools; closed with the session.
    this.route = null
    this.host = null
    this.loaded = false
    this.releasing = null
    this.config = { model: null, effort: null, mode: null }
    // The instructions the session has, and those it was opened with, which a compaction keeps.
    this.delivered = ''
    this.configured = ''
    // The folders beyond the working directory it was opened with.
    this.roots = []
    // Whether its tools or folders changed since it was opened.
    this.outdated = false
    // Whether the session ever took a prompt.
    this.history = false
    this.turn = null
    this.pending = new Map()
    this.context = null
    this.primed = null
    this.used = 0
    this.idleTimer = null
    this.closed = false
    this.closing = null
  }

  get timeouts() { return this.engine.timeouts }
  get running() { return this.turn !== null }

  emit(event) {
    if (!this.closed) this.spec.onEvent(event)
  }

  // ── the native session ─────────────────────────────────────────────────────

  /** Opens a new session, or the one with `nativeId`. */
  async attach(nativeId = null) {
    const host = this.engine.currentHost()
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
        if (nativeId && isMissing(error)) throw new EngineError('native-missing', 'Antigravity 对话已不存在', { cause: error })
        throw this.engine.failure(error)
      }
      this.id ??= response.sessionId
      host.sessions.set(this.id, this)
      this.host = host
      this.loaded = true
      this.readConfig(response.configOptions)
      this.config.mode = response.modes?.currentModeId ?? null
    })
    this.translator ??= new AntigravityTranslator({
      sessionId: this.id, emit: event => this.emit(event), model: () => this.config.model,
      ownsImage: path => isInside(path, [join(agySessionsDir(this.engine.dataDir), 'brain')]),
    })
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

  // Ready for a prompt on the engine's current process with the session's current tools and folders.
  async load() {
    clearTimeout(this.idleTimer)
    await this.releasing
    if (this.loaded && this.host === this.engine.host && !this.outdated) return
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
    this.releasing = host.use(() => host.request('session/close', { sessionId: this.id }, { timeoutMs: this.timeouts.control }))
      .catch(error => this.engine.logger.warn('agy session not closed', { message: error.message }))
      .then(() => { this.releasing = null })
    return this.releasing
  }

  // A session with background commands stays: letting it go would end them.
  awaitIdle() {
    clearTimeout(this.idleTimer)
    if (this.closed || this.turn || !this.loaded) return
    this.idleTimer = setTimeout(() => {
      if (!this.translator.calls.size) void this.release()
      else this.awaitIdle()
    }, this.timeouts.idle)
    this.idleTimer.unref?.()
  }

  // The model, effort and mode of the route, set where they differ.
  async configure() {
    const { model, effort, mode } = await this.engine.runningRoute(this.spec.currentRoute())
    const set = async (configId, value) => {
      const { configOptions } = await this.host.request('session/set_config_option', { sessionId: this.id, configId, value }, { timeoutMs: this.timeouts.control })
      this.readConfig(configOptions)
    }
    if (model && model !== this.config.model) {
      await set('model', model).catch(error => {
        this.engine.forgetModels()
        throw new EngineError('model-unavailable', `Antigravity 现在不能用这个模型：${error.message}`, { cause: error })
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

  async stageImages(images) {
    const sent = await fitTurnImages(images, { shrinkImage: this.engine.shrinkImage, engineName: ANTIGRAVITY_SOURCE.name })
    return sent.map(image => ({ type: 'image', mimeType: image.mediaType, data: image.data }))
  }

  stageFiles(files) {
    return writeTurnFiles(this.spec.filesDir, files)
  }

  // `kind`: `turn` (the user's), `wake` (`agy` went on by itself) or `compaction`.
  newTurn(kind, input = null) {
    const turn = { kind, key: randomUUID(), inputs: input ? [input.text] : [], opened: false, prompts: new Set(), steers: [], usage: null, context: null, interruptRequested: false, timer: null }
    turn.done = new Promise(resolve => { turn.settle = resolve })
    this.turn = turn
    clearTimeout(this.idleTimer)
    return turn
  }

  send(input) {
    if (this.closed) throw new EngineError('engine-closed', 'Antigravity 会话已关闭')
    let turn = this.turn
    if (turn?.kind === 'wake') {
      // `agy` began to speak by itself just before; the input goes on with it.
      this.adopt(turn, input)
    } else {
      if (turn) throw new EngineError('engine-busy', 'Antigravity 会话正在运行')
      turn = this.newTurn('turn', input)
      this.emit({ type: 'status', running: true })
    }
    this.openTurn(turn, input).catch(error => this.failTurn(turn, error))
  }

  adopt(turn, input) {
    clearTimeout(turn.timer)
    turn.kind = 'turn'
    turn.adopted = true
    turn.inputs.push(input.text)
  }

  failTurn(turn, error) {
    if (error?.code === 'native-missing') {
      this.endTurn(turn, 'error', { code: 'native-missing', message: MISSING_MESSAGE }, 'native-session-recovery')
      return
    }
    const { fault, ...failure } = classifyAgyError(error)
    if (failure.code === 'ACCOUNT_SIGN_IN_REQUIRED') this.engine.forgetModels()
    this.endTurn(turn, 'error', failure, fault)
  }

  async openTurn(turn, input) {
    await this.load()
    if (this.stoppedBeforeStart(turn)) return
    await this.configure()
    if (this.stoppedBeforeStart(turn)) return
    const instructions = sessionInstructions(this.spec)
    turn.context = this.context
    const blocks = [
      ...(instructions === this.delivered ? [] : [text(replacedInstructions(instructions))]),
      ...(turn.context ? [text(turn.context)] : []),
      text(clockText(input.timeZone)),
      ...this.inputBlocks(input),
    ]
    this.delivered = instructions
    turn.opened = true
    this.prompt(turn, blocks)
    for (const steer of turn.steers.splice(0)) {
      this.deliverSteer(turn, steer.input)
      steer.resolve()
    }
  }

  stoppedBeforeStart(turn) {
    if (this.turn !== turn) return true
    if (!turn.interruptRequested) return false
    this.endTurn(turn, 'interrupted')
    return true
  }

  // The user's words with the turn's files and pictures. A leading `/name` of a skill the session brings puts the skill first.
  inputBlocks({ text: words, staged }) {
    const slash = parseLeadingSlash(words?.trim() ?? '')
    const skill = slash && this.spec.skills().enabled.find(row => row.name.toLowerCase() === slash.name.toLowerCase())
    const request = skill ? slash.rest.trim() : words
    const files = staged?.files ?? []
    const said = files.length ? referencedFilesText(files, request, ANTIGRAVITY_SOURCE.name) : request
    return [
      ...(skill ? [text(`用户要你用技能「${skill.name}」（${skill.path}），照下面的内容做：\n\n${skill.content}`)] : []),
      ...(said ? [text(said)] : []),
      ...(staged?.images ?? []),
    ]
  }

  prompt(turn, blocks, steered = null) {
    const entry = { steered }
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
    if (turn.cancelled || turn.interruptRequested) this.endTurn(turn, 'interrupted')
    else if (Object.hasOwn(STOPPED_REASONS, stopReason)) this.endTurn(turn, 'error', { code: STOPPED_REASONS[stopReason][0], message: STOPPED_REASONS[stopReason][1] })
    else this.endTurn(turn, 'completed')
  }

  refused(turn, entry, error) {
    if (this.turn !== turn) return
    turn.prompts.delete(entry)
    if (turn.prompts.size) {
      this.engine.logger.warn('agy refused a steered input', { message: error.message })
      return
    }
    // The session's worker may be what failed: the next turn opens the session again.
    void this.release()
    if (turn.interruptRequested) this.endTurn(turn, 'interrupted')
    else this.failTurn(turn, isMissing(error) ? new EngineError('native-missing', MISSING_MESSAGE) : error)
  }

  // The model has what was put before the user's words, so the next turn does not repeat it.
  handed(turn) {
    if (turn.context && this.context === turn.context) this.context = null
    turn.context = null
  }

  prime(context) {
    if (this.primed === context) return
    this.primed = context
    this.context = context
  }

  async steer(input) {
    const turn = this.turn
    if (!turn || turn.interruptRequested) throw new EngineError('steer-refused', TURN_OVER)
    if (turn.kind === 'compaction') throw new EngineError('steer-refused', '正在压缩上下文')
    if (turn.kind === 'wake' || turn.opened) {
      this.deliverSteer(turn, input)
      return
    }
    await new Promise((resolve, reject) => { turn.steers.push({ input, resolve, reject }) })
  }

  deliverSteer(turn, input) {
    const alone = turn.kind === 'wake'
    if (alone) {
      clearTimeout(turn.timer)
      turn.kind = 'turn'
      turn.opened = true
    }
    this.prompt(turn, [text(clockText(input.timeZone)), ...this.inputBlocks(input)], input)
    // No earlier prompt will return to say that this one was taken up.
    if (alone) this.steerRead(turn)
  }

  // The oldest input handed in and not read yet is read from here on.
  steerRead(turn) {
    const entry = [...turn.prompts].find(row => row.steered)
    if (!entry) return
    const { clientId, text: words } = entry.steered
    entry.steered = null
    this.translator.flush()
    turn.inputs.push(words)
    this.emit({ type: 'steered', clientId })
  }

  // A tool call of a turn `agy` opened by itself has no input of the user's to authorize it.
  currentTurn() {
    const { turn } = this
    if (this.closed || !turn || turn.kind === 'compaction') throw new EngineError('no-turn', NO_TURN)
    return { id: `${this.id}:${turn.key}`, inputs: turn.inputs.map(words => ({ text: words, grants: { userTask: true, todo: true } })) }
  }

  // `agy` answers a stop by returning the open prompts. A turn it opened itself has none, and one it does not answer
  // in time ends here with its session let go, so nothing it still says reaches a later turn.
  interrupt() {
    const { turn } = this
    if (!turn) return
    turn.interruptRequested = true
    this.cancelInteractions()
    if (turn.kind !== 'wake' && !turn.opened && !turn.adopted) return
    this.host?.notify('session/cancel', { sessionId: this.id })
    if (turn.kind !== 'wake' && !turn.opened) return
    if (turn.kind === 'wake') {
      this.endTurn(turn, 'interrupted')
      return
    }
    clearTimeout(turn.timer)
    turn.timer = setTimeout(() => {
      if (this.turn !== turn) return
      void this.release()
      this.endTurn(turn, 'interrupted')
    }, this.timeouts.control)
    turn.timer.unref?.()
  }

  async compact() {
    if (this.closed) throw new EngineError('engine-closed', 'Antigravity 会话已关闭')
    if (this.turn) throw new EngineError('compaction-busy', '伙伴正在回答或已在压缩，稍后再试')
    if (!this.history) return { compacted: false }
    const turn = this.newTurn('compaction')
    const open = async () => {
      await this.load()
      if (this.stoppedBeforeStart(turn)) return
      await this.configure()
      if (this.stoppedBeforeStart(turn)) return
      turn.opened = true
      this.prompt(turn, [text('/compact')])
    }
    open().catch(error => this.failTurn(turn, error))
    const { outcome, error } = await turn.done
    if (outcome === 'interrupted') throw new EngineError('compaction-cancelled', '已停止压缩')
    if (outcome === 'error') throw new EngineError(error.code, error.message)
    this.compacted()
    return { compacted: true }
  }

  // Instructions told since the session was opened were part of what is now summarized.
  compacted() {
    this.delivered = this.configured
  }

  endTurn(turn, outcome, error, fault) {
    if (this.turn !== turn) return
    clearTimeout(turn.timer)
    if (turn.kind === 'compaction') {
      this.turn = null
      turn.settle({ outcome, error })
    } else {
      // A turn that failed while the session was being opened has said nothing.
      this.translator?.finish({ usage: turn.usage, interrupted: outcome === 'interrupted' })
      for (const steer of turn.steers.splice(0)) steer.reject(new EngineError('steer-refused', TURN_OVER))
      this.turn = null
      this.cancelInteractions()
      this.emit({ type: 'turn-end', outcome, ...(error ? { error } : {}), ...(fault ? { fault } : {}) })
      this.emit({ type: 'status', running: false })
      turn.settle({ outcome, error })
    }
    if (this.turn) return
    // The user's setup was kept or left out, or `agy` updated, while the turn ran.
    if (this.host && this.host !== this.engine.host && !this.translator.calls.size) void this.release()
    else this.awaitIdle()
  }

  whenIdle() {
    return this.turn ? this.turn.done : Promise.resolve()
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

  // ── what `agy` reports and asks ────────────────────────────────────────────

  update(update) {
    if (this.closed || !update) return
    if (update.sessionUpdate === 'config_option_update') this.readConfig(update.configOptions)
    else if (update.sessionUpdate === 'current_mode_update') this.config.mode = update.currentModeId
    else if (update.sessionUpdate === 'usage_update') this.measure(update.used)
    if (this.turn?.kind === 'compaction') return
    if (AntigravityTranslator.isWork(update)) {
      this.wake()
      this.handed(this.turn)
    }
    this.translator?.update(update)
    this.keepWake(update.sessionUpdate === 'usage_update')
    // A background command that just ended is about to make the model speak.
    this.awaitIdle()
  }

  // `agy` compacts by itself too and says so only by using much less of the window.
  measure(used) {
    if (!Number.isFinite(used)) return
    if (used < this.used * 0.6) this.compacted()
    this.used = used
  }

  wake() {
    if (this.turn) return
    this.newTurn('wake')
    this.emit({ type: 'status', running: true })
    this.keepWake()
  }

  // Every sign of life of a turn without a prompt puts off its end.
  keepWake(replied = false) {
    const { turn } = this
    if (turn?.kind !== 'wake') return
    clearTimeout(turn.timer)
    turn.timer = null
    if (this.translator.working || this.pending.size) return
    turn.timer = setTimeout(() => this.endTurn(turn, 'completed'), replied ? this.timeouts.quiet : this.timeouts.unanswered)
    turn.timer.unref?.()
  }

  async request(method, params) {
    if (this.closed) throw new Error('session closed')
    const approval = method === 'session/request_permission'
    if (!approval && method !== 'elicitation/create') throw Object.assign(new Error(`${method} is not supported`), { rpcCode: AcpError.methodNotFound })
    if (this.turn?.kind === 'compaction' || this.turn?.interruptRequested) return approval ? { outcome: { outcome: 'cancelled' } } : { action: 'cancel' }
    this.wake()
    try {
      return approval ? await this.approve(params) : await this.question(params)
    } finally {
      this.keepWake()
    }
  }

  async approve({ toolCall, options = [] }) {
    const answer = kind => {
      const option = options.find(row => row.kind === `${kind}_once`) ?? options.find(row => row.kind?.startsWith(kind))
      return { outcome: option ? { outcome: 'selected', optionId: option.optionId } : { outcome: 'cancelled' } }
    }
    this.translator.update({ ...toolCall, sessionUpdate: 'tool_call' })
    if (this.passes(toolCall)) return answer('allow')
    if (this.spec.chatOnly) return answer('reject')
    const call = describeCall(toolCall)
    const { command, path, url, changes } = call.arguments
    const reason = command ? `命令：${command}` : url ? `网址：${url}` : path ? `路径：${path}` : changes?.[0]?.path ? `文件：${changes.map(change => change.path).join('、')}` : toolCall.title
    const decision = await this.ask({ kind: 'approval', toolName: call.name, ...(reason ? { reason } : {}), toolUseId: toolCall.toolCallId })
    if (decision === CANCELLED) return { outcome: { outcome: 'cancelled' } }
    return answer(decision.decision === 'allow' ? 'allow' : 'reject')
  }

  // What needs no answer of the user's (`agy` has no switch for its own tools, so a session that only talks is
  // refused all but the partner's, and what it edits without asking stays in its own folder): everything under full access, the partner's own tools (each keeps its own
  // rules), and reading what the partner was given: the files of its messages and its skills.
  passes(call) {
    if (this.spec.chatOnly) return Boolean(partnerToolOf(call))
    if (this.spec.currentRoute().permission === PERMISSION_FULL || partnerToolOf(call)) return true
    const paths = (call.locations ?? []).map(location => location.path)
    const given = () => [this.spec.filesDir, ...this.spec.skills().enabled.map(skill => dirname(skill.path))]
    return call.kind === 'read' && paths.length > 0 && paths.every(path => isInside(path, given()))
  }

  async question(params) {
    const questions = this.spec.chatOnly ? null : questionsOf(params)
    if (!questions) return { action: 'decline' }
    const answer = await this.ask({ kind: 'question', questions })
    return answer === CANCELLED ? { action: 'cancel' } : { action: 'accept', content: formContent(params, answer) }
  }

  // Resolves with the answer, or CANCELLED when the turn stops or the session closes first.
  ask(interaction) {
    const id = randomUUID()
    this.translator.flush()
    return new Promise(resolve => {
      const settle = (value, outcome, answer) => {
        this.pending.delete(id)
        resolve(value)
        this.emit({ type: 'interaction-settled', id, kind: interaction.kind, outcome, ...(answer ? { answer } : {}) })
      }
      this.pending.set(id, {
        answer: answer => (interaction.kind === 'approval' ? settle(answer, answer.decision === 'allow' ? 'allowed' : 'rejected') : settle(answer, 'answered', answer)),
        cancel: () => settle(CANCELLED, 'cancelled'),
      })
      this.keepWake()
      this.emit({ type: 'interaction', interaction: { id, ...interaction } })
    })
  }

  respond(interactionId, answer) {
    const pending = this.pending.get(interactionId)
    if (!pending) throw new EngineError('not-found', '这项确认已经结束')
    pending.answer(answer)
  }

  cancelInteractions() {
    for (const pending of [...this.pending.values()]) pending.cancel()
  }

  // The process is gone: the session is resumed on the next one. A turn still being opened ends with the error of that.
  exited() {
    this.loaded = false
    this.host = null
    clearTimeout(this.idleTimer)
    this.translator?.dropCalls()
    const { turn } = this
    if (turn && (turn.opened || turn.kind === 'wake')) this.endTurn(turn, 'error', { code: 'antigravity-exited', message: EXITED_MESSAGE })
  }

  close() {
    this.closing ??= this.teardown()
    return this.closing
  }

  // Closing the session stops its running turn, so it does not go on spending the user's quota unseen.
  async teardown() {
    this.cancelInteractions()
    this.closed = true
    this.engine.handles.delete(this)
    if (this.turn) this.endTurn(this.turn, 'interrupted')
    await this.release()
    this.route?.close()
  }
}

function addUsage(total, { inputTokens = 0, cachedReadTokens = 0, outputTokens = 0 }) {
  return {
    inputTokens: (total?.inputTokens ?? 0) + inputTokens,
    cacheReadTokens: (total?.cacheReadTokens ?? 0) + cachedReadTokens,
    outputTokens: (total?.outputTokens ?? 0) + outputTokens,
  }
}

export class AntigravityEngine {
  id = ANTIGRAVITY_ENGINE_ID
  // Its sub-agents run inside a turn and show as calls; the partner system does not manage them, so they are not claimed.
  capabilities = Object.freeze({ steer: true, imageInput: true, nativeCompaction: true, nativeSubagents: false, mcp: true })
  // The one Gemini model on every plan.
  auxiliaryDefault = Object.freeze({ provider: ANTIGRAVITY_SOURCE.id, model: 'gemini-4-hydrogen' })

  /**
   * @param {object} options
   * @param {string} options.binaryPath - the official `agy` (cli.js).
   * @param {string} options.dataDir - absolute; where `agy` keeps the partners' sessions (host.js).
   * @param {NodeJS.ProcessEnv} [options.env]
   * @param {string} [options.home] - the user's home, instead of the system's answer.
   * @param {import('../codex/app-server/client.js').Logger} [options.logger]
   * @param {Partial<typeof ANTIGRAVITY_TIMEOUTS>} [options.timeouts]
   * @param {((image: { mediaType: string, data: string }) => Promise<{ mediaType: string, data: string }>) | null} [options.shrinkImage]
   * @param {() => boolean} [options.ownConfig] - whether sessions keep the user's own Antigravity setup; call `renew` when it changes.
   * @param {() => string | null} [options.preferredModel] - the model the user chose for new tasks when it is one of these.
   */
  constructor({ binaryPath, dataDir, env = process.env, home, logger = silentLogger, timeouts, shrinkImage = null, ownConfig = () => false, preferredModel = () => null }) {
    if (!binaryPath || !dataDir) throw new TypeError('AntigravityEngine needs the agy program and a data directory')
    Object.assign(this, { binaryPath, dataDir, env, home, logger, shrinkImage, ownConfig, preferredModel })
    this.timeouts = Object.freeze({ ...ANTIGRAVITY_TIMEOUTS, ...timeouts })
    this.tools = new PartnerMcpBridge({ logger })
    this.handles = new Set()
    // The process new and reopened sessions run on; an earlier one ends when its last session has left it.
    this.host = null
    this.hosts = new Set()
    this.listed = null
    this.listing = null
    this.skillLists = new Map()
    this.closed = false
  }

  currentHost() {
    if (this.closed) throw new EngineError('engine-closed', 'Antigravity 已关闭')
    if (!this.host) {
      this.host = new AntigravityHost({
        binaryPath: this.binaryPath, dataDir: this.dataDir, ownConfig: this.ownConfig(), env: this.env, home: this.home, logger: this.logger,
        startTimeoutMs: this.timeouts.start, onUnused: host => this.unused(host),
      })
      this.hosts.add(this.host)
    }
    return this.host
  }

  // Called when a process serves nobody any more.
  unused(host) {
    clearTimeout(host.lingerTimer)
    const end = () => {
      if (host.busy) return
      if (this.host === host) this.host = null
      this.hosts.delete(host)
      host.close().catch(error => this.logger.warn('agy did not exit', { message: error.message }))
    }
    if (host !== this.host) end()
    else {
      host.lingerTimer = setTimeout(end, this.timeouts.linger)
      host.lingerTimer.unref?.()
    }
  }

  /** The user's setup was kept or left out, or `agy` was updated: every session moves to a new process, a running one after its turn. */
  renew() {
    const { host } = this
    this.host = null
    this.skillLists.clear()
    this.forgetModels()
    if (!host) return
    for (const handle of this.handles) if (handle.host === host && !handle.running) void handle.release()
    if (!host.busy) this.unused(host)
  }

  failure(error) {
    if (error instanceof EngineError) return error
    const { code, message } = classifyAgyError(error)
    if (code === 'ACCOUNT_SIGN_IN_REQUIRED') this.forgetModels()
    return new EngineError(code, message, { cause: error })
  }

  // ── sessions ───────────────────────────────────────────────────────────────

  start(spec) { return this.open(spec, null) }

  async resume(spec, nativeId) {
    if ([...this.handles].some(handle => handle.id === nativeId)) throw new EngineError('native-in-use', 'Antigravity 对话已被其他会话打开')
    return this.open(spec, nativeId)
  }

  async open(spec, nativeId) {
    const handle = new AntigravityHandle(this, spec)
    handle.id = nativeId
    handle.history = nativeId !== null
    this.handles.add(handle)
    try {
      handle.route = spec.tools ? await this.tools.mount(spec.tools(), () => handle.currentTurn()) : null
      await handle.attach(nativeId)
    } catch (error) {
      this.handles.delete(handle)
      handle.route?.close()
      throw error
    }
    return handle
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

  // Listing the models opens a session and asks it about each one, some seconds in all, so the list is kept on disk
  // and shown at once; an old one is read again behind it. `null` when nobody is signed in.
  async models() {
    this.listed ??= this.storedModels()
    if (!this.listed) return this.readModels()
    if (Date.now() - this.listed.at > this.timeouts.models) this.readModels().catch(error => this.logger.warn('Antigravity models not read again', { message: error.message }))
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
    this.listing ??= this.askModels().finally(() => { this.listing = null })
    return this.listing
  }

  async askModels() {
    const [{ version, message }, signedIn] = await Promise.all([agyVersion(this.binaryPath, { env: this.env }), agySignedIn(this.binaryPath, { env: this.env })])
    if (!version) throw new EngineError('unavailable', message)
    if (!versionAtLeast(version, AGY_MINIMUM_VERSION)) throw new EngineError('outdated', `Antigravity CLI ${version} 太旧，需要 ${AGY_MINIMUM_VERSION} 以上`)
    if (!signedIn) {
      this.forgetModels()
      return null
    }
    const listed = await this.withSession({ cwd: this.runDir() }, async ({ response, request }) => {
      const option = optionOf(response.configOptions, 'model')
      const models = []
      for (const { value, name, description } of option?.options ?? []) {
        const { configOptions } = await request('session/set_config_option', { configId: 'model', value }, { timeoutMs: this.timeouts.control })
        const effort = optionOf(configOptions, 'thought_level')
        models.push({ id: value, name: name ?? value, ...(description ? { description } : {}), efforts: (effort?.options ?? []).map(row => row.value), ...(effort?.currentValue ? { defaultEffort: effort.currentValue } : {}) })
      }
      return { at: Date.now(), models, current: option?.currentValue ?? null }
    }).catch(error => { throw this.failure(error) })
    if (!listed.models.length) throw new EngineError('unavailable', 'Antigravity 没有给出模型')
    this.listed = listed
    writeTextAtomic(this.modelsPath, `${JSON.stringify(listed)}\n`)
    return listed
  }

  /** The list may no longer hold (signed out, another account, a model gone): it is asked again when next needed. */
  forgetModels() {
    const known = this.listed ?? this.storedModels()
    this.listed = null
    if (known) writeTextAtomic(this.modelsPath, 'null\n')
  }

  runDir() {
    const path = join(this.dataDir, 'run')
    mkdirSync(path, { recursive: true, mode: 0o700 })
    return path
  }

  defaultOf({ models, current }) {
    return (models.find(model => model.id === this.preferredModel()) ?? models.find(model => model.id === current) ?? models[0]).id
  }

  // What a turn runs on, always named, so it is what the composer shows.
  async runningRoute(route) {
    const listed = await this.models()
    if (!listed) throw new EngineError('ACCOUNT_SIGN_IN_REQUIRED', 'Antigravity 还没有登录')
    const model = route.model ?? this.defaultOf(listed)
    const details = listed.models.find(row => row.id === model)
    const effort = details?.efforts.includes(route.reasoningEffort) ? route.reasoningEffort : details?.defaultEffort ?? null
    return { model, effort, mode: MODES[permissionOf(route, await this.permissionModes())] }
  }

  async catalog() {
    try {
      const listed = await this.models()
      if (!listed) return { sources: [], fallback: null, failures: [{ ...ANTIGRAVITY_SOURCE, code: 'signed-out', message: 'Antigravity 还没有登录', action: SIGN_IN_ACTION }] }
      return {
        sources: [{ ...ANTIGRAVITY_SOURCE, models: listed.models.map(({ id, name, description }) => ({ id, name, ...(description ? { description } : {}) })) }],
        fallback: { provider: ANTIGRAVITY_SOURCE.id, model: this.defaultOf(listed) },
        failures: [],
      }
    } catch (error) {
      if (error.code === 'outdated') return { sources: [], fallback: null, failures: [{ ...ANTIGRAVITY_SOURCE, code: error.code, message: error.message, action: UPDATE_ACTION }] }
      return { sources: [], fallback: null, failures: [{ ...ANTIGRAVITY_SOURCE, code: 'unavailable', message: `Antigravity 没有响应：${error?.message ?? String(error)}` }] }
    }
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
    if (!details) throw new EngineError('model-unavailable', 'Antigravity 现在不能用这个模型')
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
        await request('session/prompt', { prompt: [text(prompt)] })
      } finally {
        signal.removeEventListener('abort', stop)
      }
    })
    let onAbort
    const aborted = new Promise((_, reject) => {
      onAbort = () => reject(signal.reason)
      signal.addEventListener('abort', onAbort, { once: true })
    })
    try {
      await Promise.race([work, aborted])
    } catch (error) {
      work.catch(() => {}) // An aborted request ends on its own after its session is closed.
      signal.throwIfAborted()
      throw this.failure(error)
    } finally {
      signal.removeEventListener('abort', onAbort)
    }
    if (!reply.trim()) throw new EngineError('empty-response', 'Antigravity 没有返回内容')
    return reply.trim()
  }

  /** Closes every session, then stops `agy` and the partners' tools. */
  async shutdown() {
    this.closed = true
    await Promise.allSettled([...this.handles].map(handle => handle.close()))
    try {
      await Promise.all([...this.hosts].map(host => {
        clearTimeout(host.lingerTimer)
        return host.close()
      }))
    } finally {
      this.hosts.clear()
      this.host = null
      await this.tools.close()
    }
  }
}
