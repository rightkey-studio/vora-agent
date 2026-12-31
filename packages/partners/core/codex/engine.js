// The Codex engine: one partner session is one Codex app-server thread, on
// the one app-server process this engine shares between partners. Modified
// from Cindy's CodexAgent (Apache-2.0, Copyright 2026 XD Inc.; see NOTICE):
// ported from TypeScript to JavaScript; kept are the thread and turn driving
// (thread/start and thread/resume with developer instructions, turn/start,
// turn/steer, turn/interrupt), the manual approval policy with a workspace
// sandbox, the command, file-change and permission approvals and
// requestUserInput questions, refused secret questions, the exact
// missing-rollout check of a resume, the re-delivery of changed teammate
// instructions as a marked developer item, the per-thread `skills.config`
// with the partner's own skills and the shared ones it switched off, a
// leading `/name` as a skill input, the slash palette's skill filter, the
// release and cold resume that applies changed thread config, and the
// quarantine of turns a failed turn/start or turn/interrupt left running.
// Cindy's managed binary, remote and hosted devices, auto review,
// watchdogs, retry take-overs, sub-agents, skill projection into CODEX_HOME,
// Bot allowlists and rollout scanning are not ported (spec T-1). The
// partner's tools join each of its threads as an MCP server
// (partner-mcp.js). The auxiliary model's one reply follows Cindy's
// CodexAgent.oneShot. Files go to Codex as Cindy's referenced paths. The
// user's /compact runs Codex's own thread compaction (thread/compact/start):
// Cindy offers no manual compaction for Codex and leaves it to Codex's
// automatic one, which works here unchanged. Plan mode is Codex's own: a turn's
// collaboration mode, which the thread keeps until a turn names another; the
// plan comes as an item (translator.js). Models that ask without waiting
// (request_user_input_async) report the questions as an item too: the user
// answers them like any other, and Codex reads the answers as a message.

import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { EngineError } from '../engine/interface.js'
import { PERMISSION_ASK, PERMISSION_AUTO, PERMISSION_FULL, permissionOf } from '../engine/permissions.js'
import { PARTNER_MCP_SERVER, PartnerMcpBridge } from '../engine/partner-mcp.js'
import { createStdioTransport } from '../engine/stdio-transport.js'
import { askedBy } from '../engine/sub-agent-rows.js'
import { clockText, fitTurnImages, inputsOf, parseLeadingSlash, partnerInstructions, referencedFilesText, replacedInstructions, writeTurnFiles } from '../engine/turn-input.js'
import { silentLogger } from './app-server/client.js'
import { AppServerHost } from './app-server/host.js'
import { Method, Notification, ServerRequest } from './app-server/protocol.js'
import { codexContext, codexUsage } from './context.js'
import { CODEX_CLIENT_INFO, codexSignIn } from './discovery.js'
import { resolveCodexProxyEnv } from './proxy.js'
import { alongQuestions, alongReply, asksAlong, emptyUserInputResponse, normalizeRequestUserInputQuestions, responseFromPartnerAnswer, toPartnerQuestions } from './request-user-input.js'
import { CodexSubAgents } from './sub-agents.js'
import { CodexTranslator, classifyCodexError, isCodexRateLimit } from './translator.js'

export const CODEX_ENGINE_ID = 'codex'
const NO_TURN = '这项工具只能在伙伴正在进行的这一轮里用'
// What Codex itself gives a thread, as far as this engine can tell without
// starting the user's MCP servers; the last row stands for what the user
// configured in their own Codex, which partner threads load as well.
const CODEX_NATIVE_TOOLS = Object.freeze([
  { name: 'exec_command', description: '在这台电脑上执行命令，受沙箱和审批约束。' },
  { name: 'apply_patch', description: '修改文件。' },
  { name: 'view_image', description: '查看这台电脑上的图片。' },
  { name: 'image_generation', description: '生成图片，伙伴线程总是打开。' },
  { name: 'web_search', description: '网页搜索，按你的 Codex 设置。' },
  { name: '你的 Codex 配置', description: '你在 Codex 里配置的 MCP 服务、插件和技能，伙伴线程同样会加载。' },
])
const toolNames = tools => tools.map(tool => tool.name).sort().join('\n')

// The one source of Codex models: the user's own Codex sign-in.
export const CODEX_SOURCE = Object.freeze({ id: 'codex', name: 'ChatGPT' })

// What each permission mode is to Codex (Cindy's mapPermissionToCodex). `ask`,
// Cindy's default (spec T-7): Codex asks before stepping outside the sandbox,
// the user answers, and the sandbox lets it write in the working directory,
// the partner's `workspace/`. `auto` keeps that sandbox and hands the question
// to Codex's own reviewer, which asks the user only about what it will not
// pass. `full` lifts the sandbox and asks nothing.
export const CODEX_THREAD_POLICIES = Object.freeze({
  [PERMISSION_ASK]: Object.freeze({ approvalPolicy: 'on-request', approvalsReviewer: 'user', sandbox: 'workspace-write' }),
  [PERMISSION_AUTO]: Object.freeze({ approvalPolicy: 'on-request', approvalsReviewer: 'auto_review', sandbox: 'workspace-write' }),
  [PERMISSION_FULL]: Object.freeze({ approvalPolicy: 'never', sandbox: 'danger-full-access' }),
})
// A turn that plans asks before anything its sandbox stops, which is any change.
const PLAN_POLICY = Object.freeze({ approvalPolicy: 'on-request', approvalsReviewer: 'user', sandbox: 'read-only' })
const POLICY_KEYS = Object.freeze(['approvalPolicy', 'approvalsReviewer', 'sandbox'])
const samePolicy = (a, b) => POLICY_KEYS.every(key => (a?.[key] ?? null) === (b?.[key] ?? null))
const policyOf = params => Object.fromEntries(POLICY_KEYS.filter(key => params[key]).map(key => [key, params[key]]))
// A policy as one turn takes it. The sandbox of a turn carries none of the
// user's own `sandbox_workspace_write` settings, which a thread's does, so a
// turn names its policy only while its thread cannot be loaded again with it.
const SANDBOX_POLICIES = Object.freeze({ 'read-only': Object.freeze({ type: 'readOnly' }), 'workspace-write': Object.freeze({ type: 'workspaceWrite' }), 'danger-full-access': Object.freeze({ type: 'dangerFullAccess' }) })
const turnPolicy = ({ sandbox, ...policy }, writableRoots) => ({
  ...policy,
  sandboxPolicy: sandbox === 'workspace-write' && writableRoots.length > 0
    ? { type: 'workspaceWrite', writableRoots: [...writableRoots] }
    : SANDBOX_POLICIES[sandbox],
})
// A partner draws when asked, whatever the user's own Codex turns off for
// their own threads (`[features] image_generation = false` in config.toml);
// the image comes back as a tool result the chat shows (translator.js). Codex
// gives a model its tool for a list of steps only when asked (0.179 on).
export const CODEX_THREAD_FEATURES = Object.freeze({ 'features.image_generation': true, 'tools.update_plan': Object.freeze({ enabled: true }) })

// Request time limits: opening a thread, opening a turn, the small requests
// about a running thread, and the model and skill listings.
export const CODEX_TIMEOUTS = Object.freeze({ thread: 60_000, turn: 30_000, control: 10_000, catalog: 20_000 })

// What a partner thread leaves out of the user's own Codex setup unless the
// user keeps it (the Settings · Model engines switch, KB-251): hooks and plugins run the
// user's code, connectors and Codex's memories carry the user's other work,
// and each of the user's MCP servers is switched off by name (Cindy's guest
// thread config, device-hosted-guest.ts; Codex 0.169 takes every key). The
// user's global AGENTS.md cannot be left out of one thread.
export const CODEX_ISOLATED_THREAD_CONFIG = Object.freeze({
  'features.hooks': false,
  'features.apps': false,
  'features.plugins': false,
  'features.remote_plugin': false,
  'features.tool_suggest': false,
  'features.memories': false,
  'memories.use_memories': false,
  'memories.generate_memories': false,
})
// A thread that only talks (interface.js `chatOnly`) has none of what Codex
// brings to do things with, and cannot write or ask. Its patch tool has no
// switch and is refused by the sandbox.
export const CODEX_CHAT_CONFIG = Object.freeze({
  web_search: 'disabled',
  ...Object.fromEntries(['shell_tool', 'unified_exec', 'view_image', 'image_generation', 'goals', 'multi_agent', 'browser_use', 'computer_use', 'sleep_tool'].map(name => [`features.${name}`, false])),
})
// Codex's own instructions are for an agent that codes and reports as it goes; a thread that only talks follows its
// developer instructions alone.
const CHAT_BASE_INSTRUCTIONS = '你在和一位用户聊天。你是谁、怎样说话、能用哪些工具，都按开发者消息来。用用户的语言回答。'
const CHAT_POLICY = Object.freeze({ approvalPolicy: 'never', sandbox: 'read-only' })
// A config key segment as Codex reads it: bare when it can be, quoted otherwise.
const configSegment = name => (/^[A-Za-z0-9_-]+$/.test(name) ? name : `"${name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`)
// The families quick enough to talk with, the most reliable first; the list names the newest of each first. Which models
// an account has changes with its plan and over time, so none is named. With gpt-6.2-sol every one of 34 everyday
// messages went where it should (2026-12-23); gpt-6-luna was no faster and at times said it had stopped a task without
// doing so.
const SMALL_FAMILIES = Object.freeze([/-sol$/, /-mini$/, /-luna$/])
// The efforts with which a Codex model does not reason, the first one it has.
const QUIET_EFFORTS = Object.freeze(['none', 'minimal'])
// Cindy's auxiliary thread: nothing to approve, nothing to write, no native Goal loop.
export const CODEX_AUXILIARY_POLICY = Object.freeze({ approvalPolicy: 'never', sandbox: 'read-only', config: Object.freeze({ 'features.goals': false }) })
const MISSING_MESSAGE = 'ChatGPT 里已经找不到这段对话。伙伴会按聊天记录接上一段新对话，这条消息需要再发一次。'

