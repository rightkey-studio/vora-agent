import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync, StatementSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { isMainThread, Worker, workerData } from 'node:worker_threads'
import { WORK_ITEM_INDEXES, workItemsTable } from '../packages/app-workbench/model/schema.js'
import { WorkbenchStore } from '../packages/app-workbench/model/store.js'
import { Workbench } from '../packages/app-workbench/model/workbench.js'

const ui = { kind: 'human', ref: 'ui' }
const workbench = (path, now) => new Workbench(new WorkbenchStore(path, { now: () => now }), { now: () => now, timeZone: 'Asia/Shanghai' })

// Workers wait on a shared barrier, then race on the same database file.
if (!isMainThread) {
  const { path, now, task, barrier, parties, spaceId, count } = workerData
  const gate = new Int32Array(barrier)
  Atomics.add(gate, 0, 1)
  while (Atomics.load(gate, 0) < parties) Atomics.wait(gate, 0, Atomics.load(gate, 0), 5)
  const wb = workbench(path, now)
  if (task === 'rollover') wb.ensureCurrentCycle()
  if (task === 'create') for (let index = 0; index < count; index += 1) wb.createItem({ spaceId, title: `并发 ${index}` }, ui)
  wb.store.close()
  process.exit(0)
}

function race(parties, data) {
  const barrier = new SharedArrayBuffer(4)
  return Promise.all(Array.from({ length: parties }, () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { ...data, barrier, parties } })
    worker.once('error', reject)
    worker.once('exit', (code) => (code === 0 ? resolve() : reject(new Error(`worker exited with ${code}`))))
  })))
}

