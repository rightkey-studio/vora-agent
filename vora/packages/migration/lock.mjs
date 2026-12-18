/** Exclusive lockfile and active-process / pending-operation guard for user data migration. */
import { randomUUID } from 'node:crypto'
import {
  chmodSync,
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { hostname } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

const RETRYABLE_FS_CODES = new Set(['EPERM', 'EBUSY', 'EACCES'])
const DEFAULT_STALE_MS = 30 * 60 * 1000

/** Typed migration error with machine-readable code and structured details. */
export class MigrationError extends Error {
  /**
   * @param {string} code Stable error code.
   * @param {string} message Human-readable error message.
   * @param {object} [options] Optional metadata.
   */
  constructor(code, message, { details = null, recoverable = true, cause } = {}) {
    super(message, cause ? { cause } : undefined)
    this.name = 'MigrationError'
    this.code = code
    this.details = details
    this.recoverable = recoverable
  }
}

/**
 * Synchronous bounded retry for Windows transient file-locking errors (KB-314).
 * @param {Function} fn Operation to execute.
 * @param {number} [attempts] Maximum attempts.
 * @returns {*} Operation return value.
 */
export function retryFsSync(fn, attempts = 5) {
  let lastError
  for (let i = 0; i < attempts; i += 1) {
    try {
      return fn()
    } catch (error) {
      lastError = error
      if (!RETRYABLE_FS_CODES.has(error?.code) || i === attempts - 1) throw error
      const delayMs = 40 * (i + 1)
      const buf = new Int32Array(new SharedArrayBuffer(4))
      Atomics.wait(buf, 0, 0, delayMs)
    }
  }
  throw lastError
}

/**
 * Rename with Windows transient retry.
 * @param {string} src Source path.
 * @param {string} dest Destination path.
 */
export function renameWithRetry(src, dest) {
  retryFsSync(() => renameSync(src, dest))
}

function makeTreeWritable(targetPath) {
  if (!existsSync(targetPath)) return
  let stat
  try { stat = lstatSync(targetPath) } catch { return }
  if (stat.isSymbolicLink()) return
  if (stat.isFile()) {
    try { chmodSync(targetPath, 0o600) } catch { /* ignore */ }
    return
  }
  if (stat.isDirectory()) {
    if (process.platform !== 'win32') {
      try { chmodSync(targetPath, 0o700) } catch { /* ignore */ }
    }
    let entries
    try { entries = readdirSync(targetPath) } catch { return }
    for (const name of entries) makeTreeWritable(join(targetPath, name))
  }
}

/**
 * Remove path with Windows transient retry and read-only file/directory handling.
 * On Windows, files copied with FILE_ATTRIBUTE_READONLY (such as 0o444 attachment blobs)
 * fail fs.rmSync with EPERM until chmodSync clears the read-only attribute.
 * @param {string} target Path to remove.
 * @param {object} [options] fs.rmSync options.
 */
export function rmWithRetry(target, options = { recursive: true, force: true }) {
  try {
    retryFsSync(() => rmSync(target, options))
  } catch (error) {
    if (error?.code === 'EACCES' || error?.code === 'EPERM' || error?.code === 'ENOTEMPTY') {
      makeTreeWritable(target)
      retryFsSync(() => rmSync(target, options))
      return
    }
    throw error
  }
}

/**
 * Atomically write UTF-8 text via a sibling temporary file and rename.
 * @param {string} filePath Destination file path.
 * @param {string} content UTF-8 content.
 * @param {number} [mode] POSIX file mode (ignored on Windows).
 */
export function writeAtomicSync(filePath, content, mode = 0o600) {
  mkdirSync(dirname(filePath), { recursive: true })
  const tmp = `${filePath}.${process.pid}.${randomUUID()}.tmp`
  try {
    writeFileSync(tmp, content, { encoding: 'utf8', flag: 'wx', ...(process.platform !== 'win32' ? { mode } : {}) })
    renameWithRetry(tmp, filePath)
  } finally {
    rmSync(tmp, { force: true })
  }
}

/**
 * Check whether a PID is currently alive on this host.
 * @param {number} pid Process ID.
 * @returns {boolean} True if process exists.
 */
export function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error?.code === 'EPERM'
  }
}

