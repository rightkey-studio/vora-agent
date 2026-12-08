import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, lstatSync, realpathSync, chmodSync, readFileSync, closeSync, linkSync, openSync, rmSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { rootPath } from './config.js'
import { sha256, stableJson } from './lib/ids.js'
import { identityKeyForUrl } from './lib/url.js'
import { contentHash, decideTimeline } from './content/timeline.js'
import { assertSupportedConfig } from './sources/config-keys.js'

export const json = (value) => JSON.stringify(value ?? null)
export const parse = (value) => (value ? JSON.parse(value) : null)
export class NewsError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}
const fail = (message) => {
  throw new NewsError('INVALID_INPUT', message)
}
export function required(value, label, max = 1000) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) fail(`${label}无效`)
  return value.trim()
}
function secureDirectory(path) {
  mkdirSync(path, { recursive: true, mode: 0o700 })
  const stat = lstatSync(path)
  if (
    !stat.isDirectory() ||
    stat.isSymbolicLink() ||
    realpathSync(path) !== path ||
    (process.getuid && stat.uid !== process.getuid())
  )
    throw Error('资讯数据目录不安全')
  chmodSync(path, 0o700)
}
export function validateSource(input) {
  if (!input || Array.isArray(input) || typeof input !== 'object') fail('信源必须为对象')
  const source = structuredClone(input)
  source.id = source.id || randomUUID()
  if (!/^[\w-]{1,80}$/.test(source.id)) fail('信源 ID 无效')
  source.name = required(source.name, '信源名称', 160)
  if (!['rss', 'web_list', 'json_list', 'x_search', 'mp_account', 'external'].includes(source.kind))
    fail('信源类型无效')
  if (!['T1', 'T1_5', 'T2', 'EXCLUDE_MP'].includes(source.tier)) fail('信源分级无效')
  source.config ??= {}
  if (Array.isArray(source.config) || typeof source.config !== 'object') fail('采集配置必须为对象')
  assertSupportedConfig(source.kind, source.config)
  if (json(source.config).length > 20000) fail('采集配置过长')
  if (
    source.config.headers &&
    Object.keys(source.config.headers).some((k) => /authorization|cookie|token|key/i.test(k))
  )
    fail('信源配置不能存放凭据，请使用插件设置')
  if (/"(?:api.?key|token|secret|password)"\s*:/i.test(json(source.config))) fail('信源配置不能存放凭据')
  for (const key of ['url', 'feedUrl', 'baseUrl'])
    if (source.config[key]) {
      let url
      try {
        url = new URL(source.config[key])
      } catch {
        fail('信源 URL 无效')
      }
      if (!/^https?:$/.test(url.protocol) || url.username || url.password)
        fail('信源必须为不含凭据的 HTTP(S) 地址')
    }
  const needed = { rss: 'feedUrl', web_list: 'url', json_list: 'url', x_search: 'query' }[source.kind]
  if (needed) required(source.config[needed], needed, 4000)
  if (source.kind === 'mp_account' && !source.config.ghid && !source.config.wxid)
    fail('公众号需要 ghid 或 wxid')
  source.interval_minutes ??= 120
  if (
    !Number.isInteger(source.interval_minutes) ||
    source.interval_minutes < 5 ||
    source.interval_minutes > 43200
  )
    fail('采集间隔须为 5–43200 分钟')
  source.participation_mode ??= 'editorial'
  if (!['editorial', 'hot_signal', 'isolated'].includes(source.participation_mode)) fail('参与方式无效')
  for (const key of ['enabled', 'first_party', 'site_fulltext']) {
    source[key] ??= key === 'enabled'
    if (typeof source[key] !== 'boolean') fail(`${key} 必须为布尔值`)
  }
  source.tags ??= []
  if (
    !Array.isArray(source.tags) ||
    source.tags.length > 30 ||
    source.tags.some((t) => typeof t !== 'string' || t.length > 80)
  )
    fail('信源标签无效')
  return source
}

