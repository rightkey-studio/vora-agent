/**
 * Atomic standalone plugin update staging, launch-time swap, stale-copy cleanup, and rollback.
 *
 * Preinstalled plugins copied into `<profileDir>/node_modules/@dsh-plugins/` shadow the installer's
 * bundled copies while their dependencies keep resolving to the installer's runtime. Swaps happen
 * before the Host starts (or when no tasks/approvals/uploads are active) via same-volume renames.
 */
import { createHash, randomUUID } from 'node:crypto'
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import { PRODUCT_PREINSTALLED_BUNDLES } from '../../independent/brand.mjs'

const VERSION = /^\d+\.\d+\.\d+$/u
const WINDOWS_RETRYABLE = new Set(['EPERM', 'EBUSY', 'EACCES'])
const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4))
const REMOVE_OPTIONS = Object.freeze({ recursive: true, force: true, maxRetries: 4, retryDelay: 100 })

/**
 * Compare two dotted `x.y.z` version strings.
 * @param {string} left
 * @param {string} right
 * @returns {number}
 */
export function compareVersions(left, right) {
  const a = left.split('.').map(Number)
  const b = right.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0)
  }
  return 0
}

/**
 * Rename with bounded short retries on Windows transient file locks (KB-314).
 * @param {string} from Source path.
 * @param {string} to Destination path.
 * @param {(from: string, to: string) => void} [renameFn] Injectable rename for tests.
 */
export function renameWithRetry(from, to, renameFn = renameSync) {
  const attempts = process.platform === 'win32' ? 5 : 1
  for (let attempt = 1; ; attempt++) {
    try {
      renameFn(from, to)
      return
    } catch (error) {
      const code = error?.code
      if (attempt >= attempts || !code || !WINDOWS_RETRYABLE.has(code)) throw error
      Atomics.wait(SLEEP_BUFFER, 0, 0, attempt * 50)
    }
  }
}

function readJson(filePath) {
  try {
    const value = JSON.parse(readFileSync(filePath, 'utf8'))
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : undefined
  } catch {
    return undefined
  }
}

function writeJsonAtomic(filePath, value) {
  mkdirSync(join(filePath, '..'), { recursive: true })
  const tmp = `${filePath}.${process.pid}.${randomUUID()}.tmp`
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 })
  renameWithRetry(tmp, filePath)
}

function present(filePath) {
  return lstatSync(filePath, { throwIfNoEntry: false }) !== undefined
}

const shortName = bundle => bundle.slice('@dsh-plugins/'.length)

/**
 * Compute deterministic SHA-256 digest of a plugin directory's files.
 * @param {string} directory Plugin package directory.
 * @returns {string} Hex SHA-256 digest.
 */
export function computeDirectoryDigest(directory) {
  const hash = createHash('sha256')
  const entries = readdirSync(directory, { recursive: true }).sort()
  for (const rel of entries) {
    const full = join(directory, rel)
    const stat = lstatSync(full)
    if (stat.isDirectory()) continue
    const fileHash = createHash('sha256').update(readFileSync(full)).digest('hex')
    hash.update(rel.split(sep).join('/') + '\0' + fileHash)
  }
  return hash.digest('hex')
}

function versionOf(directory, bundle) {
  const manifest = readJson(join(directory, 'package.json'))
  return manifest?.name === bundle && typeof manifest.version === 'string' && VERSION.test(manifest.version)
    ? manifest.version
    : undefined
}

/**
 * Atomically stage a standalone plugin update set into `<stagingDir>/staged/`.
 * Cleans up abandoned `incoming-*` directories from interrupted runs and records per-bundle SHA-256 digests.
 * @param {string} stagingDir Staging root (must reside on the profile's volume).
 * @param {{
 *   version: string,
 *   sources: Record<string, string>,
 *   expectedDigests?: Record<string, string>,
 * }} payload
 * @returns {{ version: string, stagedDir: string, digests: Record<string, string> }}
 */
