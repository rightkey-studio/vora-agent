#!/usr/bin/env node
/**
 * Offline verifier for packaged Vora Agent installers, archives, and unpacked app bundles.
 *
 * Inspects artifacts without executing any code from the target under test:
 * - Zero official DSH UI packages, assets, module loaders, or CSS variables in `app/` or `app.asar`
 * - Every module reachable from the app's process entries resolves its imports inside the package
 * - Full runtime audit via `verify.mjs` plus deterministic SHA-256 digest verification against
 *   both `runtime/runtime.json` and `app/apps/host/protocol.json`
 * - Required native binaries, executable bits, licenses, and platform pruning
 * - The update manifest (`manifest-<platform>-<arch>.json`), legacy update channel metadata (`nightly(-mac).yml`),
 *   blockmaps, and checksum manifests
 * - Optional macOS signature and notarization verification and offline `desktop-test.mjs` boot smoke
 *
 * Usage:
 *   node vora/independent/verify-installer.mjs <path> [--require-signed] [--require-notarized] [--run-boot-smoke]
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'
import { gunzipSync } from 'node:zlib'
import yaml from 'js-yaml'
import { parseUpdateManifest } from '../apps/desktop/update-manifest.mjs'
import { PRODUCT_NAME } from './brand.mjs'
import { speechProgramOf } from './speech-program.mjs'
import { moduleSpecifiers } from './check-app-boundary.mjs'
import { verifyNotarized } from './notarize.mjs'
import { verify as verifyRuntime } from './verify.mjs'

const FORBIDDEN_APP_PATH = /(?:^|\/)(?:@deepseek-ai\/(?:dsh-client-(?!connection(?:\/|$)|file-upload(?:\/|$))[^/]+|dsh-web-app|dsh-host-frontend-static|dsh-cordis-client-runner)|(?:lib|dsh)\/client(?:\.browser)?\.js(?:\.map)?|boot-page\.module\.css|client\.browser\.js)(?:\/|$)/iu
const FORBIDDEN_APP_CONTENT = /window\.__ModuleLoader__|__ModuleLoader__|window\.__DSH_BOOT__|@deepseek-ai\/dsh-client-(?!connection\b|file-upload\b)|--(?:dsw|dsh|sdsh)-|data-dsh-/u
const TEXT_SCAN_EXT = /\.(?:[cm]?js|html?|css|json|ya?ml)$/iu
/**
 * Payload files whose source holds official UI markers as detection patterns, not references: the migration
 * inventory reports user plugins that ship an official UI and never loads them.
 */
const UI_DETECTOR_FILES = new Set(['packages/migration/inventory.mjs'])
const CLIENT_LICENSES = [
  'apps/client/NOTICE',
  'apps/client/Apache-2.0.txt',
  'apps/client/Hugeicons-LICENSE.md',
  'apps/client/live2d-studio-LICENSE.txt',
  'apps/client/assets/GoogleSansFlex-OFL.txt',
  'apps/client/assets/IBMPlexMono-OFL.txt',
]
/** Modules that Electron, `fork`, `spawn`, or `new Worker` loads by path, so no import statement leads to them. */
const PROCESS_ENTRIES = [
  'apps/desktop/main.mjs',
  'apps/desktop/preload.cjs',
  'apps/host/child.mjs',
  'packages/app-skills/scan-worker.js',
  'packages/migration/index.mjs',
]
const TAR_BIN = process.platform === 'win32'
  ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
  : 'tar'

function sha256Buffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

function sha256File(filePath) {
  return sha256Buffer(readFileSync(filePath))
}

function sha512Base64File(filePath) {
  return createHash('sha512').update(readFileSync(filePath)).digest('base64')
}

function inside(root, candidate) {
  const rel = relative(root, candidate)
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep)
}

/**
 * Parse an Electron ASAR archive in read-only mode without loading or executing its contents.
 * @param {string} asarPath Path to `app.asar`.
 * @returns {{ files: Map<string, { size: number, unpacked: boolean, read: () => Buffer }> }}
 */
