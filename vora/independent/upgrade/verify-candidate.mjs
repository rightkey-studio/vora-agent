/**
 * Orchestrate M1-M6 critical regressions against an assembled standalone runtime
 * in isolated per-step temporary directories, producing a structured JSON report.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path'

export const REPORT_SCHEMA_VERSION = 1

export const MODES = Object.freeze({
  production: {
    id: 'production',
    label: 'Production runtime regression',
    runtimeScope: 'production',
    dataFormatScope: 'current',
  },
  candidate: {
    id: 'candidate',
    label: 'Candidate DSH runtime regression',
    runtimeScope: 'candidate',
    dataFormatScope: 'current',
  },
  'min-format': {
    id: 'min-format',
    label: 'Minimum-supported data format (0.1.7) migration regression',
    runtimeScope: 'candidate-or-production',
    dataFormatScope: 'min-supported-0.1.7',
  },
  historical: {
    id: 'historical',
    label: 'Historical-scope compatibility regression',
    runtimeScope: 'historical',
    dataFormatScope: 'historical',
  },
})

export const CORE_SUITE_ORDER = Object.freeze(['m1', 'm2', 'm4', 'm5', 'm6-min-format'])
export const ALL_SUITE_NAMES = Object.freeze([...CORE_SUITE_ORDER, 'provider'])

export const SUITES = Object.freeze({
  m1: Object.freeze([
    { id: 'm1:verify', script: 'vora/independent/verify.mjs', kind: 'verify' },
    { id: 'm1:smoke', script: 'vora/independent/tests/smoke.mjs', kind: 'smoke' },
  ]),
  m2: Object.freeze([
    { id: 'm2:service-smoke', script: 'vora/apps/host/service-smoke.mjs', kind: 'smoke' },
    { id: 'm2:integration', script: 'vora/apps/host/integration.mjs', kind: 'smoke' },
  ]),
  m4: Object.freeze([
    { id: 'm4:conversation-host-smoke', script: 'vora/apps/client/conversation/host-smoke.mjs', kind: 'smoke' },
    { id: 'm4:project-smoke', script: 'vora/packages/runtime-adapter/project-smoke.mjs', kind: 'smoke' },
    { id: 'm4:automation-smoke', script: 'vora/apps/host/automation/smoke.mjs', kind: 'smoke' },
    { id: 'm4:mcp-test', script: 'vora/independent/mcp-test.mjs', kind: 'smoke' },
  ]),
  m5: Object.freeze([
    { id: 'm5:preferences-test', script: 'vora/independent/preferences-test.mjs', kind: 'smoke' },
    { id: 'm5:plugins-policy-smoke', script: 'vora/apps/host/plugins/policy-smoke.mjs', kind: 'smoke' },
    { id: 'm5:plugins-smoke', script: 'vora/apps/host/plugins/smoke.mjs', kind: 'smoke' },
    { id: 'm5:workbench-smoke', script: 'vora/apps/client/workbench/smoke.mjs', kind: 'smoke' },
    { id: 'm5:content-smoke', script: 'vora/apps/host/content/smoke.mjs', kind: 'smoke' },
    { id: 'm5:news-smoke', script: 'vora/apps/host/news/smoke.mjs', kind: 'smoke' },
    { id: 'm5:appearance-smoke', script: 'vora/apps/host/appearance/smoke.mjs', kind: 'smoke' },
    { id: 'm5:execution-smoke', script: 'vora/apps/host/execution/smoke.mjs', kind: 'smoke' },
  ]),
  'm6-min-format': Object.freeze([
    { id: 'm6:migration-smoke', script: 'vora/independent/tests/migration-smoke.mjs', kind: 'migration' },
  ]),
  provider: Object.freeze([
    { id: 'provider:deepseek-account', script: 'vora/independent/provider-test.mjs', kind: 'provider', provider: 'deepseek-account' },
    { id: 'provider:codex', script: 'vora/independent/provider-test.mjs', kind: 'provider', provider: 'codex' },
  ]),
})

const SENSITIVE_ENV_PATTERN = /KEY|TOKEN|PASSWORD|SECRET|^DSH_/iu
const OUTPUT_SUMMARY_LIMIT = 2400
const DEFAULT_TIMEOUT_MS = 180_000
const REPO_ROOT = resolve(import.meta.dirname, '../../..')

/**
 * Parse CLI arguments for verify-candidate.mjs.
 * @param {string[]} argv Command-line arguments (excluding node and script path).
 * @returns {object} Parsed options.
 */
