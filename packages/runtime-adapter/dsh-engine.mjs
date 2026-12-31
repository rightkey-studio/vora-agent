import { randomUUID } from 'node:crypto'
import { existsSync, realpathSync, statSync } from 'node:fs'
import { dirname } from 'node:path'
import { EngineError } from '../partners/core/engine/interface.js'
import { PERMISSION_ASK, PERMISSION_AUTO, PERMISSION_FULL, permissionOf } from '../partners/core/engine/permissions.js'
import { quickModel } from '../partners/core/engine/program-engine.js'
import { codedToolMessage } from '../partners/core/engine/tools.js'
import { inputsOf } from '../partners/core/engine/turn-input.js'
import { eventRows, userMessageKind } from '../partners/session-events.js'
import { dshContext, dshCount, dshUsage } from './dsh-context.mjs'
import { SOURCE_NAMES } from './provider-keys.mjs'

// The DSH engine: one partner session is one DSH Agent created or resumed by
// this plugin through `ctx.agents`, composed in its unpublished setup with the
// partner's identity, tools and responders. The DSH Session is only the
// engine handle; the translation below turns its events into engine events.

export const DSH_ENGINE_ID = 'dsh'
// The name DSH reserves for its Auto review preset (dsh-permission-presets).
const DSH_AUTO_PRESET = 'auto'

// The Host services and methods the engine calls, as the DSH versions in the
// package's fence provide them. A DSH without one of them has no partner
// engine: the partner store, timeline and settings stay, the engine is off and
// says what is missing (partners-plan §10.3). Methods of a live Agent and of
// its composition context are covered by the upgrade gate's real turn.
// `a|b` is a method either name of which will do (the two DSH lines differ there).
export const DSH_ENGINE_INTERFACES = Object.freeze({
  agents: ['create', 'resume', 'get', 'currentInitiator'],
  agentPresets: ['mount', 'resolve', 'list', 'acquireScope|standingKeyFor'],
  agentDefaultModel: ['currentSelection'],
  attachments: ['saveImages', 'saveFile', 'imageHostPath', 'isAttachmentError'],
  llm: ['listProviders', 'listModels', 'resolveModelInfo', 'prepareCall'],
  loader: ['import', 'unwrapExports'],
  tools: ['schemas'],
  sessionController: ['rename'],
  commands: ['execute'],
  sessionProjections: ['stateOf'],
})

// The interfaces of DSH_ENGINE_INTERFACES that `get` (a service lookup) does
// not provide: a missing service by name, a missing method as service.method.
export function missingDshInterfaces(get) {
  const missing = []
  for (const [name, methods] of Object.entries(DSH_ENGINE_INTERFACES)) {
    const service = get(name)
    if (service === undefined || service === null) missing.push(name)
    else for (const method of methods) if (!method.split('|').some(alternative => typeof service[alternative] === 'function')) missing.push(`${name}.${method}`)
  }
  return missing
}

export function dshUnavailableMessage(missing) {
  if (!missing.length) return 'DeepSeek Harness 没有启动，伙伴暂时不能对话。聊天记录、记忆和设置都还在。'
  return `DeepSeek Harness 不可用：当前 DeepSeek Harness 缺少伙伴需要的接口（${missing.join('、')}），伙伴暂时不能对话。聊天记录、记忆和设置都还在；换回兼容的 DeepSeek Harness 版本或更新插件后重新打开即可。`
}

// The work mode every partner shares unless it picks another one (partners-plan §4.2).
export const PARTNER_BASE_PRESET = 'standard'
const PLAN_SANDBOX = 'read-only'
const HANDOFF_SOURCE = 'plugin:@dsh-plugins/dsh-assistant/handoff'
const MEMORY_SECTION = 'assistant:partner-memory'
// The `main.rules` position (context-modules.md); its text is empty outside Vora's canonical session.
const MAIN_RULES_SECTION = 'assistant:task-rules'
const MAIN_RULES_ORDER = 30
// DSH's own schedule tools and what it says of them (dsh-tool-schedule).
const DSH_SCHEDULE_TOOLS = new Set(['schedule_create', 'schedule_list', 'schedule_view', 'schedule_edit'])
const DSH_SCHEDULE_SECTION = 'tool:schedule'
const PERSONA_PREFIX_SECTION = 'deployment:persona-prefix'
const PROJECT_FOLDERS_SECTION = 'vora:project-folders'
const CONTEXT_WINDOW_EXCEEDED = 'CONTEXT_WINDOW_EXCEEDED'
const SKILL_PROVIDER = '@dsh-plugins/dsh-assistant/partner-skills'
// The clock of every partner step (interface.js): DSH's own time-context
// plugin, configured as the Assistant Main's preset had it (KB-226): a
// reading on every model step, in the zone of the turn's user input.
const TIME_CONTEXT_PLUGIN = '@deepseek-ai/dsh-time-context'
const LLM_LIBRARY = '@deepseek-ai/dsh-llm'
// The failures of DSH's /compact (dsh-command-compact, the same text in Web
// 0.1.5-rc.2 and Desktop 0.2), as the user reads them. The command gives
// text, not a code; a text not listed here is shown as DSH wrote it.
const COMPACTION_FAILURES = Object.freeze([
  ['busy', '伙伴正在回答或已在压缩，稍后再试', 'Compaction is unavailable because this process has an active compaction, or the agent is not idle.'],
  ['cancelled', '已停止压缩', 'Compaction cancelled.'],
  ['changed', '压缩期间对话有了变化，这次没有压缩，可以再试一次', 'The history selected for compaction changed before it could be replaced. The conversation is unchanged; the attempt is recorded in the session log.'],
  ['summary', '模型没能写出可用的摘要，这次没有压缩', 'Compaction could not produce a useful summary. The conversation is unchanged; the attempt is recorded in the session log.'],
  ['commit', '压缩没有正常完成，部分历史可能已改变', 'Compaction did not finish cleanly; some session history may have changed. Inspect the current session state before retrying.'],
  ['persistence', '压缩完成了，但会话没能保存', 'Compaction finished, but the session could not be saved.'],
].map(([code, message, text]) => Object.freeze([code, message, text])))
// Efforts that mean no reasoning, in the order a short one-shot request prefers them.
const NO_REASONING_EFFORTS = ['none', 'off', 'disabled', 'minimal']
// The Assistant Main's own preset carries Vora's old main-session identity; it is not a partner work mode.
const ASSISTANT_PRESET = 'assistant'
const INVOCABLE = Object.freeze({ modelInvocable: true, userInvocable: true })
const SWITCHED_OFF = Object.freeze({ modelInvocable: false, userInvocable: false })

