/** Static preflight inventory of U (userData), H (DSH_HOME), and P (DSH_PLUGINS_HOME). */
import { createHash } from 'node:crypto'
import {
  closeSync,
  existsSync,
  lstatSync,
  openSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  readSync,
  realpathSync,
  statfsSync,
  statSync,
} from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { SCHEMA_VERSION as WORKBENCH_SCHEMA_VERSION } from '../app-workbench/model/schema.js'
import { SCHEMA_VERSION as PARTNERS_SCHEMA_VERSION } from '../partners/core/partners/schema.js'

export const DISK_SPACE_MULTIPLIER = 2.2

export const PREINSTALLED_PLUGINS = Object.freeze([
  '@dsh-plugins/vora-host',
  '@dsh-plugins/dsh-hub',
  '@dsh-plugins/dsh-theme',
  '@dsh-plugins/dsh-assistant',
  '@dsh-plugins/dsh-call',
  '@dsh-plugins/dsh-vora',
  '@dsh-plugins/dsh-content',
  '@dsh-plugins/dsh-news',
  '@dsh-plugins/dsh-workbench',
])

const SQLITE_MAGIC = 'SQLite format 3\0'

export const SQLITE_SPECS = Object.freeze({
  workbench: {
    relPath: join('workbench', 'workbench.sqlite'),
    applicationId: 0x44535742,
    maxUserVersion: WORKBENCH_SCHEMA_VERSION,
  },
  news: {
    relPath: join('news', 'news.sqlite'),
    applicationId: 1146310227,
    maxUserVersion: 100,
  },
  assistant: {
    relPath: join('assistant', 'partners.db'),
    applicationId: 0x44534850,
    maxUserVersion: PARTNERS_SCHEMA_VERSION,
  },
})

const TRANSIENT_USERDATA_DIRS = new Set([
  'Cache',
  'Code Cache',
  'GPUCache',
  'GPUPersistentCache',
  'DawnCache',
  'DawnGraphiteCache',
  'DawnWebGPUCache',
  'Crashpad',
  'ShaderCache',
  'GrShaderCache',
])

const FORBIDDEN_EXTENSION_IDS = new Set([
  '__proto__', 'constructor', 'prototype', 'hub', 'assistant',
  'dsh-call', 'dsh-news', 'dsh-content', 'dsh-workbench', 'vora', 'theme',
])

function normalizeForCompare(p) {
  const resolved = resolve(p).replaceAll('\\', '/')
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

/**
 * Check if `candidate` is equal to or inside `parentDir`.
 * @param {string} parentDir Base directory.
 * @param {string} candidate Path to check.
 * @returns {boolean} True when candidate is within parentDir.
 */
export function isPathInside(parentDir, candidate) {
  const base = normalizeForCompare(parentDir).replace(/\/+$/u, '')
  const target = normalizeForCompare(candidate).replace(/\/+$/u, '')
  return target === base || target.startsWith(base + '/')
}

function measureDirectoryBytes(rootDir, { skipDirs = new Set(), maxDepth = 32 } = {}) {
  let bytes = 0
  let fileCount = 0
  const symlinks = []

  function walk(dir, depth) {
    if (depth > maxDepth || !existsSync(dir)) return
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (depth === 0 && skipDirs.has(entry.name)) continue
      const full = join(dir, entry.name)
      let stat
      try {
        stat = lstatSync(full)
      } catch {
        continue
      }
      if (stat.isSymbolicLink()) {
        let target = null
        try { target = readlinkSync(full) } catch { /* ignore */ }
        symlinks.push({ path: full, target })
        continue
      }
      if (stat.isDirectory()) {
        walk(full, depth + 1)
      } else if (stat.isFile()) {
        bytes += stat.size
        fileCount += 1
      }
    }
  }

  walk(rootDir, 0)
  return { bytes, fileCount, symlinks }
}

/**
 * Zero-dependency static fallback matching `vora/independent/extension-policy.mjs` rules.
 * Used when no packaged `runtimeDir` is supplied during offline inspection/tests.
 * @param {string} extDir Extension package directory.
 * @returns {{ ok: boolean, reason?: string, approval?: object }} Validation result.
 */
