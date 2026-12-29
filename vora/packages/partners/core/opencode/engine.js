// The OpenCode engine: one partner session is one session of the user's own
// `opencode`, driven over the Agent Client Protocol. OpenCode signs in by
// itself and answers on what the user connected there: an OpenCode account
// (its Go plan, its balance, its free models) or another provider. This module
// never reads a credential (partners-plan §3 rule 7), and Vora's API keys are not
// handed to it.
//
// What OpenCode does that shapes this engine, read in the source of 2.6.7:
// - The sessions of one folder in one process share their MCP servers, and one
//   name replaces another, so partners would reach each other's tools. Each
//   session therefore has a process of its own.
// - One prompt runs at a time. An input for the running turn goes in by
//   `_session/steering`, and nothing says when the model reads it: a reply or a
//   call of a later step does. One still unread when the prompt returns stays
//   queued, so the turn goes on with another prompt.
// - A background command outlives the turn, and when it ends the model speaks
//   again with no prompt open. That is a turn of its own here.
// - Sub-agents always work in the background too, and a stop does not reach
//   them. The turn goes on until they are done and the model has read what they
//   came back with, and stopping it ends the process they run in.
// - Its permissions are rules, last match first; what a rule asks comes here.
// - An instructions file is read again before each request, and survives a
//   compaction, so what a partner is told is a file kept current.
// - It would read a prompt's leading `/word` as a command; every turn here
//   opens with the clock, so a user's `/word` stays words.
// - Its plan mode is another of its agents, whose plan is a reply like any
//   other. A tool of ours has it handed over instead (seen on 2.6.7: called for
//   a plan every time, never for a question or small talk).

