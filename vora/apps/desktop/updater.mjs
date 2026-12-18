/**
 * Independent Vora Agent desktop auto-updater.
 *
 * Zero-npm-dependency module suitable for running directly inside packaged `app.asar`:
 * - Unsigned macOS redirect to the GitHub release page (KB-278)
 * - Active-task update lock that refuses cutover while tasks, approvals, or uploads are active
 * - Atomic download staging with SHA-512 / SHA-256 and optional signature verification
 * - Interrupted-download and corrupt-file recovery
 * - Journaled cutover and safe rollback when installation fails
 */
import { createHash, randomUUID } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { basename, join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import {
  PRODUCT_RELEASES_URL,
  PRODUCT_UPDATE_CHANNEL,
  PRODUCT_UPDATE_FEED_OVERRIDE_ENV,
  PRODUCT_UPDATE_FEED_URL,
} from '../../independent/brand.mjs'
import { compareVersions, renameWithRetry } from './plugin-updates.mjs'

const VERSION = /^\d+\.\d+\.\d+$/u
const SHA256_HEX = /^[0-9a-f]{64}$/u
const REMOVE_OPTIONS = Object.freeze({ recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
const MAX_MANIFEST_BYTES = 256 * 1024
const DEFAULT_TIMEOUT_MS = 30_000
const MAX_REDIRECTS = 5

/**
 * Determine whether an unsigned macOS build must open the release page instead of updating in place.
 * Squirrel.Mac rejects updates whose code signature does not satisfy the running ad-hoc cdhash (KB-278).
 * @param {unknown} manifest Packaged `package.json` metadata (`voraUnsigned` set by builder-config).
 * @param {NodeJS.Platform} platform Running OS platform.
 * @param {string} version Target release version.
 * @returns {string | undefined} Release page URL for manual download, or undefined for in-app update.
 */
export function manualInstallerPage(manifest, platform, version) {
  if (platform !== 'darwin') return undefined
  if (manifest === null || typeof manifest !== 'object' || manifest.voraUnsigned !== true) return undefined
  return `${PRODUCT_RELEASES_URL}v${encodeURIComponent(version)}`
}

/**
 * Validate and normalize an update feed URL to http(s) with a trailing slash.
 * @param {string} raw
 * @returns {string}
 */
export function normalizeFeedUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('updater: feed URL must be a non-empty string')
  }
  const trimmed = raw.trim()
  const parsed = new URL(trimmed)
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`updater: feed URL must use http(s): ${trimmed}`)
  }
  return trimmed.endsWith('/') ? trimmed : trimmed + '/'
}

/**
 * Resolve the active update feed URL, honoring the test override environment variable.
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {string}
 */
export function resolveFeedUrl(env = process.env) {
  return normalizeFeedUrl(env[PRODUCT_UPDATE_FEED_OVERRIDE_ENV]?.trim() || PRODUCT_UPDATE_FEED_URL)
}

function isSafeFilename(name) {
  return typeof name === 'string'
    && name.length > 0
    && name !== '.'
    && name !== '..'
    && name === basename(name)
    && !name.includes('/')
    && !name.includes('\\')
}

