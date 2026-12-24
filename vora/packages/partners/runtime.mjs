/** Engine-neutral Vora Partners runtime (zero Cordis or DSH dependencies). */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { findAgy, probeAntigravity, startAgyInstall, startAgyLogin, startAgyUpdate } from './core/antigravity/cli.js'
import { ANTIGRAVITY_ENGINE_ID, ANTIGRAVITY_SOURCE, AntigravityEngine } from './core/antigravity/engine.js'
import { agyArguments } from './core/antigravity/host.js'
import { CODEX_APP_LOCATIONS, codexApp, codexLoginCommand, findCodex } from './core/codex/discovery.js'
import { CODEX_ENGINE_ID, CODEX_SOURCE, CodexEngine } from './core/codex/engine.js'
import { PartnerConductor } from './core/engine/conductor.js'
import { EngineConnection } from './core/engine/connection.js'
import { DefaultModelChoice } from './core/engine/default-model.js'
import { LastChoice } from './core/engine/last-choice.js'
import { PartnerFeed } from './core/engine/feed.js'
import { ModelPicks } from './core/engine/model-picks.js'
import { ProductCapabilities } from './core/engine/products.js'
import { PartnerSettings } from './core/engine/settings.js'
import { PartnerSuggestions } from './core/engine/suggestion.js'
import { VoicePort } from './core/engine/voice-port.js'
import { PartnerError } from './core/partners/errors.js'
import { PartnerRegistry } from './core/partners/registry.js'
import { ASSISTANT_ROOT, cachedAssistantSettings } from './config.js'
import { assistantSlot, readAssistantRules } from './context.js'

export const DEFAULT_PARTNER_NAME = 'Vora'
export const DEFAULT_ENGINE_ID = 'dsh'

const MODEL_PICKS_FILE = 'model-picks.json'
const DEFAULT_MODEL_FILE = 'default-model.json'
const LAST_CHOICE_FILE = 'last-choice.json'
const CODEX_CONNECTION_FILE = 'codex-connection.json'
const ANTIGRAVITY_CONNECTION_FILE = 'antigravity-connection.json'
const ANTIGRAVITY_DATA_DIR = 'antigravity'

export function partnerRules(settings = cachedAssistantSettings(), rows = readAssistantRules()) {
  return {
    partnerPersona: assistantSlot(settings, 'partner.persona', rows),
    partnerMemory: assistantSlot(settings, 'partner.memory', rows),
    mainRules: assistantSlot(settings, 'main.rules', rows),
  }
}

export const DEFAULT_PARTNER_SOUL = readFileSync(new URL('./vora-soul.md', import.meta.url), 'utf8')

const RETIRED_NAME = 'Eva'
const RETIRED_SOUL_OPENING = '你叫 Eva，女性，是 Boss 的长期生活与工作助手：名字取自《新世纪福音战士》，紫色 🟣 是你的标记。'
const SOUL_OPENING = DEFAULT_PARTNER_SOUL.slice(0, DEFAULT_PARTNER_SOUL.indexOf('。') + 1)

function renameRetiredDefault(registry, partner) {
  const changes = {}
  const soul = registry.home(partner.id).readSoul()
  if (partner.name === RETIRED_NAME) changes.name = DEFAULT_PARTNER_NAME
  if (soul.startsWith(RETIRED_SOUL_OPENING)) changes.soul = SOUL_OPENING + soul.slice(RETIRED_SOUL_OPENING.length)
  if (!Object.keys(changes).length) return partner
  try {
    return registry.update(partner.id, changes)
  } catch (error) {
    if (error.code !== 'duplicate-name') throw error
    return changes.soul ? registry.update(partner.id, { soul: changes.soul }) : partner
  }
}

export function ensureDefaultPartner(registry) {
  const existing = registry.getDefault()
  if (existing) return renameRetiredDefault(registry, existing)
  try {
    return registry.create({ name: DEFAULT_PARTNER_NAME, kind: 'default', soul: DEFAULT_PARTNER_SOUL })
  } catch (error) {
    if (error.code === 'duplicate-name' || error.code === 'default-exists') return registry.getDefault()
    throw error
  }
}

export const CODEX_MISSING_MESSAGE = '没找到 ChatGPT。安装 ChatGPT 桌面版或 Codex 命令行工具后再试'
const CODEX_INSTALL_ACTION = '安装 ChatGPT 桌面版或 Codex 命令行工具后再打开'
export const CODEX_DISCONNECTED_MESSAGE = 'ChatGPT 已断开。在设置的「模型供应商」里恢复后再用'
const RESTORE_ACTION = '在设置的「模型供应商」里恢复'

