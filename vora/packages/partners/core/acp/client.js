// JSON-RPC client of one Agent Client Protocol agent (protocol version 1) over
// newline-delimited JSON: requests are matched to responses by id, a request
// or notification from the agent goes to the one handler given for it. The
// client owns the transport it creates; it knows nothing of any one agent.

import { silentLogger } from '../codex/app-server/client.js'

export const ACP_PROTOCOL_VERSION = 1
export const AcpError = Object.freeze({ methodNotFound: -32601, internal: -32603, authRequired: -32000, notFound: -32002 })

// A longer line closes the connection instead of stalling the event loop in JSON.parse.
const MAX_LINE_BYTES = 64 * 1024 * 1024
const STDERR_PREVIEW = 500

export class AcpClient {
  /**
   * @param {object} options
   * @param {() => import('../codex/app-server/client.js').Transport} options.createTransport
   * @param {(method: string, params: any) => void} options.onNotification
   * @param {(method: string, params: any) => Promise<unknown>} options.onRequest - a throw answers with an error.
   * @param {(error: Error) => void} options.onExit - the agent went away without close(); called once.
   * @param {import('../codex/app-server/client.js').Logger} [options.logger]
   */
  constructor({ createTransport, onNotification, onRequest, onExit, logger = silentLogger }) {
    this.onNotification = onNotification
    this.onRequest = onRequest
    this.onExit = onExit
    this.logger = logger
    this.nextId = 1
    this.pending = new Map()
    this.ended = null
    this.stderr = ''
    this.transport = createTransport()
    this.transport.onStderr?.(line => {
      this.stderr = line.slice(0, STDERR_PREVIEW)
      logger.debug('ACP agent stderr', { line: this.stderr })
    })
    this.transport.onClose(({ reason }) => this.exited(new Error([`ACP agent exited: ${reason}`, this.stderr].filter(Boolean).join('; '))))
    this.transport.onLine(line => this.receive(line))
  }

  exited(error) {
    if (this.ended) return
    this.end(error)
    this.onExit(error)
  }

  end(error) {
    this.ended = error
    for (const pending of this.pending.values()) pending.reject(error)
    this.pending.clear()
  }

  /**
   * @param {string} method
   * @param {object} params
   * @param {{ timeoutMs?: number }} [options] - without it the answer may take as long as the agent works.
   */
  request(method, params, { timeoutMs } = {}) {
    if (this.ended) return Promise.reject(this.ended)
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = timeoutMs ? setTimeout(() => settle(reject)(new Error(`ACP ${method} timed out after ${timeoutMs}ms`)), timeoutMs) : null
      timer?.unref?.()
      const settle = done => value => {
        if (!this.pending.delete(id)) return
        clearTimeout(timer)
        done(value)
      }
      const pending = { resolve: settle(resolve), reject: settle(reject), method }
      this.pending.set(id, pending)
      this.write({ id, method, params }).catch(pending.reject)
    })
  }

  notify(method, params) {
    if (this.ended) return
    this.write({ method, params }).catch(error => this.logger.warn('ACP notification not sent', { method, message: error.message }))
  }

  write(message) {
    return this.transport.writeLine(JSON.stringify({ jsonrpc: '2.0', ...message }))
  }

  receive(line) {
    if (this.ended || !line.trim()) return
    if (line.length > MAX_LINE_BYTES) {
      this.exited(new Error(`ACP agent sent a line of ${line.length} characters`))
      void this.transport.close('line too long').catch(() => {})
      return
    }
    let message
    try {
      message = JSON.parse(line)
    } catch (error) {
      // One bad line (a stray banner) does not end the session.
      this.logger.warn('ACP agent sent a line that is not JSON', { message: error.message })
      return
    }
    if (typeof message?.method === 'string') {
      if ('id' in message) void this.answer(message)
      else this.deliver(message)
      return
    }
    const pending = this.pending.get(message?.id)
    if (!pending) return
    if (message.error) pending.reject(Object.assign(new Error(message.error.message || `ACP ${pending.method} failed`), { rpcCode: message.error.code, data: message.error.data }))
    else pending.resolve(message.result)
  }

  deliver({ method, params }) {
    try {
      this.onNotification(method, params)
    } catch (error) {
      this.logger.error('ACP notification handler threw', { method, message: error.message })
    }
  }

  // The agent waits for an answer to every request it sends.
  async answer({ id, method, params }) {
    let reply
    try {
      reply = { id, result: await this.onRequest(method, params) ?? {} }
    } catch (error) {
      reply = { id, error: { code: error.rpcCode ?? AcpError.internal, message: error.message } }
    }
    if (this.ended) return
    this.write(reply).catch(error => this.logger.warn('ACP answer not sent', { method, message: error.message }))
  }

  /** Rejects what is pending, then ends the agent; resolves when its process has exited. */
  close() {
    if (!this.ended) this.end(new Error('ACP client closed'))
    return this.transport.close('closed')
  }
}

const CLIENT_INFO = Object.freeze({ name: 'vora', title: 'Vora', version: '1' })
const CLIENT_CAPABILITIES = Object.freeze({ fs: { readTextFile: false, writeTextFile: false }, terminal: false, elicitation: { form: {} } })

/**
 * Greets an agent just started; one that does not answer is ended.
 * @param {AcpClient} client
 * @param {{ timeoutMs: number, capabilities?: object }} options - `capabilities`: what this side can do beyond asking questions.
 */
export async function initializeAcp(client, { timeoutMs, capabilities = {} }) {
  try {
    return await client.request('initialize', { protocolVersion: ACP_PROTOCOL_VERSION, clientCapabilities: { ...CLIENT_CAPABILITIES, ...capabilities }, clientInfo: CLIENT_INFO }, { timeoutMs })
  } catch (error) {
    await client.close().catch(closeError => client.logger.warn('ACP agent did not exit', { message: closeError.message }))
    throw error
  }
}