export function readAsarArchive(asarPath) {
  const buffer = readFileSync(asarPath)
  if (buffer.length < 16) {
    throw new Error(`Corrupt ASAR archive (truncated header): ${asarPath}`)
  }
  const sizeFieldLength = buffer.readUInt32LE(0)
  const headerPickleSize = buffer.readUInt32LE(4)
  const headerStringPickleSize = buffer.readUInt32LE(8)
  const headerStringLength = buffer.readUInt32LE(12)
  const dataOffset = 8 + headerPickleSize
  if (sizeFieldLength !== 4 || headerPickleSize < 8 || headerStringPickleSize < headerStringLength || dataOffset > buffer.length || 16 + headerStringLength > buffer.length) {
    throw new Error(`Corrupt ASAR archive (invalid pickle bounds): ${asarPath}`)
  }
  let header
  try {
    header = JSON.parse(buffer.subarray(16, 16 + headerStringLength).toString('utf8'))
  } catch (error) {
    throw new Error(`Corrupt ASAR archive (invalid JSON header): ${asarPath}: ${error.message}`)
  }
  if (!header || typeof header !== 'object' || !header.files || typeof header.files !== 'object') {
    throw new Error(`Corrupt ASAR archive (missing files tree): ${asarPath}`)
  }

  const files = new Map()
  function walk(node, prefix) {
    for (const [name, entry] of Object.entries(node)) {
      if (name === '.' || name === '..' || name.includes('/') || name.includes('\\')) {
        throw new Error(`Corrupt ASAR archive (invalid entry name "${name}"): ${asarPath}`)
      }
      const rel = prefix ? `${prefix}/${name}` : name
      if (entry && typeof entry === 'object' && entry.files && typeof entry.files === 'object') {
        walk(entry.files, rel)
        continue
      }
      if (!entry || typeof entry !== 'object' || typeof entry.size !== 'number' || entry.size < 0) {
        throw new Error(`Corrupt ASAR archive (invalid file entry "${rel}"): ${asarPath}`)
      }
      const unpacked = entry.unpacked === true
      if (unpacked) {
        files.set(rel, {
          size: entry.size,
          unpacked: true,
          read: () => readFileSync(join(`${asarPath}.unpacked`, ...rel.split('/'))),
        })
        continue
      }
      const offset = Number(entry.offset)
      if (!Number.isSafeInteger(offset) || offset < 0 || dataOffset + offset + entry.size > buffer.length) {
        throw new Error(`Corrupt ASAR archive (entry "${rel}" exceeds archive bounds): ${asarPath}`)
      }
      files.set(rel, {
        size: entry.size,
        unpacked: false,
        read: () => buffer.subarray(dataOffset + offset, dataOffset + offset + entry.size),
      })
    }
  }
  walk(header.files, '')
  return { files }
}

/**
 * Recompute the deterministic SHA-256 digest of a standalone runtime directory (matching `build.mjs`).
 * @param {string} runtimeDir Runtime root directory.
 * @returns {string} Hex SHA-256 digest.
 */
export function computeRuntimeDigest(runtimeDir) {
  const root = realpathSync(runtimeDir)
  const hash = createHash('sha256')
  const entries = readdirSync(root, { recursive: true }).sort()
  for (const rel of entries) {
    const normalized = rel.split(sep).join('/')
    if (normalized === 'runtime.json') continue
    const file = join(root, rel)
    const stat = lstatSync(file)
    if (stat.isDirectory()) continue
    assert.ok(stat.isFile(), `Unexpected non-file in runtime: ${file}`)
    hash.update(normalized + '\0' + sha256File(file))
  }
  return hash.digest('hex')
}

/**
 * Verify that platform-specific native directories contain no foreign platform binaries or build scripts.
 * @param {string} runtimeDir Runtime root.
 * @param {'mac-arm64' | 'mac-x64' | 'win-x64'} target Expected target.
 */
export function verifyPlatformPruning(runtimeDir, target, resourcesDir = dirname(runtimeDir)) {
  const expectedTuple = target === 'mac-arm64'
    ? 'darwin-arm64'
    : target === 'mac-x64'
      ? 'darwin-x64'
      : 'win32-x64'
  const foreignTuples = ['darwin-arm64', 'darwin-x64', 'win32-x64', 'win32-arm64', 'linux-x64', 'linux-arm64']
    .filter(tuple => tuple !== expectedTuple)

  const ptyPrebuilds = join(runtimeDir, 'node_modules', 'node-pty', 'prebuilds')
  if (existsSync(ptyPrebuilds)) {
    for (const entry of readdirSync(ptyPrebuilds)) {
      if (entry !== expectedTuple) {
        throw new Error(`Platform pruning violation: unexpected node-pty prebuild "${entry}" for ${target}`)
      }
    }
  }

  for (const scope of [
    join(runtimeDir, 'node_modules', '@deepseek-ai'),
    join(runtimeDir, 'node_modules', '@vscode'),
  ]) {
    if (!existsSync(scope)) continue
    for (const entry of readdirSync(scope)) {
      for (const foreign of foreignTuples) {
        if (entry.endsWith(`-${foreign}`)) {
          throw new Error(`Platform pruning violation: foreign package "${entry}" in ${target}`)
        }
      }
    }
  }

  for (const [label, contentNative] of [
    ['apps/content/native', join(resourcesDir, 'apps', 'content', 'native')],
    ['dsh-content/native', join(runtimeDir, 'profile', 'node_modules', '@dsh-plugins', 'dsh-content', 'native')],
  ]) {
    if (!existsSync(contentNative)) continue
    for (const rel of readdirSync(contentNative, { recursive: true })) {
      const normalized = rel.split(sep).join('/')
      if (/(?:^|\/)build(?:-parse)?\.m?js$/u.test(normalized)) {
        throw new Error(`Platform pruning violation: unpruned build script "${normalized}" in ${label}`)
      }
      for (const foreign of foreignTuples) {
        if (normalized.includes(foreign)) {
          throw new Error(`Platform pruning violation: foreign native artifact "${normalized}" in ${target}`)
        }
      }
    }
  }
}