// Model input that carries global or project memory: the workspace
// instruction files ($DSH_HOME/AGENTS.md and the project chain). A partner's
// only memory is its own (partners-plan §3.5), so these are dropped from every
// step a partner takes, whichever preset is mounted.
export function isGlobalMemory(message) {
  return message?.source?.kind === 'agent-instructions'
}

// The partner's own input, as this handle hands it to the Agent (userMessage).
const isPartnerInput = source => source?.kind === 'user'

function modelFacingError(error) {
  const message = codedToolMessage(error)
  if (!message) return error
  const wrapped = new Error(message)
  wrapped.code = error.code
  wrapped.details = { domainCode: error.code, issues: [] }
  return wrapped
}

function isMissingSession(error) {
  for (let cause = error; cause; cause = cause.cause) if (cause.name === 'SessionPersistenceNotFoundError') return true
  return false
}

// Every step of a teardown runs; what failed is reported once they all have.
function raiseFailures(failures, message) {
  if (failures.length === 1) throw failures[0]
  if (failures.length > 1) throw new AggregateError(failures, message)
}

// How a DSH question ends when the user turns to something else: on this one, DSH's plan review ends the turn and
// stays in plan mode (dsh-plan-mode). DSH knows the error by its name and code (dsh-user-questions).
const dismissedReview = () => Object.assign(new Error('The plan is shown to the user, who decides on it later.'), { name: 'UserQuestionError', code: 'ASK_CANCELLED' })

// What DSH's own question tool does not know: an example beside a choice, which its options let through (`additionalProperties`).
const ASK_TOOL = 'ask_user_question'
const PREVIEW = { type: 'string', description: 'Optional example of what this option gives, in monospaced text with line breaks, such as a layout sketch or a short code sample; shown beside the options. At most 14 lines of 60 columns, a CJK character taking 2 columns. Use it only when seeing the options side by side helps the user choose, and then give one to every option of the question.' }

// DSH questions in the partner system's own shape.
function toPartnerQuestion(question) {
  return {
    id: question.id,
    question: question.question,
    ...(question.header ? { header: question.header } : {}),
    ...(question.detail ? { detail: question.detail } : {}),
    options: (question.options ?? []).map(option => ({ label: option.label, ...(option.description ? { description: option.description } : {}), ...(typeof option.preview === 'string' && option.preview.trim() ? { preview: option.preview } : {}) })),
    multiSelect: question.multiSelect === true,
  }
}

const NO_TURN = '这项工具只能在伙伴正在进行的这一轮里用'
const messageText = message => (typeof message.content === 'string' ? message.content : (message.content ?? []).filter(block => block?.type === 'text').map(block => block.text).join('\n'))

/**
 * The running turn of a partner's DSH Agent (interface.js EngineTurn): the
 * Agent is running and started the current work, and a turn is open. Its
 * inputs are the conversation's user messages since the turn began. `given`
 * holds, by message id, what the conductor said of those it handed in; a
 * request another plugin relayed in older history grants nothing.
 */
export function dshTurn(ctx, agent, given) {
  const { agents } = ctx
  if (agents.get(agent.id) !== agent || agent.status !== 'running' || agents.currentInitiator() !== agent) throw new EngineError('no-turn', NO_TURN)
  const events = agent.session.snapshotEvents()
  const start = events.findLastIndex(event => event.type === 'turn/start')
  if (start < 0 || events.findLastIndex(event => event.type === 'turn/end') > start) throw new EngineError('no-turn', NO_TURN)
  const nothing = { userTask: false, todo: false }
  const messages = events.slice(start + 1).filter(event => event.type === 'user/message' && userMessageKind(event.data) === 'user').map(event => event.data)
  return { id: `${agent.id}:${events[start].seq}`, inputs: messages.flatMap(message => (isPartnerInput(message.source) && given.get(message.id)) || [{ text: messageText(message), grants: nothing }]) }
}

function realDirectory(path) {
  try {
    const real = realpathSync.native(path)
    return statSync(real).isDirectory() ? real : null
  } catch { return null /* Missing, or unreadable: it cannot be written in either. */ }
}

class DshEngineHandle {
  constructor(engine, spec, nativeId) {
    this.engine = engine
    this.spec = spec
    this.id = nativeId
    this.agentHandle = null
    this.pending = new Map()
    this.disposers = []
    this.context = { model: spec.route.model ?? null }
    this.turnFault = null
    this.skillControl = null
    // The Agent's tool registry and what this handle mounted on it (mountTools).
    this.agentTools = null
    this.mountedTools = new Map()
    // The sandbox policy, the DSH session, and the folders granted to it (grantFolders): folder → the call that takes it back.
    this.sandbox = null
    this.folders = new Map()
    this.closed = false
    this.closing = null
    this.primed = null
    // Inputs handed to the running turn that no step has taken yet, by client id.
    this.unread = new Set()
    // Whose words the running turn's inputs are, by client id (EngineTurn.inputs).
    this.given = new Map()
    // Whether DSH waits to try a request again that the provider's rate limit refused.
    this.limited = false
    this.interrupting = false
    // Whether the turn plans (EngineRoute.plan), whatever the user switches while it runs, and the switch of plan mode
    // that a turn waits for: `{ done, stopped }`.
    this.planning = false
    this.switching = null
  }

  get agent() { return this.agentHandle.agent }
  get running() { return this.switching !== null || this.agentHandle?.agent.status === 'running' }

  emit(event) {
    if (!this.closed) this.spec.onEvent(event)
  }

