import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PLUGINS_ROOT } from './paths.js'
import { MobileRuntime } from './mobile/runtime.js'

export const name = 'dsh-plugins-dsh-remote'
export const inject = ['webServer', 'connection']

export function resolveConfig(overrides = {}) {
  let value = {}
  try { value = JSON.parse(readFileSync(join(PLUGINS_ROOT, 'config.json'), 'utf8'))['dsh-remote'] ?? {} }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  const config = { ...value, ...overrides }
  return { serviceOrigin: typeof config.serviceOrigin === 'string' ? config.serviceOrigin.trim() : '', maxDevices: 4 }
}

export function apply(ctx, overrides) {
  let callMobile = null
  ctx.inject(['callMobile'], scope => {
    const service = scope.callMobile
    callMobile = service
    scope.effect(() => () => { if (callMobile === service) callMobile = null })
  })
  let runtime, signature, disposed = false, updating = false, configError = ''
  async function update() {
    if (disposed || updating) return
    updating = true
    try {
      const config = resolveConfig(overrides), next = JSON.stringify(config)
      if (next !== signature) {
        await runtime?.close(); runtime = null
        if (disposed) return
        runtime = new MobileRuntime({ ...config, directory: join(PLUGINS_ROOT, 'dsh-remote', 'mobile'), dispatch: (command, context, valid) => {
          if (!callMobile) throw Error('请启用 Vora 和个人助理插件')
          const service = callMobile
          return service.handle(command, context, () => callMobile === service && valid())
        } })
        signature = next
      }
      configError = ''
      await runtime.tick()
    } catch { configError = 'CONFIGURATION_ERROR'; await runtime?.close(); runtime = null; signature = undefined }
    finally { updating = false }
  }
  ctx.connection.register(ctx, '/dsh-remote', async (endpoint, payload) => {
    try {
      if (!runtime) await update()
      if (!runtime || disposed) throw Error(configError || 'REMOTE_DISABLED')
      return { ok: true, value: await runtime.handle(endpoint, payload) }
    } catch (error) { return { ok: false, error: { code: error.code ?? error.message ?? 'SERVICE_UNAVAILABLE' } } }
  }, { authority: 'loopback' })
  const timer = setInterval(() => void update(), 4000)
  timer.unref()
  void update()
  ctx.effect(() => async () => { disposed = true; clearInterval(timer); await runtime?.close() })
}
