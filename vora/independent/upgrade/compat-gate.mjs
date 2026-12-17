/**
 * Hard compatibility gate for M7 upstream DSH upgrades.
 *
 * Evaluates a 9-dimension contract diff and blocks promotion/release when any
 * required Host service/method, critical Session/Host event, preinstalled plugin,
 * adjacent session format migration chain, permission contract, or global tool/preset
 * ownership invariant fails.
 *
 * Read-only by construction: never mutates runtime-lock.json, vora/release.json,
 * or any user data directory on pass or fail.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { diffContract } from './diff-contract.mjs'

/**
 * Verify all required Host services and methods exist in candidate.
 * @param {object} hostServicesDiff
 * @returns {Array<{code:string, dimension:string, severity:'error', message:string, details:object}>}
 */
export function checkRequiredServices(hostServicesDiff) {
  const violations = []
  if (!hostServicesDiff) {
    violations.push({
      code: 'HOST_SERVICES_DIFF_MISSING',
      dimension: 'hostServices',
      severity: 'error',
      message: 'Host services contract diff is missing',
      details: {},
    })
    return violations
  }

  for (const item of hostServicesDiff.missingServices ?? []) {
    violations.push({
      code: 'HOST_SERVICE_MISSING',
      dimension: 'hostServices',
      severity: 'error',
      message: `Required Host service "${item.service}" is missing in candidate`,
      details: item,
    })
  }
  for (const item of hostServicesDiff.missingMethods ?? []) {
    violations.push({
      code: 'HOST_METHOD_MISSING',
      dimension: 'hostServices',
      severity: 'error',
      message: `Required Host method "${item.service}.${item.method}" is missing in candidate`,
      details: item,
    })
  }
  return violations
}

/**
 * Verify all critical SessionEventMap and Host events exist and remain compatible.
 * @param {object} eventsDiff
 * @returns {Array<{code:string, dimension:string, severity:'error', message:string, details:object}>}
 */
export function checkCriticalEvents(eventsDiff) {
  const violations = []
  if (!eventsDiff) {
    violations.push({
      code: 'EVENTS_DIFF_MISSING',
      dimension: 'events',
      severity: 'error',
      message: 'Critical events contract diff is missing',
      details: {},
    })
    return violations
  }

  for (const eventName of eventsDiff.missingSessionEvents ?? []) {
    violations.push({
      code: 'CRITICAL_SESSION_EVENT_MISSING',
      dimension: 'events',
      severity: 'error',
      message: `Critical Session event "${eventName}" was removed in candidate`,
      details: { event: eventName },
    })
  }
  for (const eventName of eventsDiff.missingHostEvents ?? []) {
    violations.push({
      code: 'CRITICAL_HOST_EVENT_MISSING',
      dimension: 'events',
      severity: 'error',
      message: `Critical Host event "${eventName}" was removed in candidate`,
      details: { event: eventName },
    })
  }
  if (eventsDiff.hasSurfaceOp === false) {
    violations.push({
      code: 'CRITICAL_EVENT_INCOMPATIBLE',
      dimension: 'events',
      severity: 'error',
      message: 'Session event envelope lost surfaceOp support required for context-rewrite detection',
      details: { field: 'surfaceOp' },
    })
  }
  return violations
}

/**
 * Verify all preinstalled @dsh-plugins/* packages satisfy engines.dsh, entry,
 * bundle patch, and official UI exclusion constraints.
 * @param {object} pluginsDiff
 * @returns {Array<{code:string, dimension:string, severity:'error', message:string, details:object}>}
 */
