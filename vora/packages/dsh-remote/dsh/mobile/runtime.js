import { join } from 'node:path'
import { digest, origin, requireValue, PROTOCOL } from './protocol.js'
import { MobileStore } from './store.js'
import { MobileAuthority } from './authority.js'
import { RelayClient, readServiceResponse } from './relay-client.js'
import { MobilePairingController } from './pairing-controller.js'
import { HostConnection } from './host-connection.js'
import { trustedServiceKey } from './service-identity.js'
import { ephemeral, mediaKeys, PassportMedia } from './passport-media.js'
import { randomBytes, randomUUID } from 'node:crypto'
import { identifier, publicKey } from './protocol.js'

export class MobileRuntime {
  constructor({ serviceOrigin, directory, maxDevices = 4, fetcher = fetch, socketFactory, mediaSocket, dispatch }) {
    this.serviceOrigin = serviceOrigin ? origin(serviceOrigin) : ''
    this.directory = directory; this.maxDevices = maxDevices
    this.fetcher = fetcher; this.socketFactory = socketFactory; this.mediaSocket = mediaSocket
    this.dispatch = dispatch
    this.closed = false; this.error = ''; this.abort = new AbortController()
  }
  async initialize() {
    requireValue(!this.closed, 'REMOTE_DISABLED')
    requireValue(this.serviceOrigin, 'SERVICE_NOT_CONFIGURED')
    if (this.initializing) return this.initializing
    this.initializing = (async () => {
      const response = await this.fetcher(this.serviceOrigin + '/.well-known/eva-connect.json', {
        redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.any([this.abort.signal, AbortSignal.timeout(10000)]),
      })
      const metadata = await readServiceResponse(response)
      requireValue(metadata.protocol === PROTOCOL && metadata.serviceOrigin === this.serviceOrigin, 'WRONG_TARGET')
      requireValue(!this.closed, 'REMOTE_DISABLED')
      this.store = new MobileStore(join(this.directory, digest(this.serviceOrigin), 'identity.sqlite'))
      const saved = this.store.get('identity')
      const serviceKey = await trustedServiceKey(saved?.serviceKey, metadata, this.serviceOrigin)
      if (saved) this.store.set('identity', { ...saved, serviceKey })
      const authority = new MobileAuthority({ store: this.store, serviceOrigin: this.serviceOrigin, serviceKey: metadata.serviceKey, maxDevices: this.maxDevices })
      this.authority = authority
      const client = new RelayClient({ identity: authority.identity, serviceOrigin: this.serviceOrigin, serviceKey, fetcher: this.fetcher, onServiceKey: key => {
        authority.serviceKey = key; authority.identity.serviceKey = key; this.store.set('identity', authority.identity)
      } })
      this.controller = new MobilePairingController({ authority, client })
      this.connection = new HostConnection({ authority, client, socketFactory: this.socketFactory, dispatch: async (command, context, valid) => {
        const media = ['companion/connect', 'companion/renew'].includes(command.operation)
          ? await client.call('media', { hostId: authority.hostId, grantId: context.grantId }) : undefined
        requireValue(valid(), 'DEVICE_REVOKED')
        const passport = {
          open: async ({ binding, onFrame, onClose }) => {
            requireValue(valid(), 'DEVICE_REVOKED')
            const payload = command.payload
            publicKey(payload.deviceEphemeralJwk); identifier(payload.deviceNonce)
            const pair = ephemeral()
            const negotiated = { serviceOrigin: this.serviceOrigin, hostId: context.hostId, grantId: context.grantId, grantVersion: context.grantVersion,
              voiceSessionId: randomUUID(), mediaGeneration: randomBytes(4).readUInt32BE() || 1, mainGeneration: binding.generation,
              deviceNonce: payload.deviceNonce, hostNonce: randomUUID(), deviceEphemeralJwk: payload.deviceEphemeralJwk, hostEphemeralJwk: pair.publicJwk }
            const keys = await mediaKeys(pair.key, payload.deviceEphemeralJwk, negotiated)
            const transport = new PassportMedia({ context: negotiated, keys, client, authority, valid, onFrame, onClose, ...(this.mediaSocket ? { Socket: this.mediaSocket } : {}) })
            await transport.open()
            return { transport, negotiated }
          },
        }
        return this.dispatch(command, { ...context, media, passport }, valid)
      } })
      await this.controller.sync()
      if (!this.closed) this.connection.start()
    })().catch(async error => {
      this.error = error.code ?? 'SERVICE_UNAVAILABLE'
      this.connection?.stop(); this.controller?.close()
      if (this.controller) await this.controller.tail
      this.store?.close(); this.store = null; this.authority = null; this.controller = null
      this.initializing = null
      throw error
    })
    return this.initializing
  }
  snapshot() {
    const a = this.authority
    return {
      configured: !!this.serviceOrigin, state: this.closed ? 'disabled' : this.connection?.state ?? 'offline', error: this.error,
      hostId: a?.hostId ?? '', serviceOrigin: this.serviceOrigin,
      invitation: a?.store.db.prepare('SELECT id,state FROM invitations ORDER BY epoch DESC LIMIT 1').get() ?? null,
      pendingRevocations: a?.status().pendingRevocations ?? 0,
      devices: (a?.status().devices ?? []).filter(d => d.state !== 'pending').map(d => {
        let online = false
        const session = a.sessions.get(d.id)
        if (session) try { a.assertSession(d.id, session.epoch); online = true } catch {}
        return { id: d.id, state: d.state, online, deviceType: a.store.grant(d.id)?.data.deviceType ?? 'phone' }
      }),
    }
  }
  async tick() {
    if (this.closed || this.syncing || !this.serviceOrigin) return
    this.syncing = true
    try {
      await this.initialize()
      await this.controller.sync()
      this.error = ''
    } catch (error) { this.error = error.code ?? 'SERVICE_UNAVAILABLE' }
    finally { this.syncing = false }
  }
  async handle(endpoint, payload = {}) {
    requireValue(payload && typeof payload === 'object' && !Array.isArray(payload) && JSON.stringify(payload).length < 4096)
    if (endpoint === 'status') return this.snapshot()
    await this.initialize()
    if (endpoint === 'invite') return this.controller.issue()
    if (endpoint === 'pair-code') return this.controller.issueCode(payload.code)
    if (endpoint === 'cancel') { await this.controller.cancel(); return this.snapshot() }
    if (endpoint === 'revoke') {
      try { await this.controller.revoke(payload.grantId) }
      catch (error) {
        if (this.authority.store.grant(payload.grantId)?.state !== 'revoked') throw error
        this.error = 'REVOCATION_PENDING'
      }
      return this.snapshot()
    }
    requireValue(false, 'UNKNOWN_OPERATION')
  }
  async close() {
    this.closed = true; this.abort.abort(); this.connection?.stop(); this.controller?.close()
    await this.initializing?.catch(() => {})
    await this.controller?.tail
    this.store?.close(); this.store = null; this.authority = null
  }
}