/**
 * Load all entries from an unpacked `app/` directory or packed `app.asar`.
 * @param {string} resourcesDir Path to `Contents/Resources` or `resources`.
 * @returns {{ mode: 'asar' | 'dir', files: Map<string, { size: number, read: () => Buffer }> }}
 */
function loadAppPayload(resourcesDir) {
  const asarPath = join(resourcesDir, 'app.asar')
  const appDir = join(resourcesDir, 'app')
  if (existsSync(asarPath) && statSync(asarPath).isFile()) {
    return { mode: 'asar', files: readAsarArchive(asarPath).files }
  }
  if (existsSync(appDir) && statSync(appDir).isDirectory()) {
    const root = realpathSync(appDir)
    const files = new Map()
    function visit(dir) {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name)
        if (entry.isSymbolicLink()) {
          assert.ok(inside(root, realpathSync(full)), `External link in app: ${full}`)
          continue
        }
        if (entry.isDirectory()) {
          visit(full)
          continue
        }
        assert.ok(entry.isFile(), `Unexpected file type in app: ${full}`)
        const rel = relative(root, full).split(sep).join('/')
        files.set(rel, {
          size: statSync(full).size,
          read: () => readFileSync(full),
        })
      }
    }
    visit(root)
    return { mode: 'dir', files }
  }
  throw new Error(`Missing app payload (expected app.asar or app/ in ${resourcesDir})`)
}

/**
 * Reject official DSH UI packages, module loaders, and CSS variables in the app payload.
 * @param {Map<string, { read: () => Buffer }>} files App payload keyed by POSIX path.
 */
export function verifyNoOfficialUi(files) {
  for (const [rel, entry] of files) {
    if (FORBIDDEN_APP_PATH.test(rel)) {
      throw new Error(`Official UI leak in app payload path: ${rel}`)
    }
    if (TEXT_SCAN_EXT.test(rel)) {
      const text = entry.read().toString('utf8')
      if (!UI_DETECTOR_FILES.has(rel) && FORBIDDEN_APP_CONTENT.test(text)) {
        throw new Error(`Official UI reference in app payload file: ${rel}`)
      }
    }
  }
}

/** The package a bare specifier names, and the subpath into it. */
const splitSpecifier = specifier => /^((?:@[^/]+\/)?[^/]+)(\/.*)?$/u.exec(specifier).slice(1)

function exportTarget(target, conditions) {
  if (!target || typeof target === 'string') return target
  for (const [key, value] of Object.entries(target)) {
    if (key !== 'default' && !conditions.includes(key)) continue
    const found = exportTarget(value, conditions)
    if (found) return found
  }
}

/** Find a package's file for a bare specifier in the payload. `exports` subpath patterns are not supported. */
function resolvePackage(files, importer, specifier, conditions) {
  const [name, subpath = ''] = splitSpecifier(specifier)
  for (let dir = posix.dirname(importer); ; dir = posix.dirname(dir)) {
    const root = posix.join(dir, 'node_modules', name)
    const manifest = files.get(`${root}/package.json`)
    if (manifest) {
      const { exports, main = 'index.js' } = JSON.parse(manifest.read().toString('utf8'))
      if (exports === undefined) return posix.join(root, subpath || main)
      const bySubpath = typeof exports === 'object' && Object.keys(exports).every(key => key.startsWith('.'))
      const target = exportTarget(bySubpath ? exports[`.${subpath}`] : subpath ? undefined : exports, conditions)
      return target && posix.join(root, target)
    }
    if (dir === '.') return
  }
}

