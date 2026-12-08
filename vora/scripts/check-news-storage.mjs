import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs, { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync, StatementSync } from 'node:sqlite'
import { NewsStore } from '../packages/dsh-news/dsh/store.js'

const root = realpathSync(mkdtempSync(join(tmpdir(), 'news-storage-')))
const digest = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const snapshot = (directory) => readdirSync(directory).toSorted().map((file) => [file, digest(join(directory, file))])
let index = 0
const fresh = () => {
  const directory = join(root, `case-${(index += 1)}`)
  mkdirSync(directory, { mode: 0o700 })
  return join(directory, 'news.sqlite')
}
const sqlite = (path, sql) => {
  const db = new DatabaseSync(path)
  db.exec(sql)
  db.close()
}

// Opens the store in several processes at the same instant: every process
// imports first, reports ready, and opens only when all of them are told to go.
async function openConcurrently(path, parties, write) {
  const source = `const { NewsStore } = await import(${JSON.stringify(new URL('../packages/dsh-news/dsh/store.js', import.meta.url).href)})
process.stdout.write('ready\\n')
process.stdin.once('data', () => {
  try {
    const store = new NewsStore(${JSON.stringify(path)})
    ${write}
    store.db.close()
    process.exit(0)
  } catch (error) { console.error(error.message); process.exit(3) }
})`
  const children = Array.from({ length: parties }, () => spawn(process.execPath, ['--input-type=module', '-e', source], { stdio: ['pipe', 'pipe', 'pipe'] }))
  const exits = children.map((child) => new Promise((resolve) => {
    let error = ''
    child.stderr.on('data', (chunk) => { error += chunk })
    child.once('exit', (code) => resolve({ code, error: error.trim() }))
  }))
  await Promise.all(children.map((child) => new Promise((resolve, reject) => {
    child.stdout.once('data', resolve)
    child.once('exit', () => reject(Error('a racer exited before it was ready')))
  })))
  for (const child of children) child.stdin.end('go\n')
  return Promise.all(exits)
}

try {
  // --- foreign, newer and non-SQLite files are refused before any pragma -------
  const refuse = (name, prepare, pattern) => {
    const path = fresh()
    prepare(path)
    const before = snapshot(join(path, '..'))
    assert.throws(() => new NewsStore(path, { seed: false }), pattern, name)
    assert.deepEqual(snapshot(join(path, '..')), before, `${name}: files unchanged`)
  }
  refuse('foreign tables', (path) => sqlite(path, "CREATE TABLE notes (body TEXT); INSERT INTO notes VALUES ('x')"), /不是资讯数据库/)
  refuse('foreign application', (path) => sqlite(path, 'PRAGMA application_id = 7; PRAGMA user_version = 1'), /不是资讯数据库/)
  refuse('version without application', (path) => sqlite(path, 'PRAGMA user_version = 1'), /不是资讯数据库/)
  refuse('newer version', (path) => sqlite(path, 'PRAGMA application_id = 1146310227; PRAGMA user_version = 3; CREATE TABLE meta (key TEXT)'), /版本高于当前插件/)
  refuse('not SQLite', (path) => writeFileSync(path, 'plain text that is long enough to look like a header '.repeat(4)), /not a database/)

  // --- a version 1 database upgrades in place ---------------------------------
  const upgraded = fresh()
  new NewsStore(upgraded, { seed: false }).db.close()
  sqlite(upgraded, 'DROP TABLE quote_translations; PRAGMA user_version = 1')
  const store = new NewsStore(upgraded)
  assert.equal(store.one('PRAGMA user_version').user_version, 2)
  assert.ok(store.one("SELECT 1 FROM sqlite_master WHERE name = 'quote_translations'"))
  assert.equal(store.sources().length, 18)
  store.db.close()

  // Deterministic interleaving (KB-232): another process initializes the file
  // right after this opener's first read. The opener must classify one snapshot
  // and then find the schema already present inside its write transaction.
  const raced = fresh()
  const holder = new DatabaseSync(raced)
  holder.exec('PRAGMA journal_mode = WAL')
  const get = StatementSync.prototype.get
  let competitor = null
  let armed = true
  StatementSync.prototype.get = function (...params) {
    const row = get.apply(this, params)
    if (armed) {
      armed = false
      competitor = new NewsStore(raced)
    }
    return row
  }
  let late
  try {
    late = new NewsStore(raced)
  } finally {
    StatementSync.prototype.get = get
  }
  assert.ok(competitor, 'the other process initialized during the first read')
  assert.equal(late.one('PRAGMA user_version').user_version, 2, 'the late opener adopts the schema instead of refusing it')
  assert.equal(late.sources().length, 18, 'sources are seeded once')
  late.db.close()
  competitor.db.close()
  holder.close()

  // Concurrent first opens (KB-202): every process gets the one database,
  // created once, private to the user, and no draft is left behind.
  for (let round = 0; round < 3; round += 1) {
    const path = fresh()
    const results = await openConcurrently(path, 6, "store.audit('race', String(process.pid))")
    assert.deepEqual(results.filter((result) => result.code !== 0), [], `round ${round}: every first open succeeds`)
    const raced = new NewsStore(path)
    assert.equal(raced.sources().length, 18, 'sources are seeded once')
    assert.equal(Number(raced.one("SELECT COUNT(*) AS n FROM audit WHERE action = 'race'").n), 6)
    for (const suffix of ['', '-wal', '-shm']) assert.equal(statSync(path + suffix).mode & 0o777, 0o600, `mode of ${suffix || 'database'}`)
    assert.deepEqual(readdirSync(join(path, '..')).filter((name) => name.includes('.new-')), [], 'no draft is left behind')
    raced.db.close()
  }

  // The last connection to close deletes `-wal`; a deletion between noticing
  // the file and inspecting it must not fail the open.
  const closing = fresh()
  new NewsStore(closing, { seed: false }).db.close()
  writeFileSync(`${closing}-wal`, '', { mode: 0o600 })
  const lstat = fs.lstatSync
  fs.lstatSync = (path, ...rest) => {
    if (String(path).endsWith('-wal') && existsSync(path)) unlinkSync(path)
    return lstat(path, ...rest)
  }
  syncBuiltinESMExports()
  try {
    new NewsStore(closing, { seed: false }).db.close()
  } finally {
    fs.lstatSync = lstat
    syncBuiltinESMExports()
  }
} finally {
  rmSync(root, { recursive: true, force: true })
}

console.log('news storage: foreign, newer and non-SQLite files refused unchanged, version 1 upgrade, an opener that sees one snapshot while another process initializes, concurrent first opens creating one private database, and a WAL deleted while opening passed')
