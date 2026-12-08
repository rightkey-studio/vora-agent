import { createCipheriv, createDecipheriv, createECDH, createHash, hkdfSync, randomBytes } from 'node:crypto'
import WebSocket from 'ws'
import { publicKey, requireValue, thumbprint } from './protocol.js'

export const MEDIA_BYTES = 4096
export function ephemeral() {
  const key = createECDH('prime256v1'); key.generateKeys()
  const raw = key.getPublicKey(undefined, 'uncompressed')
  return { key, publicJwk: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } }
}
export async function mediaKeys(key, peer, context) {
  publicKey(peer)
  const transcript = JSON.stringify(['passport-media/1', context.hostId, context.grantId, context.grantVersion,
    context.voiceSessionId, context.mediaGeneration, context.mainGeneration, context.deviceNonce, context.hostNonce,
    await thumbprint(context.deviceEphemeralJwk), await thumbprint(context.hostEphemeralJwk), 'pcm16le', 16000, 1])
  const secret = key.computeSecret(Buffer.concat([Buffer.from([4]), Buffer.from(peer.x, 'base64url'), Buffer.from(peer.y, 'base64url')]))
  const salt = createHash('sha256').update(transcript).digest()
  const bytes = Buffer.from(hkdfSync('sha256', secret, salt, Buffer.from('passport-media/1'), 72))
  secret.fill(0)
  return { device: { key: bytes.subarray(0, 32), prefix: bytes.subarray(64, 68) }, host: { key: bytes.subarray(32, 64), prefix: bytes.subarray(68, 72) } }
}
export class MediaCipher {
  constructor({ key, prefix }, generation) { this.key = key; this.prefix = prefix; this.generation = generation; this.sent = 0n; this.received = 0n }
  nonce(sequence) { const value = Buffer.alloc(12); this.prefix.copy(value); value.writeBigUInt64BE(sequence, 4); return value }
  encode({ kind, stream = 0, offset = 0, flags = 0, data }) {
    data = Buffer.from(data)
    requireValue(data.length <= MEDIA_BYTES - 48 && [1, 2, 3].includes(kind) && this.sent < 0xffffffffffffffffn, 'INVALID_AUDIO_FRAME')
    const header = Buffer.alloc(32), sequence = ++this.sent
    header.writeUInt16BE(0x4550); header[2] = 1; header[3] = kind; header.writeUInt32BE(this.generation, 4)
    header.writeBigUInt64BE(sequence, 8); header.writeUInt32BE(stream, 16); header.writeUInt32BE(offset, 20)
    header.writeUInt16BE(data.length, 24); header.writeUInt16BE(flags, 26)
    const cipher = createCipheriv('aes-256-gcm', this.key, this.nonce(sequence)); cipher.setAAD(header)
    return Buffer.concat([header, cipher.update(data), cipher.final(), cipher.getAuthTag()])
  }
  decode(bytes) {
    bytes = Buffer.from(bytes)
    requireValue(bytes.length >= 48 && bytes.length <= MEDIA_BYTES, 'INVALID_AUDIO_FRAME')
    const header = bytes.subarray(0, 32), sequence = header.readBigUInt64BE(8), size = header.readUInt16BE(24)
    requireValue(header.readUInt16BE(0) === 0x4550 && header[2] === 1 && [1, 2, 3].includes(header[3]) &&
      header.readUInt32BE(4) === this.generation && header.readUInt32BE(28) === 0 && size + 48 === bytes.length && sequence === this.received + 1n, 'INVALID_AUDIO_FRAME')
    const cipher = createDecipheriv('aes-256-gcm', this.key, this.nonce(sequence)); cipher.setAAD(header); cipher.setAuthTag(bytes.subarray(-16))
    const data = Buffer.concat([cipher.update(bytes.subarray(32, -16)), cipher.final()])
    this.received = sequence
    return { kind: header[3], stream: header.readUInt32BE(16), offset: header.readUInt32BE(20), flags: header.readUInt16BE(26), sequence, data }
  }
  close() { this.key.fill(0); this.prefix.fill(0) }
}

