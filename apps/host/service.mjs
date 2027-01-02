import { createAppearance } from './appearance/index.mjs'
import { createAccount } from '../../packages/account/index.mjs'
import { providerName, voraOrigin } from '../../packages/account/config.js'
import { resolveDataHome } from '../../packages/data-home/index.mjs'
import { createAccountAvatars } from './account-avatars.mjs'
import { createPreferences } from './preferences.mjs'
import { createExecution } from './execution/index.mjs'
import { createPlugins } from './plugins/index.mjs'
// Local Host service. Only validated operation names can select a partner method or a Vora App.
import { createAppCapabilities } from './app-capabilities.mjs'
import { createContent } from './content/index.mjs'
import { createConnectors } from './connectors/index.mjs'
import { loadMcp } from './connectors/connection.mjs'
import { createWinAigc } from './win-aigc/index.mjs'
import { createSkills } from './skills.mjs'
import { createVoraModels } from './vora-models.mjs'
import { createVoice } from './voice/index.mjs'
import { createDictations, isDictation } from './voice/dictation.mjs'
import { createLine } from './voice/line.mjs'
import { openCallLog } from './voice/log.mjs'
import { createVoiceMessages, isVoiceMessage } from './voice/messages.mjs'
import { openCallSettings } from './voice/settings.mjs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ApiError, validate } from '../../packages/client-api/index.mjs'
import { isExtension } from '../../packages/client-api/plugins.mjs'
import { displayChat, displayGroup } from '../../packages/client-api/tool-details.mjs'
import { createReplyFiles } from './reply-files.mjs'
import { createSmallPictures } from './small-pictures.mjs'
import { createTools } from './tools.mjs'
import { createPartnerRpc, isPartnerEndpoint } from '../../packages/partners/index.mjs'
import { createPartnersHost } from '../../packages/runtime-adapter/partners-host.mjs'
import { createProjects } from '../../packages/runtime-adapter/projects.mjs'
import { createWorkspaceChanges } from '../../packages/runtime-adapter/index.mjs'
import { createAutomation } from './automation/index.mjs'
import { createTerminalService } from '../../packages/runtime-adapter/terminal.mjs'
import { failure, openState } from './state.mjs'

