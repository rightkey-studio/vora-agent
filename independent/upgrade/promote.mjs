/** Record upstream evaluation decisions (skip/defer) and gate-checked runtime promotions (adopt). */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { engineRepository } from '../engine-source.mjs'
import {
  COMMIT_PATTERN,
  DEFAULT_DECISIONS_PATH,
  DEFAULT_LOCK_PATH,
  DEFAULT_RELEASE_PATH,
  SHA256_PATTERN,
  UPSTREAM_PROFILE_DIR,
  UPSTREAM_PROFILE_FILES,
  UPSTREAM_PROFILE_PATH,
  UPSTREAM_TAG_PATTERN,
  computeLockDigest,
  computeProfileSha256,
  readReleaseManifest,
  readRuntimeLock,
  readUpstreamFile,
  sha256,
  validateRuntimeLock,
} from './lock.mjs'

const VALID_DECISIONS = new Set(['adopt', 'defer', 'skip'])

function readJsonFile(filePath, label) {
  if (!filePath || !existsSync(filePath)) {
    throw new Error(`Missing required ${label} file: ${filePath ?? '(not provided)'}`)
  }
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'))
  } catch (error) {
    throw new Error(`Invalid JSON in ${label} (${filePath}): ${error.message}`)
  }
}

function writeJsonFile(filePath, data) {
  writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8')
}

function readDecisionsLedger(decisionsPath) {
  if (!existsSync(decisionsPath)) {
    return { schemaVersion: 1, decisions: [] }
  }
  const ledger = readJsonFile(decisionsPath, 'upstream-decisions.json')
  if (ledger.schemaVersion !== 1 || !Array.isArray(ledger.decisions)) {
    throw new Error(`Invalid upstream-decisions.json schema at ${decisionsPath}`)
  }
  return ledger
}

function extractReportCommit(report) {
  return report?.candidate?.commit ?? report?.upstream?.commit ?? report?.runtime?.upstream?.commit ?? report?.commit ?? null
}

function extractReportTag(report) {
  return report?.candidate?.tag ?? report?.upstream?.tag ?? report?.runtime?.upstream?.tag ?? report?.tag ?? null
}

function resolvePnpmLockSha256({ commit, pnpmLockSha256, gateReport, repository }) {
  const provided = pnpmLockSha256 ??
    gateReport?.digests?.candidatePnpmLockSha256 ??
    gateReport?.candidate?.pnpmLockSha256
  if (provided) return provided
  return sha256(readUpstreamFile(repository, commit, 'pnpm-lock.yaml'))
}

function resolveProfileSha256({ profileSha256, gateReport, profileFiles }) {
  const provided = profileSha256 ??
    gateReport?.digests?.profileSha256 ??
    gateReport?.candidate?.profileSha256
  if (provided) return provided
  return computeProfileSha256({ readPreset: path => profileFiles.get(path) })
}

/**
 * Record a `skip` or `defer` decision, or promote an `adopt` candidate after validating
 * compatibility gate and regression reports.
 * @param {object} options
 * @param {'adopt'|'defer'|'skip'} options.decision
 * @param {string} options.tag Candidate upstream tag (`dsh-v...`).
 * @param {string} options.commit Candidate 40-char git commit SHA.
 * @param {string} options.reason Human-readable justification.
 * @param {string} [options.category] Change classification category.
 * @param {string} [options.upgradePath] Required for `adopt`.
 * @param {string} [options.rollbackLimits] Required for `adopt`.
 * @param {string} [options.approvedBy] Operator or CI actor name.
 * @param {string} [options.evaluatedAt] ISO timestamp override.
 * @param {string} [options.decisionId] Optional explicit decision ID.
 * @param {string} [options.gateReportPath] Required for `adopt`.
 * @param {string} [options.regressionReportPath] Required for `adopt`.
 * @param {object} [options.diffSummary] Optional diff summary metadata.
 * @param {string} [options.pnpmLockSha256] Optional explicit pnpm-lock.yaml SHA-256 for `adopt`.
 * @param {string} [options.profileSha256] Optional explicit profile SHA-256 for `adopt`.
 * @param {object} [options.dataFormats] Optional updated dataFormats block for `adopt`.
 * @param {object} [options.platforms] Optional updated platforms block for `adopt`.
 * @param {string} [options.lockPath] Path to runtime-lock.json.
 * @param {string} [options.decisionsPath] Path to upstream-decisions.json.
 * @param {string} [options.releasePath] Path to vora/release.json.
 * @param {string} [options.profileSourceDir] Where `adopt` puts the candidate's copies of UPSTREAM_PROFILE_FILES.
 * @param {string} [options.repository] Git repository with the candidate; the DSH source is downloaded by default.
 * @returns {{decisionEntry: object, mutatedRuntimeLock: boolean, lockDigest: string|null}}
 */
