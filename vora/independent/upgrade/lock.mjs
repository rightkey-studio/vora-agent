/** Runtime lockfile validation, digest calculation, and release-consistency checks. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { COMMIT_PATTERN, UPSTREAM_TAG_PATTERN, engineRepository } from '../engine-source.mjs'

export { COMMIT_PATTERN, UPSTREAM_TAG_PATTERN }
export const REPO_ROOT = resolve(import.meta.dirname, '../../..')
export const DEFAULT_LOCK_PATH = resolve(import.meta.dirname, '../runtime-lock.json')
export const DEFAULT_DECISIONS_PATH = resolve(import.meta.dirname, '../upstream-decisions.json')
export const DEFAULT_RELEASE_PATH = resolve(import.meta.dirname, '../../release.json')
export const DEFAULT_ADAPTER_PACKAGE_PATH = resolve(import.meta.dirname, '../../packages/runtime-adapter/package.json')

const PROFILE_DIR = resolve(import.meta.dirname, '../profile')
export const PROFILE_PRESETS = ['standard', 'ptc', 'minimal', 'cordis']
/** Where the DSH source keeps the files below. */
export const UPSTREAM_PROFILE_PATH = 'packages/bundle/web-app'
/** Unmodified copies of the approved DSH version's files; `promote.mjs` replaces them, `lock.mjs --check` compares them. */
export const UPSTREAM_PROFILE_DIR = join(PROFILE_DIR, 'upstream')
export const UPSTREAM_PROFILE_FILES = ['cordis.patch.yml', ...PROFILE_PRESETS.map(name => `presets/${name}.patch.yml`)]
export const SHA256_PATTERN = /^[a-f0-9]{64}$/
export const REQUIRED_PLATFORMS = ['mac-arm64', 'win-x64']

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value && typeof value === 'object') {
    const out = {}
    for (const key of Object.keys(value).sort()) out[key] = canonicalize(value[key])
    return out
  }
  return value
}

/**
 * Deterministically serialize a JSON value with recursively sorted object keys.
 * @param {unknown} value JSON-compatible value.
 * @returns {string} Canonical JSON string.
 */
export function canonicalStringify(value) {
  return JSON.stringify(canonicalize(value))
}

/**
 * Compute lowercase hex SHA-256 of a UTF-8 string or Buffer.
 * @param {string|Buffer|Uint8Array} data Input payload.
 * @returns {string} 64-char hex digest.
 */
export function sha256(data) {
  return createHash('sha256').update(data).digest('hex')
}

/**
 * Compute lowercase hex SHA-256 of a file's raw bytes.
 * @param {string} filePath Absolute or relative file path.
 * @returns {string} 64-char hex digest.
 */
export function sha256File(filePath) {
  return sha256(readFileSync(filePath))
}

/**
 * Read one file of a DSH version.
 * @param {string} repository Git repository with that version (`engineRepository`).
 * @param {string} commit Commit id or tag.
 * @param {string} path Path inside the DSH source.
 * @returns {Buffer} File content.
 */