import { randomUUID } from 'node:crypto'
import { mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { AcpClient, initializeAcp } from '../acp/client.js'
import { AcpSession, optionOf } from '../acp/session.js'
import { isWork } from '../acp/translator.js'
import { EngineError } from '../engine/interface.js'
import { PARTNER_MCP_SERVER } from '../engine/partner-mcp.js'
import { PERMISSION_ASK, PERMISSION_FULL } from '../engine/permissions.js'
import { programVersion, versionAtLeast } from '../engine/program-cli.js'
import { ProgramEngine, quickModel, unlessAborted } from '../engine/program-engine.js'
import { skillsText, textBlock } from '../engine/program-session.js'
import { addUsage } from '../engine/program-translator.js'
import { createStdioTransport } from '../engine/stdio-transport.js'
import { clockText, partnerInstructions } from '../engine/turn-input.js'
import { writeTextAtomic } from '../partners/files.js'
import { OPENCODE_MINIMUM_VERSION, opencodeEnv } from './cli.js'
import { OpencodeService } from './service.js'
import { OpencodeSubAgents } from './sub-agents.js'
import { OpencodeTranslator, PRESENT_PLAN, backgroundShell, classifyOpencodeError, isPartnerTool } from './translator.js'

export const OPENCODE_ENGINE_ID = 'opencode'
/** The user's OpenCode; each provider connected in it is a source of its own. */
export const OPENCODE_SOURCE = Object.freeze({ id: 'opencode', name: 'OpenCode' })
/**
 * The free model that takes the place of another free one OpenCode would start on: DeepSeek V4.1 Flash keeps nothing it
 * is sent and trains on none of it, which OpenCode's own choice may (opencode.ai/docs/zen, read 2026-12-29).
 */
const FREE_DEFAULT = Object.freeze({ provider: OPENCODE_SOURCE.id, model: 'deepseek-v4.1-flash-free' })

/**
 * In milliseconds. `start` is a cold start; `control` bounds a stop or a close. `quiet`: a turn OpenCode opened by
 * itself has no end of its own, so it ends this long after its last words, or `unanswered` after its last other sign of
 * life. `idle`: a session unused this long is let go and resumed when it is next needed; `background`: how long one
 * command left running keeps it from that, since its end is not always told.
 */
export const OPENCODE_TIMEOUTS = Object.freeze({ start: 60_000, session: 60_000, control: 10_000, quiet: 5_000, unanswered: 120_000, idle: 10 * 60_000, background: 2 * 60 * 60_000, models: 6 * 60 * 60_000, skills: 60_000 })

const CHILD_UPDATE = 'opencode/session/child_update'
const CHILD_SESSION = 'opencode/child-session'
const CLIENT_CAPABILITIES = Object.freeze({ _meta: { 'opencode/child-session-updates': true } })
const LOWEST_EFFORTS = Object.freeze(['none', 'minimal', 'low'])

const INSTRUCTIONS = 'instructions'
const INSTRUCTIONS_LIMIT = 1024 * 1024

const NATIVE_TOOLS = Object.freeze([
  { name: 'shell', description: '在这台电脑上执行命令，可以放到后台，受审批约束。' },
  { name: 'read', description: '读取文件。' },
  { name: 'write', description: '写入文件。' },
  { name: 'edit', description: '修改文件。' },
  { name: 'grep', description: '在文件里搜索。' },
  { name: 'glob', description: '按名字找文件。' },
  { name: 'websearch', description: '网页搜索。' },
  { name: 'webfetch', description: '读取网页。' },
  { name: 'subagent', description: '把一件事交给子代理。' },
])

const PLAN_MODE = 'plan'
const WORK_MODE = 'build'
const PLAN_NOTE = `现在是计划模式：可以查看和提问，不要改动任何东西。计划写完整后，必须调用 ${PARTNER_MCP_SERVER}_${PRESENT_PLAN} 交给用户，不要把计划写在回复里；还在提问或闲聊时不要调用。`

const toolNames = tools => tools.map(tool => tool.name).sort().join('\n')
const isMissing = error => /session not found|does not belong to cwd/i.test(error?.message ?? '')
const rule = (action, effect) => ({ action, resource: '*', effect })
const PARTNER_TOOLS = `${PARTNER_MCP_SERVER}_*`

/**
 * What OpenCode asks before doing, whatever the user allowed: the route decides here, call by call, so another
 * permission mode counts at once. It reads and edits the session's own folders without asking, as its own defaults do.
 * `execute` (scripts that call the other tools) is off: a call inside one would not show by its own name.
 */
export function permissionRules(chatOnly = false) {
  if (chatOnly) return { permissions: [rule('*', 'deny'), rule(PARTNER_TOOLS, 'allow')] }
  return {
    // `*_*`: tools of MCP servers the user has in their own setup, and `external_directory`.
    permissions: [rule('shell', 'ask'), rule('webfetch', 'ask'), rule('*_*', 'ask'), rule(PARTNER_TOOLS, 'allow'), rule('execute', 'deny')],
    // The rules above come after those of OpenCode's searching sub-agent, which has none of these tools.
    agents: { explore: { permissions: [rule('*_*', 'deny'), rule('external_directory', 'ask')] } },
  }
}

/** What a session is told beyond OpenCode's own instructions. */
export const sessionInstructions = spec => [partnerInstructions(spec.prompt()), skillsText(spec.skills())].filter(Boolean).join('\n\n')

class OpencodeSession extends AcpSession {
  otherSuffix = '_custom'
  compactPrompt = [textBlock('/compact')]

  constructor(engine, spec) {
    super(engine, spec)
    this.client = null
    this.instructionsPath = join(engine.dataDir, INSTRUCTIONS, `${randomUUID()}.md`)
    this.instructions = null
    this.config = { model: null, effort: null, mode: null }
    // The folders beyond the working directory it was opened with.
    this.roots = []
    // Whether its tools, folders or setup changed since it was opened.
    this.outdated = false
    // When each command left running in the background was.
    this.shells = []
    this.agents = null
    // Whether a sub-agent ended with no turn to tell it in, and the message the model was writing when the last one did.
    this.agentEnded = false
    this.overtaken = null
    // The step the model is at: the ID of its last message, and whether a call of it has returned.
    this.step = { messageId: null, returned: false }
    // Inputs handed to the running turn and not read yet.
    this.unread = []
  }

  get background() {
    this.shells = this.shells.filter(at => Date.now() - at < this.timeouts.background)
    return Boolean(this.agents?.working) || this.shells.length > 0
  }

  get working() { return super.working || this.agents.working }

  get stale() { return this.loaded && this.outdated }

  ownsCall(call) { return isPartnerTool(call) }

  agentOf(call) {
    const child = call._meta?.[CHILD_SESSION]
    return child ? this.agents.runOf(child.id) ?? { translator: null, label: child.title ?? '' } : null
  }

  // The partner's tools, and the one a plan is handed over with once plan mode was on: OpenCode takes a session's tools
  // only when it opens it, so that one stays when plan mode goes off.
  tools() {
    return [...(this.spec.tools?.() ?? []), ...(this.spec.currentRoute().plan === undefined ? [] : [this.presentPlan()])]
  }

  presentPlan() {
    return {
      name: PRESENT_PLAN,
      description: '计划模式里，计划写完整后用它交给用户过目。还在提问、讨论或闲聊时不要调用；不在计划模式时不要调用。',
      parameters: {
        type: 'object', additionalProperties: false, required: ['title', 'plan'],
        properties: { title: { type: 'string', description: '计划的标题，一句短语。' }, plan: { type: 'string', description: '完整的计划，Markdown 格式，用用户的语言写。开头用一小段话说明要做什么，再写步骤。' } },
      },
      output: { type: 'object', properties: { shown: { type: 'boolean' }, note: { type: 'string' } } },
      execute: async ({ title, plan }) => {
        const { turn } = this
        if (!turn?.plan) throw new EngineError('no-plan-mode', '计划模式已经关闭，不用交计划，直接做事')
        if (typeof plan !== 'string' || !plan.trim()) throw new EngineError('invalid-plan', '计划是空的')
        turn.presented = /^\s*#\s/.test(plan) || !title ? plan : `# ${title}\n\n${plan}`
        return { shown: true, note: '计划已经展示给用户，由用户决定是否开始。到这里结束这一轮，不要复述计划。' }
      },
    }
  }

  planOf({ presented = null }) { return presented }

  // ── the native session ─────────────────────────────────────────────────────

  /** Opens a new session, or the one with `nativeId`, on a process of its own. */
  async attach(nativeId = null) {
    this.outdated = false
    this.writeInstructions()
    const roots = this.spec.writableRoots()
    const params = { cwd: this.spec.workingDir, mcpServers: this.route?.tools.size ? [this.route.acpServer()] : [], ...(roots.length ? { additionalDirectories: roots } : {}) }
    const config = { instructions: [this.instructionsPath], ...permissionRules(this.spec.chatOnly) }
    const client = new AcpClient({
      createTransport: () => createStdioTransport({ binaryPath: this.engine.binaryPath, args: ['acp'], cwd: this.engine.runDir(), env: this.engine.environment(config) }),
      onNotification: (method, params) => this.notified(client, method, params),
      onRequest: (method, params) => this.request(method, params),
      onExit: error => { if (this.client === client) this.exited(error) },
      logger: this.engine.logger,
    })
    this.client = client
    let response
    try {
      await initializeAcp(client, { timeoutMs: this.timeouts.start, capabilities: CLIENT_CAPABILITIES })
      response = await client.request(nativeId ? 'session/resume' : 'session/new', nativeId ? { sessionId: nativeId, ...params } : params, { timeoutMs: this.timeouts.session })
    } catch (error) {
      if (this.client === client) this.client = null
      await client.close().catch(closeError => this.engine.logger.warn('opencode did not exit', { message: closeError.message }))
      if (nativeId && isMissing(error)) throw new EngineError('native-missing', 'OpenCode 对话已不存在', { cause: error })
      throw this.engine.failure(error)
    }
    this.id ??= response.sessionId
    this.readConfig(response.configOptions)
    const emit = event => this.emit(event)
    const translate = (write, model) => new OpencodeTranslator({ sessionId: this.id, emit: write, model, onDelegated: call => this.agents.delegated(call) })
    this.translator ??= translate(emit, () => this.config.model)
    this.agents ??= new OpencodeSubAgents({ emit, translate: write => translate(write, () => null) })
    this.roots = roots
    this.loaded = true
    this.awaitIdle()
  }

  // OpenCode reads the file before each request of the model's.
  writeInstructions() {
    const instructions = sessionInstructions(this.spec)
    if (instructions === this.instructions) return
    mkdirSync(dirname(this.instructionsPath), { recursive: true, mode: 0o700 })
    writeTextAtomic(this.instructionsPath, `${instructions}\n`, INSTRUCTIONS_LIMIT)
    this.instructions = instructions
  }

  readConfig(options) {
    if (!options) return
    this.config.model = optionOf(options, 'model')?.currentValue ?? this.config.model
    this.config.effort = optionOf(options, 'effort')?.currentValue ?? null
    this.config.mode = optionOf(options, 'mode')?.currentValue ?? null
  }

  async load() {
    clearTimeout(this.idleTimer)
    await this.releasing
    await this.syncTools()
    if (this.loaded && !this.outdated) return
    await this.release()
    await this.attach(this.id)
  }

  async syncTools() {
    const tools = this.tools()
    if (toolNames(tools) === toolNames([...this.route?.tools.values() ?? []])) return
    if (this.route) this.route.setTools(tools)
    else this.route = await this.engine.tools.mount(tools, () => this.currentTurn())
    this.outdated = true
  }

  // Ends the session's process; the session stays in OpenCode's records and is resumed by its ID.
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
    this.forgetWork()
    // One that only talked is never resumed. Any other is not closed by name: OpenCode would delete it when it has no message yet.
    const removed = this.closed && this.spec.chatOnly ? client.request('session/delete', { sessionId: this.id }, { timeoutMs: this.timeouts.control }).catch(error => this.engine.logger.warn('opencode session not deleted', { message: error.message })) : Promise.resolve()
    this.releasing = removed.then(() => client.close())
      .catch(error => this.engine.logger.warn('opencode did not exit', { message: error.message }))
      .then(() => { this.releasing = null })
    return this.releasing
  }

  forgetWork() {
    this.translator?.dropCalls()
    this.agents?.drop()
    this.shells = []
    this.agentEnded = false
  }

  // The model, effort and mode of the route, set where they differ. Permissions are answered here, by the route as it is.
  async configure(turn) {
    this.writeInstructions()
    const { model, effort } = await this.engine.runningRoute(this.spec.currentRoute())
    const set = async (configId, value) => {
      const { configOptions } = await this.client.request('session/set_config_option', { sessionId: this.id, configId, value }, { timeoutMs: this.timeouts.control })
      this.readConfig(configOptions)
    }
    if (model !== this.config.model) {
      await set('model', model).catch(error => {
        this.engine.forgetModels()
        throw new EngineError('model-unavailable', `OpenCode 现在不能用这个模型：${error.message}`, { cause: error })
      })
    }
    if (effort && effort !== this.config.effort) await set('effort', effort)
    if (turn.plan && this.config.mode !== PLAN_MODE) {
      if (this.config.mode === null) throw new EngineError('plan-unavailable', '这个版本的 OpenCode 没有计划模式')
      await set('mode', PLAN_MODE)
    } else if (!turn.plan && this.config.mode === PLAN_MODE) await set('mode', WORK_MODE)
  }

  // ── turns ──────────────────────────────────────────────────────────────────

  preamble({ plan }) { return plan ? [textBlock(PLAN_NOTE)] : [] }

  prompt(turn, blocks) {
    this.history = true
    this.client.request('session/prompt', { sessionId: this.id, prompt: blocks })
      .then(result => this.answered(turn, result), error => this.refused(turn, error))
  }

  // The prompt returned. An input handed in as it ended is in OpenCode's queue, and the next prompt has it read.
  async answered(turn, { stopReason, usage } = {}) {
    await this.settledSteers(turn)
    if (this.turn !== turn) return
    this.handed(turn)
    if (usage) turn.usage = addUsage(turn.usage, usage)
    const queued = this.unread.length > 0
    this.readSteers()
    if (queued && stopReason !== 'cancelled' && !turn.interruptRequested) this.prompt(turn, [textBlock(clockText())])
    else if (stopReason === 'end_turn' && !turn.interruptRequested && this.agents.unfinished) {
      // From here on the model speaks by itself, each time a sub-agent is done.
      turn.kind = 'wake'
      this.keepWake()
    } else this.finishTurn(turn, stopReason)
  }

  endTurn(turn, outcome, error, fault) {
    if (this.turn === turn && this.agents?.unfinished) {
      if (outcome === 'completed') this.agents.settle()
      else void this.release()
    }
    super.endTurn(turn, outcome, error, fault)
  }

  async refused(turn, error) {
    await this.settledSteers(turn)
    if (this.turn !== turn) return
    // OpenCode keeps what it was handed: it is read with the next prompt, so it is not for the user to send again.
    this.readSteers()
    this.refuseTurn(turn, isMissing(error) ? new EngineError('native-missing', this.missingMessage) : error)
  }

  settledSteers(turn) { return Promise.allSettled(turn.steering ?? []) }

  async deliverSteer(turn, input) {
    const blocks = [textBlock(clockText(input.timeZone)), ...this.inputBlocks(input)]
    if (turn.kind === 'wake') {
      this.takeOver(turn)
      this.steered(turn, input)
      this.prompt(turn, blocks)
      return
    }
    turn.steering ??= new Set()
    const handing = this.client.request('_session/steering', { sessionId: this.id, prompt: blocks }, { timeoutMs: this.timeouts.control })
      .then(({ outcome }) => {
        if (outcome !== 'injected') throw new EngineError('steer-refused', '这一轮正要结束')
        this.step.returned = false
        this.unread.push(input)
      }, error => { throw new EngineError('steer-refused', `OpenCode 没有收下插话：${error.message}`, { cause: error }) })
    turn.steering.add(handing)
    try {
      await handing
    } finally {
      turn.steering.delete(handing)
    }
  }

  readSteers() {
    for (const input of this.unread.splice(0)) this.steered(this.turn, input)
  }

  // A stop reaches a prompt only; a turn OpenCode opened by itself ends with its process.
  stopNative() {
    if (this.turn.kind === 'wake') void this.release()
    else this.client?.notify('session/cancel', { sessionId: this.id })
  }

  // The model and effort of a turn stay what it began with; another permission mode counts from the next call on, and in
  // a turn that plans, from the next turn on.
  routeChanged() { return !this.turn?.plan }

  // OpenCode lists a session's MCP tools and takes its folders when it opens the session, so others need it opened
  // again. What the partner is told is written now, for the next request.
  refresh() {
    this.writeInstructions()
    const tools = this.route && this.tools()
    if (tools && toolNames(tools) !== toolNames([...this.route.tools.values()])) {
      this.route.setTools(tools)
      this.outdated = true
    }
    if (this.spec.writableRoots().join('\n') !== this.roots.join('\n')) this.outdated = true
  }

  async nativeTools() { return NATIVE_TOOLS }

  // ── what OpenCode reports ──────────────────────────────────────────────────

  notified(client, method, params) {
    if (this.client !== client) return
    if (method === 'session/update') this.update(params?.update)
    else if (method === CHILD_UPDATE) this.childUpdate(params)
  }

  childUpdate({ childSessionId, parentSessionId, type, status, update }) {
    if (this.closed || !this.agents || this.turn?.kind === 'compaction') return
    if (type === 'update' && update) {
      if (backgroundShell(update)) this.shells.push(Date.now())
      if (isWork(update)) super.wake()
      this.agents.update(childSessionId, parentSessionId, update)
    } else if (type === 'status' && this.agents.status(childSessionId, parentSessionId, status)) {
      this.agentEnded = !this.turn
      this.overtaken = this.step.messageId
    }
    this.keepWake()
    this.awaitIdle()
  }

  noted(update) {
    const retry = update._meta?.['opencode/retry']
    // It names the attempt it waits for, and null once that began.
    if (retry) this.retrying(typeof retry.error === 'string' ? retry.error : retry.error?.message, Date.parse(retry.nextRetryAt) - Date.now())
    else if (['agent_message_chunk', 'agent_thought_chunk', 'tool_call'].includes(update.sessionUpdate)) this.gotThrough()
    if (update.sessionUpdate === 'config_option_update') this.readConfig(update.configOptions)
    if (backgroundShell(update)) this.shells.push(Date.now())
    if (this.unread.length && this.turn && this.beginsStep(update)) this.readSteers()
    if (update.messageId) this.step.messageId = this.messageOf(update)
    if (update.sessionUpdate === 'tool_call_update' && ['completed', 'failed'].includes(update.status)) this.step.returned = true
  }

  // A thought's ID is its message's with a suffix.
  messageOf({ messageId }) { return messageId.split(':reasoning:')[0] }

  // Whether the model is at a later step than when the unread inputs were handed in, so has read them: it writes
  // another message, or calls a tool after every call of the step before has returned. An input that came just before
  // the first words of a step counts as read with them, one step early.
  beginsStep(update) {
    if (update.sessionUpdate === 'agent_message_chunk' || update.sessionUpdate === 'agent_thought_chunk') return Boolean(update.messageId) && this.messageOf(update) !== this.step.messageId
    return update.sessionUpdate === 'tool_call' && this.step.returned && !this.translator.working
  }

  // Words it was already writing when a sub-agent ended are not yet the answer to that.
  replied(update) {
    return update.sessionUpdate === 'agent_message_chunk' && !this.agents.open && (!update.messageId || this.messageOf(update) !== this.overtaken)
  }

  // It speaks again because a sub-agent ended or a background command did.
  wake() {
    if (!this.turn) {
      if (!this.agentEnded) this.shells.shift()
      this.agentEnded = false
    }
    super.wake()
  }

  exited() {
    this.client = null
    this.shells = []
    this.agents?.drop()
    if (this.turn) this.readSteers()
    super.exited()
  }

  async teardown() {
    await super.teardown()
    rmSync(this.instructionsPath, { force: true })
  }
}

