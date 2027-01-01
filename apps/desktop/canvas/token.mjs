/**
 * The interface token: what the person at this computer may do on their canvases and let their phones do here. Agents run below the Host and can
 * reach whatever the Host keeps, so the token stays in the desktop process and is written only encrypted.
 */
import { readFileSync, rmSync } from 'node:fs'
import { SignInError } from '../../../packages/account/errors.js'
import { writePrivateFile } from '../../../packages/account/files.js'
import { failure } from '../../host/state.mjs'

const REFRESH_MARGIN_MS = 60_000

/**
 * @typedef {{ accessToken: string, refreshToken: string, expiresAt: number }} Credentials
 * @param {object} options
 * @param {string} options.file Where the encrypted token is kept.
 * @param {{ isEncryptionAvailable(): boolean, encryptString(text: string): Buffer, decryptString(data: Buffer): string }} options.cipher
 *   System encryption (keychain.mjs). Without it the token lasts until the app quits, or until `keep` finds it there.
 * @param {(credentials: Credentials) => Promise<Credentials>} options.refresh Exchange at Vora; a used refresh token ends the sign-in.
 * @param {() => number} [options.now]
 * @returns {{ accept(change: { owner: string | null, credentials?: Credentials | null }): void, issued(): boolean, view(): object, keep(): void, accessToken(options?: { rejected?: string | null }): Promise<string> }}
 *   `accept` follows the Host's sign-in: `credentials` is present right after signing in, null when Vora issued none.
 *   `issued` tells without opening the key store whether there is a token; someone who signed in before the app asked for
 *   one has none. `accessToken` renews the token Vora has just refused when `rejected` names it, and fails with `locked`
 *   while the system withholds the key of a token that is still kept, or with `token-unreadable` while the file cannot be
 *   read, which a later request tries again. `keep` writes a token that is only in memory.
 */
export function createInterfaceToken({ file, cipher, refresh, now = Date.now }) {
  let owner = null
  let sealed = null
  let credentials = null
  let refreshing = null
  // Whether the file is still to be read. One that cannot be read right now may hold a good token, so it stays.
  let unread = true
  read()

  function read() {
    if (!unread) return
    let source
    try { source = readFileSync(file, 'utf8') } catch (error) {
      unread = error.code !== 'ENOENT'
      if (unread) console.error('interface token: the file could not be read:', error.code)
      return
    }
    unread = false
    let kept
    try { kept = JSON.parse(source) } catch { /* Damaged: as good as none. */ }
    if (typeof kept?.owner !== 'string' || typeof kept.sealed !== 'string') return console.error('interface token: damaged file ignored')
    // The Host may have said who is signed in before the file could be read.
    if (owner === null || owner === kept.owner) ({ owner, sealed } = kept)
  }

  function forget() {
    owner = sealed = credentials = refreshing = null
    unread = false
    // Vora has ended what it holds, and the next start drops it if it is still there.
    try { rmSync(file, { force: true }) } catch (error) { console.error('interface token: the file could not be removed:', error.code) }
  }

  function write(next) {
    if (!cipher.isEncryptionAvailable()) return rmSync(file, { force: true })
    writePrivateFile(file, JSON.stringify({ owner, sealed: cipher.encryptString(JSON.stringify(next)).toString('base64') }) + '\n')
  }

  // There is no earlier pair to fall back on: one that could not be written is used from memory until the next refresh.
  function keep() {
    try { write(credentials) } catch (error) { console.error('interface token: could not be written:', error.code) }
  }

  // Opening the system's key store may ask the user, so it waits until the token is actually needed.
  function open() {
    read()
    if (unread) throw failure('token-unreadable')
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
      // Written before it is used: Vora answers a spent refresh token again only until the pair it became is used, so a
      // pair that exists in memory alone would end the whole sign-in after a restart.
      write(next)
      credentials = next
      return next.accessToken
    } catch (error) {
      if (error?.code === 'signed-out' && credentials === current) forget()
      throw error
    }
  }

  return {
    accept({ owner: next, credentials: issued }) {
      read()
      // Whose token an unread file holds is not known yet; `read` compares it with the owner told here.
      if (next === null || issued === null || (next !== owner && !(unread && owner === null))) forget()
      owner = next
      if (!issued) return
      unread = false
      credentials = issued
      sealed = null
      keep()
    },
    view: () => owner === null ? { status: 'signed-out' } : { status: 'signed-in', account: { id: owner } },
    issued: () => unread || credentials !== null || sealed !== null,
    keep() { if (credentials) keep() },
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