  // Unpublished composition: everything exists before the Agent is announced.
  async compose(agentCtx, agent, presetId) {
    const { agentPresets } = this.engine.ctx
    await agentPresets.mount(agentCtx, presetId)
    await this.engine.mountClock(agentCtx, presetId)
    // A task is the user's own work, as a DSH session of the work mode is: no
    // identity, memory, partner tools or skills beyond the user's profile, and
    // the workspace instruction files stay (partners-plan §4.3). Everything below is the same for both.
    if (this.spec.partnerId) this.composePartner(agentCtx)
    else this.composeUser(agentCtx)
    this.composeProject(agentCtx)
    if (!this.spec.chatOnly) this.offerPreviews(agentCtx, agent)
    const policy = agentCtx.get('sandboxPolicy')
    // DSH before 0.2 has no such grant: there the session asks before it writes in those folders.
    if (policy?.registerWritableRoot) this.sandbox = { policy, session: agent.session }
    this.grantFolders()
    // The model of every step is the partner's current choice: a model picked
    // after the session was composed answers the next step. DSH lines with a
    // recorded selection (`agent.model`, Desktop 0.2) fix it before the step
    // is prepared and refuse a request that proposes another (KB-252), so it
    // is recorded there (syncModel); older lines take it per request.
    if (!agent.model?.select) {
      agentCtx.on('agent/request', async (_payload, next) => {
        const config = await next()
        const { provider, model, reasoningEffort } = this.spec.currentRoute()
        if (!provider || !model) return config
        const { reasoningEffort: _inherited, ...rest } = config
        return { ...rest, provider, model, ...(reasoningEffort ? { reasoningEffort } : {}) }
      })
    }
    // Prepended so this partner's interactions reach the partner interface
    // before any DSH window answerer sees them.
    agentCtx.on('approval/request', request => this.ask({ kind: 'approval', toolName: request.toolName, reason: request.reason, toolUseId: request.callId }, request.signal)
      .then(answer => (answer.decision === 'allow' ? 'allowed-once' : 'rejected'), () => 'cancelled'), { prepend: true })
    agentCtx.on('user-questions/request', async request => {
      const review = request.questions.find(question => question.intent?.kind === 'plan-review')
      if (review) {
        this.emit({ type: 'message', clientId: `${this.id}:plan:${review.intent.callId}`, role: 'plan', content: { text: review.detail }, ...(this.context.model ? { model: this.context.model } : {}) })
        throw dismissedReview()
      }
      const answer = await this.ask({ kind: 'question', questions: request.questions.map(toPartnerQuestion) }, request.signal)
      return { answers: answer.answers }
    }, { prepend: true })
    if (agent.id !== this.id) throw new EngineError('engine-mismatch', 'DeepSeek Harness 返回了不同的会话 ID')
  }

  // What makes the session a partner's: its identity, memory and rules, its
  // own tools and skills, and only its own memory (global and project memory
  // are dropped from every step, whichever preset is mounted). In a project
  // task the instruction files are how the project is worked on, and stay.
  composePartner(agentCtx) {
    const prompts = agentCtx.systemPrompt
    const personaOrder = prompts.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX')
    prompts.section({ name: PERSONA_PREFIX_SECTION, order: personaOrder, text: () => this.spec.prompt().persona })
    prompts.section({ name: MEMORY_SECTION, order: personaOrder + 1, text: () => this.spec.prompt().memory })
    prompts.section({ name: MAIN_RULES_SECTION, order: MAIN_RULES_ORDER, text: () => this.spec.prompt().mainRules })
    this.agentTools = agentCtx.tools
    this.mountTools()
    this.composeSkills(agentCtx)
    if (this.spec.chatOnly) this.keepOwnTools(agentCtx)
    else this.leaveOutSchedules(agentCtx)
    if (this.spec.projectId) return
    agentCtx.on('agent/pre-step', async (_payload, next) => {
      const decision = await next()
      if (decision.kind !== 'enter') return decision
      return { ...decision, messages: decision.messages.filter(message => !isGlobalMemory(message)) }
    }, { prepend: true })
  }

  // A session that only talks has the partner's tools and no other, and reads only what the partner says of itself: DSH's
  // own sections explain tools it does not have. DSH before 0.2 registers `subagent` in the session's own scope once the
  // Agent is announced, where a restriction does not reach; there the assembly carries the tools, and drops it. Later
  // lines leave the tools out of the assembly (scripts/check-shipped-engine.mjs runs on the one the app ships).
  keepOwnTools(agentCtx) {
    agentCtx.tools.restrict({ allow: [] })
    agentCtx.tools.guard(exec => (this.mountedTools.has(exec.name) ? undefined : '这个对话里没有这个工具'))
    const own = new Set([PERSONA_PREFIX_SECTION, MEMORY_SECTION, MAIN_RULES_SECTION])
    agentCtx.on('system-prompt/assemble', async (_assembly, _context, next) => {
      const { sections, tools, ...assembly } = await next()
      return {
        ...assembly,
        sections: sections.filter(section => own.has(section.name)),
        ...(tools ? { tools: tools.filter(tool => this.mountedTools.has(tool.name)) } : {}),
      }
    }, { prepend: true })
  }

  // Vora keeps the scheduled tasks of a partner itself (partners/core/schedules), the same on every engine. DSH's own would
  // be a second list with no leave asked for. They come with the work mode: in a scope above the session's, where a
  // restriction reaches, or, in DSH before 0.2, in the session's own, where only the assembly can drop them.
  leaveOutSchedules(agentCtx) {
    for (const name of DSH_SCHEDULE_TOOLS) {
      try { agentCtx.tools.restrict({ deny: [name] }) } catch { /* This line or work mode has no such tool above the session. */ }
    }
    agentCtx.tools.guard(exec => (DSH_SCHEDULE_TOOLS.has(exec.name) ? '定时任务用 scheduled_task_create 和 scheduled_task_change' : undefined))
    agentCtx.on('system-prompt/assemble', async (_assembly, _context, next) => {
      const { sections, tools, ...assembly } = await next()
      return { ...assembly, sections: sections.filter(section => section.name !== DSH_SCHEDULE_SECTION), ...(tools ? { tools: tools.filter(tool => !DSH_SCHEDULE_TOOLS.has(tool.name)) } : {}) }
    }, { prepend: true })
  }

