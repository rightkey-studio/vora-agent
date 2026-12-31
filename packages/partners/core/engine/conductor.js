import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { FILES_PER_INPUT, IMAGE_MAX_BYTES, IMAGES_PER_INPUT, imageMediaType, readImageFile } from '../partners/attachments.js'
import { PartnerError } from '../partners/errors.js'
import { accountOf } from './accounts.js'
import { clearTool } from './chat-clear.js'
import { disabledApps, disabledConnectors, disabledSkills, partnerSpeaker, primaryRoute, quickModel, storedRoute } from './capabilities.js'
import { QUICK_PRESETS } from './quick-presets.js'
import { PERMISSION_ASK, PERMISSION_FULL, PERMISSION_MODES, permissionOf } from './permissions.js'
import { buildHandoff } from './handoff.js'
import { assertEngine } from './interface.js'
import { Allowances, markOf, placesOf } from './allowances.js'
import { filesOf, scopeOf } from './wants.js'
import { ProductCapabilities } from './products.js'
import { MessageContexts, sentBlocks } from './message-context.js'
import { composePartnerPrompt, composeProjectPrompt, composeUserPrompt, partnerPromptBlocks, partnerPromptParts } from './prompt.js'
import { errandLead } from './errand.js'
import { LEAD_MESSAGES, QuickLane, handedContent, quickChatLead, stoppedWorkLead } from './quick.js'
import { failureOf } from './failure.js'
import { Conversations } from '../conversations/index.js'
import { approvedText, planFacts, writePlan } from './plan.js'
import { inputTimeZone } from './time-zone.js'
import { partnerTools } from './tools.js'
import { ABILITIES } from '../partners/abilities.js'
import { NO_CONNECTORS } from './connectors.js'
import { LEAD_NOTES, voiceCallContent, voiceCallLead } from './voice-call.js'
import { isBareReply, VOICE_TOOL, voiceTool } from './voice-message.js'

const MAX_INPUT_LENGTH = 100_000
// A quote keeps the head of the quoted message: enough to know what it was, not a second copy of it.
const QUOTE_MAX_LENGTH = 600
const QUOTABLE_ROLES = new Set(['user', 'assistant'])
// Consecutive failed turns after which the queue stops instead of feeding the next input into the same failure.
const FAILURE_STREAK_LIMIT = 3
const SENDABLE_STATUSES = new Set(['active', 'error'])
// How long an input stays held for an editor that stopped renewing its hold
// (the page closed, the connection dropped). Editors renew well within it.
const EDIT_HOLD_MS = 120_000
// Where an engine finds the files a message brings, for it to read with its own
// tools: in a partner's workspace (Cindy's referenced paths), and for a task
// in its own folder, never in the user's project.
export const PARTNER_ENGINE_FILES = 'attachments'
const TASK_ENGINE_FILES = 'engine-files'
// Where a task keeps the files of its plans.
const TASK_PLANS = 'plans'
const UNTITLED_TASK = '新对话'
// How long what the user says to a partner alone waits for a rate limit that groups ran into.
const ALONE_WAIT_MS = 15_000
// The arguments a request for approval shows, enough to know what would change.
const APPROVAL_ARGUMENTS_MAX = 400
// How many of a running task's newest steps are read at once.
const WORK_STEPS = 200
// When a partner's own chat has its older history summed up while nobody waits for it: this long after the last reply,
// once the model's context is this full.
const IDLE_COMPACTION = Object.freeze({ afterMs: 5 * 60_000, share: 0.6 })

// Why a queue holds, as `queue()` reports it.
export const QUEUE_HOLDS = Object.freeze({
  stopped: 'stopped',
  consecutiveErrors: 'consecutive-errors',
  deliveryFailed: 'delivery-failed',
  rebuild: 'rebuild',
  hostRestart: 'host-restart',
  // Another program has the engine session open; also the engines' error code for it.
  threadInUse: 'thread-in-use',
})

// The name of the conversation that goes on where `title` stopped: 「… · 续」, then 「… · 续 2」.
function continuedTitle(title) {
  const [, base, count] = /^(.*?)(?: · 续(?: (\d+))?)?$/u.exec(title)
  const next = base === title ? '' : ` ${Number(count ?? 1) + 1}`
  return `${[...(base || '对话')].slice(0, 70).join('')} · 续${next}`
}

// Drives every chat through an engine. A chat is a partner's canonical
// session, named by the partner's ID, or a task (the user's own work in a
// project or a dialogue), named by the session's ID; a project task may be done
// by a partner the user gave it to (`assign`), and stays a task. The two
// are UUIDs from different tables, so a chat ID names one of them. Either can
// move between engines (partners-plan §4.3, §5.3).
// The conductor owns what must not depend on an engine: the timeline, the
// input queue, the one canonical session per partner, and the rebuild of an
// engine context from the timeline when (and only when) the engine context is
// broken. Turns are opened only from the queue, so failure recovery, holds and
// restarts treat every input the same way (partners-plan §10.1). What makes a
// partner (identity, memory, its tools and skills, a configured route) is
// left out of a task no partner does.
// In a partner's own chat the user may have a quick model answer (quick.js):
// a turn then works on a task it handed over, and every row it leaves carries
// that task's ID (`state.work`).
export class PartnerConductor {
  /**
   * @param {object} options
   * @param {import('../partners/registry.js').PartnerRegistry} options.registry
   * @param {import('./interface.js').Engine[]} [options.engines] - engines attached from the start; more attach and detach later.
   * @param {(engineId: string) => string | null} [options.unavailable] - why an engine that is not attached is
   *   missing, in words for the user (the host knows which of its interfaces are absent); null when it cannot tell.
   * @param {import('./interface.js').EngineRoute} options.defaultRoute - route of a session that never chose one.
   * @param {() => { partnerPersona: string, partnerMemory: string, mainRules: string }} options.rules - effective rule texts.
   * @param {(error: unknown, context: string) => void} [options.report]
   * @param {number} [options.editHoldMs] - lease of an edit hold.
   * @param {{ list(): { id: string, name: string, path: string }[] }} [options.projects] - the folders the host
   *   registered, by which the user knows them. A host without a registry has none.
   * @param {ProductCapabilities} [options.products] - what the built-in Apps and product plugins give the partners.
   * @param {import('./connectors.js').PartnerConnectors} [options.connectors] - the services the user connected.
   * @param {{ silenceMs?: number, offMs?: number }} [options.quickTiming] - when the primary model answers for the quick one (quick.js).
   * @param {{ afterMs: number, share: number }} [options.idleCompaction] - when a partner's own chat is compacted unasked.
   * @param {(path: string) => string | null} [options.moved] - where a path from before the user's data moved is now.
   */
  constructor({ registry, engines = [], unavailable = () => null, defaultRoute, rules, report = (error, context) => console.error(`伙伴运行时：${context}`, error), editHoldMs = EDIT_HOLD_MS, projects = { list: () => [] }, products = new ProductCapabilities(), connectors = NO_CONNECTORS, idleCompaction = IDLE_COMPACTION, quickTiming = {}, moved = () => null }) {
    this.registry = registry
    this.moved = moved
    this.quickTiming = quickTiming
    this.idleCompaction = idleCompaction
    // partnerId → the quick model's side of its chat, while this Host has used it.
    this.lanes = new Map()
    this.projects = projects
    // The settings' write service, attached once it exists; through it a partner changes itself (self-tools.js).
    this.settings = null
    // The work groups give the partners (groups/work.js), attached once it exists.
    this.groups = null
    // The tasks that begin turns at their time (schedules/schedules.js), attached once it exists.
    this.schedules = null
    // The first talk with a new user (first-talk/first-talk.js), attached once it exists.
    this.firstTalk = null
    this.greetings = null
    // Whether the partners can say something aloud, which takes a program this computer may have none of (attachSpeaker).
    this.speaks = false
    this.coming = () => []
    this.voiceModel = () => ({ phase: 'ready' })
    // Counts the requests of an account together with the groups' own (attachLimits).
    this.limits = null
    // What the Apps give the partners; a change reaches their live sessions before the next request.
    this.products = products
    this.stopProducts = products.onChange(() => this.refreshPartners())
    this.connectors = connectors
    this.stopConnectors = connectors.onChange(() => this.refreshPartners())
    this.engines = new Map(engines.map(engine => [assertEngine(engine).id, engine]))
    this.unavailable = unavailable
    // Told when an engine or a partner leaves, by whoever runs sessions of their own on them (groups/voice.js).
    this.endings = new Set()
    // Engines still closing their sessions after they detached; closing the conductor waits for them.
    this.detaching = new Set()
    this.defaultRoute = defaultRoute
    // The engine new conversations run on now, when it is not the default one (PartnerSettings.defaultModel).
    this.startEngine = null
    this.rules = rules
    this.report = report
    this.contexts = new MessageContexts({ registry, conductor: this, report })
    // What the user allowed for good, by chat.
    this.allowances = new Map()
    this.conversations = new Conversations(registry)
    this.live = new Map()
    this.opening = new Map()
    this.listeners = new Map()
    // Told of every chat's events, for what lists the chats.
    this.observers = new Set()
    // sessionId → inputId → expiry timer of an edit hold.
    this.holds = new Map()
    // chatId → the model a waiting engine switch goes to, with the name the
    // user chose it by, so the switch row needs no catalog read (B-010).
    this.switchNames = new Map()
    this.editHoldMs = editHoldMs
    // sessionId → why its queue holds; absent while the queue runs or when the reason predates this Host.
    this.holdReasons = new Map()
    this.closed = false
    for (const sessionId of registry.holdWaitingQueues()) this.holdReasons.set(sessionId, QUEUE_HOLDS.hostRestart)
  }

  /** @param {import('../groups/work.js').GroupWork} groups - told how the turns on a group's work go; it says which inputs are still wanted. */
  attachGroups(groups) { this.groups = groups }

  /**
   * From now on partners send voice messages; whoever says so makes the sound of them.
   * @param {object} [speaker]
   * @param {(chatId: string) => string[]} [speaker.coming] - the messages of a chat whose sound is still being made.
   * @param {() => { phase: string, loaded?: number, total?: number }} [speaker.model] - how the model that makes the sound stands.
   */
  attachSpeaker({ coming = this.coming, model = this.voiceModel } = {}) { Object.assign(this, { speaks: true, coming, voiceModel: model }) }

  /** @param {import('../schedules/schedules.js').Schedules} schedules - told how the turns it began go. */
  attachSchedules(schedules) { this.schedules = schedules }

  /** @param {import('../first-talk/first-talk.js').FirstTalk} firstTalk - what the default partner asks a new user; it says what a turn must know of it. */
  attachFirstTalk(firstTalk) { this.firstTalk = firstTalk }

  attachGreetings(greetings) { this.greetings = greetings }

  /**
   * @param {{ active(): boolean, acquire(request: object): Promise<import('../groups/limiter.js').Slot> }} limits - while `active`, a turn takes its
   *   place among the requests of its account; else it goes at once.
   */
  attachLimits(limits) { this.limits = limits }

  // A place for something said to a partner alone; null when nobody counts.
  enter(account, options = {}) {
    return this.limits?.active() ? this.limits.acquire({ account, lane: null, priority: 'first', atMost: ALONE_WAIT_MS, ...options }) : null
  }

  // Waits for the place of the next turn, then looks at the queue again. Work of a group's waits as long as it takes,
  // unless the user has something in line as well.
  enterTurn(state, urgent) {
    const account = this.accountOf(this.routeOf(state))
    if (state.entering?.account === account && (state.entering.urgent || !urgent)) return
    state.entering?.controller.abort()
    const entering = state.entering = { account, urgent, controller: new AbortController() }
    this.enter(account, { signal: entering.controller.signal, ...(urgent ? {} : { priority: 'normal', atMost: undefined }) }).then(slot => {
      const current = state.entering === entering && this.live.get(state.sessionId) === state
      if (current) state.entering = null
      // What keeps the session busy meanwhile (a compaction, an engine switch) looks at the queue when it is through.
      const wanted = current && !state.busy && !state.rebuilding && this.accountOf(this.routeOf(state)) === account
      if (wanted) state.slot = slot
      else slot.release({ unused: true })
      if (!current) return
      this.pump(state)
      // Not taken; the queue may have asked for another place already.
      if (!state.busy && state.slot === slot) this.leaveTurn(state, { unused: true })
    }, () => { if (state.entering === entering) state.entering = null })
  }

  leaveTurn(state, { unused = false } = {}) {
    state.entering?.controller.abort()
    state.entering = null
    state.asking.clear()
    state.slot?.release({ unused })
    state.slot = null
  }

  attachSettings(settings) {
    this.settings = settings
  }

  /**
   * What a chat is beyond its session: `partnerId` (who does it; null for a task given to nobody), the session it runs on (null while a partner's canonical session
   * is lost), whether it takes input, where its engine works and reads the
   * message files, and the store of what the user sends it.
   */
  chat(chatId) {
    if (this.registry.isTask(chatId)) {
      const task = this.registry.task(chatId)
      return {
        id: chatId, partnerId: task.partnerId, sessionId: chatId, projectId: task.projectId,
        status: task.partnerId ? this.registry.get(task.partnerId).status : 'active',
        workingDir: this.registry.taskWorkingDir(chatId),
        writableRoots: this.registry.taskWritableRoots(chatId),
        filesDir: join(this.registry.taskRoot(chatId), TASK_ENGINE_FILES), attachments: () => this.registry.taskAttachments(chatId),
      }
    }
    const partner = this.registry.get(chatId)
    const home = this.registry.home(chatId)
    const workingDir = this.registry.partnerWorkingDir(chatId)
    return {
      id: chatId, partnerId: chatId, sessionId: partner.canonicalSessionId, projectId: null, status: partner.status, workingDir,
      writableRoots: this.registry.partnerFolders(chatId),
      filesDir: join(workingDir, PARTNER_ENGINE_FILES), attachments: () => home.attachments,
    }
  }

  // The session a chat runs on; a partner whose canonical session was lost gets one back.
  sessionOf(chatId) {
    return this.chat(chatId).sessionId ?? this.registry.restoreCanonical(chatId).session.id
  }

  engine(id) {
    const engine = this.engines.get(id)
    if (!engine) throw new PartnerError('engine-unavailable', this.unavailable(id) ?? `引擎 ${id} 当前不可用`)
    return engine
  }

  // An engine joins while the conductor runs, e.g. once the host provides
  // what it needs; sessions on it open the next time they are used.
  attachEngine(engine) {
    if (this.closed) throw new PartnerError('runtime-closed', '伙伴运行时已停止')
    const id = assertEngine(engine).id
    if (this.engines.has(id)) throw new PartnerError('engine-exists', `引擎 ${id} 已经接入`)
    this.engines.set(id, engine)
    for (const lane of this.lanes.values()) lane.changed()
  }