export function stagePluginUpdate(stagingDir, { version, sources, expectedDigests = {} }) {
  if (!VERSION.test(version ?? '')) throw new Error(`plugin-updates: invalid version "${version}"`)
  mkdirSync(stagingDir, { recursive: true, mode: 0o700 })
  for (const entry of readdirSync(stagingDir)) {
    if (entry.startsWith('incoming-')) rmSync(join(stagingDir, entry), REMOVE_OPTIONS)
  }
  const incoming = join(stagingDir, `incoming-${randomUUID()}`)
  mkdirSync(incoming, { mode: 0o700 })
  const digests = {}
  try {
    for (const bundle of PRODUCT_PREINSTALLED_BUNDLES) {
      const sourceDir = sources[bundle]
      if (!sourceDir || !existsSync(sourceDir)) {
        throw new Error(`plugin-updates: missing source directory for ${bundle}`)
      }
      const short = shortName(bundle)
      const dest = join(incoming, short)
      cpSync(sourceDir, dest, { recursive: true })
      const actualVersion = versionOf(dest, bundle)
      if (actualVersion !== version) {
        throw new Error(`plugin-updates: ${bundle} manifest version "${actualVersion}" does not match "${version}"`)
      }
      const digest = computeDirectoryDigest(dest)
      if (expectedDigests[bundle] && expectedDigests[bundle] !== digest) {
        throw new Error(`plugin-updates: SHA-256 mismatch for ${bundle}`)
      }
      digests[bundle] = digest
    }
    writeJsonAtomic(join(incoming, 'update.json'), {
      version,
      plugins: [...PRODUCT_PREINSTALLED_BUNDLES],
      digests,
    })
    const stagedDir = join(stagingDir, 'staged')
    rmSync(stagedDir, REMOVE_OPTIONS)
    renameWithRetry(incoming, stagedDir)
    return { version, stagedDir, digests }
  } catch (error) {
    rmSync(incoming, REMOVE_OPTIONS)
    throw error
  }
}

/**
 * Apply a staged plugin update into `<profileDir>/node_modules/@dsh-plugins/` before Host start.
 * Refuses cutover when active tasks/approvals/uploads hold the update lock.
 * Retains a backup snapshot of replaced plugins so `rollbackPluginUpdate` can safely revert.
 * @param {string} profileDir Managed profile directory (e.g. `<home>/profiles/vora-desktop`).
 * @param {string} stagingDir Staging directory on the profile's volume.
 * @param {string} shellVersion Installed shell product version.
 * @param {{
 *   lock?: { isLocked: () => boolean, listActive?: () => unknown[] },
 *   isBusy?: () => boolean,
 *   renameFn?: (from: string, to: string) => void,
 * }} [options]
 * @returns {{ kind: 'applied' | 'reverted' | 'deferred' | 'rejected' | 'none', version?: string, reason?: string, active?: unknown[] }}
 */
