import { randomUUID } from 'node:crypto'
import { hostname } from 'node:os'
import { pairingCheck, requireValue, thumbprint, verifyMessage } from './protocol.js'

// One owner serializes network work. Local cancellation remains immediate during a slow request.
export class MobilePairingController {
  constructor({ authority, client }) {
    this.authority = authority
    this.client = client
    this.tail = Promise.resolve()
    this.closed = false
    this.revision = 0
  }

  serial(operation) {
    const result = this.tail.then(() => {
      requireValue(!this.closed, 'REMOTE_DISABLED')
      this.authority.ready()
      return operation()
    })
    this.tail = result.catch(() => {})
    return result
  }

  async register() {
    const a = this.authority
    const receipt = await this.client.call('register', { hostId: a.hostId })
    const registered = await verifyMessage(receipt, a.serviceKey, 'eva-registered+jws')
    requireValue(registered.hostId === a.hostId && registered.serviceOrigin === a.serviceOrigin && registered.hostJkt === await thumbprint(a.identity.publicJwk), 'WRONG_TARGET')
    if (!Number.isSafeInteger(registered.invitationEpoch) || registered.invitationEpoch > a.store.get('invitationEpoch')) {
      a.close()
      requireValue(false, 'HOST_STATE_ROLLBACK')
    }
  }

  async flushRevocations() {
    const a = this.authority
    for (const revocation of await a.pendingRevocations()) {
      const receipt = await this.client.call('revoke', { hostId: a.hostId, revocation })
      await a.acknowledgeRevocation(receipt)
    }
  }

  async syncCancellation() {
    const a = this.authority
    await this.client.call('cancel', { hostId: a.hostId, epoch: a.store.get('invitationEpoch') })
  }

  issue() {
    const revision = ++this.revision
    return this.serial(async () => {
      const a = this.authority
      await this.register()
      await this.flushRevocations()
      requireValue(revision === this.revision, 'INVITATION_CANCELED')
      const invitation = await a.createInvitation()
      try {
        await this.flushRevocations()
        requireValue(revision === this.revision, 'INVITATION_CANCELED')
        const result = await this.client.call('invite', { hostId: a.hostId, invitation: invitation.request })
        const current = a.store.invitation(invitation.invitationId)
        requireValue(!this.closed && revision === this.revision && current?.state === 'pending' && current.epoch === a.store.get('invitationEpoch'), 'INVITATION_CANCELED')
        const url = new URL(result.url)
        const fragment = new URLSearchParams(url.hash.slice(1))
        requireValue(url.origin === a.serviceOrigin && url.pathname === '/pair' && !url.search && !url.username && !url.password &&
          fragment.get('invite') === invitation.invitationId && /^[A-Za-z0-9_-]{43}$/.test(fragment.get('secret') ?? '') &&
          [...fragment.keys()].length === 2 && result.expiresAt === invitation.expiresAt && result.expiresAt > a.now(), 'INVALID_SERVICE_RESPONSE')
        return { url: url.href, expiresAt: result.expiresAt, invitationId: invitation.invitationId }
      } catch (error) {
        if (!a.closed && a.store.get('invitationEpoch') === invitation.epoch) a.cancelInvitation()
        throw error
      }
    })
  }

  cancel() {
    this.revision += 1
    this.authority.cancelInvitation()
    return this.serial(async () => {
      await this.register()
      await this.flushRevocations()
      await this.syncCancellation()
    })
  }

  issueCode(code) {
    requireValue(typeof code === 'string', 'PAIRING_INVALID')
    code = code.toUpperCase().replace(/[- ]/g, '')
    requireValue(/^[0-9A-HJKMNP-TV-Z]{8}$/.test(code), 'PAIRING_INVALID')
    const revision = ++this.revision
    return this.serial(async () => {
      const a = this.authority
      await this.register(); await this.flushRevocations()
      const target = await this.client.call('pairlookup', { hostId: a.hostId, code })
      requireValue(target.expectedDeviceJkt === await thumbprint(target.devicePublicJwk), 'WRONG_TARGET')
      requireValue(revision === this.revision, 'INVITATION_CANCELED')
      const existing = a.store.db.prepare("SELECT id FROM invitations WHERE state='pending'").all()
        .map(row => a.store.invitation(row.id)).find(row => row.data.pairSessionId === target.pairSessionId && row.expires_at > a.now())
      const invitation = existing
        ? { ...existing.data, request: await a.sign('eva-invitation+jws', existing.data) }
        : await a.createInvitation({ ...target, hostName: hostname().slice(0, 64) })
      try {
        const issued = await this.client.call('invite', { hostId: a.hostId, invitation: invitation.request })
        const url = new URL(issued.url), fields = new URLSearchParams(url.hash.slice(1))
        requireValue(url.origin === a.serviceOrigin && url.pathname === '/pair' && !url.search &&
          fields.get('invite') === invitation.invitationId && /^[A-Za-z0-9_-]{43}$/.test(fields.get('secret') ?? ''), 'INVALID_SERVICE_RESPONSE')
        requireValue(!this.closed && revision === this.revision, 'INVITATION_CANCELED')
        await this.client.call('pairlink', { hostId: a.hostId, pairSessionId: target.pairSessionId,
          requestId: invitation.invitationId, invitation: invitation.request, secret: fields.get('secret') })
        requireValue(!this.closed && revision === this.revision, 'INVITATION_CANCELED')
        return { invitationId: invitation.invitationId, expiresAt: invitation.expiresAt, hostName: invitation.hostName,
          check: await pairingCheck(invitation), pairSessionId: target.pairSessionId }
      } catch (error) {
        // Keep this bound invitation for a retry after a lost HTTP response.
        // Explicit cancellation advances the epoch and revokes any late grant.
        if (this.closed || revision !== this.revision) {
          if (!a.closed && a.store.get('invitationEpoch') === invitation.epoch) a.cancelInvitation()
          await this.client.call('paircancel', { pairSessionId: target.pairSessionId, requestId: randomUUID() }).catch(() => {})
        }
        throw error
      }
    })
  }

  revoke(grantId) {
    // Persist before the first await, even when the service is offline.
    return this.authority.revoke(grantId).then(() => this.serial(async () => {
      await this.register()
      await this.flushRevocations()
    }))
  }

  sync() {
    return this.serial(async () => {
      const a = this.authority
      a.sweep()
      await this.register()
      await a.importRevocations(await this.client.call('revoked', { hostId: a.hostId }))
      await this.flushRevocations()
      await this.syncCancellation()
      const pending = await this.client.call('pending', { hostId: a.hostId })
      requireValue(Array.isArray(pending) && pending.length <= a.maxDevices, 'INVALID_SERVICE_RESPONSE')
      for (const claim of pending) await a.authorizeClaim(claim.claim, claim.devicePublicJwk)
      // A cloud commit can precede a lost response; recover from the local pending grant too.
      const rows = a.store.db.prepare("SELECT id FROM grants WHERE state='pending'").all()
      for (const row of rows) {
        const grant = a.store.grant(row.id)
        if (grant?.state !== 'pending') continue
        const proof = await a.sign('eva-grant+jws', grant.data)
        const receipt = await this.client.call('complete', { hostId: a.hostId, grant: proof })
        await a.activate(receipt)
      }
      return a.status()
    })
  }

  close() {
    this.closed = true
    this.revision += 1
    this.client.close()
    this.authority.close()
  }
}