// Nobody signed in to the Codex at `binaryPath`: no source, and how to sign in there.
export function codexSignedOut(binaryPath) {
  const signIn = codexSignIn(binaryPath)
  return { ...CODEX_SOURCE, code: 'signed-out', message: `ChatGPT 还没有登录。${signIn} 后再试`, action: `${signIn} 后再打开` }
}
const EXITED_MESSAGE = 'ChatGPT 进程意外退出，这一轮没有完成。再发一条消息会重新连上同一段对话。'

// A resumed thread keeps its earlier developer items, and native resume
// settings do not replace them; changed instructions are appended as an item
// that says it replaces what came before (Cindy's teammate runtime item).
export function instructionsItem(instructions) {
  return { type: 'message', role: 'developer', content: [{ type: 'input_text', text: replacedInstructions(instructions) }] }
}

// The user's words with the turn's files: Cindy folds the words into the text
// that names the files; a skill item stays in front of it.
function withFiles(words, files) {
  if (files.length === 0) return words
  const request = words.filter(item => item.type === 'text').map(item => item.text).join('\n')
  return [...words.filter(item => item.type !== 'text'), text(referencedFilesText(files, request, 'Codex'))]
}

const isMissingRollout = (error, threadId) => error?.code === -32600 && error.message === `codex app-server thread/resume error -32600: no rollout found for thread id ${threadId}`

// Codex lets one process write to a thread; the ChatGPT app keeps the one it shows until it quits.
const isThreadInUse = (error, threadId) => error?.code === -32600 && error.message === `codex app-server thread/resume error -32600: thread ${threadId} already has an active writer`

const text = value => ({ type: 'text', text: value, text_elements: [] })

const CANCELLED = Symbol('cancelled')
const TURN_OVER = '这一轮已经结束'

// ── skills (Cindy's slash palette and skill selection) ──────────────────────

// The palette shows installed user and repo skills and Codex's own
// skill-creator. Plugins report their internal skills as user skills; Codex
// still dispatches them, but they are no choice for the user.
function isPaletteVisibleSkill(skill) {
  if (!skill.enabled || skill.scope === 'admin') return false
  if (skill.scope === 'system') {
    const path = skill.path.replace(/\\/g, '/').replace(/\/$/, '')
    return skill.name.toLowerCase() === 'skill-creator' && /\/skills\/\.system\/skill-creator(?:\/skill\.md)?$/i.test(path)
  }
  return !/\/plugins\/cache\/[^/]+\/[^/]+\/[^/]+\/skills\//i.test(skill.path.replace(/\\/g, '/'))
}

// An installed skill hides Codex's own skill of the same name.
export function paletteVisibleSkills(skills) {
  const visible = skills.filter(isPaletteVisibleSkill)
  const installed = new Set(visible.filter(skill => skill.scope !== 'system').map(skill => skill.name.toLowerCase()))
  return visible.filter(skill => skill.scope !== 'system' || !installed.has(skill.name.toLowerCase()))
}

function skillDescription(skill) {
  return skill.interface?.shortDescription?.trim() || skill.shortDescription?.trim() || skill.description?.trim() || ''
}

// An installed skill of the name before Codex's own or an administrator's.
function selectInvocableSkill(skills, name) {
  const matching = skills.filter(skill => skill.enabled && skill.name.toLowerCase() === name.toLowerCase())
  return matching.find(skill => skill.scope !== 'system' && skill.scope !== 'admin') ?? matching[0]
}

const skillsOf = params => params.config?.['skills.config'] ?? null
const WRITABLE_ROOTS = 'sandbox_workspace_write.writable_roots'
const rootsOf = params => params.config?.[WRITABLE_ROOTS] ?? []
const sameConfig = (left, right) => JSON.stringify(left) === JSON.stringify(right)

// The Codex turn an event is about.
const isCompaction = (method, params) => method === Notification.ContextCompacted || (method === Notification.ItemCompleted && params?.item?.type === 'contextCompaction')
const startsCompaction = (method, params) => method === Notification.ItemStarted && params?.item?.type === 'contextCompaction'
const turnIdOf = (method, params) => method === Notification.TurnStarted || method === Notification.TurnCompleted ? params?.turn?.id : params?.turnId

// The model a thread runs on when none was chosen; the composer shows it as the session's model.
const defaultModel = models => models.find(model => model.isDefault) ?? models[0] ?? null

class CodexEngineHandle {
  constructor(engine, spec, threadId, { route = null, delivered, configured = '', skills = null, policy = null, roots = [], history }) {
    this.engine = engine
    this.spec = spec
    this.id = threadId
    // Where the thread reaches the partner's tools; closed with the session.
    this.route = route
    // The instructions the thread holds; null when it must be told them before its next turn.
    this.delivered = delivered
    // The instructions in the thread's settings (thread/start or thread/resume).
    // A compaction rebuilds the model's developer context from these, so
    // instructions added to the history since (deliverInstructions) are gone
    // after it and are added again before the next turn (KB-254).
    this.configured = configured
    // The `skills.config` the thread was loaded with, and whether the partner's skills changed since.
    this.skills = skills
    // The approval policy and sandbox the thread was loaded with.
    this.policy = policy
    // The folders beyond the working directory it was loaded with, which the sandbox lets it write in.
    this.roots = roots
    // Whether the session's skills or tools changed since the thread was loaded,
    // and whether the tools it serves differ from those the loaded thread listed.
    this.stale = false
    this.toolsChanged = false
    // Whether settings beyond skills and tools changed (the user's own Codex setup kept or left out).
    this.settingsOutdated = false
    // Whether Codex may keep a rollout of the thread: only such a thread can be resumed cold.
    this.history = history
    this.loaded = false
    this.unsubscribe = null
    this.turn = null
    // Codex turns that ended or were quarantined; whatever they still report is dropped.
    this.settledTurns = new Set()
    // While the running turn waits for its Codex id: events of turns not
    // known yet, by turn id, in arrival order; one of them may be its own.
    this.unclaimed = new Map()
    this.pending = new Map()
    this.context = null
    this.primed = null
    this.closed = false
    this.closing = null
    this.translator = new CodexTranslator({ threadId, emit: event => this.emit(event), model: () => this.spec.currentRoute().model ?? null })
    this.agents = new CodexSubAgents({
      subscribe: (id, subscriber) => this.host.subscribeThread(id, subscriber),
      emit: event => this.emit(event),
      admits: rootTurnId => Boolean(this.turn) && !this.turn.interruptRequested && (rootTurnId ? this.owns(rootTurnId) : Boolean(this.turn.id)),
      answer: (method, params, run) => this.answer(method, params, run),
      ended: run => {
        this.cancelInteractions(run)
        if (this.turn && !this.turn.interruptRequested) this.endReplied(this.turn)
      },
      interrupt: (id, turnId) => this.interruptNative(id, turnId),
    })
  }

  get host() { return this.engine.host }
  get timeouts() { return this.engine.timeouts }
  get running() { return this.turn !== null }

  emit(event) {
    if (!this.closed) this.spec.onEvent(event)
  }

  subscribe() {
    this.unsubscribe?.()
    this.unsubscribe = this.host.subscribeThread(this.id, {
      notify: (method, params) => this.notify(method, params),
      request: (method, params) => this.request(method, params),
      disconnected: () => this.disconnected(),
    })
  }