  // An engine leaves (the host withdrew an interface it needs): its live
  // sessions end as on release, and the timeline, queue and handles stay for
  // when it is back. Inputs sent meanwhile are refused, not queued.
  detachEngine(id) {
    if (!this.engines.delete(id)) return Promise.resolve()
    for (const lane of this.lanes.values()) {
      lane.changed()
      if (lane.route?.engine === id) lane.drop()
    }
    const states = [...this.live.values()].filter(state => this.routeOf(state).engine === id)
    for (const state of states) {
      this.live.delete(state.sessionId)
      state.token = null
      this.endSteering(state)
      this.leaveTurn(state)
      this.groups?.ended(state, { outcome: 'error', error: new PartnerError('engine-unavailable', this.unavailable(id) ?? `引擎 ${id} 当前不可用`) })
      this.schedules?.ended(state, { outcome: 'error', error: new PartnerError('engine-unavailable', this.unavailable(id) ?? `引擎 ${id} 当前不可用`) })
    }
    const others = [...this.endings].map(listener => listener({ engineId: id }))
    const closing = Promise.allSettled([...others, ...states.map(state => state.handle?.close())]).finally(() => this.detaching.delete(closing))
    this.detaching.add(closing)
    return closing.then(() => {})
  }

  /**
   * @param {(leaving: { engineId?: string, partnerId?: string }) => Promise<unknown>} listener - ends what it runs on an engine, or for a partner, that leaves.
   * @returns {() => void} how to stop being told.
   */
  onEnding(listener) {
    this.endings.add(listener)
    return () => { this.endings.delete(listener) }
  }

  // Whether the engine a chat takes its next input on can take it now, and why not.
  engineStatus(chatId) {
    const { sessionId, partnerId } = this.chat(chatId)
    const { engine } = this.nextRoute(sessionId ? this.registry.session(sessionId) : { partnerId })
    if (this.engines.has(engine)) return { id: engine, available: true }
    return { id: engine, available: false, message: this.unavailable(engine) ?? `引擎 ${engine} 当前不可用` }
  }

  subscribe(chatId, listener) {
    let set = this.listeners.get(chatId)
    if (!set) this.listeners.set(chatId, set = new Set())
    set.add(listener)
    return () => set.delete(listener)
  }

  /**
   * Hears the events of every chat.
   * @param {(chatId: string, event: object) => void} listener
   * @returns {() => void} ends it
   */
  observe(listener) {
    this.observers.add(listener)
    return () => { this.observers.delete(listener) }
  }

  emit(chatId, event) {
    const told = [...this.listeners.get(chatId) ?? [], ...[...this.observers].map(observer => observed => observer(chatId, observed))]
    for (const listener of told) {
      try { listener(event) } catch (error) { this.report(error, '事件订阅者出错') }
    }
  }

  // Concurrent opens of one chat share one attempt, so a session is never started twice.
  open(chatId) {
    if (this.closed) return Promise.reject(new PartnerError('runtime-closed', '伙伴运行时已停止'))
    const pending = this.opening.get(chatId)
    if (pending) return pending
    const attempt = this.attach(chatId).finally(() => this.opening.delete(chatId))
    this.opening.set(chatId, attempt)
    return attempt
  }

  async attach(chatId) {
    const session = this.registry.session(this.sessionOf(chatId))
    const existing = this.live.get(session.id)
    if (existing) return existing
    const state = { chatId, partnerId: session.partnerId, task: session.taskKind !== null, errand: session.errand !== null, sessionId: session.id, handle: null, token: null, busy: false, turn: null, work: null, group: null, forGroup: false, slot: null, asking: new Set(), entering: null, rebuilding: null, staging: null, interactions: new Map(), answeredBy: new Map(), approvals: new Map(), steering: new Map(), steers: Promise.resolve(), failureStreak: 0, completedSeq: null, tidying: false, yielding: false, compacting: false, tidyTimer: null }
    const target = this.pendingSwitch(session)
    if (session.engineSessionId && target && !this.engines.has(session.engine)) {
      // The engine the session ran on is gone, and the user chose another: it opens there now.
      await this.replaceNative(state, 'engine-switch', target)
    } else if (session.engineSessionId) {
      try {
        state.handle = await this.engine(session.engine).resume(this.spec(state, session, this.routeFor(session)), session.engineSessionId)
        this.primeHandoff(state)
      } catch (error) {
        if (error?.code !== 'native-missing') throw error
        await this.replaceNative(state, 'native-session-recovery')
      }
    } else if (this.registry.messages(session.id).some(message => ['user', 'assistant'].includes(message.role) && !message.content.quick) && !this.registry.pendingHandoff(session.id)) {
      await this.replaceNative(state, 'migration')
    } else {
      const route = this.routeFor(session)
      const spec = this.spec(state, session, route)
      state.handle = await this.engine(route.engine).start(spec)
      const workspace = state.task ? { cwd: spec.workingDir, roots: spec.writableRoots() } : undefined
      this.registry.setEngineHandle(session.id, { engine: route.engine, engineSessionId: state.handle.id, route, workspace })
      // A conversation that changed hands already has its handoff (assign).
      this.primeHandoff(state)
    }
    this.live.set(session.id, state)
    return state
  }

  // Opens the engine session of a chat the user is about to write in, so the message need not wait for it. Only a session
  // the engine already has, on the engine the next input goes to: a new one takes its model from what the user still
  // chooses. A failure is left to the send, which tries again and says why.
  warm(chatId) {
    const { sessionId, status } = this.chat(chatId)
    if (this.closed || !sessionId || !SENDABLE_STATUSES.has(status) || this.live.has(sessionId)) return
    const session = this.registry.session(sessionId)
    if (!session.engineSessionId || this.pendingSwitch(session) || !this.engines.has(session.engine)) return
    this.open(chatId).catch(error => this.report(error, '提前打开会话失败'))
  }

  // The route a session runs on: its own, else its partner's configured one
  // (a canonical session restored after a loss has none yet), else where new conversations start now, else the default.
  routeFor(session) {
    const own = session.route ?? (session.partnerId ? primaryRoute(this.registry.capabilities(session.partnerId)) : null)
    return own ?? (this.startEngine && !session.engineSessionId && !this.defaultRoute.model ? { engine: this.startEngine } : this.defaultRoute)
  }

  // A chat nobody chose a model for runs on one that is there now: the default engine may have none, or be gone.
  async settleStart(chatId) {
    if (this.defaultRoute.model || !this.settings) return
    const { sessionId, partnerId } = this.chat(chatId)
    const session = sessionId ? this.registry.session(sessionId) : { partnerId }
    if (!session.route && !session.engineSessionId && !(partnerId && primaryRoute(this.registry.capabilities(partnerId)))) await this.settings.defaultModel()
  }

  // A route on another engine the user chose for a session that runs on one:
  // the session holds it, and moves only when its next input goes
  // (partners-plan §5.3), so choosing back and forth costs nothing. Null when
  // there is none.
  pendingSwitch(session) {
    if (!session.route || !session.pendingSwitch) return null
    const chosen = storedRoute(session.pendingSwitch)
    return chosen.engine !== session.route.engine ? chosen : null
  }

  // The route the session's next input goes to.
  nextRoute(session) {
    return this.pendingSwitch(session) ?? this.routeFor(session)
  }

  // A fresh token per native session: events from a handle that was replaced are dropped.
  spec(state, session, route) {
    const token = {}
    state.token = token
    const chat = this.chat(state.chatId)
    return {
      partnerId: state.partnerId,
      sessionId: state.sessionId,
      projectId: chat.projectId,
      // A task is named from its first words only once they are sent; its engine session is named before that.
      title: session.title || UNTITLED_TASK,
      workingDir: chat.workingDir,
      // A partner's follow its projects while the session runs; a task whose folders changed gets a new native session (workspaceChanged).
      writableRoots: () => (state.task ? chat.writableRoots : this.registry.partnerFolders(state.partnerId)),
      filesDir: chat.filesDir,
      route,
      currentRoute: () => this.routeOf(state),
      prompt: () => this.prompt(state.partnerId, state.sessionId),
      tools: this.sessionTools(state),
      skills: () => this.skillSet(state.partnerId),
      onEvent: event => {
        if (state.token !== token) return
        try { this.handle(state, route, event) } catch (error) { this.report(error, `处理引擎事件 ${event.type} 失败`) }
      },
    }
  }

  // The partner's own tools, bound when the session is composed, and the tools
  // of the Apps and connectors it has on, as they are when the engine reads them.
  // A task has none of the host's: null, so an engine mounts nothing.
  sessionTools(state) {
    if (!state.partnerId) return null
    const composed = [...partnerTools(this.registry, state.partnerId, () => this.refresh(state.partnerId), this.settings, this.conversations), ...(state.task ? [] : [clearTool(this, state), ...(this.speaks ? [voiceTool(() => this.speakerOf(state.partnerId), () => this.voiceModel(), content => this.sendVoice(state, content))] : [])])]
    return () => {
      const own = this.groups ? [...composed.map(tool => this.groups.guarded(state, tool)), ...this.groups.tools(state), ...this.schedules?.tools(state) ?? [], ...this.firstTalk?.tools(state) ?? []] : composed
      const names = new Set(own.map(tool => tool.name))
      const products = this.products.tools(this.disabledApps(state.partnerId)).filter(({ tool }) => !names.has(tool.name))
      const taken = new Set([...names, ...products.map(({ tool }) => tool.name)])
      const connected = this.connectors.tools(this.disabledConnectors(state.partnerId)).filter(({ tool }) => !taken.has(tool.name) && taken.add(tool.name))
      return [...own, ...products.map(product => this.productTool(state, product)), ...connected.map(row => this.connectorTool(state, row))]
    }
  }

  speakerOf(partnerId) { return partnerSpeaker(this.registry.capabilities(partnerId), this.registry.get(partnerId).avatar) }

  // What a partner says aloud goes to the user at once, also out of a task it does while it talks: it is no step of that task.
  sendVoice(state, content) {
    if (state.group) throw new PartnerError('not-now', '现在做的是群里交办的工作，不能给用户发语音')
    this.appendEvent({ chatId: state.chatId, sessionId: state.sessionId }, this.routeOf(state), { clientId: `spoken:${randomUUID()}`, role: 'assistant', content })
    state.spoke = true
    if (state.work) this.lanes.get(state.chatId)?.outdate()
  }

  // `state.spoke` is whether the last thing the turn did was to say something aloud. What the reply cost is kept without its words.
  afterVoice(state, { role, content }) {
    if (role === 'tool_use' && !content.name?.endsWith(VOICE_TOOL)) state.spoke = false
    if (role !== 'assistant' || !state.spoke || !isBareReply(content)) return content
    const { text: _text, ...rest } = content
    return rest
  }

  disabledApps(partnerId) {
    return disabledApps(this.registry.capabilities(partnerId))
  }

  disabledConnectors(partnerId) {
    return disabledConnectors(this.registry.capabilities(partnerId))
  }

  // An App's tool runs only in the session's running turn, and is told that
  // turn's inputs; which of them authorize a write is the App's rule. The
  // switch is read again on the call: an engine may still hold the tool from
  // before the App was switched off.
  productTool(state, { id, owner, tool }) {
    return {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
      output: tool.output,
      execute: async (args, call) => {
        call.signal?.throwIfAborted()
        if (this.disabledApps(state.partnerId).includes(id)) throw new PartnerError('app-disabled', `用户没有为你开启「${owner}」，不能操作它`)
        const { id: partnerId, name } = this.registry.get(state.partnerId)
        const approve = ({ reason, card, bind }) => this.approve(state, {
          toolName: tool.name, toolUseId: call.callId, reason, confirm: { ...card, app: id }, bind,
        }, call.signal)
        return tool.execute(args, { signal: call.signal, callId: call.callId, sessionId: state.sessionId, partner: { id: partnerId, name }, turn: call.turn(), approve })
      },
    }
  }

  // A connector's tool, under the same rules as an App's. A service the user
  // added answers for itself what it changes: unless it calls a tool read-only,
  // the user is asked first, except with full access. The host asks, because
  // the engines run every host tool without asking.
  connectorTool(state, { id, owner, trusted, tool }) {
    const { name, title, description, parameters, output, mcp } = tool
    // The session may hold this tool for long; what the service says of it counts as of the call.
    const readOnly = () => (this.connectors.tools().find(row => row.id === id && row.tool.name === name)?.tool ?? tool).readOnly
    const check = () => {
      if (this.disabledConnectors(state.partnerId).includes(id)) throw new PartnerError('connector-disabled', `用户没有为你开启连接器「${owner}」，不能使用它`)
    }
    return {
      name, description, parameters, output, mcp,
      execute: async (args, call) => {
        call.signal?.throwIfAborted()
        check()
        call.turn()
        if (!trusted && !readOnly() && !(await this.fullAccess(state))) {
          await this.approve(state, { toolName: name, reason: `通过连接器「${owner}」执行 ${title}：${approvalArguments(args)}`, toolUseId: call.callId, call: { name, arguments: args }, connector: { name: owner, title } }, call.signal)
          check()
        }
        return tool.execute(args, { signal: call.signal })
      },
    }
  }

  async fullAccess(state) {
    const route = this.routeOf(state)
    return !route.plan && route.permission === PERMISSION_FULL && permissionOf(route, await this.engine(route.engine).permissionModes()) === PERMISSION_FULL
  }

  // Asks the user on the host's behalf, in the chat like an engine's own
  // request. The call waits; ending the turn or the session answers it as cancelled.
  // `confirm` names a question whose words and buttons the clients have themselves.
  // `call` and `connector` are what the clients show of a connector's tool.
  approve(state, { toolName, reason, toolUseId, call, connector, confirm, bind }, signal) {
    signal?.throwIfAborted()
    if (this.live.get(state.sessionId) !== state) throw new PartnerError('interaction-cancelled', '这项确认已取消')
    const id = `host:${randomUUID()}`
    const route = this.routeOf(state)
    return new Promise((resolve, reject) => {
      let release
      const settle = (outcome, receipt) => {
        if (bind && outcome === 'allowed' && !receipt) throw new PartnerError('invalid-answer', '请在电脑上的确认卡里操作')
        if (!state.approvals.delete(id)) return
        release?.()
        signal?.removeEventListener('abort', cancel)
        if (outcome === 'allowed') resolve()
        else reject(new PartnerError(outcome === 'rejected' ? 'rejected' : 'interaction-cancelled', outcome === 'rejected' ? '用户没有允许这次操作，不要换个方式再试' : '这项确认已取消'))
        this.handle(state, route, { type: 'interaction-settled', id, kind: 'approval', outcome, ...(receipt ? { receipt } : {}) })
      }
      const cancel = () => settle('cancelled')
      if (bind) release = bind({ allow: data => settle('allowed', { ...data, app: confirm.app }), cancel })
      signal?.addEventListener('abort', cancel, { once: true })
      state.approvals.set(id, settle)
      this.handle(state, route, { type: 'interaction', interaction: { id, kind: 'approval', toolName, reason, toolUseId, ...(call && { call }), ...(connector && { connector }), ...(confirm ? { confirm } : {}) } })
    })
  }