function codexAccess({ conductor, connection, defaultChoice, logger, shrinkImage, searchPath = true, appLocations = CODEX_APP_LOCATIONS, env = {} }) {
  const environment = { ...process.env, ...env }
  let engine = null
  const locate = () => findCodex({ env: searchPath ? environment : { ...environment, PATH: '' }, appLocations })
  const find = () => {
    if (engine || conductor.closed || connection.disconnected) return
    const located = locate()
    if (!located.found) return
    engine = new CodexEngine({
      binaryPath: located.path,
      env: environment,
      logger,
      shrinkImage,
      ownConfig: () => connection.ownConfig,
      preferredModel: () => {
        const chosen = defaultChoice.read()
        return chosen?.engine === CODEX_ENGINE_ID ? chosen.model : null
      },
    })
    conductor.attachEngine(engine)
  }
  const detach = async () => {
    if (!engine) return
    const leaving = engine
    engine = null
    await conductor.detachEngine(CODEX_ENGINE_ID)
    await leaving.shutdown()
  }
  const program = () => {
    const path = engine?.binaryPath ?? (locate().path || null)
    return path ? { path, app: codexApp(path)?.name ?? null, loginCommand: codexLoginCommand(path) } : null
  }
  return {
    find,
    unavailable: () => (connection.disconnected ? CODEX_DISCONNECTED_MESSAGE : CODEX_MISSING_MESSAGE),
    absent() {
      if (connection.disconnected) return [{ engine: CODEX_ENGINE_ID, id: CODEX_SOURCE.id, name: CODEX_SOURCE.name, code: 'disconnected', message: CODEX_DISCONNECTED_MESSAGE, action: RESTORE_ACTION }]
      find()
      return engine ? [] : [{ engine: CODEX_ENGINE_ID, id: CODEX_SOURCE.id, name: CODEX_SOURCE.name, code: 'missing', message: CODEX_MISSING_MESSAGE, action: CODEX_INSTALL_ACTION }]
    },
    async status() {
      if (connection.disconnected) return { state: 'disconnected', program: program(), account: null }
      find()
      if (!engine) return { state: 'missing', program: null, account: null }
      try {
        const { account, requiresOpenaiAuth } = await engine.account()
        if (!account && requiresOpenaiAuth !== false) return { state: 'signed-out', program: program(), account: null }
        const usage = account?.type === 'chatgpt' ? await engine.usage() : null
        return { state: 'connected', program: program(), account: account ? { type: account.type, email: account.email ?? null, plan: account.planType ?? null } : null, usage }
      } catch (error) {
        return { state: 'unavailable', program: program(), account: null, message: `ChatGPT 没有响应：${error?.message ?? String(error)}` }
      }
    },
    async disconnect() {
      connection.disconnected = true
      await detach()
    },
    restore() {
      connection.disconnected = false
      find()
    },
    ownConfig: () => connection.ownConfig,
    setOwnConfig(enabled) {
      connection.ownConfig = enabled
      engine?.ownConfigChanged()
    },
    openApp() {
      const app = codexApp(program()?.path)
      if (!app || process.platform !== 'darwin' || !existsSync(app.bundle)) throw new PartnerError('app-unavailable', '这个 Codex 不是桌面版自带的，用登录命令登录')
      spawn('open', [app.bundle], { detached: true, stdio: 'ignore' }).unref()
    },
    close: detach,
  }
}

const ANTIGRAVITY_MISSING_MESSAGE = '没找到 Antigravity CLI。在设置的「模型供应商」里安装后再试'
const ANTIGRAVITY_INSTALL_ACTION = '在设置的「模型供应商」里安装后再打开'
const ANTIGRAVITY_DISCONNECTED_MESSAGE = 'Antigravity 已断开。在设置的「模型供应商」里恢复后再用'