  // The thread is loaded on the running process with the session's current
  // skills and tools: resumed there when the process is a new one, and
  // released and resumed cold when they changed, since Codex keeps the config
  // and the MCP tools a loaded thread was opened with (Cindy). A thread without a rollout cannot
  // be resumed, so it keeps its skills until its first turn has been sent.
  async load() {
    // Plan mode has a policy of its own, and only a turn that opens takes it.
    if (this.policy && !samePolicy(await this.engine.policyFor(this.spec), this.policy)) this.stale = true
    if (!this.loaded) {
      await this.resume(await this.engine.threadParams(this.spec, { threadId: this.id, excludeTurns: true }, this.route))
      // The thread's earlier instructions may predate the partner's current ones.
      this.delivered = null
      return
    }
    if (!this.stale || !this.history) return
    const params = await this.engine.threadParams(this.spec, { threadId: this.id, excludeTurns: true }, this.route)
    if (this.toolsChanged || this.settingsOutdated || !sameConfig(skillsOf(params), this.skills) || !sameConfig(rootsOf(params), this.roots) || !samePolicy(policyOf(params), this.policy)) {
      await this.host.request(Method.ThreadUnsubscribe, { threadId: this.id }, { timeoutMs: this.timeouts.control })
      this.loaded = false
      await this.resume(params)
    }
    this.stale = false
    this.toolsChanged = false
    this.settingsOutdated = false
  }

  // Another permission mode means another policy for the thread, which a
  // loaded thread keeps: its settings are read again before its next turn,
  // and the running turn takes what it can of it now. The model and effort go
  // with every turn and need nothing here.
  routeChanged() {
    this.stale = true
    const { turn } = this
    if (!turn || turn.kind === 'compaction') return true
    // One change at a time, so the last one chosen is the one the turn keeps.
    turn.policyChange = turn.policyChange.then(() => this.changeTurnPolicy(turn))
    return turn.policyChange
  }

  // Whether the running turn works by the route's permission mode from here
  // on. Codex changes who answers a running turn's approvals, not its sandbox
  // or whether it asks; an approval already asked for, and what the model
  // request in progress brings, stay with whom they had (KB-308).
  async changeTurnPolicy(turn) {
    await Promise.race([turn.identified, turn.done])
    if (this.turn !== turn) return true
    // It keeps its plan mode, whose policy no permission mode changes.
    if (turn.plan) return false
    try {
      const policy = await this.engine.policyFor(this.spec, false)
      if (this.turn !== turn || samePolicy(policy, turn.policy)) return true
      if (policy.sandbox !== turn.policy.sandbox || policy.approvalPolicy !== turn.policy.approvalPolicy) return false
      // Unknown until Codex answers: a request that failed may still have been applied, so the next change is sent whatever it is.
      turn.policy = { ...turn.policy, approvalsReviewer: null }
      const { status } = await this.host.request(Method.TurnSettingsUpdate, { threadId: this.id, turnId: turn.id, approvalsReviewer: policy.approvalsReviewer }, { timeoutMs: this.timeouts.control })
      if (status !== 'applied') return false
      turn.policy = policy
      return true
    } catch (error) {
      this.engine.logger.warn('the running Codex turn kept its approvals reviewer', { turnId: turn.id, message: error?.message })
      return false
    }
  }

  // The thread's settings changed beyond skills and tools: it is loaded again before its next turn.
  settingsChanged() {
    this.stale = true
    this.settingsOutdated = true
  }

  async resume(params) {
    this.subscribe()
    try {
      await this.host.request(Method.ThreadResume, params, { timeoutMs: this.timeouts.thread })
    } catch (error) {
      this.unsubscribe?.()
      this.unsubscribe = null
      if (isMissingRollout(error, this.id)) throw new EngineError('native-missing', 'ChatGPT 对话已不存在', { cause: error })
      if (isThreadInUse(error, this.id)) throw new EngineError('thread-in-use', '这个对话仍在 ChatGPT 或 Codex 中使用，请先完全退出', { cause: error })
      throw error
    }
    this.loaded = true
    this.history = true
    this.configured = params.developerInstructions ?? ''
    this.skills = skillsOf(params)
    this.policy = policyOf(params)
    this.roots = rootsOf(params)
    this.stale = false
    this.toolsChanged = false
    this.settingsOutdated = false
  }

  async deliverInstructions() {
    const instructions = partnerInstructions(this.spec.prompt())
    if (instructions === this.delivered) return
    if (!instructions) {
      this.delivered = instructions
      return
    }
    await this.host.request(Method.ThreadInjectItems, { threadId: this.id, items: [instructionsItem(instructions)] }, { timeoutMs: this.timeouts.control })
    this.delivered = instructions
  }

  // A leading `/name` of a skill the session may use loads it (Cindy): the
  // partner's own skill first, then a shared one it has not switched off. The
  // rest of the line, or else the skill's default prompt, follows as text.
  // A name that is no such skill, or a listing that fails, sends the words as written.
  async userItems(words) {
    const literal = words ? [text(words)] : []
    const slash = parseLeadingSlash(words?.trim() ?? '')
    if (!slash) return literal
    const name = slash.name.toLowerCase()
    const { enabled, disabled } = this.spec.skills()
    let skill = enabled.find(row => row.name.toLowerCase() === name)
    if (!skill && !disabled.some(row => row.toLowerCase() === name)) {
      try {
        skill = selectInvocableSkill(await this.engine.listSkills(this.spec.workingDir), slash.name)
      } catch (error) {
        this.engine.logger.warn('leading slash not resolved as a Codex skill, sent as written', { name: slash.name, message: error?.message })
        return literal
      }
    }
    if (!skill) return literal
    const prompt = slash.rest.trim() || skill.interface?.defaultPrompt?.trim() || ''
    return [{ type: 'skill', name: skill.name, path: skill.path }, ...(prompt ? [text(prompt)] : [])]
  }

  // Images go in as data URLs, so nothing is written next to the partner's
  // files; a large still one is shrunk first where the host can (B-003).
  async stageImages(images) {
    const sent = await fitTurnImages(images, { shrinkImage: this.engine.shrinkImage, engineName: CODEX_SOURCE.name })
    return sent.map(image => ({ type: 'image', url: `data:${image.mediaType};base64,${image.data}` }))
  }

  // Codex reads the other files with its tools; the turn names each one (Cindy's referenced paths).
  stageFiles(files) {
    return writeTurnFiles(this.spec.filesDir, files)
  }

  newTurn(kind, input = null) {
    // `inputs` are the words the conductor handed in (EngineTurn.inputs): those that opened the turn and those steered in.
    // `unread` holds, by client id, the inputs handed to the turn that Codex has not recorded as read.
    // `replied` says the partner is done and the turn goes on for its sub-agents or for what it asked (completed).
    // `asked` holds the items that asked without waiting until Codex has their answers, `answers` those it does not have yet,
    // and `earlier` the Codex turns this one had before an answer opened another (goOn).
    // `plan` says whether it plans, whatever the user switches while it runs.
    // `policy` is the approval policy and sandbox the turn runs with, `policyChange` the last change asked of it.
    const turn = { id: null, kind, key: randomUUID(), inputs: input ? inputsOf(input) : [], limited: false, interruptRequested: false, steers: [], unread: new Map(), error: null, compacted: false, replied: false, asked: new Set(), answers: [], delivering: false, earlier: new Set(), plan: false, policy: null, policyChange: Promise.resolve() }
    turn.done = new Promise(resolve => { turn.settle = resolve })
    turn.identified = new Promise(resolve => { turn.identify = resolve })
    this.turn = turn
    return turn
  }

  send(input) {
    if (this.closed) throw new EngineError('engine-closed', 'ChatGPT 会话已关闭')
    if (this.turn) throw new EngineError('engine-busy', 'ChatGPT 会话正在运行')
    const turn = this.newTurn('turn', input)
    this.translator.begin()
    this.emit({ type: 'status', running: true })
    this.openTurn(turn, input).catch(error => {
      // The thread is gone from Codex (found when resuming it on a new
      // process): the conductor rebuilds the context from the timeline.
      if (error?.code === 'native-missing') this.endTurn(turn, 'error', { code: 'native-missing', message: MISSING_MESSAGE }, 'native-session-recovery')
      else this.endTurn(turn, 'error', { code: typeof error?.code === 'string' ? error.code : 'codex-turn-start-failed', message: error?.message ?? String(error) })
    })
  }