  cancelApprovals(state) {
    for (const settle of [...state.approvals.values()]) settle('cancelled')
  }

  // The skills a session brings beyond the engine's shared ones: the partner's
  // own enabled skills and those of the Apps it has on. A switched-off name
  // stays off whoever ships it. A task brings none and switches none off: the
  // engine's own skills are all it has.
  skillSet(partnerId) {
    if (!partnerId) return { enabled: [], disabled: [] }
    const disabled = disabledSkills(this.registry.capabilities(partnerId))
    const own = this.registry.home(partnerId).ownSkills.list()
    const ownNames = new Set(own.map(skill => skill.name))
    const products = this.products.skills(this.disabledApps(partnerId)).filter(skill => !ownNames.has(skill.name))
    return { enabled: [...own, ...products].filter(skill => !disabled.includes(skill.name)), disabled }
  }

  // Starts a new native session for the same product session and records the
  // handoff the next input carries. The timeline, the session ID and the queue
  // stay. `route` is the route of the new native session; it is stored with
  // the new handle, so a failed start leaves the old route and handle in place.
  async replaceNative(state, reason, route = this.routeFor(this.registry.session(state.sessionId))) {
    const session = this.registry.session(state.sessionId)
    const previous = state.handle
    state.handle = null
    this.cancelApprovals(state)
    if (previous) await previous.close()
    const spec = this.spec(state, session, route)
    const handle = await this.engine(route.engine).start(spec)
    state.handle = handle
    const workspace = state.task ? { cwd: spec.workingDir, roots: spec.writableRoots() } : undefined
    this.registry.replaceEngineHandle(state.sessionId, { engine: route.engine, engineSessionId: handle.id, route, workspace })
    const handoff = this.handoff(state.sessionId, reason, state.partnerId)
    // Another engine means another model answers from now on, and the row says which (U-035).
    const answering = reason === 'engine-switch' ? { modelName: this.chosenName(state.chatId, route) ?? await this.modelName(route) } : {}
    const row = this.registry.appendMessage(state.sessionId, {
      clientId: `agent_switch:${handle.id}`, role: 'agent_switch', source: 'host', engine: route.engine,
      content: { reason, handoff: handoff.text, fromEngine: session.engine, fromEngineSessionId: session.engineSessionId, toEngineSessionId: handle.id, route, ...answering },
    })
    this.emit(state.chatId, { type: 'message', message: row })
    this.primeHandoff(state)
    return handle
  }

  // What the engine session of `partnerId` (null: the plain Agent) is told of the timeline so far. `speakerId` gave the
  // latest replies: someone else while the conversation changes hands.
  handoff(sessionId, reason, partnerId, speakerId = partnerId, { messages = this.registry.messages(sessionId), record } = {}) {
    if (!this.registry.isTask(sessionId)) return buildHandoff(messages, { reason })
    return buildHandoff(messages, { reason, subject: partnerId ? 'thread' : 'task', name: this.face(speakerId)?.name, record })
  }

  // The name the user chose a waiting switch's model by, when the switch goes to that model.
  chosenName(chatId, route) {
    const chosen = this.switchNames.get(chatId)
    this.switchNames.delete(chatId)
    const same = chosen && chosen.engine === route.engine && chosen.provider === route.provider && chosen.model === route.model
    return same && chosen.modelName ? chosen.modelName : null
  }

  // The display name of the model a route answers with, as its engine lists
  // it; the model ID when the listing fails or does not name it.
  async modelName(route) {
    try {
      const catalog = await this.engine(route.engine).catalog()
      const provider = route.provider ?? catalog.fallback?.provider
      const model = route.model ?? catalog.fallback?.model
      return catalog.sources.find(source => source.id === provider)?.models.find(row => row.id === model)?.name ?? model ?? null
    } catch {
      return route.model ?? null
    }
  }

  // A handoff is owed until a turn-opening input follows it. It is primed on
  // the native session as soon as there is one, so the next turn carries it
  // whoever opens that turn: the conductor, or another plugin handing the
  // engine an input directly (assistantMain.resolveExisting). Priming again after a Host
  // restart covers a handoff the engine dropped before any turn took it.
  primeHandoff(state) {
    const owed = this.registry.pendingHandoff(state.sessionId)
    if (owed) state.handle.prime(owed.content.handoff)
  }

  // The stored form of a user input: the user's own words, images by
  // reference to the chat's attachments, and the quoted message by excerpt.
  // A conversation it refers to is kept among the files (conversations/index.js).
  // An image is either new (`data` in base64) or one already stored (`id`).
  // `voice` marks a task the user handed over in a voice call.
  inputContent(chatId, sessionId, { text = '', images = [], files = [], quote = null, voice = false }) {
    if (typeof text !== 'string') throw new PartnerError('invalid-input', '消息必须是文字')
    if (text.length > MAX_INPUT_LENGTH) throw new PartnerError('invalid-input', `消息不能超过 ${MAX_INPUT_LENGTH} 个字符`)
    if (!Array.isArray(images) || images.length > IMAGES_PER_INPUT) throw new PartnerError('invalid-input', `一条消息最多带 ${IMAGES_PER_INPUT} 张图片`)
    if (!Array.isArray(files) || files.length > FILES_PER_INPUT) throw new PartnerError('invalid-input', `一条消息最多带 ${FILES_PER_INPUT} 个文件`)
    if (!text.trim() && images.length === 0 && files.length === 0) throw new PartnerError('invalid-input', '消息不能为空')
    const attachments = () => this.chat(chatId).attachments()
    const imageRefs = images.map(image => (typeof image?.id === 'string' ? attachments().ref(image) : attachments().save(image ?? {})))
    const fileRefs = this.conversations.files({ text, files }, attachments, chatId)
    return { text, ...(imageRefs.length ? { images: imageRefs } : {}), ...(fileRefs.length ? { files: fileRefs } : {}), ...(quote === null ? {} : { quote: this.quoteOf(sessionId, quote) }), ...(voice === true ? { voice: true } : {}) }
  }

  quoteOf(sessionId, quote) {
    const message = typeof quote?.messageId === 'string' ? this.registry.findMessageById(sessionId, quote.messageId) : null
    if (!message || !QUOTABLE_ROLES.has(message.role)) throw new PartnerError('invalid-quote', '只能引用这段对话里的消息')
    const text = typeof message.content.text === 'string' ? message.content.text : ''
    const images = message.content.images?.length ?? 0
    const files = message.content.files?.length ?? 0
    return { messageId: message.id, role: message.role, text: text.length > QUOTE_MAX_LENGTH ? `${text.slice(0, QUOTE_MAX_LENGTH)}…` : text, ...(images ? { images } : {}), ...(files ? { files } : {}) }
  }

  assertSendable(chatId) {
    const { status } = this.chat(chatId)
    if (!SENDABLE_STATUSES.has(status)) {
      throw new PartnerError('partner-unavailable', status === 'paused' ? '伙伴已暂停，恢复后才能发送' : '伙伴当前不能接收消息')
    }
  }

  async writable(chatId) {
    this.assertSendable(chatId)
    return this.open(chatId)
  }

  // Sending queues the input before the engine session is even open, so it
  // is kept (and shown) however long opening takes or if it fails (pumpChat);
  // it is dispatched at once when the session is idle. A voice task fails with
  // the opening, since its call waits for the turn. With no engine to run the
  // session at all, the input is refused instead.
  async send(chatId, input) {
    const { sessionId, ...sent } = await this.enqueue(chatId, input)
    const failure = await this.pumpChat(chatId, sessionId)
    if (failure && input.voice) throw failure
    return sent
  }

  // Keeps an input for the chat's session. A held queue keeps earlier
  // inputs from going out unasked; a send into a held queue with nothing else
  // waiting is the user carrying on, so it goes. `timeZone` is the zone of the
  // device the input was written on (time-zone.js).
  async enqueue(chatId, { text, images, files, quote, voice, timeZone, clientId = randomUUID() }) {
    if (this.closed) throw new PartnerError('runtime-closed', '伙伴运行时已停止')
    this.assertSendable(chatId)
    const zone = inputTimeZone(timeZone)
    const sessionId = this.sessionOf(chatId)
    await this.settleStart(chatId)
    const route = this.nextRoute(this.registry.session(sessionId))
    const engine = this.engine(route.engine)
    if (!route.model) {
      const catalog = await engine.catalog()
      if (!catalog.fallback) throw new PartnerError('model-unavailable', '还没有可用的模型：先在输入框下方选一个模型，或到设置的「模型引擎」里添加')
    }
    const content = this.inputContent(chatId, sessionId, { text, images, files, quote, voice })
    const { duplicate } = this.registry.enqueueInput(sessionId, { clientId, content, timeZone: zone })
    if (!duplicate) {
      const { paused, inputs } = this.registry.queue(sessionId)
      if (paused && inputs.length === 1 && !this.turnUnderWay(this.liveOf(chatId))) this.setPaused(sessionId, false)
      this.emit(chatId, { type: 'queue', queue: this.queue(chatId) })
    }
    return { sessionId, clientId, duplicate }
  }

  // What the user writes in a chat. With quick replies on, the message enters
  // the timeline at once and the quick model answers it; else it is sent, and
  // resolves once the message is kept: the user goes on writing while the session opens.
  async converse(chatId, input) {
    if (!this.quickActive(chatId)) {
      const { sessionId, ...sent } = await this.enqueue(chatId, input)
      void this.pumpChat(chatId, sessionId)
      return sent
    }
    const { text, images, files, quote, timeZone, clientId = randomUUID() } = input
    const zone = inputTimeZone(timeZone)
    const sessionId = this.sessionOf(chatId)
    if (this.registry.findMessage(sessionId, clientId)) return { clientId, duplicate: true }
    const content = { ...this.inputContent(chatId, sessionId, { text, images, files, quote }), quick: true }
    const message = this.registry.appendMessage(sessionId, { clientId, role: 'user', content, source: 'user' })
    this.emit(chatId, { type: 'message', message })
    // Ready by the time there is something to do; a failure shows when there is.
    this.open(chatId).catch(error => this.report(error, '打开工作模型的会话失败'))
    this.lane(chatId).take(message, zone)
    return { clientId, duplicate: false }
  }

  lane(partnerId) {
    let lane = this.lanes.get(partnerId)
    if (!lane || lane.closed) this.lanes.set(partnerId, lane = new QuickLane(this, partnerId, this.quickTiming))
    return lane
  }

  // Whether the quick model answers what the user writes next. An ordinary turn
  // under way or waiting (a voice task, one from before the switch) comes first.
  quickActive(chatId) {
    if (this.closed || this.registry.isTask(chatId) || !quickModel(this.registry.capabilities(chatId)).enabled) return false
    if (this.firstTalk && !this.firstTalk.light(chatId)) return false
    const { status, sessionId } = this.chat(chatId)
    if (!SENDABLE_STATUSES.has(status) || !sessionId || this.lanes.get(chatId)?.off) return false
    if (!this.engines.has(this.nextRoute(this.registry.session(sessionId)).engine)) return false
    const { inputs } = this.registry.queue(sessionId)
    return inputs.every(input => input.content.handed) && (!this.turnUnderWay(this.liveOf(chatId)) || this.onWork(chatId))
  }

  // Opens the quick model's session before the user writes, where it is the one to answer.
  warmQuick(chatId) {
    if (this.quickActive(chatId)) this.lane(chatId).warm()
  }

  turnUnderWay(state) {
    return Boolean(state && !state.tidying && (state.busy || state.rebuilding || state.handle?.running))
  }

  // Whether the older history is being summed up while somebody waits for it. Done unasked it shows nowhere, until the
  // user writes and has to wait for it to stop.
  compacting(chatId) {
    const state = this.liveOf(chatId)
    return Boolean(state && (state.compacting || state.turn === 'compaction' && (!state.tidying || state.yielding)))
  }

  // Whether what the primary model is busy with is a task, one still being delivered included.
  onWork(chatId) {
    const state = this.liveOf(chatId)
    if (!this.turnUnderWay(state)) return false
    return state.turn === 'work' || Boolean(state.turn === null && this.registry.queue(state.sessionId).inputs[0]?.content.handed)
  }

  // Whether the chat is being answered: by the quick model, or by an ordinary turn. A task under way is not a reply.
  replying(chatId) {
    if (this.lanes.get(chatId)?.busy) return true
    const departing = this.departing(chatId)
    return departing ? !departing.input.content.handed : this.turnUnderWay(this.liveOf(chatId)) && !this.onWork(chatId)
  }

  runningWork(chatId) {
    return this.liveOf(chatId)?.work ?? null
  }

  // The tasks of a chat: the one under way with its newest steps, then those that wait for it. A queue on hold shows
  // what waits itself, with the way to go on.
  work(chatId) {
    const state = this.liveOf(chatId)
    const { paused, inputs } = this.registry.queue(this.sessionIdOf(chatId))
    return [
      ...(state?.work ? [{ ...state.work, waiting: this.waitingFor(chatId), steps: this.registry.workRows(state.sessionId, state.work.id, WORK_STEPS).filter(row => !['work', 'group-work', 'request-answer', 'schedule-fired'].includes(row.content.kind)) }] : []),
      ...(paused ? [] : inputs.filter(input => input.content.handed && !state?.steering.has(input.id)).map(input => ({ id: input.id, text: input.content.handed.text, messageId: input.content.handed.messageIds.at(-1) }))),
    ]
  }

  // The quick model found something to do in these messages: they wait for the primary model like any input.
  startWork(partnerId, batch) {
    const sessionId = this.sessionIdOf(partnerId)
    const { ahead, paused } = this.handOver(partnerId, sessionId, batch)
    if (paused) return { started: false, note: '前面有暂停的事，这件排在它们后面。告诉用户点「继续发送」才会接着做。' }
    return ahead ? { started: false, note: `前面还有 ${ahead} 件，做完就轮到这件。现在简短回应用户。` } : { started: true, note: '已经开始做。现在简短回应用户。' }
  }

  // Puts in line work a group gave the partner (groups/work.js), what became of a request of its (system/requests.js), or a scheduled task whose time has come (schedules/schedules.js). As in enqueue(), a held queue with nothing else in it goes on.
  takeGroupWork(chatId, sessionId, { clientId, content, timeZone }) {
    if (this.closed) throw new PartnerError('runtime-closed', '伙伴运行时已停止')
    this.registry.enqueueInput(sessionId, { clientId, content, timeZone })
    const { paused, inputs } = this.registry.queue(sessionId)
    if (paused && inputs.length === 1 && !this.turnUnderWay(this.liveOf(chatId))) this.setPaused(sessionId, false)
    this.emit(chatId, { type: 'queue', queue: this.queue(chatId) })
    void this.pumpChat(chatId, sessionId)
  }

