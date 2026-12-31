import { createHash } from 'node:crypto'
import { Agent as HttpsAgent, request as httpsRequest } from 'node:https'
import { Readable, Transform } from 'node:stream'

/**
 * Direct `node:https` media fetcher backed by a bounded keep-alive pool.
 * Uses only Node built-ins (no `undici` dependency) and avoids KB-282 backpressure crashes.
 * Compatible with fake-IP proxies (`198.18.0.0/15`) because callers restrict URLs to allowlisted HTTPS CDN domains.
 * @param {{ maxSockets?: number }} [options]
 * @returns {{ fetch: (url: string, init?: { method?: string, headers?: Record<string, string>, signal?: AbortSignal }) => Promise<{ status: number, headers: Headers, body: ReadableStream | null }>, destroy: () => void }}
 */
export function createHttpsMediaFetch({ maxSockets = 8 } = {}) {
  const agent = new HttpsAgent({ keepAlive: true, maxSockets })
  function fetch(url, { method = 'GET', headers = {}, signal } = {}) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason ?? new Error('aborted'))
        return
      }
      const req = httpsRequest(url, { method, agent, headers, signal }, res => {
        const responseHeaders = new Headers()
        for (const [key, value] of Object.entries(res.headers)) {
          if (value === undefined) continue
          if (Array.isArray(value)) {
            for (const item of value) responseHeaders.append(key, item)
          } else {
            responseHeaders.set(key, value)
          }
        }
        const status = res.statusCode ?? 502
        if (method === 'HEAD') {
          res.resume()
          resolve({ status, headers: responseHeaders, body: null })
          return
        }
        resolve({ status, headers: responseHeaders, body: Readable.toWeb(res) })
      })
      req.once('error', reject)
      req.end()
    })
  }
  return { fetch, destroy: () => agent.destroy() }
}

export class MediaImageCache {
  constructor({ maxBytes = 64 * 1024 * 1024, maxImageBytes = 8 * 1024 * 1024, now = Date.now } = {}) {
    this.maxBytes = maxBytes
    this.maxImageBytes = maxImageBytes
    this.now = now
    this.entries = new Map()
    this.bytes = 0
  }

  delete(token) {
    const entry = this.entries.get(token)
    if (!entry) return
    this.bytes -= entry.body.length
    this.entries.delete(token)
  }

  get(token) {
    const entry = this.entries.get(token)
    if (!entry) return null
    if (entry.expires <= this.now()) { this.delete(token); return null }
    this.entries.delete(token)
    this.entries.set(token, entry)
    return entry
  }

  collect() {
    const chunks = []
    let size = 0
    const stream = new Transform({ transform: (chunk, _encoding, done) => {
      size += chunk.length
      if (size <= this.maxImageBytes) chunks.push(Buffer.from(chunk))
      else chunks.length = 0
      done(null, chunk)
    } })
    return { stream, body: () => size <= this.maxImageBytes ? Buffer.concat(chunks) : null }
  }

  put(token, ticket, headers, body) {
    if (!body?.length || body.length > Math.min(this.maxImageBytes, this.maxBytes) || ticket.expires <= this.now()) return
    this.delete(token)
    for (const [key, entry] of this.entries) if (entry.expires <= this.now()) this.delete(key)
    while (this.bytes + body.length > this.maxBytes) this.delete(this.entries.keys().next().value)
    const etag = '"' + createHash('sha256').update(body).digest('hex') + '"'
    const cachedHeaders = { ...headers }
    delete cachedHeaders['content-length']
    this.entries.set(token, { platform: ticket.platform, expires: ticket.expires, body,
      headers: { ...cachedHeaders, 'Content-Length': body.length, ETag: etag } })
    this.bytes += body.length
  }

  clearPlatform(platform) {
    for (const [token, entry] of this.entries) if (entry.platform === platform) this.delete(token)
  }

  clear() { this.entries.clear(); this.bytes = 0 }
}
