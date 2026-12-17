/** Crash-safe user data migration engine (Vora 0.1.7 / 0.1.8 -> Independent Client). */
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stageConvert } from './convert.mjs'
import { inspectEnvironment } from './inventory.mjs'
import {
  acquireMigrationLock,
  MigrationError,
  renameWithRetry,
  rmWithRetry,
  writeAtomicSync,
} from './lock.mjs'
import { rollbackMigration } from './rollback.mjs'
import {
  copyTreeWithManifest,
  createSnapshot,
  hashDirectories,
  verifySnapshot,
} from './snapshot.mjs'
import { verifyMigration } from './verify.mjs'

export {
  acquireMigrationLock,
  createSnapshot,
  inspectEnvironment,
  MigrationError,
  rollbackMigration,
  stageConvert,
  verifyMigration,
  verifySnapshot,
}

export const MIGRATION_STATES = Object.freeze([
  'preflight',
  'locked',
  'snapshot',
  'staged-convert',
  'verified',
  'cutover',
  'committed',
  'rolled-back',
])

const JOURNAL_FILE = 'migration-journal.json'

function readJournal(journalPath) {
  if (!existsSync(journalPath)) return null
  return JSON.parse(readFileSync(journalPath, 'utf8'))
}

function saveJournal(journalPath, journal) {
  const updated = { ...journal, updatedAt: new Date().toISOString() }
  writeAtomicSync(journalPath, JSON.stringify(updated, null, 2) + '\n', 0o600)
  return updated
}

/**
 * Default production paths for macOS / Windows / Linux, honoring env overrides.
 * @param {object} [overrides] Explicit path overrides.
 * @returns {{ userDataDir: string, homeDir: string, pluginsDir: string, downloadsDir: string }}
 */
export function resolveDefaultPaths(overrides = {}) {
  const home = homedir()
  const defaultUserData =
    process.platform === 'darwin'
      ? join(home, 'Library', 'Application Support', 'Vora Agent')
      : process.platform === 'win32'
        ? join(process.env.APPDATA || join(home, 'AppData', 'Roaming'), 'Vora Agent')
        : join(process.env.XDG_CONFIG_HOME || join(home, '.config'), 'Vora Agent')

  return {
    userDataDir: resolve(overrides.userDataDir || defaultUserData),
    homeDir: resolve(overrides.homeDir || process.env.DSH_HOME || join(home, '.vora-agent')),
    pluginsDir: resolve(overrides.pluginsDir || process.env.DSH_PLUGINS_HOME || join(home, '.dsh-plugins')),
    downloadsDir: resolve(overrides.downloadsDir || join(home, 'Downloads')),
  }
}

function performDirectorySwap(prefix, liveDir, stagedSrcDir, displacedDir) {
  const parent = dirname(liveDir)
  mkdirSync(parent, { recursive: true })

  // Stage onto the same volume as liveDir so renameSync never hits EXDEV.
  const sameVolStage = `${liveDir}.migrate-stage-${process.pid}`
  if (existsSync(sameVolStage)) rmWithRetry(sameVolStage, { recursive: true, force: true })
  copyTreeWithManifest(stagedSrcDir, sameVolStage, prefix, { enforceSecrets: true })

  const hadLive = existsSync(liveDir)
  if (hadLive) {
    if (existsSync(displacedDir)) rmWithRetry(displacedDir, { recursive: true, force: true })
    renameWithRetry(liveDir, displacedDir)
  }
  try {
    renameWithRetry(sameVolStage, liveDir)
  } catch (error) {
    if (hadLive && existsSync(displacedDir) && !existsSync(liveDir)) {
      try { renameWithRetry(displacedDir, liveDir) } catch { /* surface original error */ }
    }
    if (existsSync(sameVolStage)) rmWithRetry(sameVolStage, { recursive: true, force: true })
    throw error
  }
}

