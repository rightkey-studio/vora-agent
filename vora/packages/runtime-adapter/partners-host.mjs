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
 * @param {{ ctx: object, root?: string, codex?: object, antigravity?: object }} options `codex` and `antigravity` narrow where those programs are looked for.
 */
export function createPartnersHost({ ctx, root, codex, antigravity } = {}) {
  const missing = missingDshInterfaces(service => ctx.get(service))
  let dshEngine = null
  if (missing.length) {
    ctx.logger?.warn?.('%s', dshUnavailableMessage(missing))
  } else {
    dshEngine = new DshEngine(ctx)
  }

  const logger = Object.fromEntries(
    ['debug', 'info', 'warn', 'error'].map(level => [
      level,
      (message, fields) => ctx.logger?.[level]?.('partners: %s %o', message, fields ?? {}),
    ]),
  )

  const partners = createPartnersRuntime({
    root,
    defaultRoute: { engine: DSH_ENGINE_ID, preset: ctx.agentPresets?.defaultId || PARTNER_BASE_PRESET },
    dshEngine,
    dshUnavailable: () => dshUnavailableMessage(missingDshInterfaces(service => ctx.get(service))),
    projects: {
      list: () => (ctx.get('workspaceRegistry')?.list() ?? []).map(projectOf),
      async pick(signal) {
        const registry = ctx.get('workspaceRegistry')
        const capability = ctx.get('directoryPicker')?.capability()
        if (!registry || capability?.kind !== 'native') {
          throw new PartnerError('picker-unavailable', '这台电脑的 DSH 不能打开文件夹选择框')
        }
        const path = await capability.pick(signal ?? new AbortController().signal)
        return path ? projectOf(await registry.create(path)) : null
      },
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