  // What a task of no partner's is told of the user.
  composeUser(agentCtx) {
    const prompts = agentCtx.get('systemPrompt') ?? agentCtx.systemPrompt
    prompts?.section({ name: MEMORY_SECTION, order: prompts.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX') + 1, text: () => this.spec.prompt().memory || '' })
  }

  composeProject(agentCtx) {
    const prompts = agentCtx.get('systemPrompt') ?? agentCtx.systemPrompt
    if (prompts) {
      const baseOrder = prompts.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX')
      prompts.section({ name: PROJECT_FOLDERS_SECTION, order: baseOrder + 2, text: () => this.spec.prompt().project || '' })
    }
  }

  // The question tool of the work mode, whose options may carry an example. It is the same definition in the session's own
  // scope, where it stands before the one above; DSH before 0.2 registers its tools here itself, and asks without examples.
  offerPreviews(agentCtx, agent) {
    const tools = agentCtx.get('tools')
    const ask = tools?.get(ASK_TOOL, agent)
    if (!ask) return
    const parameters = structuredClone(ask.parameters)
    parameters.properties.questions.items.properties.options.items.properties.preview = PREVIEW
    try { tools.register({ ...ask, parameters }) } catch { /* This line has it in the session's own scope. */ }
  }

  // The folders the session may write in beyond its working directory, as the
  // spec gives them now. DSH fails every sandboxed operation while one granted
  // folder is missing or reached through a link, so each is granted by its real
  // path and only while it is there; checked again before every turn.
  grantFolders() {
    if (!this.sandbox || this.closed) return
    const wanted = new Set(this.spec.writableRoots().map(realDirectory).filter(Boolean))
    for (const [folder, dispose] of this.folders) {
      if (wanted.has(folder)) continue
      this.folders.delete(folder)
      dispose()
    }
    for (const folder of wanted) if (!this.folders.has(folder)) this.folders.set(folder, this.sandbox.policy.registerWritableRoot(this.sandbox.session, folder))
  }

  // The partner's skills enter this Agent's own skill layer, which outranks
  // the shared one: the session's enabled skills (its own, and those of
  // the Apps it has on) are listed, and every shared skill
  // it switched off is shadowed by an entry neither the model nor the user can
  // invoke, so the catalog and the skill tool both leave it out.
  composeSkills(agentCtx) {
    const skills = agentCtx.get('skills')
    if (!skills) return
    const candidate = (name, description, invocation, extra = {}) => ({ name, description, invocation, source: 'custom', provider: SKILL_PROVIDER, rank: 0, locator: name, ...extra })
    skills.registerProvider(control => {
      this.skillControl = control
      return {
        name: SKILL_PROVIDER,
        list: async () => {
          const { enabled, disabled } = this.spec.skills()
          const enabledNames = new Set(enabled.map(skill => skill.name))
          return [
            ...enabled.map(skill => candidate(skill.name, skill.description, INVOCABLE, { path: skill.path, resourceBase: { kind: 'directory', path: dirname(skill.path) } })),
            ...disabled.filter(name => !enabledNames.has(name)).map(name => candidate(name, '已为这位伙伴关闭', SWITCHED_OFF)),
          ]
        },
        get: async found => {
          const skill = this.spec.skills().enabled.find(row => row.name === found.name)
          if (!skill) return undefined
          return { name: skill.name, description: skill.description, invocation: INVOCABLE, source: 'custom', provider: SKILL_PROVIDER, content: skill.content, path: skill.path, resourceBase: { kind: 'directory', path: dirname(skill.path) } }
        },
      }
    })
  }

  refresh() {
    this.skillControl?.invalidate()
    if (this.agentTools && !this.closed) this.mountTools()
    this.grantFolders()
  }

  routeChanged() {
    this.syncModel()
    if (this.running && this.planning) return false
    this.syncPermission()
    return true
  }

  // The session's sandbox and approval follow the route's permission mode,
  // whatever preset DSH pinned when the session was created: set before every
  // turn and when the mode changes, through DSH's own preset switch, which
  // records nothing when the preset is already the session's. A turn that
  // plans asks, in a sandbox that writes nothing; no preset is that one, and
  // the next one set puts the sandbox back.
  syncPermission() {
    const agent = this.agentHandle?.agent
    if (!agent || this.closed) return
    if (this.planning && this.sandbox?.policy.overrideOf?.(agent.session) === PLAN_SANDBOX) return
    const presets = this.engine.permissionPresets()
    const preset = presets.get(this.planning ? PERMISSION_ASK : permissionOf(this.spec.currentRoute(), [...presets.keys()]))
    if (!preset) return
    this.engine.ctx.get('permissionPresets').set(agent.session, preset)
    if (this.planning) agent.session.append('sandbox/mode', { mode: PLAN_SANDBOX })
  }

  // DSH's own /plan, run between turns like /compact. A session that never planned is not asked.
  async switchPlan(on) {
    const execution = await this.engine.ctx.commands.execute(this.agent, on ? '/plan' : '/plan off', [], new AbortController().signal)
    if (!execution?.result) throw new EngineError('plan-unavailable', '这种工作方式没有计划模式')
    if (execution.result.kind !== 'success') throw new EngineError('plan-failed', execution.result.text || '计划模式没有切换成功')
  }

  get planActive() { return this.engine.ctx.sessionProjections.stateOf(this.agent.session, 'plan')?.active ?? false }

  // Records the partner's current model as this Agent's selection, which the
  // next step takes; a resumed session would otherwise keep the model it last
  // used. An unset effort is recorded unset, so the model's default applies,
  // as the composer shows it. Lines without recorded selections route per
  // request instead (compose).
  syncModel() {
    const agent = this.agentHandle?.agent
    if (!agent?.model?.select || this.closed) return
    const { provider, model, reasoningEffort } = this.spec.currentRoute()
    if (provider && model) agent.model.select({ provider, model, ...(reasoningEffort ? { reasoningEffort } : {}) })
  }

  // The session's tools as the spec gives them now. A tool that stays keeps its
  // registration: DSH refuses a call of the running step to any other one.
  mountTools() {
    const tools = this.spec.tools()
    const names = new Set(tools.map(tool => tool.name))
    for (const [name, dispose] of this.mountedTools) if (!names.has(name)) {
      this.mountedTools.delete(name)
      dispose()
    }
    for (const tool of tools) if (!this.mountedTools.has(tool.name)) this.mountedTools.set(tool.name, this.agentTools.register(this.dshTool(tool)))
  }

  dshTool(tool) {
    const execute = async (args, exec) => {
      try { return await tool.execute(args, { signal: exec.signal, callId: exec.callId, turn: () => this.turnOf(exec) }) } catch (error) { throw modelFacingError(error) }
    }
    const { name, description, parameters } = tool
    // DSH's own reading of an MCP result keeps its pictures for models that see them.
    if (tool.mcp) return this.engine.mcpTool(this.engine.ctx, { name, rawName: name, description, inputSchema: parameters, call: execute })
    return { name, description, parameters, output: { schema: tool.output, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] }, execute }
  }

  // What the Agent sees beside the session's own tools: its work mode's and DSH's.
  async nativeTools() {
    const own = new Set((this.spec.tools?.() ?? []).map(tool => tool.name))
    return this.engine.ctx.tools.schemas(this.agent).filter(schema => !own.has(schema.name)).map(schema => ({ name: schema.name, description: schema.description ?? '' }))
  }

  // The running turn a tool call belongs to, when it comes from this session's own Agent.
  turnOf(exec) {
    const agent = this.agentHandle?.agent
    if (!agent || exec.agent !== agent) throw new EngineError('no-turn', NO_TURN)
    return dshTurn(this.engine.ctx, agent, this.given)
  }

  // The abort signal of a DSH approval or question request is optional, and
  // without one DSH waits for the answer even after the turn is cancelled
  // (KB-208). So the handle ends its own interactions on interrupt and close;
  // the signal, when there is one, only ends them sooner. The request settles
  // before anyone hears of it, so a failing subscriber cannot leave it pending.
  ask(interaction, signal) {
    if (this.closed) return Promise.reject(new EngineError('interaction-cancelled', 'DeepSeek Harness 会话已关闭'))
    if (signal?.aborted) return Promise.reject(signal.reason)
    const id = randomUUID()
    return new Promise((resolve, reject) => {
      const settle = (outcome, answer) => {
        this.pending.delete(id)
        signal?.removeEventListener('abort', cancel)
        this.emit({ type: 'interaction-settled', id, kind: interaction.kind, outcome, ...(answer ? { answer } : {}) })
      }
      const cancel = () => {
        reject(signal?.aborted ? signal.reason : new EngineError('interaction-cancelled', '这项确认已取消'))
        settle('cancelled')
      }
      signal?.addEventListener('abort', cancel, { once: true })
      this.pending.set(id, {
        answer: answer => {
          resolve(answer)
          settle(interaction.kind === 'approval' ? (answer.decision === 'allow' ? 'allowed' : 'rejected') : 'answered', interaction.kind === 'question' ? answer : undefined)
        },
        cancel,
      })
      this.emit({ type: 'interaction', interaction: { id, ...interaction } })
    })
  }

  // Each pending interaction is cancelled even when another one fails to.
  cancelInteractions() {
    const failures = []
    for (const pending of [...this.pending.values()]) {
      try { pending.cancel() } catch (error) { failures.push(error) }
    }
    return failures
  }

  listen() {
    const { ctx } = this.engine
    const nativeId = this.id
    this.disposers.push(
      ctx.on('session/event', (session, event) => { if (session.id === nativeId) this.translate(event) }),
      ctx.on('agent/assistant-stream', ({ agent, frame }) => {
        if (agent.id !== nativeId || frame.type !== 'chunk') return
        const { chunk } = frame
        this.gotThrough()
        if (chunk.type === 'text-delta') this.emit({ type: 'delta', block: 'text', text: chunk.text })
        if (chunk.type === 'reasoning-delta') this.emit({ type: 'delta', block: 'reasoning', text: chunk.text })
      }),
      ctx.on('agent/status', ({ agent, status }) => {
        if (agent.id !== nativeId) return
        if (status !== 'running') this.withdrawUnread()
        this.emit({ type: 'status', running: status === 'running' })
      }),
    )
  }

  translate(event) {
    // The conductor writes the user's own input when it delivers it; what
    // other plugins hand this Agent directly (assistantMain.resolveExisting)
    // comes from here, mapped like any DSH Session (session-events.js).
    if (event.type === 'user/message' && isPartnerInput(event.data.source)) {
      if (this.unread.delete(event.data.id)) this.emit({ type: 'steered', clientId: event.data.id })
      return
    }
    for (const row of eventRows(event, this.id, this.context)) {
      const { attachments, messageId: _messageId, ...message } = row
      if (row.role === 'tool_result' && attachments) message.content.images = attachments.map(ref => ({ path: this.engine.ctx.attachments.imageHostPath(ref) }))
      this.emit({ type: 'message', ...message })
    }
    switch (event.type) {
      case 'turn/start':
        this.turnFault = null
        return
      case 'llm/retry': {
        const { delayMs, failure } = event.data
        if (failure.code !== 'RATE_LIMIT' && failure.status !== 429) return
        this.limited = true
        this.emit({ type: 'limited', retryAfterMs: Math.max(delayMs, failure.providerRetryAfterMs ?? 0) })
        return
      }
      case 'assistant/message': {
        this.gotThrough()
        const { usage } = event.data
        if (!usage) return
        const { used } = dshCount(usage)
        if (!used) return
        const window = this.agent.session.requestContext()?.contextWindow ?? null
        if (window) this.contextUse = { used, window }
        this.emit({ type: 'usage', window, ...dshCount(usage) })
        return
      }
      case 'compaction/start':
        this.emit({ type: 'compacting', running: true })
        return
      case 'compaction/end':
        this.emit({ type: 'compacting', running: false })
        if (event.data.error) this.turnFault = 'compaction-failed'
        return
      case 'turn/end': {
        this.limited = false
        const reason = event.data.reason
        if (reason.kind === 'error') {
          const error = { code: reason.error?.code ?? 'unknown', message: reason.error?.message ?? '', ...(reason.error?.providerRetryAfterMs ? { retryAfterMs: reason.error.providerRetryAfterMs } : {}) }
          const fault = error.code === CONTEXT_WINDOW_EXCEEDED ? 'context-overflow' : this.turnFault
          this.emit({ type: 'turn-end', outcome: 'error', error, ...(fault ? { fault } : {}) })
        } else {
          this.emit({ type: 'turn-end', outcome: { aborted: 'interrupted', blocked: 'rejected' }[reason.kind] ?? 'completed' })
        }
        this.turnFault = null
        return
      }
      default:
    }
  }

  gotThrough() {
    if (!this.limited) return
    this.limited = false
    this.emit({ type: 'resumed' })
  }

  message(clientId, text, source, { images = [], files = [] } = {}) {
    return {
      id: clientId, role: 'user', source,
      content: [...(text ? [{ type: 'text', text }] : []), ...images.map(attachment => ({ type: 'image', attachment })), ...files.map(attachment => ({ type: 'file', attachment }))],
    }
  }

  // A user input has the shape DSH gives a browser prompt: its request id
  // and, when the client reported one, the device's zone, which the
  // time-context plugin reads the turn's zone from.
  userMessage(input, staged) {
    return this.message(input.clientId, input.text, { kind: 'user', rpcId: input.clientId, ...(input.timeZone ? { clientTimeZone: input.timeZone } : {}) }, staged)
  }

  // Images enter DSH through its attachment store, which validates and
  // normalizes them. This happens before the turn is handed over, so a refused
  // image leaves the input queued and nothing reaches the Agent.
  async stageImages(images) {
    const { attachments } = this.engine.ctx
    try {
      return await attachments.saveImages(images.map(image => ({ data: new Uint8Array(Buffer.from(image.data, 'base64')), mediaType: image.mediaType, ...(image.name ? { name: image.name } : {}) })))
    } catch (error) {
      if (attachments.isAttachmentError(error)) throw new EngineError('invalid-image', `图片无法发送：${error.message}`, { cause: error })
      throw error
    }
  }

  // Other files are stored byte for byte; DSH gives the model a path its tools can read them at.
  async stageFiles(files) {
    const { attachments } = this.engine.ctx
    const staged = []
    try {
      for (const file of files) staged.push(await attachments.saveFile({ data: new Uint8Array(file.data), ...(file.name ? { name: file.name } : {}) }))
    } catch (error) {
      if (attachments.isAttachmentError(error)) throw new EngineError('invalid-file', `文件无法发送：${error.message}`, { cause: error })
      throw error
    }
    return staged
  }

  send(input) {
    if (this.running) throw new EngineError('engine-busy', 'DeepSeek Harness 会话正在运行')
    const { plan } = this.spec.currentRoute()
    this.planning = Boolean(plan)
    if (plan === undefined || plan === this.planActive) {
      this.startTurn(input)
      return
    }
    const switching = { stopped: false }
    this.switching = switching
    this.emit({ type: 'status', running: true })
    // Ends the wait; whatever the turn then is, it ends with a `turn-end`.
    const end = (outcome, error) => {
      this.switching = null
      this.emit({ type: 'turn-end', outcome, ...(error ? { error } : {}) })
      this.emit({ type: 'status', running: false })
    }
    const failed = error => end('error', { code: error?.code ?? 'plan-failed', message: error?.message ?? String(error) })
    switching.done = this.switchPlan(plan).then(() => {
      if (this.closed || switching.stopped) {
        end('interrupted')
        return
      }
      this.switching = null
      try { this.startTurn(input) } catch (error) { failed(error) }
    }, failed)
  }

  startTurn(input) {
    this.given = new Map([[input.clientId, inputsOf(input)]])
    this.syncModel()
    this.syncPermission()
    this.grantFolders()
    this.agent.followup(this.userMessage(input, input.staged))
  }

  // Injected context waits in the Agent until a follow-up or steer wakes it,
  // whoever sends that, and reaches the model in the same step (KB-223).
  prime(context) {
    if (this.primed === context) return
    this.agent.inject(this.message(randomUUID(), context, { kind: HANDOFF_SOURCE, form: 'instructions' }))
    this.primed = context
  }

  // DSH takes a steered message at the next step of the turn and records it
  // as the user's message there. A turn being stopped has no next step, and a
  // message sent to it would open a turn of its own.
  async steer(input) {
    await this.switching?.done
    if (!this.running || this.interrupting) throw new EngineError('steer-refused', '这一轮已经结束')
    this.syncModel()
    this.syncPermission()
    this.grantFolders()
    this.unread.add(input.clientId)
    this.given.set(input.clientId, inputsOf(input))
    try { this.agent.steer(this.userMessage(input, input.staged)) } catch (error) {
      this.unread.delete(input.clientId)
      throw error
    }
  }

  // A turn that failed leaves its unread messages in the Agent's inbox, where
  // the next turn would take them; the conductor has them queued. Done once
  // the Agent is idle: the Session refuses a write while it reports the turn's end.
  withdrawUnread() {
    this.interrupting = false
    if (this.closed) return
    for (const id of this.unread) this.agent.inbox.remove(id)
    this.unread.clear()
  }

  // DSH's own /compact on this session, the command every work mode composes
  // (the compaction service itself lives in the Agent's scope, out of a
  // plugin's reach): the model summarizes the older history in place and the
  // native session stays. It runs only while the Agent is idle; a stop cancels it.
  async compact() {
    this.syncModel()
    const execution = await this.engine.ctx.commands.execute(this.agent, '/compact', [], new AbortController().signal)
    const result = execution?.result
    if (!result) throw new EngineError('compaction-unavailable', '这种工作方式没有上下文压缩')
    if (result.kind !== 'success') {
      const [code, message] = COMPACTION_FAILURES.find(([, , text]) => text === result.text) ?? ['failed', result.text || '上下文压缩没有完成']
      throw new EngineError(`compaction-${code}`, message)
    }
    return { compacted: result.sourceEventSeq !== undefined }
  }

  interrupt() {
    if (this.switching) {
      this.switching.stopped = true
      return
    }
    this.interrupting = this.running
    this.agent.cancel({ kind: 'user' })
    raiseFailures(this.cancelInteractions(), 'DeepSeek Harness 会话停止时取消待答项出错')
  }

  respond(interactionId, answer) {
    const pending = this.pending.get(interactionId)
    if (!pending) throw new EngineError('not-found', '这项确认已经结束')
    pending.answer(answer)
  }

  async whenIdle() {
    await this.switching?.done
    await this.agent.whenIdle()
  }

  close() {
    this.closing ??= this.teardown()
    return this.closing
  }

  // Pending interactions go first: a requester without a signal holds its
  // turn open until answered, and disposing the Agent waits for that turn.
  async teardown() {
    const failures = this.cancelInteractions()
    this.closed = true
    this.engine.unbind(this)
    for (const dispose of this.disposers.splice(0)) {
      try { dispose() } catch (error) { failures.push(error) }
    }
    try { await this.agentHandle?.dispose() } catch (error) { failures.push(error) }
    raiseFailures(failures, 'DeepSeek Harness 会话关闭时出错')
  }
}

export class DshEngine {
  id = DSH_ENGINE_ID
  capabilities = Object.freeze({ steer: true, imageInput: true, nativeCompaction: true, nativeSubagents: true, mcp: true, plan: true })
  // What Vora's Apps run on before a model is chosen; quick replies take the listing's `small` instead (catalog).
  auxiliaryDefault = Object.freeze({ provider: 'deepseek-official', model: 'deepseek-flash' })

