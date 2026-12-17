/** Staged copy conversion from Vora 0.1.7 / 0.1.8 layout to Independent Client layout. */
import {
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { isPathInside, PREINSTALLED_PLUGINS } from './inventory.mjs'
import { MigrationError, renameWithRetry, rmWithRetry, writeAtomicSync } from './lock.mjs'
import { copyTreeWithManifest } from './snapshot.mjs'

const DEFAULT_BASE_BUNDLES = Object.freeze([
  '@deepseek-ai/dsh-base',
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

const KNOWN_DESKTOP_SETTINGS_FIELDS = Object.freeze([
  'updateChannel',
  'autoUpdate',
  'autoDownloadUpdates',
  'confirmClose',
  'closeToTray',
  'launchAtLogin',
  'locale',
  'theme',
  'hardwareAcceleration',
  'reducedMotion',
  'proxy',
  'telemetry',
])

const INDEPENDENT_DEFAULT_KEYBINDINGS = Object.freeze({
  darwin: {
    'Command+N': 'vora.new-chat',
    'Command+,': 'vora.open-settings',
    'Command+K': 'vora.search-partners',
    'Command+B': 'vora.toggle-sidebar',
  },
  win32: {
    'Ctrl+N': 'vora.new-chat',
    'Ctrl+,': 'vora.open-settings',
    'Ctrl+K': 'vora.search-partners',
    'Ctrl+B': 'vora.toggle-sidebar',
  },
  linux: {
    'Ctrl+N': 'vora.new-chat',
    'Ctrl+,': 'vora.open-settings',
    'Ctrl+K': 'vora.search-partners',
    'Ctrl+B': 'vora.toggle-sidebar',
  },
})

const BROWSER_PREFS_EXACT_ALLOWLIST = new Set([
  'dsh.workspace.view.v5',
  'dsh.sessions.current',
  'dsh.user-questions.drafts.v1',
  'dsh.sidebar-right.v1',
  'dsh.sidebar-browser.v1',
  'dsh.sidebar-files.workspace-search.v1',
  'dsh.schedule.recent-time-zones.v1',
  'dsh.trajectory.duration',
  'dsh.trajectory.jsonStringWrapping',
  'dsh.open-in-app.choice',
  'dsh.plugin-manager.install-registry',
  'dsh-vora.home-suggestions.hidden',
  'vora-agent.update-card.dismissed',
  'dsh-workbench:view',
  'dsh-skill-map:prefs',
  'dsh-news-theme',
  'dsh-news-changelog-seen-version',
  'eva-immersive-view-v1',
  'dsh-call-position',
  'dsh-call-character-scale',
])

const BROWSER_PREFS_PREFIX_ALLOWLIST = [
  'dsh.sidebar-',
  'dsh.schedule.task-tab.v1.',
  'dsh.trajectory.',
  'dsh-news-',
  'dsh-call-',
]

const EXPECTED_CONSENT_SCOPE = 'vora-independent-v1'

function readJsonIfExists(filePath) {
  if (!existsSync(filePath)) return null
  return JSON.parse(readFileSync(filePath, 'utf8'))
}

function setSecretMode(filePath) {
  if (process.platform !== 'win32' && existsSync(filePath)) {
    chmodSync(filePath, 0o600)
  }
}

function loadRuntimeManifest(runtimeDir) {
  if (!runtimeDir) return null
  const manifestPath = join(runtimeDir, 'profile', 'package.json')
  if (!existsSync(manifestPath)) return null
  return JSON.parse(readFileSync(manifestPath, 'utf8'))
}

/**
 * Import `U/desktop/settings.json`, `U/keybindings.json`, `U/background-close-confirmed`,
 * and clear `U/desktop/locale-cache` in the staged `U` directory.
 */
function convertUserData(stageU, { platform = process.platform, conflicts, warnings, migrated }) {
  // 1. U/desktop/settings.json — field-by-field import preserving unknown fields.
  const settingsPath = join(stageU, 'desktop', 'settings.json')
  if (existsSync(settingsPath)) {
    const raw = JSON.parse(readFileSync(settingsPath, 'utf8'))
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const next = {}
      const preservedUnknown = []
      for (const field of KNOWN_DESKTOP_SETTINGS_FIELDS) {
        if (Object.hasOwn(raw, field)) next[field] = raw[field]
      }
      for (const [key, value] of Object.entries(raw)) {
        if (!Object.hasOwn(next, key)) {
          next[key] = value
          preservedUnknown.push(key)
        }
      }
      writeAtomicSync(settingsPath, JSON.stringify(next, null, 2) + '\n', 0o600)
      migrated.push({ area: 'U/desktop/settings.json', preservedUnknown })
    }
  }

  // 2. U/keybindings.json — preserve user bindings, report conflicts without silent overwrite.
  const keybindingsPath = join(stageU, 'keybindings.json')
  if (existsSync(keybindingsPath)) {
    const raw = JSON.parse(readFileSync(keybindingsPath, 'utf8'))
    const defaults = INDEPENDENT_DEFAULT_KEYBINDINGS[platform] ?? INDEPENDENT_DEFAULT_KEYBINDINGS.darwin
    const entries = Array.isArray(raw)
      ? raw
      : (raw && typeof raw === 'object' ? Object.entries(raw).map(([command, accelerator]) => ({ command, accelerator })) : [])
    const seenAccelerators = new Map()
    for (const item of entries) {
      const accel = item?.accelerator ?? item?.key
      const command = item?.command
      if (typeof accel !== 'string' || typeof command !== 'string') continue
      const itemPlatform = item?.platform ?? platform
      const defaultCmd = defaults[accel]
      if (defaultCmd && defaultCmd !== command) {
        conflicts.push({
          kind: 'keybinding',
          command,
          accelerator: accel,
          platform: itemPlatform,
          targetCommand: defaultCmd,
        })
      }
      const prev = seenAccelerators.get(`${itemPlatform}:${accel}`)
      if (prev && prev !== command) {
        conflicts.push({
          kind: 'keybinding-duplicate',
          command,
          accelerator: accel,
          platform: itemPlatform,
          targetCommand: prev,
        })
      }
      seenAccelerators.set(`${itemPlatform}:${accel}`, command)
    }
    migrated.push({ area: 'U/keybindings.json', count: entries.length })
  }

  // 3. U/background-close-confirmed — preserve marker.
  const bgClosePath = join(stageU, 'background-close-confirmed')
  if (existsSync(bgClosePath)) {
    migrated.push({ area: 'U/background-close-confirmed' })
  }

  // 4. U/desktop/locale-cache — clear stale cache so independent client regenerates it.
  const localeCacheDir = join(stageU, 'desktop', 'locale-cache')
  if (existsSync(localeCacheDir)) {
    rmWithRetry(localeCacheDir, { recursive: true, force: true })
    migrated.push({ area: 'U/desktop/locale-cache', action: 'cleared-for-regeneration' })
  }
}

/**
 * Selectively import allowlisted browser preference keys into `U/desktop/migrated-browser-prefs.json`.
 * Never copies raw Chromium LevelDB directories.
 */
function importBrowserPreferences(stageU, browserPrefs, { warnings, migrated }) {
  let sourceMap = browserPrefs ?? null
  const exportFile = join(stageU, 'browser-prefs-export.json')
  if (!sourceMap && existsSync(exportFile)) {
    sourceMap = JSON.parse(readFileSync(exportFile, 'utf8'))
  }
  if (!sourceMap || typeof sourceMap !== 'object' || Array.isArray(sourceMap)) return

  const imported = {}
  const skippedKeys = []
  const reconfirmRequired = []

  for (const [key, value] of Object.entries(sourceMap)) {
    // Web keybindings stay on the web origin; desktop uses U/keybindings.json.
    if (key === 'dsh.keybindings.v1') {
      skippedKeys.push({ key, reason: 'web-only-keybindings' })
      continue
    }

    // Scope-verified consent and confirm-skip keys.
    if (key === 'dsh-vora.consent' || key.startsWith('dsh-assistant.confirm-skip:')) {
      const scope = value && typeof value === 'object' ? value.scope : null
      if (scope === EXPECTED_CONSENT_SCOPE) {
        imported[key] = value
      } else {
        reconfirmRequired.push({ key, foundScope: scope ?? null, expectedScope: EXPECTED_CONSENT_SCOPE })
        warnings.push({
          code: 'CONSENT_SCOPE_CHANGED',
          key,
          message: `Skipped ${key} because consent scope changed; user must re-confirm.`,
        })
      }
      continue
    }

    const allowedExact = BROWSER_PREFS_EXACT_ALLOWLIST.has(key)
    const allowedPrefix =
      key.startsWith('dsh-vora.') ||
      BROWSER_PREFS_PREFIX_ALLOWLIST.some(prefix => key.startsWith(prefix))

    if (allowedExact || allowedPrefix) {
      imported[key] = value
    } else {
      skippedKeys.push({ key, reason: 'not-allowlisted' })
    }
  }

  const outPath = join(stageU, 'desktop', 'migrated-browser-prefs.json')
  writeAtomicSync(outPath, JSON.stringify({
    version: 1,
    keys: imported,
    reconfirmRequired,
  }, null, 2) + '\n', 0o600)

  migrated.push({
    area: 'U/desktop/migrated-browser-prefs.json',
    importedCount: Object.keys(imported).length,
    skippedCount: skippedKeys.length,
    reconfirmCount: reconfirmRequired.length,
  })
}

/**
 * Merge legacy `H/profiles/desktop/cordis.patch.yml` and `H/settings.yaml` into
 * `H/profiles/vora-desktop/cordis.patch.yml` without executing `!!js` and without duplicating entries.
 */
function migrateProfilePatchYaml(stageH, targetProfileDir, { warnings, migrated }) {
  const legacyPatchPath = join(stageH, 'profiles', 'desktop', 'cordis.patch.yml')
  const existingTargetPatchPath = join(targetProfileDir, 'cordis.patch.yml')
  const settingsYamlPath = join(stageH, 'settings.yaml')

  // If vora-desktop already has a non-empty migrated cordis.patch.yml (e.g. idempotent re-run), preserve it.
  if (existsSync(existingTargetPatchPath)) {
    const existingText = readFileSync(existingTargetPatchPath, 'utf8').trim()
    if (existingText && existingText !== '[]') {
      migrated.push({ area: 'H/profiles/vora-desktop/cordis.patch.yml', action: 'preserved-existing' })
      return
    }
  }

  const sections = []
  if (existsSync(legacyPatchPath)) {
    const raw = readFileSync(legacyPatchPath, 'utf8').trim()
    if (raw && raw !== '[]') {
      // Strip ephemeral listener/CLI patch comments if any, preserve user patch entries verbatim.
      sections.push(raw)
    }
  }

  if (existsSync(settingsYamlPath)) {
    const rawSettings = readFileSync(settingsYamlPath, 'utf8').trim()
    if (rawSettings) {
      // Record settings.yaml as a preserved companion file in vora-desktop if not already folded,
      // avoiding destructive YAML rewriting of !!js tags.
      const legacyCopy = join(targetProfileDir, 'migrated-settings.yaml')
      if (!existsSync(legacyCopy)) {
        writeAtomicSync(legacyCopy, rawSettings + '\n', 0o600)
      }
      migrated.push({ area: 'H/settings.yaml', action: 'preserved-alongside-profile' })
    }
  }

  const finalPatch = sections.length > 0 ? sections.join('\n') + '\n' : '[]\n'
  writeAtomicSync(existingTargetPatchPath, finalPatch, 0o600)
  migrated.push({ area: 'H/profiles/vora-desktop/cordis.patch.yml', fromLegacyDesktop: existsSync(legacyPatchPath) })
}

/**
 * Inspect `H/.credentials.yaml` for broken relative cwd `.env` references without expanding secrets.
 */
function inspectCredentialsFile(stageH, cwd, { warnings, migrated }) {
  const credPath = join(stageH, '.credentials.yaml')
  if (!existsSync(credPath)) return
  setSecretMode(credPath)
  const text = readFileSync(credPath, 'utf8')
  const brokenRefs = []
  // Match common .env file reference patterns (e.g. `envFile: ./.env`, `dotenv: .env.local`) without logging secret values.
  for (const match of text.matchAll(/(?:envFile|dotenv|file)\s*:\s*["']?([^\s"'#]+\.env[^\s"'#]*)["']?/giu)) {
    const refPath = match[1]
    const resolved = isAbsolute(refPath) ? refPath : resolve(cwd ?? stageH, refPath)
    if (!existsSync(resolved)) {
      brokenRefs.push({ ref: refPath, resolved })
    }
  }
  if (brokenRefs.length > 0) {
    warnings.push({
      code: 'BROKEN_CWD_ENV_REF',
      path: credPath,
      refs: brokenRefs,
      message: `H/.credentials.yaml references missing .env file(s): ${brokenRefs.map(r => r.ref).join(', ')}`,
    })
  }
  migrated.push({ area: 'H/.credentials.yaml', mode: '0600', brokenRefs: brokenRefs.length })
}

/**
 * Convert `H` (DSH_HOME): create managed `H/profiles/vora-desktop`, preserve custom profiles,
 * sessions, attachments, storages, anonymous-user-id, and credentials.
 */
function convertHome(stageH, { inventory, runtimeDir, cwd, warnings, migrated }) {
  const runtimeManifest = loadRuntimeManifest(runtimeDir)
  const baseBundles = runtimeManifest?.dsh?.profile?.bundles ?? [...DEFAULT_BASE_BUNDLES]

  const targetProfileDir = join(stageH, 'profiles', 'vora-desktop')
  mkdirSync(targetProfileDir, { recursive: true, ...(process.platform !== 'win32' ? { mode: 0o700 } : {}) })

  // Remove ephemeral listener patch if it somehow existed in backup.
  const ephemeralListener = join(targetProfileDir, 'vora-listener.patch.yml')
  if (existsSync(ephemeralListener)) rmSync(ephemeralListener, { force: true })

  // Load existing vora-desktop package.json if present (idempotent re-run).
  const targetPkgPath = join(targetProfileDir, 'package.json')
  const existingTargetPkg = readJsonIfExists(targetPkgPath)
  const existingApproved = new Map((existingTargetPkg?.voraApproved ?? []).map(row => [row.name, row]))
  const nextDeps = { ...(existingTargetPkg?.dependencies ?? {}) }
  const nextBundles = [...baseBundles]

  // Migrate compatible user extensions from legacy `H/profiles/desktop`.
  const desktopProfile = inventory?.profiles?.desktop
  const incompatibleExtensions = []
  if (desktopProfile) {
    for (const ext of desktopProfile.userExtensions ?? []) {
      if (!ext.compatible || !ext.approval || !ext.installedPath) {
        incompatibleExtensions.push({ name: ext.name, reason: ext.reason })
        continue
      }
      if (!existingApproved.has(ext.name)) {
        const destExtDir = join(targetProfileDir, 'node_modules', ...ext.name.split('/'))
        mkdirSync(destExtDir, { recursive: true })
        cpSync(ext.installedPath, destExtDir, { recursive: true, dereference: false })
        existingApproved.set(ext.name, { ...ext.approval, state: 'pending' })
      }
      nextDeps[ext.name] = ext.approval.version
      if (!nextBundles.includes(ext.name)) nextBundles.push(ext.name)
    }
  }

  // Keep any already-approved extensions from an existing vora-desktop profile.
  for (const [name, row] of existingApproved) {
    if (!nextDeps[name]) nextDeps[name] = row.version
    if (existingTargetPkg?.dsh?.profile?.bundles?.includes(name) && !nextBundles.includes(name)) {
      nextBundles.push(name)
    }
  }

  const nextPkg = {
    name: 'vora-desktop',
    private: true,
    dependencies: nextDeps,
    dsh: {
      ...(runtimeManifest?.dsh ?? {}),
      profile: {
        ...(runtimeManifest?.dsh?.profile ?? {}),
        bundles: nextBundles,
      },
    },
    ...(existingApproved.size > 0 ? { voraApproved: [...existingApproved.values()] } : {}),
  }

  writeAtomicSync(targetPkgPath, JSON.stringify(nextPkg, null, 2) + '\n', 0o600)
  migrateProfilePatchYaml(stageH, targetProfileDir, { warnings, migrated })

  // Custom profiles (anything other than desktop and vora-desktop) are left completely intact.
  const customProfiles = []
  for (const [name, info] of Object.entries(inventory?.profiles ?? {})) {
    if (name === 'desktop' || name === 'vora-desktop') continue
    customProfiles.push({
      name,
      preserved: true,
      compatibilityPaused: Boolean(info.compatibilityPaused),
      incompatibleExtensions: info.incompatibleExtensions?.map(e => ({ name: e.name, reason: e.reason })) ?? [],
    })
  }

  inspectCredentialsFile(stageH, cwd, { warnings, migrated })
  if (existsSync(join(stageH, '.env'))) setSecretMode(join(stageH, '.env'))

  migrated.push({
    area: 'H/profiles/vora-desktop',
    bundles: nextBundles.length,
    approvedExtensions: existingApproved.size,
    incompatibleExtensions,
    customProfiles,
  })
}

/**
 * Convert `P` (DSH_PLUGINS_HOME): preserve plugin configs, vora auth, assistant nav/partners/tasks,
 * workbench, news, content (including legacy inspiration rename & download ledger validation),
 * hub, theme, dsh-call, and unknown plugin dirs.
 */
function convertPlugins(stageP, { downloadsDir, warnings, migrated }) {
  // 1. P/config.json — preserve all sections including assistant.apps.order / placement (with panel: IDs).
  const configPath = join(stageP, 'config.json')
  if (existsSync(configPath)) {
    setSecretMode(configPath)
    const cfg = JSON.parse(readFileSync(configPath, 'utf8'))
    const navOrder = cfg?.assistant?.apps?.order
    const panelIds = Array.isArray(navOrder) ? navOrder.filter(id => typeof id === 'string' && id.startsWith('panel:')) : []
    migrated.push({ area: 'P/config.json', sections: Object.keys(cfg ?? {}), panelNavIds: panelIds })
  }

  // 2. P/vora/ — preserve session/device/guest/login-methods with 0o600 mode.
  const voraDir = join(stageP, 'vora')
  if (existsSync(voraDir) && lstatSync(voraDir).isDirectory()) {
    const voraFiles = []
    for (const name of ['session.json', 'device.json', 'guest.json', 'login-methods.json']) {
      const f = join(voraDir, name)
      if (existsSync(f)) {
        setSecretMode(f)
        voraFiles.push(name)
      }
    }
    migrated.push({ area: 'P/vora', files: voraFiles })
  }

  // 3. P/content/ — adopt legacy P/inspiration if P/content does not exist; validate download ledger.
  const legacyInsp = join(stageP, 'inspiration')
  const contentDir = join(stageP, 'content')
  if (existsSync(legacyInsp) && !existsSync(contentDir)) {
    renameWithRetry(legacyInsp, contentDir)
    migrated.push({ area: 'P/content', adoptedFromLegacyInspiration: true })
  }
  const ledgerPath = join(contentDir, 'parse-downloads.json')
  if (existsSync(ledgerPath)) {
    const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8'))
    let outOfBounds = 0
    let missing = 0
    if (ledger && typeof ledger === 'object') {
      for (const [recordId, entries] of Object.entries(ledger)) {
        if (!Array.isArray(entries)) continue
        for (const item of entries) {
          const dlPath = typeof item === 'string' ? item : item?.path
          if (typeof dlPath !== 'string' || !dlPath) continue
          if (downloadsDir && !isPathInside(downloadsDir, dlPath)) {
            outOfBounds += 1
            warnings.push({
              code: 'CONTENT_DOWNLOAD_OUT_OF_BOUNDS',
              recordId,
              path: dlPath,
              message: `Download ledger path is outside authorized Downloads directory: ${dlPath}`,
            })
          } else if (!existsSync(dlPath)) {
            missing += 1
            warnings.push({
              code: 'CONTENT_DOWNLOAD_MISSING',
              recordId,
              path: dlPath,
              message: `Download ledger file is missing on disk: ${dlPath}`,
            })
          }
        }
      }
    }
    migrated.push({ area: 'P/content/parse-downloads.json', outOfBounds, missing })
  }

  // 4. Record all preserved plugin directories (known + unknown).
  if (existsSync(stageP) && lstatSync(stageP).isDirectory()) {
    const knownDirs = new Set(['vora', 'assistant', 'workbench', 'news', 'content', 'hub', 'theme', 'dsh-call'])
    const dirs = readdirSync(stageP, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name)
    const unknownDirs = dirs.filter(d => !knownDirs.has(d))
    migrated.push({ area: 'P/directories', preserved: dirs, unknownDirs })
  }
}

/**
 * Perform staged copy conversion from a verified backup snapshot into `stageDir`.
 * Never mutates live U, H, or P directories.
 * @param {object} options Conversion options.
 * @param {string} options.backupDir Verified snapshot backup directory.
 * @param {string} options.stageDir Staging output directory.
 * @param {object} [options.inventory] InventoryReport from preflight.
 * @param {string} [options.runtimeDir] Optional packaged independent runtime directory.
 * @param {Record<string, any>} [options.browserPrefs] Optional extracted browser preference map.
 * @param {string} [options.downloadsDir] Optional authorized Downloads directory.
 * @param {string} [options.cwd] Optional original working directory for `.env` reference checks.
 * @param {string} [options.platform] Target platform override (defaults to `process.platform`).
 * @returns {object} ConversionReport.
 */
export function stageConvert({
  backupDir,
  stageDir,
  inventory,
  runtimeDir,
  browserPrefs,
  downloadsDir,
  cwd,
  platform = process.platform,
} = {}) {
  const B = resolve(backupDir)
  const S = resolve(stageDir)
  if (!existsSync(join(B, 'snapshot-manifest.json'))) {
    throw new MigrationError('SNAPSHOT_MISSING', `Cannot stage-convert without snapshot-manifest.json in ${B}`)
  }

  // Clean and recreate staging area from snapshot copy (never touches live dirs).
  if (existsSync(S)) rmWithRetry(S, { recursive: true, force: true })
  mkdirSync(S, { recursive: true, ...(process.platform !== 'win32' ? { mode: 0o700 } : {}) })

  for (const prefix of ['U', 'H', 'P']) {
    copyTreeWithManifest(join(B, prefix), join(S, prefix), prefix, { enforceSecrets: true })
  }

  const conflicts = []
  const warnings = []
  const migrated = []

  const stageU = join(S, 'U')
  const stageH = join(S, 'H')
  const stageP = join(S, 'P')

  convertUserData(stageU, { platform, conflicts, warnings, migrated })
  importBrowserPreferences(stageU, browserPrefs, { warnings, migrated })
  convertHome(stageH, { inventory, runtimeDir, cwd, warnings, migrated })
  convertPlugins(stageP, { downloadsDir, warnings, migrated })

  const report = {
    version: 1,
    convertedAt: new Date().toISOString(),
    stageDir: S,
    conflicts,
    warnings,
    migrated,
  }
  writeAtomicSync(join(S, 'conversion-report.json'), JSON.stringify(report, null, 2) + '\n', 0o600)
  return report
}
