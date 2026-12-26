/** Consistent backup snapshot with SQLite WAL checkpoint, 0600 secret modes, and SHA-256 manifest. */
import { createHash } from 'node:crypto'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
} from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { isPathInside } from './inventory.mjs'
import { MigrationError, writeAtomicSync } from './lock.mjs'

const SECRET_FILENAMES = new Set([
  '.credentials.yaml',
  '.env',
  'config.json',
  'session.json',
  'device.json',
  'guest.json',
  'login-methods.json',
])

const TRANSIENT_USERDATA_DIRS = new Set([
  'Cache',
  'Code Cache',
  'GPUCache',
  'GPUPersistentCache',
  'DawnCache',
  'DawnGraphiteCache',
  'DawnWebGPUCache',
  'Crashpad',
  'ShaderCache',
  'GrShaderCache',
])

/**
 * Determine whether a file must enforce 0o600 permissions on POSIX.
 * @param {string} relPosixPath Relative POSIX path.
 * @returns {boolean} True when secret mode applies.
 */
export function isSecretPath(relPosixPath) {
  const base = basename(relPosixPath)
  if (SECRET_FILENAMES.has(base)) return true
  if (relPosixPath.startsWith('P/vora/') && base.endsWith('.json')) return true
  return false
}

/**
 * Compute SHA-256 hex digest of a file.
 * @param {string} filePath Absolute file path.
 * @returns {string} Hex SHA-256 digest.
 */
export function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex')
}

/**
 * Flush SQLite WAL frames into the main database file before copying.
 * @param {string} dbPath Absolute path to a SQLite database file.
 * @returns {{ checkpointed: boolean, path: string, reason?: string }} Checkpoint status.
 */
export function checkpointSqlite(dbPath) {
  if (!existsSync(dbPath)) return { checkpointed: false, path: dbPath, reason: 'missing' }
  const stat = lstatSync(dbPath)
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size === 0) {
    return { checkpointed: false, path: dbPath, reason: 'empty-or-non-file' }
  }
  let db
  try {
    db = new DatabaseSync(dbPath)
    db.exec('PRAGMA busy_timeout = 5000;')
    const modeRow = db.prepare('PRAGMA journal_mode').get()
    if (String(modeRow?.journal_mode ?? '').toLowerCase() === 'wal') {
      db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').all()
    }
    return { checkpointed: true, path: dbPath }
  } catch (error) {
    throw new MigrationError('SQLITE_CHECKPOINT_FAILED', `Failed to checkpoint SQLite database ${dbPath}: ${error.message}`, {
      details: { path: dbPath },
      cause: error,
    })
  } finally {
    try { db?.close() } catch { /* ignore */ }
  }
}

// `skip` names directories right under the root whose databases are not opened; they are copied as they lie.
function findSqliteFiles(rootDir, skip = []) {
  const found = []
  function walk(dir, depth) {
    if (depth > 16 || !existsSync(dir)) return
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      const stat = lstatSync(full)
      if (stat.isSymbolicLink()) continue
      if (stat.isDirectory()) {
        if (entry.name === 'node_modules' || (depth === 0 && skip.includes(entry.name))) continue
        walk(full, depth + 1)
      } else if (stat.isFile() && /\.(?:sqlite|sqlite3|db)$/iu.test(entry.name)) {
        found.push(full)
      }
    }
  }
  walk(rootDir, 0)
  return found
}

/**
 * Copy a directory tree while preserving POSIX modes, enforcing 0o600 on secret files,
 * skipping symlinks (recording them instead of copying unauthorized directories),
 * and recording SHA-256 digests of every copied file.
 * @param {string} srcRoot Source directory.
 * @param {string} destRoot Destination directory.
 * @param {string} prefix Manifest prefix (e.g. 'U', 'H', 'P').
 * @param {object} [options] Copy options.
 * @returns {{ files: Record<string, { sha256: string, size: number, mode: number }>, skippedSymlinks: Array<{ relPath: string, target: string | null }>, totalBytes: number }}
 */
