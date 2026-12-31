/** This computer's key for talking to phones, kept encrypted by the system. */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { createIdentity, identityFrom } from '../../../packages/remote-link/src/index.js'
import { failure } from '../../host/state.mjs'

/** @returns {import('../../../packages/remote-link/src/identity.js').Identity | null} Null when there is none, or none that can ever be used. */
function open(file, cipher) {
  let source
  try { source = readFileSync(file, 'utf8') } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
  try {
    const { sealed } = JSON.parse(source)
    return identityFrom(Buffer.from(cipher.decryptString(Buffer.from(sealed, 'base64')), 'base64'))
  } catch {
    // Damaged, or encrypted with a system key that is gone; the cipher does not tell which. Kept in case that key comes back.
    const kept = file + '.unreadable-' + Date.now()
    renameSync(file, kept)
    console.error(`remote: the device key could not be used and was kept as ${kept}; phones will see a new computer`)
    return null
  }
}

function make(file, cipher) {
  const identity = createIdentity()
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const sealed = cipher.encryptString(Buffer.from(identity.secretKey).toString('base64')).toString('base64')
  writeFileSync(file + '.tmp', JSON.stringify({ sealed }) + '\n', { mode: 0o600 })
  renameSync(file + '.tmp', file)
  return identity
}

/**
 * Phones know a computer by its key, so it is made once and stays. Reading it may make the system ask the user.
 * @param {object} options
 * @param {string} options.file Where the encrypted key is kept.
 * @param {{ isEncryptionAvailable(): boolean, encryptString(text: string): Buffer, decryptString(data: Buffer): string }} options.cipher Electron `safeStorage`.
 * @returns {import('../../../packages/remote-link/src/identity.js').Identity}
 * @throws `locked` while the system withholds its encryption key: a key made then could not be kept. `key-unavailable`
 *   while the file cannot be read or written: what is there may be fine, so it stays and can be tried again.
 */
export function readDeviceKey({ file, cipher }) {
  if (!cipher.isEncryptionAvailable()) throw failure('locked')
  try { return open(file, cipher) ?? make(file, cipher) } catch (error) {
    console.error('remote: the device key could not be read or written:', error.message)
    throw failure('key-unavailable')
  }
}