  handOver(partnerId, sessionId, batch, { next = false } = {}) {
    const { messageIds, shown, content } = handedContent(batch.map(({ message }) => message), modelText)
    const { input } = this.registry.enqueueInput(sessionId, { clientId: `work:${randomUUID()}`, content: { ...content, handed: { messageIds, text: shown } }, timeZone: batch.at(-1).timeZone, next })
    const queue = this.registry.queue(sessionId)
    // As in send(): with nothing else held back, the user is carrying on.
    if (queue.paused && queue.inputs.length === 1) this.setPaused(sessionId, false)
    const ahead = queue.inputs.findIndex(row => row.id === input.id) + (this.onWork(partnerId) && this.runningWork(partnerId) ? 1 : 0)
    this.emit(partnerId, { type: 'queue', queue: this.queue(partnerId) })
    this.pumpChat(partnerId, sessionId)
    return { input, ahead, paused: this.registry.queue(sessionId).paused }
  }

  // Sends on what waits, opening the session first if it is not. One that cannot open holds the queue, says why (in the
  // timeline, or as the reason of the hold while another program has the session) and resolves with the error.
  async pumpChat(chatId, sessionId) {
    let state = this.liveOf(chatId)
    try {
      if (!state) {
        const opening = this.open(chatId)
        this.emit(chatId, { type: 'queue', queue: this.queue(chatId) })
        state = await opening
      }
    } catch (error) {
      this.report(error, '打开工作模型的会话失败')
      if (this.dropHostInput(chatId, sessionId, error)) return error
      if (error?.code === QUEUE_HOLDS.threadInUse) {
        this.setQueueHold(chatId, sessionId, true, QUEUE_HOLDS.threadInUse)
        return error
      }
      const route = this.routeFor(this.registry.session(sessionId))
      this.appendEvent({ chatId, sessionId }, route, { clientId: `send-failed:${randomUUID()}`, role: 'error', content: { kind: 'send-failed', clientId: null, message: error?.message ?? String(error) } })
      this.setQueueHold(chatId, sessionId, true, QUEUE_HOLDS.deliveryFailed)
      return error
    }
    this.pump(state)
    return null
  }

  // What a task could not hand to an engine session another program holds, and the timeline before it: the inputs that
  // wait, or the message whose turn was refused.
  refusedInputs(taskId) {
    const messages = this.registry.messages(taskId)
    const { inputs } = this.registry.queue(taskId)
    if (this.holdReasons.get(taskId) === QUEUE_HOLDS.threadInUse && inputs.length) return { inputs, messages }
    const last = messages.at(-1)
    if (last?.content.kind !== 'turn-failed' || last.content.code !== QUEUE_HOLDS.threadInUse) throw new PartnerError('not-held', '这个对话没有被其他程序占用')
    const at = messages.findLastIndex(message => message.role === 'user' || ['group-work', 'conversation-opened', 'schedule-fired'].includes(message.content.kind))
    if (messages[at].content.kind === 'schedule-fired') throw new PartnerError('scheduled', '这是定时任务到点要做的事，在定时任务里重新执行')
    if (messages[at].content.kind === 'conversation-opened') throw new PartnerError('conversation-opened', '这是伙伴自己开的对话，请直接发一条消息让它接着做')
    if (messages[at].role !== 'user') throw new PartnerError('group-work', '这是群里交办的工作，回到群里重新交办')
    return { inputs: [{ clientId: messages[at].clientId, content: messages[at].content }, ...inputs], messages: messages.slice(0, at) }
  }

  // Another program holds the task's engine session, so the work goes on in a new conversation in the same place, on the
  // same route and with the same partner. It is told the history and where the full record is, and takes what waits; the
  // original keeps its engine session, and each names the other in its timeline.
  async continueInNew(taskId) {
    this.registry.task(taskId)
    this.assertSendable(taskId)
    this.refusedInputs(taskId)
    const { engine, engineSessionId } = this.registry.session(taskId)
    let record = null
    try {
      record = await this.engine(engine).record?.(engineSessionId) ?? null
    } catch (error) {
      this.report(error, '查找原对话的记录失败')
    }
    const { id, note, first } = this.registry.db.transaction(() => {
      const from = this.registry.task(taskId)
      const { inputs, messages } = this.refusedInputs(taskId)
      const route = this.nextRoute(from)
      const task = this.registry.createTask({ kind: from.taskKind, projectId: from.projectId, title: continuedTitle(from.title), route, errand: from.errand })
      if (from.partnerId) this.registry.assignTask(task.id, from.partnerId)
      const note = this.registry.appendMessage(taskId, { role: 'notice', source: 'host', engine: route.engine, content: { kind: 'continued-in', chatId: task.id, title: task.title } })
      const handoff = this.handoff(taskId, 'continued', from.partnerId, from.partnerId, { messages, record }).text
      const first = this.registry.appendMessage(task.id, { role: 'agent_switch', source: 'host', engine: route.engine, content: { reason: 'continued', from: { chatId: taskId, title: from.title }, handoff, route } })
      const [source, target] = [this.chat(taskId).attachments(), this.chat(task.id).attachments()]
      for (const { id: inputId, clientId, content, timeZone } of inputs) {
        for (const image of content.images ?? []) target.save({ ...image, data: source.read(image) })
        for (const file of content.files ?? []) target.saveFile({ ...file, data: source.readFile(file).toString('base64') })
        this.registry.enqueueInput(task.id, { clientId, content, timeZone })
        this.registry.removeInput(taskId, inputId)
      }
      return { id: task.id, note, first }
    })
    this.emit(taskId, { type: 'message', message: note })
    this.setQueueHold(taskId, taskId, false)
    this.emit(id, { type: 'message', message: first })
    void this.pumpChat(id, id)
    return { id }
  }

  // The user said more about the task under way. An engine that takes nothing into a running turn does it right after.
  addToWork(partnerId, batch) {
    const state = this.liveOf(partnerId)
    if (!state?.work) throw new PartnerError('no-work', '现在没有正在做的事。要做就用 start_work')
    const { input } = this.handOver(partnerId, state.sessionId, batch, { next: true })
    if (!this.canSteer(state)) return { added: false, note: '这件做完后会接着处理这条补充。现在简短回应用户。' }
    this.steerQueued(partnerId, input.id).catch(error => this.report(error, '补充没有送达'))
    return { added: true, note: '补充已经带到。现在简短回应用户。' }
  }

  // Stops a task by its place in what the quick model was told: 0 is the one under way.
  async stopWorkAt(partnerId, index) {
    const sessionId = this.sessionIdOf(partnerId)
    const waiting = this.registry.queue(sessionId).inputs.filter(input => input.content.handed && !this.isSteering(sessionId, input.id))
    const task = index === 0 ? this.runningWork(partnerId) : waiting[index - 1] && { id: waiting[index - 1].id, text: waiting[index - 1].content.handed.text }
    if (!task) throw new PartnerError('no-work', index === 0 ? '现在没有正在做的事' : '没有排在这个位置的事')
    await this.stopWork(partnerId, task.id)
    return { stopped: task.text }
  }

  // The user's stop on one task; the others go on.
  async stopWork(chatId, workId) {
    if (this.runningWork(chatId)?.id === workId) return { stopped: (await this.interrupt(chatId, { holdQueue: false })).interrupted }
    return { stopped: this.removeQueued(chatId, workId).removed }
  }

  // The primary model answers messages the quick one could not. While it is on a task they wait as one.
  takeOver(partnerId, batch, tell) {
    const sessionId = this.sessionIdOf(partnerId)
    const route = this.routeFor(this.registry.session(sessionId))
    if (tell) this.appendEvent({ chatId: partnerId, sessionId }, route, { clientId: `quick-unavailable:${randomUUID()}`, role: 'notice', source: 'host', content: { kind: 'quick-unavailable', quick: true } })
    if (this.onWork(partnerId) || this.registry.queue(sessionId).inputs.length) {
      this.handOver(partnerId, sessionId, batch)
      return
    }
    const { messageIds, content } = handedContent(batch.map(({ message }) => message), modelText)
    this.registry.enqueueInput(sessionId, { clientId: `relay:${randomUUID()}`, content: { ...content, relay: { messageIds } }, timeZone: batch.at(-1).timeZone })
    if (this.registry.queue(sessionId).paused) this.setPaused(sessionId, false)
    this.pumpChat(partnerId, sessionId)
  }

  // A row of the quick model's turn.
  appendQuick(partnerId, route, { content, ...row }) {
    this.appendEvent({ chatId: partnerId, sessionId: this.sessionIdOf(partnerId) }, route, { ...row, content: { ...content, quick: true } })
  }

  quickAnswered(partnerId) {
    const state = this.liveOf(partnerId)
    if (state) state.completedSeq = this.latestSeq(state.sessionId)
  }

  // The quick model is done for now: an ordinary input that waited for it goes.
  quickIdle(partnerId) {
    const state = this.liveOf(partnerId)
    if (state) this.pump(state)
  }

  quickChanged(partnerId) {
    this.lanes.get(partnerId)?.changed()
  }

  dropLane(partnerId) {
    const lane = this.lanes.get(partnerId)
    this.lanes.delete(partnerId)
    return lane?.stop() ?? false
  }

  // What the partner can do beyond talking, by the names the user knows it under; an App's says what it is for.
  abilities(partnerId) {
    const off = { apps: this.disabledApps(partnerId), connectors: this.disabledConnectors(partnerId) }
    return {
      apps: this.products.offered(off.apps),
      connectors: this.connectors.list().filter(row => !off.connectors.includes(row.id)).map(row => row.name),
      skills: this.skillSet(partnerId).enabled.map(skill => skill.name),
      speaks: this.speaks,
    }
  }

  words(content) { return modelText(content) }

  // Holding or resuming a queue, with the reason a hold is reported under.
  setPaused(sessionId, paused, reason = null) {
    if (paused && reason) this.holdReasons.set(sessionId, reason)
    if (!paused) this.holdReasons.delete(sessionId)
    this.registry.setQueuePaused(sessionId, paused)
  }

  // Holds or resumes the queue of a chat and tells its clients.
  setQueueHold(chatId, sessionId, paused, reason) {
    this.setPaused(sessionId, paused, reason)
    this.emit(chatId, { type: 'queue', queue: this.queue(chatId) })
  }

  // Changes an input that still waits in the queue and ends its edit hold.
  editQueued(chatId, inputId, { text, images, files, quote }) {
    const sessionId = this.sessionIdOf(chatId)
    if (this.isSteering(sessionId, inputId)) throw new PartnerError('input-sent', '这条消息已经发出')
    const { handed, group, answered, opened, scheduled } = this.registry.queue(sessionId).inputs.find(row => row.id === inputId)?.content ?? {}
    if (group || answered) throw new PartnerError('group-work', '这是群里交办的工作，不能在这里改')
    if (opened) throw new PartnerError('conversation-opened', '这是伙伴开对话时要做的事，不能改，可以直接再发一条')
    if (scheduled) throw new PartnerError('scheduled', '这是定时任务到点要做的事，不能在这里改')
    // A task stays one: its message is in the timeline already.
    const content = this.inputContent(chatId, sessionId, { text, images, files, quote })
    const input = this.registry.updateInput(sessionId, inputId, handed ? { ...content, handed: { ...handed, text: content.text } } : content)
    if (!input) throw this.leftQueue(sessionId, inputId)
    this.emit(chatId, { type: 'queue', queue: this.queue(chatId) })
    this.unhold(sessionId, inputId)
    return input
  }

  // An input the user is editing is not dispatched, and nothing queued after
  // it overtakes it, so it goes out as edited and in its place. The hold is a
  // lease: the editor renews it while editing; it ends with the edit, the
  // input's deletion, or when the editor stops renewing.
  holdQueued(chatId, inputId) {
    const sessionId = this.sessionIdOf(chatId)
    if (this.isSteering(sessionId, inputId)) throw new PartnerError('input-sent', '这条消息已经发出')
    if (!this.registry.queue(sessionId).inputs.some(input => input.id === inputId)) throw this.leftQueue(sessionId, inputId)
    let held = this.holds.get(sessionId)
    if (!held) this.holds.set(sessionId, held = new Map())
    clearTimeout(held.get(inputId))
    const timer = setTimeout(() => this.unhold(sessionId, inputId), this.editHoldMs)
    timer.unref?.()
    held.set(inputId, timer)
    return { heldMs: this.editHoldMs }
  }

  releaseQueued(chatId, inputId) {
    return { released: this.unhold(this.sessionIdOf(chatId), inputId) }
  }

  isHeld(sessionId, inputId) {
    return this.holds.get(sessionId)?.has(inputId) ?? false
  }

  unhold(sessionId, inputId) {
    const held = this.holds.get(sessionId)
    if (!held?.has(inputId)) return false
    clearTimeout(held.get(inputId))
    held.delete(inputId)
    if (held.size === 0) this.holds.delete(sessionId)
    const state = this.live.get(sessionId)
    if (state) this.pump(state)
    return true
  }

  // Why an input is no longer queued: a dispatched input keeps its id in the timeline.
  leftQueue(sessionId, inputId) {
    return this.registry.findMessageById(sessionId, inputId)
      ? new PartnerError('input-sent', '这条消息已经发出')
      : new PartnerError('not-found', '这条消息已被删除')
  }

  // Whether a turn runs, an input is on its way to the engine, or the quick model answers.
  activity(chatId) {
    return { running: this.turnUnderWay(this.liveOf(chatId)) || Boolean(this.departing(chatId) || this.lanes.get(chatId)?.busy) }
  }

  // The first input when it waits for nothing but its own delivery, and what that is at: the engine session opens for it
  // (`opening`, a session made anew included) or the engine takes in its attachments (`staging`).
  departing(chatId) {
    const { sessionId } = this.chat(chatId)
    if (!sessionId) return null
    const { paused, inputs: [input] } = this.registry.queue(sessionId)
    if (paused || !input || this.isHeld(sessionId, input.id)) return null
    const state = this.live.get(sessionId)
    if (this.opening.has(chatId) || state?.rebuilding) return { input, at: 'opening' }
    return state?.staging === input.id ? { input, at: 'staging' } : null
  }

  // A new input for the running turn: queued like any other, then steered. One
  // the turn does not take stays queued and goes after it; with no turn to
  // take it, it is an ordinary send.
  async steer(chatId, { text, images, files, quote, timeZone, clientId = randomUUID() }) {
    if (this.quickActive(chatId)) return this.converse(chatId, { text, images, files, quote, timeZone, clientId })
    const zone = inputTimeZone(timeZone)
    const state = await this.writable(chatId)
    if (!this.canSteer(state)) return this.send(chatId, { text, images, files, quote, timeZone: zone, clientId })
    const content = this.inputContent(chatId, state.sessionId, { text, images, files, quote })
    const { input, duplicate } = this.registry.enqueueInput(state.sessionId, { clientId, content, timeZone: zone })
    if (duplicate) return { clientId, duplicate }
    await this.steerQueued(chatId, input.id).catch(error => this.report(error, '插话没有送达'))
    return { clientId, duplicate }
  }