export function copyTreeWithManifest(srcRoot, destRoot, prefix, { skipTopLevel = new Set(), enforceSecrets = true } = {}) {
  const files = {}
  const skippedSymlinks = []
  let totalBytes = 0

  mkdirSync(destRoot, { recursive: true, ...(process.platform !== 'win32' ? { mode: 0o700 } : {}) })
  if (!existsSync(srcRoot)) return { files, skippedSymlinks, totalBytes }

  function walk(relParts, depth) {
    if (depth > 32) return
    const srcDir = relParts.length ? join(srcRoot, ...relParts) : srcRoot
    const destDir = relParts.length ? join(destRoot, ...relParts) : destRoot
    mkdirSync(destDir, { recursive: true })

    for (const name of readdirSync(srcDir).sort()) {
      if (depth === 0 && skipTopLevel.has(name)) continue
      const srcPath = join(srcDir, name)
      const destPath = join(destDir, name)
      const stat = lstatSync(srcPath)
      const relPosix = [prefix, ...relParts, name].join('/')

      if (stat.isSymbolicLink()) {
        let target = null
        try { target = readlinkSync(srcPath) } catch { /* ignore */ }
        skippedSymlinks.push({ relPath: relPosix, target })
        continue
      }

      if (stat.isDirectory()) {
        mkdirSync(destPath, { recursive: true, ...(process.platform !== 'win32' ? { mode: 0o700 } : {}) })
        walk([...relParts, name], depth + 1)
        if (process.platform !== 'win32') {
          try { chmodSync(destPath, stat.mode & 0o777) } catch { /* ignore */ }
        }
      } else if (stat.isFile()) {
        copyFileSync(srcPath, destPath)
        let finalMode = stat.mode & 0o777
        if (process.platform !== 'win32') {
          if (enforceSecrets && isSecretPath(relPosix)) {
            finalMode = 0o600
          }
          chmodSync(destPath, finalMode)
        }
        const sha256 = sha256File(destPath)
        files[relPosix] = { sha256, size: stat.size, mode: finalMode }
        totalBytes += stat.size
      }
    }
  }

  walk([], 0)
  return { files, skippedSymlinks, totalBytes }
}

/**
 * Hash every regular file under `{ U, H, P }` without copying.
 * @param {{ userDataDir: string, homeDir: string, pluginsDir: string }} dirs Target directories.
 * @param {object} [options] Options.
 * @returns {Record<string, { sha256: string, size: number }>} Map of relative POSIX path to digest/size.
 */
export function hashDirectories({ userDataDir, homeDir, pluginsDir }, { skipFiles = new Set() } = {}) {
  const result = {}
  const roots = [
    ['U', userDataDir, TRANSIENT_USERDATA_DIRS],
    ['H', homeDir, new Set()],
    ['P', pluginsDir, new Set()],
  ]

  for (const [prefix, rootDir, skipTop] of roots) {
    if (!rootDir || !existsSync(rootDir)) continue
    const walk = (relParts, depth) => {
      if (depth > 32) return
      const dir = relParts.length ? join(rootDir, ...relParts) : rootDir
      for (const name of readdirSync(dir).sort()) {
        if (depth === 0 && skipTop.has(name)) continue
        const full = join(dir, name)
        const stat = lstatSync(full)
        if (stat.isSymbolicLink()) continue
        const relPosix = [prefix, ...relParts, name].join('/')
        if (skipFiles.has(relPosix)) continue
        if (stat.isDirectory()) {
          walk([...relParts, name], depth + 1)
        } else if (stat.isFile()) {
          result[relPosix] = { sha256: sha256File(full), size: stat.size }
        }
      }
    }
    walk([], 0)
  }

  return result
}

/**
 * Create a consistent, SHA-256 verified backup snapshot of U, H, and P.
 * @param {object} options Snapshot options.
 * @param {string} options.userDataDir Electron userData directory (`U`).
 * @param {string} options.homeDir DSH_HOME directory (`H`).
 * @param {string} options.pluginsDir DSH_PLUGINS_HOME directory (`P`).
 * @param {string} options.backupDir Destination backup directory.
 * @param {object} [options.inventory] Optional InventoryReport for external path registration.
 * @returns {object} Written snapshot manifest.
 */
