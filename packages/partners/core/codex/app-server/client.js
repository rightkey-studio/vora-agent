// JSON-RPC client of one Codex app-server connection. Modified from Cindy's
// AppServerClient (Apache-2.0, Copyright 2026 XD Inc.; see NOTICE): ported
// from TypeScript to JavaScript; Cindy's credential handling (auth
// invalidation, credential generations, write-failure correlation) and the
// progress-extended deadline are removed, because this package never manages
// Codex credentials.
//
// The client owns the transport it creates in start(): requests are matched
// to responses by id, server requests go to the handler registered for their
// method, notifications to theirs. close() rejects every pending request.

import { JSONRPC_ERROR_CODE, Method } from './protocol.js'

/**
 * A bidirectional NDJSON line stream; one transport serves one client.
 * @typedef {object} Transport
 * @property {(line: string) => Promise<void>} writeLine - resolves once the line is handed to the OS.
 * @property {(handler: (line: string) => void) => () => void} onLine
 * @property {(handler: (line: string) => void) => () => void} [onStderr]
 * @property {(handler: (info: { reason: string }) => void) => () => void} onClose - fires once, however the stream ends.
 * @property {(reason?: string) => Promise<void>} close - idempotent; resolves when the process has exited.
 */

/**
 * @typedef {object} Logger
 * @property {(message: string, fields?: object) => void} debug
 * @property {(message: string, fields?: object) => void} info
 * @property {(message: string, fields?: object) => void} warn
 * @property {(message: string, fields?: object) => void} error
 */

