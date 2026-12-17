/**
 * 9-dimension upstream contract diff between an approved baseline DSH commit
 * (or assembled runtime) and a candidate DSH commit (or assembled runtime).
 *
 * Dimensions:
 * 1. hostServices             — Required Host services and RPC methods used by Vora
 * 2. events                   — Critical SessionEventMap & Host events consumed by Vora
 * 3. defaultConfig            — Global disabled tools, config overrides, and profile alignment
 * 4. presets                  — Pinned presets (standard/ptc/minimal/cordis) & new/removed presets
 * 5. permissions              — Permission modes, sandbox/approval policies, approval/question contracts
 * 6. plugins                  — All 8 preinstalled @dsh-plugins/* compatibility & official UI exclusion
 * 7. databaseAndSessionFormat — SESSION_FORMAT_VERSION, adjacent migration chain (0..N), Vora SQLite schemas
 * 8. nativeModules            — Native dependency versions across baseline & candidate
 * 9. dependencyDigests        — pnpm-lock.yaml SHA-256, base bundle version, runtime.json SHA-256
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import yaml from 'js-yaml'
import semver from 'semver'

const DEFAULT_REPO_ROOT = resolve(import.meta.dirname, '../../..')
const DEFAULT_VORA_ROOT = resolve(import.meta.dirname, '../..')

const YAML_JS_SCHEMA = yaml.DEFAULT_SCHEMA.extend(
  new yaml.Type('tag:yaml.org,2002:js', { kind: 'scalar' }),
)

const TRANSPORT_CLIENT_PACKAGES = new Set([
  '@deepseek-ai/dsh-client-connection',
  '@deepseek-ai/dsh-client-file-upload',
])

const FORBIDDEN_FRONTEND_PACKAGES = new Set([
  'react',
  'react-dom',
  '@deepseek-ai/dsh-host-frontend-static',
  '@deepseek-ai/dsh-web-app',
  '@deepseek-ai/dsh-host-directory-picker-auto',
  '@deepseek-ai/dsh-cordis-client-runner',
])

const PINNED_PRESETS = ['standard', 'ptc', 'minimal', 'cordis']

const PREINSTALLED_PLUGINS = [
  '@dsh-plugins/dsh-hub',
  '@dsh-plugins/dsh-theme',
  '@dsh-plugins/dsh-assistant',
  '@dsh-plugins/dsh-call',
  '@dsh-plugins/dsh-vora',
  '@dsh-plugins/dsh-content',
  '@dsh-plugins/dsh-news',
  '@dsh-plugins/dsh-workbench',
]

const NATIVE_MODULES = [
  'node-pty',
  'koffi',
  'sharp',
  '@deepseek-ai/libreoffice-kit',
  '@deepseek-ai/node-addon-system',
  '@vscode/ripgrep',
]

/**
 * Well-known upstream source directories for each Host service Vora consumes.
 * Fallback discovery via git grep handles moved packages automatically.
 */
const SERVICE_SOURCE_HINTS = {
  agents: ['packages/core/agent/src'],
  agentPresets: ['packages/preset/agent-preset-registry/src'],
  agentDefaultModel: ['packages/core/agent-default-model/src'],
  attachments: ['packages/attachment/attachment/src'],
  llm: ['packages/llm/llm/src'],
  loader: ['vendor/loader/src'],
  tools: ['packages/core/tools/src'],
  sessionController: ['packages/api/session-controller/src'],
  commands: ['packages/interaction/commands/src'],
  sessionProjections: ['packages/session/session-projection/src'],
  workspaceChanges: ['packages/deliverables/workspace-changes/src'],
  permissionPresets: ['packages/interaction/permission-presets/src'],
  skills: ['packages/skill/skill/src'],
  settings: ['packages/settings/settings/src'],
  mcpManager: ['packages/mcp/mcp-manager/src'],
  pluginInventory: ['packages/host/plugin-inventory/src'],
  pluginManager: ['packages/boot/plugin-manager/src'],
  workspaceRegistry: ['packages/workspace/workspace/src'],
  schedule: ['packages/schedule/schedule/src'],
  sessionPersistence: ['packages/session/session-persistence/src'],
  subagents: ['packages/subagent/subagent/src'],
  workflowEngine: ['packages/workflow/workflow/src'],
  jobs: ['packages/jobs/jobs/src'],
  agentTeams: ['packages/team/agent-team/src'],
  goals: ['packages/goal/goal/src'],
  sessions: ['packages/core/session-store/src', 'packages/core/session/src'],
  web: ['packages/web/web/src'],
  connection: ['packages/client/connection/src'],
}

function sha256(content) {
  return createHash('sha256').update(content).digest('hex')
}

function normalizeText(text) {
  return text.replaceAll('\r\n', '\n')
}

function parseYaml(text) {
  return yaml.load(normalizeText(text), { schema: YAML_JS_SCHEMA })
}

function inside(root, target) {
  const rel = relative(root, target)
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep)
}

function runGit(repoRoot, args, { allowFailure = false } = {}) {
  try {
    return execFileSync('git', args, {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (error) {
    if (allowFailure) return null
    const stderr = error.stderr ? String(error.stderr).trim() : error.message
    throw new Error(`git ${args.join(' ')} failed: ${stderr}`)
  }
}

function resolveCommit(repoRoot, ref) {
  const out = runGit(repoRoot, ['rev-parse', '--verify', `${ref}^{commit}`])
  return out.trim()
}

function gitShow(repoRoot, ref, filePath) {
  return runGit(repoRoot, ['show', `${ref}:${filePath}`], { allowFailure: true })
}

/**
 * Batch-read multiple files from a git ref using a single `git cat-file --batch` process.
 * Returns a Map<string, string> of existing paths to UTF-8 text contents.
 */
function gitShowBatch(repoRoot, ref, filePaths) {
  const uniquePaths = [...new Set(filePaths)]
  const result = new Map()
  if (uniquePaths.length === 0) return result

  const input = uniquePaths.map(p => `${ref}:${p}`).join('\n') + '\n'
  const buf = execFileSync('git', ['cat-file', '--batch'], {
    cwd: repoRoot,
    input,
    maxBuffer: 128 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
  })

  let offset = 0
  for (const filePath of uniquePaths) {
    if (offset >= buf.length) break
    const nl = buf.indexOf(0x0a, offset)
    if (nl < 0) break
    const header = buf.subarray(offset, nl).toString('utf8')
    offset = nl + 1
    if (header.endsWith(' missing')) continue
    const parts = header.split(' ')
    const size = Number(parts[2])
    if (!Number.isFinite(size) || size < 0) continue
    result.set(filePath, buf.subarray(offset, offset + size).toString('utf8'))
    offset += size + 1 // trailing LF after object payload
  }
  return result
}

function gitListTree(repoRoot, ref, dirPath = '') {
  const args = ['ls-tree', '-r', '--name-only', ref]
  if (dirPath) args.push(dirPath)
  const out = runGit(repoRoot, args, { allowFailure: true })
  if (!out) return []
  return out.split(/\r?\n/u).filter(Boolean)
}

function uniqueSorted(values) {
  return [...new Set(values)].sort()
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
}

function listJsFiles(dir) {
  const out = []
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'tests' || entry.name === 'dist') continue
      out.push(...listJsFiles(full))
    } else if (entry.isFile() && /\.(?:[cm]?js)$/u.test(entry.name) && !/(?:\.test|smoke)\.[cm]?js$/u.test(entry.name)) {
      out.push(full)
    }
  }
  return out
}

/**
 * Extract real Host service, method, event, profile, plugin, and SQLite schema
 * requirements directly from the Vora source tree.
 * @param {{ voraRoot?: string }} [options]
 */