export function parseArgs(argv) {
  const options = {
    runtime: null,
    mode: 'production',
    suites: [],
    full: false,
    withProvider: false,
    provider: 'all',
    deepseekCredentials: null,
    candidateVersion: null,
    upstreamTag: null,
    upstreamCommit: null,
    report: null,
    json: false,
    failFast: false,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    help: false,
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`)
      return argv[++i]
    }
    if (arg === '--help' || arg === '-h') {
      options.help = true
    } else if (arg === '--runtime') {
      options.runtime = next()
    } else if (arg === '--mode') {
      const value = next()
      if (!Object.hasOwn(MODES, value)) {
        throw new Error(`Invalid --mode "${value}". Expected one of: ${Object.keys(MODES).join(', ')}`)
      }
      options.mode = value
    } else if (arg === '--suite') {
      const raw = next()
      for (const name of raw.split(',').map(s => s.trim()).filter(Boolean)) {
        if (!ALL_SUITE_NAMES.includes(name)) {
          throw new Error(`Unknown --suite "${name}". Expected one of: ${ALL_SUITE_NAMES.join(', ')}`)
        }
        if (!options.suites.includes(name)) options.suites.push(name)
      }
    } else if (arg === '--full') {
      options.full = true
    } else if (arg === '--with-provider') {
      options.withProvider = true
    } else if (arg === '--provider') {
      const value = next()
      if (!['all', 'deepseek-account', 'codex'].includes(value)) {
        throw new Error(`Invalid --provider "${value}". Expected all, deepseek-account, or codex`)
      }
      options.provider = value
    } else if (arg === '--deepseek-credentials') {
      options.deepseekCredentials = next()
    } else if (arg === '--candidate-version') {
      options.candidateVersion = next()
    } else if (arg === '--upstream-tag') {
      options.upstreamTag = next()
    } else if (arg === '--upstream-commit') {
      options.upstreamCommit = next()
    } else if (arg === '--report') {
      options.report = next()
    } else if (arg === '--json') {
      options.json = true
    } else if (arg === '--fail-fast') {
      options.failFast = true
    } else if (arg === '--timeout-ms') {
      const parsed = Number(next())
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error('--timeout-ms must be a positive integer')
      }
      options.timeoutMs = parsed
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`)
    } else if (!options.runtime) {
      options.runtime = arg
    } else {
      throw new Error(`Unexpected positional argument: ${arg}`)
    }
  }

  if (options.deepseekCredentials && !isAbsolute(options.deepseekCredentials)) {
    throw new Error('--deepseek-credentials must be an absolute path')
  }

  return options
}

/**
 * Resolve the ordered list of suites and steps to run.
 * @param {object} options Parsed options.
 * @returns {{ suitesSelected: string[], steps: Array<object> }} Selected suites and step descriptors.
 */
export function selectSteps(options) {
  let suitesSelected
  if (options.full) {
    suitesSelected = [...CORE_SUITE_ORDER]
  } else if (options.suites.length > 0) {
    suitesSelected = [...options.suites]
  } else if (options.mode === 'min-format') {
    suitesSelected = ['m6-min-format']
  } else {
    suitesSelected = [...CORE_SUITE_ORDER]
  }

  if (options.withProvider && !suitesSelected.includes('provider')) {
    suitesSelected.push('provider')
  }

  const steps = []
  for (const suite of suitesSelected) {
    for (const def of SUITES[suite]) {
      if (suite === 'provider' && options.provider !== 'all' && def.provider !== options.provider) {
        continue
      }
      steps.push({ ...def, suite })
    }
  }

  return { suitesSelected, steps }
}