export class OpencodeEngine extends ProgramEngine {
  id = OPENCODE_ENGINE_ID
  source = OPENCODE_SOURCE
  capabilities = Object.freeze({ steer: true, imageInput: true, nativeCompaction: true, nativeSubagents: true, mcp: true, plan: true })
  // What is connected differs for each user, so the catalog names the quick model.
  auxiliaryDefault = null

  /**
   * @param {ConstructorParameters<typeof ProgramEngine>[0] & { service?: OpencodeService, timeouts?: Partial<typeof OPENCODE_TIMEOUTS> }} options -
   *   `binaryPath` is the official `opencode` (cli.js), and `service` its local API, the engine's own unless given; the engine closes it.
   */
  constructor({ service, timeouts, ...options }) {
    super({ ...options, timeouts: { ...OPENCODE_TIMEOUTS, ...timeouts } })
    this.service = service ?? new OpencodeService({ binaryPath: this.binaryPath, dataDir: this.dataDir, env: this.env, ownConfig: this.ownConfig, logger: this.logger })
    this.skillLists = new Map()
    // What a process that ended without closing its sessions left.
    rmSync(join(this.dataDir, INSTRUCTIONS), { recursive: true, force: true })
  }

  createSession(spec) { return new OpencodeSession(this, spec) }
  classify(error) { return classifyOpencodeError(error) }
  environment(config) { return opencodeEnv({ env: this.env, dataDir: this.dataDir, ownConfig: this.ownConfig(), config }) }