function parseYamlScalar(raw) {
  const trimmed = raw.trim()
  if (trimmed === '') return ''
  if (trimmed.startsWith("'") || trimmed.startsWith('"')) {
    const quote = trimmed[0]
    if (trimmed.length < 2 || !trimmed.endsWith(quote)) {
      throw new Error(`unterminated quoted scalar: ${trimmed}`)
    }
    const inner = trimmed.slice(1, -1)
    return quote === "'" ? inner.replaceAll("''", "'") : inner.replace(/\\(["\\])/gu, '$1')
  }
  if (/^[\[{]/u.test(trimmed)) {
    throw new Error(`unsupported flow collection in channel YAML: ${trimmed}`)
  }
  const unquoted = trimmed.replace(/\s+#.*$/u, '').trim()
  if (/^\d+$/u.test(unquoted)) return Number(unquoted)
  if (unquoted === 'true') return true
  if (unquoted === 'false') return false
  if (unquoted === 'null' || unquoted === '~') return null
  return unquoted
}

/**
 * Parse and validate an electron-updater channel YAML (`nightly-mac.yml` or `nightly.yml`) without external dependencies.
 * @param {string} text Raw YAML text.
 * @returns {{ version: string, url: string, sha512: string, size: number | null, sha256: string | null, signature: string | null }}
 */
export function parseChannelManifest(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('updater: malformed channel YAML: empty document')
  }
  const doc = { files: [] }
  let inFiles = false
  let currentFile = null
  let blockTarget = null // { obj, key, minIndent, chunks, folded }

  const flushBlock = () => {
    if (!blockTarget) return
    blockTarget.obj[blockTarget.key] = blockTarget.folded
      ? blockTarget.chunks.join(' ').trim()
      : blockTarget.chunks.join('\n').trim()
    blockTarget = null
  }

  const assignField = (obj, key, rest, fieldIndent) => {
    const trimmedRest = rest.trim()
    if (trimmedRest === '>' || trimmedRest === '>-' || trimmedRest === '|' || trimmedRest === '|-') {
      blockTarget = { obj, key, minIndent: fieldIndent + 1, chunks: [], folded: trimmedRest.startsWith('>') }
      return
    }
    try {
      obj[key] = parseYamlScalar(rest)
    } catch (error) {
      throw new Error(`updater: malformed channel YAML: ${error.message}`)
    }
  }

  for (const rawLine of text.split(/\r?\n/u)) {
    if (!rawLine.trim() || /^\s*#/u.test(rawLine)) continue
    const indent = rawLine.length - rawLine.trimStart().length
    const trimmed = rawLine.trim()

    if (blockTarget) {
      if (indent >= blockTarget.minIndent) {
        blockTarget.chunks.push(trimmed)
        continue
      }
      flushBlock()
    }

    if (indent === 0) {
      inFiles = false
      currentFile = null
      const match = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/u.exec(trimmed)
      if (!match) throw new Error(`updater: malformed channel YAML line: ${trimmed}`)
      const [, key, rest] = match
      if (key === 'files') {
        if (rest.trim() !== '') throw new Error(`updater: malformed channel YAML files header: ${trimmed}`)
        inFiles = true
      } else {
        assignField(doc, key, rest, 0)
      }
      continue
    }

    if (!inFiles) {
      if (!/^(?:-\s+)?[A-Za-z0-9_-]+\s*:/u.test(trimmed)) {
        throw new Error(`updater: malformed channel YAML line: ${trimmed}`)
      }
      continue
    }

    if (trimmed.startsWith('-')) {
      currentFile = {}
      doc.files.push(currentFile)
      const afterDash = trimmed.slice(1).trim()
      if (afterDash) {
        const match = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/u.exec(afterDash)
        if (!match) throw new Error(`updater: malformed channel YAML file item: ${trimmed}`)
        assignField(currentFile, match[1], match[2], indent + 2)
      }
      continue
    }

    if (!currentFile) throw new Error(`updater: malformed channel YAML list entry: ${trimmed}`)
    const match = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/u.exec(trimmed)
    if (!match) throw new Error(`updater: malformed channel YAML field: ${trimmed}`)
    assignField(currentFile, match[1], match[2], indent)
  }
  flushBlock()

  if (typeof doc.version !== 'string' || !VERSION.test(doc.version)) {
    throw new Error(`updater: invalid version in channel YAML: ${String(doc.version)}`)
  }
  const primaryFile = doc.files.length > 0 ? doc.files[0] : null
  const url = typeof primaryFile?.url === 'string' ? primaryFile.url : (typeof doc.path === 'string' ? doc.path : '')
  const sha512 = typeof primaryFile?.sha512 === 'string' ? primaryFile.sha512 : (typeof doc.sha512 === 'string' ? doc.sha512 : '')
  const size = typeof primaryFile?.size === 'number' && Number.isSafeInteger(primaryFile.size) && primaryFile.size > 0
    ? primaryFile.size
    : null
  const sha256 = typeof primaryFile?.sha256 === 'string' && SHA256_HEX.test(primaryFile.sha256)
    ? primaryFile.sha256
    : (typeof doc.sha256 === 'string' && SHA256_HEX.test(doc.sha256) ? doc.sha256 : null)
  const signature = typeof primaryFile?.signature === 'string'
    ? primaryFile.signature
    : (typeof doc.signature === 'string' ? doc.signature : null)

  if (!url) throw new Error('updater: channel YAML missing artifact url/path')
  if (!sha512) throw new Error('updater: channel YAML missing sha512 digest')
  return { version: doc.version, url, sha512, size, sha256, signature }
}

/**
 * Create a cooperative lease lock that blocks update cutover while tasks, approvals, or uploads run.
 */
export function createUpdateLock() {
  const leases = new Map()
  return {
    /**
     * Acquire a lock lease. Returns an idempotent release function.
     * @param {'task' | 'approval' | 'upload' | 'migration' | string} kind
     * @param {string} [label]
     * @returns {() => void}
     */
    acquire(kind, label = '') {
      const id = randomUUID()
      leases.set(id, { id, kind, label, acquiredAt: new Date().toISOString() })
      let released = false
      return () => {
        if (released) return
        released = true
        leases.delete(id)
      }
    },
    isLocked() {
      return leases.size > 0
    },
    listActive() {
      return [...leases.values()]
    },
  }
}

/**
 * Simple HTTP(S) GET returning a readable 200 response stream with redirect and timeout guards.
 * @param {string} url
 * @param {{ timeoutMs?: number, redirects?: number }} [options]
 */
export async function defaultFetchStream(url, { timeoutMs = DEFAULT_TIMEOUT_MS, redirects = MAX_REDIRECTS } = {}) {
  const target = new URL(url)
  if (target.protocol !== 'https:' && target.protocol !== 'http:') {
    throw new Error(`updater: unsupported protocol for ${url}`)
  }
  return new Promise((resolve, reject) => {
    const requestFn = target.protocol === 'https:' ? httpsRequest : httpRequest
    const req = requestFn(target, { headers: { 'cache-control': 'no-cache' } }, res => {
      const status = res.statusCode ?? 0
      const location = res.headers.location
      if (status >= 300 && status < 400 && location) {
        res.resume()
        if (redirects <= 0) return reject(new Error(`updater: too many redirects for ${url}`))
        const next = new URL(location, target)
        if (target.protocol === 'https:' && next.protocol !== 'https:') {
          return reject(new Error(`updater: refusing https->http downgrade for ${url}`))
        }
        return resolve(defaultFetchStream(next.href, { timeoutMs, redirects: redirects - 1 }))
      }
      if (status !== 200) {
        res.resume()
        return reject(new Error(`updater: ${target.href} returned HTTP ${status}`))
      }
      resolve(res)
    })
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`updater: request timed out after ${timeoutMs} ms`)))
    req.on('error', reject)
    req.end()
  })
}

async function readStreamText(stream, maxBytes = MAX_MANIFEST_BYTES) {
  const chunks = []
  let total = 0
  for await (const chunk of stream) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > maxBytes) {
      stream.destroy?.()
      throw new Error('updater: channel manifest exceeds size limit')
    }
    chunks.push(buf)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'))
  } catch {
    return null
  }
}

function writeJsonAtomic(filePath, value) {
  mkdirSync(join(filePath, '..'), { recursive: true })
  const tmp = `${filePath}.${process.pid}.${randomUUID()}.tmp`
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 })
  renameWithRetry(tmp, filePath)
}