// The engine on the user's own `agy`: attached while the program is there and the user has not disconnected it.
function antigravityLink({ conductor, connection, defaultChoice, logger, shrinkImage, dataDir, env = {}, locations }) {
  const environment = { ...process.env, ...env }
  let engine = null
  const find = () => {
    if (engine || conductor.closed || connection.disconnected) return
    const located = findAgy({ env: environment, ...(locations ? { locations } : {}) })
    if (!located.found) return
    engine = new AntigravityEngine({
      binaryPath: located.path, dataDir, env: environment, logger, shrinkImage,
      ownConfig: () => connection.ownConfig,
      preferredModel: () => {
        const chosen = defaultChoice.read()
        return chosen?.engine === ANTIGRAVITY_ENGINE_ID ? chosen.model : null
      },
    })
    conductor.attachEngine(engine)
  }
  const detach = async () => {
    if (!engine) return
    const leaving = engine
    engine = null
    await conductor.detachEngine(ANTIGRAVITY_ENGINE_ID)
    await leaving.shutdown()
  }
  const absent = (code, message, action) => ({ engine: ANTIGRAVITY_ENGINE_ID, ...ANTIGRAVITY_SOURCE, code, message, action })
  return {
    find,
    unavailable: () => (connection.disconnected ? ANTIGRAVITY_DISCONNECTED_MESSAGE : ANTIGRAVITY_MISSING_MESSAGE),
    absent() {
      if (connection.disconnected) return [absent('disconnected', ANTIGRAVITY_DISCONNECTED_MESSAGE, RESTORE_ACTION)]
      find()
      return engine ? [] : [absent('missing', ANTIGRAVITY_MISSING_MESSAGE, ANTIGRAVITY_INSTALL_ACTION)]
    },
    get disconnected() { return connection.disconnected },
    get ownConfig() { return connection.ownConfig },
    async disconnect() {
      connection.disconnected = true
      await detach()
    },
    restore() {
      connection.disconnected = false
      find()
    },
    setOwnConfig(enabled) {
      if (enabled && !agyArguments({ dataDir, ownConfig: true })) throw new PartnerError('own-config-unavailable', '你的 Antigravity 配置和 Vora 的数据不在同一个磁盘，不能沿用')
      connection.ownConfig = enabled
      engine?.renew()
    },
    // The settings row saw who is signed in, or finished a task: what the engine knew of the program may be over.
    learned(state) {
      if (state === 'signed-out') engine?.forgetModels()
      else if (state === 'connected') find()
    },
    changed() {
      find()
      engine?.renew()
    },
    close: detach,
  }
}

const TASK_STATES = Object.freeze({ install: 'installing', update: 'updating', login: 'signing-in' })
const TASK_NEEDS = Object.freeze({ install: 'missing', update: 'outdated', login: 'signed-out' })
const TASK_REFUSED = Object.freeze({ install: 'Antigravity CLI 已经装好', update: '现在不需要更新', login: '现在不能登录' })

/** The settings row's side of `agy`: its state and the task the user started there. `link` is the engine on it. */
export function antigravityAccess({ env = {}, locations, appLocations, install = startAgyInstall, link = null } = {}) {
  const environment = { ...process.env, ...env }
  const probe = () => probeAntigravity({ env: environment, locations, appLocations })
  let task = null
  let failure = null
  // What `agy` last said of itself. Asking takes seconds, and the choices about the connection change none of it.
  let seen = null
  const view = state => {
    if (task) return { ...state, state: TASK_STATES[task.kind], step: task.step, failure: null }
    if (!link) return { ...state, failure }
    return { ...state, ...(state.state === 'connected' && link.disconnected ? { state: 'disconnected' } : {}), ownConfig: link.ownConfig, failure }
  }
  const chosen = async () => view(seen ??= await probe())
  return {
    async status() {
      seen = await probe()
      if (!task) link?.learned(seen.state)
      return view(seen)
    },
    async start(kind) {
      if (!Object.hasOwn(TASK_STATES, kind)) throw new PartnerError('invalid-argument', `unknown Antigravity task ${kind}`)
      if (task) return this.status()
      const state = await probe()
      if (state.state !== TASK_NEEDS[kind] || (kind === 'install' && !state.installable)) throw new PartnerError('antigravity-task-refused', TASK_REFUSED[kind])
      failure = null
      const entry = { kind, step: null }
      const running = kind === 'install' ? install({ env: environment, onStep: step => { entry.step = step } })
        : kind === 'update' ? startAgyUpdate(state.path, { env: environment })
          : startAgyLogin(state.path, { env: environment })
      entry.cancel = running.cancel
      task = entry
      running.done.then(result => {
        if (task !== entry) return
        task = null
        failure = result.ok || !result.message ? null : { kind, message: result.message }
        if (result.ok) link?.changed()
      })
      return this.status()
    },
    async disconnect() { await link.disconnect(); return chosen() },
    async restore() { link.restore(); return chosen() },
    async setOwnConfig(enabled) { link.setOwnConfig(enabled); return chosen() },
    async cancel() {
      const running = task
      task = null
      running?.cancel()
      return this.status()
    },
    async close() {
      const running = task
      task = null
      running?.cancel()
      await link?.close()
    },
  }
}