  /**
   * @param {object} ctx
   * @param {{ mcpTool?: Function }} [options] `mcpTool` is DSH's `createMcpToolDefinition`; needed once a session has a connector's tool.
   */
  // `runs` says whether DSH runs a provider's models: the user may have given its key to another engine.
  constructor(ctx, { mcpTool, runs = () => true } = {}) {
    this.ctx = ctx
    this.runs = runs
    this.mcpTool = mcpTool
    // Native session ID → its live handle, entered before DSH creates or
    // resumes the Agent, so the Agent is known as a partner's from its first event.
    this.handles = new Map()
    this.clockPlugin = null
  }

  bind(handle) {
    this.handles.set(handle.id, handle)
    handle.listen()
  }

  unbind(handle) {
    if (this.handles.get(handle.id) === handle) this.handles.delete(handle.id)
  }

  // DSH's time-context plugin, imported the way a preset row is: by package
  // name from the Host's own install, so it is the Host's version. A Host
  // whose loader cannot provide it fails the same way, and a failed import
  // is tried again by the next session that composes.
  clock() {
    this.clockPlugin ??= (async () => this.ctx.loader.unwrapExports(await this.ctx.loader.import(TIME_CONTEXT_PLUGIN)))().catch(error => {
      this.clockPlugin = null
      throw new EngineError('clock-unavailable', `DeepSeek Harness 的时间上下文插件不可用，伙伴会话无法组装：${error?.message ?? error}`, { cause: error })
    })
    return this.clockPlugin
  }

