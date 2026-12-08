import { createHash } from 'node:crypto'
import { Transform } from 'node:stream'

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