export function staticCheckExtension(extDir) {
  try {
    if (!isAbsolute(extDir) || !lstatSync(extDir).isDirectory()) {
      return { ok: false, reason: 'unsafe-files' }
    }
    const pkgPath = join(extDir, 'package.json')
    const pkgStat = lstatSync(pkgPath)
    if (!pkgStat.isFile() || pkgStat.nlink !== 1 || pkgStat.size > 4 * 1024 * 1024) {
      return { ok: false, reason: 'unsafe-files' }
    }
    const pkgRaw = readFileSync(pkgPath)
    const pkg = JSON.parse(pkgRaw.toString('utf8'))
    const { name, version, dsh } = pkg

    if (dsh?.client || pkg.browser || pkg.exports?.['./client'] || pkg.typert?.['remote-client']) {
      return { ok: false, reason: 'ui' }
    }
    if (
      typeof name !== 'string' ||
      !/^@dsh-plugins\/[a-z][a-z0-9-]{0,100}$/u.test(name) ||
      PREINSTALLED_PLUGINS.includes(name) ||
      typeof version !== 'string' ||
      !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u.test(version) ||
      pkg.type !== 'module' ||
      !dsh?.bundle ||
      dsh.bundle.patch !== './cordis.patch.yml' ||
      !/^[a-z][a-z0-9-]{0,99}$/u.test(dsh.meta?.id ?? '') ||
      FORBIDDEN_EXTENSION_IDS.has(dsh.meta.id)
    ) {
      return { ok: false, reason: 'manifest' }
    }
    const exportKeys = pkg.exports && typeof pkg.exports === 'object' ? Object.keys(pkg.exports) : []
    if (!exportKeys.length || !exportKeys.every(k => ['.', './dsh', './package.json'].includes(k)) || pkg.exports['./package.json'] !== './package.json') {
      return { ok: false, reason: 'manifest' }
    }
    if (['scripts', 'dependencies', 'devDependencies', 'optionalDependencies', 'imports', 'workspaces'].some(k => Object.keys(pkg[k] ?? {}).length > 0)) {
      return { ok: false, reason: 'dependencies' }
    }
    if (typeof pkg.engines?.dsh !== 'string' || !pkg.engines.dsh.trim()) {
      return { ok: false, reason: 'version' }
    }
    if (dsh.bundle.platforms && (!Array.isArray(dsh.bundle.platforms) || !dsh.bundle.platforms.includes(process.platform))) {
      return { ok: false, reason: 'platform' }
    }

    const files = new Map()
    let totalBytes = 0
    let count = 0
    const walk = (prefix, depth) => {
      const dir = join(extDir, prefix)
      if (!lstatSync(dir).isDirectory() || depth > 12) throw Object.assign(Error('unsafe'), { reason: 'unsafe-files' })
      for (const entry of readdirSync(dir).sort()) {
        if (++count > 1024) throw Object.assign(Error('unsafe'), { reason: 'unsafe-files' })
        if (/^(?:node_modules|client|renderer|webview|dist-client)(?:\.|$)/iu.test(entry) ||
            /\.(?:html?|vue|tsx?|jsx|css|wasm|node|exe|dll|dylib)$/iu.test(entry)) {
          throw Object.assign(Error('ui'), { reason: 'ui' })
        }
        if (/^[.]|[\\/:*?"<>|\x00-\x1f]|[. ]$/u.test(entry)) {
          throw Object.assign(Error('unsafe'), { reason: 'unsafe-files' })
        }
        const rel = prefix + entry
        const full = join(extDir, rel)
        const info = lstatSync(full)
        if (info.isSymbolicLink()) throw Object.assign(Error('unsafe'), { reason: 'unsafe-files' })
        if (info.isDirectory()) {
          walk(rel + '/', depth + 1)
        } else {
          if (!info.isFile() || info.nlink !== 1 || info.size > 4 * 1024 * 1024) {
            throw Object.assign(Error('unsafe'), { reason: 'unsafe-files' })
          }
          const data = readFileSync(full)
          totalBytes += data.length
          if (totalBytes > 16 * 1024 * 1024) throw Object.assign(Error('unsafe'), { reason: 'unsafe-files' })
          if (/\.[cm]?js$/iu.test(entry) && /@deepseek-ai\/dsh-(?:client|ui)-|__ModuleLoader__|typert\.remote-client/u.test(data.toString('utf8'))) {
            throw Object.assign(Error('ui'), { reason: 'ui' })
          }
          files.set(rel, data)
        }
      }
    }
    walk('', 0)

    const entry = pkg.exports['.']
    if (typeof entry !== 'string' || !entry.startsWith('./') || !/\.m?js$/u.test(entry) || !files.has(entry.slice(2))) {
      return { ok: false, reason: 'manifest' }
    }
    const patch = files.get('cordis.patch.yml')?.toString('utf8')
    if (!patch || patch.length > 4096 || patch.includes('!!')) {
      return { ok: false, reason: 'manifest' }
    }

    const hash = createHash('sha256')
    for (const [p, data] of files) {
      hash.update(p + '\0').update(createHash('sha256').update(data).digest())
    }
    return {
      ok: true,
      approval: { name, version, id: dsh.meta.id, digest: hash.digest('hex') },
    }
  } catch (error) {
    return { ok: false, reason: error?.reason ?? 'manifest', detail: error?.message }
  }
}

async function loadExtensionPolicy(runtimeDir) {
  if (!runtimeDir) return null
  const policyPath = join(runtimeDir, 'extension-policy.mjs')
  const manifestPath = join(runtimeDir, 'profile', 'package.json')
  if (!existsSync(policyPath) || !existsSync(manifestPath)) return null
  try {
    const mod = await import(pathToFileURL(policyPath).href)
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    return { snapshot: mod.snapshot, manifest }
  } catch {
    return null
  }
}

function inspectSqliteFile(dbPath, spec) {
  if (!existsSync(dbPath)) {
    return { exists: false, ok: true, path: dbPath }
  }
  const stat = lstatSync(dbPath)
  if (!stat.isFile() || stat.isSymbolicLink()) {
    return { exists: true, ok: false, code: 'SQLITE_UNSAFE_FILE', path: dbPath, detail: 'SQLite target is not a regular file' }
  }
  if (stat.size === 0) {
    return { exists: true, ok: true, path: dbPath, empty: true, applicationId: 0, userVersion: 0 }
  }

  // Read 100-byte header statically before opening with SQLite so foreign files are never touched.
  const header = Buffer.alloc(100)
  const fd = openSync(dbPath, 'r')
  let bytesRead = 0
  try {
    bytesRead = readSync(fd, header, 0, 100, 0)
  } finally {
    closeSync(fd)
  }
  if (bytesRead < 100 || header.toString('latin1', 0, 16) !== SQLITE_MAGIC) {
    return { exists: true, ok: false, code: 'SQLITE_CORRUPT', path: dbPath, detail: 'Invalid SQLite file header' }
  }

  let db
  try {
    db = new DatabaseSync(dbPath, { readOnly: true })
    const integrity = db.prepare('PRAGMA integrity_check').all()
    const integrityOk = integrity.length === 1 && integrity[0]?.integrity_check === 'ok'
    if (!integrityOk) {
      return {
        exists: true,
        ok: false,
        code: 'SQLITE_CORRUPT',
        path: dbPath,
        detail: `PRAGMA integrity_check failed: ${JSON.stringify(integrity)}`,
      }
    }
    const fkRows = db.prepare('PRAGMA foreign_key_check').all()
    if (fkRows.length > 0) {
      return {
        exists: true,
        ok: false,
        code: 'SQLITE_FK_VIOLATION',
        path: dbPath,
        detail: `PRAGMA foreign_key_check found ${fkRows.length} violation(s)`,
        violations: fkRows.slice(0, 10),
      }
    }
    const applicationId = Number(db.prepare('PRAGMA application_id').get()?.application_id ?? 0)
    const userVersion = Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0)
    if (spec.applicationId && applicationId !== 0 && applicationId !== spec.applicationId) {
      return {
        exists: true,
        ok: false,
        code: 'SQLITE_WRONG_APP_ID',
        path: dbPath,
        detail: `Expected application_id ${spec.applicationId}, found ${applicationId}`,
      }
    }
    if (spec.maxUserVersion && userVersion > spec.maxUserVersion) {
      return {
        exists: true,
        ok: false,
        code: 'SQLITE_VERSION_TOO_NEW',
        path: dbPath,
        detail: `Database user_version ${userVersion} exceeds supported ${spec.maxUserVersion}`,
      }
    }
    return { exists: true, ok: true, path: dbPath, applicationId, userVersion, size: stat.size }
  } catch (error) {
    return { exists: true, ok: false, code: 'SQLITE_CORRUPT', path: dbPath, detail: error?.message ?? String(error) }
  } finally {
    try { db?.close() } catch { /* ignore */ }
  }
}

