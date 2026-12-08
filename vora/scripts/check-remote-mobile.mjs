import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import { HostConnection } from '../packages/dsh-remote/dsh/mobile/host-connection.js'
import { mkdtempSync, rmSync, symlinkSync, chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { MobileAuthority } from '../packages/dsh-remote/dsh/mobile/authority.js'
import { MobileStore } from '../packages/dsh-remote/dsh/mobile/store.js'
import { createIdentity, signMessage, thumbprint, verifyMessage, LEASE_MS } from '../packages/dsh-remote/dsh/mobile/protocol.js'

const serviceOrigin = 'https://connect.example.test'
test('heartbeats remain live during slow media dispatch, then detect a real silence', async t => {
  let tick = 0, heartbeat, terminated = 0, release
  t.mock.method(performance, 'now', () => tick)
  t.mock.method(globalThis, 'setInterval', callback => { heartbeat = callback; return { unref() {} } })
  const socket = new EventEmitter()
  Object.assign(socket, { readyState: 1, bufferedAmount: 0, send() {}, terminate() { terminated++ } })
  const authority = { serviceOrigin, identity: {}, sessions: new Map(), challenges: new Map(), sweep() {} }
  const connection = new HostConnection({ authority, client: { async proof() { return 'test' } }, socketFactory: () => socket })
  const pending = new Promise(resolve => { release = resolve })
  connection.handle = () => pending
  connection.stopped = false
  await connection.open()
  try {
    socket.emit('message', Buffer.from('{"type":"command"}'))
    await Promise.resolve()
    for (tick of [10000, 20000]) socket.emit('message', Buffer.from('{"type":"heartbeat"}'))
    tick = 25000; heartbeat(); assert.equal(terminated, 0)
    release(); await Promise.resolve()
    tick = 36000; heartbeat(); assert.equal(terminated, 1)
  } finally { release(); connection.stop(); socket.emit('close') }
})
function setup(store = new MobileStore(':memory:'), service = createIdentity()) {
  let now = 1800000000000, tick = 0
  const host = new MobileAuthority({ store, serviceOrigin, serviceKey: service.publicJwk, now: () => now, monotonic: () => tick })
  return { store, service, host, advance(ms) { now += ms; tick += ms }, setWall(value) { now = value }, now: () => now }
}
async function claimed(f, device = createIdentity()) {
  const invitation = await f.host.createInvitation()
  const claim = await signMessage(device, 'eva-claim+jws', { hostId: f.host.hostId, serviceOrigin, invitationId: invitation.invitationId, epoch: invitation.epoch, challenge: invitation.challenge })
  const receipt = await f.host.authorizeClaim(claim, device.publicJwk)
  const grant = await verifyMessage(receipt, f.host.identity.publicJwk, 'eva-grant+jws')
  const completion = await signMessage(f.service, 'eva-completed+jws', { ...grant, hostId: f.host.hostId, serviceOrigin })
  return { invitation, claim, receipt, grant, completion, device }
}
async function connected(f, g) {
  const challenge = f.host.connectionChallenge(g.grant.grantId)
  const proof = await signMessage(g.device, 'eva-connect+jws', challenge)
  const lease = await signMessage(f.service, 'eva-lease+jws', { ...challenge, deviceJkt: await thumbprint(g.device.publicJwk), issuedAt: f.now(), expiresAt: f.now() + LEASE_MS })
  const receipt = await f.host.connect(g.grant.grantId, proof, lease)
  return verifyMessage(receipt, f.host.identity.publicJwk, 'eva-connected+jws')
}
async function command(f, g, connection, fields = {}) {
  return signMessage(g.device, 'eva-command+jws', { serviceOrigin, hostId: f.host.hostId, grantId: g.grant.grantId, grantVersion: 1,
    connectionEpoch: connection.connectionEpoch, sequence: 1, expiresAt: f.now() + 10000,
    requestId: 'request_1234567890', operation: 'main.send', mainGeneration: 'main-1', payload: { text: 'test' }, ...fields })
}

test('device connection nonce binds both the device proof and the service lease', async () => {
  const f = setup(); const g = await claimed(f); await f.host.activate(g.completion)
  try {
    const challenge = f.host.connectionChallenge(g.grant.grantId, 'device_nonce_123456')
    const leaseBody = { ...challenge, deviceJkt:g.grant.deviceJkt, issuedAt:f.now(), expiresAt:f.now()+LEASE_MS }
    const proof = await signMessage(g.device, 'eva-connect+jws', challenge)
    const lease = await signMessage(f.service, 'eva-lease+jws', leaseBody)
    await assert.rejects(f.host.connect(g.grant.grantId, await signMessage(g.device,'eva-connect+jws',{...challenge,deviceNonce:'stale_nonce_123456'}),lease), /GRANT_MISMATCH/)
    await assert.rejects(f.host.connect(g.grant.grantId,proof,await signMessage(f.service,'eva-lease+jws',{...leaseBody,deviceNonce:'stale_nonce_123456'})), /GRANT_MISMATCH/)
    const connected = await verifyMessage(await f.host.connect(g.grant.grantId,proof,lease),f.host.identity.publicJwk,'eva-connected+jws')
    assert.equal(connected.deviceNonce,challenge.deviceNonce)
  } finally { f.store.close() }
})

test('a delayed handshake keeps its original lease deadline and reconnects with the same grant', async () => {
  const f = setup(); const g = await claimed(f); await f.host.activate(g.completion)
  try {
    const challenge = f.host.connectionChallenge(g.grant.grantId, 'device_nonce_123456')
    const proof = await signMessage(g.device, 'eva-connect+jws', challenge)
    const lease = await signMessage(f.service, 'eva-lease+jws', { ...challenge, deviceJkt: g.grant.deviceJkt, issuedAt: f.now(), expiresAt: f.now() + LEASE_MS })
    f.advance(22275)
    const receipt = await verifyMessage(await f.host.connect(g.grant.grantId, proof, lease), f.host.identity.publicJwk, 'eva-connected+jws')
    assert.equal(receipt.expiresAt - f.now(), 7725)
    await assert.rejects(f.host.connect(g.grant.grantId, proof, lease), /CHALLENGE_REQUIRED/)
    f.advance(7725)
    assert.throws(() => f.host.assertSession(g.grant.grantId, receipt.connectionEpoch), /LEASE_EXPIRED/)
    assert.equal(f.store.grant(g.grant.grantId).state, 'active')
    const next = await connected(f, g)
    assert.ok(next.connectionEpoch > receipt.connectionEpoch)
    assert.equal(f.host.status().devices.length, 1)
  } finally { f.store.close() }
})

test('pairing activates only after cloud completion; repeated same claimant restores the same grant', async () => {
  const f = setup(); const g = await claimed(f)
  assert.throws(() => f.host.connectionChallenge(g.grant.grantId), /DEVICE_REVOKED/)
  const again = await verifyMessage(await f.host.authorizeClaim(g.claim, g.device.publicJwk), f.host.identity.publicJwk, 'eva-grant+jws')
  assert.equal(again.grantId, g.grant.grantId)
  await f.host.activate(g.completion); await f.host.activate(g.completion)
  const c = await connected(f, g)
  assert.equal(c.connectionEpoch, 1)
  assert.equal(f.host.status().devices.length, 1)
  f.store.close()
})

test('concurrent phones cannot claim the same invitation', async () => {
  const f = setup(); const invitation = await f.host.createInvitation()
  const claims = await Promise.all([createIdentity(), createIdentity()].map(async device => {
    const proof = await signMessage(device, 'eva-claim+jws', { hostId: f.host.hostId, serviceOrigin, invitationId: invitation.invitationId, epoch: invitation.epoch, challenge: invitation.challenge })
    return { proof, device }
  }))
  const results = await Promise.allSettled(claims.map(x => f.host.authorizeClaim(x.proof, x.device.publicJwk)))
  assert.equal(results.filter(x => x.status === 'fulfilled').length, 1)
  assert.match(results.find(x => x.status === 'rejected').reason.message, /INVITATION_CLAIMED/)
  f.store.close()
})

test('cancel and refresh revoke pending grants; late completion cannot activate', async () => {
  for (const action of ['cancel','refresh']) {
    const f = setup(); const g = await claimed(f)
    if (action === 'cancel') f.host.cancelInvitation(); else await f.host.createInvitation()
    await assert.rejects(f.host.activate(g.completion), /DEVICE_REVOKED/)
    assert.equal((await f.host.pendingRevocations()).length, 1)
    f.store.close()
  }
})

test('a persisted grant survives a lost response, but a canceled grant survives restart as revoked', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'eva-authority-')), file = join(dir, 'host.sqlite')
  try {
    const f = setup(new MobileStore(file)); const g = await claimed(f); const hostId = f.host.hostId
    f.host.close(); f.store.close()
    const second = setup(new MobileStore(file), f.service)
    assert.equal(second.host.hostId, hostId)
    await second.host.activate(g.completion); await connected(second, g)
    await second.host.revoke(g.grant.grantId); second.store.close()
    const third = setup(new MobileStore(file), f.service)
    await assert.rejects(third.host.activate(g.completion), /DEVICE_REVOKED/)
    assert.equal((await third.host.pendingRevocations()).length, 1)
    assert.throws(() => third.host.connectionChallenge(g.grant.grantId), /DEVICE_REVOKED/)
    third.store.close()
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('command signature, target, sequence and connection epoch are checked independently', async () => {
  const f = setup(); const g = await claimed(f); await f.host.activate(g.completion)
  const first = await connected(f, g); const token = await command(f, g, first)
  assert.equal((await f.host.authenticateCommand(token, g.grant.grantId)).value.operation, 'main.send')
  await assert.rejects(f.host.authenticateCommand(token, g.grant.grantId), /REPLAYED_MESSAGE/)
  const changed = token.split('.'); changed[1] = Buffer.from(JSON.stringify({ operation: 'delete' })).toString('base64url')
  await assert.rejects(f.host.authenticateCommand(changed.join('.'), g.grant.grantId), /INVALID_SIGNATURE/)
  await assert.rejects(f.host.authenticateCommand(await command(f, g, first, { sequence: 2, hostId: 'another_host_123456' }), g.grant.grantId), /WRONG_TARGET/)
  const next = await connected(f, g)
  await assert.rejects(f.host.authenticateCommand(await command(f, g, first, { sequence: 2 }), g.grant.grantId), /CONNECTION_REPLACED/)
  await f.host.authenticateCommand(await command(f, g, next), g.grant.grantId)
  f.store.close()
})

test('leases fail closed after time passes, including a backwards wall clock', async () => {
  const f = setup(); const g = await claimed(f); await f.host.activate(g.completion); const c = await connected(f, g)
  f.advance(LEASE_MS + 1); f.setWall(f.now() - 60000)
  await assert.rejects(f.host.authenticateCommand(await command(f, g, c), g.grant.grantId), /LEASE_EXPIRED/)
  f.store.close()
})

test('a late qualification does not receive a fresh full lease', async () => {
  const f = setup(); const g = await claimed(f); await f.host.activate(g.completion)
  const challenge = f.host.connectionChallenge(g.grant.grantId)
  const proof = await signMessage(g.device, 'eva-connect+jws', challenge)
  f.advance(25000)
  const qualification = await signMessage(f.service, 'eva-lease+jws', { ...challenge, deviceJkt: g.grant.deviceJkt, issuedAt: f.now(), expiresAt: f.now() + LEASE_MS })
  const c = await verifyMessage(await f.host.connect(g.grant.grantId, proof, qualification), f.host.identity.publicJwk, 'eva-connected+jws')
  f.advance(5001)
  await assert.rejects(f.host.authenticateCommand(await command(f, g, c), g.grant.grantId), /LEASE_EXPIRED/)
  f.store.close()
})

test('device limit cannot silently evict an existing phone', async () => {
  const f = setup(); f.host.maxDevices = 1; const g = await claimed(f); await f.host.activate(g.completion)
  await assert.rejects(f.host.createInvitation(), /DEVICE_LIMIT/)
  await connected(f, g)
  f.store.close()
})

test('completed devices remain paired when another invitation is canceled', async () => {
  const f = setup(); const g = await claimed(f); await f.host.activate(g.completion)
  await f.host.createInvitation(); f.host.cancelInvitation()
  await connected(f, g); f.store.close()
})

test('persistence failure disables access and is never reported as a successful revocation', async () => {
  const f = setup(); const g = await claimed(f); await f.host.activate(g.completion)
  f.store.db.exec('PRAGMA query_only=ON')
  await assert.rejects(f.host.revoke(g.grant.grantId))
  assert.equal(f.host.closed, true)
  assert.throws(() => f.host.connectionChallenge(g.grant.grantId), /REMOTE_DISABLED/)
  f.store.close()
})

test('store rejects public permissions and symlinks without overwriting their target', () => {
  const dir = mkdtempSync(join(tmpdir(), 'eva-store-'))
  try {
    const target = join(dir, 'outside'); writeFileSync(target, 'private', { mode: 0o600 })
    const link = join(dir, 'link'); symlinkSync(target, link)
    assert.throws(() => new MobileStore(link), /UNSAFE_STORE/)
    const publicFile = join(dir, 'public'); writeFileSync(publicFile, '', { mode: 0o600 }); chmodSync(publicFile, 0o644)
    assert.throws(() => new MobileStore(publicFile), /UNSAFE_STORE/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('a shorter cloud lease cannot activate after its original deadline when the wall clock moves backwards', async () => {
  const f = setup(); const g = await claimed(f); await f.host.activate(g.completion)
  const challenge = f.host.connectionChallenge(g.grant.grantId)
  const issuedAt = f.now()
  const proof = await signMessage(g.device, 'eva-connect+jws', challenge)
  const lease = await signMessage(f.service, 'eva-lease+jws', { ...challenge, deviceJkt: g.grant.deviceJkt, issuedAt, expiresAt: issuedAt + 10000 })
  f.advance(15000); f.setWall(issuedAt)
  await assert.rejects(f.host.connect(g.grant.grantId, proof, lease), /EXPIRED_MESSAGE/)
  f.store.close()
})
