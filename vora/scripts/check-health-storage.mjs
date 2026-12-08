import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync, StatementSync } from 'node:sqlite'
import { HealthStore, SCHEMA_VERSION } from '../packages/dsh-health/dsh/store.js'

const root = realpathSync(mkdtempSync(join(tmpdir(), 'health-storage-')))
const digest = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const snapshot = (directory) => readdirSync(directory).toSorted().map((file) => [file, digest(join(directory, file))])
let index = 0
const fresh = () => {
  const directory = join(root, `case-${(index += 1)}`)
  mkdirSync(directory, { mode: 0o700 })
  return join(directory, 'health.sqlite')
}
const sqlite = (path, sql) => {
  const db = new DatabaseSync(path)
  db.exec(sql)
  db.close()
}
const count = (store, table) => Number(store.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n)

// Opens the store in several processes at the same instant: every process
// imports first, reports ready, and opens only when all of them are told to go.
async function openConcurrently(path, parties, write) {
  const source = `const { HealthStore } = await import(${JSON.stringify(new URL('../packages/dsh-health/dsh/store.js', import.meta.url).href)})
process.stdout.write('ready\\n')
process.stdin.once('data', () => {
  try {
    const store = new HealthStore(${JSON.stringify(path)})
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
    assert.throws(() => new HealthStore(path), pattern, name)
    assert.deepEqual(snapshot(join(path, '..')), before, `${name}: files unchanged`)
  }
  refuse('foreign tables', (path) => sqlite(path, "CREATE TABLE notes (body TEXT); INSERT INTO notes VALUES ('x')"), /不是健康插件数据库/)
  refuse('foreign application', (path) => sqlite(path, 'PRAGMA application_id = 7; PRAGMA user_version = 1'), /不是健康插件数据库/)
  refuse('version without application', (path) => sqlite(path, 'PRAGMA user_version = 1'), /不是健康插件数据库/)
  refuse('newer version', (path) => sqlite(path, `PRAGMA application_id = 1145587796; PRAGMA user_version = ${SCHEMA_VERSION + 1}; CREATE TABLE facts (id TEXT)`), /高于当前版本/)
  refuse('not SQLite', (path) => writeFileSync(path, 'plain text that is long enough to look like a header '.repeat(4)), /not a database/)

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
      competitor = new HealthStore(raced)
      competitor.db.exec("INSERT INTO day_versions VALUES ('2026-11-05', 1)")
    }
    return row
  }
  let late
  try {
    late = new HealthStore(raced)
  } finally {
    StatementSync.prototype.get = get
  }
  assert.ok(competitor, 'the other process initialized during the first read')
  assert.equal(Number(late.db.prepare('PRAGMA user_version').get().user_version), SCHEMA_VERSION, 'the late opener adopts the schema instead of refusing it')
  assert.equal(count(late, 'day_versions'), 1, 'the late opener keeps what the other process wrote')
  late.close()
  competitor.close()
  holder.close()

  // Concurrent first opens (KB-202): every process gets the one database,
  // created once, private to the user, and no draft is left behind.
  for (let round = 0; round < 3; round += 1) {
    const path = fresh()
    const results = await openConcurrently(path, 6, "store.db.prepare('INSERT INTO day_versions VALUES (?, 1)').run(String(process.pid))")
    assert.deepEqual(results.filter((result) => result.code !== 0), [], `round ${round}: every first open succeeds`)
    const raced = new HealthStore(path)
    assert.equal(count(raced, 'day_versions'), 6)
    for (const suffix of ['', '-wal', '-shm']) assert.equal(statSync(path + suffix).mode & 0o777, 0o600, `mode of ${suffix || 'database'}`)
    assert.deepEqual(readdirSync(join(path, '..')).filter((name) => name.includes('.new-')), [], 'no draft is left behind')
    raced.db.close()
  }
} finally {
  rmSync(root, { recursive: true, force: true })
}

console.log('health storage: foreign, newer and non-SQLite files refused unchanged, an opener that sees one snapshot while another process initializes, and concurrent first opens creating one private database passed')