  canSteer(state) {
    return Boolean(state && !state.rebuilding && state.turn !== 'compaction' && state.handle?.running && this.engine(this.routeOf(state).engine).capabilities.steer)
  }

  isSteering(sessionId, inputId) {
    return this.live.get(sessionId)?.steering.has(inputId) ?? false
  }

  // Hands a waiting input to the running turn. It stays in the queue, marked,
  // until the engine reports that the model reads it (`steered`), and enters
  // the timeline only then, after what the model said before it. So an input
  // the turn never reads (refused, stopped, failed, a Host restart) is still
  // in its place and goes on like any other: none is lost or sent twice.
  // Inputs reach the engine in the order they were steered. A voice task keeps
  // its own turn, whose reply is its conclusion (voice-port.js).
  async steerQueued(chatId, inputId) {
    this.assertSendable(chatId)
    const sessionId = this.sessionIdOf(chatId)
    const input = this.registry.queue(sessionId).inputs.find(row => row.id === inputId)
    if (!input) throw this.leftQueue(sessionId, inputId)
    const state = this.live.get(sessionId)
    if (this.isSteering(sessionId, inputId)) return { steering: true }
    if (this.isHeld(sessionId, inputId)) throw new PartnerError('input-held', '这条消息正在编辑，保存后才能立即发送')
    if (input.content.voice || input.content.group || input.content.answered || input.content.opened || input.content.scheduled || !this.canSteer(state)) throw new PartnerError('steer-unavailable', '现在不能立即发送，这条消息会按顺序发送')
    const mark = {}
    state.steering.set(inputId, mark)
    this.emit(chatId, { type: 'queue', queue: this.queue(chatId) })
    const delivery = state.steers.then(() => this.deliverSteer(state, input, mark))
    state.steers = delivery.catch(() => {})
    return delivery
  }

  async deliverSteer(state, input, mark) {
    const { handle } = state
    // The turn may end while attachments are staged or the engine answers; the input then goes on from the queue.
    const waits = () => state.handle === handle && state.steering.get(input.id) === mark
    if (!waits()) return { steering: false }
    try {
      const { images, files } = input.content
      const staged = images?.length || files?.length ? await this.stageAttachments(state, handle, input) : null
      if (!waits()) return { steering: false }
      // What was said in a call leads the first input after it, not each one that waits to be read.
      const lead = state.steering.keys().next().value === input.id ? this.lead(state.sessionId, input) : ''
      mark.context = () => this.sentWith(state, input, lead)
      await handle.steer({ clientId: input.clientId, text: lead + modelText(input.content), ...(staged ? { staged } : {}), ...(input.timeZone ? { timeZone: input.timeZone } : {}) })
      return { steering: waits() }
    } catch (error) {
      if (!waits()) return { steering: false }
      state.steering.delete(input.id)
      this.emit(state.chatId, { type: 'queue', queue: this.queue(state.chatId) })
      throw new PartnerError('steer-refused', `没能立即发送，消息还在队列里：${error?.message ?? error}`)
    }
  }

  // The model reads a steered input from here on.
  steerRead(state, route, clientId) {
    const message = this.registry.takeSteered(state.sessionId, clientId, { engine: route.engine, work: state.work?.id })
    if (!message) return
    state.spoke = false
    const context = state.steering.get(message.id)?.context
    if (context) this.keepContext(state, message, context)
    state.steering.delete(message.id)
    this.emit(state.chatId, { type: 'message', message })
    this.emit(state.chatId, { type: 'queue', queue: this.queue(state.chatId) })
  }

  // The turn is over: what it did not read waits in the queue like any other input.
  endSteering(state) {
    if (state.steering.size === 0) return
    state.steering.clear()
    this.emit(state.chatId, { type: 'queue', queue: this.queue(state.chatId) })
  }

  routeOf(state) { return this.routeFor(this.registry.session(state.sessionId)) }

  // Ends the running turn. A turn runs whether the conductor dispatched it or
  // the engine is still busy with one that was not (a rebuild in flight is not
  // a turn). The chat's stop button and pausing the partner hold the queue
  // until it is resumed; withdrawing one task (`holdQueue: false`, a cancelled
  // voice task) lets what waits behind it go on. While the session still
  // opens for an input there is no turn to end: holding the queue keeps it back.
  async interrupt(chatId, { holdQueue = true } = {}) {
    const state = this.liveOf(chatId)
    if (holdQueue && this.departing(chatId)?.at === 'opening') {
      this.setQueueHold(chatId, this.sessionIdOf(chatId), true, QUEUE_HOLDS.stopped)
      return { interrupted: true }
    }
    if (state?.tidying && !state.yielding) {
      state.handle.interrupt()
      return { interrupted: false }
    }
    if (!state?.handle || !(state.busy || state.handle.running)) return { interrupted: false }
    if (holdQueue) this.setQueueHold(chatId, state.sessionId, true, QUEUE_HOLDS.stopped)
    this.cancelApprovals(state)
    state.handle.interrupt()
    return { interrupted: true }
  }

  // The user's context compaction, between turns. An engine that compacts its
  // own context does it in place (the native session stays); any other has
  // its context rebuilt from the timeline. Queued inputs wait meanwhile, and
  // the chat shows it running so that it can be stopped.
  async compact(chatId) {
    const session = this.registry.session(this.sessionIdOf(chatId))
    if (!session.engineSessionId && !this.liveOf(chatId)) return { compacted: false }
    const state = await this.open(chatId)
    if (state.busy || state.rebuilding || state.handle?.running) throw new PartnerError('busy', '这一轮还没结束，结束后再压缩')
    const route = this.routeOf(state)
    if (!this.engine(route.engine).capabilities.nativeCompaction) {
      await this.rebuild(chatId, { reason: 'compact' })
      return { compacted: true }
    }
    return this.compactNative(state)
  }

  // `tidying`: nobody asked for it, so nothing of it shows and the next input stops it (pump).
  async compactNative(state, { tidying = false } = {}) {
    const { chatId, handle } = state
    const route = this.routeOf(state)
    const note = (id, kind) => { if (!tidying) this.appendEvent(state, route, { clientId: `${id}:${randomUUID()}`, role: 'notice', source: 'host', content: { kind } }) }
    Object.assign(state, { busy: true, turn: 'compaction', tidying })
    if (!tidying) this.emit(chatId, { type: 'status', running: true })
    try {
      const { compacted } = await handle.compact()
      if (compacted && this.stillOn(state, handle)) note('compacted', 'compacted')
      return { compacted }
    } catch (error) {
      // The chat was cleared or closed meanwhile.
      if (!this.stillOn(state, handle)) return { compacted: false }
      // A stop ends it like a stopped turn: noted in the timeline, not an error.
      if (error?.code === 'compaction-cancelled') {
        note('compaction-stopped', 'interrupted')
        return { compacted: false, stopped: true }
      }
      throw new PartnerError('compaction-failed', `上下文压缩失败：${error?.message ?? error}`)
    } finally {
      const shown = !tidying || state.yielding
      Object.assign(state, { busy: false, turn: null, tidying: false, yielding: false })
      if (shown && this.stillOn(state, handle)) this.emit(chatId, tidying ? { type: 'compacting', running: false } : { type: 'status', running: false })
      this.pump(state)
    }
  }

  // Sums up a partner's own chat while the user is away, so that it need not happen while they wait.
  tidyLater(state) {
    clearTimeout(state.tidyTimer)
    if (state.task) return
    state.tidyTimer = setTimeout(() => {
      this.tidy(state).catch(error => this.report(error, '空闲时压缩上下文失败'))
    }, this.idleCompaction.afterMs)
    state.tidyTimer.unref?.()
  }

  async tidy(state) {
    if (this.closed || this.live.get(state.sessionId) !== state || this.limits?.active() || this.completedRevision(state.chatId) === null) return
    const { used = 0, window = 0 } = state.handle.contextUse ?? {}
    if (!window || used < window * this.idleCompaction.share || !this.engine(this.routeOf(state).engine).capabilities.nativeCompaction) return
    await this.compactNative(state, { tidying: true })
  }

  // The user comes before the tidying: it stops, and the input goes as soon as the engine is free (compactNative).
  giveWay(state) {
    const { paused, inputs: [input] } = this.registry.queue(state.sessionId)
    if (state.yielding || paused || !input || this.isHeld(state.sessionId, input.id)) return
    state.yielding = true
    state.handle.interrupt()
    this.emit(state.chatId, { type: 'compacting', running: true })
  }

  /** Refuses while the partner's own chat holds work of a group's: the group still waits for what stands there. */
  assertClearable(chatId) {
    if (this.registry.isTask(chatId)) throw new PartnerError('access-denied', '只有和伙伴的聊天可以清空')
  }

  // Begins a partner's own chat anew: its messages, its queue and what was kept for them go, and so does the engine's
  // context, of which nothing is handed on. Whatever runs stops. The partner itself (memory, profile, files, model)
  // stays. The engine keeps its own record of the old session, as when a partner is deleted. Settles once the chat is
  // empty, without waiting for the engine to close: a tool of the turn that ends here may have asked for it.
  async clear(chatId) {
    this.assertClearable(chatId)
    const sessionId = this.sessionOf(chatId)
    for (let pending; (pending = this.opening.get(chatId) ?? this.live.get(sessionId)?.rebuilding);) await pending.catch(() => {})
    this.assertClearable(chatId)
    this.dropLane(chatId)
    const state = this.live.get(sessionId)
    const handle = state?.handle
    const running = this.turnUnderWay(state)
    if (state) {
      clearTimeout(state.tidyTimer)
      this.leaveTurn(state)
      this.cancelApprovals(state)
      state.steering.clear()
      this.live.delete(sessionId)
      Object.assign(state, { token: null, handle: null })
    }
    this.dropHolds(sessionId)
    this.holdReasons.delete(sessionId)
    this.registry.clearSession(sessionId, { route: this.nextRoute(this.registry.session(sessionId)) })
    try {
      this.contexts.forget(chatId)
      this.allowances.delete(chatId)
      this.allowed(chatId).remove(this.allowed(chatId).list())
      this.registry.dropUnusedAttachments(chatId)
    } catch (error) { this.report(error, '清理聊天的附件失败') }
    // Whoever waits for the turn hears that it is over.
    if (running) this.emit(chatId, { type: 'turn-end', outcome: 'interrupted' })
    this.emit(chatId, { type: 'cleared' })
    if (handle) {
      const closing = Promise.resolve(handle.close()).catch(error => this.report(error, '关闭引擎会话失败')).finally(() => this.detaching.delete(closing))
      this.detaching.add(closing)
    }
    return { cleared: true }
  }

  // The inputs waiting for the chat's session, why they wait when the queue
  // holds, and whether the engine it runs on takes inputs into a running turn
  // (`steerable`). An input handed to the running turn and not read yet is
  // marked `steering`, and one on its way to the engine says what that is at
  // (`departing`); neither waits for its turn. What answers a message already in the timeline, or lets a plan go ahead, shows
  // only while the queue is on hold, with the way to go on (see work()).
  queue(chatId) {
    const sessionId = this.sessionIdOf(chatId)
    const { paused, inputs } = this.registry.queue(sessionId)
    const { engine } = this.routeFor(this.registry.session(sessionId))
    const said = ({ content }) => Boolean(content.handed || content.relay || content.approved || content.group || content.answered || content.opened || content.scheduled)
    const departing = this.departing(chatId)
    const marked = input => {
      if (this.isSteering(sessionId, input.id)) return { ...input, steering: true }
      return departing?.input.id === input.id ? { ...input, departing: departing.at } : input
    }
    // What the model is told of an approved plan is the whole plan; the user sees what they pressed.
    const shown = input => input.content.approved ? { ...input, content: { text: '执行计划', approved: input.content.approved } }
      : input.content.answered ? { ...input, content: { text: `${ABILITIES[input.content.answered.ability].name}「${input.content.answered.name}」的结果`, answered: input.content.answered, ...(input.content.handed ? { handed: input.content.handed } : {}) } }
      : input.content.opened ? { ...input, content: { text: input.content.opened.title, opened: input.content.opened } }
      : input.content.scheduled ? { ...input, content: { text: input.content.scheduled.title, scheduled: input.content.scheduled, ...(input.content.handed ? { handed: input.content.handed } : {}) } }
      : input.content.group ? { ...input, content: { text: input.content.summary, group: input.content.group, ...(input.content.handed ? { handed: input.content.handed } : {}) } } : input
    const starting = departing?.input.content.approved
    return {
      paused, inputs: inputs.map(marked).filter(input => !said(input) || paused && !input.steering).map(shown),
      ...(starting && { starting: { planId: starting.planId, at: departing.at } }),
      reason: paused ? this.holdReasons.get(sessionId) ?? null : null,
      steerable: !departing && this.liveOf(chatId)?.turn !== 'compaction' && (this.engines.get(engine)?.capabilities.steer ?? false),
    }
  }

  removeQueued(chatId, inputId) {
    const sessionId = this.sessionIdOf(chatId)
    if (this.isSteering(sessionId, inputId)) return { removed: false }
    const input = this.registry.queue(sessionId).inputs.find(row => row.id === inputId)
    const removed = this.registry.removeInput(sessionId, inputId)
    if (removed) this.emit(chatId, { type: 'queue', queue: this.queue(chatId) })
    if (removed && input.content.group) this.groups?.dropped(input, { outcome: 'interrupted' })
    this.unhold(sessionId, inputId)
    return { removed }
  }

  async resumeQueue(chatId) {
    let state
    try {
      state = await this.writable(chatId)
    } catch (error) {
      const sessionId = this.sessionOf(chatId)
      if (error?.code !== QUEUE_HOLDS.threadInUse || this.holdReasons.get(sessionId) === QUEUE_HOLDS.threadInUse) throw error
      this.setQueueHold(chatId, sessionId, true, QUEUE_HOLDS.threadInUse)
      return this.queue(chatId)
    }
    this.setQueueHold(chatId, state.sessionId, false)
    this.pump(state)
    return this.queue(state.chatId)
  }

  // The model-facing identity of a partner session, as its next request will
  // receive it; a task no partner does has only the user's profile and its project.
  prompt(partnerId, sessionId = this.sessionIdOf(partnerId)) {
    const blocks = this.promptBlocks(partnerId, sessionId)
    if (partnerId) return composePartnerPrompt(blocks)
    return Object.fromEntries(Object.entries(blocks).map(([part, [block]]) => [part, block.text]))
  }

