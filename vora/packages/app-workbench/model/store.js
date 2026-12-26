import { chmodSync, closeSync, existsSync, lstatSync, openSync, readSync, statSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { MIGRATIONS, seededExecutorRows } from './migrations.js'
import { APPLICATION_ID, BUILTIN_RESOLUTIONS, BUILTIN_TYPES, SCHEMA, SCHEMA_VERSION } from './schema.js'
import { DEFAULT_SETTINGS } from './settings.js'
import { json } from './validate.js'

const SQLITE_MAGIC = 'SQLite format 3\0'

function assertOwnedFile(path) {
  const stat = lstatSync(path)
  const uid = typeof process.getuid === 'function' ? process.getuid() : undefined
  if (!stat.isFile() || stat.isSymbolicLink() || (uid !== undefined && stat.uid !== uid)) {
    throw new Error('「任务看板」的数据库必须是当前用户拥有的普通文件')
  }
}

function classify({ applicationId, userVersion, hasSchema }) {
  if (applicationId === APPLICATION_ID) {
    if (userVersion > SCHEMA_VERSION) throw new Error(`「任务看板」的数据库版本 ${userVersion} 高于当前支持版本 ${SCHEMA_VERSION}`)
    if (userVersion < 1) throw new Error(`「任务看板」的数据库版本 ${userVersion} 不完整`)
    return userVersion === SCHEMA_VERSION ? 'workbench' : 'outdated'
  }
  if (applicationId === 0 && userVersion === 0 && !hasSchema) return 'empty'
  throw new Error('文件不是「任务看板」的数据库')
}

// The three values must come from one read snapshot: a process initializing
// the file can commit between separate statements, and a mix of the old
// application_id and the new version looks like a foreign database.
function readState(db) {
  return {
    applicationId: Number(db.prepare('PRAGMA application_id').get().application_id),
    userVersion: Number(db.prepare('PRAGMA user_version').get().user_version),
    hasSchema: db.prepare('SELECT 1 FROM sqlite_master LIMIT 1').get() !== undefined,
  }
}

// Runs before any pragma so a refused file stays unchanged (KB-162). Only a
// non-empty WAL can hide a newer header; the read-only probe for it never
// writes the database or WAL, though SQLite may create `-shm`.
function inspectFile(path) {
  if (!existsSync(path)) return 'empty'
  assertOwnedFile(path)
  if (statSync(path).size === 0) return 'empty'
  const header = Buffer.alloc(100)
  const fd = openSync(path, 'r')
  let length
  try {
    length = readSync(fd, header, 0, 100, 0)
  } finally {
    closeSync(fd)
  }
  if (length < 100 || header.toString('latin1', 0, 16) !== SQLITE_MAGIC) throw new Error('文件不是「任务看板」的数据库')
  const recorded = { applicationId: header.readInt32BE(68), userVersion: header.readUInt32BE(60), hasSchema: header.readUInt32BE(40) !== 0 }
  if (recorded.applicationId !== 0 && (recorded.applicationId !== APPLICATION_ID || recorded.userVersion > SCHEMA_VERSION)) return classify(recorded)
  // The last connection to close deletes the WAL, so its existence and size
  // come from one stat; a probe opened after the deletion reads the checkpointed file.
  if ((statSync(`${path}-wal`, { throwIfNoEntry: false })?.size ?? 0) > 0) {
    const probe = new DatabaseSync(path, { readOnly: true })
    try {
      probe.exec('PRAGMA busy_timeout = 5000; BEGIN')
      const state = readState(probe)
      probe.exec('COMMIT')
      return classify(state)
    } finally {
      probe.close()
    }
  }
  return classify(recorded)
}

export class WorkbenchStore {
  constructor(path, { now = Date.now } = {}) {
    this.path = path
    this.now = now
    this.afterCommitCallbacks = null
    if (path !== ':memory:') inspectFile(path)
    this.db = new DatabaseSync(path, { enableForeignKeyConstraints: false })
    try {
      this.db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;')
      this.initialize()
      this.db.exec('PRAGMA foreign_keys = ON')
    } catch (error) {
      this.db.close()
      throw error
    }
    if (path !== ':memory:') {
      assertOwnedFile(path)
      chmodSync(path, 0o600)
    }
  }

  // Another process may have created or upgraded the schema since inspection.
  // Runs before foreign keys are enabled, since a migration may rebuild a
  // referenced table; the check before commit keeps every reference intact.
  initialize() {
    this.transaction(() => {
      const recorded = readState(this.db)
      const state = classify(recorded)
      if (state === 'workbench') return
      if (state === 'outdated') {
        for (const [target, migrate] of MIGRATIONS) if (target > recorded.userVersion) migrate(this.db, { now: this.now(), id: randomUUID })
        if (this.db.prepare('PRAGMA foreign_key_check').get() !== undefined) throw new Error('「任务看板」的数据库升级后存在指向不存在记录的引用')
        this.db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`)
        return
      }
      this.db.exec(SCHEMA)
      this.seed()
      this.db.exec(`PRAGMA application_id = ${APPLICATION_ID}`)
      this.db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`)
    })
  }

  seed() {
    const now = this.now()
    const insertType = this.db.prepare('INSERT INTO work_item_types (id, name, base, builtin, enabled, require_verification, fields_json, created_at, updated_at) VALUES (?, ?, ?, 1, 1, ?, \'[]\', ?, ?)')
    for (const type of BUILTIN_TYPES) insertType.run(type.id, type.name, type.base, type.requireVerification ? 1 : 0, now, now)
    const insertResolution = this.db.prepare('INSERT INTO resolutions (id, label, outcome, applies_to, builtin, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)')
    for (const resolution of BUILTIN_RESOLUTIONS) insertResolution.run(resolution.id, resolution.label, resolution.outcome, resolution.appliesTo, now, now)
    const insertExecutor = this.db.prepare('INSERT INTO executors (id, label, builtin, archived_at, version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    for (const row of seededExecutorRows(now)) insertExecutor.run(row.id, row.label, row.builtin, row.archived_at, row.version, row.created_at, row.updated_at)
    const insertSetting = this.db.prepare('INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)')
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) insertSetting.run(key, json(value), now)
  }

  transaction(operation) {
    if (this.afterCommitCallbacks !== null) {
      const callbackCount = this.afterCommitCallbacks.length
      this.db.exec('SAVEPOINT workbench_nested')
      try {
        const value = operation()
        this.db.exec('RELEASE workbench_nested')
        return value
      } catch (error) {
        this.db.exec('ROLLBACK TO workbench_nested')
        this.db.exec('RELEASE workbench_nested')
        this.afterCommitCallbacks.length = callbackCount
        throw error
      }
    }
    this.afterCommitCallbacks = []
    let began = false
    try {
      this.db.exec('BEGIN IMMEDIATE')
      began = true
      const value = operation()
      this.db.exec('COMMIT')
      const callbacks = this.afterCommitCallbacks
      this.afterCommitCallbacks = null
      for (const callback of callbacks) queueMicrotask(callback)
      return value
    } catch (error) {
      try {
        if (began) this.db.exec('ROLLBACK')
      } finally {
        this.afterCommitCallbacks = null
      }
      throw error
    }
  }

  get inTransaction() {
    return this.afterCommitCallbacks !== null
  }

  afterCommit(callback) {
    if (this.afterCommitCallbacks === null) queueMicrotask(callback)
    else this.afterCommitCallbacks.push(callback)
  }

  close() {
    this.db.close()
  }

  one(sql, ...params) {
    return this.db.prepare(sql).get(...params)
  }

  all(sql, ...params) {
    return this.db.prepare(sql).all(...params)
  }

  run(sql, ...params) {
    return this.db.prepare(sql).run(...params)
  }
}