function inspectJsonFile(filePath, { blockingIssues, label }) {
  if (!existsSync(filePath)) return null
  try {
    const stat = lstatSync(filePath)
    if (stat.isSymbolicLink() || !stat.isFile()) {
      blockingIssues.push({ code: 'JSON_UNSAFE_FILE', path: filePath, label, detail: 'Not a regular file' })
      return null
    }
    return JSON.parse(readFileSync(filePath, 'utf8'))
  } catch (error) {
    blockingIssues.push({ code: 'JSON_CORRUPT', path: filePath, label, detail: error?.message ?? String(error) })
    return null
  }
}

function scanProfileDirectory(profileDir, profileName, policy, { blockingIssues, warnings, externalReferences }) {
  const pkgPath = join(profileDir, 'package.json')
  const patchPath = join(profileDir, 'cordis.patch.yml')
  const ymlPath = join(profileDir, 'cordis.yml')

  const result = {
    name: profileName,
    path: profileDir,
    isManagedTarget: profileName === 'vora-desktop',
    isLegacyDesktop: profileName === 'desktop',
    hasPackageJson: existsSync(pkgPath),
    hasPatchFile: existsSync(patchPath),
    hasDynamicJsTag: false,
    preinstalled: [],
    userExtensions: [],
    externalLinks: [],
    incompatibleExtensions: [],
    compatibilityPaused: false,
  }

  // Static text scan for !!js tags (never evaluates YAML expressions or scripts).
  for (const yamlFile of [patchPath, ymlPath]) {
    if (!existsSync(yamlFile)) continue
    try {
      const text = readFileSync(yamlFile, 'utf8')
      if (/!!js\b/u.test(text)) result.hasDynamicJsTag = true
    } catch { /* ignore */ }
  }

  if (!result.hasPackageJson) return result
  const pkg = inspectJsonFile(pkgPath, { blockingIssues, label: `profile:${profileName}:package.json` })
  if (!pkg) return result

  const deps = pkg.dependencies && typeof pkg.dependencies === 'object' ? pkg.dependencies : {}
  const bundles = Array.isArray(pkg.dsh?.profile?.bundles) ? pkg.dsh.profile.bundles : []
  const allNames = new Set([...Object.keys(deps), ...bundles])

  for (const name of allNames) {
    const spec = typeof deps[name] === 'string' ? deps[name] : ''
    if (name.startsWith('@deepseek-ai/') || PREINSTALLED_PLUGINS.includes(name)) {
      result.preinstalled.push({ name, spec })
      continue
    }

    if (/^(?:file:|link:|portal:)/u.test(spec)) {
      const rawTarget = spec.replace(/^(?:file:|link:|portal:)/u, '')
      const absTarget = isAbsolute(rawTarget) ? rawTarget : resolve(profileDir, rawTarget)
      result.externalLinks.push({ name, spec, resolvedPath: absTarget })
      externalReferences.push({ kind: 'external-plugin', profile: profileName, name, path: absTarget, exists: existsSync(absTarget) })
    }

    // Locate installed package inside profile node_modules (if present).
    const installedPath = join(profileDir, 'node_modules', ...name.split('/'))
    let resolvedExtDir = null
    let isSymlink = false
    if (existsSync(installedPath)) {
      const info = lstatSync(installedPath)
      if (info.isSymbolicLink()) {
        isSymlink = true
        try {
          const target = realpathSync(installedPath)
          result.externalLinks.push({ name, spec: 'symlink', resolvedPath: target })
          externalReferences.push({ kind: 'external-plugin-symlink', profile: profileName, name, path: target, exists: existsSync(target) })
          resolvedExtDir = target
        } catch {
          resolvedExtDir = null
        }
      } else if (info.isDirectory()) {
        resolvedExtDir = installedPath
      }
    }

    let policyCheck = { ok: false, reason: 'missing-package' }
    if (resolvedExtDir) {
      if (policy) {
        try {
          const { approval } = policy.snapshot(resolvedExtDir, policy.manifest)
          policyCheck = { ok: true, approval }
        } catch (error) {
          policyCheck = { ok: false, reason: error?.reason ?? 'manifest', detail: error?.message }
        }
      } else {
        policyCheck = staticCheckExtension(resolvedExtDir)
      }
    }

    const entry = {
      name,
      spec,
      installedPath: resolvedExtDir,
      isSymlink,
      compatible: policyCheck.ok,
      reason: policyCheck.ok ? null : policyCheck.reason,
      approval: policyCheck.approval ?? null,
    }
    result.userExtensions.push(entry)
    if (!policyCheck.ok) {
      result.incompatibleExtensions.push(entry)
      if (!result.isLegacyDesktop && !result.isManagedTarget) {
        result.compatibilityPaused = true
      }
      warnings.push({
        code: 'INCOMPATIBLE_EXTENSION',
        profile: profileName,
        name,
        reason: policyCheck.reason,
        message: `Extension ${name} in profile "${profileName}" failed independent-client policy (${policyCheck.reason}).`,
      })
    }
  }

  return result
}

