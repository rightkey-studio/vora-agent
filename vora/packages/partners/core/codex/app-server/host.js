// One shared Codex app-server process: started on first use, initialized once,
// and restartable after it exits. Modified from Cindy's AppServerHost and
// listCodexModels (Apache-2.0, Copyright 2026 XD Inc.; see NOTICE): ported
// from TypeScript to JavaScript; kept are the lifecycle (lazy start, shared
// start, shutdown, restart after a transport failure), the startup-inclusive
// request deadline, the bounded model catalog, and the routing of thread
// notifications and server requests to the one subscriber of their thread,
// with Cindy's refusals for a thread nobody subscribes to. Cindy's notification
// buffering for late subscribers, sub-agent lineage, rate-limit replay, managed
// credentials, remote hosts and provider proxies are not ported: a subscriber
// here subscribes before it opens a turn, and to a sub-agent's thread when Codex
// names it or its first turn starts, whichever comes first (sub-agents.js).
// Added here: requests that let go of something the process holds never start
// one, and dispose() ends the host for good.

import { AppServerClient, AppServerRequestTimeoutError, silentLogger } from './client.js'
import { Method, Notification, ServerRequest } from './protocol.js'

// High-volume notifications nothing here consumes; the server is asked not to send them.
export const NOTIFICATIONS_TO_OPT_OUT = Object.freeze([
  'item/plan/delta',
  'item/commandExecution/outputDelta',
  'item/fileChange/outputDelta',
  'turn/moderationMetadata',
  'mcpServer/startupStatus/updated',
  'remoteControl/status/changed',
  'item/commandExecution/terminalInteraction',
])

// What these let go of ends with the process: without one they are done, and starting one for them would be wrong.
const RELEASES = new Set([Method.ThreadUnsubscribe, Method.TurnInterrupt])

const MODEL_PAGE_LIMIT = 100
const MODEL_PAGES_MAX = 100

// What a server request about a thread nobody subscribes to is answered with:
// nothing is approved and no question is answered (Cindy's host).
const UNSUBSCRIBED_REPLIES = Object.freeze({
  [ServerRequest.CommandExecutionApproval]: { decision: 'decline' },
  [ServerRequest.FileChangeApproval]: { decision: 'decline' },
  [ServerRequest.PermissionsApproval]: { permissions: {}, scope: 'turn' },
  [ServerRequest.ToolRequestUserInput]: { answers: {} },
  [ServerRequest.McpServerElicitation]: { action: 'decline', content: null, _meta: null },
})

/**
 * What a thread's subscriber hears. `request` answers a server request about
 * the thread; a throw answers it as the thread nobody subscribes to would be.
 * `disconnected` reports that the process is ending (it exited, or shutdown()
 * was called): the subscription is gone, and the thread must be resumed on
 * the next process.
 * @typedef {object} ThreadSubscriber
 * @property {(method: string, params: any) => void} notify
 * @property {(method: string, params: any) => Promise<unknown>} request
 * @property {(error: Error) => void} disconnected
 */

/**
 * A complete, bounded catalog: never a partial page, never a cursor followed forever.
 * @param {(cursor: string | null) => Promise<import('./protocol.js').CodexModelListResponse>} readPage
 */
export async function listCodexModels(readPage) {
  const models = []
  const seen = new Set()
  let cursor = null
  for (let page = 0; page < MODEL_PAGES_MAX; page++) {
    const response = await readPage(cursor)
    if (!Array.isArray(response?.data)) throw new Error('Invalid Codex model list')
    models.push(...response.data)
    const next = response.nextCursor
    if (next == null || next === '') return models
    if (typeof next !== 'string' || seen.has(next)) throw new Error('Invalid Codex model list cursor')
    seen.add(next)
    cursor = next
  }
  throw new Error('Codex model list page limit exceeded')
}

export class AppServerHost {
  #options
  #logger
  #client = null
  // The client once initialized, until its process ends or is told to.
  #ready = null
  #disposed = false
  #startPromise = null
  #shutdownPromise = null
  // Advanced by every shutdown, so a start still waiting for an earlier one does not outlive it.
  #generation = 0
  /** @type {Map<string, ThreadSubscriber>} */
  #threads = new Map()

