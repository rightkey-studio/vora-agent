import { randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import {
  createIdentity, deadline, identifier, INVITATION_TTL_MS, LEASE_MS,
  MOBILE_SCOPE, origin, publicKey, requireValue, signMessage, thumbprint, verifyMessage,
} from './protocol.js'

export class MobileAuthority {
  constructor({ store, serviceOrigin, serviceKey, maxDevices = 4, now = Date.now, monotonic = () => performance.now() }) {
    requireValue(Number.isSafeInteger(maxDevices) && maxDevices >= 1 && maxDevices <= 16, 'INVALID_DEVICE_LIMIT')
    this.store = store; this.serviceOrigin = origin(serviceOrigin); this.serviceKey = publicKey(serviceKey)
    this.maxDevices = maxDevices; this.now = now; this.monotonic = monotonic
    this.sessions = new Map(); this.challenges = new Map(); this.closed = false
    this.identity = store.transaction(() => {
      const existing = store.get('identity')
      if (existing) {
        requireValue(existing.serviceOrigin === this.serviceOrigin && JSON.stringify(existing.serviceKey) === JSON.stringify(this.serviceKey), 'SERVICE_CHANGED')
        return existing
      }
      const value = { ...createIdentity(), serviceOrigin: this.serviceOrigin, serviceKey: this.serviceKey }
      store.set('identity', value); store.set('invitationEpoch', 0); return value
    })
  }
  get hostId() { return this.identity.id }
  sign(type, body) { return signMessage(this.identity, type, { ...body, hostId: this.hostId, serviceOrigin: this.serviceOrigin }) }
  ready() { requireValue(!this.closed, 'REMOTE_DISABLED') }
  write(action) {
    this.ready()
    try { return this.store.transaction(action) }
    catch (error) {
      if (String(error.code ?? '').startsWith('ERR_SQLITE') || !error.code) this.close()
      throw error
    }
  }
  revokeInside(grant, reason) {
    if (!grant || grant.state === 'revoked') return
    const version = grant.version + 1
    this.store.db.prepare("UPDATE grants SET state='revoked', version=? WHERE id=?").run(version, grant.id)
    const event = { hostId: this.hostId, grantId: grant.id, invitationId: grant.invitation_id, grantVersion: version, reason, revokedAt: this.now() }
    this.store.db.prepare('INSERT INTO revocations(id,version,data) VALUES(?,?,?)').run(grant.id, version, JSON.stringify(event))
    this.sessions.delete(grant.id); this.challenges.delete(grant.id)
  }
  cancelInside() {
    const pending = this.store.db.prepare("SELECT id FROM invitations WHERE state IN ('pending','authorized')").all()
    for (const row of pending) {
      const grant = this.store.db.prepare('SELECT id FROM grants WHERE invitation_id=?').get(row.id)
      if (grant) this.revokeInside(this.store.grant(grant.id), 'INVITATION_CANCELED')
      this.store.db.prepare("UPDATE invitations SET state='canceled' WHERE id=?").run(row.id)
    }
    const epoch = this.store.get('invitationEpoch') + 1
    this.store.set('invitationEpoch', epoch)
    return epoch
  }
  async createInvitation(pairing = null) {
    if (pairing) {
      identifier(pairing.pairSessionId); identifier(pairing.deviceNonce)
      requireValue(/^[A-Za-z0-9_-]{43}$/.test(pairing.expectedDeviceJkt), 'INVALID_PUBLIC_KEY')
      requireValue(typeof pairing.hostName === 'string' && pairing.hostName.length > 0 && pairing.hostName.length <= 64, 'INVALID_MESSAGE')
      requireValue(Number.isInteger(pairing.remainingMs) && pairing.remainingMs > 0 && pairing.remainingMs <= INVITATION_TTL_MS, 'INVITATION_EXPIRED')
    }
    const invitation = this.write(() => {
      const epoch = this.cancelInside()
      const count = this.store.db.prepare("SELECT count(*) AS count FROM grants WHERE state IN ('pending','active')").get().count
      requireValue(count < this.maxDevices, 'DEVICE_LIMIT')
      const value = { invitationId: randomUUID(), epoch, challenge: randomUUID(), expiresAt: this.now() + INVITATION_TTL_MS,
        hostPublicJwk: this.identity.publicJwk, scope: MOBILE_SCOPE,
        ...(pairing ? { pairSessionId: pairing.pairSessionId, expectedDeviceJkt: pairing.expectedDeviceJkt,
          deviceNonce: pairing.deviceNonce, hostName: pairing.hostName, expiresAt: this.now() + pairing.remainingMs } : {}) }
      this.store.db.prepare('INSERT INTO invitations VALUES(?,?,?,?,?)').run(value.invitationId, epoch, value.expiresAt, 'pending', JSON.stringify(value))
      return value
    })
    return { ...invitation, request: await this.sign('eva-invitation+jws', invitation) }
  }
  cancelInvitation() { return this.write(() => this.cancelInside()) }
  async authorizeClaim(claimProof, devicePublicJwk) {
    this.ready()
    const key = publicKey(devicePublicJwk)
    const jkt = await thumbprint(key)
    const claim = await verifyMessage(claimProof, key, 'eva-claim+jws')
    requireValue(claim.hostId === this.hostId && claim.serviceOrigin === this.serviceOrigin, 'WRONG_TARGET')
    identifier(claim.invitationId)
    const grantId = randomUUID()
    const result = this.write(() => {
      const invitation = this.store.invitation(claim.invitationId)
      requireValue(invitation && ['pending','authorized','completed'].includes(invitation.state), 'INVITATION_CANCELED')
      requireValue(claim.epoch === invitation.epoch && claim.challenge === invitation.data.challenge, 'GRANT_MISMATCH')
      if (invitation.data.pairSessionId) requireValue(invitation.data.expectedDeviceJkt === jkt && claim.expectedDeviceJkt === jkt && claim.pairSessionId === invitation.data.pairSessionId, 'WRONG_TARGET')
      else requireValue(claim.pairSessionId === undefined && claim.expectedDeviceJkt === undefined, 'WRONG_TARGET')
      const previous = this.store.db.prepare('SELECT id FROM grants WHERE invitation_id=?').get(invitation.id)
      if (previous) {
        const grant = this.store.grant(previous.id)
        requireValue(grant.device_jkt === jkt, 'INVITATION_CLAIMED')
        requireValue(grant.state !== 'revoked', 'DEVICE_REVOKED')
        return grant.data
      }
      requireValue(invitation.epoch === this.store.get('invitationEpoch'), 'INVITATION_CANCELED')
      requireValue(invitation.expires_at > this.now(), 'INVITATION_EXPIRED')
      requireValue(this.store.db.prepare("SELECT count(*) AS count FROM grants WHERE state IN ('pending','active')").get().count < this.maxDevices, 'DEVICE_LIMIT')
      const createdAt = this.now()
      const data = { invitationId: invitation.id, epoch: invitation.epoch, grantId, grantVersion: 1, deviceJkt: jkt,
        devicePublicJwk: key, scope: MOBILE_SCOPE, createdAt, activationDeadline: createdAt + 86400000,
        ...(invitation.data.pairSessionId ? { deviceType: 'ai-passport', pairSessionId: invitation.data.pairSessionId } : {}) }
      this.store.db.prepare('INSERT INTO grants VALUES(?,?,?,?,?,?)').run(grantId, invitation.id, 'pending', 1, jkt, JSON.stringify(data))
      this.store.db.prepare("UPDATE invitations SET state='authorized' WHERE id=?").run(invitation.id)
      return data
    })
    return this.sign('eva-grant+jws', result)
  }
  async activate(completion) {
    const value = await verifyMessage(completion, this.serviceKey, 'eva-completed+jws')
    requireValue(value.hostId === this.hostId && value.serviceOrigin === this.serviceOrigin, 'WRONG_TARGET')
    this.write(() => {
      const grant = this.store.grant(identifier(value.grantId))
      requireValue(grant && grant.state !== 'revoked', 'DEVICE_REVOKED')
      requireValue(value.deviceJkt === grant.device_jkt && value.invitationId === grant.invitation_id && value.grantVersion === grant.version, 'GRANT_MISMATCH')
      if (grant.state === 'active') return
      const invitation = this.store.invitation(grant.invitation_id)
      requireValue(invitation.state === 'authorized' && invitation.epoch === this.store.get('invitationEpoch'), 'INVITATION_CANCELED')
      requireValue(grant.data.activationDeadline > this.now(), 'INVITATION_EXPIRED')
      this.store.db.prepare("UPDATE grants SET state='active' WHERE id=?").run(grant.id)
      this.store.db.prepare("UPDATE invitations SET state='completed' WHERE id=?").run(invitation.id)
    })
    return this.sign('eva-active+jws', { grantId: value.grantId, grantVersion: value.grantVersion, deviceJkt: value.deviceJkt })
  }
  async revoke(grantId) {
    this.write(() => {
      const grant = this.store.grant(identifier(grantId))
      requireValue(grant, 'UNKNOWN_DEVICE'); this.revokeInside(grant, 'DEVICE_REVOKED')
    })
    return this.pendingRevocations()
  }
  async pendingRevocations() {
    return Promise.all(this.store.db.prepare('SELECT data FROM revocations WHERE synced=0 ORDER BY id').all().map(row => this.sign('eva-revoke+jws', JSON.parse(row.data))))
  }
  async acknowledgeRevocation(receipt) {
    const value = await verifyMessage(receipt, this.serviceKey, 'eva-revoked+jws')
    requireValue(value.hostId === this.hostId && value.serviceOrigin === this.serviceOrigin, 'WRONG_TARGET')
    this.write(() => this.store.db.prepare('UPDATE revocations SET synced=1 WHERE id=? AND version=?').run(identifier(value.grantId), value.grantVersion))
  }
  async importRevocations(receipt) {
    const value = await verifyMessage(receipt, this.serviceKey, 'eva-revocations+jws')
    requireValue(value.hostId === this.hostId && value.serviceOrigin === this.serviceOrigin && Array.isArray(value.grants), 'WRONG_TARGET')
    this.write(() => {
      for (const row of value.grants) {
        const grant = this.store.grant(identifier(row.grantId))
        requireValue(Number.isSafeInteger(row.grantVersion) && row.grantVersion >= 2, 'GRANT_MISMATCH')
        if (grant && grant.state !== 'revoked') this.revokeInside(grant, 'DEVICE_REVOKED')
      }
    })
  }
  connectionChallenge(grantId, deviceNonce) {
    this.ready()
    const grant = this.store.grant(identifier(grantId))
    requireValue(grant?.state === 'active', 'DEVICE_REVOKED')
    if (deviceNonce !== undefined) identifier(deviceNonce)
    const value = { ...(deviceNonce ? { deviceNonce } : {}), grantId, grantVersion: grant.version, nonce: randomUUID(), startedAt: this.now(), tick: this.monotonic() }
    this.challenges.set(grantId, value)
    return { hostId: this.hostId, serviceOrigin: this.serviceOrigin, grantId, grantVersion: grant.version, nonce: value.nonce, ...(deviceNonce ? { deviceNonce } : {}) }
  }
  async connect(grantId, deviceProof, qualification) {
    const challenge = this.challenges.get(grantId)
    requireValue(challenge, 'CHALLENGE_REQUIRED')
    const grant = this.store.grant(grantId)
    requireValue(grant?.state === 'active', 'DEVICE_REVOKED')
    const proof = await verifyMessage(deviceProof, grant.data.devicePublicJwk, 'eva-connect+jws')
    const lease = await verifyMessage(qualification, this.serviceKey, 'eva-lease+jws')
    for (const value of [proof, lease]) {
      requireValue(value.hostId === this.hostId && value.serviceOrigin === this.serviceOrigin && value.grantId === grantId && value.grantVersion === grant.version && value.nonce === challenge.nonce, 'GRANT_MISMATCH')
    }
    requireValue(lease.deviceJkt === grant.device_jkt && (!challenge.deviceNonce || (proof.deviceNonce === challenge.deviceNonce && lease.deviceNonce === challenge.deviceNonce)), 'GRANT_MISMATCH')
    const duration = lease.expiresAt - lease.issuedAt
    requireValue(Number.isSafeInteger(lease.issuedAt) && Number.isSafeInteger(lease.expiresAt) && duration > 0 && duration <= LEASE_MS, 'EXPIRED_MESSAGE')
    // The fresh Host nonce anchors elapsed time; wall clocks can differ between machines.
    const end = challenge.startedAt + duration
    requireValue(this.challenges.get(grantId) === challenge && end > this.now() && this.monotonic() < challenge.tick + duration, 'EXPIRED_MESSAGE')
    const epoch = this.write(() => {
      requireValue(this.store.grant(grantId).state === 'active', 'DEVICE_REVOKED')
      const key = `connection:${grantId}`; const next = (this.store.get(key) ?? 0) + 1
      this.store.set(key, next); return next
    })
    this.challenges.delete(grantId)
    this.sessions.set(grantId, { epoch, sequence: 0, expiresAt: end, deadline: challenge.tick + duration,
      qualification, leaseExpiresAt: lease.expiresAt })
    return this.sign('eva-connected+jws', { grantId, grantVersion: grant.version, nonce: challenge.nonce, connectionEpoch: epoch, expiresAt: end, ...(challenge.deviceNonce ? { deviceNonce: challenge.deviceNonce } : {}) })
  }
  assertSession(grantId, epoch) {
    this.ready()
    const grant = this.store.grant(grantId); const session = this.sessions.get(grantId)
    requireValue(grant?.state === 'active', 'DEVICE_REVOKED')
    requireValue(session && session.epoch === epoch && this.store.get(`connection:${grantId}`) === epoch, 'CONNECTION_REPLACED')
    requireValue(session.expiresAt > this.now() && session.deadline > this.monotonic(), 'LEASE_EXPIRED')
    return { grant, session }
  }
  async authenticateCommand(token, grantId) {
    const grant = this.store.grant(identifier(grantId))
    requireValue(grant?.state === 'active', 'DEVICE_REVOKED')
    const value = await verifyMessage(token, grant.data.devicePublicJwk, 'eva-command+jws')
    requireValue(value.hostId === this.hostId && value.serviceOrigin === this.serviceOrigin && value.grantId === grantId && value.grantVersion === grant.version, 'WRONG_TARGET')
    const { session } = this.assertSession(grantId, value.connectionEpoch)
    deadline(value.expiresAt, this.now(), LEASE_MS)
    requireValue(Number.isSafeInteger(value.sequence) && value.sequence > session.sequence, 'REPLAYED_MESSAGE')
    identifier(value.requestId)
    requireValue(typeof value.operation === 'string' && value.operation.length < 80 && typeof value.mainGeneration === 'string', 'INVALID_MESSAGE')
    session.sequence = value.sequence
    return { value, context: Object.freeze({ hostId: this.hostId, grantId, grantVersion: grant.version, deviceJkt: grant.device_jkt, connectionEpoch: session.epoch }) }
  }
  sweep() {
    if (this.closed) return
    this.write(() => {
      for (const row of this.store.db.prepare("SELECT id FROM grants WHERE state='pending'").all()) {
        const grant = this.store.grant(row.id)
        if (grant.data.activationDeadline <= this.now()) this.revokeInside(grant, 'INVITATION_EXPIRED')
      }
    })
    for (const [id, session] of this.sessions) {
      try { this.assertSession(id, session.epoch) } catch { this.sessions.delete(id) }
    }
  }
  status() {
    return { hostId: this.hostId, enabled: !this.closed, devices: this.store.db.prepare('SELECT id,state,version FROM grants').all(), pendingRevocations: this.store.db.prepare('SELECT count(*) AS count FROM revocations WHERE synced=0').get().count }
  }
  close() { this.closed = true; this.sessions.clear(); this.challenges.clear() }
}