/**
 * Perform a complete static preflight inspection of U, H, and P without mutating any files.
 * @param {object} options Inspection options.
 * @param {string} options.userDataDir Electron userData directory (`U`).
 * @param {string} options.homeDir DSH_HOME directory (`H`).
 * @param {string} options.pluginsDir DSH_PLUGINS_HOME directory (`P`).
 * @param {string} [options.backupDir] Planned backup directory (used for statfs disk-space check).
 * @param {string} [options.runtimeDir] Optional packaged independent runtime directory.
 * @param {string} [options.downloadsDir] Optional authorized Downloads directory.
 * @param {Function} [options.statfs] Optional injectable statfs function `(path) => { bavail, bsize }`.
 * @returns {Promise<object>} Structured InventoryReport.
 */
export async function inspectEnvironment({
  userDataDir,
  homeDir,
  pluginsDir,
  backupDir,
  runtimeDir,
  downloadsDir,
  statfs = statfsSync,
} = {}) {
  const blockingIssues = []
  const warnings = []
  const externalReferences = []

  const U = resolve(userDataDir)
  const H = resolve(homeDir)
  const P = resolve(pluginsDir)

  // Detect exact or nested directory overlap between U, H, P (swapping a parent would destroy a nested child).
  const rootPairs = [
    ['U', U, 'H', H],
    ['U', U, 'P', P],
    ['H', H, 'P', P],
  ]
  for (const [aLabel, aPath, bLabel, bPath] of rootPairs) {
    if (isPathInside(aPath, bPath) || isPathInside(bPath, aPath)) {
      blockingIssues.push({
        code: 'DIR_OVERLAP',
        detail: `${aLabel} (${aPath}) and ${bLabel} (${bPath}) overlap or nest inside each other.`,
      })
    }
  }

  // Conflict check: P/inspiration and P/content both existing (per dsh-content/dsh/config.js).
  const legacyInspirationDir = join(P, 'inspiration')
  const contentDir = join(P, 'content')
  const hasLegacyInspiration = existsSync(legacyInspirationDir)
  const hasContentDir = existsSync(contentDir)
  if (hasLegacyInspiration && hasContentDir) {
    blockingIssues.push({
      code: 'CONTENT_DIR_CONFLICT',
      paths: [legacyInspirationDir, contentDir],
      detail: 'Both legacy P/inspiration and P/content exist; resolve ownership before migration.',
    })
  }

  // Measure source bytes & disk space preflight (>= 2.2x source size).
  const sizes = {
    U: measureDirectoryBytes(U, { skipDirs: TRANSIENT_USERDATA_DIRS }),
    H: measureDirectoryBytes(H),
    P: measureDirectoryBytes(P),
  }
  const sourceBytes = sizes.U.bytes + sizes.H.bytes + sizes.P.bytes
  const requiredBytes = Math.ceil(sourceBytes * DISK_SPACE_MULTIPLIER)
  const statTarget = backupDir ? findExistingAncestor(resolve(backupDir)) : findExistingAncestor(H)
  let availableBytes = Number.POSITIVE_INFINITY
  try {
    const fsStats = statfs(statTarget)
    availableBytes = Number(fsStats.bavail) * Number(fsStats.bsize)
  } catch (error) {
    warnings.push({ code: 'STATFS_UNAVAILABLE', path: statTarget, detail: error?.message })
  }

  if (Number.isFinite(availableBytes) && availableBytes < requiredBytes) {
    blockingIssues.push({
      code: 'ENOSPC',
      sourceBytes,
      requiredBytes,
      availableBytes,
      detail: `Insufficient disk space: need ${requiredBytes} bytes (2.2x source ${sourceBytes}), available ${availableBytes} bytes.`,
    })
  }

  // Static JSON validation on critical files.
  const jsonChecks = [
    [join(U, 'desktop', 'settings.json'), 'U/desktop/settings.json'],
    [join(U, 'keybindings.json'), 'U/keybindings.json'],
    [join(P, 'config.json'), 'P/config.json'],
    [join(P, 'vora', 'session.json'), 'P/vora/session.json'],
    [join(P, 'vora', 'device.json'), 'P/vora/device.json'],
    [join(P, 'vora', 'guest.json'), 'P/vora/guest.json'],
    [join(P, 'vora', 'login-methods.json'), 'P/vora/login-methods.json'],
    [join(P, 'content', 'parse-downloads.json'), 'P/content/parse-downloads.json'],
    [join(P, 'hub', 'updates.json'), 'P/hub/updates.json'],
  ]
  const parsedJson = {}
  for (const [filePath, label] of jsonChecks) {
    const data = inspectJsonFile(filePath, { blockingIssues, label })
    if (data !== null) parsedJson[label] = data
  }

  // Register external download paths from parse-downloads.json.
  const ledger = parsedJson['P/content/parse-downloads.json']
  if (ledger && typeof ledger === 'object') {
    for (const [recordId, entries] of Object.entries(ledger)) {
      if (!Array.isArray(entries)) continue
      for (const item of entries) {
        const dlPath = typeof item === 'string' ? item : item?.path
        if (typeof dlPath === 'string' && dlPath) {
          const inBounds = downloadsDir ? isPathInside(downloadsDir, dlPath) : true
          externalReferences.push({
            kind: 'content-download',
            recordId,
            path: dlPath,
            exists: existsSync(dlPath),
            inAuthorizedDownloads: inBounds,
          })
        }
      }
    }
  }

  // SQLite integrity & foreign key checks.
  const sqlite = {}
  for (const [key, spec] of Object.entries(SQLITE_SPECS)) {
    const dbPath = join(P, spec.relPath)
    const check = inspectSqliteFile(dbPath, spec)
    sqlite[key] = check
    if (!check.ok) {
      blockingIssues.push({ code: check.code, path: dbPath, detail: check.detail, violations: check.violations })
    }
  }

  // Collect workspace working_dir references from assistant/partners.db (read-only).
  if (sqlite.assistant?.exists && sqlite.assistant.ok && !sqlite.assistant.empty) {
    let db
    try {
      db = new DatabaseSync(sqlite.assistant.path, { readOnly: true })
      const rows = db.prepare('SELECT id, working_dir FROM sessions WHERE working_dir IS NOT NULL').all()
      for (const row of rows) {
        if (row.working_dir) {
          externalReferences.push({
            kind: 'workspace',
            sessionId: row.id,
            path: row.working_dir,
            exists: existsSync(row.working_dir),
          })
        }
      }
    } catch { /* already handled by sqlite check */ } finally {
      try { db?.close() } catch { /* ignore */ }
    }
  }

  // Static profile scan (H/profiles/*) without executing !!js or scripts.
  const policy = await loadExtensionPolicy(runtimeDir)
  const profilesDir = join(H, 'profiles')
  const profiles = {}
  if (existsSync(profilesDir) && lstatSync(profilesDir).isDirectory()) {
    for (const entry of readdirSync(profilesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const pDir = join(profilesDir, entry.name)
      profiles[entry.name] = scanProfileDirectory(pDir, entry.name, policy, {
        blockingIssues,
        warnings,
        externalReferences,
      })
    }
  }

  // Static scan of H/settings.yaml for !!js tags (no execution).
  const settingsYamlPath = join(H, 'settings.yaml')
  const hasSettingsYaml = existsSync(settingsYamlPath)
  let settingsYamlHasJsTag = false
  if (hasSettingsYaml) {
    try {
      settingsYamlHasJsTag = /!!js\b/u.test(readFileSync(settingsYamlPath, 'utf8'))
    } catch { /* ignore */ }
  }

  return {
    ok: blockingIssues.length === 0,
    inspectedAt: new Date().toISOString(),
    paths: { U, H, P, downloadsDir: downloadsDir ? resolve(downloadsDir) : null },
    envOverrides: {
      DSH_HOME: process.env.DSH_HOME ?? null,
      DSH_PLUGINS_HOME: process.env.DSH_PLUGINS_HOME ?? null,
    },
    disk: { sourceBytes, requiredBytes, availableBytes, multiplier: DISK_SPACE_MULTIPLIER },
    sizes,
    legacyInspiration: hasLegacyInspiration && !hasContentDir,
    hasSettingsYaml,
    settingsYamlHasJsTag,
    sqlite,
    profiles,
    externalReferences,
    blockingIssues,
    warnings,
  }
}

function findExistingAncestor(targetPath) {
  let current = targetPath
  while (current && !existsSync(current)) {
    const parent = resolve(current, '..')
    if (parent === current) break
    current = parent
  }
  return current
}
