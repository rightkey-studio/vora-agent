/** Rollback engine: stops new Host, detects post-cutover writes, exports delta if needed, and atomically restores snapshot. */
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { MigrationError, renameWithRetry, rmWithRetry, writeAtomicSync } from './lock.mjs'
import { copyTreeWithManifest, hashDirectories, isSecretPath, resolveManifestPath, verifySnapshot } from './snapshot.mjs'

function formatTimestamp(date = new Date()) {
  return date.toISOString().replaceAll(':', '-').replace(/\.\d{3}Z$/u, 'Z')
}

/**
 * Compute file-level delta between a baseline hash map and current live `{ U, H, P }` hashes.
 * @param {Record<string, { sha256: string, size: number }>} baseline Expected post-cutover hashes.
 * @param {Record<string, { sha256: string, size: number }>} current Current live hashes.
 * @returns {{ hasDelta: boolean, added: string[], modified: string[], deleted: string[] }}
 */
export function computeDelta(baseline, current) {
  const added = []
  const modified = []
  const deleted = []

  for (const [relPath, info] of Object.entries(current)) {
    if (!Object.hasOwn(baseline, relPath)) {
      added.push(relPath)
    } else if (baseline[relPath].sha256 !== info.sha256) {
      modified.push(relPath)
    }
  }
  for (const relPath of Object.keys(baseline)) {
    if (!Object.hasOwn(current, relPath)) {
      deleted.push(relPath)
    }
  }

  return {
    hasDelta: added.length > 0 || modified.length > 0 || deleted.length > 0,
    added: added.sort(),
    modified: modified.sort(),
    deleted: deleted.sort(),
  }
}

function exportDeltaFiles({ rootMap, backupDir, delta, timestamp }) {
  const deltaDir = join(backupDir, `delta-${timestamp}`)
  mkdirSync(deltaDir, { recursive: true, ...(process.platform !== 'win32' ? { mode: 0o700 } : {}) })

  const exported = []
  for (const relPosix of [...delta.added, ...delta.modified]) {
    const [prefix, ...rest] = relPosix.split('/')
    const base = rootMap[prefix]
    if (!base) continue
    const src = resolveManifestPath(base, rest.join('/'))
    if (!existsSync(src)) continue
    const dest = resolveManifestPath(deltaDir, relPosix)
    mkdirSync(dirname(dest), { recursive: true })
    copyFileSync(src, dest)
    if (process.platform !== 'win32' && isSecretPath(relPosix)) {
      chmodSync(dest, 0o600)
    }
    exported.push(relPosix)
  }

  writeAtomicSync(join(deltaDir, 'delta-manifest.json'), JSON.stringify({
    version: 1,
    exportedAt: new Date().toISOString(),
    added: delta.added,
    modified: delta.modified,
    deleted: delta.deleted,
    exportedFiles: exported,
  }, null, 2) + '\n', 0o600)

  return deltaDir
}

function swapDirectoryAtomically(targetDir, replacementDir, tempBackupDir) {
  const parent = dirname(targetDir)
  mkdirSync(parent, { recursive: true })
  const hadTarget = existsSync(targetDir)
  if (hadTarget) {
    renameWithRetry(targetDir, tempBackupDir)
  }
  try {
    renameWithRetry(replacementDir, targetDir)
  } catch (error) {
    // Restore original target if moving replacement into place failed.
    if (hadTarget && existsSync(tempBackupDir) && !existsSync(targetDir)) {
      try { renameWithRetry(tempBackupDir, targetDir) } catch { /* surface original error */ }
    }
    throw error
  }
}

/**
 * Roll back a migration to the verified backup snapshot.
 * - Always stops the new Host first (via `stopHost`).
 * - If no post-cutover writes occurred, restores snapshot atomically.
 * - If irreversible post-cutover writes occurred, exports delta to `<backupDir>/delta-<ts>/`
 *   and requires explicit `confirmOverwriteDelta: true` before restoring the old snapshot.
 * @param {object} options Rollback options.
 * @param {string} options.userDataDir Electron userData directory (`U`).
 * @param {string} options.homeDir DSH_HOME directory (`H`).
 * @param {string} options.pluginsDir DSH_PLUGINS_HOME directory (`P`).
 * @param {string} options.backupDir Backup snapshot directory.
 * @param {string} [options.journalPath] Path to `migration-journal.json`.
 * @param {Function} [options.stopHost] Async/sync callback that stops the running new Host before file operations.
 * @param {boolean} [options.confirmOverwriteDelta] Explicit user confirmation to overwrite post-cutover writes after delta export.
 * @returns {Promise<object>} Rollback result.
 */
