import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  CORE_SUITE_ORDER,
  MODES,
  REPORT_SCHEMA_VERSION,
  buildIsolatedEnv,
  computeRuntimeDigest,
  parseArgs,
  runCandidateVerification,
  selectSteps,
  summarizeOutput,
} from './verify-candidate.mjs'

function makeFixtureRepo(root) {
  const runtimeDir = join(root, 'runtime')
  mkdirSync(join(runtimeDir, 'profile'), { recursive: true })
  writeFileSync(
    join(runtimeDir, 'runtime.json'),
    JSON.stringify({
      target: 'mac-arm64',
      upstream: {
        tag: 'dsh-v0.3.0-rc.3',
        commit: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      },
    }, null, 2) + '\n',
  )
  writeFileSync(join(runtimeDir, 'boot.mjs'), 'export function start() {}\n')
  writeFileSync(join(runtimeDir, 'profile', 'package.json'), JSON.stringify({ name: 'vora-desktop', version: '0.1.8' }) + '\n')
  writeFileSync(join(runtimeDir, 'profile', 'cordis.yml'), 'plugins: {}\n')

  const repoRoot = join(root, 'repo')
  mkdirSync(join(repoRoot, 'vora', 'independent', 'tests'), { recursive: true })
  mkdirSync(join(repoRoot, 'vora', 'apps', 'host', 'automation'), { recursive: true })
  mkdirSync(join(repoRoot, 'vora', 'apps', 'host', 'plugins'), { recursive: true })
  mkdirSync(join(repoRoot, 'vora', 'apps', 'host', 'content'), { recursive: true })
  mkdirSync(join(repoRoot, 'vora', 'apps', 'host', 'news'), { recursive: true })
  mkdirSync(join(repoRoot, 'vora', 'apps', 'host', 'appearance'), { recursive: true })
  mkdirSync(join(repoRoot, 'vora', 'apps', 'host', 'execution'), { recursive: true })
  mkdirSync(join(repoRoot, 'vora', 'apps', 'client', 'conversation'), { recursive: true })
  mkdirSync(join(repoRoot, 'vora', 'apps', 'client', 'workbench'), { recursive: true })
  mkdirSync(join(repoRoot, 'vora', 'packages', 'runtime-adapter'), { recursive: true })

  const lockContent = JSON.stringify({
    schemaVersion: 1,
    upstream: { tag: 'dsh-v0.2.2-rc.5', commit: '9c2670d3bce5275e0d1610272958121af87787bb' },
  }, null, 2) + '\n'
  const releaseContent = JSON.stringify({
    version: '0.1.8',
    upstream: { tag: 'dsh-v0.2.2-rc.5', commit: '9c2670d3bce5275e0d1610272958121af87787bb' },
  }, null, 2) + '\n'

  writeFileSync(join(repoRoot, 'vora', 'independent', 'runtime-lock.json'), lockContent)
  writeFileSync(join(repoRoot, 'vora', 'release.json'), releaseContent)

  const scripts = [
    'vora/independent/verify.mjs',
    'vora/independent/tests/smoke.mjs',
    'vora/apps/host/service-smoke.mjs',
    'vora/apps/host/integration.mjs',
    'vora/apps/client/conversation/host-smoke.mjs',
    'vora/packages/runtime-adapter/project-smoke.mjs',
    'vora/apps/host/automation/smoke.mjs',
    'vora/independent/mcp-test.mjs',
    'vora/independent/preferences-test.mjs',
    'vora/apps/host/plugins/policy-smoke.mjs',
    'vora/apps/host/plugins/smoke.mjs',
    'vora/apps/client/workbench/smoke.mjs',
    'vora/apps/host/content/smoke.mjs',
    'vora/apps/host/news/smoke.mjs',
    'vora/apps/host/appearance/smoke.mjs',
    'vora/apps/host/execution/smoke.mjs',
    'vora/independent/tests/migration-smoke.mjs',
    'vora/independent/provider-test.mjs',
  ]
  for (const rel of scripts) {
    writeFileSync(join(repoRoot, rel), 'console.log("ok")\n')
  }

  return { repoRoot, runtimeDir, lockContent, releaseContent }
}

