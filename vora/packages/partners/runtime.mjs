/** Engine-neutral Vora Partners runtime (zero Cordis or DSH dependencies). */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CODEX_APP_LOCATIONS, codexApp, codexLoginCommand, findCodex } from './core/codex/discovery.js'
import { CODEX_ENGINE_ID, CODEX_SOURCE, CodexEngine } from './core/codex/engine.js'
import { withQuickModel } from './core/engine/capabilities.js'
import { PartnerConductor } from './core/engine/conductor.js'
import { EngineConnection } from './core/engine/connection.js'
import { DefaultModelChoice } from './core/engine/default-model.js'
import { LastChoice } from './core/engine/last-choice.js'
import { PartnerFeed } from './core/engine/feed.js'
import { createGroups } from './core/groups/index.js'
import { ModelPicks } from './core/engine/model-picks.js'
import { ProductCapabilities } from './core/engine/products.js'
import { ProfileStudy } from './core/engine/profile-study.js'
import { PartnerSettings } from './core/engine/settings.js'
import { PartnerSuggestions } from './core/engine/suggestion.js'
import { ConversationTitles } from './core/engine/title.js'
import { VoicePort } from './core/engine/voice-port.js'
import { PartnerError } from './core/partners/errors.js'
import { PartnerRegistry } from './core/partners/registry.js'
import { PromptEdits } from './core/prompts/shipped.js'
import { ASSISTANT_ROOT, cachedAssistantSettings } from './config.js'
import { Greetings } from './core/greeting/greeting.js'
import { FirstTalk, armFirstTalk } from './core/first-talk/first-talk.js'
import { assistantSlot, readAssistantRules } from './context.js'
import { RESTORE_ACTION, programAccess, programLink } from './program-access.js'
import { windowsProgram } from './core/engine/windows-program.js'
import { antigravityKind, opencodeKind, piKind } from './program-kinds.js'
import { readChangelog } from '../changelog/index.mjs'
import { movedPath } from '../data-home/index.mjs'

export const DEFAULT_PARTNER_NAME = 'Vora'
export const DEFAULT_ENGINE_ID = 'dsh'

const MODEL_PICKS_FILE = 'model-picks.json'
const DEFAULT_MODEL_FILE = 'default-model.json'
const LAST_CHOICE_FILE = 'last-choice.json'
const CODEX_CONNECTION_FILE = 'codex-connection.json'
const PROMPT_EDITS_FILE = 'prompt-edits.json'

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
    // She answers at once from her first words on; other partners start without quick replies.
    const partner = registry.create({ name: DEFAULT_PARTNER_NAME, kind: 'default', soul: DEFAULT_PARTNER_SOUL, capabilities: withQuickModel({}, { enabled: true }) })
    // Only an installation that never had her is new to its user.
    armFirstTalk(registry.root)
    return partner
  } catch (error) {
    if (error.code === 'duplicate-name' || error.code === 'default-exists') return registry.getDefault()
    throw error
  }
}

export const CODEX_MISSING_MESSAGE = '没找到 ChatGPT。安装 ChatGPT 桌面版或 Codex 命令行工具后再试'
const CODEX_INSTALL_ACTION = '安装 ChatGPT 桌面版或 Codex 命令行工具后再打开'
export const CODEX_DISCONNECTED_MESSAGE = 'ChatGPT 已断开。在设置的「模型引擎」里恢复后再用'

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

/** The settings row's side of `agy` alone. */
export const antigravityAccess = ({ link = null, ...options } = {}) => programAccess({ kind: antigravityKind(options), link })

// `programs`: the settings rows of the official programs the user installs, by engine ID (program-access.js).
function partnerEngines({ registry, conductor, codex, programs }) {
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
    programs,
  }
}

const noopLogger = { debug() {}, info() {}, warn() {}, error() {} }

/**
 * Create the engine-neutral Vora Partners runtime.
 * Any execution engine (DSH, Codex, Antigravity, OpenCode, Pi) attaches via `conductor.attachEngine(...)`.
 */
