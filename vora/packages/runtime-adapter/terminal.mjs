/** DSH Session terminal adapter. Handles stay scoped to one authorized live Agent. */
import { ApiError, validate } from '../client-api/index.mjs'

/**
 * @param {object} options Resolves an authorized chat and workspace to a live agent and Host.
 * @returns {object} Request handler and asynchronous disposal.
 */
export function createTerminalService({ ownerFor }) {
  const sessions = new Map()
  const lifetime = new AbortController()
  async function request(operation, payload, { signal } = {}) {
    validate(operation, payload)
    const active = signal ? AbortSignal.any([signal, lifetime.signal]) : lifetime.signal
    const { chatId, workspaceId, terminalId } = payload
    try {
      active.throwIfAborted()
      const { ctx, agent, workspace } = await ownerFor({ chatId, workspaceId })
      active.throwIfAborted()
      if (operation === 'terminal/open') {
        const policy = agent.ctx.get('sandboxPolicy').resolve({ session: agent.session })
        const handle = await ctx.get('terminalController').openForAgent(agent, {
          title: 'Vora', cols: 100, rows: 30, preferredShells: [], cwd: workspace.path, policy,
        }, active)
        if (active.aborted) {
          await handle.close()
          throw new ApiError('cancelled')
        }
        sessions.set(handle.id, { chatId, workspaceId, agent, handle })
        return { terminalId: handle.id, revision: handle.revision }
      }
      const session = sessions.get(terminalId)
      if (!session || session.chatId !== chatId || session.workspaceId !== workspaceId || session.agent !== agent) {
        throw new ApiError('access-denied')
      }
      const { handle } = session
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
    async close() {
      lifetime.abort()
      const closing = [...sessions.values()].map(({ handle }) => handle.close())
      sessions.clear()
      await Promise.all(closing)
    },
  }
}