  // The prompt in its named pieces, as the context view shows it. The plain Agent's has at most one piece in each part.
  promptBlocks(partnerId, sessionId) {
    if (partnerId) return partnerPromptBlocks(partnerPromptParts(this.registry, partnerId, sessionId), this.rules(), this.products.offered(this.disabledApps(partnerId)))
    if (!sessionId || !this.registry.isTask(sessionId)) return {}
    const task = this.registry.task(sessionId)
    const memory = composeUserPrompt(this.registry.user.text())
    return { ...(memory ? { memory: [{ kind: 'profile', text: memory }] } : {}), ...(task.taskKind === 'project' && task.projectId ? { project: [{ kind: 'project', text: composeProjectPrompt(this.registry.project(task.projectId)) }] } : {}) }
  }

  // Vora's part of what the model reads with an input that is about to go to the session of `state`.
  sentWith(state, input, lead, handoff = '') {
    const { content, timeZone } = input
    return sentBlocks({
      prompt: this.promptBlocks(state.partnerId, state.sessionId), tools: this.sessionTools(state)?.(), skills: this.skillSet(state.partnerId).enabled,
      handoff, lead, text: modelText(content), timeZone, attachments: [...(content.images ?? []), ...(content.files ?? [])],
    })
  }

  keepContext(state, { clientId }, blocks) {
    state.reading = clientId
    this.contexts.keep(state.chatId, { clientId, engine: this.routeOf(state).engine, nativeId: state.handle.id, inputId: clientId }, blocks)
  }

  latestSeq(sessionId) {
    return this.registry.messagePage(sessionId, { limit: 1 }).messages.at(-1)?.seq ?? null
  }

  // Where the timeline stood when the partner's last turn ended normally,
  // while nothing has happened since: no new row, nothing running, no input
  // about to go and no decision waiting. In memory only, so it covers turns
  // this Host saw end; the prompt suggestion answers it (suggestion.js).
  completedRevision(chatId) {
    const state = this.liveOf(chatId)
    return state?.completedSeq && this.idleRevision(chatId) === state.completedSeq ? state.completedSeq : null
  }

  // Where the timeline stands while a chat waits for the user and nothing is under way, whether or not this Host saw its last turn.
  idleRevision(chatId) {
    const state = this.liveOf(chatId), sessionId = this.sessionIdOf(chatId)
    if (this.lanes.get(chatId)?.busy || state && (state.busy || state.rebuilding || state.handle?.running || state.interactions.size > 0 || this.isPaused(state))) return null
    const queue = this.registry.queue(sessionId)
    if (queue.inputs.length > 0 && !queue.paused) return null
    return this.latestSeq(sessionId)
  }

  // The newest of the user's and the engine's words, with the directory the chat works in.
  suggestionMaterial(chatId, limit) {
    const chat = this.chat(chatId)
    return {
      messages: this.registry.messagePage(this.sessionIdOf(chatId), { limit, roles: ['user', 'assistant'] }).messages,
      workingDir: chat.workingDir,
    }
  }

  // The chat's quick model: the partner's own choice, else the one preset for the
  // engine of the chat's next input, else what that engine has for short text, both
  // from the provider the chat runs on (another one may lack a key), else the chat's
  // own model, whichever that engine lists now. `available` is false when there
  // is none to use; `chosen` when the user picked it.
  async quickRoute(chatId) {
    const { partnerId } = this.chat(chatId)
    const chosen = partnerId ? quickModel(this.registry.capabilities(partnerId)).route : null
    if (!chosen) await this.settleStart(chatId)
    const next = this.nextRoute(this.registry.session(this.sessionIdOf(chatId)))
    const engine = this.engines.get(chosen?.engine ?? next.engine)
    const catalog = await engine?.catalog().catch(() => null)
    const listed = route => catalog?.sources.find(source => source.id === route.provider)?.models.find(model => model.id === route.model)
    if (chosen) return { route: chosen, name: listed(chosen)?.name ?? chosen.model, available: Boolean(listed(chosen)), chosen: true }
    const own = next.provider && next.model ? next : catalog?.fallback
    const small = catalog?.small ?? engine?.auxiliaryDefault
    const preset = own && QUICK_PRESETS[engine.id] && { provider: own.provider, model: QUICK_PRESETS[engine.id] }
    const offers = [preset, !own || small?.provider === own.provider ? small : null, own].filter(offer => offer?.provider && offer.model).map(({ provider, model }) => ({ engine: engine.id, provider, model }))
    // The model the chat runs on works whether or not its provider lists it.
    const found = offers.find(listed) ?? (engine && own === next ? offers.at(-1) : null)
    if (!found) return { route: null, name: null, available: false, chosen: false }
    return { route: await this.lowEffort(found), name: listed(found)?.name ?? found.model, available: true, chosen: false }
  }

  // The account that `route`, and the one the partner's quick model runs on, is charged to (accounts.js); read without asking an engine.
  accountOf(route) {
    const engine = this.engines.get(route.engine)
    return accountOf(route, route.provider ? null : engine?.defaultModel?.() ?? engine?.auxiliaryDefault)
  }

  quickAccount(partnerId) {
    const { canonicalSessionId } = this.registry.get(partnerId)
    return this.accountOf(quickModel(this.registry.capabilities(partnerId)).route ?? this.nextRoute(canonicalSessionId ? this.registry.session(canonicalSessionId) : { partnerId }))
  }

  // The route on its model's low effort when it has one; talking needs no more unless the user says so.
  async lowEffort(route) {
    const { efforts } = await this.engine(route.engine).describeModel(route).catch(() => ({ efforts: [] }))
    return efforts.some(effort => effort.id === 'low') ? { ...route, reasoningEffort: 'low' } : route
  }

  // One reply of the partner's quick model, with no tools, history or
  // session: for host features such as the prompt suggestion and the
  // name of a conversation.
  async completeText(chatId, request) {
    const { route, available } = await this.quickRoute(chatId)
    if (!available) throw new PartnerError('model-unavailable', '快速模型暂不可用')
    return this.engine(route.engine).completeText({ route, ...request })
  }

  pendingInteractions(chatId) {
    return [...(this.liveOf(chatId)?.interactions.values() ?? [])]
  }

  // What a chat waits for from the user: a permission before an answer, null for nothing.
  waitingFor(chatId) {
    const kinds = this.pendingInteractions(chatId).map(({ kind }) => kind)
    return kinds.includes('approval') ? 'approval' : kinds.length ? 'question' : null
  }

  // The first answer counts; a later one finds nothing to answer. `by` names the device it came from, none for this computer.
  respond(chatId, interactionId, answer, by = null) {
    const state = this.liveOf(chatId)
    const interaction = state?.interactions.get(interactionId)
    if (!interaction) throw new PartnerError('not-found', '这项确认已经结束或不存在')
    if (interaction.kind === 'approval' && !['allow', 'reject', 'always'].includes(answer?.decision)) throw new PartnerError('invalid-answer', '审批只能允许或拒绝')
    if (answer.decision === 'always') return this.allowAlways(state, interaction, by)
    if (interaction.kind === 'question' && !Array.isArray(answer?.answers)) throw new PartnerError('invalid-answer', '回答格式无效')
    // Settling may come at once, so the device is noted first, and taken back when the engine had its answer already.
    const earlier = state.answeredBy.get(interactionId)
    state.answeredBy.set(interactionId, by)
    try {
      const settle = state.approvals.get(interactionId)
      if (settle) settle(answer.decision === 'allow' ? 'allowed' : 'rejected')
      else state.handle.respond(interactionId, answer)
    } catch (error) {
      state.answeredBy.set(interactionId, earlier ?? null)
      throw error
    }
  }

  // Allows this and whatever else of the kind the conversation asks from now on, what waits already included. The rule is
  // kept only once this one went through.
  allowAlways(state, interaction, by) {
    const { id, always } = interaction
    if (!always) throw new PartnerError('invalid-answer', '这类操作每次都要由你允许')
    state.interactions.set(id, { ...interaction, granted: true })
    try { this.respond(state.chatId, id, { decision: 'allow' }, by) } catch (error) {
      if (state.interactions.has(id)) state.interactions.set(id, interaction)
      throw error
    }
    this.allowed(state.chatId).add(always.keys)
    this.emit(state.chatId, { type: 'allowed', allowed: this.allowed(state.chatId).list() })
    for (const waiting of [...state.interactions.values()]) if (this.stands(state, waiting)) this.letThrough(state, waiting)
  }

  // Asks again from now on.
  forgetAllowed(chatId, keys) {
    this.chat(chatId)
    this.allowed(chatId).remove(keys)
    this.emit(chatId, { type: 'allowed', allowed: this.allowed(chatId).list() })
  }

  /** @returns {Allowances} what the user allowed for good in a chat. */
  allowed(chatId) {
    let kept = this.allowances.get(chatId)
    if (!kept) this.allowances.set(chatId, kept = new Allowances(this.contexts.rootOf(chatId)))
    return kept
  }

  // Whether the user's earlier word is enough. A turn that plans asks for everything.
  stands(state, interaction) {
    return interaction.kind === 'approval' && !this.routeOf(state).plan && this.allowed(state.chatId).covers(interaction.always)
  }

  letThrough(state, interaction) {
    state.interactions.set(interaction.id, { ...interaction, standing: true })
    this.respond(state.chatId, interaction.id, { decision: 'allow' })
  }

  // An approval with what the clients show of it and what "always allow" would cover: only here is it known which call it is
  // about and in which folders the conversation works.
  described(state, interaction) {
    if (interaction.kind !== 'approval' || interaction.confirm) return interaction
    const call = interaction.call ?? (interaction.toolUseId ? this.registry.toolCall(state.sessionId, interaction.toolUseId) : null)
    const { workingDir, writableRoots } = this.chat(state.chatId)
    const { outside, hidden } = placesOf(filesOf(call).map(file => file.path), [workingDir, ...writableRoots])
    const asked = { ...interaction, ...(call && { call }), folder: workingDir, ...(outside.length && { outside }) }
    const always = scopeOf({ ...asked, hidden })
    return always ? { ...asked, always: { ...always, keys: always.keys.map(markOf) } } : asked
  }

  // Explicit rebuild (restart, a new work mode): stop what runs, then rebuild
  // from the timeline. Queued inputs stay and wait for an explicit resume.
  // `route` is the route the new native session runs on (a new work mode).
  async rebuild(chatId, { reason, route }) {
    const state = await this.open(chatId)
    if (state.rebuilding) await state.rebuilding
    this.setQueueHold(chatId, state.sessionId, true, QUEUE_HOLDS.rebuild)
    if (state.busy || state.handle?.running) {
      this.cancelApprovals(state)
      state.handle.interrupt()
      await state.handle.whenIdle()
    }
    await this.rebuildNative(state, reason, route)
    return this.registry.session(state.sessionId)
  }

  // A failed rebuild drops the live session, so the next open attaches again
  // from what the store records instead of reusing a session with no engine.
  rebuildNative(state, reason, route) {
    state.rebuilding = this.replaceNative(state, reason, route).catch(error => {
      if (this.live.get(state.sessionId) === state) this.live.delete(state.sessionId)
      state.token = null
      this.emit(state.chatId, { type: 'rebuild-failed', reason, message: error?.message ?? String(error) })
      throw error
    }).finally(() => {
      state.rebuilding = null
      state.busy = false
      this.pump(state)
    })
    return state.rebuilding
  }

  liveOf(chatId) {
    for (const state of this.live.values()) if (state.chatId === chatId) return state
    return null
  }

  sessionIdOf(chatId) {
    const { sessionId } = this.chat(chatId)
    if (!sessionId) throw new PartnerError('not-found', '伙伴没有主任务')
    return sessionId
  }

  // A paused partner takes no input. Pausing a running turn also holds the
  // queue; an input that waited for an edit when the partner paused idle is
  // kept back by this. A task is paused with the partner that does it.
  isPaused(state) {
    return state.partnerId !== null && this.registry.get(state.partnerId).status === 'paused'
  }

  // Dispatch one queued input when nothing runs. Taking it off the queue,
  // writing the user row and handing it to the engine are one transaction,
  // so the timeline holds exactly what the engine received. Images are staged
  // with the engine first; the input is then taken only if it is still the
  // one that was staged and nobody started editing it meanwhile.
  pump(state) {
    if (!this.closed && state.tidying) {
      this.giveWay(state)
      return
    }
    if (this.closed || state.busy || state.rebuilding || !state.handle || state.handle.running || this.isPaused(state)) return
    const { paused, inputs } = this.registry.queue(state.sessionId)
    const [input] = inputs
    if (paused || !input || this.isHeld(state.sessionId, input.id)) return
    if (input.content.group && !this.groups?.wants(input)) {
      this.registry.removeInput(state.sessionId, input.id)
      this.emit(state.chatId, { type: 'queue', queue: this.queue(state.chatId) })
      this.pump(state)
      return
    }
    // The quick model finishes its sentence before an ordinary turn speaks in the same chat.
    if (!input.content.handed && this.lanes.get(state.chatId)?.busy) return
    state.turn = null
    const session = this.registry.session(state.sessionId)
    const target = this.pendingSwitch(session)
    if (target) {
      this.leaveTurn(state, { unused: true })
      this.switchEngine(state, target)
      return
    }
    if (this.workspaceChanged(session, this.chat(state.chatId))) {
      this.leaveTurn(state, { unused: true })
      this.rebuildWorkspace(state)
      return
    }
    if (!state.slot && this.limits?.active()) {
      this.enterTurn(state, inputs.some(row => !row.content.group))
      return
    }
    const handle = state.handle
    // Busy before the engine is called, so nothing it reports re-enters here.
    state.busy = true
    if (!input.content.images?.length && !input.content.files?.length) {
      this.dispatch(state, handle, input, null)
      return
    }
    state.staging = input.id
    this.emit(state.chatId, { type: 'queue', queue: this.queue(state.chatId) })
    this.stageAttachments(state, handle, input).finally(() => { state.staging = null }).then(staged => this.dispatch(state, handle, input, staged), error => {
      if (this.stillOn(state, handle)) this.deliveryFailed(state, input, error)
      else this.report(error, '投递输入失败')
    })
  }

  // Whether what began on a handle still concerns the session: one replaced meanwhile belongs to whoever replaced it, as
  // does the turn it may be in, and a chat may have been deleted.
  stillOn(state, handle) { return !this.closed && state.handle === handle && this.live.get(state.sessionId) === state }

  workspaceChanged(session, chat) {
    if (!session.taskKind || !session.workspace) return false
    const desired = { cwd: chat.workingDir, roots: chat.writableRoots }
    // The user's data may have moved since: a folder of its own is still the same one.
    const now = path => this.moved(path) ?? path
    const recorded = { cwd: now(session.workspace.cwd), roots: session.workspace.roots.map(now) }
    return JSON.stringify(recorded) !== JSON.stringify(desired)
  }

