/** Vora Host bridge attaching the DSH execution engine and host services to engine-neutral `@vora/partners`. */
import {
  PartnerError,
  assistantContext,
  cachedAssistantSettings,
  createPartnersRuntime,
  fitAvatar,
  mainUsage,
  shrinkForEngine,
} from '../partners/index.mjs'
import {
  DSH_ENGINE_ID,
  DshEngine,
  PARTNER_BASE_PRESET,
  dshUnavailableMessage,
  missingDshInterfaces,
} from './dsh-engine.mjs'

const projectOf = workspace => ({ id: workspace.id, name: workspace.title || workspace.path, path: workspace.path })

/**
 * Create the in-process Vora Partners runtime and attach DSH as one execution engine.
 * @param {{ ctx: object, root?: string, connectors?: object, mcpTool?: Function, codex?: object, antigravity?: object }} options
 * `connectors` are the services the user connected; `mcpTool` is DSH's own adapter of an MCP result, which keeps its pictures. `codex` and `antigravity` narrow where those programs are looked for.
 */
export function createPartnersHost({ ctx, root, connectors, mcpTool, codex, antigravity } = {}) {
  const missing = missingDshInterfaces(service => ctx.get(service))
  let dshEngine = null
  if (missing.length) {
    ctx.logger?.warn?.('%s', dshUnavailableMessage(missing))
  } else {
    dshEngine = new DshEngine(ctx, { mcpTool })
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

  return Object.assign(partners, { context })
}
