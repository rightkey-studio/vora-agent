// @dsh-plugins/dsh-win-aigc Host entrypoint.
// Manages the win-aigc Python core child process, registers the loopback RPC channel
// and same-origin media proxy, binds Hub settings updates, and provides 7 tools to Vora's main task.
import { CoreProcess, MEDIA_PATH } from './core-process.js'
import { CONFIG_ID } from './paths.js'
import { createRpcHandler, RPC_CHANNEL } from './rpc.js'
import { createAssistantTools } from './tools.js'

export const name = 'dsh-win-aigc'
// connection.register reads webServer from the owner Context (KB-109).
export const inject = ['connection', 'webServer']

export function apply(ctx) {
  const core = new CoreProcess()

  ctx.effect(
    () => ctx.webServer.register({ kind: 'prefix', path: MEDIA_PATH, handler: core.mediaHandler(ctx.webServer.port) }),
    'dsh-win-aigc: media route',
  )
  ctx.connection.register(ctx, RPC_CHANNEL, createRpcHandler(core), { authority: 'loopback' })

  // Smoothly apply Hub settings changes (restart core on engine config changes;
  // check empty queue + migrate files + rollback on failure when assetsDir changes).
  ctx.inject(['pluginSettings'], (scope) => {
    const store = scope.pluginSettings
    if (!store || typeof store.subscribe !== 'function') return
    let reverting = false
    scope.effect(() => store.subscribe(CONFIG_ID, (event) => {
      if (reverting) return
      const revertAssetsDir = (previousAssetsDir) => {
        if (typeof store.update !== 'function') return
        reverting = true
        try {
          store.update(CONFIG_ID, undefined, (current) => ({ ...current, assetsDir: previousAssetsDir }))
        } finally {
          reverting = false
        }
      }
      return core.applySettingsChange(event, { revertAssetsDir }).catch((error) => {
        console.warn('[dsh-win-aigc] settings change failed:', error?.message ?? error)
      })
    }), 'dsh-win-aigc: settings subscription')
  })

  // Register the 7 Agent tools on Vora's canonical main session.
  ctx.inject(['assistantMain'], (scope) => {
    scope.effect(
      () => scope.assistantMain.provideCapabilities('本地生成', { tools: createAssistantTools(core) }),
      'dsh-win-aigc: assistant capabilities',
    )
  })

  // On Windows (or mock mode), start core asynchronously on plugin load so queued/running jobs
  // recover immediately after a Vora Agent restart without blocking plugin activation.
  core.startBackground()

  ctx.effect(() => () => core.dispose(), 'dsh-win-aigc: core process')
}