const APPLICATION_ID = 1146310227
const MIGRATIONS = [
  [
    1,
    `
    CREATE TABLE meta (key TEXT PRIMARY KEY,value TEXT NOT NULL);
    INSERT INTO meta VALUES ('cursor','0');
    CREATE TABLE sources (id TEXT PRIMARY KEY, data TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, cursor TEXT, last_ok INTEGER, next_at INTEGER NOT NULL DEFAULT 0, failures INTEGER NOT NULL DEFAULT 0, error TEXT);
    CREATE TABLE articles (id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES sources(id), identity TEXT NOT NULL UNIQUE, hash TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, data TEXT NOT NULL, discovered_at INTEGER NOT NULL, published_at INTEGER, timeline_at INTEGER NOT NULL, backfill INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'pending', error TEXT, selected_at INTEGER, visible_after INTEGER, analysis_id INTEGER, translation TEXT);
    CREATE INDEX articles_timeline ON articles(timeline_at DESC,id);
    CREATE TABLE analyses (id INTEGER PRIMARY KEY, article_id TEXT NOT NULL REFERENCES articles(id), revision INTEGER NOT NULL, output TEXT NOT NULL, run TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE stories (id TEXT PRIMARY KEY,title TEXT NOT NULL,summary TEXT,merged_into TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
    CREATE TABLE facts (id INTEGER PRIMARY KEY,story_id TEXT NOT NULL REFERENCES stories(id),title TEXT NOT NULL,created_at INTEGER NOT NULL);
    CREATE TABLE members (article_id TEXT PRIMARY KEY REFERENCES articles(id),fact_id INTEGER NOT NULL REFERENCES facts(id),manual INTEGER NOT NULL DEFAULT 0,role TEXT NOT NULL DEFAULT 'report');
    CREATE TABLE signals (article_id TEXT PRIMARY KEY REFERENCES articles(id),story_id TEXT NOT NULL REFERENCES stories(id),source_id TEXT NOT NULL,participant TEXT NOT NULL,kind TEXT NOT NULL,observed_at INTEGER NOT NULL);
    CREATE INDEX signals_time ON signals(observed_at,story_id);
    CREATE TABLE reports (kind TEXT NOT NULL,key TEXT NOT NULL,content TEXT NOT NULL,start_at INTEGER NOT NULL,end_at INTEGER NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(kind,key));
    CREATE TABLE report_versions (id INTEGER PRIMARY KEY,kind TEXT NOT NULL,key TEXT NOT NULL,content TEXT NOT NULL,created_at INTEGER NOT NULL);
    CREATE TABLE receipts (id INTEGER PRIMARY KEY,logical_key TEXT NOT NULL UNIQUE,service TEXT NOT NULL,purpose TEXT NOT NULL,subject TEXT,model TEXT,status TEXT NOT NULL,request TEXT NOT NULL,response TEXT,attempts INTEGER NOT NULL DEFAULT 1,releases INTEGER NOT NULL DEFAULT 0,error TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
    CREATE TABLE attempts (id INTEGER PRIMARY KEY,receipt_id INTEGER NOT NULL REFERENCES receipts(id),service TEXT NOT NULL,status TEXT NOT NULL,usage TEXT,cost TEXT,started_at INTEGER NOT NULL,finished_at INTEGER,error TEXT);
    CREATE INDEX attempts_budget ON attempts(service,started_at);
    CREATE TABLE jobs (id TEXT PRIMARY KEY,kind TEXT NOT NULL,payload TEXT NOT NULL,dedupe TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'queued',attempts INTEGER NOT NULL DEFAULT 0,available_at INTEGER NOT NULL,lease_until INTEGER,owner TEXT,result TEXT,error TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
    CREATE UNIQUE INDEX jobs_active ON jobs(dedupe) WHERE status IN ('queued','running','waiting');
    CREATE INDEX jobs_due ON jobs(status,available_at);
    CREATE TABLE bookmarks (article_id TEXT PRIMARY KEY REFERENCES articles(id),starred INTEGER NOT NULL DEFAULT 0,read_at INTEGER);
    CREATE TABLE embeddings (identity TEXT PRIMARY KEY,model TEXT NOT NULL,text_hash TEXT NOT NULL,vector TEXT NOT NULL);
    CREATE TABLE evaluations (id TEXT PRIMARY KEY,data TEXT NOT NULL,status TEXT NOT NULL,created_at INTEGER NOT NULL);
    CREATE TABLE audit (id INTEGER PRIMARY KEY,action TEXT NOT NULL,subject TEXT,data TEXT NOT NULL,created_at INTEGER NOT NULL);
  `,
  ],
  [
    2,
    `
    CREATE TABLE quote_translations (tweet_id TEXT PRIMARY KEY,text_hash TEXT NOT NULL,text_zh TEXT NOT NULL,origin TEXT NOT NULL,created_at INTEGER NOT NULL);
  `,
  ],
]
const SCHEMA_VERSION = MIGRATIONS.at(-1)[0]

