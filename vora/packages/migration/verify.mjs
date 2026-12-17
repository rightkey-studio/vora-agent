/** Post-convert and post-cutover verification: SHA-256, SQLite PRAGMAs, referential integrity, and zero duplicates. */
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { SQLITE_SPECS } from './inventory.mjs'
import { isSecretPath, resolveManifestPath, sha256File } from './snapshot.mjs'

// Paths intentionally created, modified, or cleared during staged conversion.
const CONVERTED_PATH_PATTERNS = [
  /^U\/desktop\/settings\.json$/u,
  /^U\/desktop\/migrated-browser-prefs\.json$/u,
  /^U\/desktop\/locale-cache(?:\/|$)/u,
  /^H\/profiles\/vora-desktop(?:\/|$)/u,
  /^P\/inspiration(?:\/|$)/u,
]

function isExpectedConvertedPath(relPosix) {
  return CONVERTED_PATH_PATTERNS.some(re => re.test(relPosix))
}

function checkSqliteIntegrity(dbPath, spec) {
  if (!existsSync(dbPath)) return { exists: false, ok: true, counts: {} }
  const stat = lstatSync(dbPath)
  if (!stat.isFile() || stat.isSymbolicLink()) {
    return { exists: true, ok: false, error: 'SQLite file is not a regular file' }
  }
  if (stat.size === 0) return { exists: true, ok: true, empty: true, counts: {} }

  let db
  try {
    db = new DatabaseSync(dbPath, { readOnly: true })
    const integrity = db.prepare('PRAGMA integrity_check').all()
    if (integrity.length !== 1 || integrity[0]?.integrity_check !== 'ok') {
      return { exists: true, ok: false, error: `PRAGMA integrity_check failed: ${JSON.stringify(integrity)}` }
    }
    const fk = db.prepare('PRAGMA foreign_key_check').all()
    if (fk.length > 0) {
      return { exists: true, ok: false, error: `PRAGMA foreign_key_check failed with ${fk.length} violation(s)` }
    }
    const appId = Number(db.prepare('PRAGMA application_id').get()?.application_id ?? 0)
    const userVersion = Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0)
    if (spec.applicationId && appId !== 0 && appId !== spec.applicationId) {
      return { exists: true, ok: false, error: `Unexpected application_id ${appId} (expected ${spec.applicationId})` }
    }
    if (spec.maxUserVersion && userVersion > spec.maxUserVersion) {
      return { exists: true, ok: false, error: `Unsupported user_version ${userVersion}` }
    }

    const counts = {}
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()
    for (const row of tables) {
      counts[row.name] = Number(db.prepare(`SELECT count(*) AS n FROM "${row.name}"`).get()?.n ?? 0)
    }

    return { exists: true, ok: true, applicationId: appId, userVersion, counts }
  } catch (error) {
    return { exists: true, ok: false, error: error?.message ?? String(error) }
  } finally {
    try { db?.close() } catch { /* ignore */ }
  }
}

/**
 * Verify task <-> session <-> partner <-> route referential integrity and zero duplicate objects
 * inside `P/assistant/partners.db`.
 * @param {string} dbPath Path to partners.db.
 * @returns {{ ok: boolean, errors: string[], stats: object }} Integrity report.
 */