export function checkPluginCompatibility(pluginsDiff) {
  const violations = []
  if (!pluginsDiff || !Array.isArray(pluginsDiff.plugins)) {
    violations.push({
      code: 'PLUGINS_DIFF_MISSING',
      dimension: 'plugins',
      severity: 'error',
      message: 'Plugin compatibility diff is missing',
      details: {},
    })
    return violations
  }

  for (const plugin of pluginsDiff.plugins) {
    if (!plugin.present) {
      violations.push({
        code: 'PLUGIN_MANIFEST_MISSING',
        dimension: 'plugins',
        severity: 'error',
        message: `Preinstalled plugin "${plugin.name}" manifest is missing`,
        details: plugin,
      })
      continue
    }
    if (plugin.engineSatisfied === false) {
      violations.push({
        code: 'PLUGIN_ENGINE_INCOMPATIBLE',
        dimension: 'plugins',
        severity: 'error',
        message: `Preinstalled plugin "${plugin.name}" engines.dsh "${plugin.enginesDsh}" is incompatible with candidate ${pluginsDiff.candidateVersion ?? ''}`.trim(),
        details: {
          plugin: plugin.name,
          enginesDsh: plugin.enginesDsh,
          candidateVersion: pluginsDiff.candidateVersion ?? null,
        },
      })
    }
    if (plugin.entryExists === false) {
      violations.push({
        code: 'PLUGIN_ENTRY_MISSING',
        dimension: 'plugins',
        severity: 'error',
        message: `Preinstalled plugin "${plugin.name}" entry file is missing`,
        details: { plugin: plugin.name, issues: plugin.issues ?? [] },
      })
    }
    if ((plugin.patches?.length ?? 0) === 0 || (plugin.missingPatches?.length ?? 0) > 0) {
      violations.push({
        code: 'PLUGIN_PATCH_MISSING',
        dimension: 'plugins',
        severity: 'error',
        message: `Preinstalled plugin "${plugin.name}" is missing required bundle patch file(s)`,
        details: { plugin: plugin.name, patches: plugin.patches ?? [], missingPatches: plugin.missingPatches ?? [] },
      })
    }
    if (plugin.officialUiLeaked === true) {
      violations.push({
        code: 'PLUGIN_OFFICIAL_UI_LEAK',
        dimension: 'plugins',
        severity: 'error',
        message: `Preinstalled plugin "${plugin.name}" leaked an official DSH UI dependency or client registration`,
        details: { plugin: plugin.name, issues: plugin.issues ?? [] },
      })
    }
  }
  return violations
}

/**
 * Verify SESSION_FORMAT_VERSION and adjacent migration chain completeness:
 * every integer step v -> v+1 from minSupportedVersion through writerVersion
 * must have a registered adjacent converter and codec, with zero gaps.
 * @param {object} databaseDiff
 * @returns {Array<{code:string, dimension:string, severity:'error', message:string, details:object}>}
 */