// A single notification stays far below this; a line beyond it closes the
// connection instead of stalling the event loop in JSON.parse.
const DEFAULT_MAX_LINE_BYTES = 16 * 1024 * 1024
const MAX_STDERR_LOG_CHARS = 2_000
const ANSI_ESCAPE_RE = /\x1B\[[0-?]*[ -/]*[@-~]/g

/** @type {Logger} */
export const silentLogger = Object.freeze({ debug() {}, info() {}, warn() {}, error() {} })

export class AppServerRequestTimeoutError extends Error {
  constructor(method, timeoutMs) {
    super(`codex app-server ${method} timed out after ${timeoutMs}ms`)
    this.name = 'AppServerRequestTimeoutError'
    this.method = method
    this.timeoutMs = timeoutMs
  }
}

function normalizeStderrLine(line) {
  if (line.length <= MAX_STDERR_LOG_CHARS) return line
  return `${line.slice(0, MAX_STDERR_LOG_CHARS)}... [truncated ${line.length - MAX_STDERR_LOG_CHARS} chars]`
}

function classifyStderrLine(line) {
  const plain = line.replace(ANSI_ESCAPE_RE, '').trim()
  if (!plain) return 'debug'
  if (/\b(warn|warning)\b/i.test(plain)) return 'warn'
  if (/\b(error|fatal|panic|panicked|exception|unhandled|aborted|stack backtrace)\b/i.test(plain) || /^error:/i.test(plain)) return 'error'
  return 'debug'
}

export class AppServerClient {
  #logger
  #maxLineBytes
  #onTransportError
  #createTransport
  #transport = null
  #started = false
  #nextId = 1
  #pending = new Map()
  #notificationHandlers = new Map()
  #requestHandlers = new Map()
  #initialized = false
  #closed = false
  #closePromise = null

  /**
   * The transport is created in start(), after the handlers are registered,
   * so nothing the server sends right away is lost.
   * @param {object} options
   * @param {() => Transport} options.createTransport
   * @param {Logger} [options.logger]
   * @param {number} [options.maxLineBytes]
   * @param {(error: Error) => void} [options.onTransportError] - the stream ended or broke without close().
   */
  constructor(options) {
    if (typeof options?.createTransport !== 'function') throw new Error('AppServerClient: createTransport factory is required')
    this.#createTransport = options.createTransport
    this.#logger = options.logger ?? silentLogger
    this.#maxLineBytes = options.maxLineBytes ?? DEFAULT_MAX_LINE_BYTES
    this.#onTransportError = options.onTransportError
  }

  /** Creates the transport and subscribes to it; call after registering handlers, before initialize(). */
  start() {
    if (this.#started) throw new Error('AppServerClient: already started')
    if (this.#closed) throw new Error('AppServerClient: cannot start after close()')
    this.#started = true
    const transport = this.#createTransport()
    this.#transport = transport
    transport.onLine(line => this.#handleLine(line))
    transport.onStderr?.(line => this.#handleStderrLine(line))
    transport.onClose(info => this.#handleTransportClose(info.reason))
  }

  /**
   * @param {import('./protocol.js').ClientInfo} clientInfo
   * @param {import('./protocol.js').InitializeCapabilities} [capabilities]
   * @param {{ timeoutMs?: number }} [options]
   * @returns {Promise<import('./protocol.js').InitializeResponse>}
   */
  async initialize(clientInfo, capabilities, options) {
    if (!this.#started) throw new Error('AppServerClient: must start() before initialize()')
    if (this.#closed) throw new Error('AppServerClient: cannot initialize after close()')
    if (this.#initialized) throw new Error('AppServerClient: already initialized')
    const response = await this.request(Method.Initialize, { clientInfo, capabilities }, options)
    this.#initialized = true
    this.#logger.info('initialized', { userAgent: response.userAgent, platformOs: response.platformOs })
    return response
  }

  /** Idempotent: rejects every pending request, then closes the transport. */
  async close({ reason = 'AppServerClient.close()', throwOnTransportError = false } = {}) {
    if (!this.#closePromise) {
      this.#closed = true
      const closePromise = Promise.resolve().then(() => this.#transport?.close(reason)).catch(error => {
        // Stay closed; a later call re-checks the transport instead of reopening the protocol.
        if (this.#closePromise === closePromise) this.#closePromise = null
        this.#logger.warn('transport.close threw', { message: error.message })
        throw error
      })
      this.#closePromise = closePromise
      const error = new Error(`codex app-server closed: ${reason}`)
      for (const pending of this.#pending.values()) {
        clearTimeout(pending.timeoutId)
        pending.reject(error)
      }
      this.#pending.clear()
    }
    try {
      await this.#closePromise
    } catch (error) {
      if (throwOnTransportError) throw error
    }
  }

  /**
   * Sends a request and waits for the response with its id. An error response
   * rejects with an Error carrying `code` and `data`.
   * @param {string} method
   * @param {unknown} [params]
   * @param {object} [options]
   * @param {number} [options.timeoutMs]
   * @param {(result: any) => void} [options.onResult] - takes the result before the server's next message is handled,
   *   for a caller that needs it to place those messages: code after `await` runs only once every line read together with
   *   the answer has been handled. A throw rejects the request.
   */
  request(method, params, options) {
    if (this.#closed) return Promise.reject(new Error(`AppServerClient.request(${method}) after close()`))
    if (!this.#transport) return Promise.reject(new Error(`AppServerClient.request(${method}): not started`))
    const timeoutMs = options?.timeoutMs
    if (timeoutMs !== undefined && (!Number.isFinite(timeoutMs) || timeoutMs <= 0)) {
      return Promise.reject(new Error(`AppServerClient.request(${method}): timeoutMs must be a positive finite number`))
    }
    const transport = this.#transport
    const id = this.#nextId++
    return new Promise((resolve, reject) => {
      const pending = { resolve, reject, method, onResult: options?.onResult, timeoutId: null }
      this.#pending.set(id, pending)
      if (timeoutMs !== undefined) {
        pending.timeoutId = setTimeout(() => {
          if (this.#pending.get(id) !== pending) return
          this.#pending.delete(id)
          reject(new AppServerRequestTimeoutError(method, timeoutMs))
        }, timeoutMs)
        pending.timeoutId.unref?.()
      }
      transport.writeLine(JSON.stringify({ id, method, params })).then(undefined, error => {
        // A request that never left must not wait for close().
        if (this.#pending.get(id) !== pending) return
        this.#pending.delete(id)
        clearTimeout(pending.timeoutId)
        reject(error)
      })
    })
  }

  /** @param {string} method @param {(params: unknown) => void | Promise<void>} handler */
  onNotification(method, handler) {
    if (this.#notificationHandlers.has(method)) this.#logger.warn('overwriting notification handler', { method })
    this.#notificationHandlers.set(method, handler)
  }

  /** @param {string} method @param {(params: unknown, meta: { id: import('./protocol.js').JsonRpcId, method: string }) => Promise<unknown>} handler */
  setRequestHandler(method, handler) {
    if (this.#requestHandlers.has(method)) this.#logger.warn('overwriting request handler', { method })
    this.#requestHandlers.set(method, handler)
  }

  #handleLine(line) {
    if (!line) return
    if (line.length > this.#maxLineBytes) {
      const error = new Error(`codex app-server NDJSON line exceeds maxLineBytes (${line.length} > ${this.#maxLineBytes})`)
      this.#logger.error(error.message)
      this.#handleTransportFailure(error)
      return
    }
    let message
    try {
      message = JSON.parse(line)
    } catch (error) {
      // One bad line (a stray banner) does not end the session.
      this.#logger.warn('invalid JSON line', { message: error.message, preview: line.slice(0, 200) })
      return
    }
    if (message === null || typeof message !== 'object') {
      this.#logger.warn('unrecognized incoming message', { preview: line.slice(0, 200) })
      return
    }
    if ('id' in message && 'method' in message) void this.#dispatchServerRequest(message)
    else if ('id' in message && 'result' in message) this.#dispatchResponse(message.id, message.result, null)
    else if ('id' in message && 'error' in message) this.#dispatchResponse(message.id, null, message.error)
    else if ('method' in message) void this.#dispatchNotification(message.method, message.params)
    else this.#logger.warn('unrecognized incoming message', { preview: line.slice(0, 200) })
  }

  #handleStderrLine(line) {
    this.#logger[classifyStderrLine(line)]('stderr', { line: normalizeStderrLine(line) })
  }

  // Our own close() has already set #closed; any other end of the stream is a failure the owner must hear about.
  #handleTransportClose(reason) {
    this.#logger.info('transport closed', { reason, wasExternalClose: this.#closed })
    if (this.#closed) return
    this.#handleTransportFailure(new Error(`codex app-server transport closed: ${reason}`))
  }

  #dispatchResponse(id, result, error) {
    const pending = this.#pending.get(id)
    if (!pending) {
      this.#logger.warn('response for unknown id', { id })
      return
    }
    this.#pending.delete(id)
    clearTimeout(pending.timeoutId)
    if (error) {
      pending.reject(Object.assign(new Error(`codex app-server ${pending.method} error ${error.code}: ${error.message}`), { code: error.code, data: error.data }))
      return
    }
    try { pending.onResult?.(result) } catch (handlerError) {
      pending.reject(handlerError)
      return
    }
    pending.resolve(result)
  }

  async #dispatchNotification(method, params) {
    const handler = this.#notificationHandlers.get(method)
    if (!handler) {
      this.#logger.debug('unhandled notification', { method })
      return
    }
    try {
      await handler(params)
    } catch (error) {
      this.#logger.error('notification handler threw', { method, message: error.message })
    }
  }

  async #dispatchServerRequest(message) {
    const handler = this.#requestHandlers.get(message.method)
    if (!handler) {
      // The server waits for an answer to every request it sends.
      this.#sendResponse({ id: message.id, error: { code: JSONRPC_ERROR_CODE.METHOD_NOT_FOUND, message: `no handler registered for ${message.method}` } })
      return
    }
    try {
      const result = await handler(message.params, { id: message.id, method: message.method })
      this.#sendResponse({ id: message.id, result: result ?? {} })
    } catch (error) {
      this.#sendResponse({ id: message.id, error: { code: typeof error.code === 'number' ? error.code : JSONRPC_ERROR_CODE.INTERNAL_ERROR, message: error.message, data: error.data } })
    }
  }

  #sendResponse(payload) {
    if (this.#closed || !this.#transport) return
    this.#transport.writeLine(JSON.stringify(payload)).catch(error => {
      this.#logger.warn('write response failed', { id: payload.id, message: error.message })
    })
  }

  #handleTransportFailure(error) {
    if (this.#onTransportError) {
      try { this.#onTransportError(error) } catch (handlerError) {
        this.#logger.error('onTransportError handler threw', { message: handlerError.message })
      }
    }
    void this.close({ reason: `transport failure: ${error.message}` })
  }
}