export function verifyAssistantIntegrity(dbPath) {
  if (!existsSync(dbPath)) return { ok: true, errors: [], stats: { present: false } }
  const errors = []
  let db
  try {
    db = new DatabaseSync(dbPath, { readOnly: true })
    const tables = new Set(
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(r => r.name),
    )
    if (!tables.has('sessions') || !tables.has('partner_profiles')) {
      return { ok: true, errors: [], stats: { present: true, emptySchema: true } }
    }

    // 1. Every task must reference an existing session.
    let taskCount = 0
    if (tables.has('tasks')) {
      taskCount = Number(db.prepare('SELECT count(*) AS n FROM tasks').get().n)
      const orphanTasks = db.prepare('SELECT t.session_id FROM tasks t LEFT JOIN sessions s ON s.id = t.session_id WHERE s.id IS NULL').all()
      if (orphanTasks.length > 0) {
        errors.push(`Found ${orphanTasks.length} task(s) referencing missing session(s)`)
      }
      const dupTasks = db.prepare('SELECT session_id, count(*) AS c FROM tasks GROUP BY session_id HAVING c > 1').all()
      if (dupTasks.length > 0) {
        errors.push(`Found ${dupTasks.length} duplicate task session_id(s)`)
      }
    }

    // 2. Every non-deleting partner must have valid canonical_session_id, matching canonical link, and version row.
    const partners = db.prepare("SELECT id, canonical_session_id, current_version FROM partner_profiles WHERE status != 'deleting'").all()
    for (const p of partners) {
      if (p.canonical_session_id) {
        const sess = db.prepare('SELECT id FROM sessions WHERE id = ?').get(p.canonical_session_id)
        if (!sess) {
          errors.push(`Partner ${p.id} canonical_session_id ${p.canonical_session_id} does not exist in sessions`)
        }
        if (tables.has('partner_session_links')) {
          const link = db.prepare(
            "SELECT 1 FROM partner_session_links WHERE partner_id = ? AND session_id = ? AND role = 'canonical'",
          ).get(p.id, p.canonical_session_id)
          if (!link) {
            errors.push(`Partner ${p.id} missing canonical link for session ${p.canonical_session_id}`)
          }
        }
      }
      if (tables.has('partner_profile_versions')) {
        const ver = db.prepare(
          'SELECT 1 FROM partner_profile_versions WHERE partner_id = ? AND version = ?',
        ).get(p.id, p.current_version)
        if (!ver) {
          errors.push(`Partner ${p.id} missing version row ${p.current_version}`)
        }
      }
    }

    // 3. Every session route_json must parse as an object with engine; engine_session_id must have engine and no duplicates.
    const sessions = db.prepare('SELECT id, engine, engine_session_id, route_json FROM sessions').all()
    const seenEngineHandles = new Set()
    for (const s of sessions) {
      if (s.route_json !== null && s.route_json !== undefined) {
        try {
          const route = JSON.parse(s.route_json)
          if (!route || typeof route !== 'object' || Array.isArray(route) || !route.engine) {
            errors.push(`Session ${s.id} has invalid route_json (missing engine)`)
          }
        } catch {
          errors.push(`Session ${s.id} has unparseable route_json`)
        }
      }
      if (s.engine_session_id) {
        if (!s.engine) {
          errors.push(`Session ${s.id} has engine_session_id without engine`)
        } else {
          const handleKey = `${s.engine}:${s.engine_session_id}`
          if (seenEngineHandles.has(handleKey)) {
            errors.push(`Duplicate engine session handle ${handleKey}`)
          }
          seenEngineHandles.add(handleKey)
        }
      }
    }

    return {
      ok: errors.length === 0,
      errors,
      stats: { present: true, partners: partners.length, sessions: sessions.length, tasks: taskCount },
    }
  } catch (error) {
    return { ok: false, errors: [error?.message ?? String(error)], stats: { present: true } }
  } finally {
    try { db?.close() } catch { /* ignore */ }
  }
}

/**
 * Verify staged or live target directories against backup snapshot and structural invariants.
 * @param {object} options Verification options.
 * @param {{ userDataDir: string, homeDir: string, pluginsDir: string }} options.targetDirs Directories to verify.
 * @param {string} [options.backupDir] Backup snapshot directory for SHA-256 and count baselines.
 * @returns {{ ok: boolean, errors: string[], checks: object, counts: object }} Verification report.
 */