function readPidFromFile(filePath) {
  try {
    const raw = readFileSync(filePath, 'utf8').trim()
    if (!raw) return null
    if (raw.startsWith('{')) {
      const parsed = JSON.parse(raw)
      return Number.isInteger(parsed?.pid) ? parsed.pid : null
    }
    const num = Number.parseInt(raw, 10)
    return Number.isInteger(num) && num > 0 ? num : null
  } catch {
    return null
  }
}

/**
 * Inspect well-known Host lock/PID markers in H and U to detect an active old or new Host.
 * @param {{ userDataDir?: string, homeDir?: string }} dirs Target directories.
 * @returns {{ active: boolean, markers: Array<{ path: string, pid: number | null }> }} Detection result.
 */
export function detectActiveHost({ userDataDir, homeDir } = {}) {
  const candidates = []
  if (homeDir) {
    candidates.push(join(homeDir, 'host.lock'), join(homeDir, 'host.pid'), join(homeDir, 'dsh.lock'))
  }
  if (userDataDir) {
    candidates.push(join(userDataDir, 'host.lock'), join(userDataDir, 'host.pid'))
  }
  const activeMarkers = []
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue
    const pid = readPidFromFile(candidate)
    if (pid !== null && isProcessAlive(pid)) {
      activeMarkers.push({ path: candidate, pid })
    }
  }
  return { active: activeMarkers.length > 0, markers: activeMarkers }
}

const PLUGIN_OPERATION_HISTORY = new Set(['operations.jsonl', 'operations.previous.jsonl'])

function listNonEmptyEntries(dirPath) {
  if (!dirPath || !existsSync(dirPath)) return []
  try {
    if (!lstatSync(dirPath).isDirectory()) return [dirPath]
    return readdirSync(dirPath)
      .filter(name => !name.startsWith('.DS_Store'))
      .map(name => join(dirPath, name))
  } catch {
    return []
  }
}

/**
 * Detect incomplete plugin operations (`U/plugin-operations`) or staged updates (`H/vora-updates`).
 * @param {{ userDataDir?: string, homeDir?: string }} dirs Target directories.
 * @returns {Array<{ kind: string, path: string, entries: string[] }>} Pending operation records.
 */
export function detectPendingOperations({ userDataDir, homeDir } = {}) {
  const pending = []
  const pluginOpsDir = userDataDir ? join(userDataDir, 'plugin-operations') : null
  // 0.1.x Desktop keeps a diagnostic history of settled operations in these two files; it is not a work queue.
  const pluginOpsEntries = listNonEmptyEntries(pluginOpsDir).filter(entryPath => !PLUGIN_OPERATION_HISTORY.has(basename(entryPath)))
  if (pluginOpsEntries.length > 0) {
    const activeEntries = pluginOpsEntries.filter(entryPath => {
      try {
        const stat = lstatSync(entryPath)
        if (stat.isDirectory()) return listNonEmptyEntries(entryPath).length > 0
        if (entryPath.endsWith('.json')) {
          const parsed = JSON.parse(readFileSync(entryPath, 'utf8'))
          return !['completed', 'done', 'cancelled'].includes(parsed?.status)
        }
        return true
      } catch {
        return true
      }
    })
    if (activeEntries.length > 0) {
      pending.push({ kind: 'plugin-operations', path: pluginOpsDir, entries: activeEntries })
    }
  }

  const updatesDir = homeDir ? join(homeDir, 'vora-updates') : null
  const updateEntries = listNonEmptyEntries(updatesDir)
  if (updateEntries.length > 0) {
    const activeUpdates = updateEntries.filter(entryPath => {
      try {
        const stat = lstatSync(entryPath)
        if (stat.isDirectory()) return listNonEmptyEntries(entryPath).length > 0
        if (entryPath.endsWith('.json')) {
          const parsed = JSON.parse(readFileSync(entryPath, 'utf8'))
          return !['completed', 'applied', 'none', 'idle'].includes(parsed?.status)
        }
        return true
      } catch {
        return true
      }
    })
    if (activeUpdates.length > 0) {
      pending.push({ kind: 'vora-updates', path: updatesDir, entries: activeUpdates })
    }
  }

  return pending
}

