import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { probeAntigravity, startAgyInstall, startAgyLogin, startAgyUpdate } from '../core/antigravity/cli.js'
import { CodexConnection } from '../core/codex/connection.js'
import { CODEX_APP_LOCATIONS, codexApp, codexLoginCommand, findCodex } from '../core/codex/discovery.js'
import { CODEX_ENGINE_ID, CODEX_SOURCE, CodexEngine } from '../core/codex/engine.js'
import { PartnerConductor } from '../core/engine/conductor.js'
import { PartnerFeed } from '../core/engine/feed.js'
import { ModelPicks } from '../core/engine/model-picks.js'
import { PartnerSettings } from '../core/engine/settings.js'
import { PartnerSuggestions } from '../core/engine/suggestion.js'
import { VoicePort } from '../core/engine/voice-port.js'
import { PartnerError } from '../core/partners/errors.js'
import { PartnerRegistry } from '../core/partners/registry.js'
import { ASSISTANT_ROOT, cachedAssistantSettings } from './config.js'
import { assistantSlot, readAssistantRules } from './context.js'
import { fitAvatar, shrinkForCodex } from './image-fit.js'
import { DSH_ENGINE_ID, DSH_ENGINE_INTERFACES, DshEngine, PARTNER_BASE_PRESET, dshUnavailableMessage, missingDshInterfaces } from './partner-engine.js'

// Host side of the partner system: the partner store and the conductor, with
// the DSH engine as a child plugin, so the store closes after every engine
// session has stopped. The store needs nothing from DSH; the engine needs the
// services of DSH_ENGINE_INTERFACES. A DSH without one of them still opens
// every partner's timeline, memory and settings, and the engine stays off
// with the reason shown in the chat (partners-plan §10.3). The Codex engine
// joins when the official Codex program is found on this computer; without
// it, with nobody signed in, or while the user disconnected it, everything
// else works the same and the model picker says what to do.
export const name = 'dsh-assistant-partners'
export const inject = []

export const DEFAULT_PARTNER_NAME = 'Vora'

const MODEL_PICKS_FILE = 'model-picks.json'
const CODEX_CONNECTION_FILE = 'codex-connection.json'

const projectOf = workspace => ({ id: workspace.id, name: workspace.title || workspace.path, path: workspace.path })

// `main.rules` are the user's main assistant's own: they reach Vora's canonical session only (prompt.js).
export function partnerRules(settings = cachedAssistantSettings(), rows = readAssistantRules()) {
  return { partnerPersona: assistantSlot(settings, 'partner.persona', rows), partnerMemory: assistantSlot(settings, 'partner.memory', rows), mainRules: assistantSlot(settings, 'main.rules', rows) }
}

// Vora, the default partner, is the one every product plugin addresses
// (assistantMain). A store without one gets her with the SOUL she starts
// with; from then on it is hers, edited in her settings. A custom partner
// already called Vora keeps the name and the store stays without a default partner.
export const DEFAULT_PARTNER_SOUL = readFileSync(new URL('./vora-soul.md', import.meta.url), 'utf8')

// The default partner was called Eva before the product became Vora Agent. A default partner still under that name
// takes the new one, and a SOUL still opening with the line she was given takes the new opening; a name or SOUL the
// user wrote is theirs and stays.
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
    // A custom partner already holds the new name: the default keeps its old one.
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

// The DSH engine joins the conductor while DSH provides every interface it
// calls, and leaves when one is withdrawn.
function dshEngine(conductor) {
  return {
    name: 'dsh-assistant-dsh-engine',
    inject: Object.keys(DSH_ENGINE_INTERFACES),
    apply(ctx) {
      const missing = missingDshInterfaces(service => ctx.get(service))
      if (missing.length) {
        ctx.logger.warn('%s', dshUnavailableMessage(missing))
        return
      }
      conductor.attachEngine(new DshEngine(ctx))
      ctx.effect(() => () => conductor.detachEngine(DSH_ENGINE_ID), 'conductor.detachEngine(dsh)')
    },
  }
}

export const CODEX_MISSING_MESSAGE = '没找到 Codex。安装 ChatGPT 桌面版或 Codex 命令行工具后再试'
const CODEX_INSTALL_ACTION = '安装 ChatGPT 桌面版或 Codex 命令行工具后再打开'
export const CODEX_DISCONNECTED_MESSAGE = 'Codex 已断开。在伙伴设置的「引擎」里恢复后再用'
const CODEX_RESTORE_ACTION = '在伙伴设置的「引擎」里恢复'

