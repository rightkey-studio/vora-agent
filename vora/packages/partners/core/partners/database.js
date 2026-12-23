import { randomUUID } from 'node:crypto'
import { closeSync, existsSync, linkSync, lstatSync, openSync, readSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { APPLICATION_ID, MIGRATIONS, SCHEMA, SCHEMA_VERSION } from './schema.js'

const SQLITE_MAGIC = 'SQLite format 3\0'
const NOT_PARTNER_DATABASE = '文件不是伙伴数据库'

function assertOwnedFile(path) {
  const stat = lstatSync(path)
  const uid = typeof process.getuid === 'function' ? process.getuid() : undefined
  if (!stat.isFile() || stat.isSymbolicLink() || (uid !== undefined && stat.uid !== uid)) {
    throw new Error('伙伴数据库必须是当前用户拥有的普通文件')
  }
}

// An older version is migrated when the database opens; only a newer one, or none, is refused.
function assertSchemaVersion(version) {
  if (version > SCHEMA_VERSION) throw new Error(`伙伴数据库版本 ${version} 高于当前支持版本 ${SCHEMA_VERSION}`)
  if (version < 1) throw new Error(`伙伴数据库版本 ${version} 不完整`)
}

// The header is read before SQLite opens the file, so a refused file stays
// byte-for-byte unchanged (KB-162). A published database carries its
// application_id in the main file from the start; only a newer schema version
// can still sit in the WAL, and the check after opening catches that.
function assertPartnerFile(path) {
  assertOwnedFile(path)
  const header = Buffer.alloc(100)
  const fd = openSync(path, 'r')
  let length
  try { length = readSync(fd, header, 0, 100, 0) } finally { closeSync(fd) }
  if (length < 100 || header.toString('latin1', 0, 16) !== SQLITE_MAGIC || header.readInt32BE(68) !== APPLICATION_ID) throw new Error(NOT_PARTNER_DATABASE)
  assertSchemaVersion(header.readUInt32BE(60))
}

// A new database is built in a private draft and published with link(2), which
// refuses an existing name, so concurrent first opens never initialise the
// shared file. Switching a shared file to WAL reads it and then upgrades to a
// write lock, and SQLite answers two such upgrades with SQLITE_BUSY at once
// instead of waiting (KB-202). WAL mode is recorded in the file header, so the
// published file opens in WAL everywhere. The draft is 0600 before SQLite opens
// it, and the -wal and -shm files later connections create inherit that mode.
function publishDatabase(path) {
  const draft = `${path}.new-${process.pid}-${randomUUID()}`
  try {
    closeSync(openSync(draft, 'wx', 0o600))
    const db = new DatabaseSync(draft)
    try {
      if (db.prepare('PRAGMA journal_mode = WAL').get().journal_mode !== 'wal') throw new Error('伙伴数据库所在的文件系统不支持 WAL')
      db.exec('BEGIN')
      db.exec(SCHEMA)
      db.exec(`PRAGMA application_id = ${APPLICATION_ID}`)
      db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`)
      db.exec('COMMIT')
    } finally { db.close() }
    try { linkSync(draft, path) } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
  } finally {
    for (const suffix of ['', '-wal', '-shm']) rmSync(`${draft}${suffix}`, { force: true })
  }
}

export class PartnerDatabase {
  /**
   * @param {string} path
   * @param {Record<number, (db: PartnerDatabase) => void>} [migrated] - what else reaching a version takes, beyond its
   *   SQL; run in the same transaction, once per database.
   */
  constructor(path, migrated = {}) {
    this.path = path
    this.depth = 0
    if (!existsSync(path)) publishDatabase(path)
    assertPartnerFile(path)
    this.db = new DatabaseSync(path)
    try {
      this.db.exec('PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;')
      this.migrate(migrated)
    } catch (error) {
      this.db.close()
      throw error
    }
  }

  // The version is read again under the write lock, so of several processes
  // opening an older database together only the first one migrates it.
  migrate(migrated) {
    const version = () => Number(this.db.prepare('PRAGMA user_version').get().user_version)
    assertSchemaVersion(version())
    if (version() === SCHEMA_VERSION) return
    this.transaction(() => {
      for (let next = version() + 1; next <= SCHEMA_VERSION; next += 1) {
        this.db.exec(MIGRATIONS[next])
        migrated[next]?.(this)
        this.db.exec(`PRAGMA user_version = ${next}`)
      }
    })
  }

  transaction(operation) {
    const nested = this.depth > 0
    this.db.exec(nested ? `SAVEPOINT partners_${this.depth}` : 'BEGIN IMMEDIATE')
    this.depth += 1
    try {
      const value = operation()
      this.depth -= 1
      this.db.exec(nested ? `RELEASE partners_${this.depth}` : 'COMMIT')
      return value
    } catch (error) {
      this.depth -= 1
      if (nested) {
        this.db.exec(`ROLLBACK TO partners_${this.depth}`)
        this.db.exec(`RELEASE partners_${this.depth}`)
      } else this.db.exec('ROLLBACK')
      throw error
    }
  }

  one(sql, ...params) { return this.db.prepare(sql).get(...params) }
  all(sql, ...params) { return this.db.prepare(sql).all(...params) }
  run(sql, ...params) { return this.db.prepare(sql).run(...params) }
  close() { this.db.close() }
}