  // A stop asked for before Codex has the turn ends it here, so it is never sent.
  async openTurn(turn, input) {
    await this.load()
    if (this.stoppedBeforeStart(turn)) return
    await this.deliverInstructions()
    if (this.stoppedBeforeStart(turn)) return
    const words = await this.userItems(input.text)
    if (this.stoppedBeforeStart(turn)) return
    turn.plan = Boolean(this.spec.currentRoute().plan)
    const context = this.context
    const items = [...(context ? [text(context)] : []), text(clockText(input.timeZone)), ...withFiles(words, input.staged?.files ?? []), ...(input.staged?.images ?? [])]
    await this.startNative(turn, items, {
      clientId: input.clientId,
      // The handoff went with an accepted turn; priming it again is ignored.
      accepted: () => { if (this.context === context) this.context = null },
    })
  }

  // Has Codex start a turn with these items for the running one, with the model, mode and policy it has now.
  async startNative(turn, items, { clientId, accepted } = {}) {
    const switches = this.spec.currentRoute().plan !== undefined
    const route = await this.engine.runningRoute(this.spec.currentRoute())
    // A thread that never had a turn cannot be loaded again (load), so a mode or folder chosen since it opened goes with the turn.
    const policy = await this.engine.policyFor(this.spec, turn.plan)
    if (this.stoppedBeforeStart(turn)) return
    turn.policy = policy
    const roots = this.spec.writableRoots()
    // Codex may write a rollout from here on, even when no answer comes.
    this.history = true
    const named = !samePolicy(policy, this.policy) || !sameConfig(roots, this.roots)
    await this.host.request(Method.TurnStart, {
      threadId: this.id,
      ...(clientId ? { clientUserMessageId: clientId } : {}),
      input: items,
      ...route,
      ...(switches ? { collaborationMode: { mode: turn.plan ? 'plan' : 'default', settings: { model: route.model, reasoning_effort: route.effort ?? null, developer_instructions: null } } } : {}),
      ...(named ? turnPolicy(policy, roots) : {}),
    }, {
      timeoutMs: this.timeouts.turn,
      // What a sub-agent of the turn reports is told by the turn's id, and may be read together with this answer.
      onResult: response => {
        // Codex goes on with a policy a turn named; the thread is loaded again with its own before the next one.
        if (named) this.settingsChanged()
        accepted?.()
        this.started(turn, response.turn.id)
      },
    })
  }

  // Whether a turn on a thread nobody knows was started for the running one: a sub-agent's, ahead of its name.
  adopt(threadId, { rootTurnId }) {
    if (!rootTurnId || !this.owns(rootTurnId)) return false
    this.agents.hold(threadId, rootTurnId)
    return true
  }

  owns(turnId) {
    return this.turn?.id === turnId || Boolean(this.turn?.earlier.has(turnId))
  }

  stoppedBeforeStart(turn) {
    if (this.turn !== turn) return true
    if (!turn.interruptRequested) return false
    this.endTurn(turn, 'interrupted')
    return true
  }

  // The user's /compact, between turns (interface.js): Codex summarizes the
  // thread's older history in place, as a turn of its own that names itself
  // only by starting; it is stopped like a turn. A thread that never had a
  // turn has nothing to compact. A compaction Codex does not start in time
  // fails, and one that starts after that is an orphan.
  async compact() {
    if (this.closed) throw new EngineError('engine-closed', 'ChatGPT 会话已关闭')
    if (this.turn) throw new EngineError('compaction-busy', '伙伴正在回答或已在压缩，稍后再试')
    if (!this.history) return { compacted: false }
    const turn = this.newTurn('compaction')
    let deadline = null
    try {
      await this.load()
      if (this.stoppedBeforeStart(turn)) return this.compaction(turn)
      await this.host.request(Method.ThreadCompactStart, { threadId: this.id }, { timeoutMs: this.timeouts.control })
      if (this.turn === turn && !turn.id) {
        deadline = setTimeout(() => { if (!turn.id) this.endTurn(turn, 'error', { code: 'codex-compaction-not-started', message: 'ChatGPT 没有开始压缩' }) }, this.timeouts.turn)
        deadline.unref?.()
      }
    } catch (error) {
      this.endTurn(turn, 'error', { code: typeof error?.code === 'string' ? error.code : 'codex-compaction-failed', message: error?.message ?? String(error) })
    }
    try { return await this.compaction(turn) } finally { clearTimeout(deadline) }
  }

  async compaction(turn) {
    const { outcome, error } = await turn.done
    if (outcome === 'interrupted') throw new EngineError('compaction-cancelled', '已停止压缩')
    if (outcome === 'error') throw new EngineError(error.code, error.message)
    return { compacted: turn.compacted }
  }

  // turn/start answered with the turn's Codex id, the only proof of which
  // turn is this one: its early events are handled now, every other turn
  // that reported meanwhile is an orphan, and what waited on the id goes. A
  // turn that ended here meanwhile (closed) leaves Codex's turn an orphan too.
  started(turn, turnId) {
    if (this.turn !== turn) {
      this.quarantine(turnId, { stop: true })
      return
    }
    turn.id = turnId
    turn.identify()
    const early = this.unclaimed.get(turnId)?.events ?? []
    this.unclaimed.delete(turnId)
    this.quarantineUnclaimed()
    for (const event of early) event.deliver()
    if (this.turn !== turn) return
    if (turn.interruptRequested) {
      this.requestInterrupt(turn)
      return
    }
    for (const steer of turn.steers.splice(0)) this.deliverSteer(turn, steer.input).then(steer.resolve, steer.reject)
    void this.deliverAnswers(turn)
  }

  // Whom an event is for (Cindy's orphan-turn quarantine; a failed turn/start
  // or turn/interrupt does not mean Codex is not running the turn): the
  // running turn handles its own; a settled turn's are dropped; while the
  // running turn waits for its id, those of turns not known yet wait with it.
  // Any other turn is an orphan, running unseen on the user's quota: it is
  // settled and, unless it just completed, asked to stop. A compaction waits
  // for no answer with its id: the turn that starts while it waits is it.
  admit(turnId, { completes, starts = false }, deliver, refuse) {
    const turn = this.turn
    if (!turnId) return turn ? deliver() : refuse()
    if (turn?.id === turnId) return deliver()
    if (this.settledTurns.has(turnId)) return refuse()
    if (turn?.kind === 'compaction' && !turn.id && starts) {
      this.started(turn, turnId)
      return deliver()
    }
    if (turn && !turn.id) {
      const waiting = this.unclaimed.get(turnId) ?? { events: [], completed: false }
      waiting.events.push({ deliver, refuse })
      waiting.completed ||= completes
      this.unclaimed.set(turnId, waiting)
      return
    }
    this.quarantine(turnId, { stop: !completes })
    refuse()
  }

  quarantine(turnId, { stop }) {
    this.settledTurns.add(turnId)
    if (stop) this.interruptNative(this.id, turnId)
  }

  // Asks Codex to stop a turn that nothing here waits for.
  interruptNative(threadId, turnId) {
    this.host.request(Method.TurnInterrupt, { threadId, turnId }, { timeoutMs: this.timeouts.control })
      .catch(error => this.engine.logger.warn('orphan Codex turn not interrupted', { turnId, message: error?.message }))
  }

  quarantineUnclaimed() {
    const unclaimed = [...this.unclaimed]
    this.unclaimed.clear()
    for (const [turnId, waiting] of unclaimed) {
      this.quarantine(turnId, { stop: !waiting.completed })
      for (const event of waiting.events) event.refuse()
    }
  }

  prime(context) {
    if (this.primed === context) return
    this.primed = context
    this.context = context
  }

  // Joins the running turn once it has its id. Codex accepts an input for the
  // turn, then records it as a user message item before the model request that
  // carries it.
  async steer(input) {
    const turn = this.turn
    if (!turn || turn.interruptRequested || turn.replied) throw new EngineError('steer-refused', TURN_OVER)
    if (turn.kind === 'compaction') throw new EngineError('steer-refused', '正在压缩上下文')
    if (turn.id) return this.deliverSteer(turn, input)
    return new Promise((resolve, reject) => { turn.steers.push({ input, resolve, reject }) })
  }

  async nativeTools() {
    return CODEX_NATIVE_TOOLS
  }

  // The running turn a partner tool's call belongs to. Every input of a Codex
  // turn comes through the conductor, which says whose words it is.
  currentTurn() {
    const turn = this.turn
    if (this.closed || !turn || turn.kind !== 'turn') throw new EngineError('no-turn', NO_TURN)
    return { id: `${this.id}:${turn.key}`, inputs: [...turn.inputs] }
  }

