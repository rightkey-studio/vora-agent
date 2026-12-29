/**
 * Independent Vora Agent desktop auto-updater.
 *
 * Zero-npm-dependency module suitable for running directly inside packaged `app.asar`:
 * - Manual installer download when this copy cannot replace itself (location, repeated failures)
 * - `minimumVersion` from the feed, remembered across launches, marks the running version as no longer usable
 * - Active-task update lock that refuses cutover while tasks, approvals, or uploads are active
 * - Reads the per-platform, per-architecture JSON manifest (./update-manifest.mjs) and follows it only when signed by us
 * - Downloads that continue where they stopped, across launches, and are staged only after size and SHA-256 match
 * - Interrupted-download and corrupt-file recovery
 * - Journaled cutover and safe rollback when installation fails
 */
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { basename, join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import {
  PRODUCT_RELEASES_URL,
  PRODUCT_UPDATE_FEED_OVERRIDE_ENV,
  PRODUCT_UPDATE_FEED_URL,
  PRODUCT_UPDATE_PUBLIC_KEY,
} from '../../independent/brand.mjs'
import { renameWithRetry } from './rename.mjs'
import { compareVersions, MEDIA_TYPES, parseUpdateManifest, updateManifestName, verifyUpdateManifest } from './update-manifest.mjs'

const VERSION = /^\d+\.\d+\.\d+$/u
const REMOVE_OPTIONS = Object.freeze({ recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
const MAX_MANIFEST_BYTES = 256 * 1024
const DEFAULT_TIMEOUT_MS = 30_000
const MAX_REDIRECTS = 5
/** A partial download, named after the SHA-256 of the file it will become so a later attempt can continue it. */
const RESUMABLE_PART = /^incoming-([0-9a-f]{64})\.part$/u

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
 * Simple HTTP(S) GET returning a readable response stream with redirect and timeout guards.
 * @param {string} url
 * @param {{ offset?: number, timeoutMs?: number, redirects?: number }} [options] `offset` asks for the file from that
 *   byte on; a server that honors it answers 206 on the stream's `statusCode`, any other sends the whole file with 200.
 */
export async function defaultFetchStream(url, { offset = 0, timeoutMs = DEFAULT_TIMEOUT_MS, redirects = MAX_REDIRECTS } = {}) {
  const target = new URL(url)
  if (target.protocol !== 'https:' && target.protocol !== 'http:') {
    throw new Error(`updater: unsupported protocol for ${url}`)
  }
  return new Promise((resolve, reject) => {
    const requestFn = target.protocol === 'https:' ? httpsRequest : httpRequest
    const req = requestFn(target, { headers: { 'cache-control': 'no-cache', ...(offset > 0 && { range: `bytes=${offset}-` }) } }, res => {
      const status = res.statusCode ?? 0
      const location = res.headers.location
      if (status >= 300 && status < 400 && location) {
        res.resume()
        if (redirects <= 0) return reject(new Error(`updater: too many redirects for ${url}`))
        const next = new URL(location, target)
        if (target.protocol === 'https:' && next.protocol !== 'https:') {
          return reject(new Error(`updater: refusing https->http downgrade for ${url}`))
        }
        return resolve(defaultFetchStream(next.href, { offset, timeoutMs, redirects: redirects - 1 }))
      }
      const continued = offset > 0 && status === 206 && res.headers['content-range']?.startsWith(`bytes ${offset}-`)
      if (status !== 200 && !continued) {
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
      throw new Error('updater: update manifest exceeds size limit')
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
  const actual256 = createHash('sha256').update(readFileSync(filePath)).digest('hex')
  if (actual256 !== expected.sha256) return { ok: false, reason: 'sha256 mismatch' }
  return { ok: true, size: stat.size }
}

/**
 * Release page that serves the installer for a version, for every case the running copy cannot replace itself.
 * @param {string} version
 * @returns {string}
 */
export function releasePage(version) {
  return `${PRODUCT_RELEASES_URL}v${encodeURIComponent(version)}`
}

/** Consecutive installs that did not take before updates fall back to the installer download. */
export const MAX_INSTALL_FAILURES = 3

/**
 * Create the independent desktop auto-updater controller.
 * @param {{
 *   currentVersion: string,
 *   platform?: NodeJS.Platform,
 *   arch?: string,
 *   stagingDir: string,
 *   feedUrl?: string,
 *   publicKey?: string,
 *   lock?: ReturnType<typeof createUpdateLock>,
 *   fetchStream?: (url: string, options?: { offset?: number }) => Promise<AsyncIterable<Buffer>>,
 *   verifySignature?: (filePath: string, info: object) => Promise<boolean> | boolean,
 *   applyInstall?: (payload: { filePath: string, version: string, manifest: object }) => Promise<void> | void,
 *   rollbackInstall?: (payload: { previousVersion: string, failedVersion: string, reason: string }) => Promise<void> | void,
 *   installOutcome?: () => { state?: string, reason: string } | undefined,
 *   installBlocker?: () => string | undefined,
 *   onChange?: (state: object) => void,
 *   env?: NodeJS.ProcessEnv,
 * }} options `installBlocker` names why this copy cannot replace itself (for example `not-in-applications`);
 *   updates then stop at `manual-required` with the release page. `onChange` sees every state change.
 */
export function createDesktopUpdater(options) {
  const {
    currentVersion,
    platform = process.platform,
    arch = process.arch,
    stagingDir,
    publicKey = PRODUCT_UPDATE_PUBLIC_KEY,
    lock = createUpdateLock(),
    fetchStream = defaultFetchStream,
    verifySignature = async () => true,
    applyInstall,
    rollbackInstall = async () => {},
    installOutcome = () => undefined,
    installBlocker = () => undefined,
    onChange = () => {},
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
  const feedPath = join(stagingDir, 'feed.json')
  const stagedDir = join(stagingDir, 'staged')
  const stagedManifestPath = join(stagedDir, 'manifest.json')

  const required = minimumVersion => minimumVersion !== null && compareVersions(currentVersion, minimumVersion) < 0
  const lastFeed = readJsonSafe(feedPath)
  const knownMinimum = typeof lastFeed?.minimumVersion === 'string' && VERSION.test(lastFeed.minimumVersion) ? lastFeed.minimumVersion : null

  let state = {
    phase: 'idle',
    currentVersion,
    availableVersion: null,
    minimumVersion: knownMinimum,
    required: required(knownMinimum),
    manualUrl: null,
    manualReason: null,
    received: 0,
    total: 0,
    stagedFile: null,
    changes: [],
    media: null,
    error: '',
    errorCode: null,
  }
  let availableMeta = null

  const updateState = patch => {
    state = { ...state, ...patch }
    onChange(state)
  }

  function writeJournal(entry) {
    const failures = readJsonSafe(journalPath)?.failures
    writeJsonAtomic(journalPath, {
      ...(Number.isSafeInteger(failures) && { failures }),
      ...entry,
      updatedAt: new Date().toISOString(),
    })
  }

  const partOf = sha256 => join(stagingDir, `incoming-${sha256}.part`)

  /**
   * Remove what an interrupted run left behind.
   * @param {string} [offered] SHA-256 of the package the feed offers; partial downloads of any other are dropped.
   *   Without it, before the feed is read, every partial download that could still be continued stays.
   */
  function cleanOrphanedTempEntries(offered) {
    if (!existsSync(stagingDir)) return 0
    let removed = 0
    for (const entry of readdirSync(stagingDir)) {
      const part = RESUMABLE_PART.exec(entry)
      if (part ? offered !== undefined && part[1] !== offered
        : (entry.startsWith('incoming-') && entry.endsWith('.part')) || entry.startsWith('staged-next-')) {
        rmSync(join(stagingDir, entry), REMOVE_OPTIONS)
        removed++
      }
    }
    return removed
  }

  /** Why this copy must take the installer instead of replacing itself, or undefined. */
  function manualReason() {
    const journal = readJsonSafe(journalPath)
    if (journal?.state === 'install-failed' || journal?.state === 'rolled-back') {
      if (journal.rolledBack === true || (Number.isSafeInteger(journal.failures) && journal.failures >= MAX_INSTALL_FAILURES)) return 'install-failed'
    }
    return installBlocker()
  }

  function readStaged() {
    const meta = readJsonSafe(stagedManifestPath)
    if (!isSafeFilename(meta?.file) || typeof meta.version !== 'string') return null
    if (platform !== 'win32') return meta
    // Startup can run an executable offline. Its digest must still come from a signed release.
    try {
      verifyUpdateManifest(meta.signedManifest, publicKey)
      const signed = parseUpdateManifest(meta.signedManifest)
      if (signed.version !== meta.version || compareVersions(signed.version, currentVersion) <= 0
        || signed.package.size !== meta.size || signed.package.sha256 !== meta.sha256
        || basename(new URL(signed.package.url, resolvedFeed).pathname) !== meta.file
        || !meta.file.endsWith('.exe')) return null
      return meta
    } catch (error) {
      console.warn('updater: invalid staged Windows manifest', error)
      return null
    }
  }

  /** The staged version's highlight clip, or null when it has none. */
  function stagedMedia() {
    const media = readStaged()?.media
    if (!isSafeFilename(media?.file) || !Object.values(MEDIA_TYPES).includes(media.type)) return null
    const path = join(stagedDir, media.file)
    return existsSync(path) ? { path, type: media.type } : null
  }

  /**
   * Recover from interrupted downloads, corrupt staged files, or a mid-cutover crash on startup,
   * and settle an install handed off before the last exit: the running version shows whether it took.
   * `failures` counts consecutive installs that did not take; an installed update, from here or from the
   * installer, resets it. `rolledBack` records that the swap had to restore the previous copy.
   */
  async function recover() {
    mkdirSync(stagingDir, { recursive: true, mode: 0o700 })
    const cleanedPartials = cleanOrphanedTempEntries()
    let rolledBack = false
    let purgedCorrupt = false
    let installed = null
    let installFailed = null

    const journal = readJsonSafe(journalPath)
    const reached = typeof journal?.version === 'string' && compareVersions(currentVersion, journal.version) >= 0
    if (journal?.state === 'applied' || ((journal?.state === 'install-failed' || journal?.state === 'rolled-back') && reached)) {
      if (reached) {
        rmSync(stagedDir, REMOVE_OPTIONS)
        writeJsonAtomic(journalPath, { state: 'installed', version: journal.version, updatedAt: new Date().toISOString() })
        installed = journal.version
      } else {
        const outcome = installOutcome()
        const reason = outcome?.reason || 'not-installed'
        const failures = (Number.isSafeInteger(journal.failures) ? journal.failures : 0) + 1
        writeJsonAtomic(journalPath, {
          state: 'install-failed', version: journal.version, reason, failures,
          ...(outcome?.state === 'rolled-back' && { rolledBack: true }),
          updatedAt: new Date().toISOString(),
        })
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

    if (existsSync(stagedManifestPath)) {
      const stagedMeta = readStaged()
      if (!stagedMeta) {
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

  /**
   * Read this platform and architecture's update manifest, check its signature and fields, without changing state.
   * @returns {Promise<ReturnType<typeof parseUpdateManifest> & { signedManifest: string }>} Parsed fields and the signed text for offline verification.
   */
  async function readFeed() {
    const stream = await fetchStream(new URL(updateManifestName(platform, arch), resolvedFeed).href)
    const text = await readStreamText(stream)
    verifyUpdateManifest(text, publicKey)
    return { ...parseUpdateManifest(text), signedManifest: text }
  }

  /**
   * Check the feed. Remembers its `minimumVersion` for the next launch, drops a staged update the feed no longer
   * offers, and reports a staged copy of the offered version as `verified` without downloading it again.
   */
  async function checkForUpdates() {
    mkdirSync(stagingDir, { recursive: true, mode: 0o700 })
    cleanOrphanedTempEntries()
    updateState({ phase: 'checking', error: '', errorCode: null })
    let meta
    try {
      meta = await readFeed()
    } catch (error) {
      updateState({ phase: 'error', error: error.message, errorCode: 'CHECK_FAILED' })
      return snapshot()
    }
    availableMeta = meta
    cleanOrphanedTempEntries(meta.package.sha256)
    writeJsonAtomic(feedPath, { version: meta.version, minimumVersion: meta.minimumVersion, checkedAt: new Date().toISOString() })
    const feedState = { availableVersion: meta.version, minimumVersion: meta.minimumVersion, required: required(meta.minimumVersion),
      changes: meta.changes.filter(entry => compareVersions(entry.version, currentVersion) > 0), media: null }

    const staged = readStaged()
    if (staged && staged.version !== meta.version) {
      rmSync(stagedDir, REMOVE_OPTIONS)
      if (readJsonSafe(journalPath)?.state === 'staged') writeJournal({ state: 'withdrawn', version: staged.version })
    }
    if (compareVersions(meta.version, currentVersion) <= 0) {
      updateState({ ...feedState, phase: 'up-to-date', manualUrl: null, manualReason: null, stagedFile: null })
      return snapshot()
    }
    const reason = manualReason()
    if (reason) {
      updateState({ ...feedState, phase: 'manual-required', manualUrl: releasePage(meta.version), manualReason: reason })
      return snapshot()
    }
    if (staged?.version === meta.version && staged.sha256 === meta.package.sha256) {
      const stagedPath = join(stagedDir, staged.file)
      if (verifyFileDigests(stagedPath, staged).ok) {
        updateState({ ...feedState, phase: 'verified', manualUrl: null, manualReason: null, stagedFile: stagedPath, media: stagedMedia(), received: staged.size, total: staged.size })
        return snapshot()
      }
    }
    updateState({ ...feedState, phase: 'available', manualUrl: null, manualReason: null, received: 0, total: meta.package.size })
    return snapshot()
  }

  /**
   * Download the version's highlight clip next to the staged package. The update does not depend on it: without one,
   * or when it cannot be fetched, the card shows text only.
   * @returns {Promise<{ file: string, type: string } | undefined>} What the staged manifest records.
   */
  async function downloadMedia(media, directory) {
    if (media === null) return undefined
    const extension = Object.keys(MEDIA_TYPES).find(key => MEDIA_TYPES[key] === media.type)
    const file = `highlight.${extension}`
    const path = join(directory, file)
    try {
      const url = new URL(media.url, resolvedFeed)
      if (feedOrigin.protocol === 'https:' && url.protocol !== 'https:') throw new Error(`refusing ${url.protocol} media`)
      let received = 0
      const limit = new Transform({
        transform(chunk, _enc, done) {
          received += chunk.length
          done(received > media.size ? new Error('media exceeded expected size') : null, chunk)
        },
      })
      await pipeline(await fetchStream(url.href), limit, createWriteStream(path, { mode: 0o600 }))
      const check = verifyFileDigests(path, media)
      if (!check.ok) throw new Error(check.reason)
      return { file, type: media.type }
    } catch (error) {
      console.warn('updater: highlight clip skipped', error)
      rmSync(path, REMOVE_OPTIONS)
      return undefined
    }
  }

  /**
   * Download and verify the version the last check found, continuing an earlier partial download of the same file.
   * Aborting `signal` or losing the connection stages nothing and keeps the bytes received for the next attempt.
   * @param {{ signal?: AbortSignal }} [options]
   */
  async function downloadUpdate({ signal } = {}) {
    if (!availableMeta) throw new Error('updater: call checkForUpdates() before downloadUpdate()')
    const meta = { version: availableMeta.version, ...availableMeta.package }
    const reason = manualReason()
    if (reason) {
      updateState({ phase: 'manual-required', manualUrl: releasePage(meta.version), manualReason: reason })
      return snapshot()
    }

    mkdirSync(stagingDir, { recursive: true, mode: 0o700 })
    cleanOrphanedTempEntries(meta.sha256)

    const downloadTarget = new URL(meta.url, resolvedFeed)
    if (downloadTarget.protocol !== 'https:' && downloadTarget.protocol !== 'http:') {
      updateState({ phase: 'error', error: `updater: unsupported artifact protocol ${downloadTarget.protocol}`, errorCode: 'INVALID_ARTIFACT_URL' })
      return snapshot()
    }
    if (feedOrigin.protocol === 'https:' && downloadTarget.protocol !== 'https:') {
      updateState({ phase: 'error', error: 'updater: refusing https feed -> http artifact downgrade', errorCode: 'INSECURE_DOWNGRADE' })
      return snapshot()
    }

    const filename = basename(downloadTarget.pathname)
    if (!isSafeFilename(filename) || (platform === 'win32' && !filename.endsWith('.exe'))) {
      updateState({ phase: 'error', error: `updater: unsafe artifact filename "${filename}"`, errorCode: 'INVALID_ARTIFACT_NAME' })
      return snapshot()
    }

    const existingMeta = readStaged()
    if (existingMeta?.version === meta.version && existingMeta.file === filename && existingMeta.sha256 === meta.sha256) {
      const existingPath = join(stagedDir, filename)
      const check = verifyFileDigests(existingPath, meta)
      if (check.ok && await verifySignature(existingPath, meta)) {
        updateState({ phase: 'verified', stagedFile: existingPath, media: stagedMedia(), received: check.size, total: check.size, error: '', errorCode: null })
        return snapshot()
      }
      rmSync(stagedDir, REMOVE_OPTIONS)
    }

    const partPath = partOf(meta.sha256)
    let sha256Hash = createHash('sha256')
    let received = existsSync(partPath) ? statSync(partPath).size : 0
    if (received > meta.size) {
      rmSync(partPath, REMOVE_OPTIONS)
      received = 0
    }
    updateState({ phase: 'downloading', received, total: meta.size, error: '', errorCode: null })

    try {
      if (received > 0) for await (const chunk of createReadStream(partPath)) sha256Hash.update(chunk)
      if (received < meta.size) {
        const stream = await fetchStream(downloadTarget.href, { offset: received })
        const continued = received > 0 && stream.statusCode === 206
        if (!continued) {
          sha256Hash = createHash('sha256')
          received = 0
        }
        const meter = new Transform({
          transform(chunk, _enc, done) {
            received += chunk.length
            if (received > meta.size) {
              return done(Object.assign(new Error('updater: download exceeded expected size'), { code: 'DOWNLOAD_OVERSIZED' }))
            }
            sha256Hash.update(chunk)
            updateState({ received })
            done(null, chunk)
          },
        })
        await pipeline(stream, meter, createWriteStream(partPath, { mode: 0o600, flags: continued ? 'a' : 'w' }), ...(signal ? [{ signal }] : []))
      }
    } catch (error) {
      if (error.code === 'DOWNLOAD_OVERSIZED') rmSync(partPath, REMOVE_OPTIONS)
      updateState({
        phase: 'error',
        error: error.message,
        errorCode: signal?.aborted ? 'DOWNLOAD_ABORTED' : error.code === 'DOWNLOAD_OVERSIZED' ? 'DOWNLOAD_OVERSIZED' : 'DOWNLOAD_INTERRUPTED',
      })
      return snapshot()
    }

    if (received !== meta.size) {
      updateState({
        phase: 'error',
        error: `updater: interrupted download (${received} of ${meta.size} bytes)`,
        errorCode: 'DOWNLOAD_INTERRUPTED',
      })
      return snapshot()
    }

    const actual256 = sha256Hash.digest('hex')
    if (actual256 !== meta.sha256) {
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
      signatureOk = Boolean(await verifySignature(partPath, meta))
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
    const media = await downloadMedia(availableMeta.media, nextStagedDir)
    writeJsonAtomic(join(nextStagedDir, 'manifest.json'), {
      version: meta.version,
      file: filename,
      size: received,
      sha256: actual256,
      ...(platform === 'win32' && { signedManifest: availableMeta.signedManifest }),
      ...(media && { media }),
    })
    rmSync(stagedDir, REMOVE_OPTIONS)
    renameWithRetry(nextStagedDir, stagedDir)

    const finalPath = join(stagedDir, filename)
    writeJournal({ state: 'staged', version: meta.version, file: filename, sha256: actual256 })
    updateState({ phase: 'verified', stagedFile: finalPath, media: stagedMedia(), received, total: received, error: '', errorCode: null })
    return snapshot()
  }

  /**
   * The version downloaded during an earlier run and never tried, which the next launch installs before opening.
   * @returns {string | null}
   */
  function pendingInstall() {
    const staged = readStaged()
    if (!staged || compareVersions(staged.version, currentVersion) <= 0) return null
    if (readJsonSafe(journalPath)?.state !== 'staged' || manualReason()) return null
    return staged.version
  }

  async function installUpdate() {
    if (lock.isLocked()) {
      const active = lock.listActive()
      updateState({ phase: 'deferred', error: 'Update deferred while active operations are running', errorCode: 'ACTIVE_OPERATIONS' })
      return { ok: false, status: 'deferred', reason: 'active-operations', active }
    }

    const stagedMeta = readStaged()
    if (!stagedMeta) {
      if (existsSync(stagedManifestPath)) rmSync(stagedDir, REMOVE_OPTIONS)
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
      const blocked = manualReason()
      if (blocked) updateState({ phase: 'manual-required', manualUrl: releasePage(stagedMeta.version), manualReason: blocked })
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
    readFeed,
    checkForUpdates,
    downloadUpdate,
    pendingInstall,
    installUpdate,
  }
}
