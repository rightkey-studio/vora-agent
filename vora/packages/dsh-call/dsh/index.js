import { join } from 'node:path'
import { PresentationStore } from './presentation-store.js'
import { createVisualHost } from '../visual/index.js'
import { CompanionManager } from '../companion/manager.js'
import { ROOT, migrateVoiceRoute, readSettings, readPresentationSettings, settingsValidator } from './config.js'
import { CallStore } from './store.js'
import { showCompanionTool } from './companion-tool.js'
import { VoiceHost, mossContext } from './voice-host.js'
import { VoiceUsage } from './usage.js'
import { MossTrace } from './moss-trace.js'

export const name = 'dsh-plugins-dsh-call'
export const inject = ['connection', 'webServer', 'tools']

// 语音通话暂未开放（macOS 与 Windows 统一锁定）；attachCallRuntime 保留供离线测试与后续恢复使用。
export async function apply() {}

export async function startCallPlugin(ctx) {
  await migrateVoiceRoute()
  const { SESSION_FORMAT_VERSION } = await import('@deepseek-ai/dsh-session')
  const store = await new CallStore(join(ROOT, 'state.json'), { sessionFormatVersion: SESSION_FORMAT_VERSION }).load()
  const presentation = new PresentationStore(join(ROOT, 'presentation.json'))
  await presentation.load().catch(error => { presentation.loadError = error.message })
  attachCallRuntime(ctx, { store, visual: createVisualHost(ctx, presentation) })
}

export function attachCallRuntime(ctx, { store, settings = readSettings, visual, voice = {} }) {
  let main = null, eva = null
  const resolveMain = () => {
    if (!main) throw new Error('请启用个人助理插件，并打开主会话')
    return main.resolveExisting()
  }
  // Voice speaks as Vora and works through her (assistantVoice): her identity and recent
  // chat come from her partner home and timeline, and a task it hands over is her input,
  // whichever engine her chat runs on.
  const assistant = () => {
    if (!eva) throw new Error('请启用个人助理插件：语音要通过 Vora 工作')
    return eva
  }
  const identity = async () => {
    const { persona, userProfile } = assistant().identity()
    return { persona, userProfile }
  }
  const usage = new VoiceUsage()
  const host = new VoiceHost({
    store, settings, identity, usage, trace: new MossTrace(join(ROOT, 'moss-trace')),
    conversation: () => assistant().recentConversation(),
    delegate: task => assistant().delegate(task),
    recordCall: stretch => assistant().recordCall(stretch),
    ...voice,
  })
  const companion = visual ? new CompanionManager({ local: host, presentation: visual.store, settings: readPresentationSettings, directory: join(ROOT, 'companion', 'current'), pageURL: `http://127.0.0.1:${ctx.webServer.port}/dsh-call-visual/assets/companion.html` }) : null

  ctx.inject(['pluginSettings'], scope => {
    scope.effect(() => scope.pluginSettings.subscribe('dsh-call', ({ previous, value }) => {
      if ((value.voiceRoute || 'moss') !== (previous.voiceRoute || 'moss')) return host.switchRoute()
    }))
  })
  ctx.inject(['assistantMain'], scope => {
    const service = scope.assistantMain
    main = service
    scope.effect(() => () => { if (main === service) main = null })
  })
  ctx.inject(['assistantVoice'], scope => {
    const service = scope.assistantVoice
    eva = service
    scope.effect(() => async () => {
      if (eva !== service) return
      eva = null
      await host.session.stop('个人助理插件已关闭')
    })
  })
  ctx.provide('callMaintenance', { acquire: () => host.acquireMaintenance() })
  if (companion) {
    ctx.effect(() => () => companion.close())
    ctx.effect(() => ctx.tools.register(showCompanionTool(companion, resolveMain)))
  }
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: '/dsh-call/validate-settings', handler: settingsValidator(ctx.webServer.port, undefined, req => ctx.connection.requestRejection(req) === undefined) }))
  ctx.effect(() => () => host.close())

  const dispatch = async (endpoint, payload) => {
    try {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload) || JSON.stringify(payload).length > 262144) throw new Error('通话请求格式错误')
      if (endpoint.startsWith('visual/')) { if (!visual) throw new Error('角色模块尚未就绪'); return await visual.handle(endpoint, payload) }
      if (endpoint.startsWith('voice/')) return { ok: true, value: await host.handle(endpoint, payload) }
      switch (endpoint) {
        case 'companion/ensure': return { ok: true, value: await companion?.ensure(payload) }
        case 'companion/state': return { ok: true, value: companion?.heartbeat(payload) }
        case 'companion/ack-ui': return { ok: true, value: companion?.ack(payload) }
        case 'context/usage': return { ok: true, value: await usage.query(payload) }
        case 'context/preview': {
          if (Object.keys(payload).length) throw new Error('上下文预览不接受参数')
          const preview = mossContext(await identity().catch(() => ({ persona: '', userProfile: '' })), await settings(), await Promise.resolve().then(() => assistant().recentConversation()).catch(() => []))
          return { ok: true, value: { preview, sent: host.sent, applied: host.applied, error: host.contextError, pending: false, callId: host.session.conversing ? host.instanceId : null } }
        }
        default: throw new Error('未知通话操作')
      }
    } catch (error) {
      return { ok: false, error: { code: 'command-error', message: error.message || '通话操作失败', details: {} } }
    }
  }
  ctx.provide?.('callContext', { dispatch })
  ctx.connection.register({ effect: ctx.effect.bind(ctx), webServer: ctx.get('webServer') }, '/dsh-call', dispatch, { authority: 'loopback' })
  return { host }
}