/**
 * Acquire an exclusive migration lock after verifying no Host is active and no pending operations exist.
 * @param {object} options Lock options.
 * @param {string} options.lockDir Directory where `migration.lock` will be created.
 * @param {string} [options.userDataDir] Electron userData directory (`U`).
 * @param {string} [options.homeDir] DSH_HOME directory (`H`).
 * @param {Function} [options.checkActiveHost] Optional override for active Host detection.
 * @param {number} [options.staleMs] Milliseconds after which a lock with a dead PID is reclaimed.
 * @returns {{ lockPath: string, token: string, acquiredAt: string, release: () => void }} Active lock handle.
 */
export function acquireMigrationLock({
  lockDir,
  userDataDir,
  homeDir,
  checkActiveHost,
  staleMs = DEFAULT_STALE_MS,
} = {}) {
  if (!lockDir) throw new MigrationError('INVALID_ARG', 'lockDir is required to acquire migration lock')

  const hostStatus = typeof checkActiveHost === 'function'
    ? checkActiveHost({ userDataDir, homeDir })
    : detectActiveHost({ userDataDir, homeDir })

  if (hostStatus?.active) {
    throw new MigrationError(
      'HOST_ACTIVE',
      'Cannot migrate while an old or new Vora Host process is still running; stop all Host processes first.',
      { details: hostStatus },
    )
  }

  const pending = detectPendingOperations({ userDataDir, homeDir })
  if (pending.length > 0) {
    throw new MigrationError(
      'PENDING_OPERATIONS',
      'Incomplete plugin operations or staged updates detected; finish or recover them with the corresponding version before migrating.',
      { details: { pending } },
    )
  }

  const resolvedLockDir = resolve(lockDir)
  mkdirSync(resolvedLockDir, { recursive: true, ...(process.platform !== 'win32' ? { mode: 0o700 } : {}) })
  const lockPath = join(resolvedLockDir, 'migration.lock')
  const token = randomUUID()
  const acquiredAt = new Date().toISOString()
  const payload = JSON.stringify({
    version: 1,
    pid: process.pid,
    hostname: hostname(),
    token,
    acquiredAt,
  }, null, 2) + '\n'

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const fd = openSync(lockPath, 'wx', 0o600)
      try {
        writeFileSync(fd, payload, 'utf8')
      } finally {
        closeSync(fd)
      }
      let released = false
      return {
        lockPath,
        token,
        acquiredAt,
        release() {
          if (released) return
          released = true
          try {
            const current = JSON.parse(readFileSync(lockPath, 'utf8'))
            if (current?.token === token) unlinkSync(lockPath)
          } catch (error) {
            if (error?.code !== 'ENOENT') {
              try { unlinkSync(lockPath) } catch { /* ignore best-effort cleanup */ }
            }
          }
        },
      }
    } catch (error) {
      if (error?.code !== 'EEXIST') {
        throw new MigrationError('LOCK_IO_ERROR', `Failed to acquire migration lock: ${error.message}`, { cause: error })
      }
      let existing = null
      try {
        existing = JSON.parse(readFileSync(lockPath, 'utf8'))
      } catch {
        existing = null
      }
      const sameHost = !existing?.hostname || existing.hostname === hostname()
      const alive = sameHost && isProcessAlive(existing?.pid)
      const ageMs = existing?.acquiredAt ? Date.now() - Date.parse(existing.acquiredAt) : Number.POSITIVE_INFINITY
      if (alive || (!sameHost && ageMs < staleMs)) {
        throw new MigrationError(
          'LOCK_HELD',
          `Another migration process (pid ${existing?.pid ?? 'unknown'}) already holds the migration lock.`,
          { details: { lockPath, existing } },
        )
      }
      // Reclaim stale lock from a dead process and retry once.
      try { unlinkSync(lockPath) } catch { /* raced with another cleaner */ }
    }
  }

  throw new MigrationError('LOCK_HELD', 'Failed to acquire exclusive migration lock after stale lock cleanup.', {
    details: { lockPath },
  })
}
