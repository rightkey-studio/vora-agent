/** Only native messages reached through the current conversation may receive feedback. */
import { failure } from './state.mjs'

function unwrap(result) {
  if (result.ok) return result.value
  throw failure(result.error?.code === 'target-not-found' ? 'not-found' : 'conflict')
}

/**
 * @param {object} services Live Vora and engine services.
 * @returns {Function} Resolve owned message IDs and tools on the Host.
 */
export function createTools({ ctx, registry, conductor, state }) {
  return async function tools(operation, payload, signal) {
    const { chatId, seq, rating, version, note } = payload
    if (operation === 'tools/mcp') {
      const servers = ctx.mcpManager.list().map(({ name, status }) => ({
        name, state: status.state, count: status.toolCount ?? 0,
      }))
      const handle = conductor.liveOf(chatId)?.handle
      const tools = handle ? (await handle.nativeTools()).filter(item => item.name.startsWith('mcp__')).map(item => item.name) : []
      return { servers, tools }
    }
    const id = conductor.sessionIdOf(chatId)
    const row = registry.messagePage(id, { beforeSeq: seq + 1, limit: 1 }).messages[0]
    if (!row || row.seq !== seq || row.role !== 'assistant') throw failure('not-found')
    if (row.engine !== 'dsh') return state.externalFeedback(id, row.id, operation === 'feedback/set' ? payload : null)
    const match = /^(.+):(\d+):text$/.exec(row.clientId)
    if (!match) throw failure('not-found')
    const sessionId = match[1]
    const nativeSeq = Number(match[2])
    const handle = await ctx.sessionPersistence.open(sessionId, 'read')
    let messageId
    try {
      const { events } = await handle.read(nativeSeq, 1)
      const event = events[0]
      if (event?.seq !== nativeSeq || event.type !== 'assistant/message') throw failure('not-found')
      messageId = event.data.message.id
    } finally { await handle.close() }
    signal.throwIfAborted()
    const service = ctx.messageFeedback
    const view = item => item ? { rating: item.rating, version: item.version, note: item.note ?? '' } : null
    const current = unwrap(await service.list({ sessionId })).items.find(item => item.messageId === messageId)
    if (operation === 'feedback/get' || (current?.rating === rating && (current.note ?? '') === (note ?? ''))) return view(current)
    if (rating === null && !current) return null
    if ((current?.version ?? null) !== version) throw failure('conflict')
    signal.throwIfAborted()
    const target = { sessionId, messageId, ifVersion: version }
    if (rating === null) {
      unwrap(await service.delete(target))
      return null
    }
    return view(unwrap(await service.put({ ...target, rating, ...(note ? { note } : {}) })))
  }
}