  /** The user's setup was kept or left out, or OpenCode was updated: every session moves to a new process, a running one after its turn. */
  renew() {
    this.skillLists.clear()
    this.forgetModels()
    void this.service.renew()
    for (const handle of this.handles) {
      handle.outdated = true
      if (!handle.running) void handle.release()
    }
  }

  async askModels() {
    const { version, message } = await programVersion(this.binaryPath, { env: this.env })
    if (!version) throw new EngineError('unavailable', message)
    if (!versionAtLeast(version, OPENCODE_MINIMUM_VERSION)) throw new EngineError('outdated', `OpenCode ${version} 太旧，需要 ${OPENCODE_MINIMUM_VERSION} 以上`)
    const { models: offered, providers, preferred } = await this.service.models().catch(error => { throw this.failure(error) })
    const models = offered
      .map(model => ({
        provider: model.providerID, id: model.id, name: model.name, released: model.time?.released ?? 0,
        // Free ones use up neither a plan nor a balance.
        ...(model.providerID === OPENCODE_SOURCE.id && model.cost?.length && model.cost.every(cost => !cost.input && !cost.output) ? { free: true } : {}),
        efforts: model.variants.map(variant => variant.id).filter(id => id !== 'default'),
        ...(model.experimental?.defaultVariant ? { defaultEffort: model.experimental.defaultVariant } : {}),
      }))
    if (!models.length) return null
    const names = Object.fromEntries(providers.map(provider => [provider.id, provider.name]))
    return { at: Date.now(), models, names, current: preferred ? { provider: preferred.providerID, model: preferred.id } : null }
  }