/**
 * Run the crash-safe user data migration state machine:
 * `preflight -> locked -> snapshot -> staged-convert -> verified -> cutover -> committed`.
 * Resumes safely from `migration-journal.json` after mid-step crashes, and is idempotent on re-run.
 *
 * @param {object} options Migration options.
 * @param {string} options.userDataDir Electron userData directory (`U`).
 * @param {string} options.homeDir DSH_HOME directory (`H`).
 * @param {string} options.pluginsDir DSH_PLUGINS_HOME directory (`P`).
 * @param {string} [options.stateDir] Directory storing `migration-journal.json`, lockfile, backup, and staging dirs.
 * @param {string} [options.backupDir] Explicit backup snapshot directory (defaults to `<stateDir>/backup`).
 * @param {string} [options.runtimeDir] Optional packaged independent runtime directory.
 * @param {string} [options.downloadsDir] Optional authorized Downloads directory.
 * @param {Record<string, any>} [options.browserPrefs] Optional extracted browser preference map.
 * @param {string} [options.cwd] Optional original working directory for `.env` reference checks.
 * @param {boolean} [options.force] Re-run full conversion even if journal is already `committed`.
 * @param {Function} [options.statfs] Injectable statfs implementation for disk-space preflight tests.
 * @param {Function} [options.checkActiveHost] Injectable active-Host detector.
 * @param {Function} [options.onAfterStep] Optional hook `(stepName, journal) => void` for crash/resume testing.
 * @returns {Promise<object>} Migration execution result.
 */
