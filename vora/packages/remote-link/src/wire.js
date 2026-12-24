/** What both ends put in a relayed frame: kind, session id, body. */
import { concat } from './bytes.js'

export const KIND = { start: 1, answer: 2, data: 3, reset: 4 }
export const SESSION_ID_BYTES = 8
export const PROLOGUE = new TextEncoder().encode('vora-remote.v1')
export const APP_VERSION = 1

/** @param {number} kind @param {Uint8Array} sid @param {Uint8Array} [body] */
export function pack(kind, sid, body = new Uint8Array(0)) {
  return concat(Uint8Array.of(kind), sid, body)
}

/** @param {Uint8Array} frame */
export function unpack(frame) {
  if (frame.length < 1 + SESSION_ID_BYTES) return null
  return { kind: frame[0], sid: frame.slice(1, 1 + SESSION_ID_BYTES), body: frame.subarray(1 + SESSION_ID_BYTES) }
}

/** @param {Uint8Array} a @param {Uint8Array | undefined} b */
export function same(a, b) {
  return b !== undefined && a.length === b.length && a.every((x, i) => x === b[i])
}

/** @param {string} code @param {string} message */
export function linkError(code, message) {
  return Object.assign(new Error(message), { code })
}