export function checkAdjacentSessionMigrations(databaseDiff) {
  const violations = []
  const cand = databaseDiff?.candidate
  const base = databaseDiff?.base

  if (!cand || !Number.isInteger(cand.writerVersion) || cand.writerVersion < 0) {
    violations.push({
      code: 'SESSION_FORMAT_VERSION_UNKNOWN',
      dimension: 'databaseAndSessionFormat',
      severity: 'error',
      message: 'Candidate SESSION_FORMAT_VERSION could not be determined',
      details: { candidate: cand ?? null },
    })
    return violations
  }

  const minVersion = Number.isInteger(cand.minSupportedVersion) ? cand.minSupportedVersion : 0
  const writerVersion = cand.writerVersion

  if (base && Number.isInteger(base.writerVersion) && writerVersion < base.writerVersion) {
    violations.push({
      code: 'SESSION_FORMAT_DOWNGRADE',
      dimension: 'databaseAndSessionFormat',
      severity: 'error',
      message: `Candidate SESSION_FORMAT_VERSION (${writerVersion}) is lower than baseline (${base.writerVersion})`,
      details: { baseWriterVersion: base.writerVersion, candidateWriterVersion: writerVersion },
    })
  }

  if (cand.catalogVersion !== undefined && cand.catalogVersion !== writerVersion) {
    violations.push({
      code: 'SESSION_FORMAT_CATALOG_MISMATCH',
      dimension: 'databaseAndSessionFormat',
      severity: 'error',
      message: `Session format catalog currentVersion (${cand.catalogVersion}) does not match SESSION_FORMAT_VERSION (${writerVersion})`,
      details: { catalogVersion: cand.catalogVersion, writerVersion },
    })
  }

  const migrations = Array.isArray(cand.migrations) ? cand.migrations : []
  const computedMissingSteps = []
  for (let v = minVersion; v < writerVersion; v++) {
    const edge = migrations.find(m => m.from === v && m.to === v + 1)
    if (!edge || edge.packageExists === false) {
      computedMissingSteps.push(`${v}->${v + 1}`)
    }
  }
  const missingSteps = [...new Set([...(cand.missingSteps ?? []), ...computedMissingSteps])]
  if (missingSteps.length > 0) {
    violations.push({
      code: 'SESSION_FORMAT_MIGRATION_GAP',
      dimension: 'databaseAndSessionFormat',
      severity: 'error',
      message: `Adjacent session format migration chain (${minVersion}..${writerVersion}) is missing step(s): ${missingSteps.join(', ')}`,
      details: { minSupportedVersion: minVersion, writerVersion, missingSteps },
    })
  }

  if (Array.isArray(cand.codecVersions)) {
    const missingCodecs = []
    for (let v = minVersion; v <= writerVersion; v++) {
      if (!cand.codecVersions.includes(v)) missingCodecs.push(v)
    }
    const allMissingCodecs = [...new Set([...(cand.missingCodecs ?? []), ...missingCodecs])]
    if (allMissingCodecs.length > 0) {
      violations.push({
        code: 'SESSION_FORMAT_CODEC_MISSING',
        dimension: 'databaseAndSessionFormat',
        severity: 'error',
        message: `Session format catalog is missing codec(s) for version(s): ${allMissingCodecs.join(', ')}`,
        details: { minSupportedVersion: minVersion, writerVersion, missingCodecs: allMissingCodecs },
      })
    }
  }

  return violations
}

/**
 * Verify global tool ownership, Vora profile exports, and preset invariants.
 * @param {object} defaultConfigDiff
 * @param {object} presetsDiff
 * @returns {Array<{code:string, dimension:string, severity:'error', message:string, details:object}>}
 */
export function checkConfigAndPresetInvariants(defaultConfigDiff, presetsDiff) {
  const violations = []

  if (defaultConfigDiff?.disabledOwnershipMismatch) {
    violations.push({
      code: 'GLOBAL_TOOL_OWNERSHIP_MISMATCH',
      dimension: 'defaultConfig',
      severity: 'error',
      message: 'Global disabled tools in candidate web-app/cordis.patch.yml diverge from vora/independent/profile/cordis.patch.yml',
      details: {
        missingFromVoraProfile: defaultConfigDiff.disabledMissingFromVoraProfile ?? [],
        extraInVoraProfile: defaultConfigDiff.disabledExtraInVoraProfile ?? [],
      },
    })
  }

  for (const item of defaultConfigDiff?.voraProfileMissingExports ?? []) {
    violations.push({
      code: 'PROFILE_EXPORT_MISSING',
      dimension: 'defaultConfig',
      severity: 'error',
      message: `Vora profile references "${item.name}" (id: ${item.id}), which is unavailable in candidate: ${item.reason}`,
      details: item,
    })
  }

  for (const item of defaultConfigDiff?.duplicateBaseInserts ?? []) {
    violations.push({
      code: 'PROFILE_DUPLICATE_BASE_INSERT',
      dimension: 'defaultConfig',
      severity: 'error',
      message: `Vora profile inserts "${item.id}" (${item.name}), which is already defined in candidate base/cordis.yml`,
      details: item,
    })
  }

  for (const item of presetsDiff?.presetInvariantViolations ?? []) {
    violations.push({
      code: 'PRESET_INVARIANT_FAILED',
      dimension: 'presets',
      severity: 'error',
      message: item.reason,
      details: item,
    })
  }

  return violations
}

/**
 * Verify permission modes, approval policies, and approval/question contracts.
 * @param {object} permissionsDiff
 * @returns {Array<{code:string, dimension:string, severity:'error', message:string, details:object}>}
 */