export async function runMigration(options = {}) {
  const paths = resolveDefaultPaths(options)
  const U = paths.userDataDir
  const H = paths.homeDir
  const P = paths.pluginsDir
  const stateDir = resolve(options.stateDir || join(dirname(H), '.vora-migration'))
  const journalPath = join(stateDir, JOURNAL_FILE)
  const backupDir = resolve(options.backupDir || join(stateDir, 'backup'))
  const stageDir = join(stateDir, 'stage')

  mkdirSync(stateDir, { recursive: true, ...(process.platform !== 'win32' ? { mode: 0o700 } : {}) })

  // Fast idempotency check: if already committed and not forced, verify and return without mutating.
  const existingJournal = readJournal(journalPath)
  if (existingJournal?.state === 'committed' && !options.force) {
    const verification = verifyMigration({
      targetDirs: { userDataDir: U, homeDir: H, pluginsDir: P },
      backupDir: existingJournal.backupDir,
    })
    if (!verification.ok) {
      throw new MigrationError('ALREADY_COMMITTED_INVALID', 'Previously committed migration failed integrity verification.', {
        details: { errors: verification.errors },
      })
    }
    return {
      ok: true,
      status: 'already-committed',
      idempotent: true,
      journalPath,
      backupDir: existingJournal.backupDir,
      verification,
      journal: existingJournal,
    }
  }

  const resumingFromCutover = existingJournal?.state === 'cutover'
  const resumingFromVerified = existingJournal?.state === 'verified'
  const resumingFromStaged = existingJournal?.state === 'staged-convert'
  const resumingFromSnapshot = existingJournal?.state === 'snapshot'

  // Step 1: Preflight inventory (skip full re-inspection if already mid-cutover).
  let inventory = null
  if (!resumingFromCutover) {
    inventory = await inspectEnvironment({
      userDataDir: U,
      homeDir: H,
      pluginsDir: P,
      backupDir,
      runtimeDir: options.runtimeDir,
      downloadsDir: paths.downloadsDir,
      statfs: options.statfs,
    })
    if (!inventory.ok) {
      const primary = inventory.blockingIssues[0]
      throw new MigrationError(
        primary?.code ?? 'PREFLIGHT_FAILED',
        primary?.detail ?? 'Migration preflight failed with blocking issues.',
        { details: { blockingIssues: inventory.blockingIssues, warnings: inventory.warnings } },
      )
    }
  }

  let journal = existingJournal && existingJournal.state !== 'committed' && existingJournal.state !== 'rolled-back'
    ? existingJournal
    : {
        version: 1,
        state: 'preflight',
        createdAt: new Date().toISOString(),
        paths: { U, H, P },
        backupDir,
        stageDir,
        cutoverSteps: { U: 'pending', H: 'pending', P: 'pending' },
      }

  if (journal.state === 'preflight') {
    journal = saveJournal(journalPath, journal)
    if (options.onAfterStep) await options.onAfterStep('preflight', journal)
  }

  // Step 2: Acquire exclusive lock + active Host / pending-op guard.
  const lock = acquireMigrationLock({
    lockDir: stateDir,
    userDataDir: U,
    homeDir: H,
    checkActiveHost: options.checkActiveHost,
  })

  try {
    if (journal.state === 'preflight') {
      journal = saveJournal(journalPath, { ...journal, state: 'locked', lockAcquiredAt: lock.acquiredAt })
      if (options.onAfterStep) await options.onAfterStep('locked', journal)
    }

    // Step 3: Consistent backup snapshot (or reuse verified snapshot on crash resume).
    let snapshotManifest = null
    const canReuseSnapshot =
      (resumingFromSnapshot || resumingFromStaged || resumingFromVerified || resumingFromCutover) &&
      existsSync(join(journal.backupDir, 'snapshot-manifest.json'))

    if (canReuseSnapshot) {
      const snapCheck = verifySnapshot(journal.backupDir)
      if (snapCheck.ok) {
        snapshotManifest = snapCheck.manifest
      }
    }

    if (!snapshotManifest) {
      if (existsSync(backupDir)) rmWithRetry(backupDir, { recursive: true, force: true })
      snapshotManifest = createSnapshot({
        userDataDir: U,
        homeDir: H,
        pluginsDir: P,
        backupDir,
        inventory,
      })
      const snapCheck = verifySnapshot(backupDir)
      if (!snapCheck.ok) {
        throw new MigrationError('SNAPSHOT_VERIFY_FAILED', 'Snapshot failed post-creation SHA-256 verification.', {
          details: { mismatches: snapCheck.mismatches },
        })
      }
      journal = saveJournal(journalPath, {
        ...journal,
        state: 'snapshot',
        backupDir,
        snapshotFileCount: snapshotManifest.fileCount,
      })
      if (options.onAfterStep) await options.onAfterStep('snapshot', journal)
    }

    // Step 4: Staged copy conversion (never mutates live dirs).
    let conversionReport = null
    const canReuseStage =
      (resumingFromStaged || resumingFromVerified || resumingFromCutover) &&
      existsSync(join(journal.stageDir, 'conversion-report.json'))

    if (canReuseStage) {
      conversionReport = JSON.parse(readFileSync(join(journal.stageDir, 'conversion-report.json'), 'utf8'))
    } else {
      conversionReport = stageConvert({
        backupDir: journal.backupDir,
        stageDir: journal.stageDir,
        inventory,
        runtimeDir: options.runtimeDir,
        browserPrefs: options.browserPrefs,
        downloadsDir: paths.downloadsDir,
        cwd: options.cwd,
        platform: options.platform,
      })
      journal = saveJournal(journalPath, {
        ...journal,
        state: 'staged-convert',
        conflicts: conversionReport.conflicts,
        warnings: conversionReport.warnings,
      })
      if (options.onAfterStep) await options.onAfterStep('staged-convert', journal)
    }

    // Step 5: Post-convert verification on staged dirs.
    let verification = null
    if (!resumingFromVerified && !resumingFromCutover) {
      verification = verifyMigration({
        targetDirs: {
          userDataDir: join(journal.stageDir, 'U'),
          homeDir: join(journal.stageDir, 'H'),
          pluginsDir: join(journal.stageDir, 'P'),
        },
        backupDir: journal.backupDir,
      })
      if (!verification.ok) {
        throw new MigrationError('VERIFY_FAILED', 'Staged migration failed verification before cutover.', {
          details: { errors: verification.errors, checks: verification.checks },
        })
      }
      journal = saveJournal(journalPath, {
        ...journal,
        state: 'verified',
        counts: verification.counts,
      })
      if (options.onAfterStep) await options.onAfterStep('verified', journal)
    }

    // Step 6: Atomic cutover per directory with per-step journal checkpoints.
    // Displaced directories live beside each liveDir on the same volume so rename never hits EXDEV.
    if (journal.state !== 'cutover') {
      journal = saveJournal(journalPath, {
        ...journal,
        state: 'cutover',
        cutoverSteps: journal.cutoverSteps ?? { U: 'pending', H: 'pending', P: 'pending' },
        displacedDirs: journal.displacedDirs ?? {},
      })
    }

    const swapPlan = [
      ['U', U],
      ['H', H],
      ['P', P],
    ]
    const swappedThisRun = []

    try {
      for (const [prefix, liveDir] of swapPlan) {
        if (journal.cutoverSteps[prefix] === 'done') continue
        const stagedSrc = join(journal.stageDir, prefix)
        const displacedDir = `${liveDir}.migrate-old-${process.pid}`
        performDirectorySwap(prefix, liveDir, stagedSrc, displacedDir)
        swappedThisRun.push({ prefix, liveDir, displacedDir })
        journal = saveJournal(journalPath, {
          ...journal,
          cutoverSteps: { ...journal.cutoverSteps, [prefix]: 'done' },
          displacedDirs: { ...(journal.displacedDirs ?? {}), [prefix]: displacedDir },
        })
        if (options.onAfterStep) await options.onAfterStep(`cutover:${prefix}`, journal)
      }
    } catch (error) {
      // If a real I/O error occurred (not a simulated crash test throwing from onAfterStep), revert swaps.
      if (!error?.isSimulatedCrash) {
        for (const item of swappedThisRun.reverse()) {
          if (existsSync(item.displacedDir)) {
            try {
              if (existsSync(item.liveDir)) rmWithRetry(item.liveDir, { recursive: true, force: true })
              renameWithRetry(item.displacedDir, item.liveDir)
            } catch { /* best-effort restore */ }
          }
        }
      }
      throw error
    }

    // Step 7: Post-cutover verification + commit journal with postCutoverManifest for rollback delta detection.
    const liveVerification = verifyMigration({
      targetDirs: { userDataDir: U, homeDir: H, pluginsDir: P },
      backupDir: journal.backupDir,
    })
    if (!liveVerification.ok) {
      throw new MigrationError('POST_CUTOVER_VERIFY_FAILED', 'Post-cutover live directory verification failed.', {
        details: { errors: liveVerification.errors },
      })
    }

    const postCutoverManifest = hashDirectories({ userDataDir: U, homeDir: H, pluginsDir: P })
    const displacedToClean = Object.values(journal.displacedDirs ?? {})
    journal = saveJournal(journalPath, {
      ...journal,
      state: 'committed',
      committedAt: new Date().toISOString(),
      postCutoverManifest,
      counts: liveVerification.counts,
    })

    // Cleanup temporary stage and sibling displaced directories (keep backupDir for rollback!).
    if (existsSync(journal.stageDir)) rmWithRetry(journal.stageDir, { recursive: true, force: true })
    for (const displacedDir of displacedToClean) {
      if (existsSync(displacedDir)) rmWithRetry(displacedDir, { recursive: true, force: true })
    }

    if (options.onAfterStep) await options.onAfterStep('committed', journal)

    return {
      ok: true,
      status: 'committed',
      idempotent: false,
      journalPath,
      backupDir: journal.backupDir,
      inventory,
      conversionReport,
      verification: liveVerification,
      journal,
    }
  } finally {
    lock.release()
  }
}

