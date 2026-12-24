/** This computer's key for talking to phones, kept encrypted by the system. */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { createIdentity, identityFrom } from '../../../packages/remote-link/src/index.js'
import { failure } from '../../host/state.mjs'

/**
 * Phones know a computer by its key, so it is made once and stays. Reading it may make the system ask the user.
 * @param {object} options
 * @param {string} options.file Where the encrypted key is kept.
 * @param {{ isEncryptionAvailable(): boolean, encryptString(text: string): Buffer, decryptString(data: Buffer): string }} options.cipher Electron `safeStorage`.
 * @returns {import('../../../packages/remote-link/src/identity.js').Identity}
 * @throws `locked` while the system withholds its encryption key: a key made then could not be kept.
 */
export function readDeviceKey({ file, cipher }) {
  if (!cipher.isEncryptionAvailable()) throw failure('locked')
  try {
    const { sealed } = JSON.parse(readFileSync(file, 'utf8'))
    return identityFrom(Buffer.from(cipher.decryptString(Buffer.from(sealed, 'base64')), 'base64'))
  } catch (error) {
    // Encrypted for another system user or damaged: phones will see a new computer.
    if (error.code !== 'ENOENT') console.error('remote: the device key could not be read, a new one is made')
  }
  const identity = createIdentity()
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const sealed = cipher.encryptString(Buffer.from(identity.secretKey).toString('base64')).toString('base64')
  writeFileSync(file + '.tmp', JSON.stringify({ sealed }) + '\n', { mode: 0o600 })
  renameSync(file + '.tmp', file)
  return identity
}