export function checkPermissionsContract(permissionsDiff) {
  const violations = []
  if (!permissionsDiff?.candidate) return violations

  if ((permissionsDiff.missingSandboxModes ?? []).length > 0) {
    violations.push({
      code: 'PERMISSION_SANDBOX_MODE_MISSING',
      dimension: 'permissions',
      severity: 'error',
      message: `Required sandbox mode(s) missing in candidate: ${permissionsDiff.missingSandboxModes.join(', ')}`,
      details: { missingSandboxModes: permissionsDiff.missingSandboxModes },
    })
  }
  if ((permissionsDiff.missingApprovalPolicies ?? []).length > 0) {
    violations.push({
      code: 'PERMISSION_APPROVAL_POLICY_MISSING',
      dimension: 'permissions',
      severity: 'error',
      message: `Required approval policy/policies missing in candidate: ${permissionsDiff.missingApprovalPolicies.join(', ')}`,
      details: { missingApprovalPolicies: permissionsDiff.missingApprovalPolicies },
    })
  }
  const cand = permissionsDiff.candidate
  if (
    cand.hasApprovalRequestEvent === false ||
    cand.hasQuestionsRequestEvent === false ||
    (cand.missingApprovalDecisions?.length ?? 0) > 0 ||
    (cand.missingPermissionMethods?.length ?? 0) > 0
  ) {
    violations.push({
      code: 'PERMISSION_CONTRACT_BROKEN',
      dimension: 'permissions',
      severity: 'error',
      message: 'Approval, user-questions, or permissionPresets contract is incomplete in candidate',
      details: {
        hasApprovalRequestEvent: cand.hasApprovalRequestEvent,
        hasQuestionsRequestEvent: cand.hasQuestionsRequestEvent,
        missingApprovalDecisions: cand.missingApprovalDecisions ?? [],
        missingPermissionMethods: cand.missingPermissionMethods ?? [],
      },
    })
  }

  return violations
}

/**
 * Collect non-blocking advisory warnings for human review (e.g., new presets,
 * native module bumps, or stale modules.json entries needing profile refresh).
 */
function collectWarnings(contractDiff) {
  const warnings = []
  const d = contractDiff.dimensions ?? {}

  if ((d.presets?.addedPresets ?? []).length > 0) {
    warnings.push({
      code: 'NEW_UPSTREAM_PRESETS',
      dimension: 'presets',
      severity: 'warning',
      message: `Candidate added new upstream preset(s): ${d.presets.addedPresets.join(', ')}`,
      details: { addedPresets: d.presets.addedPresets },
    })
  }
  if ((d.presets?.newPresetPackagesNotInModules ?? []).length > 0 || (d.presets?.modulesMissingInCandidate ?? []).length > 0) {
    warnings.push({
      code: 'PROFILE_MODULES_SYNC_REQUIRED',
      dimension: 'presets',
      severity: 'warning',
      message: 'vora/independent/profile/modules.json requires update for candidate preset package renames/additions',
      details: {
        newPresetPackagesNotInModules: d.presets.newPresetPackagesNotInModules ?? [],
        modulesMissingInCandidate: d.presets.modulesMissingInCandidate ?? [],
      },
    })
  }
  if ((d.nativeModules?.changedModules ?? []).length > 0) {
    warnings.push({
      code: 'NATIVE_MODULES_CHANGED',
      dimension: 'nativeModules',
      severity: 'warning',
      message: `Native module version(s) changed: ${d.nativeModules.changedModules.join(', ')}`,
      details: {
        changedModules: d.nativeModules.changedModules,
        modules: d.nativeModules.modules,
      },
    })
  }
  return warnings
}

/**
 * Evaluate a 9-dimension contract diff against all M7 hard blocking rules.
 * @param {object} contractDiff Output from `diffContract()`
 */