  /**
   * @param {object} options
   * @param {() => import('./client.js').Transport} options.createTransport - called once per process start.
   * @param {import('./protocol.js').ClientInfo} options.clientInfo - stable across installs.
   * @param {import('./client.js').Logger} [options.logger]
   * @param {(params: any) => void} [options.onUnclaimedTurn] - a turn started on a thread nobody subscribes to; a
   *   subscriber that joins the thread in this call hears of the start too.
   */
  constructor(options) {
    this.#options = options
    this.#logger = options.logger ?? silentLogger
  }

  /** Whether a process is running or starting. */
  get hasStarted() {
    return this.#client !== null
  }

  /**
   * Idempotent and shared by concurrent callers: the first call starts and
   * initializes the process. A failed start shuts the process down, so the
   * next call starts a new one; a start requested during shutdown waits for it.
   * Rejects after dispose().
   * @returns {Promise<import('./protocol.js').InitializeResponse>}
   */
  ensureStarted() {
    if (this.#disposed) return Promise.reject(new Error('AppServerHost: disposed'))
    if (this.#startPromise) return this.#startPromise
    const generation = this.#generation
    const begin = this.#shutdownPromise ? this.#shutdownPromise.catch(() => {}).then(() => this.#bootstrap(generation)) : this.#bootstrap(generation)
    const startPromise = begin.catch(async error => {
      if (this.#startPromise === startPromise) {
        try { await this.shutdown('AppServerHost bootstrap failed') } catch (closeError) {
          this.#logger.warn('failed to close app-server after bootstrap failure', { message: closeError.message })
        }
      }
      throw error
    })
    this.#startPromise = startPromise
    return startPromise
  }

  /**
   * A request on the shared process, started when there is none. `timeoutMs` bounds startup and request together;
   * `onResult` is the client's. Unsubscribing a thread and interrupting a turn (RELEASES) start nothing: without a
   * process, or when it ends before it answers, they resolve with `{}`.
   * @param {string} method
   * @param {unknown} [params]
   * @param {{ timeoutMs?: number, onResult?: (result: any) => void }} [options]
   */
  async request(method, params, options) {
    if (RELEASES.has(method)) return this.#release(method, params, options)
    const started = this.ensureStarted()
    const timeoutMs = options?.timeoutMs
    if (timeoutMs == null) {
      await started
      return this.#startedClient(method).request(method, params, options)
    }
    const deadline = Date.now() + timeoutMs
    let timer
    try {
      await Promise.race([started, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new AppServerRequestTimeoutError(`startup for ${method}`, timeoutMs)), timeoutMs)
        timer.unref?.()
      })])
    } catch (error) {
      // The start goes on for later callers; its late failure must not surface as unhandled.
      started.catch(() => {})
      throw error
    } finally {
      clearTimeout(timer)
    }
    const remaining = deadline - Date.now()
    if (remaining <= 0) throw new AppServerRequestTimeoutError(method, timeoutMs)
    return this.#startedClient(method).request(method, params, { ...options, timeoutMs: remaining })
  }

  async #release(method, params, options) {
    const client = this.#ready
    if (!client) return {}
    try { return await client.request(method, params, options) } catch (error) {
      if (this.#ready !== client) return {}
      throw error
    }
  }

  #startedClient(method) {
    if (!this.#client) throw new Error(`AppServerHost.request(${method}): the app-server shut down`)
    return this.#client
  }

  /**
   * The sign-in state as Codex itself reports it.
   * @param {{ timeoutMs?: number }} [options]
   * @returns {Promise<import('./protocol.js').GetAccountResponse>}
   */
  readAccount(options) {
    return this.request(Method.AccountRead, {}, options)
  }

  /**
   * The account's usage windows as Codex reports them; a background read skips the reset-credit details.
   * @param {{ timeoutMs?: number }} [options]
   * @returns {Promise<{ rateLimits: { primary: RateLimitWindow | null, secondary: RateLimitWindow | null, planType: string | null } | null }>}
   * @typedef {{ usedPercent: number, windowDurationMins: number | null, resetsAt: number | null }} RateLimitWindow
   */
  readRateLimits(options) {
    return this.request(Method.AccountRateLimitsRead, { excludeResetCreditDetails: true }, options)
  }

  /**
   * The visible models; `timeoutMs` bounds the whole catalog.
   * @param {{ timeoutMs?: number }} [options]
   * @returns {Promise<import('./protocol.js').CodexModelListItem[]>}
   */
  listModels(options) {
    const deadline = options?.timeoutMs == null ? null : Date.now() + options.timeoutMs
    return listCodexModels(cursor => {
      const params = { cursor, limit: MODEL_PAGE_LIMIT, includeHidden: false }
      if (deadline === null) return this.request(Method.ModelList, params)
      const remaining = deadline - Date.now()
      if (remaining <= 0) throw new AppServerRequestTimeoutError(Method.ModelList, options.timeoutMs)
      return this.request(Method.ModelList, params, { timeoutMs: remaining })
    })
  }

  /**
   * Routes the thread's notifications and server requests to `subscriber`
   * until the returned function is called. One subscriber per thread.
   * @param {string} threadId
   * @param {ThreadSubscriber} subscriber
   * @returns {() => void}
   */
  subscribeThread(threadId, subscriber) {
    if (this.#threads.has(threadId)) throw new Error(`AppServerHost: thread ${threadId} already has a subscriber`)
    this.#threads.set(threadId, subscriber)
    return () => {
      if (this.#threads.get(threadId) === subscriber) this.#threads.delete(threadId)
    }
  }

  /**
   * Idempotent; resolves once the process has exited. It also cancels a start still waiting for an earlier shutdown;
   * a request made after this call starts a new process.
   */
  shutdown(reason = 'AppServerHost.shutdown()') {
    this.#generation++
    this.#startPromise = null
    this.#ready = null
    if (!this.#shutdownPromise) {
      const client = this.#client
      const shutdownPromise = Promise.resolve().then(() => client?.close({ reason, throwOnTransportError: true })).then(() => {
        if (this.#client === client) this.#client = null
      }).finally(() => {
        if (this.#shutdownPromise === shutdownPromise) this.#shutdownPromise = null
      })
      this.#shutdownPromise = shutdownPromise
    }
    // Told last: what a subscriber asks for right away waits for this shutdown.
    this.#disconnectThreads(new Error(`codex app-server stopped: ${reason}`))
    return this.#shutdownPromise
  }

  /** A shutdown for good: whatever is asked from now on, no process starts again. */
  dispose(reason = 'AppServerHost.dispose()') {
    this.#disposed = true
    return this.shutdown(reason)
  }

  async #bootstrap(generation) {
    if (generation !== this.#generation) throw new Error('AppServerHost: shut down before the start')
    const client = new AppServerClient({
      createTransport: this.#options.createTransport,
      logger: this.#logger,
      onTransportError: error => {
        // One already being shut down may still fail; that must not cancel the start waiting for it.
        if (this.#client !== client || this.#shutdownPromise) return
        this.#logger.error('transport error, shutting down', { message: error.message })
        void this.shutdown(`transport error: ${error.message}`).catch(() => {})
      },
    })
    this.#client = client
    // Registered before start(), so nothing the server sends right away is missed.
    for (const method of Object.values(Notification)) client.onNotification(method, params => this.#routeNotification(method, params))
    for (const method of Object.values(ServerRequest)) client.setRequestHandler(method, params => this.#routeRequest(method, params))
    client.start()
    const response = await client.initialize(this.#options.clientInfo, { experimentalApi: true, optOutNotificationMethods: [...NOTIFICATIONS_TO_OPT_OUT] })
    if (generation === this.#generation) this.#ready = client
    return response
  }

  #routeNotification(method, params) {
    const threadId = typeof params?.threadId === 'string' ? params.threadId : null
    if (threadId && method === Notification.TurnStarted && !this.#threads.has(threadId)) this.#options.onUnclaimedTurn?.(params)
    const subscriber = this.#threads.get(threadId)
    if (!subscriber) {
      this.#logger.debug('notification for a thread nobody subscribes to', { method })
      return
    }
    subscriber.notify(method, params)
  }

  async #routeRequest(method, params) {
    const subscriber = typeof params?.threadId === 'string' ? this.#threads.get(params.threadId) : undefined
    if (!subscriber) {
      this.#logger.warn('server request for a thread nobody subscribes to, refused', { method })
      return UNSUBSCRIBED_REPLIES[method]
    }
    try {
      return await subscriber.request(method, params)
    } catch (error) {
      this.#logger.error('server request handler threw, refused', { method, message: error.message })
      return UNSUBSCRIBED_REPLIES[method]
    }
  }

  // Every subscriber hears it once, even when another one throws.
  #disconnectThreads(error) {
    const subscribers = [...this.#threads.values()]
    this.#threads.clear()
    for (const subscriber of subscribers) {
      try { subscriber.disconnected(error) } catch (handlerError) {
        this.#logger.error('disconnected handler threw', { message: handlerError.message })
      }
    }
  }
}