function isCommonJs(files, rel) {
  if (!rel.endsWith('.js')) return rel.endsWith('.cjs')
  for (let dir = posix.dirname(rel); ; dir = posix.dirname(dir)) {
    const manifest = files.get(posix.join(dir, 'package.json'))
    if (manifest) return JSON.parse(manifest.read().toString('utf8')).type !== 'module'
    if (dir === '.') return true
  }
}

/**
 * Follow literal imports from every process entry and require each one to resolve inside the packaged app. The
 * payload is checked by path, so a package that only a parent directory of the build output provides is reported.
 * ES modules call `require` through `createRequire`, usually anchored at the runtime, so there a bare name may
 * also come from `runtime/node_modules`, and a relative path has no statically known base and is skipped.
 * @param {Map<string, { read: () => Buffer }>} files App payload keyed by POSIX path.
 * @param {string} runtimeDir Packaged runtime directory.
 * @returns {number} Number of modules checked.
 */
export function verifyModuleImports(files, runtimeDir) {
  const missing = PROCESS_ENTRIES.filter(entry => !files.has(entry)).map(entry => `process entry ${entry}`)
  const reachable = new Set(PROCESS_ENTRIES.filter(entry => files.has(entry)))
  for (const importer of reachable) {
    if (!/\.[cm]?js$/u.test(importer)) continue
    const commonJs = isCommonJs(files, importer)
    for (const { rule, specifier } of moduleSpecifiers(files.get(importer).read().toString('utf8'))) {
      if (isBuiltin(specifier) || (specifier === 'electron' && importer.startsWith('apps/desktop/'))) continue
      const required = rule === 'cjs-require'
      const local = /^\.{1,2}\//u.test(specifier)
      if (required && !commonJs) {
        if (local || existsSync(join(runtimeDir, 'node_modules', splitSpecifier(specifier)[0], 'package.json'))) continue
      }
      const target = local
        ? posix.join(posix.dirname(importer), specifier)
        : resolvePackage(files, importer, specifier, ['node', required ? 'require' : 'import'])
      const candidates = !target ? [] : local && !required ? [target] : [target, `${target}.js`, `${target}.json`, `${target}/index.js`]
      const found = candidates.find(candidate => files.has(candidate))
      if (found) reachable.add(found)
      else missing.push(`${importer} -> ${specifier}`)
    }
  }
  if (missing.length > 0) throw new Error(`Unresolvable modules in app payload:\n${missing.map(item => `  - ${item}`).join('\n')}`)
  return reachable.size
}

/**
 * Require the recognizer process, its library, the native files and the speech program of `target`, all outside the archive,
 * and none of them with espeak-ng inside: its GPL-3.0 would extend to the app (speech-library.mjs).
 * @param {Map<string, { unpacked?: boolean, read: () => Buffer }>} files App payload keyed by POSIX path.
 * @param {'asar' | 'dir'} mode How the payload is packed.
 * @param {string} target Target identifier.
 */
export function verifySpeechEngine(files, mode, target) {
  const native = { 'mac-arm64': 'sherpa-onnx-darwin-arm64', 'mac-x64': 'sherpa-onnx-darwin-x64', 'win-x64': 'sherpa-onnx-win-x64' }
  const binaries = ['sherpa-onnx.node']
  if (target === 'win-x64') binaries.push('sherpa-onnx-c-api.dll', 'onnxruntime.dll')
  const required = binaries.map(name => `node_modules/${native[target]}/${name}`)
  for (const rel of ['packages/speech/worker.mjs', 'node_modules/sherpa-onnx-node/package.json', ...required, speechProgramOf(target)].filter(Boolean)) {
    const entry = files.get(rel)
    assert.ok(entry, `Missing speech file: ${rel}`)
    assert.ok(mode === 'dir' || entry.unpacked, `Speech file inside app.asar cannot be loaded: ${rel}`)
  }
  for (const [rel, entry] of files) {
    if (!rel.startsWith(`node_modules/${native[target]}/`) && !rel.startsWith('packages/speech/bin/')) continue
    const data = entry.read()
    if (required.includes(rel)) assert.ok(data.length > 0, `Empty speech binary: ${rel}`)
    assert.ok(!data.includes('espeak-ng'), `GPL-3.0 code (espeak-ng) in ${rel}; build it without speech synthesis, see independent/speech-library.mjs`)
  }
  for (const name of Object.values(native)) {
    assert.ok(name === native[target] || !files.has(`node_modules/${name}/package.json`), `Platform pruning violation: foreign package "${name}" in ${target}`)
  }
}

/**
 * Scan the packaged app payload for zero official DSH UI leakage, protocol digest match, and licenses.
 * @param {string} resourcesDir Resources directory.
 * @param {object} runtimeIdentity Parsed `runtime/runtime.json`.
 * @returns {{ mode: 'asar' | 'dir', fileCount: number, moduleCount: number, version: string }}
 */
