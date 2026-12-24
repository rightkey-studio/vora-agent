// The client of one `pi --mode rpc` process: a JSON object per line, commands
// matched to responses by id, everything else an event of the session's.

import { silentLogger } from '../codex/app-server/client.js'

const STDERR_PREVIEW = 500
// A longer line closes the connection instead of stalling the event loop in JSON.parse.
const MAX_LINE_CHARACTERS = 64 * 1024 * 1024

export class PiClient {
  /**
   * @param {object} options
   * @param {() => import('../codex/app-server/client.js').Transport} options.createTransport
   * @param {(event: { type: string }) => void} options.onEvent
   * @param {(error: Error) => void} options.onExit - Pi went away without close(); called once.
   * @param {import('../codex/app-server/client.js').Logger} [options.logger]
   */
  constructor({ createTransport, onEvent, onExit, logger = silentLogger }) {
    Object.assign(this, { onEvent, onExit, logger })
    this.nextId = 1
    this.pending = new Map()
    this.ended = null
    this.stderr = ''
    this.transport = createTransport()
    this.transport.onStderr?.(line => {
      this.stderr = line.slice(0, STDERR_PREVIEW)
      logger.debug('pi stderr', { line: this.stderr })
    })
    this.transport.onClose(({ reason }) => this.exited(new Error([`Pi 已退出：${reason}`, this.stderr].filter(Boolean).join('; '))))
    this.transport.onLine(line => this.receive(line))
  }

  exited(error) {
    if (this.ended) return
    this.end(error)
    this.onExit(error)
  }

  end(error) {
    this.ended = error
    for (const pending of [...this.pending.values()]) pending.reject(error)
  }

  /**
   * @param {string} type
   * @param {object} [params]
   * @param {{ timeoutMs?: number }} [options] - without it the answer may take as long as Pi works.
   * @returns {Promise<any>} the response's `data`.
   */
  request(type, params = {}, { timeoutMs } = {}) {
    if (this.ended) return Promise.reject(this.ended)
    const id = String(this.nextId++)
    return new Promise((resolve, reject) => {
      const timer = timeoutMs ? setTimeout(() => settle(reject)(new Error(`Pi 没有回应 ${type}`)), timeoutMs) : null
      timer?.unref?.()
      const settle = done => value => {
        if (!this.pending.delete(id)) return
        clearTimeout(timer)
        done(value)
      }
      this.pending.set(id, { resolve: settle(resolve), reject: settle(reject) })
      this.write({ ...params, id, type }).catch(this.pending.get(id).reject)
    })
  }

  /** Answers a dialog of bridge.js, or of anything else that asks (`{ cancelled: true }`). */
  answer(id, answer) {
    if (this.ended) return
    this.write({ type: 'extension_ui_response', id, ...answer }).catch(error => this.logger.warn('pi answer not sent', { message: error.message }))
  }

  write(message) { return this.transport.writeLine(JSON.stringify(message)) }

  receive(line) {
    if (this.ended || !line.trim()) return
    if (line.length > MAX_LINE_CHARACTERS) {
      this.exited(new Error(`Pi 发来了 ${line.length} 个字符的一行`))
      void this.transport.close('line too long').catch(() => {})
      return
    }
    let message
    try {
      message = JSON.parse(line)
    } catch (error) {
      this.logger.warn('pi sent a line that is not JSON', { message: error.message })
      return
    }
    if (message?.type === 'response') {
      const pending = this.pending.get(message.id)
      if (message.success) pending?.resolve(message.data)
      else pending?.reject(new Error(message.error || `Pi 拒绝了 ${message.command}`))
      return
    }
    try {
      this.onEvent(message)
    } catch (error) {
      this.logger.error('pi event handler threw', { type: message?.type, message: error.message })
    }
  }

  /** Rejects what is pending, then ends Pi; resolves when its process has exited. */
  close() {
    if (!this.ended) this.end(new Error('Pi 会话已关闭'))
    return this.transport.close('closed')
  }
}