function partnerEngines({ registry, conductor, codex, antigravity }) {
  const using = engineId => registry.list({ includeHidden: true })
    .filter(partner => partner.canonicalSessionId && conductor.routeFor(registry.session(partner.canonicalSessionId)).engine === engineId)
    .map(partner => partner.name)
  async function dsh() {
    const engine = conductor.engines.get(DEFAULT_ENGINE_ID)
    if (!engine) return { state: 'unavailable', message: conductor.unavailable(DEFAULT_ENGINE_ID), partners: using(DEFAULT_ENGINE_ID) }
    const catalog = await engine.catalog()
    return { state: 'connected', sources: catalog.sources.length, models: catalog.sources.reduce((sum, source) => sum + source.models.length, 0), partners: using(DEFAULT_ENGINE_ID) }
  }
  return {
    async status() {
      const [dshStatus, codexStatus] = await Promise.all([dsh(), codex.status()])
      return { dsh: dshStatus, codex: { ...codexStatus, ownConfig: codex.ownConfig(), partners: using(CODEX_ENGINE_ID) } }
    },
    setCodexOwnConfig(enabled) { codex.setOwnConfig(enabled); return this.status() },
    async disconnectCodex() { await codex.disconnect(); return this.status() },
    restoreCodex() { codex.restore(); return this.status() },
    openCodexApp() { codex.openApp(); return {} },
    antigravityStatus: () => antigravity.status(),
    startAntigravityTask: task => antigravity.start(task),
    cancelAntigravityTask: () => antigravity.cancel(),
    disconnectAntigravity: () => antigravity.disconnect(),
    restoreAntigravity: () => antigravity.restore(),
    setAntigravityOwnConfig: enabled => antigravity.setOwnConfig(enabled),
  }
}

const noopLogger = { debug() {}, info() {}, warn() {}, error() {} }

/**
 * Create the engine-neutral Vora Partners runtime.
 * Any execution engine (DSH, Codex, Antigravity) attaches via `conductor.attachEngine(...)`.
 */
export function createPartnersRuntime({
  root = ASSISTANT_ROOT,
  products = new ProductCapabilities(),
  connectors,
  defaultRoute = { engine: DEFAULT_ENGINE_ID, preset: 'standard' },
  dshEngine = null,
  dshUnavailable = () => 'DSH 引擎不可用',
  projects = { list: () => [], async pick() { throw new PartnerError('picker-unavailable', '无法打开文件夹选择框') } },
  fitImage = image => image,
  shrinkImage = image => image,
  codex: codexOptions = {},
  antigravity: antigravityOptions = {},
  logger = noopLogger,
} = {}) {
  const registry = new PartnerRegistry(root)
  ensureDefaultPartner(registry)
  const defaultChoice = new DefaultModelChoice(join(registry.root, DEFAULT_MODEL_FILE))
  let codex = null
  let link = null
  const unavailable = { [DEFAULT_ENGINE_ID]: () => dshUnavailable(), [CODEX_ENGINE_ID]: () => codex.unavailable(), [ANTIGRAVITY_ENGINE_ID]: () => link.unavailable() }
  const conductor = new PartnerConductor({
    registry,
    unavailable: id => unavailable[id]?.() ?? null,
    defaultRoute,
    rules: () => partnerRules(),
    report: (error, context) => logger.warn?.(context, error),
    products,
    connectors,
    projects,
  })
  if (dshEngine) conductor.attachEngine(dshEngine)
  codex = codexAccess({
    conductor,
    connection: new EngineConnection(join(registry.root, CODEX_CONNECTION_FILE)),
    defaultChoice,
    logger,
    shrinkImage,
    ...codexOptions,
  })
  link = antigravityLink({
    conductor,
    connection: new EngineConnection(join(registry.root, ANTIGRAVITY_CONNECTION_FILE)),
    defaultChoice,
    logger,
    shrinkImage,
    dataDir: join(registry.root, ANTIGRAVITY_DATA_DIR),
    ...antigravityOptions,
  })
  const antigravity = antigravityAccess({ ...antigravityOptions, link })
  const engines = partnerEngines({ registry, conductor, codex, antigravity })
  const feed = new PartnerFeed(conductor)
  const settings = new PartnerSettings({
    registry,
    conductor,
    picks: new ModelPicks(join(registry.root, MODEL_PICKS_FILE)),
    defaultChoice,
    lastChoice: new LastChoice(join(registry.root, LAST_CHOICE_FILE)),
    absentEngines: () => [
      ...(conductor.engines.has(DEFAULT_ENGINE_ID) ? [] : [{ engine: DEFAULT_ENGINE_ID, id: DEFAULT_ENGINE_ID, name: 'DSH', code: 'unavailable', message: dshUnavailable() }]),
      ...codex.absent(),
      ...link.absent(),
    ],
    fitImage,
  })
  const suggestions = new PartnerSuggestions({ conductor, enabled: () => cachedAssistantSettings().thinkingSuggestions })
  const voice = new VoicePort({ registry, conductor })
  codex.find()
  link.find()

  let closed = false
  async function close() {
    if (closed) return
    closed = true
    voice.close()
    await Promise.all([antigravity.close(), codex.close()])
    if (conductor.engines.has(DEFAULT_ENGINE_ID)) await conductor.detachEngine(DEFAULT_ENGINE_ID)
    feed.close()
    await conductor.close()
    registry.close()
  }

  return {
    registry,
    conductor,
    products,
    feed,
    settings,
    suggestions,
    engines,
    voice,
    get dsh() { return conductor.engines.get(DEFAULT_ENGINE_ID) ?? null },
    close,
  }
}
