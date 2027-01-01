import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { hostname } from 'node:os'
import { renameWithRetry } from '../migration/lock.mjs'
import { SignInError } from './errors.js'
import { writePrivateFile } from './files.js'

// This installation, as Vora lists it in「已连接的 Agent」: one row per computer, so each can be disconnected alone. The
// id is random and kept beside the session; signing out keeps it, so signing in again reuses the same row.
const ID = /^[A-Za-z0-9_-]{8,64}$/

// macOS keeps the name people gave the computer (「小林的 MacBook Pro」) apart from its host name.
function computerName() {
  if (process.platform !== 'darwin') return hostname()
  try { return execFileSync('scutil', ['--get', 'ComputerName'], { encoding: 'utf8', timeout: 1000 }).trim() || hostname() } catch { return hostname() }
}

export function deviceName(raw = computerName()) {
  // "Studio-MacBook-Pro.local" reads as "Studio MacBook Pro"; Vora trims and caps the rest.
  const name = String(raw).replace(/\.(local|lan|home)$/i, '').replace(/[-_]+/g, ' ').trim()
  return name || 'Vora Agent'
}

// Null when there is none, or only a damaged one, which is put aside.
function readId(file) {
  let source
  try { source = readFileSync(file, 'utf8') } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
  try {
    const { id } = JSON.parse(source)
    if (typeof id === 'string' && ID.test(id)) return id
  } catch {}
  const kept = `${file}.unreadable-${Date.now()}`
  renameWithRetry(file, kept)
  console.error(`[dsh-vora] the device file was damaged and is kept as ${kept}; Vora will list a new computer`)
  return null
}

function makeId(file) {
  const id = randomBytes(16).toString('base64url')
  writePrivateFile(file, JSON.stringify({ id }) + '\n')
  return id
}

/**
 * This computer for a sign-in; its id is made the first time.
 * @param {string} file
 * @returns {{ id: string, name: string }}
 * @throws {SignInError} `storage` while the file cannot be read or written: what is there may be fine, so it stays.
 */
export function loadDevice(file) {
  try { return { id: readId(file) ?? makeId(file), name: deviceName() } } catch (error) {
    console.error(`[dsh-vora] the device file could not be read or written: ${error.message}`)
    throw new SignInError('storage', error.message)
  }
}