  async deliverSteer(turn, input) {
    // Before the request: Codex may report the message read ahead of its answer.
    const handed = { inputs: inputsOf(input), accepted: false }
    turn.unread.set(input.clientId, handed)
    try {
      await this.host.request(Method.TurnSteer, {
        threadId: this.id, expectedTurnId: turn.id, clientUserMessageId: input.clientId,
        input: [...withFiles([text(input.text)], input.staged?.files ?? []), ...(input.staged?.images ?? [])],
      }, { timeoutMs: this.timeouts.control })
      handed.accepted = true
    } catch (error) {
      if (!turn.unread.delete(input.clientId)) return
      this.engine.logger.warn('Codex refused a steered input', { turnId: turn.id, message: error?.message })
      throw new EngineError('steer-refused', 'ChatGPT 没有接收，这一轮可能刚好结束', { cause: error })
    }
  }

  // Reported for every message Codex records, whatever became of the request
  // that handed it over: one whose answer timed out was still read.
  steerRead(turn, clientId) {
    const handed = turn.unread.get(clientId)
    turn.unread.delete(clientId)
    if (handed) turn.inputs.push(...handed.inputs)
    this.emit({ type: 'steered', clientId })
  }

  interrupt() {
    const turn = this.turn
    if (!turn) return
    turn.interruptRequested = true
    this.cancelInteractions()
    // Codex leaves the sub-agents of a stopped turn running.
    this.agents.stop()
    if (turn.replied) this.endTurn(turn, 'interrupted')
    else if (turn.id) this.requestInterrupt(turn)
    // A compaction Codex has not started yet has nothing to ask to stop.
    else if (turn.kind === 'compaction') this.endTurn(turn, 'interrupted')
  }

  // Codex ends the turn with `turn/completed` (interrupted). If it cannot be
  // asked, the turn is ended here, so the partner is not left running, and
  // settled, so what Codex may still run of it never reaches a later turn.
  requestInterrupt(turn) {
    this.host.request(Method.TurnInterrupt, { threadId: this.id, turnId: turn.id }, { timeoutMs: this.timeouts.control })
      .catch(() => this.endTurn(turn, 'interrupted'))
  }

  respond(interactionId, answer) {
    const pending = this.pending.get(interactionId)
    if (!pending) throw new EngineError('not-found', '这项确认已经结束')
    pending.answer(answer)
  }

  whenIdle() {
    return this.turn ? this.turn.done : Promise.resolve()
  }

  // The next turn opens the thread with the session's skills and tools as they
  // are then. Codex lists a thread's MCP tools when it loads the thread, so
  // other tools need the thread loaded again.
  refresh() {
    const tools = this.route ? this.spec.tools() : []
    if (this.route && toolNames(tools) !== toolNames([...this.route.tools.values()])) {
      this.route.setTools(tools)
      this.toolsChanged = true
    }
    this.stale = true
  }

  // ── what Codex reports ─────────────────────────────────────────────────────

  notify(method, params) {
    this.admit(turnIdOf(method, params), { completes: method === Notification.TurnCompleted, starts: method === Notification.TurnStarted }, () => this.dispatch(method, params), () => {})
  }

  // Codex may say the same count again; the thread's total tells one request from the next.
  counted(total) {
    const again = total > 0 && total === this.countedTotal
    this.countedTotal = total
    return again
  }

  dispatch(method, params) {
    const turn = this.turn
    if (method === Notification.TokenUsageUpdated && params.tokenUsage?.modelContextWindow) {
      this.contextUse = { used: params.tokenUsage.last?.totalTokens ?? 0, window: params.tokenUsage.modelContextWindow }
    }
    if (turn.kind === 'compaction') {
      this.compactionEvent(turn, method, params)
      return
    }
    if (method === Notification.TokenUsageUpdated && params.tokenUsage?.last?.totalTokens && !this.counted(params.tokenUsage.total?.totalTokens)) {
      const { totalTokens, inputTokens, cachedInputTokens = 0, outputTokens } = params.tokenUsage.last
      this.emit({ type: 'usage', used: totalTokens, window: params.tokenUsage.modelContextWindow ?? null, input: inputTokens, cached: cachedInputTokens, output: outputTokens })
    }
    switch (method) {
      case Notification.TurnStarted:
        // The turn's id comes with the answer to turn/start.
        return
      case Notification.TurnCompleted:
        this.completed(turn, params.turn)
        return
      case Notification.Error:
        // Codex retries what it says it will; the final error comes with the turn's end.
        if (!params.willRetry) turn.error = params.error
        else if (isCodexRateLimit(params.error)) {
          turn.limited = true
          this.emit({ type: 'limited' })
        }
        return
      default:
        // An item is the model's again; what the user said is one too, but comes before it answers.
        if (turn.limited && method.startsWith('item/') && params.item?.type !== 'userMessage') {
          turn.limited = false
          this.emit({ type: 'resumed' })
        }
        if (startsCompaction(method, params)) this.emit({ type: 'compacting', running: true })
        if (isCompaction(method, params)) {
          this.compacted()
          this.emit({ type: 'compacting', running: false })
        }
        this.translator.notify(method, params)
        this.agents.item(method, params.item)
        if (method === Notification.ItemCompleted && asksAlong(params.item)) void this.askAlong(turn, params.item)
        if (method === Notification.ItemCompleted && params.item?.type === 'userMessage' && params.item.clientId) this.steerRead(turn, params.item.clientId)
    }
  }

  // Codex compacted the thread, on its own or when asked: the model's
  // developer context is the thread's settings again.
  compacted() {
    this.delivered = this.configured
  }

  // A compaction shows in the timeline only as the host's note; its items and usage do not.
  compactionEvent(turn, method, params) {
    if (method === Notification.TurnCompleted) this.completed(turn, params.turn)
    else if (method === Notification.Error && !params.willRetry) turn.error = params.error
    else if (isCompaction(method, params)) {
      turn.compacted = true
      this.compacted()
    }
  }

  // Sub-agents may outlive the partner's reply; the turn goes on until they
  // end, so their work and what they ask stay in sight and can be stopped.
  // So does what the partner asked without waiting: the answer goes on with
  // the work, and a stop or a skip ends it.
  completed(turn, nativeTurn) {
    if (nativeTurn?.status === 'interrupted') this.endTurn(turn, 'interrupted')
    else if (nativeTurn?.status === 'failed') {
      const { fault, ...error } = classifyCodexError(nativeTurn.error ?? turn.error)
      this.endTurn(turn, 'error', error, fault)
    } else if (this.agents.running || turn.asked.size) {
      turn.replied = true
      this.translator.finish()
      this.steersRead(turn)
      void this.deliverAnswers(turn)
    } else this.endTurn(turn, 'completed')
  }

  // The partner is done, and nothing keeps its turn open any more.
  endReplied(turn) {
    if (turn.replied && !this.agents.running && !turn.asked.size) this.endTurn(turn, 'completed')
  }

  // The model asked and works on; the answer is handed over whenever it comes.
  async askAlong(turn, item) {
    if (turn.asked.has(item.id)) return
    turn.asked.add(item.id)
    const questions = alongQuestions(item.questions)
    const answer = await this.ask({ kind: 'question', questions })
    if (answer === CANCELLED || this.turn !== turn) return
    turn.answers.push({ itemId: item.id, text: alongReply(item.id, questions, answer) })
    await this.deliverAnswers(turn)
  }

  // Codex takes such an answer as a message: into the turn it runs, or, once that is over, as one that opens the next.
  async deliverAnswers(turn) {
    if (this.turn !== turn || turn.interruptRequested || !turn.id || turn.delivering || !turn.answers.length) return
    const answers = turn.answers.splice(0)
    const items = answers.map(answer => text(answer.text))
    const delivered = () => { for (const { itemId } of answers) turn.asked.delete(itemId) }
    if (turn.replied) {
      this.settledTurns.add(turn.id)
      turn.earlier.add(turn.id)
      Object.assign(turn, { id: null, replied: false })
      this.translator.begin()
      await this.startNative(turn, items, { accepted: delivered })
        .catch(error => this.endTurn(turn, 'error', { code: typeof error?.code === 'string' ? error.code : 'codex-turn-start-failed', message: error?.message ?? String(error) }))
      return
    }
    turn.delivering = true
    let refused = false
    try {
      await this.host.request(Method.TurnSteer, { threadId: this.id, expectedTurnId: turn.id, input: items }, { timeoutMs: this.timeouts.control })
      delivered()
    } catch (error) {
      // The turn just ended, most likely; its end hands them over again.
      this.engine.logger.warn('Codex refused an answer', { turnId: turn.id, message: error?.message })
      turn.answers.unshift(...answers)
      refused = true
    }
    turn.delivering = false
    if (this.turn !== turn) return
    this.endReplied(turn)
    if (!refused || turn.replied) await this.deliverAnswers(turn)
  }

  // Codex completes a turn only after the inputs it accepted were read, also a version that does not name them.
  steersRead(turn) {
    for (const [clientId, { accepted }] of turn.unread) if (accepted) this.steerRead(turn, clientId)
  }