/** Attach to one settled Profile. The caller owns the Profile and shuts it down after close(). */
export async function createService({ ctx, home, runtime, emit = () => {}, onInterface, desktop, testMode = false }) {
  const dataHome = resolveDataHome()
  let voraModels = null
  // The change is on its way to the desktop before the models ask for the token there.
  const account = createAccount({ dataHome, onInterface: onInterface && (change => { onInterface(change); voraModels?.accountChanged() }) })
  const fromRuntime = createRequire(join(runtime, 'package.json'))
  const { createMcpToolDefinition } = await import(pathToFileURL(fromRuntime.resolve('@deepseek-ai/dsh-mcp-client')))
  const connectors = createConnectors({ dataHome, account: account.session, open: await loadMcp(runtime), emit: () => emit({ type: 'connectors.changed' }) })
  const partners = createPartnersHost({ ctx, connectors, mcpTool: createMcpToolDefinition })
  const { registry, conductor, dsh } = partners
  // An account without a name of its own shows its address or the product's name, and nobody is called that.
  registry.user.accountName = () => {
    const { name = '', email } = account.session.view().account ?? {}
    return name === email || name === 'Vora' ? '' : name
  }
  const appearance = createAppearance({ dataHome })
  const avatars = createAccountAvatars({ runtime })
  // A DeepSeek Harness without them still works.
  if (desktop && onInterface && providerName() === 'vora') voraModels = await createVoraModels({ ctx, runtime, account: account.session, desktop, dataHome, origin: voraOrigin() })
    .catch(error => { console.error('Vora models are not available:', error); return null })
  const preferences = createPreferences({ ctx, runtime, partners, voraModels })
  const plugins = createPlugins({ ctx, home, runtime, partners })
  const execution = createExecution({ctx, home, runtime})
  const capabilities = createAppCapabilities(partners)
  const content = createContent({ dataHome, desktop, capabilities })
  const winAigc = createWinAigc({ dataHome, capabilities })
  const skills = createSkills({ registry, conductor, capabilities })
  const voice = createVoice({ credentials: ctx.credentials, port: partners.voice, settings: openCallSettings(home), log: openCallLog(home), emit })
  const line = createLine()
  const dictations = createDictations({ home, emit, line })
  const voiceMessages = createVoiceMessages({ home, line, emit(event) {
    emit(event)
    if (event.type === 'voice.message') rosterChanged()
  }, port: {
    message: (chatId, id) => registry.findMessageById(conductor.sessionIdOf(chatId), id),
    folder: chatId => registry.home(chatId).root,
  } })
  if (voiceMessages.able) conductor.attachSpeaker({ coming: voiceMessages.coming, model: voiceMessages.model })
  const rpc = createPartnerRpc(partners)
  const setModel = testMode ? await (await import('./offline-model.mjs')).installOfflineModel(ctx, runtime) : null
  const state = openState(home, dataHome)
  const subscriptions = new Map()
  const pending = new Set()
  // Messages on their way into a conversation, by the client's ID for them.
  const sends = new Map()
  const lifetime = new AbortController()
  const workspaces = () => ctx.get('workspaceRegistry').list()
  const taskFolders = chatId => {
    if (!registry.isTask(chatId)) return []
    const task = registry.task(chatId)
    if (task.taskKind !== 'project' || !task.projectId) return []
    return registry.project(task.projectId).folders
  }
  const terminal = createTerminalService({
    async ownerFor({ chatId, workspaceId }) {
      const workspace = workspaces().find(item => item.id === workspaceId)
      if (!workspace || !taskFolders(chatId).includes(workspace.path)) throw failure('access-denied')
      const session = await conductor.writable(chatId)
      const agent = dsh.agentOf(session.handle)
      if (!agent || !workspaces().some(item => item.id === workspace.id && item.path === workspace.path) || !taskFolders(chatId).includes(workspace.path)) throw failure('access-denied')
      return { ctx, agent, workspace }
    },
  })
  const tools = createTools({ ctx, registry, conductor, state })
  const projects = createProjects({ ctx, runtime, terminal })
  const replyFiles = createReplyFiles({
    chat(chatId) {
      const chat = conductor.chat(chatId)
      const { projectId } = chat
      return { ...chat, folders: projectId ? registry.project(projectId).folders : chat.partnerId === chatId ? registry.partnerFolders(chatId) : [] }
    },
    message: (chatId, id) => registry.findMessageById(conductor.sessionIdOf(chatId), id),
    workspaces,
    groups: {
      message: id => partners.groups.store.message(id),
      attachments: groupId => partners.groups.store.attachments(groupId),
      folders(groupId) {
        const { projectId } = partners.groups.store.get(groupId)
        return projectId ? registry.project(projectId).folders : []
      },
    },
    report: error => console.warn('A picture of an answer was not kept', error.code ?? error.name),
  })
  const shrink = createSmallPictures(runtime)
  const stopKeeping = conductor.observe((chatId, event) => {
    if (event.type === 'message') {
      replyFiles.keep(chatId, event.message)
      voiceMessages.saw(chatId, event.message)
    } else if (event.type === 'cleared') {
      void replyFiles.forget(chatId)
      void voiceMessages.forget(chatId).catch(error => console.warn('The voice messages of a cleared chat were not removed', error.code ?? error.name))
    }
  })
  const workspaceChanges = createWorkspaceChanges({
    ctx,
    resolveSession(chatId) {
      conductor.chat(chatId)
      const sessionId = conductor.sessionIdOf(chatId)
      const live = conductor.liveOf(chatId)
      const agent = live?.handle ? dsh.agentOf(live.handle) : null
      return { session: agent?.session ?? null, findMessage: clientId => registry.findMessage(sessionId, clientId) }
    },
  })
  // Remove workspace registrations no longer referenced by any project (active or archived).
  // Only registry rows are removed; user folders are untouched.
  async function reconcileWorkspaces() {
    const wsRegistry = ctx.get('workspaceRegistry')
    if (!wsRegistry) return
    const keep = new Set()
    for (const proj of registry.projects({ archived: 'all' })) {
      for (const folder of proj.folders) keep.add(folder)
    }
    for (const item of wsRegistry.list()) {
      if (!keep.has(item.path)) {
        await terminal.closeWorkspace(item.id, () => wsRegistry.delete(item.id)).catch(() => {})
      }
    }
  }
  await reconcileWorkspaces()
  const automation = createAutomation({ ctx, registry, conductor, dsh, home, runtime })
  const stopMcp = ctx.on('mcp-manager/status', () => emit({ type: 'mcp.changed' }))
  let deepseekRevision = 0
  const stopAccount = ctx.on('deepseek-account/signed-out', () => {
    deepseekRevision++
    avatars.signedOut()
    emit({ type: 'deepseek.signed-out' })
  })
  // What a list of the partners shows may have changed: who there is, who is working and what was said last.
  let rosterTimer = null
  function rosterChanged() {
    rosterTimer ??= setTimeout(() => {
      rosterTimer = null
      emit({ type: 'partners.changed' })
    }, 200)
  }
  const stopRoster = conductor.observe((chatId, event) => {
    if (event.type !== 'delta' && !registry.isTask(chatId)) rosterChanged()
  })
  let groupsTimer = null
  const stopGroups = partners.groups.coordinator.observe((groupId, event) => {
    emit({ type: 'group-changed', groupId, kind: event.type })
    if (groupsTimer) return
    groupsTimer = setTimeout(() => {
      groupsTimer = null
      emit({ type: 'groups.changed' })
    }, 200)
  })
  function watch(chatId) {
    if (subscriptions.has(chatId)) return
    const stop = conductor.subscribe(chatId, event => {
      if (!lifetime.signal.aborted) emit({ type: 'chat-changed', chatId, kind: event.type, ...(event.type === 'delta' && { block: event.block }) })
    })
    subscriptions.set(chatId, stop)
  }
  function status({ chatId, clientId }) {
    const id = conductor.sessionIdOf(chatId)
    const row = registry.findMessage(id, clientId)
    const queued = registry.queue(id).inputs.some(input => input.clientId === clientId)
    return { chatId, clientId, status: row?.role === 'user' ? 'accepted' : queued ? 'queued' : 'unknown' }
  }
  async function deliver(operation, payload, signal) {
    const { chatId } = payload
    const steering = operation === 'partners/steer'
    const first = state.reserve(steering ? { ...payload, steering } : payload)
    if (status(payload).status !== 'unknown') return { clientId: payload.clientId, duplicate: true }
    if (!first) throw failure('unknown-outcome')
    watch(chatId)
    setModel?.(registry, conductor.sessionIdOf(chatId))
    try {
      const result = steering ? await conductor.steer(chatId, payload) : await rpc(operation, payload, signal)
      if (signal.aborted) throw failure('unknown-outcome')
      return result
    } catch (error) {
      if (signal.aborted || status(payload).status !== 'unknown') throw failure('unknown-outcome')
      throw error
    }
  }
  async function execute(operation, payload, signal) {
    const { chatId } = payload
    if (operation === 'workspace/changes' || operation === 'workspace/changes/diff') {
      return workspaceChanges.request(operation, payload, { signal })
    }
    if (operation === 'reply-files/locate') return replyFiles.locate(payload)
    if (operation === 'reply-files/shrink') return shrink(payload)
    if (operation.startsWith('workspace/')) return projects.request(operation, payload, signal)
    if (operation.startsWith('terminal/')) return terminal.request(operation, payload, { signal })
    if (operation === 'account/avatar') return avatars.read(payload.ticket, signal)
    if (operation.startsWith('account/session/') || operation === 'dsh-vora/session/get') {
      const method = operation === 'dsh-vora/session/get' ? 'session/get' : operation.slice('account/'.length)
      const result = await account.dispatch(method, payload, signal)
      connectors.accountChanged()
      if (operation === 'dsh-vora/session/get') {
        if (result?.ok !== true) throw failure('request-failed')
        return result.value
      }
      return result.ok ? result : { ok: false, error: { code: result.error?.code, message: result.error?.message,
        details: { field: result.error?.details?.field } } }
    }
    if (operation.startsWith('appearance/')) return appearance(operation, payload, signal)
    if (operation.startsWith('preferences/')) return preferences(operation, payload, signal)
    if (operation.startsWith('plugins/') && operation !== 'plugins/list') return plugins(operation, payload, signal)
    if (operation.startsWith('execution/')) return execution(operation, payload, signal)
    if (operation.startsWith('connectors/')) return connectors.request(operation, payload)
    if (operation.startsWith('content/')) return content(operation, payload, signal)
    if (operation.startsWith('win-aigc/')) return winAigc(operation, payload, signal)
    if (operation.startsWith('skills/')) return skills.request(operation, payload)
    if (isDictation(operation)) return dictations.request(operation, payload)
    if (isVoiceMessage(operation)) return voiceMessages.request(operation, payload)
    if (operation.startsWith('voice/')) return voice.request(operation, payload, signal)
    const owner = chatId ?? payload.sessionId
    if (owner) conductor.chat(owner)
    if (operation.startsWith('tools/') || operation.startsWith('feedback/')) return tools(operation, payload, signal)
    if (operation.startsWith('automation/')) return automation.request(operation, payload, { signal })
    switch (operation) {
      case 'partners/file': return { data: conductor.chat(chatId).attachments().readFile({ id: payload.id }).toString('base64') }
      case 'partners/status':
        // A message still on its way settles first, so `unknown` means the conversation does not have it.
        if (status(payload).status === 'unknown') await sends.get(payload.clientId)
        return status(payload)
      case 'navigation/get': return state.getNavigation()
      case 'navigation/set': return state.saveNavigation(payload)
      case 'draft/get': return state.getDraft(chatId)
      case 'draft/save': return state.saveDraft(payload)
      case 'models/list': return { providers: ctx.llm.listProviders().map(({ id, name }) => ({ id, name })), current: ctx.agentDefaultModel.currentSelection() }
      case 'workspaces/list': {
        const activeProjects = registry.projects({ archived: false })
        return {
          workspaces: workspaces().map(({ id, title, path }) => ({
            id, title, path,
            projectIds: activeProjects.filter(proj => proj.folders.includes(path)).map(proj => proj.id),
          })),
        }
      }
      case 'settings/list': return { settings: ctx.settings.describe({ redactSecrets: true }).map(({ ns, revision, applies }) => ({ ns, revision, applies })) }
      case 'plugins/list': {
        const { entries } = await ctx.get('pluginInventory').list()
        return { plugins: entries.filter(entry => isExtension(entry.moduleName))
          .map(({ moduleName, enabled, fiberPhase }) => ({ moduleName, enabled, fiberPhase })) }
      }
      case 'projects/update': {
        const result = await rpc(operation, payload, signal)
        if (payload.folders !== undefined) await reconcileWorkspaces()
        return result
      }
      case 'projects/delete': {
        const taskRows = registry.db.all('SELECT session_id FROM tasks WHERE project_id = ?', payload.projectId)
        const result = await rpc(operation, payload, signal)
        for (const row of taskRows) {
          state.forget(row.session_id)
          subscriptions.get(row.session_id)?.()
          subscriptions.delete(row.session_id)
        }
        await reconcileWorkspaces()
        return result
      }
      case 'tasks/delete': {
        const result = await rpc(operation, payload, signal)
        state.forget(payload.sessionId)
        subscriptions.get(payload.sessionId)?.()
        subscriptions.delete(payload.sessionId)
        return result
      }
      case 'partners/chat':
        watch(chatId)
        break
      case 'partners/steer':
      case 'partners/send': {
        const { clientId } = payload
        const delivery = deliver(operation, payload, signal)
        if (!sends.has(clientId)) sends.set(clientId, delivery.then(() => {}, () => {}).finally(() => sends.delete(clientId)))
        return delivery
      }
    }
    if (!isPartnerEndpoint(operation)) throw failure('unsupported-operation')
    const reply = await rpc(operation, payload, signal)
    if (operation === 'groups/open' || operation === 'groups/events') return displayGroup(reply)
    if (operation === 'partners/chat') return displayChat({ ...reply, messages: await voiceMessages.shown(chatId, reply.messages) })
    return operation === 'partners/events' ? displayChat(reply) : reply
  }

  // Everything the partners work with is in place, and nothing new was said yet.
  partners.groups.recover()

  return {
    async request(operation, payload, signal) {
      validate(operation, payload)
      if (lifetime.signal.aborted) throw new ApiError('host-closed')
      const combined = signal ? AbortSignal.any([signal, lifetime.signal]) : lifetime.signal
      if (combined.aborted) throw new ApiError('cancelled')
      const revision = deepseekRevision
      const work = execute(operation, payload, combined).then(result => {
        if (operation === 'preferences/deepseek/details' && revision !== deepseekRevision) throw failure('cancelled')
        return avatars.present(operation, result)
      })
      pending.add(work)
      try {
        const result = await work
        if (combined.aborted) throw failure('cancelled')
        return result
      } catch (error) {
        if (error?.code === 'unknown-outcome') throw new ApiError('unknown-outcome')
        throw new ApiError(combined.aborted ? 'cancelled' : error?.code)
      } finally {
        pending.delete(work)
      }
    },
    async close() {
      if (lifetime.signal.aborted) return
      lifetime.abort()
      avatars.close()
      stopAccount()
      stopMcp()
      stopRoster()
      stopGroups()
      clearTimeout(groupsTimer)
      stopKeeping()
      voice.close()
      await voraModels?.close()
      clearTimeout(rosterTimer)
      for (const unsubscribe of subscriptions.values()) unsubscribe()
      await Promise.allSettled([...pending])
      try { await Promise.all([content.close(), dictations.close(), voiceMessages.close(), winAigc.close(), Promise.resolve().then(() => skills.close())]) } finally {
        try { await automation.close() } finally {
          try { await terminal.close() } finally {
            try { await partners.close() } finally {
              try { await connectors.close() } finally { state.close() }
            }
          }
        }
      }
    },
  }
}
