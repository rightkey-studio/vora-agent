import { PartnerError } from '../core/partners/errors.js'
import { DSH_ENGINE_ID } from './partner-engine.js'

// `assistantMain`, the contract other plugins use to reach the user's main
// assistant (partners-plan §9). It is Vora's canonical session: product
// plugins give it their tools and skills on whichever engine runs it, and
// call a model the way Vora does. Voice delegation from Call is not part of
// the first period (A-123).

function runtimeOf(ctx) {
  const partners = ctx.get('assistantPartners')
  if (!partners) throw new PartnerError('runtime-unavailable', '伙伴运行时尚未就绪')
  return partners
}

function evaOf(registry) {
  const partner = registry.getDefault()
  if (!partner) throw new PartnerError('not-found', '还没有默认伙伴 Vora')
  return partner
}

// The DSH Agent running Vora's canonical session now, or null when her engine
// session is not open. Reading it never opens one.
export function evaLiveAgent(partners) {
  const partner = partners?.registry.getDefault()
  if (!partner) return null
  const state = partners.conductor.liveOf(partner.id)
  return state?.sessionId === partner.canonicalSessionId ? partners.dsh?.agentOf(state.handle) ?? null : null
}

function routeOf(selection) {
  if (!selection?.provider || !selection?.model) return null
  return { provider: selection.provider, model: selection.model, ...(selection.reasoningEffort ? { reasoningEffort: selection.reasoningEffort } : {}) }
}

export function createAssistantMain(ctx, products) {
  return {
    // Opens Vora's canonical session on its engine. `sessionId` is the DSH
    // Session the Agent runs and `generation` counts the native sessions the
    // canonical session has had, so a caller holding either notices a rebuild.
    // A paused Vora takes no work from other plugins either.
    async resolveExisting() {
      const { registry, conductor, dsh } = runtimeOf(ctx)
      const partner = evaOf(registry)
      // Product plugins work through a DSH Agent; with Vora on another engine they have none (spec T-5).
      const current = partner.canonicalSessionId ? conductor.routeFor(registry.session(partner.canonicalSessionId)) : null
      if (current && current.engine !== DSH_ENGINE_ID) throw new PartnerError('engine-unavailable', 'Vora 现在用的不是 DSH 模型，这项功能暂不可用；在 Vora 的模型里换回 DSH 的模型后再试')
      const state = await conductor.writable(partner.id)
      const agent = dsh?.agentOf(state.handle)
      if (!agent) throw new PartnerError('engine-unavailable', 'Vora 当前没有可用的 DSH 会话，请稍后再试')
      const home = registry.home(partner.id)
      return {
        sessionId: state.handle.id,
        generation: registry.nativeGeneration(state.sessionId),
        agent,
        persona: home.readSoul().trim(),
        userProfile: home.memory.readUser().trim(),
        partnerId: partner.id,
        canonicalSessionId: state.sessionId,
      }
    },
    // A product's tools and skills for Vora's main task (A-110), on whichever
    // engine runs it; skills are bundle directories. Each tool runs only in
    // that session's running turn and is told the turn's inputs
    // (core/engine/products.js). Returns the call that withdraws them.
    provideCapabilities(owner, capabilities) {
      return products.provide(owner, capabilities)
    },
    // The model Vora's next request answers with, for plugins that call a model
    // "the way Vora does": her own choice, else the model her open native
    // session runs, else DSH's default. Neither opens her engine session nor
    // depends on whether she is paused.
    modelRoute() {
      const partners = runtimeOf(ctx)
      const { registry, conductor } = partners
      const partner = evaOf(registry)
      // Only a DSH route names a model these plugins can call; on another engine they fall back to DSH's.
      const current = partner.canonicalSessionId ? conductor.routeFor(registry.session(partner.canonicalSessionId)) : null
      const chosen = current?.engine === DSH_ENGINE_ID ? routeOf(current) : null
      // A reasoning effort the adapter filled in by default is not a choice to carry over.
      const header = evaLiveAgent(partners)?.session.requestHeader?.()
      const running = header ? routeOf(header.adapterDefaults?.reasoningEffort ? { ...header.config, reasoningEffort: undefined } : header.config) : null
      const route = chosen ?? running ?? routeOf(ctx.get('agentDefaultModel')?.currentSelection())
      if (!route) throw new PartnerError('model-unavailable', 'Vora 还没有可用的模型')
      return route
    },
  }
}