  rebuildWorkspace(state) {
    state.busy = true
    const from = this.routeOf(state)
    state.rebuilding = this.replaceNative(state, 'project-folders', from).catch(error => {
      if (this.live.get(state.sessionId) === state) this.live.delete(state.sessionId)
      state.token = null
      this.report(error, '更新项目文件夹上下文失败')
      this.appendEvent(state, from, { clientId: `workspace-failed:${randomUUID()}`, role: 'error', content: { kind: 'rebuild-failed', reason: 'project-folders', message: error?.message ?? String(error) } })
      if (!this.dropHostInput(state.chatId, state.sessionId, error)) this.setQueueHold(state.chatId, state.sessionId, true, QUEUE_HOLDS.deliveryFailed)
    }).finally(() => {
      state.rebuilding = null
      state.busy = false
      this.pump(state)
    })
    this.emit(state.chatId, { type: 'queue', queue: this.queue(state.chatId) })
  }

  // The engine switch the user chose, made as the next input is about to go:
  // the old native session closes, the new engine starts one, and the handoff
  // waits on it for that input. A failed switch leaves the input queued and
  // holds the queue; the live session is dropped, so the next open attaches
  // again from what the store records and the switch is tried again.
  switchEngine(state, route) {
    state.busy = true
    const from = this.routeOf(state)
    state.rebuilding = this.replaceNative(state, 'engine-switch', route).catch(error => {
      if (this.live.get(state.sessionId) === state) this.live.delete(state.sessionId)
      state.token = null
      this.report(error, '切换引擎失败')
      this.appendEvent(state, from, { clientId: `switch-failed:${randomUUID()}`, role: 'error', content: { kind: 'switch-failed', engine: route.engine, message: error?.message ?? String(error) } })
      if (!this.dropHostInput(state.chatId, state.sessionId, error)) this.setQueueHold(state.chatId, state.sessionId, true, QUEUE_HOLDS.deliveryFailed)
    }).finally(() => {
      state.rebuilding = null
      state.busy = false
      this.pump(state)
    })
    this.emit(state.chatId, { type: 'queue', queue: this.queue(state.chatId) })
  }

  // Images and files enter the engine before the turn is handed over, so a
  // refused attachment leaves the input queued and nothing reaches the model.
  async stageAttachments(state, handle, input) {
    const { images = [], files = [] } = input.content
    if (images.length && !this.engine(this.routeOf(state).engine).capabilities.imageInput) throw new PartnerError('images-unsupported', '当前引擎不能接收图片')
    if (files.length && typeof handle.stageFiles !== 'function') throw new PartnerError('files-unsupported', '当前引擎不能接收文件')
    const attachments = this.chat(state.chatId).attachments()
    const named = item => (item.name ? { name: item.name } : {})
    return {
      images: images.length ? await handle.stageImages(images.map(image => ({ mediaType: image.mediaType, data: attachments.read(image), ...named(image) }))) : [],
      files: files.length ? await handle.stageFiles(files.map(file => ({ data: attachments.readFile(file), ...named(file) }))) : [],
    }
  }

  // `staged` is null for an input without attachments, dispatched in the same tick it was read.
  dispatch(state, handle, input, staged) {
    if (!this.stillOn(state, handle)) return
    // Held while its attachments were staged: the end of the edit pumps again.
    if (this.isHeld(state.sessionId, input.id)) {
      state.busy = false
      this.leaveTurn(state, { unused: true })
      return
    }
    const route = this.routeOf(state)
    const lead = this.lead(state.sessionId, input, { opens: true }) + (this.firstTalk?.lead(state.chatId, input) ?? '')
    const handoff = this.registry.pendingHandoff(state.sessionId)?.content.handoff
    let attempted = null
    const deliver = ({ input: taken }) => {
      attempted = taken
      const { handed, relay, group, answered, opened, scheduled } = taken.content
      state.turn = handed ? 'work' : 'ordinary'
      state.spoke = false
      state.work = handed ? { id: taken.id, text: handed.text, messageId: handed.messageIds.at(-1), startedAt: Date.now() } : null
      this.groups?.began(state, taken)
      this.schedules?.began(state, taken)
      // It was not told of this turn; one it passed on itself, it was.
      if (!handed && !relay) this.lanes.get(state.chatId)?.outdate()
      handle.send({ clientId: taken.clientId, text: lead + modelText(taken.content), ...(group || answered || opened || scheduled ? { inputs: taken.content.inputs } : {}), ...(staged ? { staged } : {}), ...(taken.timeZone ? { timeZone: taken.timeZone } : {}) })
    }
    let dispatched
    try {
      dispatched = this.registry.dispatchInput(state.sessionId, { engine: route.engine, expected: staged ? input : null, deliver })
    } catch (error) {
      this.deliveryFailed(state, attempted ?? input, error)
      return
    }
    if (!dispatched) {
      state.busy = false
      this.leaveTurn(state, { unused: true })
      // The staged input was edited, removed or held meanwhile; look at the queue again.
      if (staged) this.pump(state)
      return
    }
    this.keepContext(state, input, () => this.sentWith(state, input, lead, handoff))
    this.emit(state.chatId, { type: 'message', message: dispatched.message })
    this.emit(state.chatId, { type: 'queue', queue: this.queue(state.chatId) })
  }

  // Work a group gave the partner, or a scheduled task, that could not go to the engine is over, and whoever gave it is
  // told why: nobody there resumes a queue. True when nothing else waits, so there is nothing to hold back.
  dropHostInput(chatId, sessionId, error) {
    const { paused, inputs: [input] } = this.registry.queue(sessionId)
    if (paused || !ofHost(input)) return false
    this.registry.removeInput(sessionId, input.id)
    if (input.content.group) this.groups?.dropped(input, { outcome: 'error', error })
    else this.schedules?.dropped(chatId, input, { error })
    this.emit(chatId, { type: 'queue', queue: this.queue(chatId) })
    return this.registry.queue(sessionId).inputs.length === 0
  }

  // Nothing was handed over: the input is still first in the queue. The queue
  // holds until resumed, so one failure is not repeated on every later event.
  // Group work and scheduled tasks are dropped instead, and what is behind them, never tried, goes on.
  deliveryFailed(state, input, error) {
    state.busy = false
    state.work = null
    state.group = null
    state.scheduled = null
    this.leaveTurn(state, { unused: true })
    this.report(error, '投递输入失败')
    // What is told of a scheduled task says why itself.
    if (!input?.content.scheduled) this.appendEvent(state, this.routeOf(state), { clientId: `send-failed:${randomUUID()}`, role: 'error', content: { kind: 'send-failed', clientId: input?.clientId ?? null, message: error?.message ?? String(error) } })
    const { inputs: [first] } = this.registry.queue(state.sessionId)
    if (!ofHost(first)) {
      this.setQueueHold(state.chatId, state.sessionId, true, QUEUE_HOLDS.deliveryFailed)
      return
    }
    // Another one is first when the user withdrew this one while its attachments were staged.
    if (first.id === input.id) this.dropHostInput(state.chatId, state.sessionId, error)
    this.pump(state)
  }

  // An engine's row with the images it produced stored in the chat's own
  // attachments, as the user's are, so the timeline shows them and they stay
  // when the engine's own copy goes. An image that cannot be stored is named
  // in the row's text instead of failing the turn.
  engineContent(chatId, content) {
    if (!Array.isArray(content?.images) || content.images.length === 0) return content
    const attachments = this.chat(chatId).attachments()
    const images = []
    const lost = []
    for (const image of content.images) {
      try {
        const bytes = typeof image?.path === 'string' ? readImageFile(image.path, IMAGE_MAX_BYTES) : Buffer.from(image?.data ?? '', 'base64')
        const mediaType = imageMediaType(bytes)
        if (!mediaType) throw new PartnerError('invalid-attachment', '不是 PNG、JPEG、WebP 或 GIF 图片')
        images.push(attachments.save({ mediaType, data: bytes.toString('base64') }))
      } catch (error) {
        this.report(error, '保存引擎生成的图片失败')
        lost.push(error?.message ?? String(error))
      }
    }
    const text = [content.text, ...lost.map(reason => `（图片没能保存：${reason}）`)].filter(Boolean).join('\n')
    const { images: _engineImages, ...rest } = content
    return { ...rest, ...(text ? { text } : {}), ...(images.length ? { images } : {}) }
  }

  // What was said without the primary model since it last took an input, in a voice call or by the quick model; it leads
  // that input. What the user asked for and still waits its turn is no part of it. An input that opens a turn also says
  // when the task before it stopped halfway. Work groups gave the partner, done elsewhere, is told as well.
  lead(sessionId, input, { opens = false } = {}) {
    const asked = new Set([input, ...this.registry.queue(sessionId).inputs].flatMap(({ content }) => (content.handed ?? content.relay)?.messageIds ?? []))
    const stopped = opens ? this.registry.stoppedWork(sessionId) : null
    return voiceCallLead(this.registry.voiceCallsSince(sessionId, LEAD_NOTES)) + errandLead(this.registry.errandsSince(sessionId)) + (stopped ? stoppedWorkLead(stopped) : '') + quickChatLead(this.registry.quickChatSince(sessionId, LEAD_MESSAGES).filter(row => !asked.has(row.id)))
  }

  // One stretch of a voice call in Vora's timeline. The voice model answered it
  // itself; it reaches her model with her next input (lead) and in a
  // handoff. `clientId` makes a repeated record a no-op. Nothing is recorded
  // for a stretch without words.
  recordVoiceCall(partnerId, { clientId, lines }) {
    const sessionId = this.sessionOf(partnerId)
    if (this.registry.findMessage(sessionId, clientId)) return null
    const content = voiceCallContent(lines)
    if (!content.lines.length) return null
    const message = this.registry.appendMessage(sessionId, { clientId, role: 'notice', content, source: 'voice-call', engine: this.routeFor(this.registry.session(sessionId)).engine })
    this.lanes.get(partnerId)?.outdate()
    this.emit(partnerId, { type: 'message', message })
    return message
  }

  // `source` names who produced the row: the engine, or the plugin that handed the engine an input.
  appendEvent(state, route, { clientId, role, content, toolUseId = null, model = null, source = route.engine }) {
    const message = this.registry.appendMessage(state.sessionId, { clientId, role, content: state.work ? { ...content, work: state.work.id } : content, toolUseId, source, engine: route.engine, model })
    this.emit(state.chatId, { type: 'message', message })
    if (state.group) this.groups.saw(state, message)
    return message
  }

  handle(state, route, event) {
    switch (event.type) {
      case 'usage':
        if (state.reading) this.contexts.count(state.chatId, { clientId: state.reading, engine: route.engine, model: this.routeOf(state).model }, event)
        return
      case 'message':
        this.appendEvent(state, route, { ...event, content: event.role === 'plan' ? this.keepPlan(state, event.content) : this.engineContent(state.chatId, this.afterVoice(state, event)) })
        return
      case 'interaction': {
        const interaction = this.described(state, event.interaction)
        state.interactions.set(interaction.id, interaction)
        if (this.stands(state, interaction)) {
          this.letThrough(state, interaction)
          return
        }
        // While the turn waits for the user it asks the model little or nothing, so its place is for others.
        if (state.slot) {
          state.asking.add(interaction.id)
          state.slot.stepOut()
        }
        this.emit(state.chatId, { ...event, interaction })
        return
      }
      case 'interaction-settled': {
        const interaction = state.interactions.get(event.id)
        state.interactions.delete(event.id)
        if (state.asking.delete(event.id) && !state.asking.size) state.slot?.stepIn()
        const by = state.answeredBy.get(event.id)
        state.answeredBy.delete(event.id)
        const content = {
          ...(event.kind === 'approval'
            ? { toolName: interaction?.toolName ?? null, reason: interaction?.reason ?? null, outcome: event.outcome, ...(interaction?.aim && { aim: interaction.aim }), ...(interaction?.connector && { connector: interaction.connector }),
                ...(interaction?.outside && { outside: interaction.outside }), ...(event.outcome === 'allowed' && interaction?.granted && { always: interaction.always }), ...(interaction?.standing && { standing: true }) }
            : { questions: interaction?.questions ?? [], outcome: event.outcome, answer: event.answer ?? null }),
          ...(event.receipt ? { receipt: event.receipt } : {}),
          ...(by ? { by } : {}),
        }
        this.appendEvent(state, route, { clientId: `${event.kind}:${event.id}`, role: event.kind === 'approval' ? 'approval' : 'ask_user', content, toolUseId: interaction?.toolUseId ?? null })
        this.emit(state.chatId, event)
        return
      }
      case 'steered':
        this.steerRead(state, route, event.clientId)
        return
      case 'turn-end':
        this.endTurn(state, route, event)
        return
      case 'status':
        this.emit(state.chatId, state.turn === 'work' ? { type: 'work' } : event)
        // The engine reports the turn's end before it is idle again; the next input goes once it is.
        if (!event.running) this.pump(state)
        return
      // Shown to nobody: the engine is still at it.
      case 'limited':
        state.slot?.limited(event.retryAfterMs)
        return
      case 'resumed':
        state.slot?.resumed()
        return
      // The engine makes room by itself before it goes on with the turn.
      case 'compacting':
        // One that was asked for is known by its turn.
        if (state.turn === 'compaction') return
        state.compacting = event.running
        this.emit(state.chatId, event)
        return
      case 'delta':
        // A task says what came of it when it is done.
        if (!state.work) this.emit(state.chatId, event)
        return
      default:
        throw new TypeError(`unknown engine event ${event.type}`)
    }
  }

  // A plan as the timeline keeps it. A version the user asked for goes to the file of the one before; the row keeps the
  // whole text, so a file that could not be written loses nothing but the view of it.
  keepPlan(state, { text }) {
    const plan = { text, ...planFacts(text) }
    try {
      const path = writePlan(join(this.registry.taskRoot(state.sessionId), TASK_PLANS), plan, this.registry.openPlan(state.sessionId)?.content.path)
      return { ...plan, path }
    } catch (error) {
      this.report(error, '保存计划文件失败')
      return plan
    }
  }

  // The user lets a plan go ahead: plan mode goes off, and the next turn works by the plan. Only the newest version, and
  // only between turns. Whatever held the queue, the user now asks for this turn.
  async startPlan(chatId, planId) {
    this.assertSendable(chatId)
    const sessionId = this.sessionIdOf(chatId)
    const plan = this.registry.openPlan(sessionId)
    if (plan?.id !== planId) throw new PartnerError('plan-changed', '这版计划已经改过或已经开始执行')
    if (this.activity(chatId).running) throw new PartnerError('busy', '这一轮还没结束，结束后再开始')
    await this.changeRoute(chatId, { ...this.nextRoute(this.registry.session(sessionId)), plan: false })
    const { duplicate } = this.registry.enqueueInput(sessionId, { clientId: `plan-approved:${planId}`, content: { text: approvedText(plan.content), approved: { planId } }, next: true })
    if (!duplicate) this.setPaused(sessionId, false)
    this.emit(chatId, { type: 'queue', queue: this.queue(chatId) })
    void this.pumpChat(chatId, sessionId)
    return { started: !duplicate }
  }