  // The clock joins the Agent's own scope beside its work mode, unless the
  // work mode composes it already: one reading per step, not two.
  async mountClock(agentCtx, presetId) {
    const presets = await this.ctx.agentPresets.compositionInventory?.() ?? []
    const rows = presets.find(preset => preset.id === presetId)?.rows ?? []
    if (rows.some(row => row.moduleName === TIME_CONTEXT_PLUGIN && row.enabled === true)) return
    await agentCtx.plugin(await this.clock(), { refreshIntervalMs: 0 })
  }

  // The DSH Agent behind a live handle of this engine.
  agentOf(handle) {
    return this.handles.get(handle?.id) === handle && handle.agentHandle ? handle.agent : null
  }

  // Models grouped by provider, as DSH can route them now. A provider whose
  // listing fails is reported instead of hiding the others. One given to another
  // engine is listed there; a session already on it here goes on.
  async catalog() {
    const { llm, agentDefaultModel } = this.ctx
    const sources = []
    const failures = []
    for (const { id, name: registered } of llm.listProviders().filter(row => this.runs(row.id))) {
      const name = SOURCE_NAMES[id] ?? registered
      try {
        const models = await llm.listModels(id)
        sources.push({ id, name, models: models.map(model => ({ id: model.id, name: model.name, ...(model.description ? { description: model.description } : {}) })) })
      } catch (error) {
        failures.push({ id, name, message: error?.message ?? String(error) })
      }
    }
    const selection = agentDefaultModel.currentSelection()
    const usable = Boolean(selection?.provider && selection?.model && sources.find(source => source.id === selection.provider)?.models.some(model => model.id === selection.model))
    if (!usable) return { sources, fallback: null, failures }
    // The quick model is one the same provider lists: a DeepSeek account and an API key are two providers.
    const { provider, model } = selection
    const small = quickModel(sources.find(source => source.id === provider).models.map(({ id }) => ({ provider, id })), provider)
    return { sources, ...(small ? { small: { provider, model: small.id } } : {}), fallback: { provider, model }, failures }
  }