  endTurn(turn, outcome, error, fault) {
    if (this.turn !== turn) return
    // What the turn still reports is dropped. One that ends before Codex gave
    // its id claims none of the turns that reported meanwhile: they are orphans.
    if (turn.id) this.settledTurns.add(turn.id)
    else this.quarantineUnclaimed()
    // A compaction is the conductor's to report, not a turn of the partner's.
    if (turn.kind === 'compaction') {
      this.turn = null
      turn.settle({ outcome, error })
      return
    }
    this.translator.finish({ interrupted: outcome === 'interrupted' })
    if (outcome === 'completed') this.steersRead(turn)
    for (const steer of turn.steers.splice(0)) steer.reject(new EngineError('steer-refused', TURN_OVER))
    this.turn = null
    this.agents.stop()
    this.cancelInteractions()
    this.emit({ type: 'turn-end', outcome, ...(error ? { error } : {}), ...(fault ? { fault } : {}) })
    this.emit({ type: 'status', running: false })
    turn.settle()
  }

  // The process ended: the thread is resumed on the next one, and the running
  // turn ends as failed. A turn still loading the thread ends with the error
  // of that load. The process's turns ended with it, and a new process numbers its own.
  disconnected() {
    const wasLoaded = this.loaded
    this.unsubscribe = null
    this.loaded = false
    // Their turns ended with the process too, so nothing is asked to stop.
    this.agents.release()
    for (const waiting of this.unclaimed.values()) for (const event of waiting.events) event.refuse()
    this.unclaimed.clear()
    if (wasLoaded && this.turn) this.endTurn(this.turn, 'error', { code: 'codex-exited', message: EXITED_MESSAGE })
    this.settledTurns.clear()
  }

  // ── what Codex asks ────────────────────────────────────────────────────────

  // Answered for the running turn only; refused (as for a thread nobody
  // subscribes to) for a settled or orphan turn.
  request(method, params) {
    if (this.closed) return Promise.reject(new Error('session closed'))
    return new Promise((resolve, reject) => this.admit(params?.turnId, { completes: false },
      () => this.answer(method, params).then(resolve, reject),
      () => reject(new Error(`no running turn ${params?.turnId ?? ''}`.trim()))))
  }

  // `run` is the sub-agent's turn that asks, null for the partner itself.
  async answer(method, params, run = null) {
    if (this.turn?.kind === 'compaction') throw new Error('a compaction has nothing to ask')
    const asker = run ? askedBy(run.label) : ''
    switch (method) {
      case ServerRequest.CommandExecutionApproval: {
        // The command reads before the decision on it, as a DSH tool call does.
        if (params.command) (run ?? this).translator.announce({ type: 'commandExecution', id: params.itemId, command: params.command, cwd: params.cwd })
        const reason = [asker, params.reason, params.command ? `命令：${params.command}` : ''].filter(Boolean).join('\n')
        return { decision: approvalDecision(await this.ask({ kind: 'approval', toolName: 'exec', ...(reason ? { reason } : {}), ...(params.reason ? { aim: params.reason } : {}), toolUseId: params.itemId }, run)) }
      }
      case ServerRequest.FileChangeApproval: {
        const reason = [asker, params.reason].filter(Boolean).join('\n')
        return { decision: approvalDecision(await this.ask({ kind: 'approval', toolName: 'file_change', ...(reason ? { reason } : {}), ...(params.reason ? { aim: params.reason } : {}), toolUseId: params.itemId }, run)) }
      }
      case ServerRequest.PermissionsApproval: {
        const answer = await this.ask({ kind: 'approval', toolName: 'permissions', reason: [asker, params.reason, `权限：${JSON.stringify(params.permissions)}`].filter(Boolean).join('\n'), toolUseId: params.itemId }, run)
        return answer !== CANCELLED && answer.decision === 'allow' ? { permissions: params.permissions, scope: 'turn' } : { permissions: {}, scope: 'turn' }
      }
      case ServerRequest.ToolRequestUserInput: {
        const questions = normalizeRequestUserInputQuestions(params.questions ?? [])
        // Codex can ask for a secret; a partner never collects one (Cindy refuses them too).
        if (questions.length === 0 || questions.some(question => question.isSecret)) return emptyUserInputResponse(questions)
        const answer = await this.ask({ kind: 'question', questions: toPartnerQuestions(questions) }, run)
        return answer === CANCELLED ? emptyUserInputResponse(questions) : responseFromPartnerAnswer(questions, answer)
      }
      default:
        throw new Error(`unhandled server request ${method}`)
    }
  }

  // Resolves with the answer, or CANCELLED when the turn stops or the session closes first.
  ask(interaction, run) {
    const id = randomUUID()
    // What was said before asking reads before the question.
    ;(run ?? this.translator).flushReply()
    return new Promise(resolve => {
      const settle = (outcome, answer) => {
        this.pending.delete(id)
        // What the partner said since, having asked along, reads before the answer.
        if (!run) this.translator.flushReply()
        this.emit({ type: 'interaction-settled', id, kind: interaction.kind, outcome, ...(answer ? { answer } : {}) })
      }
      this.pending.set(id, {
        run,
        answer: answer => {
          resolve(answer)
          settle(interaction.kind === 'approval' ? (answer.decision === 'allow' ? 'allowed' : 'rejected') : 'answered', interaction.kind === 'question' ? answer : undefined)
        },
        cancel: () => {
          resolve(CANCELLED)
          settle('cancelled')
        },
      })
      this.emit({ type: 'interaction', interaction: { id, ...interaction } })
    })
  }

  // All of them, or those of one sub-agent's turn.
  cancelInteractions(run = null) {
    for (const pending of [...this.pending.values()]) if (!run || pending.run === run) pending.cancel()
  }

  // ── closing ────────────────────────────────────────────────────────────────

  close() {
    this.closing ??= this.teardown()
    return this.closing
  }

  // A running turn is stopped first, so it does not go on spending the user's
  // Codex quota unseen; every step runs even when one fails, and the thread
  // stays in Codex. The partner's tools stop answering it last.
  async teardown() {
    const failures = []
    this.cancelInteractions()
    this.closed = true
    this.engine.unbind(this)
    const turn = this.turn
    const live = this.loaded
    if (turn?.id && live) {
      try { await this.host.request(Method.TurnInterrupt, { threadId: this.id, turnId: turn.id }, { timeoutMs: this.timeouts.control }) } catch (error) { failures.push(error) }
    }
    if (turn) this.endTurn(turn, 'interrupted')
    this.unsubscribe?.()
    this.unsubscribe = null
    const threads = [...this.agents.release(), this.id]
    if (live) {
      for (const result of await Promise.allSettled(threads.map(threadId => this.host.request(Method.ThreadUnsubscribe, { threadId }, { timeoutMs: this.timeouts.control })))) {
        if (result.status === 'rejected') failures.push(result.reason)
      }
    }
    this.loaded = false
    this.route?.close()
    if (failures.length === 1) throw failures[0]
    if (failures.length > 1) throw new AggregateError(failures, 'ChatGPT 会话关闭时出错')
  }
}

function approvalDecision(answer) {
  if (answer === CANCELLED) return 'cancel'
  return answer.decision === 'allow' ? 'accept' : 'decline'
}

export class CodexEngine {
  id = CODEX_ENGINE_ID
  // Codex steers a running turn, takes images, compacts its own context and
  // mounts MCP servers and sends off sub-agents (sub-agents.js).
  capabilities = Object.freeze({ steer: true, imageInput: true, nativeCompaction: true, nativeSubagents: true, mcp: true, plan: true })
  // What Vora's Apps run on before a model is chosen; quick replies take the listing's `small` instead (catalog).
  auxiliaryDefault = Object.freeze({ provider: CODEX_SOURCE.id, model: 'gpt-5.4-mini' })