test('parseArgs parses valid modes, suites, flags, and rejects invalid inputs', () => {
  const parsed = parseArgs([
    '/tmp/rt',
    '--mode', 'candidate',
    '--suite', 'm1,m2',
    '--suite', 'm6-min-format',
    '--with-provider',
    '--provider', 'codex',
    '--candidate-version', '0.3.0-rc.3',
    '--report', '/tmp/report.json',
    '--fail-fast',
    '--timeout-ms', '45000',
  ])
  assert.equal(parsed.runtime, '/tmp/rt')
  assert.equal(parsed.mode, 'candidate')
  assert.deepEqual(parsed.suites, ['m1', 'm2', 'm6-min-format'])
  assert.equal(parsed.withProvider, true)
  assert.equal(parsed.provider, 'codex')
  assert.equal(parsed.candidateVersion, '0.3.0-rc.3')
  assert.equal(parsed.report, '/tmp/report.json')
  assert.equal(parsed.failFast, true)
  assert.equal(parsed.timeoutMs, 45000)

  assert.throws(() => parseArgs(['/tmp/rt', '--mode', 'unknown']), /Invalid --mode/)
  assert.throws(() => parseArgs(['/tmp/rt', '--suite', 'm99']), /Unknown --suite/)
  assert.throws(() => parseArgs(['/tmp/rt', '--provider', 'openai']), /Invalid --provider/)
  assert.throws(() => parseArgs(['/tmp/rt', '--timeout-ms', '0']), /positive integer/)
  assert.throws(() => parseArgs(['/tmp/rt', '--deepseek-credentials', 'relative/creds.yaml']), /absolute path/)
  assert.throws(() => parseArgs(['/tmp/rt', '--bogus']), /Unknown option/)
})

test('selectSteps separates min-format default from full matrix and appends opt-in provider', () => {
  const minFormat = selectSteps(parseArgs(['/tmp/rt', '--mode', 'min-format']))
  assert.deepEqual(minFormat.suitesSelected, ['m6-min-format'])
  assert.equal(minFormat.steps.length, 1)
  assert.equal(minFormat.steps[0].id, 'm6:migration-smoke')

  const full = selectSteps(parseArgs(['/tmp/rt', '--mode', 'candidate', '--full', '--with-provider']))
  assert.deepEqual(full.suitesSelected, [...CORE_SUITE_ORDER, 'provider'])
  assert.equal(full.steps.length, 19)
  assert.equal(full.steps.filter(s => s.suite === 'm5').length, 8)
  assert.equal(full.steps.filter(s => s.suite === 'provider').length, 2)
})

test('mode and scope labels are explicit for production, candidate, min-format, and historical', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-verify-modes-')))
  try {
    const { repoRoot, runtimeDir } = makeFixtureRepo(root)
    const stubRunner = () => ({ status: 0, signal: null, stdout: 'ok\n', stderr: '' })
    const seenLabels = new Set()

    for (const mode of Object.keys(MODES)) {
      const report = runCandidateVerification(
        parseArgs([runtimeDir, '--mode', mode, '--suite', 'm1']),
        { repoRoot, runner: stubRunner, now: () => '2026-12-18T00:00:00.000Z' },
      )
      assert.equal(report.schemaVersion, REPORT_SCHEMA_VERSION)
      assert.equal(report.mode, mode)
      assert.equal(report.modeLabel, MODES[mode].label)
      assert.equal(report.scope.runtimeScope, MODES[mode].runtimeScope)
      assert.equal(report.scope.dataFormatScope, MODES[mode].dataFormatScope)
      assert.equal(report.scope.minimumSupportedFormat, '0.1.7')
      assert.equal(report.passed, true)
      seenLabels.add(report.modeLabel)
    }
    assert.equal(seenLabels.size, 4)
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
})

