/** Vora Host bridge attaching the DSH execution engine and host services to engine-neutral `@vora/partners`. */
import { join } from 'node:path'
import {
  ASSISTANT_ROOT,
  KeyEngines,
  PartnerError,
  assistantContext,
  cachedAssistantSettings,
  createPartnersRuntime,
  fitAvatar,
  mainUsage,
  shrinkForEngine,
} from '../partners/index.mjs'
import { openInBrowser } from '../account/vora-provider.js'
import {
  DSH_ENGINE_ID,
  DshEngine,
  PARTNER_BASE_PRESET,
  dshUnavailableMessage,
  missingDshInterfaces,
} from './dsh-engine.mjs'
import { keySources, resolvedKeys } from './provider-keys.mjs'

const PI_ENGINE_ID = 'pi'

const projectOf = workspace => ({ id: workspace.id, name: workspace.title || workspace.path, path: workspace.path })

/**
 * Create the in-process Vora Partners runtime and attach DSH as one execution engine.
 * @param {{ ctx: object, root?: string, connectors?: object, mcpTool?: Function, codex?: object, antigravity?: object, opencode?: object, pi?: object }} options
 * `connectors` are the services the user connected; `mcpTool` is DSH's own adapter of an MCP result, which keeps its pictures. `codex`, `antigravity`, `opencode` and `pi` narrow where those programs are looked for.
 */
export function createPartnersHost({ ctx, root = ASSISTANT_ROOT, connectors, mcpTool, codex, antigravity, opencode, pi } = {}) {
  const keyEngines = new KeyEngines(join(root, 'key-engines.json'), DSH_ENGINE_ID)
  const missing = missingDshInterfaces(service => ctx.get(service))
  let dshEngine = null
  if (missing.length) {
    ctx.logger?.warn?.('%s', dshUnavailableMessage(missing))
  } else {
    dshEngine = new DshEngine(ctx, { mcpTool, runs: provider => keyEngines.of(provider) === DSH_ENGINE_ID })
  }

  // DSH's product profiles print nothing of `ctx.logger`; what went wrong belongs in the Host's own error output.
  const logger = Object.fromEntries([
    ...['debug', 'info'].map(level => [level, (message, fields) => ctx.logger?.[level]?.('partners: %s %o', message, fields ?? {})]),
    ...['warn', 'error'].map(level => [level, (message, fields) => console[level](`partners: ${message}`, fields ?? '')]),
  ])

  const partners = createPartnersRuntime({
    root,
    connectors,
    defaultRoute: { engine: DSH_ENGINE_ID, preset: ctx.agentPresets?.defaultId || PARTNER_BASE_PRESET },
    dshEngine,
    dshUnavailable: () => dshUnavailableMessage(missingDshInterfaces(service => ctx.get(service))),
    projects: {
      list: () => (ctx.get('workspaceRegistry')?.list() ?? []).map(projectOf),
    },
    fitImage: image => fitAvatar(ctx.get('attachments'), image),
    shrinkImage: image => shrinkForEngine(ctx.get('attachments'), image),
    codex,
    antigravity,
    opencode,
    pi: {
      keys: () => resolvedKeys(ctx, keySources(ctx).filter(source => keyEngines.of(source.id) === PI_ENGINE_ID)),
      wanted: () => keyEngines.has(PI_ENGINE_ID),
      ...pi,
    },
    openUrl: openInBrowser,
    logger,
  })

  const context = {
    async dispatch(endpoint, payload = {}) {
      const main = partners.registry.getDefault()
      const live = main ? partners.conductor.liveOf(main.id) : null
      const agent = live?.handle ? partners.dsh?.agentOf(live.handle) : null
      const session = agent?.session ?? null
      if (endpoint === 'context/preview') return assistantContext(cachedAssistantSettings(), session)
      if (endpoint === 'context/usage') return mainUsage(session, payload)
      throw new PartnerError('invalid-argument', `unsupported context endpoint: ${endpoint}`)
    },
  }

  const piEngine = () => partners.conductor.engines.get(PI_ENGINE_ID)
  // Which engine runs the models of each API key (Settings → Model engines).
  const keys = {
    engineOf: provider => keyEngines.of(provider),
    /** The providers whose key an engine other than DSH can run on. */
    movable: () => keySources(ctx).map(source => source.id),
    /**
     * Gives a key to an engine and takes the default model along. Pi has to list its models first: a key it cannot use
     * stays where it was. Conversations already running keep their engine.
     */
    async assign(provider, engine) {
      const from = keyEngines.of(provider)
      if (from === engine) return
      if (engine === PI_ENGINE_ID) {
        const { state } = await partners.engines.programs[PI_ENGINE_ID].status()
        if (state !== 'connected' || !keys.movable().includes(provider)) throw new PartnerError('engine-unavailable', 'Pi 现在不能运行这个密钥')
      }
      const { current } = await partners.settings.defaultModel()
      keyEngines.assign(provider, engine)
      piEngine()?.renew()
      if (engine === PI_ENGINE_ID && !(await piEngine().catalog()).sources.some(source => source.id === provider)) {
        keyEngines.assign(provider, from)
        piEngine().renew()
        throw new PartnerError('engine-unavailable', 'Pi 没有列出这个密钥的模型')
      }
      await partners.settings.moveProvider(provider, from, engine, current)
    },
    /** A key was replaced, or removed with its choice of engine. */
    changed(provider, { removed = false } = {}) {
      if (keyEngines.of(provider) !== PI_ENGINE_ID) return
      if (removed) keyEngines.assign(provider, DSH_ENGINE_ID)
      piEngine()?.renew()
    },
  }

  return Object.assign(partners, { context, keys })
}
