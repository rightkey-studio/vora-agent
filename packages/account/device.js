import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { closeSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { hostname } from 'node:os'
import { dirname } from 'node:path'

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

export function loadDevice(file) {
  try {
    const { id } = JSON.parse(readFileSync(file, 'utf8'))
    if (typeof id === 'string' && ID.test(id)) return { id, name: deviceName() }
  } catch (error) {
    if (error.code !== 'ENOENT') console.error(`[dsh-vora] replacing unreadable device file ${file}: ${error.message}`)
  }
  const id = randomBytes(16).toString('base64url')
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const temporary = `${file}.${process.pid}.tmp`
  const handle = openSync(temporary, 'w', 0o600)
  try { writeFileSync(handle, JSON.stringify({ id }) + '\n') } finally { closeSync(handle) }
  renameSync(temporary, file)
  return { id, name: deviceName() }
}