// Callers read inside one transaction: a process initializing the file can
// commit between separate statements, and the old application_id beside the
// new tables looks like a foreign database (KB-232).
function storedVersion(db) {
  const applicationId = Number(db.prepare('PRAGMA application_id').get().application_id)
  const userVersion = Number(db.prepare('PRAGMA user_version').get().user_version)
  const hasSchema = db.prepare('SELECT 1 FROM sqlite_master LIMIT 1').get() !== undefined
  if (applicationId === 0 && userVersion === 0 && !hasSchema) return 0
  if (applicationId !== APPLICATION_ID || userVersion === 0) throw Error('文件不是资讯数据库')
  if (userVersion > SCHEMA_VERSION) throw Error('资讯数据库版本高于当前插件')
  return userVersion
}

function migrate(db, version) {
  for (const [target, sql] of MIGRATIONS) if (target > version) db.exec(sql)
  db.exec(`PRAGMA application_id=${APPLICATION_ID}; PRAGMA user_version=${SCHEMA_VERSION}`)
}

// Switching a shared file to WAL reads it and then upgrades to a write lock;
// SQLite answers two such upgrades with SQLITE_BUSY at once instead of waiting
// (KB-202). A new database is therefore built in a private 0600 draft and
// published with link(2), which refuses an existing name. WAL mode lives in the
// file header, so every later connection opens the published file in WAL.
function publishDatabase(file) {
  const draft = `${file}.new-${process.pid}-${randomUUID()}`
  try {
    closeSync(openSync(draft, 'wx', 0o600))
    const db = new DatabaseSync(draft)
    try {
      if (db.prepare('PRAGMA journal_mode=WAL').get().journal_mode !== 'wal')
        throw Error('资讯数据库所在的文件系统不支持 WAL')
      db.exec('BEGIN')
      migrate(db, 0)
      db.exec('COMMIT')
    } finally {
      db.close()
    }
    try {
      linkSync(draft, file)
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
  } finally {
    for (const suffix of ['', '-wal', '-shm']) rmSync(draft + suffix, { force: true })
  }
}

export class NewsStore {
  constructor(file = join(rootPath(), 'news', 'news.sqlite'), { seed = true, now = Date.now } = {}) {
    this.now = now
    if (file !== ':memory:') {
      file = resolve(file)
      secureDirectory(dirname(file))
      if (!lstatSync(file, { throwIfNoEntry: false })) publishDatabase(file)
      // The last connection to close deletes `-wal`, so existence comes from the same stat.
      for (const suffix of ['', '-wal', '-shm']) {
        const stat = lstatSync(file + suffix, { throwIfNoEntry: false })
        if (stat && (!stat.isFile() || stat.isSymbolicLink() || (process.getuid && stat.uid !== process.getuid())))
          throw Error('资讯数据库文件不安全')
      }
    }
    this.db = new DatabaseSync(file)
    try {
      // Refuse before journal_mode rewrites the header of a file that is not ours (KB-162).
      this.db.exec('PRAGMA busy_timeout=5000; BEGIN')
      try {
        storedVersion(this.db)
      } finally {
        this.db.exec('COMMIT')
      }
      this.db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL')
      // Another process may have initialized or upgraded the file since the check above.
      this.transaction(() => {
        const version = storedVersion(this.db)
        if (version !== SCHEMA_VERSION) migrate(this.db, version)
      })
    } catch (error) {
      this.db.close()
      throw error
    }
    if (file !== ':memory:') chmodSync(file, 0o600)
    if (seed)
      this.transaction(() => {
        if (this.one("SELECT value FROM meta WHERE key='seeded'")) return
        const { sources } = JSON.parse(
          readFileSync(new URL('../industry/sources.json', import.meta.url), 'utf8'),
        )
        for (const source of sources)
          this.run(
            'INSERT OR IGNORE INTO sources(id,data) VALUES (?,?)',
            source.id,
            json(validateSource(source)),
          )
        this.run("INSERT INTO meta VALUES ('seeded',?)", String(this.now()))
      })
  }
  one(sql, ...args) {
    return this.db.prepare(sql).get(...args)
  }
  all(sql, ...args) {
    return this.db.prepare(sql).all(...args)
  }
  run(sql, ...args) {
    return this.db.prepare(sql).run(...args)
  }
  transaction(operation) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const value = operation()
      if (value?.then) throw Error('数据库事务不得等待网络')
      this.db.exec('COMMIT')
      return value
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }
  changed() {
    this.run("UPDATE meta SET value=CAST(value AS INTEGER)+1 WHERE key='cursor'")
  }
  cursor() {
    return Number(this.one("SELECT value FROM meta WHERE key='cursor'").value)
  }
  audit(action, subject, data = {}) {
    this.run(
      'INSERT INTO audit(action,subject,data,created_at) VALUES (?,?,?,?)',
      action,
      subject,
      json(data),
      this.now(),
    )
    this.changed()
  }
  sources() {
    return this.all('SELECT * FROM sources ORDER BY rowid').map((row) => ({
      ...parse(row.data),
      revision: row.revision,
      cursor: parse(row.cursor),
      last_ok: row.last_ok,
      next_at: row.next_at,
      fail_count: row.failures,
      error: row.error,
    }))
  }
  source(id) {
    return this.sources().find((s) => s.id === id) ?? null
  }
  saveSource(input, expectedRevision) {
    const source = validateSource(input)
    return this.transaction(() => {
      const previous = this.one('SELECT revision FROM sources WHERE id=?', source.id)
      if (previous && previous.revision !== expectedRevision)
        throw new NewsError('CONFLICT', '信源已被修改，请重新加载')
      const data = Object.fromEntries(
        Object.entries(source).filter(
          ([k]) => !['cursor', 'revision', 'last_ok', 'next_at', 'fail_count', 'error'].includes(k),
        ),
      )
      this.run(
        'INSERT INTO sources(id,data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,revision=revision+1,next_at=0',
        source.id,
        json(data),
      )
      this.audit('source.save', source.id, { name: source.name })
      return this.source(source.id)
    })
  }
  ingest(source, candidate, backfill = null) {
    const title = required(candidate.title, '标题', 2000),
      url = required(candidate.url, '原文地址', 8000)
    let parsed
    try {
      parsed = new URL(url)
    } catch {
      fail('原文地址无效')
    }
    if (!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password) fail('原文地址无效')
    const identity =
      candidate.identityKey || identityKeyForUrl(url, { keepFragment: source.config.preserveUrlFragment })
    if (!identity) fail('无法识别内容地址')
    const hash = contentHash({ ...candidate, title })
    const discovered = this.now(),
      timeline = decideTimeline(
        candidate.publishedAt ? new Date(candidate.publishedAt) : null,
        new Date(discovered),
        backfill,
      )
    const data = { ...candidate, url, title, publishedAt: timeline.publishedAt?.toISOString() ?? null }
    if (json(data).length > 2000000) fail('内容过长')
    return this.transaction(() => {
      const old = this.one('SELECT * FROM articles WHERE identity=?', identity)
      if (old) {
        const previous = parse(old.data)
        if (previous.bodyText && (!data.bodyText || (previous.xArticle && !data.xArticle))) {
          data.bodyText = previous.bodyText
          data.bodyHtml = previous.bodyHtml
          data.bodyStatus = previous.bodyStatus
          if (previous.xArticle) {
            data.xArticle = previous.xArticle
            data.title = previous.title
          }
        }
      }
      const actualHash = contentHash(data)
      if (old?.hash === actualHash) {
        if (candidate.raw)
          this.run(
            'UPDATE articles SET data=? WHERE id=?',
            json({ ...parse(old.data), raw: candidate.raw }),
            old.id,
          )
        return { id: old.id, created: false, revised: false }
      }
      if (old) {
        this.run(
          "UPDATE articles SET data=?,hash=?,revision=revision+1,state='pending',error=NULL WHERE id=?",
          json(data),
          actualHash,
          old.id,
        )
        this.changed()
        return { id: old.id, created: false, revised: true }
      }
      const id = randomUUID()
      this.run(
        'INSERT INTO articles(id,source_id,identity,hash,data,discovered_at,published_at,timeline_at,backfill) VALUES (?,?,?,?,?,?,?,?,?)',
        id,
        source.id,
        identity,
        hash,
        json(data),
        discovered,
        timeline.publishedAt?.getTime() ?? null,
        timeline.timelineAt.getTime(),
        Number(timeline.backfill),
      )
      this.changed()
      return { id, created: true, revised: false }
    })
  }
  article(id) {
    const row = this.one(
      'SELECT a.*,n.output,n.run AS analysis_run,m.fact_id,m.manual,f.story_id,b.starred,b.read_at FROM articles a LEFT JOIN analyses n ON n.id=a.analysis_id LEFT JOIN members m ON m.article_id=a.id LEFT JOIN facts f ON f.id=m.fact_id LEFT JOIN bookmarks b ON b.article_id=a.id WHERE a.id=?',
      id,
    )
    return row
      ? {
          ...parse(row.data),
          ...row,
          originalTitle: parse(row.data).title,
          output: parse(row.output),
          analysisRun: parse(row.analysis_run),
          source: this.source(row.source_id),
        }
      : null
  }
  input(id) {
    const a = this.article(id)
    if (!a) return null
    return {
      ...a,
      title: a.originalTitle,
      publishedAt: a.publishedAt ? new Date(a.publishedAt) : null,
      discoveredAt: new Date(a.discovered_at),
      media: a.media ?? [],
      xPost: a.xPost ?? null,
      source: {
        name: a.source.name,
        kind: a.source.kind,
        tier: a.source.tier,
        firstParty: a.source.first_party,
        tags: a.source.tags,
        ownerEntityId: a.source.owner_entity_id,
        fetchesBody: Boolean(
          a.source.config.fetchPublicContent || a.source.config.detail || a.source.kind === 'web_list',
        ),
      },
    }
  }
  saveAnalysis(id, revision, run, output) {
    return this.transaction(() => {
      const analysis = this.run(
        'INSERT INTO analyses(article_id,revision,output,run,created_at) VALUES (?,?,?,?,?)',
        id,
        revision,
        json(output),
        json(run),
        this.now(),
      ).lastInsertRowid
      const fresh = this.one('SELECT revision FROM articles WHERE id=?', id)?.revision === revision
      if (fresh)
        this.run(
          'UPDATE articles SET analysis_id=?,state=?,error=NULL,visible_after=?,selected_at=CASE WHEN ? THEN coalesce(selected_at,?) ELSE NULL END WHERE id=?',
          Number(analysis),
          output.relevance === 'block' ? 'blocked' : output.relevance === 'unknown' ? 'waiting' : 'analyzed',
          this.now() + 180000,
          Number(output.selected),
          this.now(),
          id,
        )
      const ids = [
        run.prefilter.receiptId,
        ...(run.scores?.receiptIds ?? []),
        ...(run.writing?.receiptIds ?? []),
        ...(run.structure ? [run.structure.receiptId] : []),
      ]
      for (const receipt of ids) this.completeReceipt(receipt)
      this.changed()
      return { fresh, id: Number(analysis) }
    })
  }
  completeReceipt(id) {
    this.run(
      "UPDATE receipts SET status='completed',updated_at=? WHERE id=? AND status='received'",
      this.now(),
      id,
    )
  }
  enqueue(kind, payload, dedupe = kind + ':' + sha256(stableJson(payload)), at = this.now()) {
    const id = randomUUID()
    this.run(
      'INSERT OR IGNORE INTO jobs(id,kind,payload,dedupe,available_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?)',
      id,
      kind,
      json(payload),
      dedupe,
      at,
      this.now(),
      this.now(),
    )
    const row = this.one(
      "SELECT * FROM jobs WHERE dedupe=? AND status IN ('queued','running','waiting')",
      dedupe,
    )
    return this.job(row?.id ?? id)
  }
  job(id) {
    const row = this.one('SELECT * FROM jobs WHERE id=?', id)
    return row ? { ...row, payload: parse(row.payload), result: parse(row.result) } : null
  }
  claim(owner) {
    return this.transaction(() => {
      const job = this.one(
        "SELECT * FROM jobs WHERE status IN ('queued','waiting') AND available_at<=? AND (kind NOT IN ('group','consolidate') OR NOT EXISTS (SELECT 1 FROM jobs WHERE status='running' AND kind IN ('group','consolidate'))) ORDER BY CASE kind WHEN 'group' THEN 0 ELSE 1 END,created_at LIMIT 1",
        this.now(),
      )
      if (!job) return null
      this.run(
        "UPDATE jobs SET status='running',owner=?,lease_until=?,attempts=attempts+1,updated_at=? WHERE id=?",
        owner,
        this.now() + 900000,
        this.now(),
        job.id,
      )
      return this.job(job.id)
    })
  }
  finish(id, status, result = null, error = null, delay = 0, owner = null) {
    const updated = this.run(
      'UPDATE jobs SET status=?,result=?,error=?,available_at=?,lease_until=NULL,owner=NULL,updated_at=? WHERE id=? AND (? IS NULL OR owner=?)',
      status,
      json(result),
      error,
      this.now() + delay,
      this.now(),
      id,
      owner,
      owner,
    )
    if (updated.changes) this.changed()
    return updated.changes > 0
  }
  recover() {
    this.run(
      "UPDATE jobs SET status='queued',owner=NULL,lease_until=NULL WHERE status='running' AND lease_until<?",
      this.now(),
    )
  }
  close() {
    this.db.close()
  }
}
