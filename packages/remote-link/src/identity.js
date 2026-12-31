import { x25519 } from '@noble/curves/ed25519.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'

/**
 * A device's long-term key. Keep secretKey in the system's key store.
 * @typedef {{ secretKey: Uint8Array, publicKey: Uint8Array, id: string }} Identity
 */

/** @returns {Identity} */
export function createIdentity() {
  return identityFrom(x25519.utils.randomSecretKey())
}

/** @param {Uint8Array} secretKey @returns {Identity} */
export function identityFrom(secretKey) {
  const publicKey = x25519.getPublicKey(secretKey)
  return { secretKey, publicKey, id: deviceId(publicKey) }
}

/** The id is computed from the key, so a device cannot keep its id and change its key. @param {Uint8Array} publicKey */
export function deviceId(publicKey) {
  return bytesToHex(sha256(publicKey).subarray(0, 16))
}
