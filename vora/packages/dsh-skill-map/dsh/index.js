import { createRpcHandler, RPC_CHANNEL } from './rpc.js'
import { SkillMap } from './service.js'
import { createAssistantTools } from './tools.js'

export const name = 'dsh-skill-map'
// connection.register reads webServer from the owner Context, which Cordis
// only allows for declared dependencies (KB-109).
export const inject = ['connection', 'webServer']

export function apply(ctx) {
  const skillMap = new SkillMap()
  ctx.effect(() => () => skillMap.close(), 'dsh-skill-map: service')
  ctx.connection.register(ctx, RPC_CHANNEL, createRpcHandler(skillMap))

  // Vora's main task can look things up; the Assistant may arrive after this plugin.
  ctx.inject(['assistantMain'], (scope) => {
    scope.effect(() => scope.assistantMain.provideCapabilities('技能地图', { tools: createAssistantTools(skillMap) }), 'dsh-skill-map: assistant capabilities')
  })
}