function verifyFileDigests(filePath, expected) {
  if (!existsSync(filePath)) return { ok: false, reason: 'missing' }
  const stat = statSync(filePath)
  if (expected.size !== null && expected.size !== undefined && stat.size !== expected.size) {
    return { ok: false, reason: `size mismatch (${stat.size} !== ${expected.size})` }
  }
  const bytes = readFileSync(filePath)
  if (expected.sha512) {
    const actual512 = createHash('sha512').update(bytes).digest('base64')
    if (actual512 !== expected.sha512) return { ok: false, reason: 'sha512 mismatch' }
  }
  if (expected.sha256) {
    const actual256 = createHash('sha256').update(bytes).digest('hex')
    if (actual256 !== expected.sha256) return { ok: false, reason: 'sha256 mismatch' }
  }
  return { ok: true, size: stat.size }
}

/**
 * Create the independent desktop auto-updater controller.
 * @param {{
 *   currentVersion: string,
 *   manifest?: Record<string, unknown>,
 *   platform?: NodeJS.Platform,
 *   stagingDir: string,
 *   feedUrl?: string,
 *   channel?: string,
 *   lock?: ReturnType<typeof createUpdateLock>,
 *   fetchStream?: (url: string) => Promise<AsyncIterable<Buffer>>,
 *   verifySignature?: (filePath: string, info: object) => Promise<boolean> | boolean,
 *   applyInstall?: (payload: { filePath: string, version: string, manifest: object }) => Promise<void> | void,
 *   rollbackInstall?: (payload: { previousVersion: string, failedVersion: string, reason: string }) => Promise<void> | void,
 *   installOutcome?: () => { reason: string } | undefined,
 *   env?: NodeJS.ProcessEnv,
 * }} options
 */
