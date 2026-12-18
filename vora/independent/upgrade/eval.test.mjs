/** Unit and adversarial tests for M7 runtime lockfile, candidate discovery, and promotion guardrails. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import {
  DEFAULT_DECISIONS_PATH,
  DEFAULT_LOCK_PATH,
  DEFAULT_RELEASE_PATH,
  REPO_ROOT,
  checkRuntimeLock,
  computeLockDigest,
  readReleaseManifest,
  readRuntimeLock,
  validateRuntimeLock,
  verifyReleaseLockConsistency,
  verifyVoraOnlyReleaseInvariance,
} from './lock.mjs'
import {
  classifyChangedFiles,
  discoverCandidates,
  filterNewerReleaseTags,
} from './discover.mjs'
import { promoteDecision } from './promote.mjs'
import { generate, modules, preinstalled } from '../profile/generate.mjs'
import { verify } from '../verify.mjs'

function writeFile(path, content) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content, null, 2) + '\n', 'utf8')
}

function setupIsolatedGovernanceCopies(t) {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'vora-m7-eval-'))
  t.after(() => temp.remove())
  const lockPath = join(temp.path, 'runtime-lock.json')
  const decisionsPath = join(temp.path, 'upstream-decisions.json')
  const releasePath = join(temp.path, 'release.json')
  copyFileSync(DEFAULT_LOCK_PATH, lockPath)
  copyFileSync(DEFAULT_DECISIONS_PATH, decisionsPath)
  copyFileSync(DEFAULT_RELEASE_PATH, releasePath)
  return { tempDir: temp.path, lockPath, decisionsPath, releasePath }
}

test('runtime-lock.json schema, lockDigest determinism, and live repo consistency', () => {
  const lock = readRuntimeLock(DEFAULT_LOCK_PATH)
  const validation = validateRuntimeLock(lock)
  assert.equal(validation.valid, true, validation.errors.join('; '))
  assert.equal(validation.lockDigest, lock.lockDigest)

  // Key order invariance: reversing nested key order produces the exact same digest.
  const reordered = {
    ...lock,
    upstream: { commit: lock.upstream.commit, tag: lock.upstream.tag },
    platforms: {
      'win-x64': {
        nativeModules: Object.fromEntries(Object.entries(lock.platforms['win-x64'].nativeModules).reverse()),
      },
      'mac-arm64': {
        nativeModules: Object.fromEntries(Object.entries(lock.platforms['mac-arm64'].nativeModules).reverse()),
      },
    },
    approval: {
      ...lock.approval,
      approvedBy: 'another-operator',
      approvedAt: '2027-01-01T00:00:00Z',
    },
  }
  assert.equal(computeLockDigest(reordered), lock.lockDigest)

  // Mutating a runtime field MUST change lockDigest and fail validation if lockDigest is stale.
  const tampered = { ...lock, pnpmLockSha256: '0'.repeat(64) }
  assert.notEqual(computeLockDigest(tampered), lock.lockDigest)
  const tamperedResult = validateRuntimeLock(tampered)
  assert.equal(tamperedResult.valid, false)
  assert.ok(tamperedResult.errors.some(e => e.includes('lockDigest mismatch')))

  // Live repository check (profileSha256, adapterVersion, release.json, git pnpm-lock.yaml).
  const live = checkRuntimeLock()
  assert.equal(live.passed, true, live.errors.join('; '))
})

test('Vora-only client release bump leaves lockDigest unchanged and consistent', () => {
  const lock = readRuntimeLock(DEFAULT_LOCK_PATH)
  const beforeRelease = readReleaseManifest(DEFAULT_RELEASE_PATH)
  const afterRelease = {
    ...beforeRelease,
    version: '0.1.9',
    minimumVersion: '0.1.8',
  }
  const invariance = verifyVoraOnlyReleaseInvariance(lock, beforeRelease, afterRelease)
  assert.equal(invariance.invariant, true, invariance.errors.join('; '))
  assert.equal(invariance.lockDigest, lock.lockDigest)

  // Changing release.json upstream without updating runtime-lock.json must fail consistency.
  const driftedRelease = {
    ...beforeRelease,
    upstream: { tag: 'dsh-v0.3.0-rc.3', commit: '181d6850adc0aee018af2e4d66def7f42f23e3be' },
  }
  const driftCheck = verifyReleaseLockConsistency(lock, driftedRelease)
  assert.equal(driftCheck.consistent, false)
  assert.ok(driftCheck.errors.some(e => e.includes('Upstream tag mismatch')))
})

test('discover.mjs tag filtering excludes alpha/beta and classifies Host vs official-UI-only paths', () => {
  const tags = [
    { tag: 'dsh-v0.2.2-rc.5', commit: 'a'.repeat(40) },
    { tag: 'dsh-v0.2.3-alpha.1', commit: 'b'.repeat(40) },
    { tag: 'dsh-v0.2.3-beta.2', commit: 'c'.repeat(40) },
    { tag: 'dsh-v0.3.0-rc.3', commit: 'd'.repeat(40) },
    { tag: 'dsh-v0.3.0-rc.1', commit: 'e'.repeat(40) },
    { tag: 'dsh-v0.3.0', commit: 'f'.repeat(40) },
  ]
  const newer = filterNewerReleaseTags(tags, 'dsh-v0.2.2-rc.5')
  assert.deepEqual(newer.map(t => t.tag), ['dsh-v0.3.0-rc.1', 'dsh-v0.3.0-rc.3', 'dsh-v0.3.0'])

  // Official UI, web/desktop apps, docs, snapshots -> skip.
  const uiOnly = classifyChangedFiles([
    'packages/client/ui-chat/src/App.tsx',
    'apps/web/src/index.ts',
    'apps/desktop/src/main.ts',
    'docs/architecture.md',
    'website/index.md',
    'snapshots/basic.json',
  ])
  assert.equal(uiOnly.hostImpacting, false)
  assert.equal(uiOnly.primaryCategory, 'official-ui-only')
  assert.equal(uiOnly.recommendation, 'skip')

  // Host transport packages inside packages/client/ MUST still count as host-runtime.
  const transport = classifyChangedFiles(['packages/client/connection/src/index.ts'])
  assert.equal(transport.hostImpacting, true)
  assert.equal(transport.primaryCategory, 'host-runtime')
  assert.equal(transport.recommendation, 'evaluate')

  // Session format + native + presets + security classification.
  const multi = classifyChangedFiles([
    'packages/core/session/src/types.ts',
    'pnpm-lock.yaml',
    'packages/bundle/web-app/presets/standard.patch.yml',
    'packages/sandbox/src/policy.ts',
  ])
  assert.equal(multi.hostImpacting, true)
  assert.equal(multi.primaryCategory, 'security-fix')
  assert.deepEqual(multi.categories, ['security-fix', 'data-format', 'native-deps', 'presets-config', 'host-runtime'])
})

test('Official-UI-only git commit drill recommends skip and leaves runtime-lock.json & release.json byte-identical', t => {
  const { tempDir, lockPath, decisionsPath, releasePath } = setupIsolatedGovernanceCopies(t)
  const repoDir = join(tempDir, 'mock-upstream-repo')
  mkdirSync(repoDir, { recursive: true })
  const git = args => execFileSync('git', args, { cwd: repoDir, encoding: 'utf8' }).trim()

  git(['init'])
  git(['config', 'user.email', 'test@vora.local'])
  git(['config', 'user.name', 'Vora Test'])
  writeFile(join(repoDir, 'packages/core/session/src/index.ts'), 'export const VERSION = 4\n')
  writeFile(join(repoDir, 'packages/client/ui-chat/src/view.ts'), 'export const title = "v1"\n')
  git(['add', '.'])
  git(['commit', '-m', 'base release'])
  const baseCommit = git(['rev-parse', 'HEAD'])
  git(['tag', 'dsh-v0.2.2-rc.5'])

  // Add an alpha tag that touches Host runtime — must be ignored by discovery.
  writeFile(join(repoDir, 'packages/client/ui-chat/src/view.ts'), 'export const title = "v2"\n')
  writeFile(join(repoDir, 'apps/web/src/shell.ts'), 'export const shell = true\n')
  writeFile(join(repoDir, 'docs/changelog.md'), '# UI polish\n')
  git(['add', '.'])
  git(['commit', '-m', 'ui: polish official web client'])
  const uiOnlyCommit = git(['rev-parse', 'HEAD'])
  git(['tag', 'dsh-v0.2.2-rc.6'])
  git(['tag', 'dsh-v0.2.3-alpha.1'])

  const report = discoverCandidates({
    repoRoot: repoDir,
    baseTag: 'dsh-v0.2.2-rc.5',
    baseCommit,
    local: true,
  })
  assert.equal(report.candidates.length, 1)
  assert.equal(report.candidates[0].tag, 'dsh-v0.2.2-rc.6')
  assert.equal(report.candidates[0].commit, uiOnlyCommit)
  assert.equal(report.candidates[0].primaryCategory, 'official-ui-only')
  assert.equal(report.candidates[0].recommendation, 'skip')

  const lockBefore = readFileSync(lockPath)
  const releaseBefore = readFileSync(releasePath)
  const res = promoteDecision({
    decision: 'skip',
    tag: 'dsh-v0.2.2-rc.6',
    commit: uiOnlyCommit,
    category: report.candidates[0].primaryCategory,
    reason: report.candidates[0].reason,
    diffSummary: { counts: report.candidates[0].counts },
    lockPath,
    decisionsPath,
    releasePath,
    repoRoot: repoDir,
  })
  assert.equal(res.mutatedRuntimeLock, false)
  assert.deepEqual(readFileSync(lockPath), lockBefore)
  assert.deepEqual(readFileSync(releasePath), releaseBefore)

  const ledger = JSON.parse(readFileSync(decisionsPath, 'utf8'))
  const recorded = ledger.decisions.at(-1)
  assert.equal(recorded.decision, 'skip')
  assert.equal(recorded.tag, 'dsh-v0.2.2-rc.6')
  assert.equal(recorded.commit, uiOnlyCommit)
  assert.equal(recorded.category, 'official-ui-only')
})

test('promote.mjs guardrails reject failed/missing gates, commit mismatch, and missing rollbackLimits without mutating files', t => {
  const { tempDir, lockPath, decisionsPath, releasePath } = setupIsolatedGovernanceCopies(t)
  const candidateTag = 'dsh-v0.3.0-rc.3'
  const candidateCommit = '181d6850adc0aee018af2e4d66def7f42f23e3be'
  const wrongCommit = 'bb6cdc38265d7e445b9ae6e18ff025cc918a9b87'
  const sampleSha = 'a'.repeat(64)

  const passingGatePath = join(tempDir, 'gate-pass.json')
  const failingGatePath = join(tempDir, 'gate-fail.json')
  const mismatchGatePath = join(tempDir, 'gate-mismatch.json')
  const passingRegPath = join(tempDir, 'reg-pass.json')
  const failingRegPath = join(tempDir, 'reg-fail.json')
  const mismatchRegPath = join(tempDir, 'reg-mismatch.json')

  writeFile(passingGatePath, {
    passed: true,
    violations: [],
    candidate: { tag: candidateTag, commit: candidateCommit },
    digests: { candidatePnpmLockSha256: sampleSha, profileSha256: sampleSha },
  })
  writeFile(failingGatePath, {
    passed: false,
    violations: [{ code: 'HOST_SERVICE_REMOVED', message: 'missing agents.create' }],
    candidate: { tag: candidateTag, commit: candidateCommit },
  })
  writeFile(mismatchGatePath, {
    passed: true,
    violations: [],
    candidate: { tag: candidateTag, commit: wrongCommit },
  })
  writeFile(passingRegPath, {
    passed: true,
    mode: 'candidate',
    upstream: { tag: candidateTag, commit: candidateCommit },
  })
  writeFile(failingRegPath, {
    passed: false,
    mode: 'candidate',
    upstream: { tag: candidateTag, commit: candidateCommit },
  })
  writeFile(mismatchRegPath, {
    passed: true,
    mode: 'candidate',
    upstream: { tag: candidateTag, commit: wrongCommit },
  })

  const lockBefore = readFileSync(lockPath)
  const releaseBefore = readFileSync(releasePath)
  const decisionsBefore = readFileSync(decisionsPath)

  const baseArgs = {
    decision: 'adopt',
    tag: candidateTag,
    commit: candidateCommit,
    category: 'host-runtime',
    reason: 'Adopt verified candidate after M7 drill.',
    upgradePath: 'Direct upgrade from 0.1.7 and 0.1.8.',
    rollbackLimits: 'Rollback supported while session writerVersion <= 4.',
    gateReportPath: passingGatePath,
    regressionReportPath: passingRegPath,
    lockPath,
    decisionsPath,
    releasePath,
  }

  // Negative cases: every single one must throw and leave all 3 governance files untouched.
  assert.throws(() => promoteDecision({ ...baseArgs, gateReportPath: join(tempDir, 'missing.json') }), /Missing required compatibility gate report/)
  assert.throws(() => promoteDecision({ ...baseArgs, gateReportPath: failingGatePath }), /did not pass/)
  assert.throws(() => promoteDecision({ ...baseArgs, gateReportPath: mismatchGatePath }), /commit mismatch/)
  assert.throws(() => promoteDecision({ ...baseArgs, regressionReportPath: join(tempDir, 'missing-reg.json') }), /Missing required candidate regression report/)
  assert.throws(() => promoteDecision({ ...baseArgs, regressionReportPath: failingRegPath }), /did not pass/)
  assert.throws(() => promoteDecision({ ...baseArgs, regressionReportPath: mismatchRegPath }), /commit mismatch/)
  assert.throws(() => promoteDecision({ ...baseArgs, rollbackLimits: '' }), /--rollback-limits/)
  assert.throws(() => promoteDecision({ ...baseArgs, upgradePath: '   ' }), /--upgrade-path/)
  assert.throws(() => promoteDecision({ ...baseArgs, reason: '' }), /--reason/)

  assert.deepEqual(readFileSync(lockPath), lockBefore)
  assert.deepEqual(readFileSync(releasePath), releaseBefore)
  assert.deepEqual(readFileSync(decisionsPath), decisionsBefore)

  // Positive case in isolated temp copies: updates lock, release.upstream, and decisions ledger.
  const promoted = promoteDecision(baseArgs)
  assert.equal(promoted.mutatedRuntimeLock, true)
  const nextLock = readRuntimeLock(lockPath)
  const nextRelease = readReleaseManifest(releasePath)
  const nextLedger = JSON.parse(readFileSync(decisionsPath, 'utf8'))

  assert.equal(validateRuntimeLock(nextLock).valid, true)
  assert.equal(nextLock.upstream.tag, candidateTag)
  assert.equal(nextLock.upstream.commit, candidateCommit)
  assert.equal(nextLock.lockDigest, promoted.lockDigest)
  assert.equal(nextRelease.upstream.tag, candidateTag)
  assert.equal(nextRelease.upstream.commit, candidateCommit)
  assert.equal(nextRelease.version, JSON.parse(releaseBefore.toString('utf8')).version)
  assert.equal(verifyReleaseLockConsistency(nextLock, nextRelease).consistent, true)
  assert.equal(nextLedger.decisions.at(-1).decision, 'adopt')
  assert.equal(nextLedger.decisions.at(-1).commit, candidateCommit)
})

function hasGitRef(ref) {
  try {
    execFileSync('git', ['rev-parse', '--verify', `${ref}^{commit}`], { cwd: REPO_ROOT, stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

test('export.mjs --candidate exports pinned upstream commit into isolated dir without touching lock/release', t => {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'vora-export-cand-'))
  t.after(() => temp.remove())
  const dest = join(temp.path, 'dsh-candidate')
  const lock = readRuntimeLock()
  const lockBefore = readFileSync(DEFAULT_LOCK_PATH)
  const releaseBefore = readFileSync(DEFAULT_RELEASE_PATH)

  const out = execFileSync(process.execPath, [
    join(REPO_ROOT, 'vora/independent/export.mjs'),
    dest,
    '--candidate',
    lock.upstream.commit,
  ], { cwd: REPO_ROOT, encoding: 'utf8' })

  assert.match(out, new RegExp(`DSH candidate \\S+ ${lock.upstream.commit}`))
  const basePkg = JSON.parse(readFileSync(join(dest, 'packages/bundle/base/package.json'), 'utf8'))
  assert.equal(basePkg.version, lock.upstream.tag.replace(/^dsh-v/u, ''))
  assert.deepEqual(readFileSync(DEFAULT_LOCK_PATH), lockBefore)
  assert.deepEqual(readFileSync(DEFAULT_RELEASE_PATH), releaseBefore)
})

test('export.mjs --candidate exports non-ancestor tag into isolated dir without touching lock/release', t => {
  if (!hasGitRef('dsh-v0.3.0-rc.3')) {
    t.skip('upstream tag dsh-v0.3.0-rc.3 is not fetched in this clone')
    return
  }
  const temp = mkdtempDisposableSync(join(tmpdir(), 'vora-export-cand-'))
  t.after(() => temp.remove())
  const dest = join(temp.path, 'dsh-candidate')
  const lockBefore = readFileSync(DEFAULT_LOCK_PATH)
  const releaseBefore = readFileSync(DEFAULT_RELEASE_PATH)

  const out = execFileSync(process.execPath, [
    join(REPO_ROOT, 'vora/independent/export.mjs'),
    dest,
    '--candidate',
    'dsh-v0.3.0-rc.3',
  ], { cwd: REPO_ROOT, encoding: 'utf8' })

  assert.match(out, /DSH candidate dsh-v0\.3\.0-rc\.3 181d6850adc0aee018af2e4d66def7f42f23e3be/)
  const basePkg = JSON.parse(readFileSync(join(dest, 'packages/bundle/base/package.json'), 'utf8'))
  assert.equal(basePkg.version, '0.3.0-rc.3')
  assert.deepEqual(readFileSync(DEFAULT_LOCK_PATH), lockBefore)
  assert.deepEqual(readFileSync(DEFAULT_RELEASE_PATH), releaseBefore)
})

test('verify.mjs supports explicit candidate engine version without mutating production lock', t => {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'vora-verify-cand-'))
  t.after(() => temp.remove())
  const candidateEngine = '0.3.0-rc.3'
  const root = join(temp.path, 'runtime')
  const profile = join(root, 'profile')
  const release = readReleaseManifest(DEFAULT_RELEASE_PATH)

  // Generate a production profile structure, then retarget versions to simulate a candidate build.
  generate(profile)
  const profilePkgPath = join(profile, 'package.json')
  const profilePkg = JSON.parse(readFileSync(profilePkgPath, 'utf8'))
  profilePkg.dependencies['@deepseek-ai/dsh'] = candidateEngine
  writeFile(profilePkgPath, profilePkg)

  const hostPkgPath = join(profile, 'node_modules/@dsh-plugins/vora-host/package.json')
  const hostPkg = JSON.parse(readFileSync(hostPkgPath, 'utf8'))
  for (const dep of Object.keys(hostPkg.dependencies)) hostPkg.dependencies[dep] = candidateEngine
  writeFile(hostPkgPath, hostPkg)

  writeFile(join(root, 'node_modules/@deepseek-ai/dsh/package.json'), {
    name: '@deepseek-ai/dsh',
    version: candidateEngine,
    exports: { './profile-boot': './boot.js' },
  })
  writeFile(join(root, 'node_modules/@deepseek-ai/dsh/boot.js'), '')
  for (const name of modules) {
    writeFile(join(root, 'node_modules', name, 'package.json'), { name, version: candidateEngine })
  }
  for (const name of preinstalled) {
    const dir = join(profile, 'node_modules', name)
    writeFile(join(dir, 'package.json'), {
      name,
      version: release.version,
      engines: { dsh: '>=0.2.1-rc.3' },
      main: './index.js',
      dsh: { bundle: { patch: './cordis.patch.yml' } },
    })
    writeFile(join(dir, 'index.js'), '')
    writeFile(join(dir, 'cordis.patch.yml'), '[]\n')
  }

  // Production verify() must reject the candidate engine version.
  assert.throws(() => verify(root), /Engine version/)

  // Candidate verify() with explicit engineVersion must pass.
  const result = verify(root, { engineVersion: candidateEngine })
  assert.equal(result.engine, candidateEngine)
  assert.equal(result.plugins, preinstalled.length)
})
