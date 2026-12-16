// Local Host service. Only validated operation names can select a partner method or a plugin RPC.
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ApiError, validate } from '../../packages/client-api/index.mjs'
import { displayChat } from '../../packages/client-api/tool-details.mjs'
import { createTools } from './tools.mjs'
import { createProjects } from '../../packages/runtime-adapter/projects.mjs'
import { createAutomation } from './automation/index.mjs'
import { createTerminalService } from '../../packages/runtime-adapter/terminal.mjs'
import { failure, openState } from './state.mjs'

const pluginReads = new Set(['dsh-vora/session/get', 'dsh-content/social/status', 'dsh-news/changes/version', 'dsh-organizer/shell/get'])

// Exchange the launch token entirely inside the owner process. No index route or browser receives it.
async function pluginRead(ctx, operation, signal) {
  const origin = ctx.webServer.getOrigin()
  if (!/^http:\/\/127\.0\.0\.1:[1-9]\d*$/.test(origin)) throw failure('access-denied')
  const url = new URL(ctx.connection.authenticatedUrl(origin + '/'))
  let cookie
  ctx.connection.authorizeIndex({ method: 'GET', url: url.pathname + url.search, headers: { host: url.host } }, {
    writeHead(status, headers) {
      if (status === 303) cookie = headers?.['set-cookie']?.split(';')[0]
    },
    end() {},
  })
  if (!cookie) throw failure('access-denied')
  const method = operation.slice(operation.indexOf('/') + 1)
  const response = await fetch(origin + '/' + operation, {
    method: 'POST', headers: { origin, cookie, 'content-type': 'application/json' }, redirect: 'error',
    body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload: {} }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  })
  if (!response.ok) throw failure('request-failed')
  const { result } = await response.json()
  if (result?.ok !== true) throw failure('request-failed')
  return result.value
}

/** Attach to one settled Profile. The caller owns the Profile and shuts it down after close(). */
export async function createService({ ctx, home, runtime, emit = () => {}, testMode = false }) {
  const { createPartnerRpc, isPartnerEndpoint } = await import(pathToFileURL(join(runtime, 'profile/node_modules/@dsh-plugins/dsh-assistant/dsh/partner-rpc.js')))
  const partners = ctx.get('assistantPartners')
  if (!partners?.dsh) throw failure('request-failed')
  const { registry, conductor, dsh } = partners
  const rpc = createPartnerRpc(partners)
  const setModel = testMode ? await (await import('./offline-model.mjs')).installOfflineModel(ctx, runtime) : null
  const state = openState(home)
  const subscriptions = new Map()
  const pending = new Set()
  const lifetime = new AbortController()
  const workspaces = () => ctx.get('workspaceRegistry').list()
  const terminal = createTerminalService({
    async ownerFor({ chatId, workspaceId }) {
      const workspace = workspaces().find(item => item.id === workspaceId)
      if (!workspace || !registry.isTask(chatId) || registry.task(chatId).workingDir !== workspace.path) throw failure('access-denied')
      const session = await conductor.writable(chatId)
      const agent = dsh.agentOf(session.handle)
      if (!agent || !workspaces().some(item => item.id === workspace.id && item.path === workspace.path) || registry.task(chatId).workingDir !== workspace.path) throw failure('access-denied')
      return { ctx, agent, workspace }
    },
  })
  const tools = createTools({ ctx, registry, conductor, state })
  const projects = createProjects({ ctx, runtime, terminal })
  const automation = createAutomation({ ctx, registry, conductor, dsh, home, runtime })
  const stopMcp = ctx.on('mcp-manager/status', () => emit({ type: 'mcp.changed' }))
  function watch(chatId) {
    if (subscriptions.has(chatId)) return
    const stop = conductor.subscribe(chatId, event => {
      if (!lifetime.signal.aborted) emit({ type: 'chat-changed', chatId, kind: event.type })
    })
    subscriptions.set(chatId, stop)
  }
  function status({ chatId, clientId }) {
    const id = conductor.sessionIdOf(chatId)
    const row = registry.findMessage(id, clientId)
    const queued = registry.queue(id).inputs.some(input => input.clientId === clientId)
    return { chatId, clientId, status: row?.role === 'user' ? 'accepted' : queued ? 'queued' : 'unknown' }
  }
  async function execute(operation, payload, signal) {
    const { chatId } = payload
    if (operation.startsWith('workspace/')) return projects.request(operation, payload, signal)
    if (operation.startsWith('terminal/')) return terminal.request(operation, payload, { signal })
    if (pluginReads.has(operation)) return pluginRead(ctx, operation, signal)
    const owner = chatId ?? payload.sessionId
    if (owner) {
      const chat = conductor.chat(owner)
      if (!chat.partnerId && registry.task(owner).taskKind === 'project' && !workspaces().some(item => item.path === chat.workingDir)) {
        throw failure('access-denied')
      }
    }
    if (operation.startsWith('tools/') || operation.startsWith('feedback/')) return tools(operation, payload, signal)
    if (operation.startsWith('automation/')) return automation.request(operation, payload, { signal })
    switch (operation) {
      case 'partners/file': return { data: conductor.chat(chatId).attachments().readFile({ id: payload.id }).toString('base64') }
      case 'partners/status': return status(payload)
      case 'navigation/get': return state.getNavigation()
      case 'navigation/set': return state.saveNavigation(payload)
      case 'draft/get': return state.getDraft(chatId)
      case 'draft/save': return state.saveDraft(payload)
      case 'models/list': return { providers: ctx.llm.listProviders().map(({ id, name }) => ({ id, name })), current: ctx.agentDefaultModel.currentSelection() }
      case 'workspaces/list': return { workspaces: workspaces().map(({ id, title, path }) => ({ id, title, path })) }
      case 'settings/list': return { settings: ctx.settings.describe({ redactSecrets: true }).map(({ ns, revision, applies }) => ({ ns, revision, applies })) }
      case 'plugins/list': {
        const { entries } = await ctx.get('pluginInventory').list()
        return { plugins: entries.filter(entry => entry.moduleName.startsWith('@dsh-plugins/'))
          .map(({ moduleName, enabled, fiberPhase }) => ({ moduleName, enabled, fiberPhase })) }
      }
      case 'tasks/draft':
        if (payload.workingDir && !workspaces().some(item => item.path === payload.workingDir)) throw failure('access-denied')
        break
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
    }
    if (!isPartnerEndpoint(operation)) throw failure('unsupported-operation')
    const reply = await rpc(operation, payload, signal)
    return operation === 'partners/chat' || operation === 'partners/events' ? displayChat(reply) : reply
  }

  return {
    async request(operation, payload, signal) {
      validate(operation, payload)
      if (lifetime.signal.aborted) throw new ApiError('host-closed')
      const combined = signal ? AbortSignal.any([signal, lifetime.signal]) : lifetime.signal
      if (combined.aborted) throw new ApiError('cancelled')
      const work = execute(operation, payload, combined)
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
      stopMcp()
      for (const unsubscribe of subscriptions.values()) unsubscribe()
      await Promise.allSettled([...pending])
      try { await automation.close() } finally {
        try { await terminal.close() } finally { state.close() }
      }
    },
  }
}