  async describeModel(route) {
    const info = await this.ctx.llm.resolveModelInfo(route.provider, route.model)
    const efforts = info.reasoning?.efforts ?? []
    return {
      efforts: efforts.map(effort => ({ id: effort.id, name: effort.name, ...(effort.description ? { description: effort.description } : {}) })),
      ...(info.reasoning?.defaultEffort ? { defaultEffort: info.reasoning.defaultEffort } : {}),
    }
  }

  llmLibrary() {
    // A library, not a plugin: its named exports are used, so the module is not unwrapped.
    this.llmModule ??= this.ctx.loader.import(LLM_LIBRARY).catch(error => {
      this.llmModule = null
      throw error
    })
    return this.llmModule
  }

  defaultModel() {
    const selection = this.ctx.agentDefaultModel?.currentSelection?.()
    return selection?.provider && selection?.model ? { provider: selection.provider, model: selection.model } : null
  }

  // DSH features that name no model read this selection, so it follows the model new tasks take (KB-339).
  async setDefaultModel({ provider, model }) {
    await this.ctx.agentDefaultModel.saveSelection({ provider, model })
  }

  // A model without a no-reasoning effort still reasons, and its reasoning
  // shares the output budget: the request then gets the model's own budget.
  async completeText({ route, system, prompt, maxTokens, temperature, signal }) {
    const options = this.agentOptions(route)
    const info = await this.ctx.llm.resolveModelInfo(options.provider, options.model, signal)
    const efforts = info.reasoning?.efforts?.map(effort => effort.id) ?? []
    const quiet = NO_REASONING_EFFORTS.find(id => efforts.includes(id))
    const reasoning = efforts.length > 0 && !quiet
    const { BlockAssembler, createUserMessage } = await this.llmLibrary()
    const call = await this.ctx.llm.prepareCall({
      provider: options.provider, model: options.model, ...(quiet ? { reasoningEffort: quiet } : {}),
      ...(temperature === undefined ? {} : { temperature }),
      maxTokens: reasoning ? Math.max(maxTokens, info.defaultMaxTokens ?? 0) : maxTokens,
    }, signal)
    const assembler = new BlockAssembler()
    const messages = [createUserMessage({ content: [{ type: 'text', text: prompt }] })]
    for await (const chunk of call.stream({ ...call.config, system, messages, signal })) assembler.push(chunk)
    const { finish } = assembler
    if (finish.kind === 'error' || finish.kind === 'aborted') {
      if (signal.aborted) throw signal.reason
      throw Object.assign(new EngineError('request-failed', finish.failure?.message || '模型请求没有完成'), { failure: finish.failure })
    }
    const text = assembler.blocks().filter(block => block.type === 'text').map(block => block.text).join('').trim()
    if (!text) throw new EngineError('empty-response', '模型没有返回内容')
    return text
  }