export function promoteDecision({
  decision,
  tag,
  commit,
  reason,
  category,
  upgradePath = '',
  rollbackLimits = '',
  approvedBy = process.env.USER || process.env.GITHUB_ACTOR || 'vora-operator',
  evaluatedAt = new Date().toISOString(),
  decisionId,
  gateReportPath,
  regressionReportPath,
  diffSummary = null,
  pnpmLockSha256,
  profileSha256,
  dataFormats,
  platforms,
  lockPath = DEFAULT_LOCK_PATH,
  decisionsPath = DEFAULT_DECISIONS_PATH,
  releasePath = DEFAULT_RELEASE_PATH,
  profileSourceDir = UPSTREAM_PROFILE_DIR,
  repository,
}) {
  if (!VALID_DECISIONS.has(decision)) {
    throw new Error(`Invalid decision "${decision}"; expected one of: adopt, defer, skip`)
  }
  if (typeof tag !== 'string' || !UPSTREAM_TAG_PATTERN.test(tag)) {
    throw new Error(`Invalid candidate tag: ${tag}`)
  }
  if (typeof commit !== 'string' || !COMMIT_PATTERN.test(commit)) {
    throw new Error(`Invalid candidate commit SHA: ${commit}`)
  }
  if (typeof reason !== 'string' || !reason.trim()) {
    throw new Error('A non-empty --reason is required for every upstream decision')
  }

  const resolvedCategory = (category && category.trim()) || (decision === 'skip' ? 'official-ui-only' : 'host-runtime')
  const resolvedDecisionId = decisionId || `dec-${tag}-${decision}-${evaluatedAt.replace(/[^0-9]/g, '').slice(0, 14)}`

  if (decision === 'skip' || decision === 'defer') {
    const ledger = readDecisionsLedger(decisionsPath)
    const entry = {
      decisionId: resolvedDecisionId,
      tag,
      commit,
      evaluatedAt,
      decision,
      category: resolvedCategory,
      reason: reason.trim(),
      diffSummary,
      upgradePath: upgradePath.trim() || null,
      rollbackLimits: rollbackLimits.trim() || null,
      evidence: {
        gateReport: gateReportPath ?? null,
        regressionReport: regressionReportPath ?? null,
      },
    }
    ledger.decisions.push(entry)
    writeJsonFile(decisionsPath, ledger)
    return { decisionEntry: entry, mutatedRuntimeLock: false, lockDigest: null }
  }

  // `adopt` guardrails: fail loud before mutating any file.
  if (typeof upgradePath !== 'string' || !upgradePath.trim()) {
    throw new Error('Promotion (adopt) requires a non-empty --upgrade-path')
  }
  if (typeof rollbackLimits !== 'string' || !rollbackLimits.trim()) {
    throw new Error('Promotion (adopt) requires a non-empty --rollback-limits')
  }

  const gateReport = readJsonFile(gateReportPath, 'compatibility gate report')
  if (gateReport.passed !== true) {
    throw new Error(`Compatibility gate report did not pass (passed=${gateReport.passed})`)
  }
  if (Array.isArray(gateReport.violations) && gateReport.violations.length > 0) {
    throw new Error(`Compatibility gate report contains ${gateReport.violations.length} violation(s)`)
  }
  const gateCommit = extractReportCommit(gateReport)
  if (gateCommit !== commit) {
    throw new Error(`Compatibility gate report commit mismatch: expected ${commit}, got ${gateCommit}`)
  }
  const gateTag = extractReportTag(gateReport)
  if (gateTag && gateTag !== tag) {
    throw new Error(`Compatibility gate report tag mismatch: expected ${tag}, got ${gateTag}`)
  }

  const regressionReport = readJsonFile(regressionReportPath, 'candidate regression report')
  if (regressionReport.passed !== true) {
    throw new Error(`Candidate regression report did not pass (passed=${regressionReport.passed})`)
  }
  const regCommit = extractReportCommit(regressionReport)
  if (regCommit !== commit) {
    throw new Error(`Candidate regression report commit mismatch: expected ${commit}, got ${regCommit}`)
  }
  const regTag = extractReportTag(regressionReport)
  if (regTag && regTag !== tag) {
    throw new Error(`Candidate regression report tag mismatch: expected ${tag}, got ${regTag}`)
  }

  const currentLock = readRuntimeLock(lockPath)
  const currentRelease = readReleaseManifest(releasePath)
  const ledger = readDecisionsLedger(decisionsPath)

  const source = repository ?? engineRepository(commit)
  const profileFiles = new Map(UPSTREAM_PROFILE_FILES.map(file => [file, readUpstreamFile(source, commit, `${UPSTREAM_PROFILE_PATH}/${file}`)]))
  const resolvedPnpmSha = resolvePnpmLockSha256({ commit, pnpmLockSha256, gateReport, repository: source })
  if (!SHA256_PATTERN.test(resolvedPnpmSha)) {
    throw new Error(`Invalid resolved pnpmLockSha256: ${resolvedPnpmSha}`)
  }
  const resolvedProfileSha = resolveProfileSha256({ profileSha256, gateReport, profileFiles })
  if (!SHA256_PATTERN.test(resolvedProfileSha)) {
    throw new Error(`Invalid resolved profileSha256: ${resolvedProfileSha}`)
  }

  const nextLock = {
    ...currentLock,
    upstream: { tag, commit },
    pnpmLockSha256: resolvedPnpmSha,
    profileSha256: resolvedProfileSha,
    dataFormats: dataFormats ?? currentLock.dataFormats,
    platforms: platforms ?? currentLock.platforms,
    approval: {
      approvedAt: evaluatedAt,
      approvedBy,
      decisionId: resolvedDecisionId,
      upgradePath: upgradePath.trim(),
      rollbackLimits: rollbackLimits.trim(),
    },
  }
  nextLock.lockDigest = computeLockDigest(nextLock)

  const validation = validateRuntimeLock(nextLock)
  if (!validation.valid) {
    throw new Error(`Refusing to write invalid runtime-lock.json: ${validation.errors.join('; ')}`)
  }

  const nextRelease = {
    ...currentRelease,
    upstream: { tag, commit },
  }

  const entry = {
    decisionId: resolvedDecisionId,
    tag,
    commit,
    evaluatedAt,
    decision: 'adopt',
    category: resolvedCategory,
    reason: reason.trim(),
    diffSummary: diffSummary ?? {
      baseTag: currentLock.upstream.tag,
      baseCommit: currentLock.upstream.commit,
    },
    upgradePath: upgradePath.trim(),
    rollbackLimits: rollbackLimits.trim(),
    evidence: {
      gateReport: gateReportPath,
      regressionReport: regressionReportPath,
      lockDigest: nextLock.lockDigest,
      pnpmLockSha256: resolvedPnpmSha,
      profileSha256: resolvedProfileSha,
    },
  }
  ledger.decisions.push(entry)

  for (const [file, content] of profileFiles) writeFileSync(join(profileSourceDir, file), content)
  writeJsonFile(lockPath, nextLock)
  writeJsonFile(releasePath, nextRelease)
  writeJsonFile(decisionsPath, ledger)

  return {
    decisionEntry: entry,
    mutatedRuntimeLock: true,
    lockDigest: nextLock.lockDigest,
  }
}

