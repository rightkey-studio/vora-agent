/** Browser targets refer only to Vora chat IDs and registered workspaces. */
import { lstatSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { failure } from '../state.mjs'

function checked(result) {
  if (result.code === 'schedule_not_found' || result.code === 'delivery_cursor_not_found') throw failure('not-found')
  if (result.code === 'schedule_conflict' || result.code === 'schedule_execution_pending') throw failure('conflict')
  return result
}

/**
 * @param {object} owner Current Profile services.
 * @returns {object} Scheduling API with no independent clock, delivery engine or schedule store.
 */
export function scheduling({ ctx, registry, home, conductor, dsh }) {
  const schedule = ctx.get('schedule')
  const store = ctx.get('sessionPersistence')
  const workspaces = () => ctx.get('workspaceRegistry').list()
  const defaultFolder = join(home, 'automation-workspace')
  function targets() {
    const allowed = new Set(workspaces().map(item => item.path))
    const chats = []
    for (const partner of registry.list()) {
      if (!partner.canonicalSessionId || partner.status !== 'active') continue
      const session = registry.session(partner.canonicalSessionId)
      if (session.engine === 'dsh' && session.engineSessionId) chats.push({ id: partner.id, title: partner.name, engineId: session.engineSessionId })
    }
    for (const task of registry.tasks()) {
      if (task.engine !== 'dsh' || !task.engineSessionId) continue
      if (task.taskKind === 'project') {
        const proj = task.projectId ? registry.project(task.projectId) : null
        if (!proj || proj.archivedAt !== null) continue
      }
      chats.push({ id: task.id, title: task.title, engineId: task.engineSessionId })
    }
    return chats
  }

  // Let the partner conductor restore its own sessions before a timer delivers.
  // The DSH controller remains responsible for sessions created by the scheduler.
  const close = ctx.on('schedule/resolve-agent', async (id, next) => {
    if (!registry.sessionByEngineHandle('dsh', id)) return next()
    const chat = targets().find(candidate => candidate.engineId === id)
    if (!chat) throw failure('access-denied')
    const agent = dsh.agentOf((await conductor.writable(chat.id)).handle)
    if (agent?.id !== id) throw failure('access-denied')
    return agent
  })

  function encode(target) {
    if (target.kind === 'session') {
      const chat = targets().find(row => row.id === target.chatId)
      if (!chat) throw failure('access-denied')
      return { kind: 'session', sessionId: chat.engineId }
    }
    const workspace = workspaces().find(row => row.id === target.workspaceId)
    if (target.workspaceId && !workspace) throw failure('access-denied')
    if (!workspace) {
      mkdirSync(defaultFolder, { recursive: true, mode: 0o700 })
      if (!lstatSync(defaultFolder).isDirectory()) throw failure('access-denied')
    }
    return { kind: target.kind, create: { cwd: workspace?.path ?? defaultFolder } }
  }
  async function nativeAllowed(id) {
    if (registry.sessionByEngineHandle('dsh', id)) return false
    const header = (await store.stat(id))?.header
    return header && !header.delegationDepth && (header.cwd === defaultFolder || workspaces().some(row => row.path === header.cwd))
  }
  async function visible(row, chats) {
    const { target, involvedSessionIds, ...item } = row
    if (target.kind === 'session') {
      const chat = chats.find(candidate => candidate.engineId === target.sessionId)
      if (chat) return { ...item, target: { kind: 'session', chatId: chat.id } }
      if (await nativeAllowed(target.sessionId)) return { ...item, target: { kind: 'native' } }
      return null
    }
    const workspace = workspaces().find(entry => entry.path === target.create.cwd)
    if (target.create.cwd && target.create.cwd !== defaultFolder && !workspace) return null
    return { ...item, target: { kind: target.kind, ...(workspace && { workspaceId: workspace.id }) } }
  }

  async function execution(receipt, chats, signal) {
    if (!receipt) throw failure('not-found')
    const id = receipt.targetSessionId
    const chat = chats.find(candidate => candidate.engineId === id)
    if (!chat && !await nativeAllowed(id)) throw failure('access-denied')
    const handle = await store.open(id, 'read', { signal })
    try {
      const { events } = await handle.read(0, undefined, { signal })
      const index = events.findIndex(event => event.type === 'user/message' && event.data.id === receipt.messageId)
      if (index < 0) {
        // A schedule receipt acknowledges the inbox flush. The turn may not have consumed that message yet.
        const queued = events.some(({ type, data }) => type === 'agent/inbox/spliced' &&
          data.inserted.some(message => message.id === receipt.messageId && message.source?.kind === 'schedule'))
        const agent = queued && ctx.agents.get(id)
        if (!agent) throw failure('not-found')
        const pending = [...agent.inbox.nextTurn, ...agent.inbox.nextStep].some(message => message.id === receipt.messageId)
        if (!pending && agent.status === 'idle' && !agent.session.snapshotEvents().some(event =>
          event.type === 'user/message' && event.data.id === receipt.messageId)) throw failure('not-found')
        return { status: 'pending', text: '', ...(chat && { chatId: chat.id }) }
      }
      const outputs = []
      let status = 'running'
      for (let i = index + 1; i < events.length; i++) {
        const { type, data, surfaceOp } = events[i]
        if (type === 'user/message' && data.source?.kind === 'user') break
        if (type === 'assistant/message' && surfaceOp?.op !== 'replace') {
          for (const block of data.message.content) if (block.type === 'text') outputs.push(block.text)
        }
        if (type === 'turn/end') {
          status = data.reason.kind
          break
        }
      }
      return { status, text: outputs.join('\n'), ...(chat && { chatId: chat.id }) }
    } finally { await handle.close() }
  }

  async function request(operation, payload, signal) {
    const chats = targets()
    if (operation === 'automation/list') {
      const items = await Promise.all((await schedule.catalog()).map(item => visible(item, chats)))
      return { items: items.filter(Boolean), chats: chats.map(({ id, title }) => ({ id, title })) }
    }
    if (operation === 'automation/create') {
      const created = await schedule.remoteCreate({ ...payload, target: encode(payload.target) }, signal)
      return visible(created, chats)
    }
    const { id, expectedUpdatedAt, before } = payload
    if (!await visible(checked(await schedule.view({ id })), chats)) throw failure('access-denied')
    signal.throwIfAborted()
    if (operation === 'automation/history' || operation === 'automation/execution') {
      const page = checked(await schedule.history({ id, ...(before && { before }), limit: 50 }))
      if (operation === 'automation/history') return page
      return execution(page.records.find(row => row.messageId === payload.messageId), chats, signal)
    }
    if (operation === 'automation/run') return visible(checked(await schedule.run({ id }, signal)), chats)
    if (operation === 'automation/delete') return checked(await schedule.remoteEdit({ id, action: 'delete', expectedUpdatedAt }, signal))
    if (operation !== 'automation/edit') throw failure('unsupported-operation')
    const patch = { ...payload.patch }
    if (patch.target) patch.target = encode(patch.target)
    return visible(checked(await schedule.remoteEdit({ id, action: 'update', patch, expectedUpdatedAt }, signal)), chats)
  }
  return { request, close }
}