function parseCliArgs(argv) {
  const command = argv[0]
  const opts = {}
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--home') opts.homeDir = argv[++i]
    else if (arg === '--plugins') opts.pluginsDir = argv[++i]
    else if (arg === '--user-data') opts.userDataDir = argv[++i]
    else if (arg === '--state') opts.stateDir = argv[++i]
    else if (arg === '--backup') opts.backupDir = argv[++i]
    else if (arg === '--runtime') opts.runtimeDir = argv[++i]
    else if (arg === '--downloads') opts.downloadsDir = argv[++i]
    else if (arg === '--force') opts.force = true
    else if (arg === '--confirm-delta') opts.confirmOverwriteDelta = true
  }
  return { command, opts }
}

async function runCli() {
  const { command, opts } = parseCliArgs(process.argv.slice(2))
  const paths = resolveDefaultPaths(opts)
  const stateDir = resolve(opts.stateDir || join(dirname(paths.homeDir), '.vora-migration'))
  const backupDir = resolve(opts.backupDir || join(stateDir, 'backup'))
  const journalPath = join(stateDir, JOURNAL_FILE)

  try {
    if (command === 'inspect') {
      const report = await inspectEnvironment({ ...paths, backupDir, runtimeDir: opts.runtimeDir })
      console.log(JSON.stringify(report, null, 2))
      process.exitCode = report.ok ? 0 : 1
    } else if (command === 'migrate') {
      const result = await runMigration({ ...paths, stateDir, backupDir, runtimeDir: opts.runtimeDir, force: opts.force })
      console.log(JSON.stringify({ ok: result.ok, status: result.status, backupDir: result.backupDir, journalPath: result.journalPath }, null, 2))
    } else if (command === 'verify') {
      const result = verifyMigration({ targetDirs: paths, backupDir })
      console.log(JSON.stringify(result, null, 2))
      process.exitCode = result.ok ? 0 : 1
    } else if (command === 'rollback') {
      const result = await rollbackMigration({
        ...paths,
        backupDir,
        journalPath,
        confirmOverwriteDelta: Boolean(opts.confirmOverwriteDelta),
      })
      console.log(JSON.stringify(result, null, 2))
      process.exitCode = result.ok ? 0 : 2
    } else {
      console.error('Usage: node index.mjs <inspect|migrate|verify|rollback> [--home <H>] [--plugins <P>] [--user-data <U>] [--state <dir>] [--backup <dir>] [--runtime <dir>] [--force] [--confirm-delta]')
      process.exitCode = 1
    }
  } catch (error) {
    console.error(JSON.stringify({ ok: false, code: error?.code ?? 'MIGRATION_ERROR', message: error?.message, details: error?.details ?? null }, null, 2))
    process.exitCode = 1
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  await runCli()
}