  /**
   * @param {object} options
   * @param {string} [options.binaryPath] - the official `codex` program (discovery.js).
   * @param {NodeJS.ProcessEnv} [options.env] - the user's environment, so Codex uses the default CODEX_HOME.
   * @param {() => import('./app-server/client.js').Transport} [options.createTransport] - instead of spawning `binaryPath`.
   * @param {import('./app-server/client.js').Logger} [options.logger]
   * @param {Partial<typeof CODEX_TIMEOUTS>} [options.timeouts] - in milliseconds, instead of CODEX_TIMEOUTS.
   * @param {((image: { mediaType: string, data: string }) => Promise<{ mediaType: string, data: string }>) | null} [options.shrinkImage] -
   *   re-encodes a picture with its long edge within the host's limit; throws `invalid-image` for bytes
   *   that are no picture. Without it pictures go as they are.
   * @param {() => boolean} [options.ownConfig] - whether partner threads keep the user's own Codex setup
   *   (CODEX_ISOLATED_THREAD_CONFIG); read whenever a thread is opened. Call `ownConfigChanged` when it changes.
   * @param {() => string | null} [options.preferredModel] - the model the user chose for new tasks when it is one of
   *   Codex's; while Codex lists it, it takes the place of Codex's own default.
   */
  constructor({ binaryPath, env = process.env, createTransport, logger = silentLogger, timeouts, shrinkImage = null, ownConfig = () => true, preferredModel = () => null } = {}) {
    if (!createTransport && !binaryPath) throw new TypeError('CodexEngine needs the Codex program')
    this.binaryPath = binaryPath ?? null
    this.logger = logger
    this.signedOut = Object.freeze(codexSignedOut(binaryPath))
    this.timeouts = Object.freeze({ ...CODEX_TIMEOUTS, ...timeouts })
    this.shrinkImage = shrinkImage
    this.ownConfig = ownConfig
    this.preferredModel = preferredModel
    // The partners' tools; the Codex process is given their token when it starts.
    this.tools = new PartnerMcpBridge({ logger })
    const programEnv = { ...env, ...this.tools.environment() }
    this.host = new AppServerHost({ createTransport: createTransport ?? (() => createStdioTransport({ binaryPath, args: ['app-server'], env: resolveCodexProxyEnv(programEnv) })), clientInfo: CODEX_CLIENT_INFO, logger, onUnclaimedTurn: ({ threadId, turn }) => { [...this.handles.values()].some(handle => handle.adopt(threadId, turn)) } })
    // Thread ID → its live handle.
    this.handles = new Map()
    this.models = null
  }

  unbind(handle) {
    if (this.handles.get(handle.id) === handle) this.handles.delete(handle.id)
  }

  // The thread's settings; `route` mounts the partner's tools.
  async threadParams(spec, extra, route) {
    const instructions = partnerInstructions(spec.prompt())
    const [skills, isolation, { model }, policy] = await Promise.all([this.skillsConfig(spec), this.isolationConfig(spec), this.runningRoute(spec.route), this.policyFor(spec)])
    const roots = spec.writableRoots()
    const config = { ...(spec.chatOnly ? CODEX_CHAT_CONFIG : CODEX_THREAD_FEATURES), ...isolation, ...(roots.length ? { [WRITABLE_ROOTS]: roots } : {}), ...(skills ? { 'skills.config': skills } : {}), ...route?.threadConfig() }
    return {
      ...extra, cwd: spec.workingDir, ...policy,
      ...(model ? { model } : {}),
      ...(spec.chatOnly ? { baseInstructions: CHAT_BASE_INSTRUCTIONS } : {}),
      ...(instructions ? { developerInstructions: instructions } : {}),
      ...(Object.keys(config).length ? { config } : {}),
    }
  }

  // The overrides that leave the user's own Codex setup out of a thread, unless
  // the user keeps it; one that only talks never has it. Only the names of the user's MCP servers are read.
  async isolationConfig({ workingDir, chatOnly }) {
    if (this.ownConfig() && !chatOnly) return {}
    const response = await this.host.request(Method.ConfigRead, { cwd: workingDir, includeLayers: false }, { timeoutMs: this.timeouts.catalog })
    const servers = Object.keys(response?.config?.mcp_servers ?? {}).filter(name => name !== PARTNER_MCP_SERVER)
    return { ...CODEX_ISOLATED_THREAD_CONFIG, ...Object.fromEntries(servers.map(name => [`mcp_servers.${configSegment(name)}.enabled`, false])) }
  }

  // The user kept or left out their own Codex setup: every open thread is
  // loaded again with it before its next turn.
  ownConfigChanged() {
    for (const handle of this.handles.values()) handle.settingsChanged()
  }

  // The session's own URL for its tools; `turn` reads the running turn of the
  // handle that will own it. A session without host tools (a task) mounts nothing.
  mountTools(spec, turn) {
    return spec.tools ? this.tools.mount(spec.tools(), turn) : null
  }

  // The thread's skill entries (Cindy's per-thread `skills.config`): the
  // session's enabled skills (its own, and the product skills of the main
  // assistant) by path, enabled; every shared skill it switched off or
  // shadows with one of the same name, disabled; laid
  // over the user's own Codex entries, which the thread's list replaces.
  // Null when the partner changes nothing.
  async skillsConfig({ workingDir, skills }) {
    const { enabled, disabled } = skills()
    const hidden = new Set([...disabled, ...enabled.map(skill => skill.name)].map(name => name.toLowerCase()))
    if (hidden.size === 0) return null
    const entries = new Map()
    for (const entry of await this.userSkillEntries(workingDir)) entries.set(entry.path, entry)
    for (const skill of await this.listSkills(workingDir)) if (hidden.has(skill.name.toLowerCase())) entries.set(skill.path, { path: skill.path, enabled: false })
    for (const skill of enabled) entries.set(skill.path, { path: skill.path, enabled: true })
    return [...entries.values()].sort((a, b) => a.path.localeCompare(b.path))
  }

  async userSkillEntries(workingDir) {
    const response = await this.host.request(Method.ConfigRead, { cwd: workingDir, includeLayers: false }, { timeoutMs: this.timeouts.catalog })
    const entries = response?.config?.skills?.config
    if (!Array.isArray(entries)) return []
    return entries.filter(entry => typeof entry?.path === 'string' && typeof entry.enabled === 'boolean').map(({ path, enabled }) => ({ path, enabled }))
  }

  /**
   * Every skill Codex finds for the working directory, as `skills/list` reports it.
   * Each read looks at the skill folders again instead of the process's cache,
   * so a skill installed while Codex runs shows in the settings, the `/` palette
   * and the next thread (Cindy forces the reload when a session opens, B-004).
   */
  async listSkills(workingDir) {
    const response = await this.host.request(Method.SkillsList, { cwds: [workingDir], forceReload: true }, { timeoutMs: this.timeouts.catalog })
    const entry = response?.data?.find(row => row.cwd === workingDir) ?? response?.data?.[0]
    return Array.isArray(entry?.skills) ? entry.skills : []
  }

  async start(spec) {
    let handle = null
    const route = await this.mountTools(spec, () => {
      if (!handle) throw new EngineError('no-turn', NO_TURN)
      return handle.currentTurn()
    })
    let params
    let response
    try {
      params = await this.threadParams(spec, {}, route)
      response = await this.host.request(Method.ThreadStart, params, { timeoutMs: this.timeouts.thread })
    } catch (error) {
      route?.close()
      throw error
    }
    handle = new CodexEngineHandle(this, spec, response.thread.id, { route, delivered: params.developerInstructions ?? '', configured: params.developerInstructions ?? '', skills: skillsOf(params), policy: policyOf(params), roots: rootsOf(params), history: false })
    this.handles.set(handle.id, handle)
    handle.subscribe()
    handle.loaded = true
    return handle
  }

  async resume(spec, nativeId) {
    if (this.handles.has(nativeId)) throw new EngineError('native-in-use', 'ChatGPT 对话已被其他会话打开')
    const handle = new CodexEngineHandle(this, spec, nativeId, { delivered: null, history: true })
    this.handles.set(nativeId, handle)
    try {
      handle.route = await this.mountTools(spec, () => handle.currentTurn())
      await handle.load()
    } catch (error) {
      this.unbind(handle)
      handle.route?.close()
      throw error
    }
    return handle
  }

  // Where Codex keeps the thread's record; readable while another process writes to it.
  async record(nativeId) {
    const { thread } = await this.host.request(Method.ThreadRead, { threadId: nativeId }, { timeoutMs: this.timeouts.control })
    return thread.path ?? null
  }

  // The thread's file holds what each turn's model read (context.js).
  async readContext(nativeId, { clientId }) {
    const path = await this.record(nativeId)
    return path ? codexContext(await readFile(path, 'utf8'), clientId) : null
  }

  async readUsage(nativeId) {
    const path = await this.record(nativeId)
    return path ? codexUsage(await readFile(path, 'utf8')) : new Map()
  }

  async listModels() {
    const models = (await this.host.listModels({ timeoutMs: this.timeouts.catalog })).filter(model => !model.hidden)
    this.models = models
    return models
  }

  defaultOf(models) {
    const preferred = this.preferredModel()
    return models.find(model => model.model === preferred) ?? defaultModel(models)
  }