// The user's own Codex (partners-plan §5.2): looked for when the runtime
// starts and again whenever the model list is read, so one installed
// meanwhile shows up without a restart. Attaching starts nothing; the
// app-server starts when a partner or the model list first needs it.
// Disconnecting detaches the engine and keeps it detached across restarts
// until the user restores it; Codex's own sign-in is never touched.
// `options` say where to look (PATH unless `searchPath` is false, then the
// desktop app locations) and add variables to what the program gets.
function codexAccess(ctx, conductor, connection, { searchPath = true, appLocations = CODEX_APP_LOCATIONS, env = {} } = {}) {
  const environment = { ...process.env, ...env }
  const logger = Object.fromEntries(['debug', 'info', 'warn', 'error'].map(level => [level, (message, fields) => ctx.logger[level]?.('codex: %s %o', message, fields ?? {})]))
  let engine = null
  const locate = () => findCodex({ env: searchPath ? environment : { ...environment, PATH: '' }, appLocations })
  const find = () => {
    if (engine || conductor.closed || connection.disconnected) return
    const located = locate()
    if (!located.found) return
    engine = new CodexEngine({ binaryPath: located.path, env: environment, logger, shrinkImage: image => shrinkForCodex(ctx.get('attachments'), image), ownConfig: () => connection.ownConfig })
    conductor.attachEngine(engine)
  }
  const detach = async () => {
    if (!engine) return
    const leaving = engine
    engine = null
    await conductor.detachEngine(CODEX_ENGINE_ID)
    await leaving.shutdown()
  }
  // Where the program is, whether attached or not: the engine's own, else a fresh search.
  const program = () => {
    const path = engine?.binaryPath ?? (locate().path || null)
    return path ? { path, app: codexApp(path)?.name ?? null, loginCommand: codexLoginCommand(path) } : null
  }
  return {
    find,
    unavailable: () => (connection.disconnected ? CODEX_DISCONNECTED_MESSAGE : CODEX_MISSING_MESSAGE),
    absent() {
      if (connection.disconnected) return [{ engine: CODEX_ENGINE_ID, id: CODEX_SOURCE.id, name: CODEX_SOURCE.name, code: 'disconnected', message: CODEX_DISCONNECTED_MESSAGE, action: CODEX_RESTORE_ACTION }]
      find()
      return engine ? [] : [{ engine: CODEX_ENGINE_ID, id: CODEX_SOURCE.id, name: CODEX_SOURCE.name, code: 'missing', message: CODEX_MISSING_MESSAGE, action: CODEX_INSTALL_ACTION }]
    },
    // The Settings · Models row: where Codex comes from and who is signed in.
    // `state` is connected, signed-out, disconnected, missing or unavailable
    // (found but not answering, with Codex's reason).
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
        return { state: 'unavailable', program: program(), account: null, message: `Codex 没有响应：${error?.message ?? String(error)}` }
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
    // Partner threads keep or leave out the user's own Codex setup; open ones take it before their next turn.
    setOwnConfig(enabled) {
      connection.ownConfig = enabled
      engine?.ownConfigChanged()
    },
    // Opens the desktop app the program came with, where the user signs in again.
    openApp() {
      const app = codexApp(program()?.path)
      if (!app || process.platform !== 'darwin' || !existsSync(app.bundle)) throw new PartnerError('app-unavailable', '这个 Codex 不是桌面版自带的，用登录命令登录')
      spawn('open', [app.bundle], { detached: true, stdio: 'ignore' }).unref()
    },
    close: detach,
  }
}

// The user's own Antigravity CLI as Settings · Models shows it (partners-plan §5.2). Read when the page asks, never in
// the background. Installing (the official script), updating (`agy update`) and signing in (`agy login`, which opens
// the browser itself) each start only from the user's click, one at a time; while one runs the row shows it in place of
// the probed state. `options.env` adds variables to what `agy` gets; `locations` and `appLocations` replace where it is
// looked for, and `install` replaces startAgyInstall, for checks.
const TASK_STATES = Object.freeze({ install: 'installing', update: 'updating', login: 'signing-in' })
const TASK_NEEDS = Object.freeze({ install: 'missing', update: 'outdated', login: 'signed-out' })
const TASK_REFUSED = Object.freeze({ install: 'Antigravity CLI 已经装好', update: '现在不需要更新', login: '现在不能登录' })

export function antigravityAccess({ env = {}, locations, appLocations, install = startAgyInstall } = {}) {
  const environment = { ...process.env, ...env }
  const probe = () => probeAntigravity({ env: environment, locations, appLocations })
  let task = null
  // Why the last task failed, shown until the next one starts.
  let failure = null
  return {
    async status() {
      const state = await probe()
      if (task) return { ...state, state: TASK_STATES[task.kind], step: task.step, failure: null }
      return { ...state, failure }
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
      })
      return this.status()
    },
    async cancel() {
      const running = task
      task = null
      running?.cancel()
      return this.status()
    },
    close() {
      const running = task
      task = null
      running?.cancel()
    },
  }
}

