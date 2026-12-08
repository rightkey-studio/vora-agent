import { randomUUID } from 'node:crypto'
import { chmodSync, closeSync, linkSync, lstatSync, mkdirSync, openSync, realpathSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const SCHEMA_VERSION = 1
const APPLICATION_ID = 1145587796

function ownedDirectory(path) {
  mkdirSync(path, { recursive: true, mode: 0o700 })
  const stat = lstatSync(path)
  if (!stat.isDirectory() || stat.isSymbolicLink() || (process.getuid && stat.uid !== process.getuid())) throw new Error('健康数据目录无效')
  chmodSync(path, 0o700)
  if (realpathSync(path) !== path) throw new Error('健康数据目录不能指向其他位置')
}

export function healthDatabasePath() {
  const configured = process.env.DSH_PLUGINS_HOME
  if (configured !== undefined && (!configured.trim() || !isAbsolute(configured))) throw new Error('DSH_PLUGINS_HOME must be an absolute directory')
  const root = resolve(configured ?? join(homedir(), '.dsh-plugins'))
  ownedDirectory(root)
  const directory = join(root, 'health')
  ownedDirectory(directory)
  return join(directory, 'health.sqlite')
}

// Returns whether the file exists; existence and ownership come from one stat.
function verifyFile(path) {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat) return false
  if (!stat.isFile() || stat.isSymbolicLink() || (process.getuid && stat.uid !== process.getuid())) throw new Error('健康数据库必须是当前用户拥有的普通文件')
  return true
}

const SCHEMA = `
  CREATE TABLE facts (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK(kind IN ('training_plan','training_actual','meal_plan','meal_actual','body')),
    local_date TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK(revision > 0),
    data_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX facts_date_kind ON facts(local_date,kind,id);
  CREATE TABLE goals (
    id TEXT PRIMARY KEY,
    revision INTEGER NOT NULL CHECK(revision > 0),
    effective_from TEXT NOT NULL,
    effective_to TEXT,
    data_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX goals_effective ON goals(effective_from,effective_to);
  CREATE TABLE library (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK(kind IN ('food','recipe','exercise','definition')),
    name TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK(revision > 0),
    data_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX library_kind_name ON library(kind,name);
  CREATE TABLE day_versions (local_date TEXT PRIMARY KEY, revision INTEGER NOT NULL);
  CREATE TABLE receipts (
    actor_scope TEXT NOT NULL,
    request_id TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    response_json TEXT NOT NULL,
    committed_at TEXT NOT NULL,
    PRIMARY KEY(actor_scope,request_id)
  );
  PRAGMA application_id = ${APPLICATION_ID};
  PRAGMA user_version = ${SCHEMA_VERSION};
`

// Callers read inside one transaction: a process initializing the file can
// commit between separate statements and leave a mix of old and new values (KB-232).
function storedVersion(db) {
  const applicationId = Number(db.prepare('PRAGMA application_id').get().application_id)
  const userVersion = Number(db.prepare('PRAGMA user_version').get().user_version)
  const hasSchema = db.prepare('SELECT 1 FROM sqlite_master LIMIT 1').get() !== undefined
  if (applicationId === 0 && userVersion === 0 && !hasSchema) return 0
  if (applicationId !== APPLICATION_ID || userVersion === 0) throw new Error('文件不是健康插件数据库')
  if (userVersion > SCHEMA_VERSION) throw new Error(`健康数据库版本 ${userVersion} 高于当前版本`)
  return userVersion
}

// Switching a shared file to WAL reads it and then upgrades to a write lock;
// SQLite answers two such upgrades with SQLITE_BUSY at once instead of waiting
// (KB-202). A new database is therefore built in a private 0600 draft and
// published with link(2), which refuses an existing name. WAL mode lives in the
// file header, so every later connection opens the published file in WAL.
function publishDatabase(path) {
  const draft = `${path}.new-${process.pid}-${randomUUID()}`
  try {
    closeSync(openSync(draft, 'wx', 0o600))
    const db = new DatabaseSync(draft)
    try {
      if (db.prepare('PRAGMA journal_mode = WAL').get().journal_mode !== 'wal') throw new Error('健康数据库所在的文件系统不支持 WAL')
      db.exec('BEGIN')
      db.exec(SCHEMA)
      db.exec('COMMIT')
    } finally { db.close() }
    try { linkSync(draft, path) } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
  } finally {
    for (const suffix of ['', '-wal', '-shm']) rmSync(`${draft}${suffix}`, { force: true })
  }
}

export class HealthStore {
  constructor(path = healthDatabasePath()) {
    if (path !== ':memory:' && !verifyFile(path)) publishDatabase(path)
    this.db = new DatabaseSync(path)
    try {
      // Refuse before journal_mode rewrites the header of a file that is not ours (KB-162).
      this.db.exec('PRAGMA busy_timeout = 5000; BEGIN')
      try {
        storedVersion(this.db)
      } finally {
        this.db.exec('COMMIT')
      }
      this.db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL')
      // Another process may have initialized the file since the check above.
      this.transaction(() => {
        if (storedVersion(this.db) === 0) this.db.exec(SCHEMA)
      })
    } catch (error) {
      this.db.close()
      throw error
    }
    if (path !== ':memory:') {
      verifyFile(path)
      chmodSync(path, 0o600)
    }
  }

  transaction(operation) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = operation()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  close() { this.db.close() }
}