export function extractVoraDependencies({ voraRoot = DEFAULT_VORA_ROOT } = {}) {
  const partnerEnginePath = join(voraRoot, 'packages/dsh-assistant/dsh/partner-engine.js')
  const sessionEventsPath = join(voraRoot, 'packages/dsh-assistant/dsh/session-events.js')
  const runtimeAdapterPath = join(voraRoot, 'packages/runtime-adapter/index.mjs')
  const hostAppDir = join(voraRoot, 'apps/host')
  const voraProfilePatchPath = join(voraRoot, 'independent/profile/cordis.patch.yml')
  const voraModulesPath = join(voraRoot, 'independent/profile/modules.json')

  const partnerEngineSrc = normalizeText(readFileSync(partnerEnginePath, 'utf8'))
  const sessionEventsSrc = normalizeText(readFileSync(sessionEventsPath, 'utf8'))
  const runtimeAdapterSrc = normalizeText(readFileSync(runtimeAdapterPath, 'utf8'))

  // 1. Required Host services and methods
  const services = new Map()
  const addService = (service, methods, source) => {
    if (!services.has(service)) services.set(service, { methods: new Set(), sources: new Set() })
    const entry = services.get(service)
    for (const m of methods) entry.methods.add(m)
    entry.sources.add(source)
  }

  // Parse DSH_ENGINE_INTERFACES from partner-engine.js
  const ifaceBlock = /DSH_ENGINE_INTERFACES\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\)/u.exec(partnerEngineSrc)
  if (ifaceBlock) {
    for (const match of ifaceBlock[1].matchAll(/(\w+)\s*:\s*\[([^\]]*)\]/gu)) {
      const serviceName = match[1]
      const methods = [...match[2].matchAll(/['"]([^'"]+)['"]/gu)].map(m => m[1])
      addService(serviceName, methods, 'vora/packages/dsh-assistant/dsh/partner-engine.js')
    }
  }
  // Additional direct service calls in partner-engine.js
  if (partnerEngineSrc.includes("get('permissionPresets')")) {
    addService('permissionPresets', ['names', 'resolve', 'set'], 'vora/packages/dsh-assistant/dsh/partner-engine.js')
  }
  if (partnerEngineSrc.includes("get('skills')")) {
    addService('skills', ['registerProvider', 'list'], 'vora/packages/dsh-assistant/dsh/partner-engine.js')
  }

  // Extract workspaceChanges from runtime-adapter/index.mjs
  if (runtimeAdapterSrc.includes("get('workspaceChanges')")) {
    const methods = []
    if (runtimeAdapterSrc.includes('service.summary(')) methods.push('summary')
    if (runtimeAdapterSrc.includes('service.diff(')) methods.push('diff')
    addService('workspaceChanges', methods, 'vora/packages/runtime-adapter/index.mjs')
  }

  // Extract Host app service & event references from vora/apps/host/**
  const hostEvents = new Set()
  const sessionEvents = new Set()
  const hostFiles = listJsFiles(hostAppDir)
  for (const file of hostFiles) {
    const rel = relative(dirname(voraRoot), file).replaceAll('\\', '/')
    const src = normalizeText(readFileSync(file, 'utf8'))

    for (const match of src.matchAll(/\bctx\.on\(\s*['"]([^'"]+)['"]/gu)) {
      hostEvents.add(match[1])
    }
    // Direct ctx.<service>.<method>(...)
    for (const match of src.matchAll(/\bctx\.(agents|agentPresets|agentDefaultModel|attachments|llm|loader|tools|sessionController|commands|sessionProjections|workspaceChanges|permissionPresets|settings|mcpManager|pluginInventory|pluginManager|workspaceRegistry|schedule|sessionPersistence|subagents|workflowEngine|jobs|agentTeams|goals|sessions|skills|web|connection)\.(\w+)\s*\(/gu)) {
      addService(match[1], [match[2]], rel)
    }
    // ctx.get('<service>').<method>(...)
    for (const match of src.matchAll(/\bctx\.get\(\s*['"](\w+)['"]\s*\)(?:\?\.|\.)(\w+)\s*\(/gu)) {
      if (Object.hasOwn(SERVICE_SOURCE_HINTS, match[1])) {
        addService(match[1], [match[2]], rel)
      }
    }
    // const x = ctx.get('<service>')
    for (const match of src.matchAll(/\bctx\.get\(\s*['"](\w+)['"]\s*\)/gu)) {
      if (Object.hasOwn(SERVICE_SOURCE_HINTS, match[1])) {
        addService(match[1], [], rel)
      }
    }
  }

  // Extract critical events from partner-engine.js, session-events.js, runtime-adapter/index.mjs
  for (const match of partnerEngineSrc.matchAll(/\b(?:ctx|agentCtx)\.on\(\s*['"]([^'"]+)['"]/gu)) {
    hostEvents.add(match[1])
  }
  for (const src of [sessionEventsSrc, partnerEngineSrc, runtimeAdapterSrc]) {
    for (const match of src.matchAll(/(?:case|event\.type\s*===)\s*['"]([a-z0-9-]+\/[a-z0-9/-]+)['"]/gu)) {
      sessionEvents.add(match[1])
    }
  }

  // Extract Vora profile config and modules
  const voraProfilePatchText = normalizeText(readFileSync(voraProfilePatchPath, 'utf8'))
  const voraProfilePatch = parseYaml(voraProfilePatchText)
  const voraModules = JSON.parse(readFileSync(voraModulesPath, 'utf8'))

  // Extract Vora SQLite schema versions
  const voraSchemas = extractVoraSqliteSchemas(voraRoot)

  return {
    services: Object.fromEntries(
      [...services.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, info]) => [
          name,
          { methods: uniqueSorted([...info.methods]), sources: uniqueSorted([...info.sources]) },
        ]),
    ),
    sessionEvents: uniqueSorted([...sessionEvents]),
    hostEvents: uniqueSorted([...hostEvents]),
    voraProfilePatch,
    voraModules,
    voraSchemas,
  }
}

function extractVoraSqliteSchemas(voraRoot) {
  const schemas = {}
  const readVersion = (relPath, regex) => {
    const full = join(voraRoot, relPath)
    if (!existsSync(full)) return null
    const text = normalizeText(readFileSync(full, 'utf8'))
    const match = regex.exec(text)
    return match ? Number(match[1]) : null
  }

  schemas.assistant = {
    file: 'vora/packages/dsh-assistant/core/partners/schema.js',
    schemaVersion: readVersion('packages/dsh-assistant/core/partners/schema.js', /export\s+const\s+SCHEMA_VERSION\s*=\s*(\d+)/u),
  }
  schemas.workbench = {
    file: 'vora/packages/dsh-workbench/dsh/model/schema.js',
    schemaVersion: readVersion('packages/dsh-workbench/dsh/model/schema.js', /export\s+const\s+SCHEMA_VERSION\s*=\s*(\d+)/u),
  }
  // News computes SCHEMA_VERSION from MIGRATIONS.at(-1)[0]
  const newsStorePath = join(voraRoot, 'packages/dsh-news/dsh/store.js')
  let newsVersion = null
  if (existsSync(newsStorePath)) {
    const newsText = normalizeText(readFileSync(newsStorePath, 'utf8'))
    const migrationNums = [...newsText.matchAll(/^\s*\[(\d+)\s*,/gmu)].map(m => Number(m[1]))
    newsVersion = migrationNums.length ? Math.max(...migrationNums) : null
  }
  schemas.news = {
    file: 'vora/packages/dsh-news/dsh/store.js',
    schemaVersion: newsVersion,
  }
  schemas.content = {
    file: 'vora/packages/dsh-content/dsh/social-session-state.js',
    sessionStateVersion: readVersion('packages/dsh-content/dsh/social-session-state.js', /version\s*:\s*(\d+)/u),
    serviceVersion: readVersion('packages/dsh-content/dsh/index.js', /service\.version\s*!==\s*(\d+)/u),
  }
  return schemas
}

function inspectHostServicesAtRef(repoRoot, ref, requiredServices) {
  const serviceFiles = new Map()
  const allFiles = []

  for (const serviceName of Object.keys(requiredServices)) {
    const hintDirs = SERVICE_SOURCE_HINTS[serviceName] ?? []
    let tsFiles = []
    for (const dir of hintDirs) {
      tsFiles.push(...gitListTree(repoRoot, ref, dir).filter(f => f.endsWith('.ts') && !f.endsWith('.spec.ts')))
    }

    // Fallback: locate service registration via git grep if hint dirs yielded nothing
    if (tsFiles.length === 0) {
      const grepOut = runGit(
        repoRoot,
        ['grep', '-l', `super(ctx, '${serviceName}'`, ref, '--', 'packages/', 'vendor/'],
        { allowFailure: true },
      )
      if (grepOut) {
        const dirs = uniqueSorted(
          grepOut
            .split(/\r?\n/u)
            .filter(Boolean)
            .map(line => line.replace(`${ref}:`, ''))
            .filter(p => !p.includes('/client/') && !p.includes('/tests/'))
            .map(p => dirname(p)),
        )
        for (const dir of dirs) {
          tsFiles.push(...gitListTree(repoRoot, ref, dir).filter(f => f.endsWith('.ts') && !f.endsWith('.spec.ts')))
        }
      }
    }

    serviceFiles.set(serviceName, tsFiles)
    allFiles.push(...tsFiles)
  }

  const fileContents = gitShowBatch(repoRoot, ref, allFiles)
  const results = {}

  for (const [serviceName, spec] of Object.entries(requiredServices)) {
    const tsFiles = serviceFiles.get(serviceName) ?? []
    let combinedSource = ''
    let registered = false
    const superPattern = new RegExp(`super\\(ctx,\\s*['"]${escapeRegex(serviceName)}['"]`, 'u')
    const contextPropPattern = new RegExp(`\\b${escapeRegex(serviceName)}\\s*:\\s*\\w+`, 'u')
    const classLoaderPattern = serviceName === 'loader' ? /\bclass\s+Loader\b/u : null

    for (const file of tsFiles) {
      const content = fileContents.get(file)
      if (!content) continue
      combinedSource += '\n' + content
      if (
        superPattern.test(content) ||
        (content.includes("declare module '@deepseek-ai/cordis'") && contextPropPattern.test(content)) ||
        (classLoaderPattern && classLoaderPattern.test(content))
      ) {
        registered = true
      }
    }

    const foundMethods = []
    const missingMethods = []
    for (const methodSpec of spec.methods) {
      const alternatives = methodSpec.split('|')
      const matched = alternatives.find(alt => hasMemberDeclaration(combinedSource, alt))
      if (matched) {
        foundMethods.push(methodSpec)
      } else {
        missingMethods.push(methodSpec)
      }
    }

    results[serviceName] = {
      present: registered && tsFiles.length > 0,
      files: tsFiles.slice(0, 6),
      foundMethods,
      missingMethods,
      sources: spec.sources,
    }
  }
  return results
}

function hasMemberDeclaration(source, memberName) {
  if (!source) return false
  const esc = escapeRegex(memberName)
  // Matches class method, async method, getter, arrow property, interface method, or readonly property
  const patterns = [
    new RegExp(`(?:^|[\\s;{}])(?:public\\s+|readonly\\s+|async\\s+|get\\s+|static\\s+)*${esc}\\s*(?:<[^>]*>)?\\s*\\(`, 'mu'),
    new RegExp(`(?:^|[\\s;{}])(?:public\\s+|readonly\\s+)*${esc}\\s*(?:\\?\\s*)?:`, 'mu'),
    new RegExp(`\\b${esc}\\s*=\\s*(?:async\\s*)?\\(`, 'mu'),
  ]
  return patterns.some(re => re.test(source))
}

function inspectEventsAtRef(repoRoot, ref, requiredSessionEvents, requiredHostEvents) {
  const knownText = gitShow(repoRoot, ref, 'packages/core/session/src/known-event-types.ts') ?? ''
  const sessionEventTypes = []
  const setMatch = /KNOWN_SESSION_EVENT_TYPES[\s\S]*?new Set\(\[([\s\S]*?)\]\)/u.exec(knownText)
  if (setMatch) {
    for (const m of setMatch[1].matchAll(/['"]([^'"]+)['"]/gu)) {
      sessionEventTypes.push(m[1])
    }
  }
  const knownSet = new Set(sessionEventTypes)

  // Check SessionEventMap & surfaceOp compatibility in packages/core/session/src/
  const sessionTypesText = (gitShow(repoRoot, ref, 'packages/core/session/src/types.ts') ?? '') +
    '\n' + (gitShow(repoRoot, ref, 'packages/core/session/src/surface.ts') ?? '')
  const hasSurfaceOp = /\bsurfaceOp\b/u.test(sessionTypesText)

  const missingSessionEvents = requiredSessionEvents.filter(ev => !knownSet.has(ev))

  // Check Host / Cordis events via git grep on packages/
  const hostEventStatus = {}
  const missingHostEvents = []
  for (const eventName of requiredHostEvents) {
    const grepOut = runGit(
      repoRoot,
      ['grep', '-l', `'${eventName}'`, ref, '--', 'packages/'],
      { allowFailure: true },
    )
    const files = grepOut
      ? grepOut
          .split(/\r?\n/u)
          .filter(Boolean)
          .map(line => line.replace(`${ref}:`, ''))
          .filter(p => !p.includes('/tests/') && !p.includes('.spec.') && !p.includes('/client/'))
      : []
    const present = files.length > 0
    hostEventStatus[eventName] = { present, files: files.slice(0, 5) }
    if (!present) missingHostEvents.push(eventName)
  }

  return {
    knownSessionEventTypes: uniqueSorted(sessionEventTypes),
    hasSurfaceOp,
    missingSessionEvents,
    hostEventStatus,
    missingHostEvents,
  }
}

function extractPatchSummary(rows) {
  const disabledTools = []
  const globalPlugins = []
  const topLevelOverrides = []

  for (const row of rows ?? []) {
    if (!row || typeof row !== 'object') continue
    if (Array.isArray(row.insert)) {
      for (const item of row.insert) {
        if (!item || typeof item !== 'object') continue
        const pkg = typeof item.name === 'string' ? item.name.split('/').slice(0, 2).join('/') : null
        const isOfficialUi =
          pkg !== null &&
          (FORBIDDEN_FRONTEND_PACKAGES.has(pkg) ||
            (pkg.startsWith('@deepseek-ai/dsh-client-') && !TRANSPORT_CLIENT_PACKAGES.has(pkg)))
        globalPlugins.push({
          id: item.id,
          name: item.name,
          packageName: pkg,
          disabled: item.disabled === true,
          isOfficialUi,
        })
      }
    } else if (row.disabled === true && typeof row.id === 'string') {
      disabledTools.push(row.id)
    } else if (typeof row.id === 'string') {
      topLevelOverrides.push({
        id: row.id,
        disabled: row.disabled,
        hasConfig: row.config !== undefined,
      })
    }
  }

  return {
    disabledTools: uniqueSorted(disabledTools),
    globalPlugins,
    nonUiGlobalPlugins: globalPlugins.filter(p => !p.isOfficialUi),
    topLevelOverrides,
  }
}

function collectPackageNamesFromPatch(value, names = new Set()) {
  if (!value || typeof value !== 'object') return names
  if (typeof value.name === 'string' && value.name !== 'cordis:group') {
    if (/^@deepseek-ai\/dsh-[\w-]+(?:\/[\w-]+)*$/u.test(value.name)) {
      names.add(value.name.split('/').slice(0, 2).join('/'))
    }
  }
  for (const child of Object.values(value)) {
    collectPackageNamesFromPatch(child, names)
  }
  return names
}

function inspectPackageExportsAtRef(repoRoot, ref) {
  // Build map of @deepseek-ai/* package name -> { dir, version, exports } in one batch read
  const pkgFiles = gitListTree(repoRoot, ref, 'packages').filter(f => f.endsWith('/package.json') && f.split('/').length === 4)
  const blobs = gitShowBatch(repoRoot, ref, pkgFiles)
  const map = new Map()
  for (const [file, raw] of blobs) {
    try {
      const pkg = JSON.parse(raw)
      if (pkg.name) {
        map.set(pkg.name, {
          dir: dirname(file),
          version: pkg.version,
          exports: pkg.exports ?? null,
        })
      }
    } catch {
      // Ignore malformed fixture manifests
    }
  }
  return map
}

function hasSubpathExport(pkgInfo, fullSpec) {
  if (!pkgInfo) return false
  const parts = fullSpec.split('/')
  if (parts.length <= 2) return true
  const subpath = './' + parts.slice(2).join('/')
  if (!pkgInfo.exports || typeof pkgInfo.exports !== 'object') return false
  return Object.hasOwn(pkgInfo.exports, subpath)
}

function inspectPresetsAtRef(repoRoot, ref) {
  const presetFiles = gitListTree(repoRoot, ref, 'packages/bundle/web-app/presets')
    .filter(f => f.endsWith('.patch.yml'))
    .sort()
  const presets = {}
  for (const file of presetFiles) {
    const id = file.split('/').pop().replace(/\.patch\.yml$/u, '')
    const raw = gitShow(repoRoot, ref, file)
    if (!raw) continue
    const rows = parseYaml(raw)
    const entry = rows?.[0]?.insert?.[0]
    const plugins = []
    const seenIds = new Set()
    const duplicateIds = []
    const disallowedClientPlugins = []

    const walk = items => {
      for (const item of items ?? []) {
        if (!item || typeof item !== 'object') continue
        if (item.id) {
          if (seenIds.has(item.id)) duplicateIds.push(item.id)
          seenIds.add(item.id)
        }
        if (typeof item.name === 'string' && item.name !== 'cordis:group') {
          const pkgName = item.name.split('/').slice(0, 2).join('/')
          if (pkgName.startsWith('@deepseek-ai/dsh-client-') && !TRANSPORT_CLIENT_PACKAGES.has(pkgName)) {
            disallowedClientPlugins.push(pkgName)
          }
          plugins.push({
            id: item.id,
            name: item.name,
            packageName: pkgName,
            disabled: item.disabled ?? false,
            config: item.config ?? null,
          })
        }
        if (item.group && Array.isArray(item.config)) walk(item.config)
      }
    }
    walk(entry?.config?.plugins)

    const validEnvelope =
      Array.isArray(rows) &&
      rows.length === 1 &&
      Array.isArray(rows[0]?.insert) &&
      rows[0].insert.length === 1 &&
      entry?.name === '@deepseek-ai/dsh-agent-preset' &&
      entry?.config?.id === id

    presets[id] = {
      id,
      file,
      order: entry?.config?.order ?? null,
      validEnvelope,
      duplicateIds,
      disallowedClientPlugins,
      plugins,
      packages: uniqueSorted([...collectPackageNamesFromPatch(rows)]),
    }
  }
  return presets
}

function inspectPermissionsAtRef(repoRoot, ref) {
  const blobs = gitShowBatch(repoRoot, ref, [
    'packages/interaction/permission-presets/src/index.ts',
    'packages/interaction/permission-presets/src/types.ts',
    'packages/interaction/user-approval/src/index.ts',
    'packages/interaction/user-approval/src/types.ts',
    'packages/interaction/user-questions/src/index.ts',
    'packages/interaction/user-questions/src/types.ts',
    'packages/sandbox/sandbox-policy/src/index.ts',
    'packages/sandbox/sandbox-policy/src/session-mode.ts',
    'packages/sandbox/sandbox/src/types.ts',
  ])
  const permIndex = blobs.get('packages/interaction/permission-presets/src/index.ts') ?? ''
  const permTypes = blobs.get('packages/interaction/permission-presets/src/types.ts') ?? ''
  const approvalIndex = blobs.get('packages/interaction/user-approval/src/index.ts') ?? ''
  const approvalTypes = blobs.get('packages/interaction/user-approval/src/types.ts') ?? ''
  const questionsIndex = blobs.get('packages/interaction/user-questions/src/index.ts') ?? ''
  const questionsTypes = blobs.get('packages/interaction/user-questions/src/types.ts') ?? ''
  const sandboxPolicy = blobs.get('packages/sandbox/sandbox-policy/src/index.ts') ?? ''
  const sandboxSessionMode = blobs.get('packages/sandbox/sandbox-policy/src/session-mode.ts') ?? ''
  const sandboxTypes = blobs.get('packages/sandbox/sandbox/src/types.ts') ?? ''

  const extractStringArray = (text, constName) => {
    const match = new RegExp(`${constName}[^=]*=\\s*\\[([\\s\\S]*?)\\]`, 'u').exec(text)
    if (!match) return []
    return uniqueSorted([...match[1].matchAll(/['"]([^'"]+)['"]/gu)].map(m => m[1]))
  }

  const sandboxModes = uniqueSorted([
    ...extractStringArray(sandboxPolicy, 'SANDBOX_MODES'),
    ...extractStringArray(sandboxSessionMode, 'SANDBOX_MODES'),
    ...extractStringArray(sandboxTypes, 'SANDBOX_MODES'),
  ])
  const approvalPolicies = uniqueSorted([
    ...extractStringArray(approvalIndex, 'APPROVAL_POLICIES'),
    ...extractStringArray(approvalTypes, 'APPROVAL_POLICIES'),
  ])

  const approvalSource = approvalIndex + '\n' + approvalTypes
  const questionsSource = questionsIndex + '\n' + questionsTypes
  const permSource = permIndex + '\n' + permTypes

  const requiredApprovalDecisions = ['allowed-once', 'rejected', 'cancelled']
  const missingApprovalDecisions = requiredApprovalDecisions.filter(d => !approvalSource.includes(`'${d}'`) && !approvalSource.includes(`"${d}"`))

  const requiredPermissionMethods = ['names', 'resolve', 'set', 'catalog']
  const missingPermissionMethods = requiredPermissionMethods.filter(m => !hasMemberDeclaration(permSource, m))

  const hasApprovalRequestEvent = approvalSource.includes("'approval/request'") || approvalSource.includes('"approval/request"')
  const hasQuestionsRequestEvent = questionsSource.includes("'user-questions/request'") || questionsSource.includes('"user-questions/request"')

  return {
    sandboxModes,
    approvalPolicies,
    hasAutoPreset: permSource.includes('registerAuto') || permSource.includes("'auto'"),
    hasApprovalRequestEvent,
    hasQuestionsRequestEvent,
    missingApprovalDecisions,
    missingPermissionMethods,
  }
}

function inspectPlugins(voraRoot, candidateVersion, candidateRuntime) {
  const plugins = []
  for (const pkgName of PREINSTALLED_PLUGINS) {
    const dirName = pkgName.replace(/^@dsh-plugins\//u, '')
    const dir = join(voraRoot, 'packages', dirName)
    const manifestPath = join(dir, 'package.json')
    if (!existsSync(manifestPath)) {
      plugins.push({
        name: pkgName,
        present: false,
        compatible: false,
        issues: [`Missing plugin manifest at ${manifestPath}`],
      })
      continue
    }

    const pkg = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const issues = []
    const engineRange = pkg.engines?.dsh ?? null
    const engineSatisfied = engineRange
      ? semver.satisfies(candidateVersion, engineRange, { includePrerelease: true })
      : true
    if (!engineSatisfied) {
      issues.push(`engines.dsh "${engineRange}" does not satisfy candidate ${candidateVersion}`)
    }

    // Entry point check
    const entryField = pkg.exports?.['.']
    const main = typeof entryField === 'string' ? entryField : entryField?.default ?? pkg.main
    const entryPath = main ? join(dir, main) : null
    const entryExists = Boolean(entryPath && inside(dir, entryPath) && existsSync(entryPath) && statSync(entryPath).isFile())
    if (!entryExists) {
      issues.push(`Missing plugin entry point: ${main ?? '(none)'}`)
    }

    // Bundle patch check
    const rawPatches = pkg.dsh?.bundle?.patch
    const patchList = Array.isArray(rawPatches) ? rawPatches : rawPatches ? [rawPatches] : []
    const missingPatches = []
    let officialUiLeaked = false

    for (const relPatch of patchList) {
      const fullPatch = join(dir, relPatch)
      if (!inside(dir, fullPatch) || !existsSync(fullPatch) || !statSync(fullPatch).isFile()) {
        missingPatches.push(relPatch)
      } else {
        const patchText = readFileSync(fullPatch, 'utf8')
        if (/@deepseek-ai\/dsh-(?:client-(?!connection\b|file-upload\b)|host-frontend-static|web-app)/u.test(patchText)) {
          officialUiLeaked = true
          issues.push(`Official UI reference leaked in bundle patch ${relPatch}`)
        }
      }
    }
    if (patchList.length === 0) {
      issues.push('Missing dsh.bundle.patch declaration')
    }
    if (missingPatches.length > 0) {
      issues.push(`Missing bundle patch file(s): ${missingPatches.join(', ')}`)
    }

    // Check candidate runtime profile if supplied (independent runtime must strip dsh.client and react peers)
    if (candidateRuntime) {
      const runtimePkgPath = join(candidateRuntime, 'profile/node_modules', pkgName, 'package.json')
      if (existsSync(runtimePkgPath)) {
        const runtimePkg = JSON.parse(readFileSync(runtimePkgPath, 'utf8'))
        if (runtimePkg.dsh?.client || runtimePkg.exports?.['./client']) {
          officialUiLeaked = true
          issues.push('Runtime plugin manifest retains dsh.client or ./client registration')
        }
        for (const field of ['dependencies', 'peerDependencies']) {
          for (const dep of Object.keys(runtimePkg[field] ?? {})) {
            if (FORBIDDEN_FRONTEND_PACKAGES.has(dep) || (dep.startsWith('@deepseek-ai/dsh-client-') && !TRANSPORT_CLIENT_PACKAGES.has(dep))) {
              officialUiLeaked = true
              issues.push(`Runtime plugin retains official UI dependency ${dep} in ${field}`)
            }
          }
        }
      }
    }

    // Check source package dependencies for official DSH UI leaks.
    // Note: legacy dual-face source manifests may declare react/react-dom as peerDependencies
    // (stripped by independent/plugins/build.mjs), so only DSH official UI packages are forbidden
    // in source peerDependencies, while all forbidden frontend packages are rejected in dependencies.
    for (const dep of Object.keys(pkg.dependencies ?? {})) {
      if (FORBIDDEN_FRONTEND_PACKAGES.has(dep) || (dep.startsWith('@deepseek-ai/dsh-client-') && !TRANSPORT_CLIENT_PACKAGES.has(dep))) {
        officialUiLeaked = true
        issues.push(`Official UI dependency ${dep} in dependencies`)
      }
    }
    for (const dep of Object.keys(pkg.peerDependencies ?? {})) {
      if (dep.startsWith('@deepseek-ai/dsh-') && (FORBIDDEN_FRONTEND_PACKAGES.has(dep) || (dep.startsWith('@deepseek-ai/dsh-client-') && !TRANSPORT_CLIENT_PACKAGES.has(dep)))) {
        officialUiLeaked = true
        issues.push(`Official DSH UI dependency ${dep} in peerDependencies`)
      }
    }

    plugins.push({
      name: pkgName,
      version: pkg.version,
      present: true,
      enginesDsh: engineRange,
      engineSatisfied,
      entryExists,
      patches: patchList,
      missingPatches,
      officialUiLeaked,
      compatible: issues.length === 0,
      issues,
    })
  }
  return plugins
}

function inspectDatabaseAndSessionFormatAtRef(repoRoot, ref) {
  const typesText = gitShow(repoRoot, ref, 'packages/core/session/src/types.ts') ?? ''
  const versionMatch = /export\s+const\s+SESSION_FORMAT_VERSION\s*=\s*(\d+)/u.exec(typesText)
  const writerVersion = versionMatch ? Number(versionMatch[1]) : null

  const statusMd = gitShow(repoRoot, ref, 'docs/session-format-status.md') ?? ''
  const finalizedMatch = /latestFinalizedVersion:\s*(\d+)/u.exec(statusMd)
  const releasedMatch = /latestReleasedVersion:\s*(\d+)/u.exec(statusMd)
  const evidenceMatch = /evidenceTag:\s*(\S+)/u.exec(statusMd)

  // Parse adjacent migration catalog in packages/session/session-format-catalog/src/generated.ts
  const catalogText = gitShow(repoRoot, ref, 'packages/session/session-format-catalog/src/generated.ts') ?? ''
  const catalogVersionMatch = /currentVersion:\s*(\d+)/u.exec(catalogText)
  const catalogVersion = catalogVersionMatch ? Number(catalogVersionMatch[1]) : null

  const codecsBlock = /codecs:\s*\[([\s\S]*?)\]/u.exec(catalogText)
  const codecVersions = codecsBlock
    ? uniqueSorted([...codecsBlock[1].matchAll(/releasedV(\d+)SessionFormatCodec/gu)].map(m => Number(m[1]))).sort((a, b) => a - b)
    : []

  const migrationsBlock = /migrations:\s*\[([\s\S]*?)\]/u.exec(catalogText)
  const migrations = []
  if (migrationsBlock) {
    for (const match of migrationsBlock[1].matchAll(/sessionFormatV(\d+)ToV(\d+)/gu)) {
      const from = Number(match[1])
      const to = Number(match[2])
      const pkgDir = `packages/session/session-format-v${from}-to-v${to}`
      const pkgExists = Boolean(gitShow(repoRoot, ref, `${pkgDir}/package.json`))
      migrations.push({
        from,
        to,
        symbol: match[0],
        packageDir: pkgDir,
        packageExists: pkgExists,
      })
    }
  }

  // Verify completeness from minSupportedVersion (0) through writerVersion
  const minSupportedVersion = 0
  const missingSteps = []
  const missingCodecs = []
  if (writerVersion !== null) {
    for (let v = minSupportedVersion; v <= writerVersion; v++) {
      if (!codecVersions.includes(v)) missingCodecs.push(v)
    }
    for (let v = minSupportedVersion; v < writerVersion; v++) {
      const edge = migrations.find(m => m.from === v && m.to === v + 1)
      if (!edge || !edge.packageExists) {
        missingSteps.push(`${v}->${v + 1}`)
      }
    }
  }

  // Check SQLite session persistence schema version if present
  const sqliteFiles = gitListTree(repoRoot, ref, 'packages/session/session-persistence-sqlite/src')
  let sessionSqliteSchemaVersion = null
  for (const file of sqliteFiles) {
    const text = gitShow(repoRoot, ref, file) ?? ''
    const m = /SCHEMA_VERSION\s*=\s*(\d+)/u.exec(text)
    if (m) {
      sessionSqliteSchemaVersion = Number(m[1])
      break
    }
  }

  return {
    writerVersion,
    minSupportedVersion,
    catalogVersion,
    latestFinalizedVersion: finalizedMatch ? Number(finalizedMatch[1]) : null,
    latestReleasedVersion: releasedMatch ? Number(releasedMatch[1]) : null,
    evidenceTag: evidenceMatch ? evidenceMatch[1] : null,
    codecVersions,
    migrations,
    missingSteps,
    missingCodecs,
    sessionSqliteSchemaVersion,
  }
}

function inspectNativeModulesAtRef(repoRoot, ref, pnpmLockText) {
  const result = {}
  const lines = normalizeText(pnpmLockText).split('\n')

  for (const mod of NATIVE_MODULES) {
    const versions = new Set()
    const esc = escapeRegex(mod)
    // Match pnpm-lock.yaml packages section entries: "  'pkg@1.2.3':" or "  pkg@1.2.3:"
    const pkgKeyRe = new RegExp(`^  ['"]?${esc}@([^'"(:\\s]+)`, 'u')
    for (const line of lines) {
      const m = pkgKeyRe.exec(line)
      if (m) versions.add(m[1])
    }

    // Workspace-owned native addon (e.g. @deepseek-ai/node-addon-system)
    if (mod === '@deepseek-ai/node-addon-system') {
      const nativePkgRaw = gitShow(repoRoot, ref, 'native/system/package.json')
      if (nativePkgRaw) {
        try {
          const nativePkg = JSON.parse(nativePkgRaw)
          if (nativePkg.version) versions.add(nativePkg.version)
        } catch {
          // Ignore
        }
      }
    }

    result[mod] = uniqueSorted([...versions])
  }
  return result
}

function readRuntimeDigest(runtimeDir) {
  if (!runtimeDir) return null
  const runtimeJsonPath = join(runtimeDir, 'runtime.json')
  if (!existsSync(runtimeJsonPath)) return { path: runtimeJsonPath, exists: false, sha256: null, metadata: null }
  const raw = readFileSync(runtimeJsonPath, 'utf8')
  let metadata = null
  try {
    metadata = JSON.parse(raw)
  } catch {
    metadata = null
  }
  return {
    path: runtimeJsonPath,
    exists: true,
    sha256: sha256(raw),
    metadata,
  }
}

/**
 * Inspect all contract facts for a single git ref (and optional assembled runtime).
 */
export function inspectRefContract(ref, { repoRoot = DEFAULT_REPO_ROOT, voraRoot = DEFAULT_VORA_ROOT, runtimeDir = null, voraDeps = null } = {}) {
  const deps = voraDeps ?? extractVoraDependencies({ voraRoot })
  const commit = resolveCommit(repoRoot, ref)
  const basePkgRaw = gitShow(repoRoot, commit, 'packages/bundle/base/package.json')
  if (!basePkgRaw) throw new Error(`Missing packages/bundle/base/package.json at ${ref}`)
  const baseBundleVersion = JSON.parse(basePkgRaw).version

  const pnpmLockRaw = gitShow(repoRoot, commit, 'pnpm-lock.yaml') ?? ''
  const pnpmLockSha256 = pnpmLockRaw ? sha256(pnpmLockRaw) : null

  const webAppPatchRaw = gitShow(repoRoot, commit, 'packages/bundle/web-app/cordis.patch.yml') ?? ''
  const webAppPatch = extractPatchSummary(parseYaml(webAppPatchRaw))

  const hostServices = inspectHostServicesAtRef(repoRoot, commit, deps.services)
  const events = inspectEventsAtRef(repoRoot, commit, deps.sessionEvents, deps.hostEvents)
  const presets = inspectPresetsAtRef(repoRoot, commit)
  const permissions = inspectPermissionsAtRef(repoRoot, commit)
  const databaseAndSessionFormat = inspectDatabaseAndSessionFormatAtRef(repoRoot, commit)
  const nativeModules = inspectNativeModulesAtRef(repoRoot, commit, pnpmLockRaw)
  const upstreamPackages = inspectPackageExportsAtRef(repoRoot, commit)
  const runtimeDigest = readRuntimeDigest(runtimeDir)

  return {
    ref,
    commit,
    baseBundleVersion,
    pnpmLockSha256,
    runtimeDigest,
    hostServices,
    events,
    webAppPatch,
    presets,
    permissions,
    databaseAndSessionFormat,
    nativeModules,
    upstreamPackages,
  }
}

/**
 * Compute the full 9-dimension contract diff between baseline and candidate.
 * @param {object} options
 * @param {string} options.base Baseline git ref (tag/commit/branch)
 * @param {string} options.candidate Candidate git ref (tag/commit/branch)
 * @param {string|null} [options.baseRuntime] Optional assembled baseline runtime directory
 * @param {string|null} [options.candidateRuntime] Optional assembled candidate runtime directory
 * @param {string} [options.repoRoot] Repository root
 * @param {string} [options.voraRoot] Vora directory root
 */
export function diffContract({
  base,
  candidate,
  baseRuntime = null,
  candidateRuntime = null,
  repoRoot = DEFAULT_REPO_ROOT,
  voraRoot = DEFAULT_VORA_ROOT,
}) {
  if (!base || !candidate) {
    throw new Error('Both --base and --candidate refs are required')
  }

  const voraDeps = extractVoraDependencies({ voraRoot })
  const baseInfo = inspectRefContract(base, { repoRoot, voraRoot, runtimeDir: baseRuntime, voraDeps })
  const candInfo = inspectRefContract(candidate, { repoRoot, voraRoot, runtimeDir: candidateRuntime, voraDeps })

  // Dimension 1: Host services & methods
  const missingServices = []
  const missingMethods = []
  for (const [serviceName, candEntry] of Object.entries(candInfo.hostServices)) {
    if (!candEntry.present) {
      missingServices.push({ service: serviceName, sources: candEntry.sources })
    } else {
      for (const method of candEntry.missingMethods) {
        missingMethods.push({ service: serviceName, method, sources: candEntry.sources })
      }
    }
  }
  const dim1 = {
    status: missingServices.length || missingMethods.length ? 'breaking' : 'unchanged',
    requiredServiceCount: Object.keys(voraDeps.services).length,
    missingServices,
    missingMethods,
    services: candInfo.hostServices,
  }

  // Dimension 2: Critical events
  const baseEventSet = new Set(baseInfo.events.knownSessionEventTypes)
  const candEventSet = new Set(candInfo.events.knownSessionEventTypes)
  const addedSessionEvents = candInfo.events.knownSessionEventTypes.filter(e => !baseEventSet.has(e))
  const removedSessionEvents = baseInfo.events.knownSessionEventTypes.filter(e => !candEventSet.has(e))
  const dim2 = {
    status:
      candInfo.events.missingSessionEvents.length ||
      candInfo.events.missingHostEvents.length ||
      !candInfo.events.hasSurfaceOp
        ? 'breaking'
        : addedSessionEvents.length || removedSessionEvents.length
          ? 'changed'
          : 'unchanged',
    requiredSessionEvents: voraDeps.sessionEvents,
    requiredHostEvents: voraDeps.hostEvents,
    missingSessionEvents: candInfo.events.missingSessionEvents,
    missingHostEvents: candInfo.events.missingHostEvents,
    hasSurfaceOp: candInfo.events.hasSurfaceOp,
    addedSessionEvents,
    removedSessionEvents,
  }

  // Dimension 3: Default config & Vora profile alignment
  const voraPatchSummary = extractPatchSummary(voraDeps.voraProfilePatch)
  const baseDisabledSet = new Set(baseInfo.webAppPatch.disabledTools)
  const candDisabledSet = new Set(candInfo.webAppPatch.disabledTools)
  const voraDisabledSet = new Set(voraPatchSummary.disabledTools)

  const disabledAddedInCandidate = candInfo.webAppPatch.disabledTools.filter(id => !baseDisabledSet.has(id))
  const disabledRemovedInCandidate = baseInfo.webAppPatch.disabledTools.filter(id => !candDisabledSet.has(id))
  const disabledMissingFromVoraProfile = candInfo.webAppPatch.disabledTools.filter(id => !voraDisabledSet.has(id))
  const disabledExtraInVoraProfile = voraPatchSummary.disabledTools.filter(id => !candDisabledSet.has(id))

  // Check every plugin referenced in vora/independent/profile/cordis.patch.yml exists (with subpath export) in candidate
  const voraProfileMissingExports = []
  for (const row of voraPatchSummary.nonUiGlobalPlugins) {
    if (!row.packageName || !row.packageName.startsWith('@deepseek-ai/')) continue
    const pkgInfo = candInfo.upstreamPackages.get(row.packageName)
    if (!pkgInfo) {
      voraProfileMissingExports.push({ id: row.id, name: row.name, reason: `Package ${row.packageName} removed in candidate` })
    } else if (!hasSubpathExport(pkgInfo, row.name)) {
      voraProfileMissingExports.push({ id: row.id, name: row.name, reason: `Subpath export ${row.name} removed in candidate` })
    }
  }

  // Check if any top-level non-UI global plugins were added/removed between base and candidate web-app patch
  const baseGlobalIds = new Set(baseInfo.webAppPatch.nonUiGlobalPlugins.map(p => p.id))
  const candGlobalIds = new Set(candInfo.webAppPatch.nonUiGlobalPlugins.map(p => p.id))
  const addedGlobalPlugins = candInfo.webAppPatch.nonUiGlobalPlugins.filter(p => !baseGlobalIds.has(p.id)).map(p => ({ id: p.id, name: p.name, disabled: p.disabled }))
  const removedGlobalPlugins = baseInfo.webAppPatch.nonUiGlobalPlugins.filter(p => !candGlobalIds.has(p.id)).map(p => ({ id: p.id, name: p.name }))

  // Check if a plugin inserted by Vora profile is now defined in base (causing duplicate insert conflict)
  const baseBundleFiles = gitShowBatch(repoRoot, candInfo.commit, [
    'packages/bundle/base/cordis.yml',
    'packages/bundle/base/cordis.patch.yml',
  ])
  const baseBundleText =
    (baseBundleFiles.get('packages/bundle/base/cordis.yml') ?? '') +
    '\n' +
    (baseBundleFiles.get('packages/bundle/base/cordis.patch.yml') ?? '')
  const baseDefinedIds = new Set([...baseBundleText.matchAll(/^\s*-\s+id:\s*([\w-]+)/gmu)].map(m => m[1]))
  const duplicateBaseInserts = voraPatchSummary.nonUiGlobalPlugins
    .filter(p => baseDefinedIds.has(p.id))
    .map(p => ({ id: p.id, name: p.name, reason: `ID "${p.id}" is now defined in base bundle; Vora profile still uses insert` }))

  const disabledOwnershipMismatch = disabledMissingFromVoraProfile.length > 0 || disabledExtraInVoraProfile.length > 0
  const dim3 = {
    status:
      disabledOwnershipMismatch || voraProfileMissingExports.length > 0 || duplicateBaseInserts.length > 0
        ? 'breaking'
        : addedGlobalPlugins.length || removedGlobalPlugins.length
          ? 'changed'
          : 'unchanged',
    baseDisabledTools: baseInfo.webAppPatch.disabledTools,
    candidateDisabledTools: candInfo.webAppPatch.disabledTools,
    voraProfileDisabledTools: voraPatchSummary.disabledTools,
    disabledAddedInCandidate,
    disabledRemovedInCandidate,
    disabledMissingFromVoraProfile,
    disabledExtraInVoraProfile,
    disabledOwnershipMismatch,
    addedGlobalPlugins,
    removedGlobalPlugins,
    voraProfileMissingExports,
    duplicateBaseInserts,
  }

  // Dimension 4: Presets
  const basePresetIds = Object.keys(baseInfo.presets).sort()
  const candPresetIds = Object.keys(candInfo.presets).sort()
  const addedPresets = candPresetIds.filter(id => !basePresetIds.includes(id))
  const removedPresets = basePresetIds.filter(id => !candPresetIds.includes(id))
  const pinnedPresetChanges = {}
  const presetInvariantViolations = []

  for (const id of PINNED_PRESETS) {
    const bp = baseInfo.presets[id]
    const cp = candInfo.presets[id]
    if (!cp) {
      presetInvariantViolations.push({ preset: id, reason: `Pinned preset "${id}" missing in candidate` })
      continue
    }
    if (!cp.validEnvelope) {
      presetInvariantViolations.push({ preset: id, reason: `Pinned preset "${id}" failed envelope invariant` })
    }
    if (cp.duplicateIds.length > 0) {
      presetInvariantViolations.push({ preset: id, reason: `Pinned preset "${id}" has duplicate plugin IDs: ${cp.duplicateIds.join(', ')}` })
    }
    if (cp.disallowedClientPlugins.length > 0) {
      presetInvariantViolations.push({ preset: id, reason: `Pinned preset "${id}" includes disallowed client plugin(s): ${cp.disallowedClientPlugins.join(', ')}` })
    }

    const basePluginMap = new Map((bp?.plugins ?? []).map(p => [p.id, p]))
    const candPluginMap = new Map(cp.plugins.map(p => [p.id, p]))
    const added = cp.plugins.filter(p => !basePluginMap.has(p.id)).map(p => ({ id: p.id, name: p.name }))
    const removed = (bp?.plugins ?? []).filter(p => !candPluginMap.has(p.id)).map(p => ({ id: p.id, name: p.name }))
    const changed = []
    for (const p of cp.plugins) {
      const prev = basePluginMap.get(p.id)
      if (!prev) continue
      if (prev.name !== p.name || prev.disabled !== p.disabled || JSON.stringify(prev.config) !== JSON.stringify(p.config)) {
        changed.push({ id: p.id, baseName: prev.name, candidateName: p.name, baseDisabled: prev.disabled, candidateDisabled: p.disabled })
      }
    }
    pinnedPresetChanges[id] = {
      orderChanged: (bp?.order ?? null) !== cp.order,
      baseOrder: bp?.order ?? null,
      candidateOrder: cp.order,
      addedPlugins: added,
      removedPlugins: removed,
      changedPlugins: changed,
    }
  }

  // Check whether candidate pinned presets require packages missing from vora/independent/profile/modules.json
  const voraModulesSet = new Set(voraDeps.voraModules)
  const candPinnedPackages = uniqueSorted(
    PINNED_PRESETS.flatMap(id => candInfo.presets[id]?.packages ?? []),
  )
  const newPresetPackagesNotInModules = candPinnedPackages.filter(pkg => !voraModulesSet.has(pkg))
  const modulesMissingInCandidate = voraDeps.voraModules.filter(
    pkg => pkg !== '@deepseek-ai/dsh-base' && !candInfo.upstreamPackages.has(pkg),
  )

  const hasAnyPresetDiff =
    addedPresets.length > 0 ||
    removedPresets.length > 0 ||
    Object.values(pinnedPresetChanges).some(
      c => c.orderChanged || c.addedPlugins.length || c.removedPlugins.length || c.changedPlugins.length,
    )

  const dim4 = {
    status: presetInvariantViolations.length > 0 ? 'breaking' : hasAnyPresetDiff ? 'changed' : 'unchanged',
    pinnedPresets: PINNED_PRESETS,
    basePresets: basePresetIds,
    candidatePresets: candPresetIds,
    addedPresets,
    removedPresets,
    pinnedPresetChanges,
    presetInvariantViolations,
    newPresetPackagesNotInModules,
    modulesMissingInCandidate,
  }

  // Dimension 5: Permissions
  const basePerm = baseInfo.permissions
  const candPerm = candInfo.permissions
  const requiredSandboxModes = ['workspace-write', 'danger-full-access']
  const requiredApprovalPolicies = ['ask', 'never']
  const missingSandboxModes = requiredSandboxModes.filter(m => !candPerm.sandboxModes.includes(m))
  const missingApprovalPolicies = requiredApprovalPolicies.filter(p => !candPerm.approvalPolicies.includes(p))
  const permBreaking =
    missingSandboxModes.length > 0 ||
    missingApprovalPolicies.length > 0 ||
    !candPerm.hasApprovalRequestEvent ||
    !candPerm.hasQuestionsRequestEvent ||
    candPerm.missingApprovalDecisions.length > 0 ||
    candPerm.missingPermissionMethods.length > 0
  const permChanged =
    JSON.stringify(basePerm.sandboxModes) !== JSON.stringify(candPerm.sandboxModes) ||
    JSON.stringify(basePerm.approvalPolicies) !== JSON.stringify(candPerm.approvalPolicies) ||
    basePerm.hasAutoPreset !== candPerm.hasAutoPreset

  const dim5 = {
    status: permBreaking ? 'breaking' : permChanged ? 'changed' : 'unchanged',
    base: basePerm,
    candidate: candPerm,
    missingSandboxModes,
    missingApprovalPolicies,
  }

  // Dimension 6: Plugin resolution
  const pluginChecks = inspectPlugins(voraRoot, candInfo.baseBundleVersion, candidateRuntime)
  const incompatiblePlugins = pluginChecks.filter(p => !p.compatible)
  const dim6 = {
    status: incompatiblePlugins.length > 0 ? 'breaking' : 'unchanged',
    candidateVersion: candInfo.baseBundleVersion,
    totalPlugins: pluginChecks.length,
    incompatibleCount: incompatiblePlugins.length,
    plugins: pluginChecks,
  }

  // Dimension 7: Database & Session format
  const baseDb = baseInfo.databaseAndSessionFormat
  const candDb = candInfo.databaseAndSessionFormat
  const dbBreaking =
    candDb.writerVersion === null ||
    candDb.catalogVersion !== candDb.writerVersion ||
    (baseDb.writerVersion !== null && candDb.writerVersion < baseDb.writerVersion) ||
    candDb.missingSteps.length > 0 ||
    candDb.missingCodecs.length > 0
  const dbChanged =
    baseDb.writerVersion !== candDb.writerVersion ||
    baseDb.sessionSqliteSchemaVersion !== candDb.sessionSqliteSchemaVersion

  const dim7 = {
    status: dbBreaking ? 'breaking' : dbChanged ? 'changed' : 'unchanged',
    base: baseDb,
    candidate: candDb,
    voraSqliteSchemas: voraDeps.voraSchemas,
  }

  // Dimension 8: Native modules
  const nativeModuleDiff = {}
  const changedNativeModules = []
  for (const mod of NATIVE_MODULES) {
    const baseVersions = baseInfo.nativeModules[mod] ?? []
    const candVersions = candInfo.nativeModules[mod] ?? []
    const changed = JSON.stringify(baseVersions) !== JSON.stringify(candVersions)
    if (changed) changedNativeModules.push(mod)
    nativeModuleDiff[mod] = {
      base: baseVersions,
      candidate: candVersions,
      changed,
    }
  }
  const dim8 = {
    status: changedNativeModules.length > 0 ? 'changed' : 'unchanged',
    changedModules: changedNativeModules,
    modules: nativeModuleDiff,
  }

  // Dimension 9: Dependency digests
  const dim9 = {
    status:
      baseInfo.pnpmLockSha256 !== candInfo.pnpmLockSha256 ||
      baseInfo.baseBundleVersion !== candInfo.baseBundleVersion
        ? 'changed'
        : 'unchanged',
    base: {
      ref: baseInfo.ref,
      commit: baseInfo.commit,
      baseBundleVersion: baseInfo.baseBundleVersion,
      pnpmLockSha256: baseInfo.pnpmLockSha256,
      runtimeJsonSha256: baseInfo.runtimeDigest?.sha256 ?? null,
    },
    candidate: {
      ref: candInfo.ref,
      commit: candInfo.commit,
      baseBundleVersion: candInfo.baseBundleVersion,
      pnpmLockSha256: candInfo.pnpmLockSha256,
      runtimeJsonSha256: candInfo.runtimeDigest?.sha256 ?? null,
    },
  }

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    base: { ref: baseInfo.ref, commit: baseInfo.commit, version: baseInfo.baseBundleVersion },
    candidate: { ref: candInfo.ref, commit: candInfo.commit, version: candInfo.baseBundleVersion },
    dimensions: {
      hostServices: dim1,
      events: dim2,
      defaultConfig: dim3,
      presets: dim4,
      permissions: dim5,
      plugins: dim6,
      databaseAndSessionFormat: dim7,
      nativeModules: dim8,
      dependencyDigests: dim9,
    },
  }
}

export function formatContractDiffSummary(report) {
  const d = report.dimensions
  const lines = [
    `Contract Diff: ${report.base.ref} (${report.base.commit.slice(0, 10)}) -> ${report.candidate.ref} (${report.candidate.commit.slice(0, 10)})`,
    `Version: ${report.base.version} -> ${report.candidate.version}`,
    '',
    `1. Host Services:       [${d.hostServices.status}] checked=${d.hostServices.requiredServiceCount} missingServices=${d.hostServices.missingServices.length} missingMethods=${d.hostServices.missingMethods.length}`,
    `2. Critical Events:     [${d.events.status}] missingSession=${d.events.missingSessionEvents.length} missingHost=${d.events.missingHostEvents.length} added=${d.events.addedSessionEvents.length} removed=${d.events.removedSessionEvents.length}`,
    `3. Default Config:      [${d.defaultConfig.status}] disabledMismatch=${d.defaultConfig.disabledOwnershipMismatch} missingProfileExports=${d.defaultConfig.voraProfileMissingExports.length} duplicateBaseInserts=${d.defaultConfig.duplicateBaseInserts.length}`,
    `4. Presets:             [${d.presets.status}] added=[${d.presets.addedPresets.join(',')}] removed=[${d.presets.removedPresets.join(',')}] violations=${d.presets.presetInvariantViolations.length} modulesStale=${d.presets.modulesMissingInCandidate.length}`,
    `5. Permissions:         [${d.permissions.status}] sandboxModes=[${d.permissions.candidate.sandboxModes.join(',')}] approvalPolicies=[${d.permissions.candidate.approvalPolicies.join(',')}]`,
    `6. Plugins:             [${d.plugins.status}] total=${d.plugins.totalPlugins} incompatible=${d.plugins.incompatibleCount}`,
    `7. DB & Session Format: [${d.databaseAndSessionFormat.status}] writerVersion=${d.databaseAndSessionFormat.base.writerVersion}->${d.databaseAndSessionFormat.candidate.writerVersion} missingSteps=[${d.databaseAndSessionFormat.candidate.missingSteps.join(',')}]`,
    `8. Native Modules:      [${d.nativeModules.status}] changed=[${d.nativeModules.changedModules.join(',')}]`,
    `9. Dependency Digests:  [${d.dependencyDigests.status}] pnpmLockChanged=${d.dependencyDigests.base.pnpmLockSha256 !== d.dependencyDigests.candidate.pnpmLockSha256}`,
  ]
  return lines.join('\n')
}

function parseCliArgs(argv) {
  const args = {
    base: null,
    candidate: null,
    baseRuntime: null,
    candidateRuntime: null,
    json: false,
    output: null,
  }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    if (flag === '--base') args.base = argv[++i]
    else if (flag === '--candidate') args.candidate = argv[++i]
    else if (flag === '--base-runtime') args.baseRuntime = resolve(argv[++i])
    else if (flag === '--candidate-runtime') args.candidateRuntime = resolve(argv[++i])
    else if (flag === '--json') args.json = true
    else if (flag === '--output') args.output = resolve(argv[++i])
    else throw new Error(`Unknown option: ${flag}`)
  }
  return args
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isMain) {
  const args = parseCliArgs(process.argv.slice(2))
  if (!args.base || !args.candidate) {
    console.error('Usage: node vora/independent/upgrade/diff-contract.mjs --base <ref> --candidate <ref> [--base-runtime <dir>] [--candidate-runtime <dir>] [--json] [--output <file>]')
    process.exit(2)
  }
  const report = diffContract(args)
  const serialized = JSON.stringify(report, null, 2) + '\n'
  if (args.output) {
    mkdirSync(dirname(args.output), { recursive: true })
    writeFileSync(args.output, serialized, 'utf8')
  }
  if (args.json) {
    process.stdout.write(serialized)
  } else {
    console.log(formatContractDiffSummary(report))
  }
}
