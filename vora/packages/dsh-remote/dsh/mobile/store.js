import { DatabaseSync } from 'node:sqlite'
import { closeSync, constants, lstatSync, mkdirSync, openSync, realpathSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { requireValue } from './protocol.js'

function prepareFile(file) {
  const requestedParent = dirname(resolve(file))
  mkdirSync(requestedParent, { recursive: true, mode: 0o700 })
  requireValue(!lstatSync(requestedParent).isSymbolicLink(), 'UNSAFE_STORE_PATH')
  const parent = realpathSync(requestedParent)
  file = join(parent, basename(file))
  const stat = lstatSync(parent)
  requireValue(stat.isDirectory() && (process.platform === 'win32' || ((stat.mode & 0o077) === 0 && stat.uid === process.getuid())), 'UNSAFE_STORE_PERMISSIONS')
  let fd
  try { fd = openSync(file, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 0o600) }
  catch (error) { if (error.code !== 'EEXIST') throw error }
  finally { if (fd !== undefined) closeSync(fd) }
  const info = lstatSync(file)
  requireValue(info.isFile() && !info.isSymbolicLink() && (process.platform === 'win32' || ((info.mode & 0o077) === 0 && info.uid === process.getuid())), 'UNSAFE_STORE_PERMISSIONS')
  for (const suffix of ['-wal', '-shm', '-journal']) {
    try { const side = lstatSync(file + suffix); requireValue(side.isFile() && !side.isSymbolicLink(), 'UNSAFE_STORE_PATH') }
    catch (error) { if (error.code !== 'ENOENT') throw error }
  }
  return file
}

export class MobileStore {
  constructor(file) {
    if (file !== ':memory:') file = prepareFile(file)
    this.db = new DatabaseSync(file)
    this.db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA synchronous=FULL;')
    const version = this.db.prepare('PRAGMA user_version').get().user_version
    requireValue(version === 0 || version === 1, 'UNSUPPORTED_STORE_VERSION')
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS invitations (
        id TEXT PRIMARY KEY, epoch INTEGER NOT NULL, expires_at INTEGER NOT NULL,
        state TEXT NOT NULL, data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS grants (
        id TEXT PRIMARY KEY, invitation_id TEXT NOT NULL UNIQUE, state TEXT NOT NULL,
        version INTEGER NOT NULL, device_jkt TEXT NOT NULL, data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS revocations (
        id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL, synced INTEGER NOT NULL DEFAULT 0
      );
      PRAGMA user_version=1;
    `)
  }
  transaction(action) {
    this.db.exec('BEGIN IMMEDIATE')
    try { const result = action(); requireValue(!result?.then, 'ASYNC_STORE_TRANSACTION'); this.db.exec('COMMIT'); return result }
    catch (error) { this.db.exec('ROLLBACK'); throw error }
  }
  get(key) { const row = this.db.prepare('SELECT value FROM metadata WHERE key=?').get(key); return row ? JSON.parse(row.value) : null }
  set(key, value) { this.db.prepare('INSERT INTO metadata VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, JSON.stringify(value)) }
  invitation(id) { const row = this.db.prepare('SELECT * FROM invitations WHERE id=?').get(id); return row ? { ...row, data: JSON.parse(row.data) } : null }
  grant(id) { const row = this.db.prepare('SELECT * FROM grants WHERE id=?').get(id); return row ? { ...row, data: JSON.parse(row.data) } : null }
  close() { this.db.close() }
}