// Each engine's connection as Settings · Models shows it, with the partners
// whose session runs on it. DSH's sources are DSH's own settings.
function partnerEngines({ registry, conductor, codex, antigravity }) {
  const using = engineId => registry.list({ includeHidden: true })
    .filter(partner => partner.canonicalSessionId && conductor.routeFor(registry.session(partner.canonicalSessionId)).engine === engineId)
    .map(partner => partner.name)
  async function dsh() {
    const engine = conductor.engines.get(DSH_ENGINE_ID)
    if (!engine) return { state: 'unavailable', message: conductor.unavailable(DSH_ENGINE_ID), partners: using(DSH_ENGINE_ID) }
    const catalog = await engine.catalog()
    return { state: 'connected', sources: catalog.sources.length, models: catalog.sources.reduce((sum, source) => sum + source.models.length, 0), partners: using(DSH_ENGINE_ID) }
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
    // Antigravity is read apart: its row asks on its own, so reading Codex never starts `agy`.
    antigravityStatus: () => antigravity.status(),
    startAntigravityTask: task => antigravity.start(task),
    cancelAntigravityTask: () => antigravity.cancel(),
  }
}

export async function apply(ctx, config = {}) {
  const registry = new PartnerRegistry(config.root ?? ASSISTANT_ROOT)
  ensureDefaultPartner(registry)
  let codex = null
  const conductor = new PartnerConductor({
    registry,
    unavailable: id => (id === DSH_ENGINE_ID ? dshUnavailableMessage(missingDshInterfaces(service => ctx.get(service))) : id === CODEX_ENGINE_ID ? codex.unavailable() : null),
    defaultRoute: { engine: DSH_ENGINE_ID, preset: PARTNER_BASE_PRESET },
    rules: () => partnerRules(),
    report: (error, context) => ctx.logger.warn('%s: %o', context, error),
    products: config.products,
    // Registered projects are DSH workspaces; without the registry there is nothing to link.
    projects: {
      list: () => (ctx.get('workspaceRegistry')?.list() ?? []).map(projectOf),
      // The host's native folder chooser (DSH's directoryPicker); a host that only browses has none.
      async pick(signal) {
        const registry = ctx.get('workspaceRegistry')
        const capability = ctx.get('directoryPicker')?.capability()
        if (!registry || capability?.kind !== 'native') throw new PartnerError('picker-unavailable', '这台电脑的 DSH 不能打开文件夹选择框')
        const path = await capability.pick(signal ?? new AbortController().signal)
        return path ? projectOf(await registry.create(path)) : null
      },
    },
  })
  codex = codexAccess(ctx, conductor, new CodexConnection(join(registry.root, CODEX_CONNECTION_FILE)), config.codex)
  const antigravity = antigravityAccess(config.antigravity)
  ctx.effect(() => () => antigravity.close(), 'antigravity.close()')
  const engines = partnerEngines({ registry, conductor, codex, antigravity })
  const feed = new PartnerFeed(conductor)
  const settings = new PartnerSettings({
    registry, conductor, picks: new ModelPicks(join(registry.root, MODEL_PICKS_FILE)),
    absentEngines: () => [
      ...(conductor.engines.has(DSH_ENGINE_ID) ? [] : [{ engine: DSH_ENGINE_ID, id: DSH_ENGINE_ID, name: 'DSH', code: 'unavailable', message: dshUnavailableMessage(missingDshInterfaces(service => ctx.get(service))) }]),
      ...codex.absent(),
    ],
    fitImage: image => fitAvatar(ctx.get('attachments'), image),
  })
  const suggestions = new PartnerSuggestions({ conductor, enabled: () => cachedAssistantSettings().thinkingSuggestions })
  // Registered first, so it runs last on unload: engine sessions stop before the store closes (KB-109).
  ctx.effect(() => async () => {
    feed.close()
    await conductor.close()
    registry.close()
  }, 'assistantPartners.close()')
  // Awaited, so an engine DSH can run is attached before anyone can reach the partners.
  await ctx.plugin(dshEngine(conductor))
  // Registered after the store's, so it runs first on unload: Codex's sessions and process stop before the conductor closes.
  codex.find()
  ctx.effect(() => () => codex.close(), 'codex.close()')
  // `dsh` is the attached DSH engine, or null while it is off.
  ctx.provide('assistantPartners', { registry, conductor, products: config.products, feed, settings, suggestions, engines, get dsh() { return conductor.engines.get(DSH_ENGINE_ID) ?? null } })
  // Voice speaks as Vora and hands her its tasks (dsh-call); it closes before the conductor does.
  const voice = new VoicePort({ registry, conductor })
  ctx.effect(() => () => voice.close(), 'assistantVoice.close()')
  ctx.provide('assistantVoice', voice)
}