export function createSnapshot({ userDataDir, homeDir, pluginsDir, backupDir, inventory } = {}) {
  const U = resolve(userDataDir)
  const H = resolve(homeDir)
  const P = resolve(pluginsDir)
  const B = resolve(backupDir)

  mkdirSync(B, { recursive: true, ...(process.platform !== 'win32' ? { mode: 0o700 } : {}) })

  // Checkpoint all SQLite WALs in H and P before copying.
  const sqliteFiles = [...findSqliteFiles(H), ...findSqliteFiles(P, ['workbench'])]
  const checkpoints = sqliteFiles.map(dbPath => checkpointSqlite(dbPath))

  const files = {}
  const skippedSymlinks = []
  let totalBytes = 0

  for (const [prefix, src, skipTop] of [
    ['U', U, TRANSIENT_USERDATA_DIRS],
    ['H', H, new Set()],
    ['P', P, new Set()],
  ]) {
    const res = copyTreeWithManifest(src, join(B, prefix), prefix, {
      skipTopLevel: skipTop,
      enforceSecrets: true,
    })
    Object.assign(files, res.files)
    skippedSymlinks.push(...res.skippedSymlinks)
    totalBytes += res.totalBytes
  }

  const externalReferences = [
    ...(inventory?.externalReferences ?? []),
    ...skippedSymlinks.map(s => ({ kind: 'symlink', relPath: s.relPath, target: s.target })),
  ]

  const manifest = {
    version: 1,
    createdAt: new Date().toISOString(),
    sourcePaths: { U, H, P },
    checkpoints,
    totalBytes,
    fileCount: Object.keys(files).length,
    files,
    externalReferences,
  }

  writeAtomicSync(join(B, 'snapshot-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 0o600)
  return manifest
}

/**
 * Safely resolve a relative POSIX manifest path under `rootDir`, rejecting path traversal.
 * @param {string} rootDir Containing root directory.
 * @param {string} relPosix Relative POSIX path from a manifest.
 * @returns {string} Resolved path verified to stay inside `rootDir`.
 */
export function resolveManifestPath(rootDir, relPosix) {
  if (typeof relPosix !== 'string' || !relPosix || relPosix.includes('\0') || relPosix.startsWith('/')) {
    throw new MigrationError('PATH_TRAVERSAL', `Invalid manifest path: ${String(relPosix)}`)
  }
  const parts = relPosix.split('/')
  if (parts.some(p => p === '' || p === '.' || p === '..' || p.includes('\\') || p.includes(':'))) {
    throw new MigrationError('PATH_TRAVERSAL', `Unsafe manifest path segment: ${relPosix}`)
  }
  const resolved = resolve(rootDir, ...parts)
  if (!isPathInside(rootDir, resolved)) {
    throw new MigrationError('PATH_TRAVERSAL', `Manifest path escapes root: ${relPosix}`)
  }
  return resolved
}

/**
 * Verify every file in a snapshot backup directory against its `snapshot-manifest.json`.
 * @param {string} backupDir Snapshot directory.
 * @returns {{ ok: boolean, checked: number, mismatches: Array<{ path: string, reason: string }>, manifest: object }}
 */
export function verifySnapshot(backupDir) {
  const B = resolve(backupDir)
  const manifestPath = join(B, 'snapshot-manifest.json')
  if (!existsSync(manifestPath)) {
    throw new MigrationError('SNAPSHOT_MISSING', `Snapshot manifest not found at ${manifestPath}`)
  }
  let manifest
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  } catch (error) {
    throw new MigrationError('SNAPSHOT_CORRUPT', `Snapshot manifest is corrupt: ${error.message}`, { cause: error })
  }

  const mismatches = []
  let checked = 0
  for (const [relPosix, expected] of Object.entries(manifest.files ?? {})) {
    let full
    try {
      full = resolveManifestPath(B, relPosix)
    } catch {
      mismatches.push({ path: relPosix, reason: 'path-traversal' })
      continue
    }
    if (!existsSync(full)) {
      mismatches.push({ path: relPosix, reason: 'missing' })
      continue
    }
    const actualHash = sha256File(full)
    if (actualHash !== expected.sha256) {
      mismatches.push({ path: relPosix, reason: 'sha256-mismatch', expected: expected.sha256, actual: actualHash })
      continue
    }
    checked += 1
  }

  return { ok: mismatches.length === 0, checked, mismatches, manifest }
}