function parseArgs(argv) {
  const opts = {
    lockPath: DEFAULT_LOCK_PATH,
    decisionsPath: DEFAULT_DECISIONS_PATH,
    releasePath: DEFAULT_RELEASE_PATH,
    json: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--decision') opts.decision = argv[++i]
    else if (arg === '--tag') opts.tag = argv[++i]
    else if (arg === '--commit') opts.commit = argv[++i]
    else if (arg === '--category') opts.category = argv[++i]
    else if (arg === '--reason') opts.reason = argv[++i]
    else if (arg === '--upgrade-path') opts.upgradePath = argv[++i]
    else if (arg === '--rollback-limits') opts.rollbackLimits = argv[++i]
    else if (arg === '--approved-by') opts.approvedBy = argv[++i]
    else if (arg === '--evaluated-at') opts.evaluatedAt = argv[++i]
    else if (arg === '--decision-id') opts.decisionId = argv[++i]
    else if (arg === '--gate-report') opts.gateReportPath = resolve(argv[++i])
    else if (arg === '--regression-report') opts.regressionReportPath = resolve(argv[++i])
    else if (arg === '--pnpm-lock-sha256') opts.pnpmLockSha256 = argv[++i]
    else if (arg === '--profile-sha256') opts.profileSha256 = argv[++i]
    else if (arg === '--lock') opts.lockPath = resolve(argv[++i])
    else if (arg === '--decisions') opts.decisionsPath = resolve(argv[++i])
    else if (arg === '--release') opts.releasePath = resolve(argv[++i])
    else if (arg === '--repo') opts.repository = resolve(argv[++i])
    else if (arg === '--json') opts.json = true
    else throw new Error(`Unknown argument: ${arg}`)
  }
  return opts
}

if (import.meta.main) {
  const opts = parseArgs(process.argv.slice(2))
  const result = promoteDecision(opts)
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
  } else {
    console.log(`Recorded ${result.decisionEntry.decision} for ${result.decisionEntry.tag} (${result.decisionEntry.commit.slice(0, 12)})` +
      (result.mutatedRuntimeLock ? ` — runtime-lock.json updated, digest=${result.lockDigest.slice(0, 16)}` : ' — runtime-lock.json untouched'))
  }
}