  // A source says which account pays, so each provider is one, the user's OpenCode account first.
  sourcesOf({ models, names }) {
    const ids = [...new Set(models.map(model => model.provider))].sort((a, b) => Number(b === OPENCODE_SOURCE.id) - Number(a === OPENCODE_SOURCE.id))
    return ids.map(id => ({
      id, name: id === OPENCODE_SOURCE.id ? OPENCODE_SOURCE.name : `OpenCode · ${names[id] ?? id}`,
      models: models.filter(model => model.provider === id).map(({ id: model, name, free }) => ({ id: model, name, ...(free ? { description: '免费' } : {}) })),
    }))
  }

  defaultOf({ models, current }) {
    const listed = route => route && models.find(model => model.provider === route.provider && model.id === route.model)
    const own = listed(current) ?? models[0]
    const { provider, id } = listed(this.preferredModel()) ?? (own.free ? listed(FREE_DEFAULT) ?? own : own)
    return { provider, model: id }
  }

  async catalog() {
    const catalog = await super.catalog()
    const small = catalog.fallback && quickModel(this.listed?.models ?? [], catalog.fallback.provider)
    return small ? { ...catalog, small: { provider: small.provider, model: small.id } } : catalog
  }

  async modelOf({ provider, model }) {
    return (await this.models())?.models.find(row => row.provider === provider && row.id === model)
  }