  // What a thread and its turns run on, always named: the route's model, else the listing's default that the composer
  // shows; the route's effort, else that model's default. Left out, Codex takes its config.toml defaults, which may be
  // a model the signed-in account cannot use (a ChatGPT plan refuses API-only slugs) and differ from what is shown.
  async runningRoute(route) {
    const models = this.models ?? await this.listModels()
    const model = route.model ?? this.defaultOf(models)?.model ?? null
    const effort = route.reasoningEffort ?? models.find(row => row.model === model)?.defaultReasoningEffort ?? null
    return { ...(model ? { model } : {}), ...(effort ? { effort } : {}) }
  }

  // Who is signed in to this Codex, as app-server's `account/read` says: `account` null with
  // `requiresOpenaiAuth` true is nobody. Throws when Codex does not start or answer.
  account() {
    return this.host.readAccount({ timeoutMs: this.timeouts.catalog })
  }

  // How much of the account's included usage is gone, per window (five hours, a week). An account that bills by API
  // key or a Codex too old for `account/rateLimits/read` has none: null.
  async usage() {
    try {
      const { rateLimits } = await this.host.readRateLimits({ timeoutMs: this.timeouts.catalog })
      const window = value => (value ? { usedPercent: value.usedPercent, minutes: value.windowDurationMins ?? null, resetsAt: value.resetsAt ?? null } : null)
      return rateLimits ? { primary: window(rateLimits.primary), secondary: window(rateLimits.secondary) } : null
    } catch {
      return null
    }
  }

  // Advisory (interface.js): the catalog says what can be offered; only a completed turn shows the account has quota.
  // Codex signs in by itself; nobody signed in means no source, with the way to sign in.
  async catalog() {
    try {
      const { account, requiresOpenaiAuth } = await this.host.readAccount({ timeoutMs: this.timeouts.catalog })
      if (!account && requiresOpenaiAuth !== false) return { sources: [], fallback: null, failures: [this.signedOut] }
      const models = await this.listModels()
      const fallback = this.defaultOf(models)
      const small = SMALL_FAMILIES.map(family => models.find(model => family.test(model.model))).find(Boolean)
      return {
        sources: [{ ...CODEX_SOURCE, models: models.map(model => ({ id: model.model, name: model.displayName || model.model, ...(model.description ? { description: model.description } : {}) })) }],
        fallback: fallback ? { provider: CODEX_SOURCE.id, model: fallback.model } : null,
        ...(small ? { small: { provider: CODEX_SOURCE.id, model: small.model } } : {}),
        failures: [],
      }
    } catch (error) {
      return { sources: [], fallback: null, failures: [{ ...CODEX_SOURCE, code: 'unavailable', message: `ChatGPT 没有响应：${error?.message ?? String(error)}` }] }
    }
  }

  async describeModel(route) {
    const models = this.models ?? await this.listModels()
    const model = models.find(row => row.model === route.model)
    if (!model) return { efforts: [] }
    return {
      efforts: (model.supportedReasoningEfforts ?? []).map(effort => ({ id: effort.reasoningEffort, name: effort.reasoningEffort, ...(effort.description ? { description: effort.description } : {}) })),
      ...(model.defaultReasoningEffort ? { defaultEffort: model.defaultReasoningEffort } : {}),
    }
  }

  // Codex has one way of working; the partner's identity is what differs.
  async workModes() { return [] }

  // Codex's own reviewer runs on the ChatGPT sign-in only (Cindy: an API key
  // or another provider has no route to it), so `auto` is offered to that
  // account alone. While nobody can be told to be signed in, it is not.
  async permissionModes() {
    const { account } = await this.host.readAccount({ timeoutMs: this.timeouts.catalog }).catch(() => ({ account: null }))
    return [PERMISSION_ASK, ...(account?.type === 'chatgpt' ? [PERMISSION_AUTO] : []), PERMISSION_FULL]
  }

  /** The approval policy and sandbox of the route's permission mode, among the modes offered now. */
  async policy(route) {
    return CODEX_THREAD_POLICIES[permissionOf(route, await this.permissionModes())]
  }

  async policyFor(spec, plan = spec.currentRoute().plan) {
    if (spec.chatOnly) return CHAT_POLICY
    return plan ? PLAN_POLICY : this.policy(spec.currentRoute())
  }

  // What the slash palette offers for the working directory (Cindy); any of
  // them is loaded by its `/name`. A name listed twice shows once.
  async sharedSkills({ workingDir }) {
    const byName = new Map()
    for (const skill of paletteVisibleSkills(await this.listSkills(workingDir))) if (!byName.has(skill.name)) byName.set(skill.name, { name: skill.name, description: skillDescription(skill), userInvocable: true, path: skill.path })
    return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
  }

  // One reply of the auxiliary model (Cindy's CodexAgent.oneShot): a
  // throwaway thread in the temporary directory, apart from every partner's
  // thread, with `system` as its developer instructions. It is ephemeral, so
  // it leaves nothing in the user's own Codex history. The first finished
  // message is the reply; a turn still running then is stopped, so it spends
  // no more of the user's quota. Codex takes no output limit, so `maxTokens`
  // goes unused (Cindy). Reasoning is off where the model has an effort for
  // that; Cindy leaves the model's default.
  async completeText({ route, system, prompt, signal, onLimited }) {
    signal.throwIfAborted()
    let onAbort
    const aborted = new Promise((_, reject) => {
      onAbort = () => reject(signal.reason)
      signal.addEventListener('abort', onAbort, { once: true })
    })
    aborted.catch(() => {})
    const within = promise => Promise.race([promise, aborted])
    let threadStart = null
    let turnStart = null
    let finished = false
    let unsubscribe = () => {}
    try {
      const effort = await within(this.quietEffort(route.model))
      threadStart = this.host.request(Method.ThreadStart, {
        cwd: tmpdir(), model: route.model, ephemeral: true, ...CODEX_AUXILIARY_POLICY, ...(system ? { developerInstructions: system } : {}),
      }, { timeoutMs: this.timeouts.thread })
      const { thread } = await within(threadStart)
      let settle
      const outcome = new Promise(resolve => { settle = resolve })
      unsubscribe = this.host.subscribeThread(thread.id, {
        notify: (method, params) => {
          if (method === Notification.ItemCompleted && params.item?.type === 'agentMessage') settle({ text: params.item.text ?? '' })
          else if (method === Notification.Error && params.willRetry === false) settle({ error: params.error })
          else if (method === Notification.Error && isCodexRateLimit(params.error)) onLimited?.()
          else if (method === Notification.TurnCompleted) {
            finished = true
            settle(params.turn?.status === 'failed' ? { error: params.turn.error } : { text: '' })
          }
        },
        request: () => Promise.reject(new Error('the auxiliary model has nothing to ask')),
        disconnected: () => {
          finished = true
          settle({ exited: true })
        },
      })
      turnStart = this.host.request(Method.TurnStart, { threadId: thread.id, input: [text(prompt)], ...(effort ? { effort } : {}) }, { timeoutMs: this.timeouts.turn })
      await within(turnStart)
      const result = await within(outcome)
      if (result.exited) throw new EngineError('codex-exited', 'ChatGPT 进程意外退出')
      if (result.error) {
        const { code, message, status } = classifyCodexError(result.error)
        throw Object.assign(new EngineError(code, message), status ? { status } : {})
      }
      const reply = result.text.trim()
      if (!reply) throw new EngineError('empty-response', 'ChatGPT 没有返回内容')
      return reply
    } finally {
      signal.removeEventListener('abort', onAbort)
      if (threadStart) void this.dropAuxiliary(threadStart, turnStart, () => finished, () => unsubscribe())
    }
  }

  async quietEffort(model) {
    const { efforts } = await this.describeModel({ model })
    return QUIET_EFFORTS.find(id => efforts.some(effort => effort.id === id)) ?? null
  }

  // Releases an auxiliary thread once its requests are answered, even late
  // ones: its turn is interrupted unless it has finished, then the thread is
  // unsubscribed so the process can let it go. It is heard until then, so a
  // turn that finishes meanwhile is not interrupted.
  async dropAuxiliary(threadStart, turnStart, finished, stopListening) {
    try {
      const { thread } = await threadStart
      try {
        const opened = await turnStart
        if (opened && !finished()) await this.host.request(Method.TurnInterrupt, { threadId: thread.id, turnId: opened.turn.id }, { timeoutMs: this.timeouts.control })
      } finally {
        stopListening()
        await this.host.request(Method.ThreadUnsubscribe, { threadId: thread.id }, { timeoutMs: this.timeouts.control })
      }
    } catch (error) {
      this.logger.warn('auxiliary Codex thread not released', { message: error?.message ?? String(error) })
    }
  }

  /** Closes every session, then stops the app-server process for good and the partners' tools. */
  async shutdown() {
    await Promise.allSettled([...this.handles.values()].map(handle => handle.close()))
    try {
      await this.host.dispose('Codex engine shut down')
    } finally {
      await this.tools.close()
    }
  }
}