export class PassportMedia {
  constructor({ context, keys, client, authority, valid, onFrame, onClose, Socket = WebSocket }) {
    Object.assign(this, { context, client, authority, valid, onFrame, onClose, Socket })
    this.tx = new MediaCipher(keys.host, context.mediaGeneration); this.rx = new MediaCipher(keys.device, context.mediaGeneration)
    this.closed = false; this.lastSeen = performance.now(); this.confirmedUntil = 0
  }
  async open() {
    const proof = await this.client.proof('audio', { role: 'host', ...this.admission() })
    requireValue(!this.closed && this.valid(), 'DEVICE_REVOKED')
    const ws = this.socket = new this.Socket(this.client.serviceOrigin.replace('https:', 'wss:') + '/v1/audio', { maxPayload: 8192, perMessageDeflate: false })
    this.ready = new Promise((resolve, reject) => { this.resolve = resolve; this.reject = reject })
    this.ready.catch(() => {})
    ws.on('open', () => ws.send(JSON.stringify({ proof, publicJwk: this.authority.identity.publicJwk })))
    ws.on('message', (bytes, binary) => {
      try {
        requireValue(this.valid(), 'DEVICE_REVOKED')
        if (binary) { requireValue(this.confirmedUntil > this.authority.monotonic(), 'LEASE_EXPIRED'); this.onFrame(this.rx.decode(bytes)); return }
        const message = JSON.parse(bytes.toString())
        if (message.type === 'ready' || message.type === 'renewed') {
          requireValue(Number.isSafeInteger(message.expiresAt) && message.expiresAt === this.leaseExpiry && this.leaseDeadline > this.authority.monotonic(), 'LEASE_EXPIRED')
          this.confirmedUntil = this.leaseDeadline; this.renewing = false; this.resolve()
        } else requireValue(message.type === 'heartbeat' || message.type === 'peer-ready', 'MEDIA_CLOSED')
        this.lastSeen = performance.now()
      } catch (error) { this.close(error) }
    })
    ws.on('error', error => this.close(error)); ws.on('close', () => this.close(new Error('MEDIA_CLOSED')))
    this.started = performance.now()
    this.timer = setInterval(() => {
      try {
        requireValue(this.valid() && performance.now() - this.lastSeen < 15000, 'DEVICE_REVOKED')
        if (!this.confirmedUntil) { requireValue(performance.now() - this.started < 10000, 'MEDIA_TIMEOUT'); return }
        requireValue(this.confirmedUntil > this.authority.monotonic(), 'LEASE_EXPIRED')
        const current = this.authority.sessions.get(this.context.grantId)
        if (current.qualification !== this.qualification && !this.renewing) {
          this.renewing = true; this.admission()
          ws.send(JSON.stringify({ type: 'media/renew', lease: this.qualification }))
        }
        if (performance.now() - (this.heartbeatAt ?? 0) >= 5000) { this.heartbeatAt = performance.now(); ws.send(JSON.stringify({ type: 'heartbeat' })) }
      } catch (error) { this.close(error) }
    }, 250)
    this.timer.unref?.()
    await this.ready
    return this
  }
  admission() {
    const session = this.authority.sessions.get(this.context.grantId)
    this.authority.assertSession(this.context.grantId, session?.epoch)
    this.qualification = session.qualification; this.leaseExpiry = session.leaseExpiresAt; this.leaseDeadline = session.deadline
    return { ...this.context, lease: this.qualification }
  }
  send(frame) {
    requireValue(!this.closed && this.valid() && this.confirmedUntil > this.authority.monotonic() && this.socket?.readyState === WebSocket.OPEN, 'MEDIA_CLOSED')
    requireValue(this.socket.bufferedAmount <= 16000, 'AUDIO_BACKPRESSURE')
    this.socket.send(this.tx.encode(frame))
  }
  close(error = new Error('MEDIA_CLOSED')) {
    if (this.closed) return
    this.closed = true; clearInterval(this.timer); this.reject?.(error); this.socket?.terminate()
    this.tx.close(); this.rx.close(); this.onClose?.(error)
  }
}