  // What a turn runs on, always named, so it is what the composer shows.
  async runningRoute(route) {
    const listed = await this.models()
    if (!listed) throw new EngineError('ACCOUNT_SIGN_IN_REQUIRED', 'OpenCode 还没有登录')
    const { provider, model } = route.model ? route : this.defaultOf(listed)
    const efforts = listed.models.find(row => row.provider === provider && row.id === model)?.efforts ?? []
    return { model: `${provider}/${model}`, effort: efforts.includes(route.reasoningEffort) ? route.reasoningEffort : efforts.length ? 'default' : null }
  }

  async describeModel(route) {
    const model = await this.modelOf(route)
    if (!model) return { efforts: [] }
    return { efforts: model.efforts.map(id => ({ id, name: id })), ...(model.defaultEffort ? { defaultEffort: model.defaultEffort } : {}) }
  }

  async workModes() { return [] }
  // It has no reviewer of its own that could answer in the user's place.
  async permissionModes() { return [PERMISSION_ASK, PERMISSION_FULL] }

  /** The skills OpenCode finds by itself for a folder: the project's, and the user's. */
  sharedSkills({ workingDir }) {
    const known = this.skillLists.get(workingDir)
    if (known && Date.now() - known.at < this.timeouts.skills) return known.skills
    const entry = { at: Date.now(), skills: this.askSkills(workingDir) }
    this.skillLists.set(workingDir, entry)
    entry.skills.catch(() => { if (this.skillLists.get(workingDir) === entry) this.skillLists.delete(workingDir) })
    return entry.skills
  }

  async askSkills(workingDir) {
    const skills = await this.service.skills(workingDir).catch(error => { throw this.failure(error) })
    return skills.map(({ name, description = '' }) => ({ name, description, userInvocable: true })).sort((a, b) => a.name.localeCompare(b.name))
  }

  // OpenCode takes neither a system prompt nor an output limit for a single reply, so `system` goes first in the prompt
  // and `maxTokens` unused.
  async completeText({ route, system, prompt, signal }) {
    signal.throwIfAborted()
    const model = await this.modelOf(route)
    if (!model) throw new EngineError('model-unavailable', 'OpenCode 现在不能用这个模型')
    const variant = LOWEST_EFFORTS.find(effort => model.efforts.includes(effort))
    const work = this.service.generate({ prompt: [system, prompt].filter(Boolean).join('\n\n'), model: { providerID: model.provider, id: model.id, ...(variant ? { variant } : {}) }, signal })
    const reply = await unlessAborted(signal, work).catch(error => {
      signal.throwIfAborted()
      throw this.failure(error)
    })
    if (!reply?.trim()) throw new EngineError('empty-response', 'OpenCode 没有返回内容')
    return reply.trim()
  }

  stopProgram() { return this.service.close() }
}
