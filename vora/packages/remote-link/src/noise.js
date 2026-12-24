/**
 * Noise_IK_25519_ChaChaPoly_SHA256 (https://noiseprotocol.org/noise.html,
 * revision 34), checked against the published vectors in test/.
 */
import { chacha20poly1305 } from '@noble/ciphers/chacha.js'
import { x25519 } from '@noble/curves/ed25519.js'
import { hmac } from '@noble/hashes/hmac.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { concat } from './bytes.js'

const NAME = new TextEncoder().encode('Noise_IK_25519_ChaChaPoly_SHA256') // 32 bytes: used as the hash itself
const EMPTY = new Uint8Array(0)
const TAG = 16
const KEY = 32

/** One direction's key. Messages must be opened in the order they were sealed. */
export class Cipher {
  /** @param {Uint8Array} key */
  constructor(key) {
    this.key = key
    this.n = 0
  }

  nonce() {
    const nonce = new Uint8Array(12)
    new DataView(nonce.buffer).setBigUint64(4, BigInt(this.n), true)
    return nonce
  }

  /** @param {Uint8Array} plaintext @param {Uint8Array} [ad] */
  seal(plaintext, ad = EMPTY) {
    const out = chacha20poly1305(this.key, this.nonce(), ad).encrypt(plaintext)
    this.n++
    return out
  }

  /** Throws when the message was changed, repeated, reordered or follows a lost one. @param {Uint8Array} ciphertext @param {Uint8Array} [ad] */
  open(ciphertext, ad = EMPTY) {
    const out = chacha20poly1305(this.key, this.nonce(), ad).decrypt(ciphertext)
    this.n++
    return out
  }
}

/** @param {Uint8Array} ck @param {Uint8Array} input @returns {[Uint8Array, Uint8Array]} */
function hkdf(ck, input) {
  const prk = hmac(sha256, ck, input)
  const one = hmac(sha256, prk, Uint8Array.of(1))
  return [one, hmac(sha256, prk, concat(one, Uint8Array.of(2)))]
}

class Symmetric {
  /** @param {Uint8Array} prologue */
  constructor(prologue) {
    /** @type {Uint8Array} */
    this.h = NAME
    /** @type {Uint8Array} */
    this.ck = NAME
    /** @type {Cipher | null} */
    this.cipher = null
    this.mixHash(prologue)
  }

  /** @param {Uint8Array} data */
  mixHash(data) {
    this.h = sha256(concat(this.h, data))
  }

  /** @param {Uint8Array} secret @param {Uint8Array} theirs */
  mixDH(secret, theirs) {
    const [ck, k] = hkdf(this.ck, x25519.getSharedSecret(secret, theirs)) // throws on a low-order key
    this.ck = ck
    this.cipher = new Cipher(k)
  }

  /** @param {Uint8Array} plaintext */
  seal(plaintext) {
    const out = /** @type {Cipher} */ (this.cipher).seal(plaintext, this.h)
    this.mixHash(out)
    return out
  }

  /** @param {Uint8Array} ciphertext */
  open(ciphertext) {
    const out = /** @type {Cipher} */ (this.cipher).open(ciphertext, this.h)
    this.mixHash(ciphertext)
    return out
  }

  /** @returns {[Cipher, Cipher]} the initiator's sending key, then the responder's */
  split() {
    const [a, b] = hkdf(this.ck, EMPTY)
    return [new Cipher(a), new Cipher(b)]
  }
}

/**
 * @typedef {{ secretKey: Uint8Array, publicKey: Uint8Array }} KeyPair
 * @typedef {{ tx: Cipher, rx: Cipher }} Keys
 */

/** @returns {KeyPair} */
function ephemeral() {
  const secretKey = x25519.utils.randomSecretKey()
  return { secretKey, publicKey: x25519.getPublicKey(secretKey) }
}

/**
 * The side that knows the other's key and starts.
 * @param {{ self: KeyPair, remoteKey: Uint8Array, prologue: Uint8Array, payload?: Uint8Array, e?: KeyPair }} options
 */
export function initiate({ self, remoteKey, prologue, payload = EMPTY, e = ephemeral() }) {
  const s = new Symmetric(prologue)
  s.mixHash(remoteKey)
  s.mixHash(e.publicKey)
  s.mixDH(e.secretKey, remoteKey)
  const sealedKey = s.seal(self.publicKey)
  s.mixDH(self.secretKey, remoteKey)
  const message = concat(e.publicKey, sealedKey, s.seal(payload))
  return {
    message,
    /** @param {Uint8Array} reply @returns {Keys & { payload: Uint8Array }} */
    finish(reply) {
      if (reply.length < KEY + TAG) throw new Error('short handshake reply')
      const re = reply.slice(0, KEY)
      s.mixHash(re)
      s.mixDH(e.secretKey, re)
      s.mixDH(self.secretKey, re)
      const payload = s.open(reply.slice(KEY))
      const [tx, rx] = s.split()
      return { tx, rx, payload }
    },
  }
}

/**
 * The side that answers. It learns the other's key from the message, and knows
 * that the other holds it now only once a message opens with rx: the first one
 * may be a recording.
 * @param {{ self: KeyPair, prologue: Uint8Array, message: Uint8Array, reply?: Uint8Array, e?: KeyPair }} options
 * @returns {Keys & { remoteKey: Uint8Array, payload: Uint8Array, message: Uint8Array }}
 */
export function respond({ self, prologue, message, reply = EMPTY, e = ephemeral() }) {
  if (message.length < KEY + KEY + TAG + TAG) throw new Error('short handshake')
  const s = new Symmetric(prologue)
  s.mixHash(self.publicKey)
  const re = message.slice(0, KEY)
  s.mixHash(re)
  s.mixDH(self.secretKey, re)
  const remoteKey = s.open(message.slice(KEY, KEY + KEY + TAG))
  s.mixDH(self.secretKey, remoteKey)
  const payload = s.open(message.slice(KEY + KEY + TAG))
  s.mixHash(e.publicKey)
  s.mixDH(e.secretKey, re)
  s.mixDH(e.secretKey, remoteKey)
  const out = concat(e.publicKey, s.seal(reply))
  const [rx, tx] = s.split()
  return { tx, rx, remoteKey, payload, message: out }
}