export function verifyMigration({ targetDirs, backupDir } = {}) {
  const U = resolve(targetDirs.userDataDir)
  const H = resolve(targetDirs.homeDir)
  const P = resolve(targetDirs.pluginsDir)
  const errors = []
  const checks = {}
  const counts = {}

  const rootMap = { U, H, P }

  // 1. SHA-256 verification of unmodified files against snapshot manifest.
  if (backupDir && existsSync(join(backupDir, 'snapshot-manifest.json'))) {
    const manifest = JSON.parse(readFileSync(join(backupDir, 'snapshot-manifest.json'), 'utf8'))
    let verifiedCount = 0
    let mismatchCount = 0
    for (const [relPosix, expected] of Object.entries(manifest.files ?? {})) {
      if (isExpectedConvertedPath(relPosix)) continue
      const [prefix, ...rest] = relPosix.split('/')
      const base = rootMap[prefix]
      if (!base) continue
      let targetPath
      try {
        targetPath = resolveManifestPath(base, rest.join('/'))
      } catch {
        mismatchCount += 1
        errors.push(`Unsafe manifest path escapes target root: ${relPosix}`)
        continue
      }
      if (!existsSync(targetPath)) {
        mismatchCount += 1
        errors.push(`Missing preserved file after conversion: ${relPosix}`)
        continue
      }
      const actualHash = sha256File(targetPath)
      if (actualHash !== expected.sha256) {
        mismatchCount += 1
        errors.push(`SHA-256 mismatch on preserved file ${relPosix}`)
        continue
      }
      if (process.platform !== 'win32' && isSecretPath(relPosix)) {
        const mode = lstatSync(targetPath).mode & 0o777
        if (mode !== 0o600) {
          errors.push(`Secret file ${relPosix} has mode ${mode.toString(8)}, expected 600`)
        }
      }
      verifiedCount += 1
    }
    checks.sha256 = { ok: mismatchCount === 0, verifiedCount, mismatchCount }
  }

  // 2. SQLite PRAGMA integrity_check, foreign_key_check, application_id, user_version, and row count parity.
  checks.sqlite = {}
  for (const [key, spec] of Object.entries(SQLITE_SPECS)) {
    const targetDb = join(P, spec.relPath)
    const res = checkSqliteIntegrity(targetDb, spec)
    checks.sqlite[key] = res
    counts[key] = res.counts ?? {}
    if (!res.ok) {
      errors.push(`SQLite verification failed for ${key}: ${res.error}`)
      continue
    }
    // Compare counts against backup snapshot to guarantee zero duplicates and zero loss.
    if (backupDir && res.exists && !res.empty) {
      const backupDb = join(backupDir, 'P', spec.relPath)
      if (existsSync(backupDb)) {
        const backupRes = checkSqliteIntegrity(backupDb, spec)
        if (backupRes.ok && backupRes.counts) {
          for (const [table, beforeCount] of Object.entries(backupRes.counts)) {
            const afterCount = res.counts[table] ?? 0
            if (afterCount !== beforeCount) {
              errors.push(`Row count drift in ${key}.${table}: before=${beforeCount}, after=${afterCount}`)
            }
          }
        }
      }
    }
  }

  // 3. Task <-> session <-> partner <-> route referential integrity.
  const assistantCheck = verifyAssistantIntegrity(join(P, SQLITE_SPECS.assistant.relPath))
  checks.assistantReferential = assistantCheck
  if (!assistantCheck.ok) {
    errors.push(...assistantCheck.errors)
  }

  // 4. Managed profile `H/profiles/vora-desktop` validity & zero duplicate bundles/approvals.
  const profilePkgPath = join(H, 'profiles', 'vora-desktop', 'package.json')
  if (!existsSync(profilePkgPath)) {
    errors.push('Managed profile H/profiles/vora-desktop/package.json was not created')
    checks.profile = { ok: false }
  } else {
    try {
      const pkg = JSON.parse(readFileSync(profilePkgPath, 'utf8'))
      const bundles = pkg?.dsh?.profile?.bundles ?? []
      const approved = pkg?.voraApproved ?? []
      const dupBundles = bundles.length !== new Set(bundles).size
      const dupApproved = approved.length !== new Set(approved.map(a => a?.name)).size
      if (dupBundles) errors.push('Duplicate bundle names detected in H/profiles/vora-desktop/package.json')
      if (dupApproved) errors.push('Duplicate voraApproved entries detected in H/profiles/vora-desktop/package.json')
      checks.profile = {
        ok: !dupBundles && !dupApproved && bundles.length > 0,
        bundleCount: bundles.length,
        approvedCount: approved.length,
      }
    } catch (error) {
      errors.push(`Invalid H/profiles/vora-desktop/package.json: ${error.message}`)
      checks.profile = { ok: false }
    }
  }

  return { ok: errors.length === 0, errors, checks, counts }
}
