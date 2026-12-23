import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { FILES_PER_INPUT, IMAGE_MAX_BYTES, IMAGES_PER_INPUT, imageMediaType, readImageFile } from '../partners/attachments.js'
import { PartnerError } from '../partners/errors.js'
import { auxiliaryRoute, disabledApps, disabledConnectors, disabledSkills, primaryRoute, storedRoute } from './capabilities.js'
import { PERMISSION_ASK, PERMISSION_FULL, PERMISSION_MODES, permissionOf } from './permissions.js'
import { buildHandoff } from './handoff.js'
import { assertEngine } from './interface.js'
import { ProductCapabilities } from './products.js'
import { composePartnerPrompt, composeProjectPrompt, partnerPromptParts } from './prompt.js'
import { inputTimeZone } from './time-zone.js'
import { partnerTools } from './tools.js'
import { NO_CONNECTORS } from './connectors.js'
import { LEAD_NOTES, voiceCallContent, voiceCallLead } from './voice-call.js'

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
const UNTITLED_TASK = '新任务'
// The arguments a request for approval shows, enough to know what would change.
const APPROVAL_ARGUMENTS_MAX = 400

// Why a queue holds, as `queue()` reports it.
export const QUEUE_HOLDS = Object.freeze({
  stopped: 'stopped',
  consecutiveErrors: 'consecutive-errors',
  deliveryFailed: 'delivery-failed',
  rebuild: 'rebuild',
  hostRestart: 'host-restart',
})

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
   */
  constructor({ registry, engines = [], unavailable = () => null, defaultRoute, rules, report = (error, context) => console.error(`伙伴运行时：${context}`, error), editHoldMs = EDIT_HOLD_MS, projects = { list: () => [] }, products = new ProductCapabilities(), connectors = NO_CONNECTORS }) {
    this.registry = registry
    this.projects = projects
    // The settings' write service, attached once it exists; through it a partner changes itself (self-tools.js).
    this.settings = null
    // What the Apps give the partners; a change reaches their live sessions before the next request.
    this.products = products
    this.stopProducts = products.onChange(() => this.refreshPartners())
    this.connectors = connectors
    this.stopConnectors = connectors.onChange(() => this.refreshPartners())
    this.engines = new Map(engines.map(engine => [assertEngine(engine).id, engine]))
    this.unavailable = unavailable
    // Engines still closing their sessions after they detached; closing the conductor waits for them.
    this.detaching = new Set()
    this.defaultRoute = defaultRoute
    this.rules = rules
    this.report = report
    this.live = new Map()
    this.opening = new Map()
    this.listeners = new Map()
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
    const workingDir = (partner.canonicalSessionId ? this.registry.session(partner.canonicalSessionId).workingDir : null) ?? home.workspace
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
  }

  // An engine leaves (the host withdrew an interface it needs): its live
  // sessions end as on release, and the timeline, queue and handles stay for
  // when it is back. Inputs sent meanwhile are refused, not queued.
  detachEngine(id) {
    if (!this.engines.delete(id)) return Promise.resolve()
    const states = [...this.live.values()].filter(state => this.routeOf(state).engine === id)
    for (const state of states) {
      this.live.delete(state.sessionId)
      state.token = null
      this.endSteering(state)
    }
    const closing = Promise.allSettled(states.map(state => state.handle?.close())).finally(() => this.detaching.delete(closing))
    this.detaching.add(closing)
    return closing.then(() => {})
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

  emit(chatId, event) {
    for (const listener of this.listeners.get(chatId) ?? []) {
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
    const state = { chatId, partnerId: session.partnerId, task: session.taskKind !== null, sessionId: session.id, handle: null, token: null, busy: false, rebuilding: null, interactions: new Map(), approvals: new Map(), steering: new Map(), steers: Promise.resolve(), failureStreak: 0, completedSeq: null }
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
    } else if (this.registry.messages(session.id).length > 0 && !this.registry.pendingHandoff(session.id)) {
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

  // The route a session runs on: its own, else its partner's configured one
  // (a canonical session restored after a loss has none yet), else the default.
  routeFor(session) {
    return session.route ?? (session.partnerId ? primaryRoute(this.registry.capabilities(session.partnerId)) : null) ?? this.defaultRoute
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
    const own = partnerTools(this.registry, state.partnerId, () => this.refresh(state.partnerId), this.settings)
    const names = new Set(own.map(tool => tool.name))
    return () => {
      const products = this.products.tools(this.disabledApps(state.partnerId)).filter(({ tool }) => !names.has(tool.name))
      const taken = new Set([...names, ...products.map(({ tool }) => tool.name)])
      const connected = this.connectors.tools(this.disabledConnectors(state.partnerId)).filter(({ tool }) => !taken.has(tool.name) && taken.add(tool.name))
      return [...own, ...products.map(product => this.productTool(state, product)), ...connected.map(row => this.connectorTool(state, row))]
    }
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
        return tool.execute(args, { signal: call.signal, callId: call.callId, sessionId: state.sessionId, partner: { id: partnerId, name }, turn: call.turn() })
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
          await this.approve(state, { toolName: name, reason: `通过连接器「${owner}」执行 ${title}：${approvalArguments(args)}`, toolUseId: call.callId }, call.signal)
          check()
        }
        return tool.execute(args, { signal: call.signal })
      },
    }
  }

  async fullAccess(state) {
    const route = this.routeOf(state)
    return route.permission === PERMISSION_FULL && permissionOf(route, await this.engine(route.engine).permissionModes()) === PERMISSION_FULL
  }

  // Asks the user on the host's behalf, in the chat like an engine's own
  // request. The call waits; ending the turn or the session answers it as cancelled.
  approve(state, { toolName, reason, toolUseId }, signal) {
    signal?.throwIfAborted()
    if (this.live.get(state.sessionId) !== state) throw new PartnerError('interaction-cancelled', '这项确认已取消')
    const id = `host:${randomUUID()}`
    const route = this.routeOf(state)
    return new Promise((resolve, reject) => {
      const settle = outcome => {
        if (!state.approvals.delete(id)) return
        signal?.removeEventListener('abort', cancel)
        if (outcome === 'allowed') resolve()
        else reject(new PartnerError(outcome === 'rejected' ? 'rejected' : 'interaction-cancelled', outcome === 'rejected' ? '用户没有批准这次操作，不要换个方式再试' : '这项确认已取消'))
        this.handle(state, route, { type: 'interaction-settled', id, kind: 'approval', outcome })
      }
      const cancel = () => settle('cancelled')
      signal?.addEventListener('abort', cancel, { once: true })
      state.approvals.set(id, settle)
      this.handle(state, route, { type: 'interaction', interaction: { id, kind: 'approval', toolName, reason, toolUseId } })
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
  handoff(sessionId, reason, partnerId, speakerId = partnerId) {
    const messages = this.registry.messages(sessionId)
    if (!this.registry.isTask(sessionId)) return buildHandoff(messages, { reason })
    return buildHandoff(messages, { reason, subject: partnerId ? 'thread' : 'task', name: this.face(speakerId)?.name })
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
  // An image is either new (`data` in base64) or one already stored (`id`).
  // `voice` marks a task the user handed over in a voice call.
  inputContent(chatId, sessionId, { text = '', images = [], files = [], quote = null, voice = false }) {
    if (typeof text !== 'string') throw new PartnerError('invalid-input', '消息必须是文字')
    if (text.length > MAX_INPUT_LENGTH) throw new PartnerError('invalid-input', `消息不能超过 ${MAX_INPUT_LENGTH} 个字符`)
    if (!Array.isArray(images) || images.length > IMAGES_PER_INPUT) throw new PartnerError('invalid-input', `一条消息最多带 ${IMAGES_PER_INPUT} 张图片`)
    if (!Array.isArray(files) || files.length > FILES_PER_INPUT) throw new PartnerError('invalid-input', `一条消息最多带 ${FILES_PER_INPUT} 个文件`)
    if (!text.trim() && images.length === 0 && files.length === 0) throw new PartnerError('invalid-input', '消息不能为空')
    const attachments = images.length || files.length ? this.chat(chatId).attachments() : null
    const imageRefs = images.map(image => (typeof image?.id === 'string' ? attachments.ref(image) : attachments.save(image ?? {})))
    const fileRefs = files.map(file => (typeof file?.id === 'string' ? attachments.fileRef(file) : attachments.saveFile(file ?? {})))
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
  // is kept (and shown) however long opening takes or if it fails; it is
  // dispatched at once when the session is idle. With no engine to run the
  // session at all, the input is refused instead. A held queue keeps earlier
  // inputs from going out unasked; a send into a held queue with nothing else
  // waiting is the user carrying on, so it goes. `timeZone` is the zone of the
  // device the input was written on (time-zone.js).
  async send(chatId, { text, images, files, quote, voice, timeZone, clientId = randomUUID() }) {
    if (this.closed) throw new PartnerError('runtime-closed', '伙伴运行时已停止')
    this.assertSendable(chatId)
    const zone = inputTimeZone(timeZone)
    const sessionId = this.sessionOf(chatId)
    const route = this.nextRoute(this.registry.session(sessionId))
    const engine = this.engine(route.engine)
    if (!route.model) {
      const catalog = await engine.catalog()
      if (!catalog.fallback) throw new PartnerError('model-unavailable', '还没有可用的模型：先在输入框下方选一个模型，或到设置 · 模型供应商添加')
    }
    const content = this.inputContent(chatId, sessionId, { text, images, files, quote, voice })
    const { duplicate } = this.registry.enqueueInput(sessionId, { clientId, content, timeZone: zone })
    if (!duplicate) {
      const { paused, inputs } = this.registry.queue(sessionId)
      if (paused && inputs.length === 1 && !this.liveOf(chatId)?.busy) this.setPaused(sessionId, false)
      this.emit(chatId, { type: 'queue', queue: this.queue(chatId) })
    }
    this.pump(await this.open(chatId))
    return { clientId, duplicate }
  }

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
    const input = this.registry.updateInput(sessionId, inputId, this.inputContent(chatId, sessionId, { text, images, files, quote }))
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

  // Whether a turn runs or an input is on its way to the engine.
  activity(chatId) {
    const state = this.liveOf(chatId)
    return { running: Boolean(state && (state.busy || state.rebuilding || state.handle?.running)) }
  }

  // A new input for the running turn: queued like any other, then steered. One
  // the turn does not take stays queued and goes after it; with no turn to
  // take it, it is an ordinary send.
  async steer(chatId, { text, images, files, quote, timeZone, clientId = randomUUID() }) {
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
    return Boolean(state && !state.rebuilding && state.handle?.running && this.engine(this.routeOf(state).engine).capabilities.steer)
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
    if (this.isHeld(sessionId, inputId)) throw new PartnerError('input-held', '这条消息正在编辑，保存后才能插话')
    if (input.content.voice || !this.canSteer(state)) throw new PartnerError('steer-unavailable', '现在不能插话，这条消息会按顺序发送')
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
      const lead = state.steering.keys().next().value === input.id ? this.voiceLead(state.sessionId) : ''
      await handle.steer({ clientId: input.clientId, text: lead + modelText(input.content), ...(staged ? { staged } : {}), ...(input.timeZone ? { timeZone: input.timeZone } : {}) })
      return { steering: waits() }
    } catch (error) {
      if (!waits()) return { steering: false }
      state.steering.delete(input.id)
      this.emit(state.chatId, { type: 'queue', queue: this.queue(state.chatId) })
      throw new PartnerError('steer-refused', `插话没有送达，消息还在队列里：${error?.message ?? error}`)
    }
  }

  // The model reads a steered input from here on.
  steerRead(state, route, clientId) {
    const message = this.registry.takeSteered(state.sessionId, clientId, { engine: route.engine })
    if (!message) return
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
  // voice task) lets what waits behind it go on.
  async interrupt(chatId, { holdQueue = true } = {}) {
    const state = this.liveOf(chatId)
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
    state.busy = true
    this.emit(chatId, { type: 'status', running: true })
    try {
      const { compacted } = await state.handle.compact()
      if (compacted) this.appendEvent(state, route, { clientId: `compacted:${randomUUID()}`, role: 'notice', source: 'host', content: { kind: 'compacted' } })
      return { compacted }
    } catch (error) {
      // A stop ends it like a stopped turn: noted in the timeline, not an error.
      if (error?.code === 'compaction-cancelled') {
        this.appendEvent(state, route, { clientId: `compaction-stopped:${randomUUID()}`, role: 'notice', source: 'host', content: { kind: 'interrupted' } })
        return { compacted: false }
      }
      throw new PartnerError('compaction-failed', `上下文压缩失败：${error?.message ?? error}`)
    } finally {
      state.busy = false
      this.emit(chatId, { type: 'status', running: false })
      this.pump(state)
    }
  }

  // The inputs waiting for the chat's session, why they wait when the queue
  // holds, and whether the engine it runs on takes inputs into a running turn
  // (`steerable`). An input handed to the running turn and not read yet is
  // marked `steering`.
  queue(chatId) {
    const sessionId = this.sessionIdOf(chatId)
    const { paused, inputs } = this.registry.queue(sessionId)
    const { engine } = this.routeFor(this.registry.session(sessionId))
    return {
      paused, inputs: inputs.map(input => (this.isSteering(sessionId, input.id) ? { ...input, steering: true } : input)),
      reason: paused ? this.holdReasons.get(sessionId) ?? null : null,
      steerable: this.engines.get(engine)?.capabilities.steer ?? false,
    }
  }

  removeQueued(chatId, inputId) {
    const sessionId = this.sessionIdOf(chatId)
    if (this.isSteering(sessionId, inputId)) return { removed: false }
    const removed = this.registry.removeInput(sessionId, inputId)
    if (removed) this.emit(chatId, { type: 'queue', queue: this.queue(chatId) })
    this.unhold(sessionId, inputId)
    return { removed }
  }

  async resumeQueue(chatId) {
    const state = await this.writable(chatId)
    this.setQueueHold(chatId, state.sessionId, false)
    this.pump(state)
    return this.queue(state.chatId)
  }

  // The model-facing identity of a partner session, as its next request will
  // receive it; a task no partner does has none (no persona, memory or rules).
  prompt(partnerId, sessionId = this.sessionIdOf(partnerId)) {
    if (!partnerId) {
      if (!sessionId || !this.registry.isTask(sessionId)) return {}
      const task = this.registry.task(sessionId)
      if (task.taskKind !== 'project' || !task.projectId) return {}
      return { project: composeProjectPrompt(this.registry.project(task.projectId)) }
    }
    return composePartnerPrompt(partnerPromptParts(this.registry, partnerId, sessionId), this.rules())
  }

  latestSeq(sessionId) {
    return this.registry.messagePage(sessionId, { limit: 1 }).messages.at(-1)?.seq ?? null
  }

  // Where the timeline stood when the partner's last turn ended normally,
  // while nothing has happened since: no new row, nothing running, no input
  // about to go and no decision waiting. In memory only, so it covers turns
  // this Host saw end; the thinking suggestion answers it (suggestion.js).
  completedRevision(chatId) {
    const state = this.liveOf(chatId)
    if (!state?.completedSeq || state.busy || state.rebuilding || state.handle?.running || state.interactions.size > 0 || this.isPaused(state)) return null
    const queue = this.registry.queue(state.sessionId)
    if (queue.inputs.length > 0 && !queue.paused) return null
    return this.latestSeq(state.sessionId) === state.completedSeq ? state.completedSeq : null
  }

  // The newest of the user's and the engine's words, with the directory the chat works in.
  suggestionMaterial(chatId, limit) {
    const chat = this.chat(chatId)
    return {
      messages: this.registry.messagePage(this.sessionIdOf(chatId), { limit, roles: ['user', 'assistant'] }).messages,
      workingDir: chat.workingDir,
    }
  }

  // The chat's auxiliary model: the partner's own choice, else the default of
  // the engine its session takes its next input on, the engine its settings
  // show. Null when that engine has none.
  auxiliaryRoute(chatId) {
    const { partnerId } = this.chat(chatId)
    const chosen = partnerId ? auxiliaryRoute(this.registry.capabilities(partnerId)) : null
    if (chosen) return { ...chosen, chosen: true }
    const { engine } = this.nextRoute(this.registry.session(this.sessionIdOf(chatId)))
    const fallback = this.engines.get(engine)?.auxiliaryDefault
    return fallback ? { engine, provider: fallback.provider, model: fallback.model, chosen: false } : null
  }

  // One reply of the partner's auxiliary model, with no tools, history or
  // session: for host features such as the thinking suggestion.
  async completeText(chatId, request) {
    const auxiliary = this.auxiliaryRoute(chatId)
    if (!auxiliary) throw new PartnerError('engine-unavailable', '这个引擎没有辅助模型')
    const { chosen: _chosen, ...route } = auxiliary
    return this.engine(route.engine).completeText({ route, ...request })
  }

  // Vora's active model route across any attached engine (DSH or Codex), read
  // without opening her session or checking whether she is paused.
  mainModelRoute() {
    const partner = this.registry.getDefault()
    if (!partner) throw new PartnerError('not-found', '还没有默认伙伴 Vora')
    const session = partner.canonicalSessionId ? this.registry.session(partner.canonicalSessionId) : { partnerId: partner.id }
    const route = this.nextRoute(session)
    const engine = this.engine(route.engine)
    if (route.model) {
      return {
        engine: route.engine,
        ...(route.provider ? { provider: route.provider } : {}),
        model: route.model,
        ...(route.reasoningEffort ? { reasoningEffort: route.reasoningEffort } : {}),
      }
    }
    const fallback = engine.defaultModel?.() ?? engine.auxiliaryDefault
    if (!fallback?.model) throw new PartnerError('model-unavailable', 'Vora 还没有可用的模型')
    return {
      engine: route.engine,
      ...(fallback.provider ? { provider: fallback.provider } : {}),
      model: fallback.model,
    }
  }

  // One reply on Vora's active model across whichever engine runs her (DSH or Codex),
  // with no tools, history, or session: for built-in Vora Apps.
  async completeMainText({ system, prompt, maxTokens = 1200, temperature, signal }) {
    const route = this.mainModelRoute()
    const engine = this.engine(route.engine)
    const text = await engine.completeText({
      route,
      system,
      prompt,
      maxTokens,
      ...(temperature === undefined ? {} : { temperature }),
      signal,
    })
    const model = route.provider ? `${route.provider}/${route.model}` : `${route.engine}/${route.model}`
    return { text, model }
  }

  pendingInteractions(chatId) {
    return [...(this.liveOf(chatId)?.interactions.values() ?? [])]
  }

  respond(chatId, interactionId, answer) {
    const state = this.liveOf(chatId)
    const interaction = state?.interactions.get(interactionId)
    if (!interaction) throw new PartnerError('not-found', '这项确认已经结束或不存在')
    if (interaction.kind === 'approval' && !['allow', 'reject'].includes(answer?.decision)) throw new PartnerError('invalid-answer', '审批只能批准或拒绝')
    if (interaction.kind === 'question' && !Array.isArray(answer?.answers)) throw new PartnerError('invalid-answer', '回答格式无效')
    const settle = state.approvals.get(interactionId)
    if (settle) settle(answer.decision === 'allow' ? 'allowed' : 'rejected')
    else state.handle.respond(interactionId, answer)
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
    if (this.closed || state.busy || state.rebuilding || !state.handle || state.handle.running || this.isPaused(state)) return
    const { paused, inputs: [input] } = this.registry.queue(state.sessionId)
    if (paused || !input || this.isHeld(state.sessionId, input.id)) return
    const session = this.registry.session(state.sessionId)
    const target = this.pendingSwitch(session)
    if (target) {
      this.switchEngine(state, target)
      return
    }
    if (this.workspaceChanged(session, this.chat(state.chatId))) {
      this.rebuildWorkspace(state)
      return
    }
    const handle = state.handle
    // Busy before the engine is called, so nothing it reports re-enters here.
    state.busy = true
    if (!input.content.images?.length && !input.content.files?.length) {
      this.dispatch(state, handle, input, null)
      return
    }
    this.stageAttachments(state, handle, input).then(staged => this.dispatch(state, handle, input, staged), error => this.deliveryFailed(state, input, error))
  }

  workspaceChanged(session, chat) {
    if (!session.taskKind || !session.workspace) return false
    const desired = { cwd: chat.workingDir, roots: chat.writableRoots }
    return JSON.stringify(session.workspace) !== JSON.stringify(desired)
  }

  rebuildWorkspace(state) {
    state.busy = true
    const from = this.routeOf(state)
    state.rebuilding = this.replaceNative(state, 'project-folders', from).catch(error => {
      if (this.live.get(state.sessionId) === state) this.live.delete(state.sessionId)
      state.token = null
      this.report(error, '更新项目文件夹上下文失败')
      this.appendEvent(state, from, { clientId: `workspace-failed:${randomUUID()}`, role: 'error', content: { kind: 'rebuild-failed', reason: 'project-folders', message: error?.message ?? String(error) } })
      this.setQueueHold(state.chatId, state.sessionId, true, QUEUE_HOLDS.deliveryFailed)
    }).finally(() => {
      state.rebuilding = null
      state.busy = false
      this.pump(state)
    })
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
      this.setQueueHold(state.chatId, state.sessionId, true, QUEUE_HOLDS.deliveryFailed)
    }).finally(() => {
      state.rebuilding = null
      state.busy = false
      this.pump(state)
    })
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
    // A handle replaced while attachments were staged belongs to whoever replaced it.
    if (this.closed || state.handle !== handle) return
    // Held while its attachments were staged: the end of the edit pumps again.
    if (this.isHeld(state.sessionId, input.id)) {
      state.busy = false
      return
    }
    const route = this.routeOf(state)
    const lead = this.voiceLead(state.sessionId)
    let attempted = null
    const deliver = ({ input: taken }) => {
      attempted = taken
      handle.send({ clientId: taken.clientId, text: lead + modelText(taken.content), ...(staged ? { staged } : {}), ...(taken.timeZone ? { timeZone: taken.timeZone } : {}) })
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
      // The staged input was edited, removed or held meanwhile; look at the queue again.
      if (staged) this.pump(state)
      return
    }
    this.emit(state.chatId, { type: 'message', message: dispatched.message })
    this.emit(state.chatId, { type: 'queue', queue: this.queue(state.chatId) })
  }

  // Nothing was handed over: the input is still first in the queue. The queue
  // holds until resumed, so one failure is not repeated on every later event.
  deliveryFailed(state, input, error) {
    state.busy = false
    this.report(error, '投递输入失败')
    this.appendEvent(state, this.routeOf(state), { clientId: `send-failed:${randomUUID()}`, role: 'error', content: { kind: 'send-failed', clientId: input?.clientId ?? null, message: error?.message ?? String(error) } })
    this.setQueueHold(state.chatId, state.sessionId, true, QUEUE_HOLDS.deliveryFailed)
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

  // What Vora said in a voice call since she last took an input; it leads that input.
  voiceLead(sessionId) {
    return voiceCallLead(this.registry.voiceCallsSince(sessionId, LEAD_NOTES))
  }

  // One stretch of a voice call in Vora's timeline. The voice model answered it
  // itself; it reaches her model with her next input (voiceLead) and in a
  // handoff. `clientId` makes a repeated record a no-op. Nothing is recorded
  // for a stretch without words.
  recordVoiceCall(partnerId, { clientId, lines }) {
    const sessionId = this.sessionOf(partnerId)
    if (this.registry.findMessage(sessionId, clientId)) return null
    const content = voiceCallContent(lines)
    if (!content.lines.length) return null
    const message = this.registry.appendMessage(sessionId, { clientId, role: 'notice', content, source: 'dsh-call', engine: this.routeFor(this.registry.session(sessionId)).engine })
    this.emit(partnerId, { type: 'message', message })
    return message
  }

  // `source` names who produced the row: the engine, or the plugin that handed the engine an input.
  appendEvent(state, route, { clientId, role, content, toolUseId = null, model = null, source = route.engine }) {
    const message = this.registry.appendMessage(state.sessionId, { clientId, role, content, toolUseId, source, engine: route.engine, model })
    this.emit(state.chatId, { type: 'message', message })
    return message
  }

  handle(state, route, event) {
    switch (event.type) {
      case 'message':
        this.appendEvent(state, route, { ...event, content: this.engineContent(state.chatId, event.content) })
        return
      case 'interaction':
        state.interactions.set(event.interaction.id, event.interaction)
        this.emit(state.chatId, event)
        return
      case 'interaction-settled': {
        const interaction = state.interactions.get(event.id)
        state.interactions.delete(event.id)
        const content = event.kind === 'approval'
          ? { toolName: interaction?.toolName ?? null, reason: interaction?.reason ?? null, outcome: event.outcome }
          : { questions: interaction?.questions ?? [], outcome: event.outcome, answer: event.answer ?? null }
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
        this.emit(state.chatId, event)
        // The engine reports the turn's end before it is idle again; the next input goes once it is.
        if (!event.running) this.pump(state)
        return
      case 'delta':
        this.emit(state.chatId, event)
        return
      default:
        throw new TypeError(`unknown engine event ${event.type}`)
    }
  }

  endTurn(state, route, event) {
    state.busy = false
    this.cancelApprovals(state)
    this.endSteering(state)
    state.completedSeq = event.outcome === 'completed' && !event.fault ? this.latestSeq(state.sessionId) : null
    if (event.outcome === 'error') {
      this.appendEvent(state, route, { clientId: `turn-error:${state.handle.id}:${randomUUID()}`, role: 'error', content: { kind: 'turn-failed', code: event.error?.code ?? 'unknown', message: event.error?.message ?? '', fault: event.fault ?? null } })
      state.failureStreak += 1
      if (state.failureStreak >= FAILURE_STREAK_LIMIT) this.setQueueHold(state.chatId, state.sessionId, true, QUEUE_HOLDS.consecutiveErrors)
    } else {
      state.failureStreak = 0
      if (event.outcome === 'interrupted') this.appendEvent(state, route, { clientId: `turn-interrupted:${state.handle.id}:${randomUUID()}`, role: 'notice', content: { kind: 'interrupted' } })
    }
    this.emit(state.chatId, event)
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
  // the session already answers with, so there is nothing to note. Without a native session yet, the first
  // start opens on whatever was chosen.
  async changeRoute(chatId, route, names = {}) {
    const next = storedRoute(route)
    const sessionId = this.sessionIdOf(chatId)
    const session = this.registry.session(sessionId)
    const current = this.routeFor(session)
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
    const model = !names.running && differs(['provider', 'model', 'reasoningEffort'])
    const permission = differs(['permission'])
    if (model) this.noteModel(chatId, sessionId, next, names)
    if (permission) this.notePermission(chatId, sessionId, next)
    if (model || permission) this.liveOf(chatId)?.handle?.routeChanged?.()
  }

  // The timeline says from where on the session ran with another permission mode (a host note, like a model change).
  notePermission(chatId, sessionId, route) {
    const permission = route.permission ?? PERMISSION_ASK
    const content = { kind: 'permission-change', permission, permissionName: PERMISSION_MODES[permission]?.name ?? permission }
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

  // The partner's skills, Apps, connectors or projects changed: its live sessions read them again before their next request.
  refresh(partnerId) {
    for (const state of this.statesOf(partnerId)) state.handle?.refresh()
  }

  refreshPartners() {
    for (const state of this.live.values()) if (state.partnerId) state.handle?.refresh()
  }

  // A paused partner neither runs nor takes input: what runs stops, and the
  // queue waits until the partner is resumed.
  async pause(partnerId) {
    await Promise.all(this.statesOf(partnerId).map(state => this.interrupt(state.chatId)))
  }

  resume(partnerId) {
    for (const state of this.statesOf(partnerId)) this.pump(state)
  }

  // Who does a project task from now on: a partner, or the plain Agent (null). `route` is what they answer with.
  async assign(taskId, partnerId, route) {
    const task = this.registry.task(taskId)
    if (task.partnerId === partnerId) return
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
        const next = route ?? this.nextRoute(session)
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
    await this.release(partnerId)
    this.registry.delete(partnerId)
    this.emit(partnerId, { type: 'removed' })
  }

  // Ends the live session of one chat, e.g. before it is deleted; the native session record stays.
  async release(chatId) {
    const state = this.liveOf(chatId)
    if (!state) return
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
    this.dropHolds()
    await Promise.allSettled([...this.opening.values(), ...this.detaching])
    const states = [...this.live.values()]
    for (const state of states) this.cancelApprovals(state)
    this.live.clear()
    await Promise.allSettled(states.map(state => { state.token = null; return state.handle?.close() }))
  }
}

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