/**
 * Compute a deterministic SHA-256 digest for an assembled runtime directory.
 * Hashes runtime identity and core entry manifests without loading runtime code.
 * @param {string} runtimeDir Absolute path to the assembled runtime.
 * @returns {{ sha256: string, runtimeJsonSha256: string | null, identity: object | null }} Digest and parsed runtime.json if present.
 */
export function computeRuntimeDigest(runtimeDir) {
  const hash = createHash('sha256')
  const keyFiles = [
    'runtime.json',
    'boot.mjs',
    join('profile', 'package.json'),
    join('profile', 'cordis.yml'),
  ]
  let runtimeJsonSha256 = null
  let identity = null
  let hashedAny = false

  for (const rel of keyFiles) {
    const abs = join(runtimeDir, rel)
    if (!existsSync(abs) || !statSync(abs).isFile()) continue
    const buf = readFileSync(abs)
    const normalizedRel = rel.replace(/\\/gu, '/')
    hash.update(`${normalizedRel}\0${buf.length}\0`)
    hash.update(buf)
    hashedAny = true
    if (rel === 'runtime.json') {
      runtimeJsonSha256 = createHash('sha256').update(buf).digest('hex')
      try {
        identity = JSON.parse(buf.toString('utf8'))
      } catch {
        identity = null
      }
    }
  }

  if (!hashedAny) {
    hash.update(`empty-runtime:${runtimeDir}`)
  }

  return {
    sha256: hash.digest('hex'),
    runtimeJsonSha256,
    identity,
  }
}

/**
 * Hash a set of repository files to verify they are never mutated by verification runs.
 * @param {string} repoRoot Repository root path.
 * @param {string[]} relativePaths Paths relative to repoRoot.
 * @returns {Map<string, string | null>} Map of relative path to SHA-256 hex (or null if absent).
 */
export function snapshotFileHashes(repoRoot, relativePaths) {
  const result = new Map()
  for (const rel of relativePaths) {
    const abs = join(repoRoot, rel)
    if (!existsSync(abs)) {
      result.set(rel, null)
    } else {
      result.set(rel, createHash('sha256').update(readFileSync(abs)).digest('hex'))
    }
  }
  return result
}

/**
 * Build an isolated environment for a child regression step so user home and secrets never leak.
 * @param {string} stepRoot Isolated temporary directory for the step.
 * @param {object} [opts] Optional overrides.
 * @param {NodeJS.ProcessEnv} [opts.baseEnv] Base process environment.
 * @param {string} [opts.platform] Platform override for testing.
 * @param {string} [opts.codexHome] Optional real CODEX_HOME for opt-in provider probe.
 * @returns {NodeJS.ProcessEnv} Isolated environment dictionary.
 */
export function buildIsolatedEnv(stepRoot, { baseEnv = process.env, platform = process.platform, codexHome = null, candidateEngine = null } = {}) {
  const env = {}
  for (const [key, value] of Object.entries(baseEnv)) {
    if (value === undefined) continue
    if (SENSITIVE_ENV_PATTERN.test(key)) continue
    env[key] = value
  }

  const dshHome = join(stepRoot, 'dsh')
  const pluginsHome = join(stepRoot, 'plugins')
  env.HOME = stepRoot
  env.USERPROFILE = stepRoot
  env.APPDATA = join(stepRoot, 'roaming')
  env.LOCALAPPDATA = join(stepRoot, 'local')
  env.TEMP = stepRoot
  env.TMP = stepRoot
  env.TMPDIR = stepRoot
  env.CODEX_HOME = codexHome ?? join(stepRoot, '.codex')
  env.DSH_HOME = dshHome
  env.DSH_PLUGINS_HOME = pluginsHome
  env.DSH_VORA_PROVIDER = 'mock'
  if (candidateEngine) env.VORA_CANDIDATE_ENGINE = candidateEngine

  if (platform === 'win32') {
    if (baseEnv.PATH !== undefined) env.PATH = baseEnv.PATH
    if (baseEnv.SystemRoot !== undefined) env.SystemRoot = baseEnv.SystemRoot
    if (baseEnv.ComSpec !== undefined) env.ComSpec = baseEnv.ComSpec
    if (baseEnv.PATHEXT !== undefined) env.PATHEXT = baseEnv.PATHEXT
    if (baseEnv.WINDIR !== undefined) env.WINDIR = baseEnv.WINDIR
  } else {
    env.PATH = baseEnv.PATH || [dirname(process.execPath), '/usr/bin', '/bin'].join(delimiter)
  }

  return env
}

