/**
 * The interface token: what the person at this computer may do on their canvases and let their phones do here. Agents run below the Host and can
 * reach whatever the Host keeps, so the token stays in the desktop process and is written only encrypted.
 */
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { SignInError } from '../../../packages/account/errors.js'
import { failure } from '../../host/state.mjs'

const REFRESH_MARGIN_MS = 60_000

/**
 * @typedef {{ accessToken: string, refreshToken: string, expiresAt: number }} Credentials
 * @param {object} options
 * @param {string} options.file Where the encrypted token is kept.
 * @param {{ isEncryptionAvailable(): boolean, encryptString(text: string): Buffer, decryptString(data: Buffer): string }} options.cipher
 *   System encryption (Electron `safeStorage`). Without it the token lasts until the app quits.
 * @param {(credentials: Credentials) => Promise<Credentials>} options.refresh Exchange at Vora; a used refresh token ends the sign-in.
 * @param {() => number} [options.now]
 * @returns {{ accept(change: { owner: string | null, credentials?: Credentials | null }): void, issued(): boolean, view(): object, accessToken(options?: { rejected?: string | null }): Promise<string> }}
 *   `accept` follows the Host's sign-in: `credentials` is present right after signing in, null when Vora issued none.
 *   `issued` tells without opening the key store whether there is a token; someone who signed in before the app asked for
 *   one has none. `accessToken` renews the token Vora has just refused when `rejected` names it, and fails with `locked`
 *   while the system withholds the key of a token that is still kept.
 */
export function createInterfaceToken({ file, cipher, refresh, now = Date.now }) {
  let owner = null
  let sealed = null
  let credentials = null
  let refreshing = null
  try {
    const kept = JSON.parse(readFileSync(file, 'utf8'))
    if (typeof kept.owner === 'string' && typeof kept.sealed === 'string') ({ owner, sealed } = kept)
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('interface token: unreadable file ignored')
  }

  function forget() {
    owner = sealed = credentials = refreshing = null
    rmSync(file, { force: true })
  }

  function keep(next) {
    credentials = next
    sealed = null
    if (!cipher.isEncryptionAvailable()) return rmSync(file, { force: true })
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    const temporary = file + '.tmp'
    writeFileSync(temporary, JSON.stringify({ owner, sealed: cipher.encryptString(JSON.stringify(next)).toString('base64') }) + '\n', { mode: 0o600 })
    renameSync(temporary, file)
  }

  // Opening the system's key store may ask the user, so it waits until a canvas is actually read. Refused once, the
  // key stays out of reach until the app starts again: Electron never asks a second time (KB-353).
  function open() {
    if (!credentials && sealed) {
      if (!cipher.isEncryptionAvailable()) throw failure('locked')
      try { credentials = JSON.parse(cipher.decryptString(Buffer.from(sealed, 'base64'))) }
      catch { console.error('interface token: could not be decrypted') }
      sealed = null
    }
    if (!credentials) throw new SignInError('signed-out', 'no interface token')
    return credentials
  }

  async function renew(current) {
    try {
      const next = await refresh(current)
      if (credentials !== current) throw new SignInError('signed-out', 'signed out while refreshing')
      keep(next)
      return next.accessToken
    } catch (error) {
      if (error?.code === 'signed-out' && credentials === current) forget()
      throw error
    }
  }

  return {
    accept({ owner: next, credentials: issued }) {
      if (next === null || next !== owner || issued === null) forget()
      owner = next
      if (issued) keep(issued)
    },
    view: () => owner === null ? { status: 'signed-out' } : { status: 'signed-in', account: { id: owner } },
    issued: () => credentials !== null || sealed !== null,
    async accessToken({ rejected = null } = {}) {
      const current = open()
      if (current.accessToken !== rejected && current.expiresAt - now() > REFRESH_MARGIN_MS) return current.accessToken
      if (!refreshing) {
        const work = renew(current).finally(() => { if (refreshing === work) refreshing = null })
        refreshing = work
      }
      return refreshing
    },
  }
}