export async function rollbackMigration({
  userDataDir,
  homeDir,
  pluginsDir,
  backupDir,
  journalPath,
  stopHost,
  confirmOverwriteDelta = false,
} = {}) {
  const U = resolve(userDataDir)
  const H = resolve(homeDir)
  const P = resolve(pluginsDir)
  const B = resolve(backupDir)

  // 1. Stop new Host before touching any files.
  let hostStopped = false
  if (typeof stopHost === 'function') {
    await stopHost()
    hostStopped = true
  }

  // 2. Verify backup snapshot integrity before restoring.
  const snapCheck = verifySnapshot(B)
  if (!snapCheck.ok) {
    throw new MigrationError('SNAPSHOT_CORRUPT', 'Backup snapshot failed SHA-256 verification; refusing rollback.', {
      details: { mismatches: snapCheck.mismatches },
    })
  }

  // 3. Load journal (if present) and compare current live files against postCutoverManifest.
  let journal = null
  if (journalPath && existsSync(journalPath)) {
    journal = JSON.parse(readFileSync(journalPath, 'utf8'))
  }
  const baseline = journal?.postCutoverManifest ?? snapCheck.manifest.files ?? {}
  const currentHashes = hashDirectories({ userDataDir: U, homeDir: H, pluginsDir: P })
  const delta = computeDelta(baseline, currentHashes)

  let deltaDir = null
  if (delta.hasDelta) {
    deltaDir = exportDeltaFiles({
      rootMap: { U, H, P },
      backupDir: B,
      delta,
      timestamp: formatTimestamp(),
    })
    if (!confirmOverwriteDelta) {
      return {
        ok: false,
        status: 'confirmation-required',
        hostStopped,
        deltaExported: true,
        deltaDir,
        delta,
        message: `Post-cutover writes detected (${delta.added.length} added, ${delta.modified.length} modified, ${delta.deleted.length} deleted). Delta exported to ${deltaDir}; re-run with confirmOverwriteDelta=true to restore the pre-migration snapshot.`,
      }
    }
  }

  // 4. Stage a clean restore copy from backupDir on the same parent volume as each target, then swap atomically.
  const stamp = formatTimestamp()
  const swapped = []
  const targets = [
    ['U', U],
    ['H', H],
    ['P', P],
  ]

  const stagingDirs = []
  const displacedDirs = []

  try {
    for (const [prefix, liveDir] of targets) {
      const stagedRestore = `${liveDir}.rollback-stage-${process.pid}-${stamp}`
      const displaced = `${liveDir}.rollback-old-${process.pid}-${stamp}`
      stagingDirs.push(stagedRestore)
      displacedDirs.push(displaced)
      copyTreeWithManifest(join(B, prefix), stagedRestore, prefix, { enforceSecrets: true })
      swapDirectoryAtomically(liveDir, stagedRestore, displaced)
      swapped.push({ prefix, liveDir, displaced })
    }
  } catch (error) {
    // Undo any swaps already completed so live dirs remain consistent.
    for (const item of swapped.reverse()) {
      if (existsSync(item.displaced)) {
        try {
          if (existsSync(item.liveDir)) rmWithRetry(item.liveDir, { recursive: true, force: true })
          renameWithRetry(item.displaced, item.liveDir)
        } catch { /* best effort */ }
      }
    }
    throw new MigrationError('ROLLBACK_SWAP_FAILED', `Failed during atomic snapshot restore: ${error.message}`, {
      cause: error,
    })
  } finally {
    for (const d of stagingDirs) {
      if (existsSync(d)) rmWithRetry(d, { recursive: true, force: true })
    }
  }

  // Clean up displaced directories after all swaps succeeded.
  for (const d of displacedDirs) {
    if (existsSync(d)) rmWithRetry(d, { recursive: true, force: true })
  }

  // 5. Verify restored files match snapshot manifest SHA-256.
  const restoredHashes = hashDirectories({ userDataDir: U, homeDir: H, pluginsDir: P })
  const restoreMismatches = []
  for (const [relPosix, expected] of Object.entries(snapCheck.manifest.files ?? {})) {
    if (restoredHashes[relPosix]?.sha256 !== expected.sha256) {
      restoreMismatches.push(relPosix)
    }
  }
  if (restoreMismatches.length > 0) {
    throw new MigrationError('ROLLBACK_VERIFY_FAILED', `Restored files failed SHA-256 verification (${restoreMismatches.length} mismatch(es))`, {
      details: { restoreMismatches },
    })
  }

  // 6. Update journal state to `rolled-back`.
  if (journalPath) {
    const nextJournal = {
      ...(journal ?? { version: 1 }),
      state: 'rolled-back',
      rolledBackAt: new Date().toISOString(),
      deltaDir,
      updatedAt: new Date().toISOString(),
    }
    writeAtomicSync(journalPath, JSON.stringify(nextJournal, null, 2) + '\n', 0o600)
  }

  return {
    ok: true,
    status: 'rolled-back',
    hostStopped,
    deltaExported: delta.hasDelta,
    deltaDir,
    delta,
    restoredFiles: Object.keys(snapCheck.manifest.files ?? {}).length,
  }
}