/**
 * Truncate command output into a bounded summary suitable for JSON reports.
 * @param {string | Buffer | null | undefined} output Raw output.
 * @param {number} [maxChars] Maximum characters to keep.
 * @returns {string} Bounded summary string.
 */
export function summarizeOutput(output, maxChars = OUTPUT_SUMMARY_LIMIT) {
  if (!output) return ''
  const text = String(output).trim()
  if (text.length <= maxChars) return text
  return `...(truncated ${text.length - maxChars} chars)...\n` + text.slice(-maxChars)
}

/**
 * Detect whether local provider auth files exist without reading or logging any credential contents.
 * @param {'deepseek-account' | 'codex'} provider Provider identifier.
 * @param {object} [opts] Detection options.
 * @param {string} [opts.userHome] User home directory.
 * @param {string | null} [opts.deepseekCredentials] Explicit DeepSeek credentials file path.
 * @param {string | null} [opts.codexHome] Explicit Codex home directory.
 * @returns {{ available: boolean, credentialPath?: string, codexHome?: string, reason?: string }} Detection result.
 */
export function detectLocalProviderAuth(provider, { userHome = homedir(), deepseekCredentials = null, codexHome = process.env.CODEX_HOME ?? null } = {}) {
  if (provider === 'deepseek-account') {
    const candidatePath = deepseekCredentials ?? join(userHome, '.dsh', '.credentials.yaml')
    if (existsSync(candidatePath) && statSync(candidatePath).isFile()) {
      return { available: true, credentialPath: candidatePath }
    }
    return { available: false, reason: 'local-deepseek-credentials-not-found' }
  }
  if (provider === 'codex') {
    const resolvedCodexHome = codexHome || join(userHome, '.codex')
    const authFile = join(resolvedCodexHome, 'auth.json')
    if (existsSync(authFile) && statSync(authFile).isFile()) {
      return { available: true, codexHome: resolvedCodexHome }
    }
    return { available: false, reason: 'local-codex-auth-not-found' }
  }
  return { available: false, reason: `unsupported-provider:${provider}` }
}

/**
 * Execute a single regression step inside an isolated temp directory.
 * @param {object} step Step descriptor.
 * @param {object} context Execution context.
 * @returns {object} Structured step result.
 */