export function createPartnersRuntime({
  root = ASSISTANT_ROOT,
  products = new ProductCapabilities(),
  connectors,
  defaultRoute = { engine: DEFAULT_ENGINE_ID, preset: 'standard' },
  dshEngine = null,
  dshUnavailable = () => 'DeepSeek Harness 不可用',
  projects = { list: () => [], async pick() { throw new PartnerError('picker-unavailable', '无法打开文件夹选择框') } },
  fitImage = image => image,
  shrinkImage = image => image,
  codex: codexOptions = {},
  antigravity = {},
  opencode = {},
  pi = {},
  openUrl,
  logger = noopLogger,
} = {}) {
  const registry = new PartnerRegistry(root)
  ensureDefaultPartner(registry)
  const defaultChoice = new DefaultModelChoice(join(registry.root, DEFAULT_MODEL_FILE))
  let codex = null
  const kinds = [antigravityKind(antigravity), opencodeKind({ openUrl, ...opencode }), piKind(pi)]
    .map(kind => process.platform === 'win32' ? windowsProgram(kind, { root: registry.root }) : kind)
  const links = new Map()
  const unavailable = id => (id === DEFAULT_ENGINE_ID ? dshUnavailable() : id === CODEX_ENGINE_ID ? codex.unavailable() : links.get(id)?.unavailable() ?? null)
  const conductor = new PartnerConductor({
    moved: movedPath,
    registry,
    unavailable,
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
  // Each keeps its choices and its data under its engine ID.
  for (const kind of kinds) {
    links.set(kind.id, programLink({
      kind, conductor, defaultChoice,
      connection: new EngineConnection(join(registry.root, `${kind.id}-connection.json`)),
      engineOptions: { dataDir: join(registry.root, kind.id), logger, shrinkImage },
    }))
  }
  const programs = Object.fromEntries(kinds.map(kind => [kind.id, programAccess({ kind, link: links.get(kind.id) })]))
  const engines = partnerEngines({ registry, conductor, codex, programs })
  const feed = new PartnerFeed(conductor)
  const settings = new PartnerSettings({
    registry,
    conductor,
    picks: new ModelPicks(join(registry.root, MODEL_PICKS_FILE)),
    defaultChoice,
    lastChoice: new LastChoice(join(registry.root, LAST_CHOICE_FILE)),
    absentEngines: () => [
      ...(conductor.engines.has(DEFAULT_ENGINE_ID) ? [] : [{ engine: DEFAULT_ENGINE_ID, id: DEFAULT_ENGINE_ID, name: 'DeepSeek Harness', code: 'unavailable', message: dshUnavailable() }]),
      ...codex.absent(),
      ...[...links.values()].flatMap(link => link.absent()),
    ],
    fitImage,
  })
  // The newest entry of the changelog is the version of the app (scripts/changelog.mjs).
  const prompts = new PromptEdits(join(registry.root, PROMPT_EDITS_FILE), readChangelog()[0].version)
  const suggestions = new PartnerSuggestions({ conductor })
  const titles = new ConversationTitles({ registry, conductor })
  const study = new ProfileStudy({ registry, conductor })
  const voice = new VoicePort({ registry, conductor })
  const groups = createGroups({ registry, conductor, report: (error, context) => logger.warn?.(context, error) })
  const firstTalk = new FirstTalk({ conductor })
  const greetings = new Greetings({ conductor, groups })
  codex.find()
  for (const link of links.values()) link.find()

  let closed = false
  async function close() {
    if (closed) return
    closed = true
    titles.close()
    study.close()
    voice.close()
    firstTalk.close()
    greetings.close()
    // What the groups' sessions do ends as the user's own does: with the engines.
    await groups.close()
    await Promise.all([...Object.values(programs).map(program => program.close()), codex.close()])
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
    prompts,
    suggestions,
    engines,
    voice,
    groups,
    get dsh() { return conductor.engines.get(DEFAULT_ENGINE_ID) ?? null },
    close,
  }
}
