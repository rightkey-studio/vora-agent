/**
 * The system key store, opened only after the user was told why. macOS shows its own dialog, which asks for the
 * computer's password, when an app it has not approved reads a key; an app without a developer signature counts as
 * another one after every update. Until the user agrees here, everything encrypted answers as out of reach.
 */
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { promisify } from 'node:util'
import { failure } from '../host/state.mjs'

const run = promisify(execFile)

/** @returns {Promise<string | null>} What macOS remembers an approved app by: its team when signed, else this very build. */
async function identify(executable) {
  try {
    const { stderr } = await run('/usr/bin/codesign', ['-dvvv', executable])
    const field = name => stderr.match(new RegExp(`^${name}=(.+)$`, 'mu'))?.[1]
    const team = field('TeamIdentifier')
    return team && team !== 'not set' ? 'team:' + team : field('CDHash') ?? null
  } catch { return null }
}

/** @returns {Promise<boolean>} Whether the key is already kept; looking up its name shows no dialog. Unclear counts as kept. */
async function isKept(service) {
  try { await run('/usr/bin/security', ['find-generic-password', '-s', service]); return true }
  catch (error) { return error.code !== 44 }
}

/**
 * How this Mac's key store sees the running app.
 * @param {{ service: string, executable: string }} options `service` is the name Electron keeps the key under.
 * @returns {Promise<{ identity: string | null, kept: boolean }>}
 */
export async function inspectKeychain({ service, executable }) {
  const [identity, kept] = await Promise.all([identify(executable), isKept(service)])
  return { identity, kept }
}

/**
 * @param {object} options
 * @param {{ isEncryptionAvailable(): boolean, encryptString(text: string): Buffer, decryptString(data: Buffer): string }} options.cipher Electron `safeStorage`.
 * @param {string} options.file Where the identity that was last approved is kept.
 * @param {{ identity: string | null, kept: boolean } | null} options.seen From `inspectKeychain`; null where the system never asks.
 * @param {(event: object) => void} options.emit Tells the page `{ type: 'desktop.keychain', view }`.
 * @param {() => void} options.onOpen The user agreed and the key is there: what was out of reach can be tried again.
 * @returns {object} The cipher itself, plus `request` for page operations under `desktop/keychain/`. In its view, `state`
 *   is `ready`, `ask` (macOS will ask, and the user has not agreed yet) or `refused` (Electron asks again only after a
 *   restart, KB-353). The page says why and sends `allow`; nothing here makes it appear.
 */
export function createKeychain({ cipher, file, seen, emit, onOpen }) {
  let approved = null
  try { approved = JSON.parse(readFileSync(file, 'utf8')).approved } catch (error) {
    if (error.code !== 'ENOENT') console.error('keychain: unreadable file ignored')
  }
  // Nobody is asked about a key the app is about to make itself.
  let state = seen?.kept && (seen.identity === null || seen.identity !== approved) ? 'ask' : 'ready'
  const view = () => ({ state })

  function remember() {
    if (!seen?.identity || approved === seen.identity) return
    approved = seen.identity
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    writeFileSync(file + '.tmp', JSON.stringify({ approved }) + '\n', { mode: 0o600 })
    renameSync(file + '.tmp', file)
  }

  // Stops this process while the system's dialog is open.
  function open() {
    const available = cipher.isEncryptionAvailable()
    if (seen) state = available ? 'ready' : 'refused'
    if (available) remember()
    return available
  }

  const operations = {
    get: view,
    allow() {
      if (state === 'ask') {
        const available = open()
        emit({ type: 'desktop.keychain', view: view() })
        if (available) onOpen()
      }
      return view()
    },
  }

  return {
    isEncryptionAvailable: () => state === 'ready' && open(),
    encryptString: text => cipher.encryptString(text),
    decryptString: data => cipher.decryptString(data),
    request(name, payload) {
      if (!Object.hasOwn(operations, name)) throw failure('unsupported-operation')
      if (Object.keys(payload).length) throw failure('invalid-argument')
      return operations[name]()
    },
  }
}