  // The DSH permission preset of each mode this host can run: `ask` is the
  // preset that writes in the workspace and asks, `full` the one with no
  // sandbox that never asks, `auto` DSH's Auto review while that integration
  // is live. A host without the preset service, or without an `ask` preset to
  // come back to, leaves every session as DSH made it.
  permissionPresets() {
    const service = this.ctx.get('permissionPresets')
    const found = new Map()
    for (const name of service?.names ?? []) {
      const spec = name === DSH_AUTO_PRESET ? null : service.resolve(name)
      const mode = !spec ? PERMISSION_AUTO
        : spec.sandbox === 'workspace-write' && spec.approval === 'ask' ? PERMISSION_ASK
          : spec.sandbox === 'danger-full-access' && spec.approval === 'never' ? PERMISSION_FULL : null
      if (mode && !found.has(mode)) found.set(mode, name)
    }
    return new Map([PERMISSION_ASK, PERMISSION_AUTO, PERMISSION_FULL].filter(mode => found.has(PERMISSION_ASK) && found.has(mode)).map(mode => [mode, found.get(mode)]))
  }

  async permissionModes() {
    return [...new Set([PERMISSION_ASK, ...this.permissionPresets().keys()])]
  }

  async workModes() {
    const presets = await this.ctx.agentPresets.list()
    return presets.filter(preset => !preset.broken && preset.id !== ASSISTANT_PRESET)
      .map(preset => ({ id: preset.id, name: preset.name ?? preset.id, ...(preset.description ? { description: preset.description } : {}) }))
  }

  // The skills a session of this work mode sees before any partner's own: the
  // host's global ones and those the preset's composition discovers (the Web
  // app leaves local skill discovery to presets), read without an Agent. The
  // registry scope of a preset is a lease on Desktop 0.2 (`acquireScope`,
  // released after the read) and a standing mount on Web 0.1.5 (`standingKeyFor`).
  async sharedSkills({ workingDir, route }) {
    const skills = this.ctx.get('skills')
    if (!skills) return []
    const presets = this.ctx.agentPresets
    const preset = route.preset ?? PARTNER_BASE_PRESET
    const read = async scope => (await skills.list({ cwd: workingDir, scope })).filter(skill => skill.invocation?.modelInvocable !== false)
      .map(skill => ({ name: skill.name, description: skill.description, userInvocable: skill.invocation?.userInvocable !== false, path: skill.path }))
    if (typeof presets.acquireScope !== 'function') return read(await presets.standingKeyFor(preset))
    const lease = await presets.acquireScope(preset)
    try { return await read(lease.key) } finally { await lease[Symbol.asyncDispose]() }
  }

  // A live session is ahead of its file; a closed one has the file alone.
  async sessionEvents(nativeId) {
    const live = this.ctx.agents.get(nativeId)
    if (live) return live.session.snapshotEvents()
    let handle
    try { handle = await this.ctx.get('sessionPersistence').open(nativeId, 'read') } catch (error) {
      if (isMissingSession(error)) return []
      throw error
    }
    try { return (await handle.read()).events } finally { await handle.close() }
  }

  async readContext(nativeId, { clientId }) {
    return dshContext(await this.sessionEvents(nativeId), clientId, { handoff: HANDOFF_SOURCE })
  }

  async readUsage(nativeId) { return dshUsage(await this.sessionEvents(nativeId)) }

  agentOptions(route) {
    if (route.provider && route.model) return { provider: route.provider, model: route.model, ...(route.reasoningEffort ? { reasoningEffort: route.reasoningEffort } : {}) }
    const { provider, model } = this.ctx.agentDefaultModel.currentSelection()
    return { provider, model }
  }

  async start(spec) {
    const preset = (await this.ctx.agentPresets.resolve(spec.route.preset ?? PARTNER_BASE_PRESET)).id
    const handle = new DshEngineHandle(this, spec, randomUUID())
    this.bind(handle)
    try {
      handle.agentHandle = await this.ctx.agents.create({
        sessionId: handle.id,
        meta: { cwd: spec.workingDir, agentPreset: preset },
        agentOptions: this.agentOptions(spec.route),
        setup: (agentCtx, agent) => handle.compose(agentCtx, agent, preset),
      })
      // A named session gets no generated title, so no extra model call.
      await this.ctx.sessionController.rename({ sessionId: handle.id, title: spec.title })
    } catch (error) {
      await handle.close()
      throw error
    }
    return handle
  }

  async resume(spec, nativeId) {
    if (this.ctx.agents.get(nativeId)) throw new EngineError('native-in-use', 'DeepSeek Harness 会话已被其他入口打开，伙伴无法接管')
    const handle = new DshEngineHandle(this, spec, nativeId)
    this.bind(handle)
    try {
      handle.agentHandle = await this.ctx.agents.resume({
        resumeSessionId: nativeId,
        agentOptions: this.agentOptions(spec.route),
        setup: (agentCtx, agent) => handle.compose(agentCtx, agent, this.ctx.sessionProjections.stateOf(agent.session, 'agentPreset') ?? spec.route.preset ?? PARTNER_BASE_PRESET),
      })
      // The session keeps the folder it began in. Where that folder moved with the user's data, the partner goes on in the same one.
      const workingDirectory = this.ctx.get('workingDirectory')
      if (workingDirectory && !existsSync(workingDirectory.get(handle.agent.session)) && existsSync(spec.workingDir)) await workingDirectory.set(handle.agent, spec.workingDir)
    } catch (error) {
      await handle.close()
      if (isMissingSession(error)) throw new EngineError('native-missing', 'DeepSeek Harness 会话已不存在', { cause: error })
      throw error
    }
    return handle
  }
}