export function evaluateCompatibility(contractDiff) {
  const d = contractDiff?.dimensions ?? {}
  const violations = [
    ...checkRequiredServices(d.hostServices),
    ...checkCriticalEvents(d.events),
    ...checkPluginCompatibility(d.plugins),
    ...checkAdjacentSessionMigrations(d.databaseAndSessionFormat),
    ...checkConfigAndPresetInvariants(d.defaultConfig, d.presets),
    ...checkPermissionsContract(d.permissions),
  ]
  const warnings = collectWarnings(contractDiff)

  return {
    schemaVersion: 1,
    evaluatedAt: new Date().toISOString(),
    base: contractDiff?.base ?? null,
    candidate: contractDiff?.candidate ?? null,
    passed: violations.length === 0,
    violations,
    warnings,
    summary: {
      violationCount: violations.length,
      warningCount: warnings.length,
      failedDimensions: [...new Set(violations.map(v => v.dimension))],
    },
  }
}

/**
 * Run the full compatibility gate from either an existing contract diff or git refs.
 * @param {object} options
 */
export function runCompatGate(options = {}) {
  const contractDiff = options.contractDiff ?? diffContract({
    base: options.base,
    candidate: options.candidate,
    baseRuntime: options.baseRuntime ?? null,
    candidateRuntime: options.candidateRuntime ?? null,
    repoRoot: options.repoRoot,
    voraRoot: options.voraRoot,
  })
  const evaluation = evaluateCompatibility(contractDiff)
  return { ...evaluation, contractDiff }
}

function formatGateSummary(result) {
  const header = `Compat Gate: ${result.passed ? 'PASS' : 'FAIL'} (${result.base?.ref ?? '?'} -> ${result.candidate?.ref ?? '?'})`
  const lines = [
    header,
    `Violations: ${result.violations.length} | Warnings: ${result.warnings.length}`,
  ]
  if (result.violations.length > 0) {
    lines.push('', 'Blocking Violations:')
    for (const v of result.violations) {
      lines.push(`  - [${v.code}] (${v.dimension}) ${v.message}`)
    }
  }
  if (result.warnings.length > 0) {
    lines.push('', 'Warnings:')
    for (const w of result.warnings) {
      lines.push(`  - [${w.code}] (${w.dimension}) ${w.message}`)
    }
  }
  return lines.join('\n')
}

function parseCliArgs(argv) {
  const args = {
    base: null,
    candidate: null,
    baseRuntime: null,
    candidateRuntime: null,
    diffFile: null,
    json: false,
    output: null,
  }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    if (flag === '--base') args.base = argv[++i]
    else if (flag === '--candidate') args.candidate = argv[++i]
    else if (flag === '--base-runtime') args.baseRuntime = resolve(argv[++i])
    else if (flag === '--candidate-runtime') args.candidateRuntime = resolve(argv[++i])
    else if (flag === '--diff') args.diffFile = resolve(argv[++i])
    else if (flag === '--json') args.json = true
    else if (flag === '--output') args.output = resolve(argv[++i])
    else throw new Error(`Unknown option: ${flag}`)
  }
  return args
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isMain) {
  const args = parseCliArgs(process.argv.slice(2))
  if (!args.diffFile && (!args.base || !args.candidate)) {
    console.error('Usage: node vora/independent/upgrade/compat-gate.mjs --base <ref> --candidate <ref> [--base-runtime <dir>] [--candidate-runtime <dir>] [--diff <file>] [--json] [--output <file>]')
    process.exit(2)
  }
  const contractDiff = args.diffFile ? JSON.parse(readFileSync(args.diffFile, 'utf8')) : undefined
  const result = runCompatGate({
    contractDiff,
    base: args.base,
    candidate: args.candidate,
    baseRuntime: args.baseRuntime,
    candidateRuntime: args.candidateRuntime,
  })
  const serialized = JSON.stringify(result, null, 2) + '\n'
  if (args.output) {
    mkdirSync(dirname(args.output), { recursive: true })
    writeFileSync(args.output, serialized, 'utf8')
  }
  if (args.json) {
    process.stdout.write(serialized)
  } else {
    console.log(formatGateSummary(result))
  }
  if (!result.passed) process.exit(1)
}