export function runStep(step, context) {
  const {
    repoRoot,
    runtimeDir,
    candidateVersion,
    timeoutMs,
    runner = spawnSync,
    detectAuth = detectLocalProviderAuth,
    deepseekCredentials = null,
  } = context

  const scriptPath = join(repoRoot, step.script)
  if (!existsSync(scriptPath)) {
    return {
      id: step.id,
      suite: step.suite,
      script: step.script,
      args: [],
      status: 'failed',
      reason: 'script-not-found',
      exitCode: 1,
      signal: null,
      durationMs: 0,
      stdoutSummary: '',
      stderrSummary: `Regression script not found: ${step.script}`,
    }
  }

  let args = [scriptPath, runtimeDir]
  let displayArgs = [step.script, '<runtime>']
  let codexHomeOverride = null

  if (step.kind === 'verify') {
    if (candidateVersion) {
      args.push('--engine-version', candidateVersion)
      displayArgs.push('--engine-version', candidateVersion)
    }
    if (context.mode === 'candidate' && context.upstreamTag) {
      args.push('--candidate', context.upstreamTag)
      displayArgs.push('--candidate', context.upstreamTag)
      if (context.upstreamCommit) {
        args.push('--candidate-commit', context.upstreamCommit)
        displayArgs.push('--candidate-commit', context.upstreamCommit)
      }
    }
  }

  if (step.kind === 'provider') {
    const auth = detectAuth(step.provider, { deepseekCredentials })
    if (!auth.available) {
      return {
        id: step.id,
        suite: step.suite,
        script: step.script,
        args: [step.script, '<runtime>', step.provider],
        status: 'skipped',
        reason: auth.reason ?? 'local-auth-not-found',
        exitCode: null,
        signal: null,
        durationMs: 0,
        stdoutSummary: '',
        stderrSummary: '',
      }
    }
    args = [scriptPath, runtimeDir, step.provider]
    displayArgs = [step.script, '<runtime>', step.provider]
    if (step.provider === 'deepseek-account' && auth.credentialPath) {
      args.push(auth.credentialPath)
      displayArgs.push('<credentials-path>')
    }
    if (step.provider === 'codex' && auth.codexHome) {
      codexHomeOverride = auth.codexHome
    }
  }

  const stepRoot = realpathSync(mkdtempSync(join(tmpdir(), 'vora-verify-step-')))
  const startedAt = Date.now()
  try {
    mkdirSync(join(stepRoot, 'dsh'), { recursive: true })
    mkdirSync(join(stepRoot, 'plugins'), { recursive: true })
    const env = buildIsolatedEnv(stepRoot, {
      codexHome: codexHomeOverride,
      candidateEngine: context.mode === 'candidate' ? context.upstreamCommit : null,
    })
    const result = runner(process.execPath, args, {
      cwd: repoRoot,
      env,
      encoding: 'utf8',
      timeout: timeoutMs,
      killSignal: 'SIGKILL',
      maxBuffer: 8 * 1024 * 1024,
    })
    const durationMs = Date.now() - startedAt
    const exitCode = result.error ? 1 : (result.status ?? 1)
    const signal = result.signal ?? null
    const passed = !result.error && exitCode === 0
    const stderrText = result.error
      ? `${result.error.message}\n${result.stderr ?? ''}`
      : (result.stderr ?? '')

    return {
      id: step.id,
      suite: step.suite,
      script: step.script,
      args: displayArgs,
      status: passed ? 'passed' : 'failed',
      exitCode,
      signal,
      durationMs,
      stdoutSummary: summarizeOutput(result.stdout),
      stderrSummary: summarizeOutput(stderrText),
    }
  } finally {
    rmSync(stepRoot, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
}

/**
 * Run the candidate regression suite and return a structured report.
 * @param {object} options Parsed CLI options or programmatic options.
 * @param {object} [deps] Injectable dependencies for testing.
 * @returns {object} Structured verification report.
 */
export function runCandidateVerification(options, deps = {}) {
  const repoRoot = deps.repoRoot ?? REPO_ROOT
  const runner = deps.runner ?? spawnSync
  const detectAuth = deps.detectAuth ?? detectLocalProviderAuth
  const now = deps.now ?? (() => new Date().toISOString())

  assert(options.runtime, 'Runtime directory is required')
  assert(Object.hasOwn(MODES, options.mode), `Invalid mode: ${options.mode}`)

  const runtimeDir = realpathSync(resolve(options.runtime))
  assert(statSync(runtimeDir).isDirectory(), `Runtime path is not a directory: ${runtimeDir}`)

  const protectedFiles = ['vora/independent/runtime-lock.json', 'vora/release.json']
  const beforeHashes = snapshotFileHashes(repoRoot, protectedFiles)

  const digest = computeRuntimeDigest(runtimeDir)
  const upstreamTag = options.upstreamTag ?? digest.identity?.upstream?.tag ?? null
  const upstreamCommit = options.upstreamCommit ?? digest.identity?.upstream?.commit ?? null
  const candidateVersion = options.candidateVersion
    ?? (typeof upstreamTag === 'string' && upstreamTag.startsWith('dsh-v') ? upstreamTag.slice('dsh-v'.length) : null)

  const { suitesSelected, steps } = selectSteps(options)
  const modeInfo = MODES[options.mode]
  const startedAt = Date.now()
  const stepResults = []

  for (const step of steps) {
    const stepResult = runStep(step, {
      repoRoot,
      runtimeDir,
      mode: options.mode,
      upstreamTag,
      upstreamCommit,
      candidateVersion: options.candidateVersion ?? null,
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      runner,
      detectAuth,
      deepseekCredentials: options.deepseekCredentials ?? null,
    })
    stepResults.push(stepResult)
    if (options.failFast && stepResult.status === 'failed') break
  }

  const afterHashes = snapshotFileHashes(repoRoot, protectedFiles)
  const mutatedFiles = []
  for (const rel of protectedFiles) {
    if (beforeHashes.get(rel) !== afterHashes.get(rel)) mutatedFiles.push(rel)
  }

  const totalDurationMs = Date.now() - startedAt
  const passedCount = stepResults.filter(s => s.status === 'passed').length
  const failedCount = stepResults.filter(s => s.status === 'failed').length
  const skippedCount = stepResults.filter(s => s.status === 'skipped').length
  const immutabilityIntact = mutatedFiles.length === 0

  const report = {
    schemaVersion: REPORT_SCHEMA_VERSION,
    generatedAt: now(),
    mode: modeInfo.id,
    modeLabel: modeInfo.label,
    scope: {
      runtimeScope: modeInfo.runtimeScope,
      dataFormatScope: modeInfo.dataFormatScope,
      minimumSupportedFormat: '0.1.7',
    },
    runtime: {
      path: runtimeDir,
      sha256: digest.sha256,
      runtimeJsonSha256: digest.runtimeJsonSha256,
      target: digest.identity?.target ?? null,
      upstream: {
        tag: upstreamTag,
        commit: upstreamCommit,
      },
      candidateVersion,
    },
    suitesSelected,
    full: Boolean(options.full),
    withProvider: Boolean(options.withProvider),
    immutabilityCheck: {
      checkedFiles: protectedFiles,
      intact: immutabilityIntact,
      mutatedFiles,
    },
    summary: {
      total: stepResults.length,
      passed: passedCount,
      failed: failedCount,
      skipped: skippedCount,
      durationMs: totalDurationMs,
    },
    passed: immutabilityIntact && failedCount === 0 && passedCount > 0,
    steps: stepResults,
  }

  if (options.report) {
    const reportPath = resolve(options.report)
    mkdirSync(dirname(reportPath), { recursive: true })
    writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8')
  }

  return report
}

function usage() {
  return [
    'Usage: node vora/independent/upgrade/verify-candidate.mjs <runtime-dir> [options]',
    '',
    'Options:',
    '  --mode <production|candidate|min-format|historical>  Scope label for report (default: production)',
    '  --suite <m1,m2,m4,m5,m6-min-format,provider>         Run specific suite(s) (repeatable)',
    '  --full                                               Run full M1-M6 regression matrix',
    '  --with-provider                                      Include opt-in live provider probe',
    '  --provider <all|deepseek-account|codex>              Select provider when --with-provider is set',
    '  --deepseek-credentials <abs-path>                    Explicit DeepSeek credentials file path',
    '  --candidate-version <ver>                            Candidate engine version for verify.mjs',
    '  --upstream-tag <tag>                                 Override upstream tag in report',
    '  --upstream-commit <sha>                              Override upstream commit in report',
    '  --report <path>                                      Write structured JSON report to file',
    '  --json                                               Print full JSON report to stdout',
    '  --fail-fast                                          Stop after the first failed step',
    '  --timeout-ms <ms>                                    Per-step timeout in ms (default: 180000)',
  ].join('\n')
}

if (import.meta.main) {
  try {
    const options = parseArgs(process.argv.slice(2))
    if (options.help || !options.runtime) {
      console.log(usage())
      process.exitCode = options.help ? 0 : 2
    } else {
      const report = runCandidateVerification(options)
      if (options.json) {
        console.log(JSON.stringify(report, null, 2))
      } else {
        const status = report.passed ? 'PASS' : 'FAIL'
        console.log(`[${status}] mode=${report.mode} (${report.modeLabel}) passed=${report.summary.passed} failed=${report.summary.failed} skipped=${report.summary.skipped} duration=${report.summary.durationMs}ms`)
        for (const step of report.steps) {
          console.log(`  - ${step.status.toUpperCase().padEnd(7)} ${step.id} (${step.durationMs}ms)${step.reason ? ` [${step.reason}]` : ''}`)
        }
        if (options.report) console.log(`Report written to ${resolve(options.report)}`)
      }
      process.exitCode = report.passed ? 0 : 1
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 2
  }
}