const root = realpathSync(mkdtempSync(join(tmpdir(), 'workbench-model-')))
const digest = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const listing = (directory) => readdirSync(directory).toSorted()
try {
  // --- location: under DSH_PLUGINS_HOME, never the old organizer directory ----
  const home = join(root, 'plugins')
  const script = `import { resolveWorkbenchPaths, ensureWorkbenchRoot } from ${JSON.stringify(pathToFileURL(join(import.meta.dirname, '../packages/app-workbench/model/location.js')).href)}
import { WorkbenchStore } from ${JSON.stringify(pathToFileURL(join(import.meta.dirname, '../packages/app-workbench/model/store.js')).href)}
ensureWorkbenchRoot(); const { db } = resolveWorkbenchPaths(); new WorkbenchStore(db).close(); console.log(db)`
  execFileSync(process.execPath, ['-e', 'require("node:fs").mkdirSync(process.argv[1] + "/organizer", { recursive: true, mode: 0o700 })', home])
  const legacy = join(home, 'organizer', 'organizer.sqlite')
  const old = new DatabaseSync(legacy)
  old.exec('PRAGMA journal_mode = WAL; CREATE TABLE items (id TEXT); INSERT INTO items VALUES (\'old\'); PRAGMA application_id = 1330792270; PRAGMA user_version = 6;')
  old.close()
  const legacyDigest = digest(legacy)
  const legacyListing = listing(join(home, 'organizer'))
  const env = { ...process.env, DSH_PLUGINS_HOME: home }
  const location = execFileSync(process.execPath, ['--input-type=module', '-e', script], { env, encoding: 'utf8' }).trim()
  assert.equal(location, join(home, 'workbench', 'workbench.sqlite'))
  assert.equal(lstatSync(join(home, 'workbench')).mode & 0o777, 0o700)
  assert.equal(lstatSync(location).mode & 0o777, 0o600)
  assert.equal(digest(legacy), legacyDigest, 'the old organizer database is never touched')
  assert.deepEqual(listing(join(home, 'organizer')), legacyListing)

  // --- foreign and old databases are refused before any pragma ------------------
  // Only a WAL whose header cannot decide is probed; SQLite may then add its
  // `-shm` index, but the database and its WAL stay byte-identical.
  const refuse = (name, prepare, pattern, { probed = false } = {}) => {
    const directory = join(root, `refuse-${name}`)
    execFileSync(process.execPath, ['-e', 'require("node:fs").mkdirSync(process.argv[1])', directory])
    const path = join(directory, 'workbench.sqlite')
    prepare(path)
    const before = listing(directory).map((file) => [file, digest(join(directory, file))])
    assert.throws(() => new WorkbenchStore(path), pattern, name)
    const after = listing(directory).filter((file) => !(probed && file.endsWith('-shm'))).map((file) => [file, digest(join(directory, file))])
    assert.deepEqual(after, before, `${name}: files unchanged`)
  }
  refuse('legacy-organizer', (path) => copyFileSync(legacy, path), /不是「任务看板」的数据库/)
  refuse('foreign-rollback', (path) => {
    const db = new DatabaseSync(path)
    db.exec('CREATE TABLE notes (body TEXT); INSERT INTO notes VALUES (\'x\')')
    db.close()
  }, /不是「任务看板」的数据库/)
  const pendingWal = (statements) => (path) => {
    const db = new DatabaseSync(path)
    db.exec(`PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0; ${statements}`)
    copyFileSync(path, `${path}.copy`)
    copyFileSync(`${path}-wal`, `${path}.copy-wal`)
    db.close()
    rmSync(path)
    copyFileSync(`${path}.copy`, path)
    copyFileSync(`${path}.copy-wal`, `${path}-wal`)
    rmSync(`${path}.copy`)
    rmSync(`${path}.copy-wal`)
  }
  refuse('foreign-wal-pending', pendingWal("CREATE TABLE notes (body TEXT); INSERT INTO notes VALUES ('x')"), /不是「任务看板」的数据库/, { probed: true })
  refuse('legacy-wal-pending', (path) => {
    copyFileSync(legacy, path)
    pendingWal("INSERT INTO items VALUES ('pending')")(path)
    assert.ok(lstatSync(`${path}-wal`).size > 0)
  }, /不是「任务看板」的数据库/)
  refuse('newer-version', (path) => {
    new WorkbenchStore(path).close()
    const db = new DatabaseSync(path)
    db.exec('PRAGMA user_version = 7')
    db.close()
  }, /版本 7 高于当前支持版本 6/)
  refuse('foreign-application', (path) => {
    const db = new DatabaseSync(path)
    db.exec('PRAGMA application_id = 42')
    db.close()
  }, /不是「任务看板」的数据库/)
  refuse('not-sqlite', (path) => writeFileSync(path, 'just text, not a database at all '.repeat(10)), /不是「任务看板」的数据库/)
  refuse('symlink', (path) => {
    copyFileSync(legacy, `${path}.target`)
    symlinkSync(`${path}.target`, path)
  }, /普通文件/)

  // --- own database: reopen, and recover content only present in the WAL -------
  const ownPath = join(root, 'own.sqlite')
  let wb = workbench(ownPath, Date.UTC(2026, 9, 28, 2))
  const space = wb.createSpace({ key: 'VOR', name: 'Vora' }, ui).space
  wb.createItem({ spaceId: space.id, title: '持久化' }, ui)
  wb.store.db.exec('PRAGMA wal_autocheckpoint = 0')
  wb.createItem({ spaceId: space.id, title: '只在 WAL 里' }, ui)
  copyFileSync(ownPath, join(root, 'crash.sqlite'))
  copyFileSync(`${ownPath}-wal`, join(root, 'crash.sqlite-wal'))
  wb.store.close()
  wb = workbench(ownPath, Date.UTC(2026, 9, 28, 2))
  assert.equal(wb.listItems({}).items.length, 2)
  wb.store.close()
  const recovered = workbench(join(root, 'crash.sqlite'), Date.UTC(2026, 9, 28, 2))
  assert.deepEqual(recovered.listItems({}).items.map((item) => item.title).toSorted(), ['只在 WAL 里', '持久化'])
  recovered.store.close()
  const half = join(root, 'half.sqlite')
  const crashedCreate = new DatabaseSync(half)
  crashedCreate.exec('PRAGMA journal_mode = WAL')
  crashedCreate.close()
  workbench(half, Date.UTC(2026, 9, 28, 2)).store.close()

  // --- upgrade: a version 1 database runs every migration in order -------------
  const v1 = join(root, 'v1.sqlite')
  wb = workbench(v1, Date.UTC(2026, 9, 28, 2))
  const v1Space = wb.createSpace({ key: 'OLD', name: '旧库' }, ui).space
  wb.createItem({ spaceId: v1Space.id, title: '升级前' }, ui)
  let paused = wb.createItem({ spaceId: v1Space.id, title: '做过又放回' }, ui).item
  const startedBefore = wb.now()
  paused = wb.setStatus({ itemId: paused.id, expectedVersion: paused.version, status: 'doing' }, ui).item
  wb.setStatus({ itemId: paused.id, expectedVersion: paused.version, status: 'todo' }, ui)
  wb.store.db.exec('PRAGMA foreign_keys = OFF; DROP TABLE executors; DROP TABLE cycle_drafts; ALTER TABLE work_items DROP COLUMN started_at; PRAGMA user_version = 1')
  wb.store.close()
  wb = workbench(v1, Date.UTC(2026, 9, 28, 2))
  assert.equal(wb.store.one('PRAGMA user_version').user_version, 6)
  assert.equal(wb.listDefinitions().spaces.length, 1, 'without triage items the upgrade adds no space')
  assert.equal(wb.listDefinitions().executors.length, 6, 'the upgrade seeds the executors')
  assert.deepEqual(wb.listItems({}).items.map((item) => [item.title, item.startedAt]).toSorted(), [['做过又放回', startedBefore], ['升级前', null]], 'the upgrade derives start times from the audit')
  assert.ok(wb.store.one("SELECT 1 FROM sqlite_master WHERE name = 'cycle_drafts'"), 'the upgrade creates the draft table')
  wb.store.close()
  workbench(v1, Date.UTC(2026, 9, 28, 2)).store.close()

  // --- upgrade: version 4 named only「我」and an unnamed「agent」-----------------
  const v4 = join(root, 'v4.sqlite')
  wb = workbench(v4, Date.UTC(2026, 9, 28, 2))
  const v4Space = wb.createSpace({ key: 'AGT', name: '旧执行者' }, ui).space
  const mine = wb.createItem({ spaceId: v4Space.id, title: '我来做' }, ui).item
  const theirs = wb.createItem({ spaceId: v4Space.id, title: '外面的 Agent 做', executor: 'dsh' }, ui).item
  const legacyItems = workItemsTable('work_items_next').replace('REFERENCES executors(id)', "CHECK (executor IN ('me', 'agent'))")
  wb.store.db.exec(`PRAGMA foreign_keys = OFF; UPDATE work_items SET executor = 'agent' WHERE executor = 'dsh'; ${legacyItems} INSERT INTO work_items_next SELECT * FROM work_items; DROP TABLE work_items; ALTER TABLE work_items_next RENAME TO work_items; ${WORK_ITEM_INDEXES} DROP TABLE executors; PRAGMA user_version = 4`)
  wb.store.close()
  wb = workbench(v4, Date.UTC(2026, 9, 29, 2))
  assert.equal(wb.store.one('PRAGMA user_version').user_version, 6)
  const upgraded = wb.getItem({ itemId: theirs.id }).item
  assert.deepEqual([upgraded.executor, upgraded.version, upgraded.verificationRequired], ['external', theirs.version + 1, true], 'agent items move to「外部 Agent」and still need verification')
  assert.deepEqual([wb.getItem({ itemId: mine.id }).item.executor, wb.getItem({ itemId: mine.id }).item.version], ['me', mine.version], 'items of「我」are untouched')
  assert.equal(Number(wb.store.one("SELECT COUNT(*) AS count FROM audit_events WHERE operation = 'adopt-executor' AND record_id = ?", theirs.id).count), 1)
  assert.equal(wb.store.all('PRAGMA foreign_key_check').length, 0)
  assert.throws(() => wb.store.run("UPDATE work_items SET executor = 'agent' WHERE id = ?", mine.id), /FOREIGN KEY/, 'an unknown executor is refused by the database')
  assert.equal(wb.updateItem({ itemId: mine.id, expectedVersion: mine.version, patch: { executor: 'codex' } }, ui).item.executor, 'codex', 'the old CHECK is gone')
  wb.store.close()

  // --- upgrade: version 5 called the ordinary type「任务」---------------------
  for (const [file, prepare, names, version] of [
    ['v5-seeded', '', ['普通', '缺陷'], 2],
    ['v5-renamed-by-user', "UPDATE work_item_types SET name = '杂事' WHERE id = 'task';", ['杂事', '缺陷'], 1],
    ['v5-name-taken', "INSERT INTO work_item_types (id, name, base, builtin, enabled, require_verification, created_at, updated_at) VALUES ('own', '普通', 'normal', 0, 1, 0, 1, 1);", ['任务', '缺陷', '普通'], 1],
  ]) {
    const v5 = join(root, `${file}.sqlite`)
    wb = workbench(v5, Date.UTC(2026, 9, 28, 2))
    wb.store.db.exec(`UPDATE work_item_types SET name = '任务' WHERE id = 'task'; ${prepare} PRAGMA user_version = 5`)
    wb.store.close()
    wb = workbench(v5, Date.UTC(2026, 9, 29, 2))
    const types = wb.listDefinitions().types
    assert.deepEqual(types.map((type) => type.name).toSorted(), names.toSorted(), file)
    assert.equal(types.find((type) => type.id === 'task').version, version, file)
    assert.equal(Number(wb.store.one("SELECT COUNT(*) AS count FROM audit_events WHERE operation = 'rename-plain'").count), version - 1, file)
    wb.store.close()
  }

  // Deterministic interleaving: a pending WAL leaves the file header undecided,
  // so opening probes it; another process initializes the file right after the
  // probe's first read. The probe must still see one state, not a foreign mix.
  const probed = join(root, 'probed.sqlite')
  const holder = new DatabaseSync(probed)
  holder.exec('PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0; CREATE TABLE scratch (x); DROP TABLE scratch')
  assert.ok(lstatSync(`${probed}-wal`).size > 0)
  const get = StatementSync.prototype.get
  let competitor = null
  let armed = true
  StatementSync.prototype.get = function (...params) {
    const row = get.apply(this, params)
    if (armed) {
      armed = false
      competitor = workbench(probed, Date.UTC(2026, 9, 28, 2))
    }
    return row
  }
  try {
    wb = workbench(probed, Date.UTC(2026, 9, 28, 2))
  } finally {
    StatementSync.prototype.get = get
  }
  assert.ok(competitor, 'the other process initialized during the probe')
  assert.equal(Number(wb.store.one('SELECT COUNT(*) AS count FROM work_item_types WHERE builtin = 1').count), 2, 'the late opener adopts the schema instead of refusing it')
  wb.store.close()
  competitor.store.close()
  holder.close()

  // --- concurrency: creation, numbering and rollover across processes ----------
  const shared = join(root, 'shared.sqlite')
  await race(6, { path: shared, now: Date.UTC(2026, 9, 28, 2), task: 'open' })
  wb = workbench(shared, Date.UTC(2026, 9, 28, 2))
  assert.equal(Number(wb.store.one("SELECT COUNT(*) AS count FROM work_item_types WHERE builtin = 1").count), 2, 'concurrent first opens create the schema once')
  const raceSpace = wb.createSpace({ key: 'RACE', name: '并发' }, ui).space
  const carried = wb.createItem({ spaceId: raceSpace.id, title: '跨期未完成', plannedDate: '2026-10-28' }, ui).item
  wb.store.close()
  await race(4, { path: shared, now: Date.UTC(2026, 9, 28, 2), task: 'create', spaceId: raceSpace.id, count: 25 })
  wb = workbench(shared, Date.UTC(2026, 9, 28, 2))
  const seqs = wb.store.all('SELECT seq FROM work_items WHERE space_id = ? ORDER BY seq', raceSpace.id).map((row) => row.seq)
  assert.deepEqual(seqs, Array.from({ length: 101 }, (_, index) => index + 1), 'concurrent numbering never repeats or skips')
  assert.equal(wb.store.one('SELECT next_seq FROM spaces WHERE id = ?', raceSpace.id).next_seq, 102)
  wb.store.close()
  const later = Date.UTC(2026, 10, 20, 2)
  await race(5, { path: shared, now: later, task: 'rollover' })
  wb = workbench(shared, later)
  assert.deepEqual(wb.store.all('SELECT number, closed_at IS NULL AS open FROM cycles ORDER BY number').map((row) => [row.number, row.open]), [[1, 0], [2, 1]], 'simultaneous readers switch the cycle once')
  assert.equal(wb.getItem({ itemId: carried.id }).item.carryCount, 1, 'carry_count goes up by one')
  assert.equal(Number(wb.store.one("SELECT COUNT(*) AS count FROM audit_events WHERE operation = 'rollover'").count), 2)
  wb.store.close()

  // Deterministic interleaving: A sees the expired cycle, B switches it, then A
  // takes the write lock. A must re-read and leave B's switch alone.
  const muchLater = Date.UTC(2026, 11, 20, 2)
  const a = workbench(shared, muchLater)
  const b = workbench(shared, muchLater)
  const transaction = a.store.transaction.bind(a.store)
  let interleaved = false
  a.store.transaction = (operation) => {
    if (!interleaved) {
      interleaved = true
      b.ensureCurrentCycle()
    }
    return transaction(operation)
  }
  assert.equal(a.ensureCurrentCycle().number, 3)
  assert.ok(interleaved)
  assert.deepEqual(a.store.all('SELECT number FROM cycles ORDER BY number').map((row) => row.number), [1, 2, 3], 'the late writer does not switch again')
  assert.equal(a.getItem({ itemId: carried.id }).item.carryCount, 2)
  a.store.close()
  b.store.close()
} finally {
  rmSync(root, { recursive: true, force: true })
}
assert.equal(existsSync(root), false)

console.log('workbench model storage: location under DSH_PLUGINS_HOME, legacy and foreign databases refused unchanged, version 1 and 4 upgrades, WAL recovery, a probe that sees one snapshot while another process initializes, concurrent creation, numbering and single rollover passed')