function verifyAppPayload(resourcesDir, runtimeIdentity) {
  const { mode, files } = loadAppPayload(resourcesDir)
  assert.ok(files.size > 0, `Empty app payload in ${resourcesDir}`)

  verifyNoOfficialUi(files)

  const pkgEntry = files.get('package.json')
  assert.ok(pkgEntry, 'Missing app package.json')
  const pkg = JSON.parse(pkgEntry.read().toString('utf8'))
  assert.equal(typeof pkg.main, 'string', 'Missing app package.json main entry')
  assert.ok(files.has(pkg.main.replace(/^\.\//u, '')), `Missing main entry "${pkg.main}" in app payload`)

  const protocolEntry = files.get('apps/host/protocol.json')
  assert.ok(protocolEntry, 'Missing apps/host/protocol.json in app payload')
  const protocol = JSON.parse(protocolEntry.read().toString('utf8'))
  assert.equal(protocol.engine, runtimeIdentity.upstream.commit, 'Protocol engine commit mismatch with runtime.json')
  assert.equal(protocol.digest, runtimeIdentity.sha256, 'Protocol runtime digest mismatch with runtime.json')

  for (const ext of ['html', 'css', 'mjs']) {
    const name = 'apps/client/startup.' + ext
    assert.ok(files.get(name)?.size > 0, 'Missing startup resource: ' + name)
  }
  for (const license of CLIENT_LICENSES) {
    const entry = files.get(license)
    assert.ok(entry && entry.size > 0, `Missing required client license/notice: ${license}`)
  }

  const moduleCount = verifyModuleImports(files, join(resourcesDir, 'runtime'))
  verifySpeechEngine(files, mode, runtimeIdentity.target)

  return { mode, fileCount: files.size, moduleCount, version: String(pkg.version ?? '') }
}

/**
 * Verify an unpacked macOS `.app` bundle or Windows application directory.
 * @param {string} appRoot Path to `Vora Agent.app` or unpacked Windows app dir.
 * @param {{ requireSigned?: boolean, requireNotarized?: boolean, skipDigestRecompute?: boolean }} [options]
 */
export function verifyAppBundle(appRoot, options = {}) {
  const root = realpathSync(appRoot)
  const isMac = root.endsWith('.app') || existsSync(join(root, 'Contents', 'Info.plist'))
  const resourcesDir = isMac ? join(root, 'Contents', 'Resources') : join(root, 'resources')
  const runtimeDir = join(resourcesDir, 'runtime')
  assert.ok(existsSync(runtimeDir) && statSync(runtimeDir).isDirectory(), `Missing runtime directory: ${runtimeDir}`)

  const runtimeJsonPath = join(runtimeDir, 'runtime.json')
  assert.ok(existsSync(runtimeJsonPath), `Missing runtime.json: ${runtimeJsonPath}`)
  const runtimeIdentity = JSON.parse(readFileSync(runtimeJsonPath, 'utf8'))

  if (isMac) {
    assert.ok(runtimeIdentity.target === 'mac-arm64' || runtimeIdentity.target === 'mac-x64',
      `macOS bundle has incompatible runtime target: ${runtimeIdentity.target}`)
    const plistPath = join(root, 'Contents', 'Info.plist')
    assert.ok(existsSync(plistPath), `Missing macOS Info.plist: ${plistPath}`)
    const plist = readFileSync(plistPath, 'utf8')
    assert.ok(plist.includes(PRODUCT_NAME), `Info.plist missing product name "${PRODUCT_NAME}"`)
    const executable = join(root, 'Contents', 'MacOS', PRODUCT_NAME)
    const execStat = statSync(executable)
    assert.ok(execStat.isFile() && execStat.size > 0, `Missing macOS executable: ${executable}`)
    if (process.platform !== 'win32') {
      assert.ok((execStat.mode & 0o111) !== 0, `macOS executable lacks +x mode: ${executable}`)
    }
  } else {
    assert.equal(runtimeIdentity.target, 'win-x64', `Windows directory has incompatible runtime target: ${runtimeIdentity.target}`)
    for (const exePath of [join(root, `${PRODUCT_NAME}.exe`), join(resourcesDir, 'windows-update.exe')]) {
      const exeStat = statSync(exePath, { throwIfNoEntry: false })
      assert.ok(exeStat?.isFile() && exeStat.size > 0, `Missing Windows executable: ${exePath}`)
    }
  }

  const runtimeAudit = verifyRuntime(runtimeDir)
  verifyPlatformPruning(runtimeDir, runtimeIdentity.target, resourcesDir)

  let computedDigest = runtimeIdentity.sha256
  if (!options.skipDigestRecompute) {
    computedDigest = computeRuntimeDigest(runtimeDir)
    assert.equal(computedDigest, runtimeIdentity.sha256,
      `Runtime SHA-256 digest mismatch (tampered runtime): expected ${runtimeIdentity.sha256}, computed ${computedDigest}`)
  }

  const appAudit = verifyAppPayload(resourcesDir, runtimeIdentity)

  let signatureVerified = false
  if (isMac && options.requireSigned) {
    if (process.platform !== 'darwin') {
      throw new Error('macOS signature verification requires macOS (codesign)')
    }
    execFileSync('codesign', ['--verify', '--deep', '--strict', root], { stdio: 'pipe', windowsHide: true })
    signatureVerified = true
  }
  if (isMac && options.requireNotarized) verifyNotarized(root)

  return {
    ok: true,
    kind: isMac ? 'mac-app' : 'win-dir',
    target: runtimeIdentity.target,
    version: appAudit.version,
    appMode: appAudit.mode,
    appFiles: appAudit.fileCount,
    appModules: appAudit.moduleCount,
    runtimeFiles: runtimeAudit.files,
    runtimePackages: runtimeAudit.packages,
    plugins: runtimeAudit.plugins,
    runtimeSha256: computedDigest,
    signatureVerified,
  }
}

/**
 * Verify an electron-updater channel YAML file (`nightly-mac.yml` or `nightly.yml`) against artifacts on disk.
 * @param {string} ymlPath Path to channel YAML file.
 * @returns {{ version: string, files: string[] }}
 */
export function verifyChannelMetadata(ymlPath) {
  const dir = resolve(ymlPath, '..')
  let parsed
  try {
    parsed = yaml.load(readFileSync(ymlPath, 'utf8'), { schema: yaml.JSON_SCHEMA })
  } catch (error) {
    throw new Error(`Invalid update channel YAML ${ymlPath}: ${error.message}`)
  }
  assert.ok(parsed && typeof parsed === 'object' && !Array.isArray(parsed), `Invalid channel YAML root: ${ymlPath}`)
  assert.equal(typeof parsed.version, 'string', `Missing version in ${ymlPath}`)
  assert.equal(typeof parsed.path, 'string', `Missing path in ${ymlPath}`)
  assert.equal(typeof parsed.sha512, 'string', `Missing sha512 in ${ymlPath}`)

  const primaryPath = join(dir, parsed.path)
  assert.ok(existsSync(primaryPath), `Channel YAML references missing primary file: ${parsed.path}`)
  assert.equal(sha512Base64File(primaryPath), parsed.sha512, `SHA-512 mismatch for ${parsed.path}`)

  const checked = new Set([parsed.path])
  if (Array.isArray(parsed.files)) {
    for (const item of parsed.files) {
      assert.equal(typeof item?.url, 'string', `Invalid file entry in ${ymlPath}`)
      const filePath = join(dir, item.url)
      assert.ok(existsSync(filePath), `Channel YAML references missing file: ${item.url}`)
      if (typeof item.size === 'number') {
        assert.equal(statSync(filePath).size, item.size, `Byte size mismatch for ${item.url}`)
      }
      if (typeof item.sha512 === 'string') {
        assert.equal(sha512Base64File(filePath), item.sha512, `SHA-512 mismatch for ${item.url}`)
      }
      checked.add(item.url)
    }
  }
  return { version: parsed.version, files: [...checked] }
}

/**
 * Verify an update manifest written by the packager against the files beside it, which it names by file name.
 * @param {string} manifestPath Path to `manifest-<platform>-<arch>.json`.
 * @returns {{ version: string, minimumVersion: string, files: string[] }}
 */
export function verifyUpdateManifest(manifestPath) {
  const dir = resolve(manifestPath, '..')
  const manifest = parseUpdateManifest(readFileSync(manifestPath, 'utf8'))
  const files = new Set()
  for (const [field, entry] of [['package', manifest.package], ['installer', manifest.installer]]) {
    assert.equal(basename(entry.url), entry.url, `${field}.url in ${manifestPath} must name a file beside it`)
    const filePath = join(dir, entry.url)
    assert.ok(existsSync(filePath), `Update manifest references missing file: ${entry.url}`)
    assert.equal(statSync(filePath).size, entry.size, `Byte size mismatch for ${entry.url}`)
    assert.equal(sha256File(filePath), entry.sha256, `SHA-256 mismatch for ${entry.url}`)
    files.add(entry.url)
  }
  return { version: manifest.version, minimumVersion: manifest.minimumVersion, files: [...files] }
}

/**
 * Verify a `.blockmap` file is a valid non-empty gzip JSON document.
 * @param {string} blockmapPath Path to `.blockmap`.
 */
export function verifyBlockmap(blockmapPath) {
  const raw = readFileSync(blockmapPath)
  assert.ok(raw.length > 10, `Empty or truncated blockmap: ${blockmapPath}`)
  let decoded
  try {
    decoded = JSON.parse(gunzipSync(raw).toString('utf8'))
  } catch (error) {
    throw new Error(`Corrupt blockmap ${blockmapPath}: ${error.message}`)
  }
  assert.ok(decoded && typeof decoded === 'object' && Array.isArray(decoded.files),
    `Invalid blockmap structure: ${blockmapPath}`)
}

/**
 * Verify `checksums.json` and/or `SHA256SUMS.txt` in an artifacts directory.
 * @param {string} dir Artifacts directory.
 * @returns {number} Number of checksum entries verified.
 */
export function verifyChecksumFiles(dir) {
  let count = 0
  const checksumsJson = join(dir, 'checksums.json')
  if (existsSync(checksumsJson)) {
    const doc = JSON.parse(readFileSync(checksumsJson, 'utf8'))
    assert.ok(Array.isArray(doc.files) && doc.files.length > 0, `Empty checksums.json in ${dir}`)
    for (const entry of doc.files) {
      const target = join(dir, entry.file)
      assert.ok(existsSync(target), `checksums.json references missing file: ${entry.file}`)
      assert.equal(statSync(target).size, entry.size, `Size mismatch in checksums.json for ${entry.file}`)
      assert.equal(sha256File(target), entry.sha256, `SHA-256 mismatch in checksums.json for ${entry.file}`)
      if (entry.sha512) {
        assert.equal(sha512Base64File(target), entry.sha512, `SHA-512 mismatch in checksums.json for ${entry.file}`)
      }
      count++
    }
  }
  const sha256Sums = join(dir, 'SHA256SUMS.txt')
  if (existsSync(sha256Sums)) {
    const lines = readFileSync(sha256Sums, 'utf8').split(/\r?\n/u).filter(Boolean)
    assert.ok(lines.length > 0, `Empty SHA256SUMS.txt in ${dir}`)
    for (const line of lines) {
      const match = /^([0-9a-f]{64})  (.+)$/u.exec(line)
      assert.ok(match, `Malformed SHA256SUMS.txt line: ${line}`)
      const [, expected, filename] = match
      const target = join(dir, filename)
      assert.ok(existsSync(target), `SHA256SUMS.txt references missing file: ${filename}`)
      assert.equal(sha256File(target), expected, `SHA-256 mismatch in SHA256SUMS.txt for ${filename}`)
      count++
    }
  }
  return count
}

/**
 * Extract a `.zip` archive into an isolated temp directory and verify the contained app bundle.
 * @param {string} zipPath Path to `.zip` archive.
 * @param {{ requireSigned?: boolean, requireNotarized?: boolean, skipDigestRecompute?: boolean }} [options]
 */
export function verifyZipArchive(zipPath, options = {}) {
  const tempDir = mkdtempSync(join(tmpdir(), 'vora-verify-zip-'))
  try {
    try {
      if (process.platform === 'darwin') {
        execFileSync('ditto', ['-xk', zipPath, tempDir], { stdio: 'pipe', windowsHide: true })
      } else {
        execFileSync(TAR_BIN, ['-xf', zipPath, '-C', tempDir], { stdio: 'pipe', windowsHide: true })
      }
    } catch (error) {
      throw new Error(`Corrupt archive ${zipPath}: ${error.message}`)
    }
    const entries = readdirSync(tempDir)
    const appBundle = entries.find(name => name.endsWith('.app'))
    const target = appBundle ? join(tempDir, appBundle) : tempDir
    if (!appBundle && !existsSync(join(target, `${PRODUCT_NAME}.exe`))) {
      throw new Error(`Corrupt archive ${zipPath}: contains neither .app bundle nor ${PRODUCT_NAME}.exe`)
    }
    const result = verifyAppBundle(target, options)
    return { ...result, kind: 'zip-archive', archive: basename(zipPath) }
  } finally {
    rmSync(tempDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
  }
}

/**
 * Verify a packaged Vora Agent output: an unpacked `.app`, Windows unpacked directory,
 * `.zip` archive, or an artifacts output directory containing installers and metadata.
 * @param {string} targetPath Path to verify.
 * @param {{ requireSigned?: boolean, requireNotarized?: boolean, runBootSmoke?: boolean, skipDigestRecompute?: boolean }} [options]
 */
export function verifyInstaller(targetPath, options = {}) {
  const resolved = resolve(targetPath)
  assert.ok(existsSync(resolved), `Verification target does not exist: ${resolved}`)
  const stat = statSync(resolved)

  if (stat.isFile()) {
    if (resolved.endsWith('.zip')) return verifyZipArchive(resolved, options)
    if (resolved.endsWith('.asar')) {
      const resourcesDir = resolve(resolved, '..')
      const parent = resolve(resourcesDir, '..')
      const appRoot = parent.endsWith('Contents') ? resolve(parent, '..') : parent
      return verifyAppBundle(appRoot, options)
    }
    throw new Error(`Unsupported file target for verifyInstaller: ${resolved}`)
  }

  // Direct `.app` bundle or Windows unpacked directory
  if (
    resolved.endsWith('.app')
    || existsSync(join(resolved, 'Contents', 'Info.plist'))
    || existsSync(join(resolved, `${PRODUCT_NAME}.exe`))
  ) {
    const result = verifyAppBundle(resolved, options)
    if (options.runBootSmoke) {
      const installDir = resolved.endsWith('.app') ? resolve(resolved, '..') : resolved
      execFileSync(process.execPath, [join(import.meta.dirname, 'desktop-test.mjs'), installDir], {
        stdio: 'inherit',
        windowsHide: true,
      })
      result.bootSmoke = true
    }
    return result
  }

  // Directory containing an unpacked `.app` (e.g. `desktop-10/` or `mac-arm64/`)
  const nestedApp = join(resolved, `${PRODUCT_NAME}.app`)
  if (existsSync(nestedApp) && statSync(nestedApp).isDirectory()) {
    const result = verifyAppBundle(nestedApp, options)
    if (options.runBootSmoke) {
      execFileSync(process.execPath, [join(import.meta.dirname, 'desktop-test.mjs'), resolved], {
        stdio: 'inherit',
        windowsHide: true,
      })
      result.bootSmoke = true
    }
    return result
  }

  // Artifacts directory (contains the update manifest, nightly(-mac).yml, installers, blockmaps, checksums)
  const files = readdirSync(resolved)
  const manifestFiles = files.filter(file => /^manifest-[a-z0-9]+-[a-z0-9]+\.json$/u.test(file))
  const channelFiles = files.filter(file => /^nightly(?:-mac)?\.yml$/u.test(file))
  const blockmaps = files.filter(file => file.endsWith('.blockmap'))
  const zips = files.filter(file => file.endsWith('.zip'))
  assert.ok(channelFiles.length > 0 || existsSync(join(resolved, 'checksums.json')),
    `Directory is neither an app bundle nor a release artifacts directory: ${resolved}`)

  if (channelFiles.length > 0) assert.equal(manifestFiles.length, 1, `Expected one update manifest in ${resolved}, found ${manifestFiles.length}`)
  const manifests = manifestFiles.map(file => ({ file, ...verifyUpdateManifest(join(resolved, file)) }))
  const channels = channelFiles.map(file => ({
    file,
    ...verifyChannelMetadata(join(resolved, file)),
  }))
  for (const bm of blockmaps) verifyBlockmap(join(resolved, bm))
  const checksumCount = verifyChecksumFiles(resolved)
  const zipAudits = zips.map(file => verifyZipArchive(join(resolved, file), options))
  if (options.requireNotarized) for (const file of files) if (file.endsWith('.dmg')) verifyNotarized(join(resolved, file))

  return {
    ok: true,
    kind: 'artifacts-dir',
    directory: resolved,
    manifests,
    channels,
    blockmaps: blockmaps.length,
    checksumCount,
    zipAudits,
  }
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    options: {
      'require-signed': { type: 'boolean', default: false },
      'require-notarized': { type: 'boolean', default: false },
      'run-boot-smoke': { type: 'boolean', default: false },
      'skip-digest-recompute': { type: 'boolean', default: false },
    },
    allowPositionals: true,
  })
  assert.ok(positionals[0], 'Usage: node vora/independent/verify-installer.mjs <path> [--require-signed] [--require-notarized] [--run-boot-smoke]')
  const summary = verifyInstaller(positionals[0], {
    requireSigned: values['require-signed'],
    requireNotarized: values['require-notarized'],
    runBootSmoke: values['run-boot-smoke'],
    skipDigestRecompute: values['skip-digest-recompute'],
  })
  console.log(JSON.stringify(summary, null, 2))
}