export function readUpstreamFile(repository, commit, path) {
  return execFileSync('git', ['show', `${commit}:${path}`], {
    cwd: repository,
    maxBuffer: 64 * 1024 ** 2,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

function readNormalizedText(filePath) {
  return readFileSync(filePath, 'utf8').replaceAll('\r\n', '\n')
}

/**
 * Compute deterministic SHA-256 over the Vora Host profile files and the 4 pinned DSH preset patches.
 * Line endings are normalized to LF so macOS and Windows produce identical digests.
 * @param {object} [options]
 * @param {string} [options.profileDir] Directory containing cordis.patch.yml and modules.json.
 * @param {(path: string) => string|Buffer} [options.readPreset] Reads `presets/<name>.patch.yml`; the copies kept in this repository by default.
 * @returns {string} 64-char hex SHA-256 digest.
 */
export function computeProfileSha256({
  profileDir = PROFILE_DIR,
  readPreset = path => readFileSync(join(UPSTREAM_PROFILE_DIR, path)),
} = {}) {
  const hash = createHash('sha256')
  const entries = [
    ['cordis.patch.yml', readNormalizedText(join(profileDir, 'cordis.patch.yml'))],
    ['modules.json', readNormalizedText(join(profileDir, 'modules.json'))],
  ]
  for (const preset of PROFILE_PRESETS) {
    const rel = `presets/${preset}.patch.yml`
    entries.push([rel, String(readPreset(rel)).replaceAll('\r\n', '\n')])
  }
  for (const [name, content] of entries) {
    hash.update(name + '\0' + content + '\0')
  }
  return hash.digest('hex')
}

/**
 * Extract the canonical DSH-runtime payload used to compute `lockDigest`.
 * Excludes `approval` metadata and Vora client release version fields so Vora-only
 * client releases leave `lockDigest` completely unchanged.
 * @param {object} lockData Parsed runtime-lock.json object.
 * @returns {object} Runtime-only projection.
 */
export function extractRuntimeDigestInput(lockData) {
  return {
    upstream: {
      tag: lockData?.upstream?.tag,
      commit: lockData?.upstream?.commit,
    },
    pnpmLockSha256: lockData?.pnpmLockSha256,
    profileSha256: lockData?.profileSha256,
    adapterVersion: lockData?.adapterVersion,
    dataFormats: lockData?.dataFormats,
    platforms: lockData?.platforms,
  }
}

/**
 * Compute deterministic SHA-256 `lockDigest` over the DSH-runtime fields of a lockfile.
 * @param {object} lockData Parsed runtime-lock.json object.
 * @returns {string} 64-char hex digest.
 */
export function computeLockDigest(lockData) {
  return sha256(canonicalStringify(extractRuntimeDigestInput(lockData)))
}

/**
 * Read and parse `runtime-lock.json`.
 * @param {string} [lockPath] Path to runtime-lock.json.
 * @returns {object} Parsed lock object.
 */
export function readRuntimeLock(lockPath = DEFAULT_LOCK_PATH) {
  return JSON.parse(readFileSync(lockPath, 'utf8'))
}

/**
 * Read and parse `vora/release.json`.
 * @param {string} [releasePath] Path to release.json.
 * @returns {object} Parsed release object.
 */
export function readReleaseManifest(releasePath = DEFAULT_RELEASE_PATH) {
  return JSON.parse(readFileSync(releasePath, 'utf8'))
}

/**
 * Validate the schema and internal digest integrity of a runtime lock object.
 * @param {object} lockData Parsed runtime-lock.json object.
 * @returns {{valid: boolean, errors: string[], lockDigest: string}} Validation result.
 */
export function validateRuntimeLock(lockData) {
  const errors = []
  if (!lockData || typeof lockData !== 'object' || Array.isArray(lockData)) {
    return { valid: false, errors: ['Lockfile must be a JSON object'], lockDigest: '' }
  }
  if (lockData.schemaVersion !== 1) errors.push(`Unsupported schemaVersion: ${lockData.schemaVersion}`)
  if (!lockData.upstream || typeof lockData.upstream !== 'object') {
    errors.push('Missing upstream object')
  } else {
    if (typeof lockData.upstream.tag !== 'string' || !UPSTREAM_TAG_PATTERN.test(lockData.upstream.tag)) {
      errors.push(`Invalid upstream.tag: ${lockData.upstream.tag}`)
    }
    if (typeof lockData.upstream.commit !== 'string' || !COMMIT_PATTERN.test(lockData.upstream.commit)) {
      errors.push(`Invalid upstream.commit: ${lockData.upstream.commit}`)
    }
  }
  if (typeof lockData.pnpmLockSha256 !== 'string' || !SHA256_PATTERN.test(lockData.pnpmLockSha256)) {
    errors.push(`Invalid pnpmLockSha256: ${lockData.pnpmLockSha256}`)
  }
  if (typeof lockData.profileSha256 !== 'string' || !SHA256_PATTERN.test(lockData.profileSha256)) {
    errors.push(`Invalid profileSha256: ${lockData.profileSha256}`)
  }
  if (typeof lockData.adapterVersion !== 'string' || lockData.adapterVersion.trim().length === 0) {
    errors.push('Missing adapterVersion')
  }
  const df = lockData.dataFormats
  if (!df || typeof df !== 'object') {
    errors.push('Missing dataFormats')
  } else {
    const s = df.session
    if (!s || typeof s !== 'object') {
      errors.push('Missing dataFormats.session')
    } else {
      if (!Number.isInteger(s.writerVersion) || s.writerVersion < 0) errors.push('Invalid dataFormats.session.writerVersion')
      if (!Number.isInteger(s.minSupportedVersion) || s.minSupportedVersion < 0) errors.push('Invalid dataFormats.session.minSupportedVersion')
      if (Number.isInteger(s.minSupportedVersion) && Number.isInteger(s.writerVersion) && s.minSupportedVersion > s.writerVersion) {
        errors.push('dataFormats.session.minSupportedVersion exceeds writerVersion')
      }
      if (!Number.isInteger(s.latestReleasedVersion) || s.latestReleasedVersion < 0) {
        errors.push('Invalid dataFormats.session.latestReleasedVersion')
      }
      if (typeof s.evidenceTag !== 'string' || s.evidenceTag.trim().length === 0) {
        errors.push('Missing dataFormats.session.evidenceTag')
      }
    }
    if (typeof df.minimumProductVersion !== 'string' || !df.minimumProductVersion.trim()) {
      errors.push('Missing dataFormats.minimumProductVersion')
    }
    if (typeof df.productionProductVersion !== 'string' || !df.productionProductVersion.trim()) {
      errors.push('Missing dataFormats.productionProductVersion')
    }
  }
  if (!lockData.platforms || typeof lockData.platforms !== 'object') {
    errors.push('Missing platforms')
  } else {
    for (const target of REQUIRED_PLATFORMS) {
      const entry = lockData.platforms[target]
      if (!entry || typeof entry !== 'object' || !entry.nativeModules || typeof entry.nativeModules !== 'object' || Array.isArray(entry.nativeModules)) {
        errors.push(`Missing platforms.${target}.nativeModules`)
      } else if (Object.keys(entry.nativeModules).length === 0) {
        errors.push(`Empty platforms.${target}.nativeModules`)
      } else {
        for (const [mod, ver] of Object.entries(entry.nativeModules)) {
          if (typeof ver !== 'string' || !ver.trim()) errors.push(`Invalid native module version for ${target}:${mod}`)
        }
      }
    }
  }
  const approval = lockData.approval
  if (!approval || typeof approval !== 'object') {
    errors.push('Missing approval metadata')
  } else {
    for (const field of ['approvedAt', 'approvedBy', 'decisionId', 'upgradePath', 'rollbackLimits']) {
      if (typeof approval[field] !== 'string' || !approval[field].trim()) {
        errors.push(`Missing approval.${field}`)
      }
    }
  }

  const computed = computeLockDigest(lockData)
  if (typeof lockData.lockDigest !== 'string' || !SHA256_PATTERN.test(lockData.lockDigest)) {
    errors.push(`Invalid lockDigest: ${lockData.lockDigest}`)
  } else if (lockData.lockDigest !== computed) {
    errors.push(`lockDigest mismatch: expected ${computed}, got ${lockData.lockDigest}`)
  }

  return { valid: errors.length === 0, errors, lockDigest: computed }
}

/**
 * Verify that `vora/release.json` upstream matches `runtime-lock.json` upstream.
 * @param {object} lockData Parsed runtime-lock.json.
 * @param {object} releaseData Parsed vora/release.json.
 * @returns {{consistent: boolean, errors: string[]}} Consistency result.
 */
export function verifyReleaseLockConsistency(lockData, releaseData) {
  const errors = []
  if (!releaseData?.upstream || typeof releaseData.upstream !== 'object') {
    errors.push('release.json is missing upstream object')
  } else {
    if (releaseData.upstream.tag !== lockData?.upstream?.tag) {
      errors.push(`Upstream tag mismatch: runtime-lock.json=${lockData?.upstream?.tag} vs release.json=${releaseData.upstream.tag}`)
    }
    if (releaseData.upstream.commit !== lockData?.upstream?.commit) {
      errors.push(`Upstream commit mismatch: runtime-lock.json=${lockData?.upstream?.commit} vs release.json=${releaseData.upstream.commit}`)
    }
  }
  return { consistent: errors.length === 0, errors }
}

/**
 * Verify that bumping Vora-only client release fields (`version`, `minimumVersion`)
 * leaves the runtime `lockDigest` invariant.
 * @param {object} lockData Parsed runtime-lock.json.
 * @param {object} beforeRelease Release manifest before Vora-only bump.
 * @param {object} afterRelease Release manifest after Vora-only bump.
 * @returns {{invariant: boolean, lockDigest: string, errors: string[]}} Invariance check result.
 */
export function verifyVoraOnlyReleaseInvariance(lockData, beforeRelease, afterRelease) {
  const errors = []
  const beforeCheck = verifyReleaseLockConsistency(lockData, beforeRelease)
  const afterCheck = verifyReleaseLockConsistency(lockData, afterRelease)
  errors.push(...beforeCheck.errors, ...afterCheck.errors)
  const digestBefore = computeLockDigest(lockData)
  const digestAfter = computeLockDigest(lockData)
  if (digestBefore !== digestAfter || digestBefore !== lockData.lockDigest) {
    errors.push('lockDigest changed or does not match lockData.lockDigest')
  }
  return { invariant: errors.length === 0, lockDigest: digestBefore, errors }
}

/**
 * Load and validate the approved production upstream runtime from `runtime-lock.json`
 * and assert `vora/release.json` agrees with it.
 * @param {object} [options]
 * @param {string} [options.lockPath]
 * @param {string} [options.releasePath]
 * @returns {{lock: object, release: object, upstream: {tag: string, commit: string}, engineVersion: string, pnpmLockSha256: string}}
 */
export function loadApprovedUpstream({
  lockPath = DEFAULT_LOCK_PATH,
  releasePath = DEFAULT_RELEASE_PATH,
} = {}) {
  const lock = readRuntimeLock(lockPath)
  const schema = validateRuntimeLock(lock)
  assert.ok(schema.valid, `Invalid runtime-lock.json: ${schema.errors.join('; ')}`)
  const release = readReleaseManifest(releasePath)
  const consistency = verifyReleaseLockConsistency(lock, release)
  assert.ok(consistency.consistent, `Runtime lock and release.json disagree: ${consistency.errors.join('; ')}`)
  return {
    lock,
    release,
    upstream: lock.upstream,
    engineVersion: lock.upstream.tag.replace(/^dsh-v/, ''),
    pnpmLockSha256: lock.pnpmLockSha256,
  }
}

/**
 * Full repository consistency check for `runtime-lock.json`:
 * schema + `lockDigest` + `release.json` upstream + live `profileSha256` + `adapterVersion`, then the DSH source itself:
 * the `pnpm-lock.yaml` digest and the copies in `profile/upstream`. The source is downloaded when it is not there yet.
 * @param {object} [options]
 * @param {string} [options.lockPath]
 * @param {string} [options.releasePath]
 * @param {string} [options.adapterPackagePath]
 * @returns {{passed: boolean, errors: string[], lockDigest: string, upstream: {tag: string, commit: string}|null}}
 */
export function checkRuntimeLock({
  lockPath = DEFAULT_LOCK_PATH,
  releasePath = DEFAULT_RELEASE_PATH,
  adapterPackagePath = DEFAULT_ADAPTER_PACKAGE_PATH,
} = {}) {
  const lock = readRuntimeLock(lockPath)
  const schema = validateRuntimeLock(lock)
  const errors = [...schema.errors]

  const release = readReleaseManifest(releasePath)
  const relCheck = verifyReleaseLockConsistency(lock, release)
  errors.push(...relCheck.errors)

  const actualProfileSha = computeProfileSha256()
  if (lock.profileSha256 !== actualProfileSha) {
    errors.push(`profileSha256 mismatch: lock=${lock.profileSha256}, actual=${actualProfileSha}`)
  }

  const adapterPkg = JSON.parse(readFileSync(adapterPackagePath, 'utf8'))
  if (lock.adapterVersion !== adapterPkg.version) {
    errors.push(`adapterVersion mismatch: lock=${lock.adapterVersion}, package.json=${adapterPkg.version}`)
  }

  const commit = lock?.upstream?.commit ?? ''
  if (COMMIT_PATTERN.test(commit)) {
    try {
      const repository = engineRepository(commit)
      const actualPnpmSha = sha256(readUpstreamFile(repository, commit, 'pnpm-lock.yaml'))
      if (lock.pnpmLockSha256 !== actualPnpmSha) {
        errors.push(`pnpmLockSha256 mismatch at ${commit}: lock=${lock.pnpmLockSha256}, git=${actualPnpmSha}`)
      }
      for (const file of UPSTREAM_PROFILE_FILES) {
        if (sha256(readUpstreamFile(repository, commit, `${UPSTREAM_PROFILE_PATH}/${file}`)) !== sha256File(join(UPSTREAM_PROFILE_DIR, file))) {
          errors.push(`profile/upstream/${file} differs from the DSH source at ${commit}`)
        }
      }
    } catch (error) {
      errors.push(`Unable to verify the DSH source at ${commit}: ${error.message}`)
    }
  }

  return {
    passed: errors.length === 0,
    errors,
    lockDigest: schema.lockDigest,
    upstream: lock?.upstream ?? null,
  }
}

function parseArgs(argv) {
  const opts = { check: false, digest: false, json: false, lockPath: DEFAULT_LOCK_PATH, releasePath: DEFAULT_RELEASE_PATH }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--check') opts.check = true
    else if (arg === '--digest') opts.digest = true
    else if (arg === '--json') opts.json = true
    else if (arg === '--lock') opts.lockPath = resolve(argv[++i])
    else if (arg === '--release') opts.releasePath = resolve(argv[++i])
    else throw new Error(`Unknown argument: ${arg}`)
  }
  return opts
}

if (import.meta.main) {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.digest) {
    const lock = readRuntimeLock(opts.lockPath)
    const digest = computeLockDigest(lock)
    console.log(opts.json ? JSON.stringify({ lockDigest: digest }) : digest)
  } else {
    const result = checkRuntimeLock({ lockPath: opts.lockPath, releasePath: opts.releasePath })
    if (opts.json) console.log(JSON.stringify(result, null, 2))
    else if (result.passed) console.log(`OK runtime-lock.json ${result.upstream.tag} (${result.upstream.commit.slice(0, 12)}) digest=${result.lockDigest.slice(0, 16)}`)
    else {
      for (const err of result.errors) console.error('ERROR:', err)
    }
    if (!result.passed) process.exit(1)
  }
}
