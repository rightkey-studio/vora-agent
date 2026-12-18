/** DSH Session terminal adapter. Handles stay scoped to one authorized live Agent. */
import { ApiError, validate } from '../client-api/index.mjs'

// DSH accepts resize only through its public Remote attachment. The single-command
// stream ends on the provider acknowledgment. Returning the stream releases control.
async function resize(agent, terminalId, { cols, rows }, signal) {
  const invocation = {
    request: { namespace: 'terminal', method: 'attach', args: {} }, service: 'terminalController', signal,
    async *uplink() { yield { type: 'resize', sequence: 1, cols, rows } },
  }
  const controller = agent.ctx.extend({ invocation }).get('terminalController')
  for await (const frame of controller.attach(agent, terminalId, signal)) {
    if (frame.type !== 'ack') continue
    if (frame.refusal) throw new ApiError('terminal-busy')
    return
  }
  throw new ApiError('terminal-failed')
}

/**
 * @param {object} options Resolves an authorized chat and workspace to a live agent and Host.
 * @returns {object} Request handler and asynchronous disposal.
 */
export function createTerminalService({ ownerFor }) {
  const sessions = new Map()
  const lifetime = new AbortController()
  const removing = new Set()
  async function request(operation, payload, { signal } = {}) {
    validate(operation, payload)
    const active = signal ? AbortSignal.any([signal, lifetime.signal]) : lifetime.signal
    const { chatId, workspaceId, terminalId } = payload
    try {
      active.throwIfAborted()
      const { ctx, agent, workspace } = await ownerFor({ chatId, workspaceId })
      active.throwIfAborted()
      if (removing.has(workspaceId)) throw new ApiError('access-denied')
      if (operation === 'terminal/open') {
        const resolved = agent.ctx.get('sandboxPolicy').resolve({ session: agent.session })
        // In DSH dsh-v0.2.2-rc.5, sandbox-windows-acl/runner calls SetConsoleCtrlHandler(NULL, TRUE)
        // before CreateProcessAsUserW, so confined Windows shells and child commands inherit IGNORE_CTRL_C
        // and silently drop ConPTY Ctrl-C (\x03). Run the interactive user terminal unconfined on Windows
        // (matching DSH's own user terminal model) while keeping Agent tool calls sandboxed.
        const policy = process.platform === 'win32' ? { ...resolved, mode: 'danger-full-access' } : resolved
        const handle = await ctx.get('terminalController').openForAgent(agent, {
          title: 'Vora', cols: 100, rows: 30, preferredShells: [], cwd: workspace.path, policy,
        }, active)
        try {
          active.throwIfAborted()
          const owner = await ownerFor({ chatId, workspaceId })
          active.throwIfAborted()
          if (owner.agent !== agent || removing.has(workspaceId)) throw new ApiError('access-denied')
        } catch (error) {
          await handle.close()
          throw error
        }
        sessions.set(handle.id, { chatId, workspaceId, agent, handle })
        return { terminalId: handle.id, revision: handle.revision }
      }
      const session = sessions.get(terminalId)
      if (!session || session.chatId !== chatId || session.workspaceId !== workspaceId || session.agent !== agent) {
        throw new ApiError('access-denied')
      }
      const { handle } = session
      if (operation === 'terminal/resize') {
        await resize(agent, terminalId, payload, active)
        return { revision: handle.revision }
      }
      if (operation === 'terminal/send') {
        await handle.write(payload.text + (payload.submit ? '\r' : ''))
        return { revision: handle.revision }
      }
      if (operation === 'terminal/read') {
        if (payload.after !== undefined && payload.after === handle.revision) await handle.changed(payload.after, active)
        await handle.drain()
        active.throwIfAborted()
        const { text, truncated } = handle.read({ offset: 0, count: 500, maxBytes: 262144 })
        return { text, truncated, revision: handle.revision, state: handle.info.state }
      }
      if (operation === 'terminal/close') {
        await handle.close()
        sessions.delete(terminalId)
        return {}
      }
      throw new ApiError('unsupported-operation')
    } catch (error) {
      if (active.aborted) throw new ApiError('cancelled')
      if (error instanceof ApiError) throw error
      throw new ApiError(error?.code === 'access-denied' ? 'access-denied' : 'terminal-failed')
    }
  }
  return {
    request,
    async closeWorkspace(workspaceId, unregister) {
      if (removing.has(workspaceId)) throw new ApiError('conflict')
      removing.add(workspaceId)
      try {
        for (const [id, session] of sessions) {
          if (session.workspaceId !== workspaceId) continue
          await session.handle.close()
          sessions.delete(id)
        }
        return await unregister()
      } finally { removing.delete(workspaceId) }
    },
    async close() {
      lifetime.abort()
      const closing = [...sessions.values()].map(({ handle }) => handle.close())
      sessions.clear()
      await Promise.all(closing)
    },
  }
}