  // Plan mode is the conversation's: it stays on whatever model answers, as long as its engine has one.
  withPlan({ plan, ...route }, previous) {
    const kept = plan ?? previous.plan
    return kept === undefined || !this.engines.get(route.engine)?.capabilities.plan ? route : { ...route, plan: kept }
  }

  endTurn(state, route, event) {
    state.busy = false
    // What it still counts by itself after this has no message to go to.
    state.reading = null
    this.contexts.settle(state.chatId)
    state.compacting = false
    const { waits, retryAfterMs } = failureOf(event.error ?? {})
    if (waits) state.slot?.limited(retryAfterMs)
    // One the user stopped, maybe while it was asked something, does not say that the account answers again.
    this.leaveTurn(state, { unused: event.outcome === 'interrupted' })
    this.cancelApprovals(state)
    this.endSteering(state)
    if (event.outcome === 'error') {
      this.appendEvent(state, route, { clientId: `turn-error:${state.handle.id}:${randomUUID()}`, role: 'error', content: { kind: 'turn-failed', code: event.error?.code ?? 'unknown', message: event.error?.message ?? '', fault: event.fault ?? null } })
      state.failureStreak += 1
      if (state.failureStreak >= FAILURE_STREAK_LIMIT) this.setQueueHold(state.chatId, state.sessionId, true, QUEUE_HOLDS.consecutiveErrors)
    } else {
      state.failureStreak = 0
      if (event.outcome === 'interrupted') this.appendEvent(state, route, { clientId: `turn-interrupted:${state.handle.id}:${randomUUID()}`, role: 'notice', content: { kind: 'interrupted' } })
    }
    const { work } = state
    // Without this row a task's last words are no result: the Host stopped in the middle of it.
    if (work) this.appendEvent(state, route, { clientId: `work-end:${work.id}`, role: 'notice', source: 'host', content: { kind: 'work-end', outcome: event.outcome, text: work.text, messageId: work.messageId, startedAt: work.startedAt } })
    state.work = null
    this.groups?.ended(state, event)
    this.schedules?.ended(state, event)
    this.firstTalk?.ended(state, event)
    state.completedSeq = event.outcome === 'completed' && !event.fault ? this.latestSeq(state.sessionId) : null
    if (state.completedSeq) this.tidyLater(state)
    this.emit(state.chatId, work ? { type: 'work' } : event)
    // A broken engine context is rebuilt from the timeline; the failed request
    // is not sent again, the next queued input goes to the rebuilt context.
    if (event.fault) {
      this.rebuildNative(state, event.fault).catch(error => this.report(error, '重建引擎上下文失败'))
      return
    }
    this.pump(state)
  }

  // A new model, effort, permission mode, work mode or engine for a chat's
  // session, partner and task alike. A model takes effect at the next model
  // request of the live session, a permission mode as soon as its engine can
  // apply it (routeChanged); a work mode needs a new native session, built from the
  // timeline like a restart. Another engine takes over when the next input
  // goes: the session holds the chosen route as its pending switch, and
  // choosing on the engine it runs drops that switch again.
  // `names` are the display names of the model and effort,
  // for the timeline's note that says who answers from now on (a host note:
  // handoffs and the model skip it); `names.running` says the model is the one
  // the session already answers with, so there is nothing to note; nor is there in a task nobody has written to, which
  // a note would turn from the new conversation's draft into a listed one. Without a native session yet, the first
  // start opens on whatever was chosen.
  async changeRoute(chatId, route, names = {}) {
    const sessionId = this.sessionIdOf(chatId)
    const session = this.registry.session(sessionId)
    const current = this.routeFor(session)
    const before = this.nextRoute(session)
    const next = this.withPlan(storedRoute(route), before)
    try {
      await this.takeRoute(chatId, session, current, next, names)
      // A turn that waits for its place waits for one of the account it runs on now.
      const state = this.liveOf(chatId)
      if (state?.entering) this.pump(state)
    } finally {
      // The composer shows plan mode, and whether the engine has one.
      if (Boolean(next.plan) !== Boolean(before.plan) || next.engine !== before.engine) this.emit(chatId, { type: 'plan' })
    }
  }

  async takeRoute(chatId, session, current, next, names) {
    const { id: sessionId } = session
    const fresh = !session.engineSessionId && !this.liveOf(chatId)
    if (next.engine !== current.engine) {
      this.engine(next.engine)
      if (!fresh) {
        this.registry.setPendingSwitch(sessionId, next)
        // A permission mode chosen while the switch waits names no model; the switch keeps the name it had.
        this.switchNames.set(chatId, { engine: next.engine, provider: next.provider, model: next.model, modelName: names.modelName ?? this.switchNames.get(chatId)?.modelName })
        return
      }
    }
    if ((next.preset ?? null) === (current.preset ?? null) || fresh) this.registry.setRoute(sessionId, next)
    else await this.rebuild(chatId, { reason: 'preset-change', route: next })
    const differs = keys => keys.some(key => (next[key] ?? null) !== (current[key] ?? null))
    const model = differs(['provider', 'model', 'reasoningEffort'])
    const permission = differs(['permission'])
    const draft = this.registry.isTask(sessionId) && this.latestSeq(sessionId) === null
    if (model && !names.running && !draft) this.noteModel(chatId, sessionId, next, names)
    const taken = model || permission ? this.liveOf(chatId)?.handle?.routeChanged?.() : true
    if (permission && !draft) this.notePermission(chatId, sessionId, next, taken).catch(error => this.report(error, '记录审批方式的变更失败'))
  }

  // The timeline says from where on the session ran with another permission
  // mode (a host note, like a model change), once the engine has said whether
  // the running turn takes it (`taken`, routeChanged). The choice itself does
  // not wait for that.
  async notePermission(chatId, sessionId, route, taken) {
    const nextTurn = await taken === false
    const permission = route.permission ?? PERMISSION_ASK
    const content = { kind: 'permission-change', permission, permissionName: PERMISSION_MODES[permission]?.name ?? permission, ...(nextTurn ? { nextTurn } : {}) }
    const message = this.registry.appendMessage(sessionId, { clientId: `permission-change:${randomUUID()}`, role: 'notice', source: 'host', engine: route.engine, content })
    this.emit(chatId, { type: 'message', message })
  }

  noteModel(chatId, sessionId, route, { modelName, effortName }) {
    const content = {
      kind: 'model-change', provider: route.provider, model: route.model, modelName: modelName || route.model,
      ...(route.reasoningEffort ? { reasoningEffort: route.reasoningEffort, effortName: effortName || route.reasoningEffort } : {}),
    }
    const message = this.registry.appendMessage(sessionId, { clientId: `model-change:${randomUUID()}`, role: 'notice', source: 'host', engine: route.engine, content })
    this.emit(chatId, { type: 'message', message })
  }

  // The live sessions a partner works in: its own chat and the project tasks it does.
  statesOf(partnerId) {
    return [...this.live.values()].filter(state => state.partnerId === partnerId)
  }

  /**
   * A conversation that a partner does, on the model its own chat runs on. Whether that one plans first stays there. In a project,
   * its other sessions work in the project's folders too from now on; without one it is an `errand`, what a group gave the partner to do.
   */
  startConversation({ id, projectId = null, partnerId, title, errand = null }) {
    const { plan: _plan, ...route } = this.nextRoute(this.registry.session(this.sessionOf(partnerId)))
    const task = this.registry.db.transaction(() => {
      const { id: chatId } = this.registry.createTask({ id, kind: projectId ? 'project' : 'dialogue', projectId, title, route, errand })
      return this.registry.assignTask(chatId, partnerId)
    })
    this.refresh(partnerId)
    return task
  }

  // The partner's skills, Apps, connectors or projects changed: its live sessions read them again before their next request.
  refresh(partnerId) {
    for (const state of this.statesOf(partnerId)) state.handle?.refresh()
    this.lanes.get(partnerId)?.refresh()
  }

  refreshPartners() {
    for (const state of this.live.values()) if (state.partnerId) state.handle?.refresh()
    for (const lane of this.lanes.values()) lane.refresh()
  }

  // A paused partner neither runs nor takes input: what runs stops, and the
  // queue waits until the partner is resumed.
  async pause(partnerId) {
    if (this.dropLane(partnerId)) this.appendQuick(partnerId, this.routeFor(this.registry.session(this.sessionIdOf(partnerId))), { clientId: `quick-stopped:${randomUUID()}`, role: 'notice', source: 'host', content: { kind: 'interrupted' } })
    await Promise.all(this.statesOf(partnerId).map(state => this.interrupt(state.chatId)))
  }

  resume(partnerId) {
    for (const state of this.statesOf(partnerId)) this.pump(state)
  }

  // Who does a project task from now on: a partner, or the plain Agent (null). `route` is what they answer with.
  async assign(taskId, partnerId, route) {
    const task = this.registry.task(taskId)
    if (task.partnerId === partnerId) return
    if (task.errand) throw new PartnerError('group-work', '这是群里交办给 TA 的事，不能换人做。要换人就在群里说')
    const idle = () => { if (this.activity(taskId).running) throw new PartnerError('busy', '这一轮还没结束，结束后再交接') }
    idle()
    await this.reassign([task], partnerId, 'chosen', { route, check: idle })
  }

  // Partners that leave a project: their tasks in it stay, done by the plain Agent. `commit` records that they left,
  // in the same transaction; its result is returned.
  leaveProject(partnerIds, projectId, commit) {
    return this.reassign(partnerIds.flatMap(id => this.registry.partnerTasks(id, projectId)), null, 'unlinked', { commit })
  }

  // Tasks changing hands. The timeline says so in one row, which also holds what the next one to answer is told; their
  // engine session starts with the next input. A turn still running for the one who leaves ends here, and what waits in
  // the queue goes out only when the user continues it.
  async reassign(tasks, partnerId, cause, { route, check, commit } = {}) {
    await Promise.allSettled(tasks.flatMap(({ id }) => [this.opening.get(id), this.live.get(id)?.rebuilding]))
    check?.()
    const rows = new Map()
    const result = this.registry.db.transaction(() => {
      for (const { id } of tasks) {
        const session = this.registry.session(id)
        const next = this.withPlan(route ?? this.nextRoute(session), this.nextRoute(session))
        const conversed = this.registry.messages(id).length > 0
        const content = conversed && {
          reason: 'partner-change', cause, from: this.face(session.partnerId), to: this.face(partnerId), route: next,
          handoff: this.handoff(id, 'partner-change', partnerId, session.partnerId).text,
        }
        this.registry.assignTask(id, partnerId)
        this.registry.setRoute(id, next)
        if (content) rows.set(id, this.registry.appendMessage(id, { role: 'agent_switch', source: 'host', engine: next.engine, content }))
      }
      return commit?.()
    })
    const closing = tasks.map(({ id }) => this.release(id).catch(error => this.report(error, '关闭引擎会话失败')))
    for (const { id } of tasks) {
      if (rows.has(id)) this.emit(id, { type: 'message', message: rows.get(id) })
      if (this.registry.queue(id).inputs.length) this.setQueueHold(id, id, true, QUEUE_HOLDS.rebuild)
      this.emit(id, { type: 'assigned' })
    }
    await Promise.all(closing)
    return result
  }

  // A partner as the timeline keeps it: it may be renamed or deleted later.
  face(partnerId) {
    if (!partnerId) return null
    const { id, kind, name, avatar } = this.registry.get(partnerId)
    return { id, kind, name, avatar }
  }

  // A partner going away: its live session ends first, then its store
  // records and home; the project tasks it did stay with the user. The engine's
  // native sessions stay where the engine keeps them.
  async remove(partnerId) {
    if (this.registry.get(partnerId).kind === 'default') throw new PartnerError('default-partner', '默认伙伴不能删除，只能重启或暂停')
    await this.reassign(this.registry.partnerTasks(partnerId), null, 'deleted')
    await Promise.allSettled([...this.endings].map(listener => listener({ partnerId })))
    await this.release(partnerId)
    this.registry.delete(partnerId)
    this.emit(partnerId, { type: 'removed' })
  }

  // Ends the live session of one chat, e.g. before it is deleted; the native session record stays.
  async release(chatId) {
    this.dropLane(chatId)
    this.groups?.released(this.chat(chatId).sessionId)
    // One that is still opening is live once it has; its failure is told where it was asked for.
    const opening = this.opening.get(chatId)
    if (opening) await opening.catch(() => {})
    const state = this.liveOf(chatId)
    if (!state) return
    this.leaveTurn(state)
    this.cancelApprovals(state)
    this.live.delete(state.sessionId)
    this.dropHolds(state.sessionId)
    state.token = null
    await state.handle?.close()
  }

  // Without a session, every hold.
  dropHolds(sessionId) {
    for (const [id, held] of this.holds) {
      if (sessionId !== undefined && id !== sessionId) continue
      for (const timer of held.values()) clearTimeout(timer)
      this.holds.delete(id)
    }
  }

  async close() {
    this.closed = true
    this.stopProducts()
    this.stopConnectors()
    for (const partnerId of [...this.lanes.keys()]) this.dropLane(partnerId)
    this.dropHolds()
    await Promise.allSettled([...this.opening.values(), ...this.detaching])
    const states = [...this.live.values()]
    for (const state of states) {
      this.leaveTurn(state)
      this.cancelApprovals(state)
    }
    this.live.clear()
    await Promise.allSettled(states.map(state => { state.token = null; return state.handle?.close() }))
  }
}

// What nobody is there to send on: work of a group, or a scheduled task.
const ofHost = input => Boolean(input?.content.group || input?.content.scheduled)

function approvalArguments(args) {
  const text = JSON.stringify(args ?? {})
  return text.length > APPROVAL_ARGUMENTS_MAX ? text.slice(0, APPROVAL_ARGUMENTS_MAX) + '…' : text
}

// What the model reads for a user input: the quoted message comes first, as a
// quotation, then the user's words. The timeline keeps the two apart.
export function modelText(content) {
  if (content.voice) return voiceText(content)
  if (!content.quote) return content.text
  const { images, files, text } = content.quote
  const quoted = [images ? `（${images} 张图片）` : '', files ? `（${files} 个文件）` : '', text].filter(Boolean).join('\n').split('\n').map(line => `> ${line}`).join('\n')
  return `（引用${content.quote.role === 'user' ? '我之前说的' : '你之前的回复'}）\n${quoted}\n\n${content.text}`
}

// A spoken task reaches the model marked as one: its conclusion is said to the user by voice.
function voiceText(content) {
  return `（用户在语音通话里交给你的事，你的结论会由语音说给用户听）\n${content.text}`
}