export function createDesktopUpdater(options) {
  const {
    currentVersion,
    manifest = {},
    platform = process.platform,
    stagingDir,
    channel = PRODUCT_UPDATE_CHANNEL,
    lock = createUpdateLock(),
    fetchStream = defaultFetchStream,
    verifySignature = async () => true,
    applyInstall,
    rollbackInstall = async () => {},
    installOutcome = () => undefined,
    env = process.env,
  } = options

  if (!VERSION.test(currentVersion ?? '')) {
    throw new Error(`updater: invalid currentVersion "${currentVersion}"`)
  }
  if (typeof stagingDir !== 'string' || !stagingDir.trim()) {
    throw new Error('updater: stagingDir is required')
  }

  const resolvedFeed = options.feedUrl !== undefined ? normalizeFeedUrl(options.feedUrl) : resolveFeedUrl(env)
  const feedOrigin = new URL(resolvedFeed)
  const journalPath = join(stagingDir, 'update-journal.json')
  const stagedDir = join(stagingDir, 'staged')
  const stagedManifestPath = join(stagedDir, 'manifest.json')

  let state = {
    phase: 'idle',
    currentVersion,
    availableVersion: null,
    manualUrl: null,
    received: 0,
    total: 0,
    stagedFile: null,
    error: '',
    errorCode: null,
  }
  let availableMeta = null

  const updateState = patch => {
    state = { ...state, ...patch }
  }

  function writeJournal(entry) {
    const failures = readJsonSafe(journalPath)?.failures
    writeJsonAtomic(journalPath, {
      ...(Number.isSafeInteger(failures) && { failures }),
      ...entry,
      updatedAt: new Date().toISOString(),
    })
  }

  function cleanOrphanedTempEntries() {
    if (!existsSync(stagingDir)) return 0
    let removed = 0
    for (const entry of readdirSync(stagingDir)) {
      if ((entry.startsWith('incoming-') && entry.endsWith('.part')) || entry.startsWith('staged-next-')) {
        rmSync(join(stagingDir, entry), REMOVE_OPTIONS)
        removed++
      }
    }
    return removed
  }

  /**
   * Recover from interrupted downloads, corrupt staged files, or a mid-cutover crash on startup,
   * and settle an install handed off before the last exit: the running version shows whether it took.
   * `failures` counts consecutive installs that did not take; an installed update resets it.
   */
  async function recover() {
    mkdirSync(stagingDir, { recursive: true, mode: 0o700 })
    const cleanedPartials = cleanOrphanedTempEntries()
    let rolledBack = false
    let purgedCorrupt = false
    let installed = null
    let installFailed = null

    const journal = readJsonSafe(journalPath)
    if (journal?.state === 'applied') {
      if (compareVersions(currentVersion, journal.version) >= 0) {
        rmSync(stagedDir, REMOVE_OPTIONS)
        writeJsonAtomic(journalPath, { state: 'installed', version: journal.version, updatedAt: new Date().toISOString() })
        installed = journal.version
      } else {
        const reason = installOutcome()?.reason || 'not-installed'
        const failures = (Number.isSafeInteger(journal.failures) ? journal.failures : 0) + 1
        writeJsonAtomic(journalPath, { state: 'install-failed', version: journal.version, reason, failures, updatedAt: new Date().toISOString() })
        installFailed = { version: journal.version, reason, failures }
      }
    } else if (journal?.state === 'applying') {
      await rollbackInstall({
        previousVersion: currentVersion,
        failedVersion: journal.version ?? 'unknown',
        reason: 'interrupted-cutover',
      })
      writeJournal({ state: 'rolled-back', version: journal.version ?? null, reason: 'interrupted-cutover' })
      rolledBack = true
    }

    const stagedMeta = readJsonSafe(stagedManifestPath)
    if (stagedMeta?.file !== undefined) {
      if (!isSafeFilename(stagedMeta.file)) {
        rmSync(stagedDir, REMOVE_OPTIONS)
        purgedCorrupt = true
      } else {
        const candidate = join(stagedDir, stagedMeta.file)
        const check = verifyFileDigests(candidate, stagedMeta)
        if (!check.ok || !(await verifySignature(candidate, stagedMeta))) {
          rmSync(stagedDir, REMOVE_OPTIONS)
          purgedCorrupt = true
        }
      }
    }

    return { cleanedPartials, rolledBack, purgedCorrupt, installed, installFailed }
  }

  async function checkForUpdates() {
    mkdirSync(stagingDir, { recursive: true, mode: 0o700 })
    cleanOrphanedTempEntries()
    updateState({ phase: 'checking', error: '', errorCode: null })
    const channelFile = platform === 'darwin' ? `${channel}-mac.yml` : `${channel}.yml`
    try {
      const stream = await fetchStream(new URL(channelFile, resolvedFeed).href)
      const meta = parseChannelManifest(await readStreamText(stream))
      availableMeta = meta
      if (compareVersions(meta.version, currentVersion) <= 0) {
        updateState({ phase: 'up-to-date', availableVersion: meta.version, manualUrl: null })
        return snapshot()
      }
      const manualUrl = manualInstallerPage(manifest, platform, meta.version)
      if (manualUrl) {
        updateState({ phase: 'manual-required', availableVersion: meta.version, manualUrl })
        return snapshot()
      }
      updateState({ phase: 'available', availableVersion: meta.version, manualUrl: null, total: meta.size ?? 0 })
      return snapshot()
    } catch (error) {
      updateState({ phase: 'error', error: error.message, errorCode: 'CHECK_FAILED' })
      return snapshot()
    }
  }

  async function downloadUpdate() {
    if (!availableMeta) throw new Error('updater: call checkForUpdates() before downloadUpdate()')
    const manualUrl = manualInstallerPage(manifest, platform, availableMeta.version)
    if (manualUrl) {
      updateState({ phase: 'manual-required', manualUrl })
      return snapshot()
    }

    mkdirSync(stagingDir, { recursive: true, mode: 0o700 })
    cleanOrphanedTempEntries()

    const downloadTarget = new URL(availableMeta.url, resolvedFeed)
    if (downloadTarget.protocol !== 'https:' && downloadTarget.protocol !== 'http:') {
      updateState({ phase: 'error', error: `updater: unsupported artifact protocol ${downloadTarget.protocol}`, errorCode: 'INVALID_ARTIFACT_URL' })
      return snapshot()
    }
    if (feedOrigin.protocol === 'https:' && downloadTarget.protocol !== 'https:') {
      updateState({ phase: 'error', error: 'updater: refusing https feed -> http artifact downgrade', errorCode: 'INSECURE_DOWNGRADE' })
      return snapshot()
    }

    const filename = basename(downloadTarget.pathname)
    if (!isSafeFilename(filename)) {
      updateState({ phase: 'error', error: `updater: unsafe artifact filename "${filename}"`, errorCode: 'INVALID_ARTIFACT_NAME' })
      return snapshot()
    }

    const existingMeta = readJsonSafe(stagedManifestPath)
    if (existingMeta?.version === availableMeta.version && existingMeta?.file === filename) {
      const existingPath = join(stagedDir, filename)
      const check = verifyFileDigests(existingPath, availableMeta)
      if (check.ok && await verifySignature(existingPath, availableMeta)) {
        updateState({ phase: 'verified', stagedFile: existingPath, received: check.size, total: check.size, error: '', errorCode: null })
        return snapshot()
      }
      rmSync(stagedDir, REMOVE_OPTIONS)
    }

    const partPath = join(stagingDir, `incoming-${randomUUID()}.part`)
    updateState({ phase: 'downloading', received: 0, total: availableMeta.size ?? 0, error: '', errorCode: null })

    const sha512Hash = createHash('sha512')
    const sha256Hash = createHash('sha256')
    let received = 0

    try {
      const stream = await fetchStream(downloadTarget.href)
      const meter = new Transform({
        transform(chunk, _enc, done) {
          received += chunk.length
          if (availableMeta.size !== null && received > availableMeta.size) {
            return done(Object.assign(new Error('updater: download exceeded expected size'), { code: 'DOWNLOAD_OVERSIZED' }))
          }
          sha512Hash.update(chunk)
          sha256Hash.update(chunk)
          updateState({ received })
          done(null, chunk)
        },
      })
      await pipeline(stream, meter, createWriteStream(partPath, { mode: 0o600 }))
    } catch (error) {
      rmSync(partPath, REMOVE_OPTIONS)
      updateState({
        phase: 'error',
        error: error.message,
        errorCode: error.code === 'DOWNLOAD_OVERSIZED' ? 'DOWNLOAD_OVERSIZED' : 'DOWNLOAD_INTERRUPTED',
      })
      return snapshot()
    }

    if (availableMeta.size !== null && received !== availableMeta.size) {
      rmSync(partPath, REMOVE_OPTIONS)
      updateState({
        phase: 'error',
        error: `updater: interrupted download (${received} of ${availableMeta.size} bytes)`,
        errorCode: 'DOWNLOAD_INTERRUPTED',
      })
      return snapshot()
    }

    const actual512 = sha512Hash.digest('base64')
    const actual256 = sha256Hash.digest('hex')
    if (actual512 !== availableMeta.sha512 || (availableMeta.sha256 && actual256 !== availableMeta.sha256)) {
      rmSync(partPath, REMOVE_OPTIONS)
      updateState({
        phase: 'error',
        error: 'updater: checksum verification failed for downloaded update',
        errorCode: 'CHECKSUM_MISMATCH',
      })
      return snapshot()
    }

    let signatureOk = false
    try {
      signatureOk = Boolean(await verifySignature(partPath, { ...availableMeta, sha256: actual256 }))
    } catch {
      signatureOk = false
    }
    if (!signatureOk) {
      rmSync(partPath, REMOVE_OPTIONS)
      updateState({
        phase: 'error',
        error: 'updater: signature verification failed for downloaded update',
        errorCode: 'SIGNATURE_INVALID',
      })
      return snapshot()
    }

    const nextStagedDir = join(stagingDir, `staged-next-${randomUUID()}`)
    mkdirSync(nextStagedDir, { mode: 0o700 })
    const stagedArtifact = join(nextStagedDir, filename)
    renameWithRetry(partPath, stagedArtifact)
    writeJsonAtomic(join(nextStagedDir, 'manifest.json'), {
      version: availableMeta.version,
      file: filename,
      size: received,
      sha512: actual512,
      sha256: actual256,
      signature: availableMeta.signature,
    })
    rmSync(stagedDir, REMOVE_OPTIONS)
    renameWithRetry(nextStagedDir, stagedDir)

    const finalPath = join(stagedDir, filename)
    writeJournal({ state: 'staged', version: availableMeta.version, file: filename, sha512: actual512, sha256: actual256 })
    updateState({ phase: 'verified', stagedFile: finalPath, received, total: received, error: '', errorCode: null })
    return snapshot()
  }

  async function installUpdate() {
    if (lock.isLocked()) {
      const active = lock.listActive()
      updateState({ phase: 'deferred', error: 'Update deferred while active operations are running', errorCode: 'ACTIVE_OPERATIONS' })
      return { ok: false, status: 'deferred', reason: 'active-operations', active }
    }

    const stagedMeta = readJsonSafe(stagedManifestPath)
    if (!stagedMeta?.file || !isSafeFilename(stagedMeta.file)) {
      if (stagedMeta?.file) rmSync(stagedDir, REMOVE_OPTIONS)
      updateState({ phase: 'error', stagedFile: null, error: 'No verified staged update is ready', errorCode: 'NO_STAGED_UPDATE' })
      return { ok: false, status: 'error', reason: 'no-staged-update' }
    }

    const filePath = join(stagedDir, stagedMeta.file)
    const check = verifyFileDigests(filePath, stagedMeta)
    if (!check.ok) {
      rmSync(stagedDir, REMOVE_OPTIONS)
      updateState({ phase: 'error', stagedFile: null, error: `Staged artifact failed verification: ${check.reason}`, errorCode: 'CHECKSUM_MISMATCH' })
      return { ok: false, status: 'error', reason: 'corrupt-staged-file' }
    }
    const sigOk = await verifySignature(filePath, stagedMeta)
    if (!sigOk) {
      rmSync(stagedDir, REMOVE_OPTIONS)
      updateState({ phase: 'error', stagedFile: null, error: 'Staged artifact signature invalid', errorCode: 'SIGNATURE_INVALID' })
      return { ok: false, status: 'error', reason: 'signature-invalid' }
    }

    // Re-check lock after async signature verification to close the TOCTOU window.
    if (lock.isLocked()) {
      const active = lock.listActive()
      updateState({ phase: 'deferred', error: 'Update deferred while active operations are running', errorCode: 'ACTIVE_OPERATIONS' })
      return { ok: false, status: 'deferred', reason: 'active-operations', active }
    }

    if (typeof applyInstall !== 'function') {
      throw new Error('updater: applyInstall handler is required to apply a staged update')
    }

    updateState({ phase: 'applying', error: '', errorCode: null })
    writeJournal({ state: 'applying', version: stagedMeta.version, file: stagedMeta.file })
    try {
      await applyInstall({ filePath, version: stagedMeta.version, manifest: stagedMeta })
      writeJournal({ state: 'applied', version: stagedMeta.version, file: stagedMeta.file })
      updateState({ phase: 'applied', error: '', errorCode: null })
      return { ok: true, status: 'applied', version: stagedMeta.version }
    } catch (error) {
      await rollbackInstall({
        previousVersion: currentVersion,
        failedVersion: stagedMeta.version,
        reason: error.message,
      })
      const failures = readJsonSafe(journalPath)?.failures
      writeJournal({ state: 'rolled-back', version: stagedMeta.version, reason: error.message, failures: (Number.isSafeInteger(failures) ? failures : 0) + 1 })
      updateState({ phase: 'rolled-back', error: error.message, errorCode: 'INSTALL_ROLLED_BACK' })
      return { ok: false, status: 'rolled-back', version: stagedMeta.version, error: error.message }
    }
  }

  function snapshot() {
    return {
      ...state,
      activeLocks: lock.listActive(),
      journal: readJsonSafe(journalPath),
    }
  }

  return {
    lock,
    snapshot,
    recover,
    checkForUpdates,
    downloadUpdate,
    installUpdate,
  }
}
