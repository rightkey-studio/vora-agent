/**
 * What a phone may do here: read and use the conversations with partners. Everything a phone can ask for is named in this
 * file. Installing engines, plugins, connectors, keys, terminals, project files, the account and settings are not.
 */
import { createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { ApiError } from '../../../packages/client-api/index.mjs'
import { chatState, slimChat, slimEvents, slimPartner, slimRow } from './slim.mjs'

/** Host operations passed on as they are; each names the partner's conversation as `chatId`. */
const conversation = [
  'partners/send', 'partners/steer', 'partners/status', 'partners/interrupt', 'partners/work/stop', 'partners/warm', 'partners/compact',
  'partners/queue/hold', 'partners/queue/release', 'partners/queue/edit', 'partners/queue/remove', 'partners/queue/resume', 'partners/queue/steer',
  'partners/file', 'partners/attachment', 'partners/suggestion', 'partners/skills',
  'partners/model', 'partners/model/describe', 'partners/model/set', 'partners/permission/set',
  'feedback/get', 'feedback/set',
]
const PAGE = 30
const LARGEST_PAGE = 50
const DEVICE_NAME = 80
// Text arrives a few letters at a time; joined over this long it costs the phone one message instead of many.
const JOIN_MS = 60
// How long a phone that has nothing to show yet waits for the Host to come back.
const HOST_WAIT_MS = 10_000
const RETRY_MS = 1000

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('base64url').slice(0, 22)
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {}
const deviceName = phone => String(phone.name ?? '').replace(/\p{Cc}/gu, ' ').trim().slice(0, DEVICE_NAME).toWellFormed()

/**
 * @param {{ request(operation: string, payload?: object, signal?: AbortSignal): Promise<any> }} host The desktop's Host supervisor.
 * @returns {{ methods: Record<string, Function>, topics: Record<string, Function>, hostEvent(event: object): void }}
 *   `methods` and `topics` as RemoteHost takes them; `hostEvent` hears what the Host tells the pages.
 */
export function createOffer(host) {
  const known = new Set()
  const rosterListeners = new Set()
  const hostListeners = new Set()

  async function assertPartner(id) {
    if (typeof id !== 'string') throw new ApiError('invalid-argument')
    if (known.has(id)) return
    const { partners, hidden } = await host.request('partners/list')
    for (const partner of [...partners, ...hidden]) known.add(partner.id)
    if (!known.has(id)) throw new ApiError('access-denied')
  }

  /** Waits for the Host to run; `timeoutMs` null waits as long as `signal` lets it. */
  async function hostReady(signal, timeoutMs) {
    if ((await host.request('host/status')).state === 'ready') return
    const { promise, resolve, reject } = Promise.withResolvers()
    const gone = () => reject(new ApiError('cancelled'))
    const timer = timeoutMs === null ? null : setTimeout(() => reject(new ApiError('host-closed')), timeoutMs)
    hostListeners.add(resolve)
    signal.addEventListener('abort', gone, { once: true })
    try { await promise } finally {
      clearTimeout(timer)
      hostListeners.delete(resolve)
      signal.removeEventListener('abort', gone)
    }
  }

  const roster = async () => ({ partners: (await host.request('partners/list')).partners.map(slimPartner) })
  const snapshot = async (chatId, signal) => slimChat(await host.request('partners/chat', { chatId, limit: PAGE }, signal))

  const methods = {
    ...Object.fromEntries(conversation.map(operation => [operation, async params => {
      await assertPartner(record(params).chatId)
      return host.request(operation, params)
    }])),
    'partners/list': roster,
    'partners/avatar': async params => {
      await assertPartner(record(params).partnerId)
      return host.request('partners/avatar', params)
    },
    /** Without `beforeSeq` the newest messages, with it those before. */
    'partners/chat': async params => {
      const { limit = PAGE, ...rest } = record(params)
      await assertPartner(rest.chatId)
      return slimChat(await host.request('partners/chat', { ...rest, limit: Math.min(limit, LARGEST_PAGE) }))
    },
    /** One message with nothing left out. */
    'partners/message': async params => {
      const { chatId, seq } = record(params)
      await assertPartner(chatId)
      if (!Number.isSafeInteger(seq) || seq < 1) throw new ApiError('invalid-argument')
      const { messages: [message] } = await host.request('partners/chat', { chatId, beforeSeq: seq + 1, limit: 1 })
      if (message?.seq !== seq) throw new ApiError('not-found')
      return { message }
    },
    'partners/respond': async (params, { phone }) => {
      const { by, ...answer } = record(params)
      await assertPartner(answer.chatId)
      const name = deviceName(phone)
      return host.request('partners/respond', { ...answer, ...(name && { by: name }) })
    },
  }

  /** Sends what happens after `at` until the phone stops listening. */
  async function follow(chatId, at, { signal, emit }) {
    while (!signal.aborted) {
      try {
        const page = await host.request('partners/events', { chatId, cursor: at }, signal)
        if (page.reset) {
          const chat = await snapshot(chatId, signal)
          at = chat.cursor
          emit({ chat }, at)
          continue
        }
        if (page.events.length) {
          const { events, changed } = slimEvents(page.events)
          const state = changed ? chatState(await host.request('partners/chat', { chatId, limit: 1 }, signal)) : null
          emit({ events, ...(state && { state }) }, page.cursor)
        }
        at = page.cursor
        if (page.events.length) await sleep(JOIN_MS, undefined, { signal })
      } catch (error) {
        if (signal.aborted) return
        if (error.code === 'not-found') return emit({ removed: true }, at)
        // A cursor that is none: any other run's gets the conversation anew.
        if (error.code === 'invalid-argument') at = { epoch: 'none', seq: 0 }
        await Promise.all([hostReady(signal, null), sleep(RETRY_MS, undefined, { signal })]).catch(() => {})
      }
    }
  }

  const topics = {
    /** The list of partners, whole each time it changes. */
    partners: async (_params, { cursor, signal, emit }) => {
      await hostReady(signal, HOST_WAIT_MS)
      let sent
      let running = false
      let again = false
      async function update() {
        again = true
        if (running) return
        running = true
        while (again && !signal.aborted) {
          again = false
          // A Host that is gone says when it is back.
          const list = await roster().catch(() => null)
          if (!list || signal.aborted || digest(list) === sent) continue
          sent = digest(list)
          emit(list, sent)
        }
        running = false
      }
      const first = await roster()
      const from = sent = digest(first)
      rosterListeners.add(update)
      signal.addEventListener('abort', () => rosterListeners.delete(update), { once: true })
      void update()
      return cursor === from ? { cursor: from } : { cursor: from, data: first }
    },
    /**
     * One conversation. The snapshot is the conversation; events are `{ events, state? }` (slim.mjs), `{ chat }` when the
     * phone must replace what it has, or `{ removed: true }` when the partner is gone.
     */
    chat: async (params, context) => {
      const { chatId } = record(params)
      await hostReady(context.signal, HOST_WAIT_MS)
      await assertPartner(chatId)
      const chat = context.cursor ? null : await snapshot(chatId, context.signal)
      const at = chat?.cursor ?? context.cursor
      void follow(chatId, at, context)
      return chat ? { cursor: at, data: chat } : { cursor: at }
    },
  }

  return {
    methods, topics,
    hostEvent(event) {
      const ready = event.type === 'host.status' && event.state === 'ready'
      if (ready) for (const listener of [...hostListeners]) listener()
      if (ready || event.type === 'partners.changed') for (const listener of rosterListeners) void listener()
    },
  }
}
