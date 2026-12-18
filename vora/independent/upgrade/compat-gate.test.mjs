/**
 * Unit, adversarial negative, and real-repo sanity tests for the M7
 * 9-dimension contract diff and compatibility gate.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { diffContract } from './diff-contract.mjs'
import {
  checkAdjacentSessionMigrations,
  checkConfigAndPresetInvariants,
  checkCriticalEvents,
  checkPluginCompatibility,
  checkRequiredServices,
  evaluateCompatibility,
  runCompatGate,
} from './compat-gate.mjs'

const REPO_ROOT = resolve(import.meta.dirname, '../../..')
const VORA_ROOT = resolve(import.meta.dirname, '../..')
const COMPAT_GATE_CLI = resolve(import.meta.dirname, 'compat-gate.mjs')
const RUNTIME_LOCK = JSON.parse(readFileSync(join(VORA_ROOT, 'independent/runtime-lock.json'), 'utf8'))

function hasGitRef(ref) {
  try {
    execFileSync('git', ['rev-parse', '--verify', `${ref}^{commit}`], { cwd: REPO_ROOT, stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

/**
 * Create isolated production lock + user data fixtures and assert every file
 * remains byte-identical before and after running `fn`.
 */
function withImmutabilityGuard(fn) {
  const root = mkdtempSync(join(tmpdir(), 'vora-compat-gate-test-'))
  try {
    const lockPath = join(root, 'runtime-lock.json')
    const releasePath = join(root, 'release.json')
    const userDataDir = join(root, 'user-data')
    mkdirSync(join(userDataDir, 'sessions'), { recursive: true })
    const sessionLogPath = join(userDataDir, 'sessions/partner-001.jsonl')
    const sqliteStubPath = join(userDataDir, 'partners.sqlite')

    writeFileSync(lockPath, JSON.stringify({ schemaVersion: 1, upstream: { tag: 'dsh-v0.2.2-rc.5' } }, null, 2) + '\n')
    writeFileSync(releasePath, JSON.stringify({ version: '0.1.8', upstream: { tag: 'dsh-v0.2.2-rc.5' } }, null, 2) + '\n')
    writeFileSync(sessionLogPath, '{"version":4,"id":"partner-001"}\n{"seq":1,"type":"user/message"}\n')
    writeFileSync(sqliteStubPath, Buffer.from('SQLite format 3\0fixture-bytes-0123456789'))

    const guardedFiles = [lockPath, releasePath, sessionLogPath, sqliteStubPath]
    const realReleasePath = join(VORA_ROOT, 'release.json')
    const realLockPath = join(VORA_ROOT, 'independent/runtime-lock.json')
    if (existsSync(realReleasePath)) guardedFiles.push(realReleasePath)
    if (existsSync(realLockPath)) guardedFiles.push(realLockPath)

    const before = new Map(guardedFiles.map(file => [file, sha256File(file)]))
    const result = fn({ root, lockPath, releasePath, userDataDir })
    for (const [file, hash] of before) {
      assert.equal(sha256File(file), hash, `Guarded file mutated: ${file}`)
    }
    return result
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

/** Build a clean passing 9-dimension contract diff fixture for adversarial mutation. */
function makePassingContractDiff() {
  return {
    schemaVersion: 1,
    generatedAt: '2026-12-18T00:00:00.000Z',
    base: { ref: 'dsh-v0.2.2-rc.5', commit: '9c2670d3bce5275e0d1610272958121af87787bb', version: '0.2.2-rc.5' },
    candidate: { ref: 'dsh-v0.2.3-rc.1', commit: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', version: '0.2.3-rc.1' },
    dimensions: {
      hostServices: {
        status: 'unchanged',
        requiredServiceCount: 12,
        missingServices: [],
        missingMethods: [],
        services: {},
      },
      events: {
        status: 'unchanged',
        requiredSessionEvents: ['assistant/message', 'compaction/end', 'request/header', 'tool/result', 'turn/end', 'turn/start', 'user/message', 'workspace/changes'],
        requiredHostEvents: ['agent/assistant-stream', 'agent/pre-step', 'agent/request', 'agent/status', 'approval/request', 'session/event', 'user-questions/request'],
        missingSessionEvents: [],
        missingHostEvents: [],
        hasSurfaceOp: true,
        addedSessionEvents: [],
        removedSessionEvents: [],
      },
      defaultConfig: {
        status: 'unchanged',
        baseDisabledTools: ['tool-bash'],
        candidateDisabledTools: ['tool-bash'],
        voraProfileDisabledTools: ['tool-bash'],
        disabledAddedInCandidate: [],
        disabledRemovedInCandidate: [],
        disabledMissingFromVoraProfile: [],
        disabledExtraInVoraProfile: [],
        disabledOwnershipMismatch: false,
        addedGlobalPlugins: [],
        removedGlobalPlugins: [],
        voraProfileMissingExports: [],
        duplicateBaseInserts: [],
      },
      presets: {
        status: 'unchanged',
        pinnedPresets: ['standard', 'ptc', 'minimal', 'cordis'],
        basePresets: ['cordis', 'minimal', 'ptc', 'standard'],
        candidatePresets: ['cordis', 'minimal', 'ptc', 'standard'],
        addedPresets: [],
        removedPresets: [],
        pinnedPresetChanges: {},
        presetInvariantViolations: [],
        newPresetPackagesNotInModules: [],
        modulesMissingInCandidate: [],
      },
      permissions: {
        status: 'unchanged',
        base: {
          sandboxModes: ['danger-full-access', 'read-only', 'workspace-write'],
          approvalPolicies: ['ask', 'never'],
          hasAutoPreset: true,
          hasApprovalRequestEvent: true,
          hasQuestionsRequestEvent: true,
          missingApprovalDecisions: [],
          missingPermissionMethods: [],
        },
        candidate: {
          sandboxModes: ['danger-full-access', 'read-only', 'workspace-write'],
          approvalPolicies: ['ask', 'never'],
          hasAutoPreset: true,
          hasApprovalRequestEvent: true,
          hasQuestionsRequestEvent: true,
          missingApprovalDecisions: [],
          missingPermissionMethods: [],
        },
        missingSandboxModes: [],
        missingApprovalPolicies: [],
      },
      plugins: {
        status: 'unchanged',
        candidateVersion: '0.2.3-rc.1',
        totalPlugins: 8,
        incompatibleCount: 0,
        plugins: [
          '@dsh-plugins/dsh-hub',
          '@dsh-plugins/dsh-theme',
          '@dsh-plugins/dsh-assistant',
          '@dsh-plugins/dsh-call',
          '@dsh-plugins/dsh-vora',
          '@dsh-plugins/dsh-content',
          '@dsh-plugins/dsh-news',
          '@dsh-plugins/dsh-workbench',
        ].map(name => ({
          name,
          version: '0.1.0',
          present: true,
          enginesDsh: '>=0.2.1-rc.3',
          engineSatisfied: true,
          entryExists: true,
          patches: ['./cordis.patch.yml'],
          missingPatches: [],
          officialUiLeaked: false,
          compatible: true,
          issues: [],
        })),
      },
      databaseAndSessionFormat: {
        status: 'unchanged',
        base: { writerVersion: 4, minSupportedVersion: 0, catalogVersion: 4 },
        candidate: {
          writerVersion: 4,
          minSupportedVersion: 0,
          catalogVersion: 4,
          codecVersions: [0, 1, 2, 3, 4],
          migrations: [
            { from: 0, to: 1, symbol: 'sessionFormatV0ToV1', packageExists: true },
            { from: 1, to: 2, symbol: 'sessionFormatV1ToV2', packageExists: true },
            { from: 2, to: 3, symbol: 'sessionFormatV2ToV3', packageExists: true },
            { from: 3, to: 4, symbol: 'sessionFormatV3ToV4', packageExists: true },
          ],
          missingSteps: [],
          missingCodecs: [],
        },
        voraSqliteSchemas: {
          assistant: { schemaVersion: 3 },
          workbench: { schemaVersion: 5 },
          news: { schemaVersion: 1 },
          content: { sessionStateVersion: 1, serviceVersion: 2 },
        },
      },
      nativeModules: { status: 'unchanged', changedModules: [], modules: {} },
      dependencyDigests: { status: 'unchanged', base: {}, candidate: {} },
    },
  }
}

test('baseline passing fixture passes with zero violations', () => {
  const result = evaluateCompatibility(makePassingContractDiff())
  assert.equal(result.passed, true)
  assert.equal(result.violations.length, 0)
  assert.equal(result.warnings.length, 0)
})

test('M7 adversarial #1: removing a required Host service or method rejects and preserves lock & user data', () => {
  withImmutabilityGuard(({ root }) => {
    // 1a. Missing Host service
    const missingServiceDiff = makePassingContractDiff()
    missingServiceDiff.dimensions.hostServices.status = 'breaking'
    missingServiceDiff.dimensions.hostServices.missingServices.push({
      service: 'workspaceChanges',
      sources: ['vora/packages/runtime-adapter/index.mjs'],
    })
    const resService = runCompatGate({ contractDiff: missingServiceDiff })
    assert.equal(resService.passed, false)
    assert.ok(resService.violations.some(v => v.code === 'HOST_SERVICE_MISSING' && v.details.service === 'workspaceChanges'))

    // 1b. Missing Host method
    const missingMethodDiff = makePassingContractDiff()
    missingMethodDiff.dimensions.hostServices.status = 'breaking'
    missingMethodDiff.dimensions.hostServices.missingMethods.push({
      service: 'llm',
      method: 'prepareCall',
      sources: ['vora/packages/dsh-assistant/dsh/partner-engine.js'],
    })
    const resMethod = runCompatGate({ contractDiff: missingMethodDiff })
    assert.equal(resMethod.passed, false)
    assert.ok(resMethod.violations.some(v => v.code === 'HOST_METHOD_MISSING' && v.details.method === 'prepareCall'))

    // Verify CLI also exits non-zero on failure
    const diffPath = join(root, 'missing-method.json')
    writeFileSync(diffPath, JSON.stringify(missingMethodDiff))
    let exitCode = 0
    let stdout = ''
    try {
      execFileSync(process.execPath, [COMPAT_GATE_CLI, '--diff', diffPath, '--json'], { encoding: 'utf8' })
    } catch (error) {
      exitCode = error.status
      stdout = error.stdout
    }
    assert.notEqual(exitCode, 0)
    const parsed = JSON.parse(stdout)
    assert.equal(parsed.passed, false)
    assert.ok(parsed.violations.some(v => v.code === 'HOST_METHOD_MISSING'))
  })
})

test('M7 adversarial #2: removing or breaking a critical event rejects and preserves lock & user data', () => {
  withImmutabilityGuard(() => {
    // 2a. Removed critical Session event
    const sessionEventDiff = makePassingContractDiff()
    sessionEventDiff.dimensions.events.missingSessionEvents.push('turn/end')
    const resSession = evaluateCompatibility(sessionEventDiff)
    assert.equal(resSession.passed, false)
    assert.ok(resSession.violations.some(v => v.code === 'CRITICAL_SESSION_EVENT_MISSING' && v.details.event === 'turn/end'))

    // 2b. Removed critical Host event
    const hostEventDiff = makePassingContractDiff()
    hostEventDiff.dimensions.events.missingHostEvents.push('approval/request')
    const resHost = evaluateCompatibility(hostEventDiff)
    assert.equal(resHost.passed, false)
    assert.ok(resHost.violations.some(v => v.code === 'CRITICAL_HOST_EVENT_MISSING' && v.details.event === 'approval/request'))

    // 2c. Incompatible envelope change (surfaceOp removed)
    const envelopeDiff = makePassingContractDiff()
    envelopeDiff.dimensions.events.hasSurfaceOp = false
    const resEnvelope = evaluateCompatibility(envelopeDiff)
    assert.equal(resEnvelope.passed, false)
    assert.ok(resEnvelope.violations.some(v => v.code === 'CRITICAL_EVENT_INCOMPATIBLE'))
  })
})

test('M7 adversarial #3: incompatible preinstalled plugin rejects and preserves lock & user data', () => {
  withImmutabilityGuard(() => {
    // 3a. engines.dsh mismatch
    const engineMismatchDiff = makePassingContractDiff()
    engineMismatchDiff.dimensions.plugins.candidateVersion = '0.4.0'
    engineMismatchDiff.dimensions.plugins.plugins[2].enginesDsh = '>=0.2.1-rc.3 <0.4.0'
    engineMismatchDiff.dimensions.plugins.plugins[2].engineSatisfied = false
    engineMismatchDiff.dimensions.plugins.plugins[2].compatible = false
    const resEngine = evaluateCompatibility(engineMismatchDiff)
    assert.equal(resEngine.passed, false)
    assert.ok(resEngine.violations.some(v => v.code === 'PLUGIN_ENGINE_INCOMPATIBLE' && v.details.plugin === '@dsh-plugins/dsh-assistant'))

    // 3b. Official UI leak
    const uiLeakDiff = makePassingContractDiff()
    uiLeakDiff.dimensions.plugins.plugins[0].officialUiLeaked = true
    uiLeakDiff.dimensions.plugins.plugins[0].compatible = false
    const resUi = evaluateCompatibility(uiLeakDiff)
    assert.equal(resUi.passed, false)
    assert.ok(resUi.violations.some(v => v.code === 'PLUGIN_OFFICIAL_UI_LEAK'))

    // 3c. Missing entry & patch
    const missingFilesDiff = makePassingContractDiff()
    missingFilesDiff.dimensions.plugins.plugins[1].entryExists = false
    missingFilesDiff.dimensions.plugins.plugins[1].missingPatches = ['./cordis.patch.yml']
    const resFiles = checkPluginCompatibility(missingFilesDiff.dimensions.plugins)
    assert.ok(resFiles.some(v => v.code === 'PLUGIN_ENTRY_MISSING'))
    assert.ok(resFiles.some(v => v.code === 'PLUGIN_PATCH_MISSING'))
  })
})

test('M7 adversarial #4: breaking or omitting an adjacent session format converter rejects and preserves lock & user data', () => {
  withImmutabilityGuard(() => {
    // 4a. writerVersion bumped to 5 without a 4->5 converter
    const missingTopEdgeDiff = makePassingContractDiff()
    missingTopEdgeDiff.dimensions.databaseAndSessionFormat.candidate.writerVersion = 5
    missingTopEdgeDiff.dimensions.databaseAndSessionFormat.candidate.catalogVersion = 5
    missingTopEdgeDiff.dimensions.databaseAndSessionFormat.candidate.codecVersions = [0, 1, 2, 3, 4, 5]
    // migrations still only has 0->1, 1->2, 2->3, 3->4 (missing 4->5)
    const resTopEdge = evaluateCompatibility(missingTopEdgeDiff)
    assert.equal(resTopEdge.passed, false)
    const gapViolation = resTopEdge.violations.find(v => v.code === 'SESSION_FORMAT_MIGRATION_GAP')
    assert.ok(gapViolation)
    assert.deepEqual(gapViolation.details.missingSteps, ['4->5'])

    // 4b. Removing 3->4 converter from a writerVersion 4 chain
    const missingMidEdgeDiff = makePassingContractDiff()
    missingMidEdgeDiff.dimensions.databaseAndSessionFormat.candidate.migrations =
      missingMidEdgeDiff.dimensions.databaseAndSessionFormat.candidate.migrations.filter(m => !(m.from === 3 && m.to === 4))
    const resMidEdge = evaluateCompatibility(missingMidEdgeDiff)
    assert.equal(resMidEdge.passed, false)
    const midViolation = resMidEdge.violations.find(v => v.code === 'SESSION_FORMAT_MIGRATION_GAP')
    assert.ok(midViolation)
    assert.deepEqual(midViolation.details.missingSteps, ['3->4'])

    // 4c. Catalog mismatch and downgrade
    const mismatchViolations = checkAdjacentSessionMigrations({
      base: { writerVersion: 4 },
      candidate: { writerVersion: 3, minSupportedVersion: 0, catalogVersion: 4, migrations: [], codecVersions: [0, 1, 2, 3] },
    })
    assert.ok(mismatchViolations.some(v => v.code === 'SESSION_FORMAT_DOWNGRADE'))
    assert.ok(mismatchViolations.some(v => v.code === 'SESSION_FORMAT_CATALOG_MISMATCH'))
  })
})

test('config & preset invariants reject global tool ownership mismatch and profile breaks', () => {
  const diff = makePassingContractDiff()
  diff.dimensions.defaultConfig.disabledOwnershipMismatch = true
  diff.dimensions.defaultConfig.disabledMissingFromVoraProfile = ['tool-new']
  diff.dimensions.defaultConfig.voraProfileMissingExports = [
    { id: 'cordis-inspect-providers', name: '@deepseek-ai/dsh-tool-cordis/host', reason: 'removed' },
  ]
  diff.dimensions.defaultConfig.duplicateBaseInserts = [
    { id: 'agent-preset-registry', name: '@deepseek-ai/dsh-agent-preset-registry', reason: 'already in base' },
  ]
  diff.dimensions.presets.presetInvariantViolations = [
    { preset: 'ptc', reason: 'Pinned preset "ptc" missing in candidate' },
  ]

  const violations = checkConfigAndPresetInvariants(diff.dimensions.defaultConfig, diff.dimensions.presets)
  assert.ok(violations.some(v => v.code === 'GLOBAL_TOOL_OWNERSHIP_MISMATCH'))
  assert.ok(violations.some(v => v.code === 'PROFILE_EXPORT_MISSING'))
  assert.ok(violations.some(v => v.code === 'PROFILE_DUPLICATE_BASE_INSERT'))
  assert.ok(violations.some(v => v.code === 'PRESET_INVARIANT_FAILED'))

  // Sanity check standalone pure checkers on clean inputs
  assert.deepEqual(checkRequiredServices(makePassingContractDiff().dimensions.hostServices), [])
  assert.deepEqual(checkCriticalEvents(makePassingContractDiff().dimensions.events), [])
})

test('real-repo sanity: locked baseline self-diff passes with zero breaking diffs', () => {
  const baseCommit = RUNTIME_LOCK.upstream.commit
  const expectedVersion = RUNTIME_LOCK.upstream.tag.replace(/^dsh-v/u, '')
  withImmutabilityGuard(() => {
    const diff = diffContract({
      base: baseCommit,
      candidate: baseCommit,
      repoRoot: REPO_ROOT,
      voraRoot: VORA_ROOT,
    })
    assert.equal(diff.base.version, expectedVersion)
    assert.equal(diff.candidate.version, expectedVersion)
    assert.equal(Object.keys(diff.dimensions).length, 9)
    for (const [name, dim] of Object.entries(diff.dimensions)) {
      assert.equal(dim.status, 'unchanged', `Expected dimension ${name} to be unchanged on self-diff`)
    }
    const gate = evaluateCompatibility(diff)
    assert.equal(gate.passed, true, `Expected baseline self-diff to pass: ${JSON.stringify(gate.violations)}`)
    assert.equal(gate.violations.length, 0)
  })
})

test('real-repo sanity: dsh-v0.2.2-rc.5 vs dsh-v0.3.0-rc.3 produces full 9-dimension report and detects real profile adaptation gaps', t => {
  if (!hasGitRef('dsh-v0.3.0-rc.3')) {
    t.skip('upstream tag dsh-v0.3.0-rc.3 is not fetched in this clone')
    return
  }
  const baseCommit = RUNTIME_LOCK.upstream.commit
  withImmutabilityGuard(() => {
    const diff = diffContract({
      base: baseCommit,
      candidate: 'dsh-v0.3.0-rc.3',
      repoRoot: REPO_ROOT,
      voraRoot: VORA_ROOT,
    })
    assert.equal(diff.base.version, '0.2.2-rc.5')
    assert.equal(diff.candidate.version, '0.3.0-rc.3')
    assert.equal(Object.keys(diff.dimensions).length, 9)

    // Verify known ground-truth facts across all 9 dimensions
    // M8 deleted apps/host/plugin-rpc.mjs, eliminating the connection.authenticatedUrl / authorizeIndex blockers
    assert.equal(diff.dimensions.hostServices.missingServices.length, 0)
    assert.deepEqual(diff.dimensions.hostServices.missingMethods, [])
    assert.equal(diff.dimensions.events.missingSessionEvents.length, 0)
    assert.equal(diff.dimensions.events.missingHostEvents.length, 0)
    assert.ok(diff.dimensions.presets.addedPresets.includes('chat'))
    assert.equal(diff.dimensions.plugins.incompatibleCount, 0)
    assert.equal(diff.dimensions.databaseAndSessionFormat.candidate.writerVersion, 4)
    assert.deepEqual(diff.dimensions.databaseAndSessionFormat.candidate.missingSteps, [])
    assert.ok(diff.dimensions.nativeModules.changedModules.includes('@deepseek-ai/libreoffice-kit'))
    assert.notEqual(
      diff.dimensions.dependencyDigests.base.pnpmLockSha256,
      diff.dimensions.dependencyDigests.candidate.pnpmLockSha256,
    )

    // Gate must block unadapted profile on dsh-v0.3.0-rc.3 (without any HOST_METHOD_MISSING)
    const gate = evaluateCompatibility(diff)
    assert.equal(gate.passed, false)
    assert.equal(gate.violations.some(v => v.code === 'HOST_METHOD_MISSING'), false)
    assert.ok(gate.violations.some(v => v.code === 'PROFILE_EXPORT_MISSING'))
    assert.ok(gate.violations.some(v => v.code === 'PROFILE_DUPLICATE_BASE_INSERT'))
    assert.ok(gate.warnings.some(w => w.code === 'NEW_UPSTREAM_PRESETS'))
    assert.ok(gate.warnings.some(w => w.code === 'PROFILE_MODULES_SYNC_REQUIRED'))
    assert.ok(gate.warnings.some(w => w.code === 'NATIVE_MODULES_CHANGED'))
  })
})
