import { createHash, generateKeyPairSync, randomUUID } from 'node:crypto'
import { calculateJwkThumbprint, compactVerify, CompactSign, importJWK, importPKCS8 } from 'jose'

export const PROTOCOL = 'eva-mobile/1'
export const MAX_MESSAGE_BYTES = 262144
export const INVITATION_TTL_MS = 300000
export const LEASE_MS = 30000
export const MOBILE_SCOPE = ['assistant-companion']

export class ProtocolError extends Error {
  constructor(code) { super(code); this.code = code }
}
export function requireValue(condition, code = 'INVALID_MESSAGE') {
  if (!condition) throw new ProtocolError(code)
}
export function object(value) {
  requireValue(value !== null && typeof value === 'object' && !Array.isArray(value))
  return value
}
export function identifier(value) {
  requireValue(typeof value === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(value))
  return value
}
export function origin(value) {
  const url = new URL(value)
  requireValue(url.protocol === 'https:' && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash, 'INVALID_SERVICE_ORIGIN')
  return url.origin
}
export function publicKey(value) {
  object(value)
  requireValue(Object.keys(value).every(key => ['kty', 'crv', 'x', 'y'].includes(key)), 'INVALID_PUBLIC_KEY')
  requireValue(value.kty === 'EC' && value.crv === 'P-256' && /^[A-Za-z0-9_-]{43}$/.test(value.x) && /^[A-Za-z0-9_-]{43}$/.test(value.y), 'INVALID_PUBLIC_KEY')
  return { kty: value.kty, crv: value.crv, x: value.x, y: value.y }
}
export const thumbprint = value => calculateJwkThumbprint(publicKey(value), 'sha256')
export const digest = value => createHash('sha256').update(value).digest('base64url')
export async function pairingCheck(invitation) {
  const bytes = createHash('sha256').update(JSON.stringify([
    'passport-pair/1', await thumbprint(invitation.hostPublicJwk), invitation.expectedDeviceJkt,
    invitation.invitationId, invitation.deviceNonce, invitation.challenge,
  ])).digest()
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
  // Eight five-bit groups, most significant bit first, from the first five bytes.
  let bits = 0, count = 0, value = ''
  for (const byte of bytes.subarray(0, 5)) {
    bits = (bits << 8) | byte; count += 8
    while (count >= 5) { count -= 5; value += alphabet[(bits >>> count) & 31] }
  }
  return value
}
export function createIdentity() {
  const keys = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  return { id: randomUUID(), publicJwk: publicKey(keys.publicKey.export({ format: 'jwk' })), privatePem: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }) }
}
export async function signMessage(identity, type, payload) {
  return new CompactSign(Buffer.from(JSON.stringify({ ...payload, protocol: PROTOCOL })))
    .setProtectedHeader({ alg: 'ES256', typ: type })
    .sign(await importPKCS8(identity.privatePem, 'ES256'))
}
export async function verifyMessage(token, key, type) {
  requireValue(typeof token === 'string' && Buffer.byteLength(token) <= MAX_MESSAGE_BYTES, 'INVALID_SIGNATURE')
  try {
    const { payload, protectedHeader } = await compactVerify(token, await importJWK(publicKey(key), 'ES256'), { algorithms: ['ES256'] })
    requireValue(protectedHeader.typ === type && Object.keys(protectedHeader).every(name => ['alg', 'typ'].includes(name)), 'INVALID_SIGNATURE')
    const text = new TextDecoder('utf-8', { fatal: true }).decode(payload)
    const result = object(JSON.parse(text))
    // Re-encoding rejects duplicate members, alternate numbers and ambiguous encodings.
    requireValue(JSON.stringify(result) === text && result.protocol === PROTOCOL, 'INVALID_MESSAGE')
    return result
  } catch (error) {
    if (error instanceof ProtocolError) throw error
    throw new ProtocolError('INVALID_SIGNATURE')
  }
}
export function deadline(value, now, maximum) {
  requireValue(Number.isSafeInteger(value) && value > now && value <= now + maximum, 'EXPIRED_MESSAGE')
  return value
}