test('report schema captures runtime digest, upstream metadata, candidate version flag, and writes report file', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-verify-report-')))
  try {
    const { repoRoot, runtimeDir } = makeFixtureRepo(root)
    const reportPath = join(root, 'out', 'candidate-report.json')
    const invoked = []
    const stubRunner = (_cmd, args) => {
      invoked.push(args)
      return { status: 0, signal: null, stdout: '{"files":10}\n', stderr: '' }
    }

    const report = runCandidateVerification(
      parseArgs([runtimeDir, '--mode', 'candidate', '--suite', 'm1', '--candidate-version', '0.3.0-rc.3', '--report', reportPath]),
      { repoRoot, runner: stubRunner, now: () => '2026-12-18T01:02:03.000Z' },
    )

    assert.equal(report.passed, true)
    assert.equal(report.runtime.upstream.tag, 'dsh-v0.3.0-rc.3')
    assert.equal(report.runtime.upstream.commit, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')
    assert.equal(report.runtime.target, 'mac-arm64')
    assert.equal(report.runtime.candidateVersion, '0.3.0-rc.3')
    assert.match(report.runtime.sha256, /^[a-f0-9]{64}$/)
    assert.equal(report.runtime.sha256, computeRuntimeDigest(runtimeDir).sha256)
    assert.match(report.runtime.runtimeJsonSha256, /^[a-f0-9]{64}$/)
    assert.equal(report.summary.total, 2)
    assert.equal(report.summary.passed, 2)
    assert.equal(report.summary.failed, 0)
    assert.equal(report.summary.skipped, 0)
    assert.equal(report.immutabilityCheck.intact, true)

    assert.ok(invoked[0].includes('--engine-version'))
    assert.ok(invoked[0].includes('0.3.0-rc.3'))
    assert.ok(!invoked[1].includes('--engine-version'))

    const persisted = JSON.parse(readFileSync(reportPath, 'utf8'))
    assert.deepEqual(persisted, report)
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
})

test('failure propagation records failing step exit code, stderr, and supports fail-fast', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-verify-fail-')))
  try {
    const { repoRoot, runtimeDir } = makeFixtureRepo(root)
    let calls = 0
    const failingRunner = (_cmd, args) => {
      calls++
      if (args[0].endsWith('service-smoke.mjs')) {
        return { status: 1, signal: null, stdout: 'partial\n', stderr: 'AssertionError: service failed\n' }
      }
      return { status: 0, signal: null, stdout: 'ok\n', stderr: '' }
    }

    const continueReport = runCandidateVerification(
      parseArgs([runtimeDir, '--mode', 'candidate', '--suite', 'm1,m2']),
      { repoRoot, runner: failingRunner },
    )
    assert.equal(continueReport.passed, false)
    assert.equal(continueReport.summary.total, 4)
    assert.equal(continueReport.summary.passed, 3)
    assert.equal(continueReport.summary.failed, 1)
    const failedStep = continueReport.steps.find(s => s.id === 'm2:service-smoke')
    assert.equal(failedStep.status, 'failed')
    assert.equal(failedStep.exitCode, 1)
    assert.match(failedStep.stderrSummary, /service failed/)

    calls = 0
    const fastFailReport = runCandidateVerification(
      parseArgs([runtimeDir, '--mode', 'candidate', '--suite', 'm2,m4', '--fail-fast']),
      { repoRoot, runner: failingRunner },
    )
    assert.equal(fastFailReport.passed, false)
    assert.equal(calls, 1)
    assert.equal(fastFailReport.steps.length, 1)
    assert.equal(fastFailReport.steps[0].status, 'failed')
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
})

test('opt-in provider suite records skipped without faking pass and redacts credential paths', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-verify-provider-')))
  try {
    const { repoRoot, runtimeDir } = makeFixtureRepo(root)
    const stubRunner = () => ({ status: 0, signal: null, stdout: 'CHECK ok\n', stderr: '' })

    const skippedOnly = runCandidateVerification(
      parseArgs([runtimeDir, '--mode', 'candidate', '--suite', 'provider', '--with-provider']),
      {
        repoRoot,
        runner: stubRunner,
        detectAuth: () => ({ available: false, reason: 'local-auth-not-found' }),
      },
    )
    assert.equal(skippedOnly.summary.total, 2)
    assert.equal(skippedOnly.summary.skipped, 2)
    assert.equal(skippedOnly.summary.passed, 0)
    assert.equal(skippedOnly.passed, false)
    assert.ok(skippedOnly.steps.every(s => s.status === 'skipped' && s.exitCode === null))

    const secretCredPath = join(root, 'secret-creds.yaml')
    const mixed = runCandidateVerification(
      parseArgs([runtimeDir, '--mode', 'candidate', '--suite', 'm1', '--with-provider']),
      {
        repoRoot,
        runner: stubRunner,
        detectAuth: provider => provider === 'deepseek-account'
          ? { available: true, credentialPath: secretCredPath }
          : { available: false, reason: 'local-codex-auth-not-found' },
      },
    )
    assert.equal(mixed.passed, true)
    assert.equal(mixed.summary.passed, 3)
    assert.equal(mixed.summary.skipped, 1)
    const dshStep = mixed.steps.find(s => s.id === 'provider:deepseek-account')
    assert.equal(dshStep.status, 'passed')
    assert.ok(!dshStep.args.includes(secretCredPath))
    assert.ok(dshStep.args.includes('<credentials-path>'))
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
})

test('buildIsolatedEnv strips secrets and isolates home directories across POSIX and Windows', () => {
  const stepRoot = '/tmp/step-root'
  const baseEnv = {
    PATH: '/usr/bin',
    DEEPSEEK_API_KEY: 'sk-secret',
    GITHUB_TOKEN: 'ghp-secret',
    DSH_HOME: '/real/dsh',
    SystemRoot: 'C:\\Windows',
    ComSpec: 'C:\\Windows\\System32\\cmd.exe',
    PATHEXT: '.COM;.EXE',
    SAFE_VAR: 'keep-me',
  }

  const posixEnv = buildIsolatedEnv(stepRoot, { baseEnv, platform: 'darwin' })
  assert.equal(posixEnv.DEEPSEEK_API_KEY, undefined)
  assert.equal(posixEnv.GITHUB_TOKEN, undefined)
  assert.equal(posixEnv.SAFE_VAR, 'keep-me')
  assert.equal(posixEnv.HOME, stepRoot)
  assert.equal(posixEnv.DSH_HOME, join(stepRoot, 'dsh'))
  assert.equal(posixEnv.DSH_VORA_PROVIDER, 'mock')

  const winEnv = buildIsolatedEnv(stepRoot, { baseEnv, platform: 'win32' })
  assert.equal(winEnv.SystemRoot, 'C:\\Windows')
  assert.equal(winEnv.ComSpec, 'C:\\Windows\\System32\\cmd.exe')
  assert.equal(winEnv.USERPROFILE, stepRoot)
  assert.equal(winEnv.DEEPSEEK_API_KEY, undefined)
})

test('real subprocess execution isolates HOME/DSH_HOME and detects protected file mutation', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-verify-real-')))
  try {
    const { repoRoot, runtimeDir, lockContent, releaseContent } = makeFixtureRepo(root)
    const realUserHome = homedir()

    // Replace verify.mjs with a real script asserting isolation.
    writeFileSync(
      join(repoRoot, 'vora', 'independent', 'verify.mjs'),
      `
import assert from 'node:assert/strict'
assert.notEqual(process.env.HOME, ${JSON.stringify(realUserHome)})
assert.equal(process.env.DSH_VORA_PROVIDER, 'mock')
assert.equal(process.env.DEEPSEEK_API_KEY, undefined)
console.log('isolated-ok')
`,
    )

    const okReport = runCandidateVerification(
      parseArgs([runtimeDir, '--mode', 'production', '--suite', 'm1']),
      { repoRoot, runner: spawnSync },
    )
    assert.equal(okReport.passed, true)
    assert.equal(okReport.immutabilityCheck.intact, true)
    assert.equal(readFileSync(join(repoRoot, 'vora', 'independent', 'runtime-lock.json'), 'utf8'), lockContent)
    assert.equal(readFileSync(join(repoRoot, 'vora', 'release.json'), 'utf8'), releaseContent)

    // Adversarial check: if a script mutates runtime-lock.json, immutability check fails the report.
    writeFileSync(
      join(repoRoot, 'vora', 'independent', 'tests', 'smoke.mjs'),
      `
import { writeFileSync } from 'node:fs'
writeFileSync(${JSON.stringify(join(repoRoot, 'vora', 'independent', 'runtime-lock.json'))}, '{"tampered":true}\\n')
`,
    )
    const tamperedReport = runCandidateVerification(
      parseArgs([runtimeDir, '--mode', 'candidate', '--suite', 'm1']),
      { repoRoot, runner: spawnSync },
    )
    assert.equal(tamperedReport.immutabilityCheck.intact, false)
    assert.deepEqual(tamperedReport.immutabilityCheck.mutatedFiles, ['vora/independent/runtime-lock.json'])
    assert.equal(tamperedReport.passed, false)
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
})

test('summarizeOutput bounds long stdout/stderr cleanly', () => {
  const long = 'a'.repeat(5000)
  const summarized = summarizeOutput(long, 100)
  assert.ok(summarized.includes('truncated 4900 chars'))
  assert.ok(summarized.endsWith('a'.repeat(100)))
})