export function applyStagedPluginUpdate(profileDir, stagingDir, shellVersion, options = {}) {
  const renameFn = options.renameFn ?? renameSync
  const isLocked = options.lock?.isLocked?.() || options.isBusy?.() || false
  const staged = join(stagingDir, 'staged')
  if (isLocked && present(staged)) {
    return {
      kind: 'deferred',
      reason: 'active-operations',
      active: options.lock?.listActive?.() ?? [],
    }
  }

  const target = join(profileDir, 'node_modules', '@dsh-plugins')
  const retired = join(stagingDir, `retired-${process.pid}-${Date.now()}`)
  const dependencies = readJson(join(profileDir, 'package.json'))?.dependencies
  const managed = bundle => dependencies !== null && typeof dependencies === 'object' && Object.hasOwn(dependencies, bundle)
  const bundles = PRODUCT_PREINSTALLED_BUNDLES.filter(bundle => !managed(bundle))
  const moves = []
  const move = (from, to) => {
    renameWithRetry(from, to, renameFn)
    moves.push([from, to])
  }

  const update = readJson(join(staged, 'update.json'))
  const version = typeof update?.version === 'string' && VERSION.test(update.version) ? update.version : undefined
  let corruptReason = null

  const hasAllBundles = version !== undefined
    && compareVersions(version, shellVersion) > 0
    && bundles.every(bundle => versionOf(join(staged, shortName(bundle)), bundle) === version)

  if (hasAllBundles && update?.digests && typeof update.digests === 'object') {
    for (const bundle of bundles) {
      const expected = update.digests[bundle]
      if (typeof expected === 'string') {
        const actual = computeDirectoryDigest(join(staged, shortName(bundle)))
        if (actual !== expected) {
          corruptReason = `checksum mismatch for ${bundle}`
          break
        }
      }
    }
  }

  const complete = hasAllBundles && corruptReason === null
  let outcome = { kind: 'none' }
  const backupMeta = { previousVersion: null, appliedVersion: version ?? null, replaced: [] }

  try {
    if (corruptReason !== null) {
      rmSync(staged, REMOVE_OPTIONS)
      return { kind: 'rejected', reason: corruptReason }
    }
    if (complete) {
      mkdirSync(target, { recursive: true })
      mkdirSync(retired, { recursive: true })
      backupMeta.previousVersion = versionOf(join(target, 'dsh-hub'), '@dsh-plugins/dsh-hub') ?? shellVersion
      for (const bundle of bundles) {
        const short = shortName(bundle)
        const installed = join(target, short)
        if (present(installed)) {
          move(installed, join(retired, short))
          backupMeta.replaced.push(short)
        }
        move(join(staged, short), installed)
      }
      const backupDir = join(stagingDir, 'backup')
      rmSync(backupDir, REMOVE_OPTIONS)
      renameWithRetry(retired, backupDir)
      writeJsonAtomic(join(backupDir, 'backup.json'), backupMeta)
      outcome = { kind: 'applied', version }
    } else {
      const held = versionOf(join(target, 'dsh-hub'), '@dsh-plugins/dsh-hub')
      if (held !== undefined && compareVersions(held, shellVersion) <= 0) {
        mkdirSync(retired, { recursive: true })
        for (const bundle of bundles) {
          const short = shortName(bundle)
          const installed = join(target, short)
          if (present(installed)) move(installed, join(retired, short))
        }
        outcome = { kind: 'reverted', version: held }
      }
    }
  } catch (error) {
    for (const [from, to] of moves.reverse()) {
      try {
        renameWithRetry(to, from)
      } catch (undo) {
        console.error('desktop: plugin update rollback failed', undo)
      }
    }
    throw error
  } finally {
    if (present(retired)) rmSync(retired, REMOVE_OPTIONS)
  }

  rmSync(staged, REMOVE_OPTIONS)
  return outcome
}

/**
 * Roll back the most recently applied plugin update using `<stagingDir>/backup/`.
 * @param {string} profileDir Managed profile directory.
 * @param {string} stagingDir Staging directory.
 * @param {{ lock?: { isLocked: () => boolean, listActive?: () => unknown[] }, isBusy?: () => boolean }} [options]
 * @returns {{ kind: 'rolled-back' | 'deferred' | 'none', restoredVersion?: string, reason?: string }}
 */
export function rollbackPluginUpdate(profileDir, stagingDir, options = {}) {
  const isLocked = options.lock?.isLocked?.() || options.isBusy?.() || false
  if (isLocked) {
    return { kind: 'deferred', reason: 'active-operations' }
  }
  const backupDir = join(stagingDir, 'backup')
  const meta = readJson(join(backupDir, 'backup.json'))
  if (!meta) return { kind: 'none' }

  const target = join(profileDir, 'node_modules', '@dsh-plugins')
  const discard = join(stagingDir, `rollback-discard-${process.pid}-${Date.now()}`)
  const replacedSet = new Set(Array.isArray(meta.replaced) ? meta.replaced : [])
  const moves = []
  const move = (from, to) => {
    renameWithRetry(from, to)
    moves.push([from, to])
  }

  try {
    mkdirSync(discard, { recursive: true })
    mkdirSync(target, { recursive: true })
    for (const bundle of PRODUCT_PREINSTALLED_BUNDLES) {
      const short = shortName(bundle)
      const installed = join(target, short)
      if (present(installed)) move(installed, join(discard, short))
      if (replacedSet.has(short) && present(join(backupDir, short))) {
        move(join(backupDir, short), installed)
      }
    }
  } catch (error) {
    for (const [from, to] of moves.reverse()) {
      try {
        renameWithRetry(to, from)
      } catch (undo) {
        console.error('desktop: plugin rollback recovery failed', undo)
      }
    }
    throw error
  } finally {
    rmSync(discard, REMOVE_OPTIONS)
  }
  rmSync(backupDir, REMOVE_OPTIONS)
  return { kind: 'rolled-back', restoredVersion: meta.previousVersion ?? undefined }
}
