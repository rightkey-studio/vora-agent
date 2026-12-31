#!/usr/bin/env node
/**
 * Build an independent Vora Agent installer without upstream desktop scripts.
 *
 * Usage:
 *   node vora/independent/package.mjs <mac-arm64|mac-x64|win-x64> [--signed] [--dir]
 *     [--runtime <path>] [--electron-dist <path>] [--output <path>] [--skip-verify]
 *
 * Artifacts land in vora/.build/artifacts/<target>/: the installer, the whole-app update package, the update
 * manifest (manifest-<platform>-<arch>.json, file names relative until publish-release.mjs finish), the legacy
 * electron-updater channel file for 0.1.8 and earlier, and checksums.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempDisposableSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire, findPackageJSON } from 'node:module'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import release from '../release.json' with { type: 'json' }
import { stageSpeechLibrary } from './speech-library.mjs'
import { stageSpeechProgram } from './speech-program.mjs'
import { buildParseBinaries } from '../packages/app-content/native/build-parse.mjs'
import { verifyParseBundle } from '../packages/app-content/parse-service.mjs'
import { checkAppBoundary } from './check-app-boundary.mjs'
import {
  PRODUCT_APP_ID,
  PRODUCT_ARTIFACT_PREFIX,
  PRODUCT_NAME,
  PRODUCT_PACKAGE_NAME,
  PRODUCT_UPDATE_CHANNEL,
  SUPPORTED_INSTALLER_TARGETS,
} from './brand.mjs'
import { APP_ICON_PNG, createBuilderConfig, MACOS_ENTITLEMENTS, parseTarget, resolveMacIdentity, resolveUpdateFeedUrl, writeAppUpdateYml, writeChecksumManifest } from './builder-config.mjs'
import { buildClient } from './client.mjs'
import { copyLockedPackage } from './locked-package.mjs'
import { notaryCredentials } from './notarize.mjs'
import { signRuntime } from './sign-runtime.mjs'
import { copyDesktopRuntime } from './runtime-files.mjs'
import { verify } from './verify.mjs'
import { parseRelease } from '../scripts/release-rules.mjs'
import { updateManifestName } from '../apps/desktop/update-manifest.mjs'

const VORA_ROOT = resolve(import.meta.dirname, '..')
const REPO_ROOT = resolve(VORA_ROOT, '..')
const BUILD_ROOT = join(VORA_ROOT, '.build')
// Only exclude README markdown; runtime code reads non-README markdown such as partner soul seeds.
const EXCLUDED_APP_BASENAME = /(?:\.test\.mjs|^README(?:\.[A-Za-z-]+)?\.md$|\.d\.mts|^(?:.*-)?smoke\.mjs$|^integration\.mjs$|^node_modules$|^test$|^e2e\.mjs$|\.m$)/u
const isExcludedAppFile = name => EXCLUDED_APP_BASENAME.test(name)
/** Page modules and art that `buildClient` puts into `apps/client`; the Desktop and Host processes never load them. */
const CLIENT_SOURCES = new Set([
  ...['avatar', 'client.source', 'credit-iris', 'deepseek-account', 'hero-start', 'menu-highlight', 'model-readiness',
    'model-sources', 'session-store', 'stage-art', 'stage', 'styles', 'words'].map(name => `packages/account/${name}.js`),
  'packages/theme/wallpaper.js',
  'packages/theme/live2d',
  'packages/theme/season/scene.js',
  ...['art', 'figure.mjs', 'follow.mjs', 'import.mjs', 'smooth.mjs'].map(name => 'packages/companion/' + name),
])
const CONTENT_NATIVE_TARGETS = { 'mac-arm64': 'darwin-arm64', 'mac-x64': 'darwin-x64', 'win-x64': 'win32-x64' }

function runProcess(command, args, { cwd = REPO_ROOT, shell = false } = {}) {
  execFileSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell,
    windowsHide: true,
  })
}

function resolveGitMetadata() {
  try {
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    }).trim()
    const status = execFileSync('git', ['status', '--porcelain'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    }).trim()
    return { commit, dirty: status.length > 0 }
  } catch {
    return { commit: undefined, dirty: false }
  }
}

/**
 * Validate `vora/release.json` fields and changelog presence.
 * @param {object} [doc] Parsed release.json.
 * @returns {{ version: string, minimumVersion: string, upstream: { tag: string, commit: string } }}
 */
export function validateRelease(doc = release) {
  const { version, minimumVersion, upstream } = parseRelease(doc)
  const changelogPath = join(VORA_ROOT, 'packages', 'changelog', 'entries', `${version}.md`)
  if (!existsSync(changelogPath)) {
    throw new Error(`package: missing changelog entry ${changelogPath}`)
  }
  return { version, minimumVersion, upstream }
}

/**
 * Assemble a fresh independent runtime for `target` from the pinned upstream commit.
 * @param {string} target Target identifier (`mac-arm64`, `mac-x64`, `win-x64`).
 * @param {string} workDir Clean target staging directory.
 * @returns {string} Path to the verified runtime directory.
 */
export function assembleRuntime(target, workDir) {
  const engineDir = join(workDir, 'engine')
  const runtimeDir = join(workDir, 'runtime')
  rmSync(engineDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
  rmSync(runtimeDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })

  runProcess(process.execPath, [join(import.meta.dirname, 'export.mjs'), engineDir])
  runProcess('pnpm', ['install', '--frozen-lockfile', '--ignore-scripts'], {
    cwd: engineDir,
    shell: process.platform === 'win32',
  })
  runProcess(process.execPath, ['--import', 'tsx/esm', 'native/system/scripts/build.ts', '--host-addon-only'], {
    cwd: engineDir,
  })
  runProcess(process.execPath, ['--import', 'tsx/esm', 'scripts/compile-referenced-projects.ts', 'host-libraries'], {
    cwd: engineDir,
  })
  runProcess(process.execPath, [join(import.meta.dirname, 'host-entries.mjs'), engineDir])
  if (target === 'win-x64' && process.platform !== 'win32') {
    runProcess(process.execPath, [join(import.meta.dirname, 'windows-deps.mjs'), engineDir])
  }
  runProcess(process.execPath, [join(import.meta.dirname, 'build.mjs'), engineDir, runtimeDir, target])
  verify(runtimeDir)
  return runtimeDir
}

/**
 * Copy the platform icon, Desktop, Host, shared packages and built-in Vora App sources into an Electron `app/` directory,
 * leaving out tests, docs, app UIs and native sources that are staged separately.
 * @param {string} appDir Target `app/` directory.
 * @param {string} target Target identifier (`mac-arm64`, `mac-x64`, `win-x64`).
 */
export function copyAppSources(appDir, target) {
  copyFileSync(APP_ICON_PNG[parseTarget(target).os], join(appDir, 'icon.png'))
  for (const rel of ['apps/desktop', 'apps/host', 'packages/account', 'packages/remote-link', 'packages/theme', 'packages/companion', 'packages/client-api', 'packages/runtime-adapter', 'packages/migration', 'packages/data-home', 'packages/speech']) {
    cpSync(join(VORA_ROOT, rel), join(appDir, rel), {
      recursive: true,
      filter: file => !isExcludedAppFile(basename(file)) && !CLIENT_SOURCES.has(relative(VORA_ROOT, file).split(sep).join('/')),
    })
  }
  const partnersSrc = join(VORA_ROOT, 'packages', 'partners')
  cpSync(partnersSrc, join(appDir, 'packages', 'partners'), {
    recursive: true,
    filter: file => file === partnersSrc || (basename(file) !== 'ui' && !isExcludedAppFile(basename(file))),
  })
  const winAigcSrc = join(VORA_ROOT, 'packages', 'app-win-aigc')
  const excludedWinAigcDirs = new Set(['tests', '__pycache__', '.venv', '.pytest_cache'])
  cpSync(winAigcSrc, join(appDir, 'packages', 'app-win-aigc'), {
    recursive: true,
    filter: file => file === winAigcSrc || (!excludedWinAigcDirs.has(basename(file)) && !isExcludedAppFile(basename(file))),
  })
  cpSync(join(VORA_ROOT, 'packages', 'app-skills'), join(appDir, 'packages', 'app-skills'), { recursive: true, filter: file => !isExcludedAppFile(basename(file)) })
  // The highlight clips belong to the update feed, not to the application.
  cpSync(join(VORA_ROOT, 'packages', 'changelog'), join(appDir, 'packages', 'changelog'), { recursive: true, filter: file => !['media', 'README.md'].includes(basename(file)) })
  const contentSrc = join(VORA_ROOT, 'packages', 'app-content')
  const excludedContentDirs = new Set(['native', 'resolver', 'ui'])
  cpSync(contentSrc, join(appDir, 'packages', 'app-content'), {
    recursive: true,
    filter: file => {
      if (file === contentSrc) return true
      const name = basename(file)
      if (excludedContentDirs.has(name) && resolve(file, '..') === contentSrc) return false
      return !isExcludedAppFile(name)
    },
  })
  copyAppDependencies(appDir, target)
}

/**
 * Copy the npm packages that the staged packages declare in `dependencies`, and their own dependencies, into
 * `app/node_modules`. App modules cannot resolve packages from `Resources/runtime/node_modules`, which is not
 * above `app.asar`. Of the `optionalDependencies`, which hold native files for one platform each, the ones for
 * `target` come along. Client-only libraries belong in `devDependencies`: `buildClient` bundles them.
 * @param {string} appDir Electron `app/` directory that already contains the staged packages.
 * @param {string} target Target identifier.
 */
function copyAppDependencies(appDir, target) {
  const { os, arch } = parseTarget(target)
  const sources = new Map()
  const install = (name, importer) => {
    const manifest = findPackageJSON(name, pathToFileURL(importer))
    const source = dirname(manifest)
    if (sources.has(name)) {
      assert.equal(source, sources.get(name), `package: app dependencies resolve ${name} to two copies`)
      return
    }
    sources.set(name, source)
    cpSync(source, join(appDir, 'node_modules', name), { recursive: true, filter: file => basename(file) !== 'node_modules' })
    const { dependencies = {}, optionalDependencies = {} } = JSON.parse(readFileSync(manifest, 'utf8'))
    for (const dependency of Object.keys(dependencies)) install(dependency, manifest)
    const native = Object.keys(optionalDependencies)
    const copied = native.filter(dependency => copyLockedPackage(dependency, { os, arch }, join(appDir, 'node_modules', dependency)))
    assert.ok(!native.length || copied.length, `package: ${name} has no native package for ${target}`)
  }
  for (const name of readdirSync(join(appDir, 'packages'))) {
    const manifest = join(VORA_ROOT, 'packages', name, 'package.json')
    if (!existsSync(join(appDir, 'packages', name, 'package.json'))) continue
    for (const dependency of Object.keys(JSON.parse(readFileSync(manifest, 'utf8')).dependencies ?? {})) install(dependency, manifest)
  }
}

/**
 * Stage the independent Electron `app/` directory with compiled Vora Client, Host, Desktop main,
 * protocol digest, licenses, and build manifest.
 * @param {{
 *   appDir: string,
 *   runtimeDir: string,
 *   version: string,
 *   signed?: boolean,
 *   commit?: string,
 *   dirty?: boolean,
 * }} options
 * @returns {Promise<{ runtimeIdentity: object, manifestPath: string }>}
 */
export async function stageAppDirectory({ appDir, runtimeDir, version, signed = false, commit, dirty = false }) {
  checkAppBoundary()
  const resolvedRuntime = resolve(runtimeDir)
  const resolvedApp = resolve(appDir)
  const identity = JSON.parse(readFileSync(join(resolvedRuntime, 'runtime.json'), 'utf8'))
  verify(resolvedRuntime)

  rmSync(resolvedApp, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
  mkdirSync(resolvedApp, { recursive: true })

  await buildClient(join(resolvedApp, 'apps', 'client'))
  copyAppSources(resolvedApp, identity.target)

  const contractPath = join(VORA_ROOT, 'apps', 'host', 'protocol.json')
  const contract = JSON.parse(readFileSync(contractPath, 'utf8'))
  assert.equal(identity.upstream.commit, contract.engine, 'Runtime upstream commit must match apps/host/protocol.json engine')
  writeFileSync(
    join(resolvedApp, 'apps', 'host', 'protocol.json'),
    JSON.stringify({ ...contract, digest: identity.sha256 }, null, 2) + '\n',
    'utf8',
  )

  copyFileSync(join(VORA_ROOT, 'NOTICE'), join(resolvedApp, 'NOTICE'))
  copyFileSync(join(import.meta.dirname, 'Apache-2.0.txt'), join(resolvedApp, 'Apache-2.0.txt'))
  mkdirSync(join(resolvedApp, 'independent'), { recursive: true })
  copyFileSync(join(import.meta.dirname, 'brand.mjs'), join(resolvedApp, 'independent', 'brand.mjs'))

  const manifest = {
    name: PRODUCT_PACKAGE_NAME,
    productName: PRODUCT_NAME,
    version,
    private: true,
    type: 'module',
    main: 'apps/desktop/main.mjs',
    dshDesktopAppId: PRODUCT_APP_ID,
    dshDesktopUpdateChannel: PRODUCT_UPDATE_CHANNEL,
    voraUnsigned: !signed,
    voraIndependent: true,
  }
  const manifestPath = join(resolvedApp, 'package.json')
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8')

  const buildManifest = {
    productName: PRODUCT_NAME,
    version,
    target: identity.target,
    signed: Boolean(signed),
    upstream: identity.upstream,
    runtimeSha256: identity.sha256,
    lockSha256: identity.lock,
    sourceCommit: commit ?? null,
    sourceDirty: Boolean(dirty),
    licenses: [
      'NOTICE',
      'Apache-2.0.txt',
      'apps/client/Hugeicons-LICENSE.md',
      'apps/client/live2d-studio-LICENSE.txt',
      'apps/client/ReactBits-LICENSE.md',
      'packages/speech/onnxruntime-LICENSE.txt',
      'packages/speech/speech.cpp-LICENSE.txt',
      'apps/client/assets/GoogleSansFlex-OFL.txt',
      'apps/client/assets/IBMPlexMono-OFL.txt',
      '../runtime/LICENSE.dsh',
      '../runtime/LICENSE.system',
    ],
  }
  writeFileSync(join(resolvedApp, 'build-manifest.json'), JSON.stringify(buildManifest, null, 2) + '\n', 'utf8')
  return { runtimeIdentity: identity, manifestPath }
}

/**
 * Load `electron-builder` from the workspace without touching upstream packaging scripts.
 * @returns {Promise<typeof import('electron-builder')>}
 */
async function loadElectronBuilder() {
  const candidates = [
    join(VORA_ROOT, 'package.json'),
    join(REPO_ROOT, 'apps', 'desktop', 'package.json'),
    join(REPO_ROOT, 'package.json'),
  ]
  for (const anchor of candidates) {
    if (!existsSync(anchor)) continue
    try {
      const req = createRequire(anchor)
      const resolved = req.resolve('electron-builder')
      return await import(pathToFileURL(resolved).href)
    } catch {
      // Try next workspace manifest.
    }
  }
  throw new Error('package: electron-builder is not installed in this workspace; run pnpm install first')
}

/**
 * Filter published installer artifacts produced by electron-builder.
 * @param {string} directory Built output directory.
 * @param {string} version Product version.
 * @returns {string[]} Published filenames.
 */
/**
 * The update manifest of one packaged target, naming its files by file name; publish-release.mjs finish turns
 * them into release asset URLs and sets the release moment.
 * @param {{ os: 'darwin' | 'win32', arch: string }} parsed The parsed target.
 * @param {{ version: string, minimumVersion: string }} rel release.json.
 * @param {Array<{ file: string, sha256: string, size: number }>} entries Checksums of the published files.
 * @returns {{ name: string, manifest: object }}
 */
export function targetUpdateManifest(parsed, rel, entries) {
  const one = extension => {
    const matches = entries.filter(entry => entry.file.endsWith(extension))
    if (matches.length !== 1) throw new Error(`package: expected one ${extension} for ${parsed.os}-${parsed.arch}, found ${matches.length}`)
    const [{ file, sha256, size }] = matches
    return { url: file, sha256, size }
  }
  const pack = parsed.os === 'darwin' ? one('.zip') : one('.exe')
  const installer = parsed.os === 'darwin' ? one('.dmg') : pack
  return {
    name: updateManifestName(parsed.os, parsed.arch),
    manifest: { version: rel.version, minimumVersion: rel.minimumVersion, releasedAt: new Date().toISOString(), package: pack, installer },
  }
}

export function selectPublishedArtifacts(directory, version) {
  return readdirSync(directory)
    .filter(file =>
      file.startsWith(`${PRODUCT_ARTIFACT_PREFIX}-${version}-`)
      || /^nightly(?:-mac)?\.yml$/u.test(file))
    .sort()
}

/**
 * Read the Electron version the build targets: the `version` file of an explicit Electron dist, otherwise the
 * Electron package pinned by the exported upstream engine. The staged app declares no Electron dependency, so
 * electron-builder cannot infer it.
 * @param {string | undefined} electronDist Explicit Electron dist directory.
 * @param {string} engineDir Exported upstream engine directory.
 * @returns {string} Electron version.
 */
export function resolveElectronVersion(electronDist, engineDir) {
  if (electronDist) return readFileSync(join(resolve(electronDist), 'version'), 'utf8').trim()
  const manifest = join(engineDir, 'apps', 'desktop', 'node_modules', 'electron', 'package.json')
  if (!existsSync(manifest)) {
    throw new Error(`package: cannot determine the Electron version; pass --electron-dist or assemble the engine at ${engineDir}`)
  }
  return JSON.parse(readFileSync(manifest, 'utf8')).version
}

/**
 * Stage, build, and (on macOS) pre-sign the Content App's download service outside `runtime/`.
 * Signing happens before `afterPack`, with `--options runtime` on macOS, and refreshes
 * its `manifest.json` `binaryHash` so `verifyParseBundle` passes.
 */
export async function stageContentNative({ target, outputDir, signed = false, identity = '-' }) {
  const tuple = CONTENT_NATIVE_TARGETS[target]
  if (!tuple) throw new Error(`package: unsupported content native target "${target}"`)
  const dest = resolve(outputDir)
  rmSync(dest, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
  mkdirSync(dest, { recursive: true })

  const mac = tuple.startsWith('darwin-')
  const parse = join(dest, 'content-parse')
  await buildParseBinaries({ targets: [tuple], output: parse })

  if (mac) {
    const binary = join(parse, tuple, 'content-parse'), record = join(parse, tuple, 'manifest.json')
    const args = ['--force', '--sign', identity, '--options', 'runtime']
    if (signed) args.push('--timestamp', '--entitlements', MACOS_ENTITLEMENTS)
    args.push(binary)
    execFileSync('codesign', args, { stdio: 'inherit' })
    const manifest = JSON.parse(readFileSync(record, 'utf8'))
    manifest.binaryHash = createHash('sha256').update(readFileSync(binary)).digest('hex')
    writeFileSync(record, JSON.stringify(manifest, null, 2) + '\n', 'utf8')
  }

  const executable = await verifyParseBundle(join(parse, tuple), tuple)
  if (mac) assert.ok(lstatSync(executable).mode & 0o111)
  assert.ok(lstatSync(join(parse, 'THIRD_PARTY_NOTICES.txt')).size)
  return dest
}

/**
 * Execute the independent packaging pipeline for one target.
 * @param {{
 *   target: string,
 *   signed?: boolean,
 *   dir?: boolean,
 *   runtimeDir?: string,
 *   electronDist?: string,
 *   outputDir?: string,
 *   skipVerify?: boolean,
 *   env?: NodeJS.ProcessEnv,
 * }} options
 */
export async function packageTarget(options) {
  const {
    target,
    signed = false,
    dir = false,
    runtimeDir: providedRuntime,
    electronDist,
    outputDir: providedOutput,
    skipVerify = false,
    env = process.env,
  } = options

  if (!SUPPORTED_INSTALLER_TARGETS.includes(target)) {
    throw new Error(`package: target must be one of ${SUPPORTED_INSTALLER_TARGETS.join(', ')}`)
  }

  const rel = validateRelease()

  const parsed = parseTarget(target)
  const skipNotarization = env.VORA_MACOS_SKIP_NOTARIZATION === '1'
  const macIdentity = parsed.os === 'darwin' ? resolveMacIdentity({ signed, env }) : '-'
  if (!macIdentity) throw new Error('package: signed macOS build requires VORA_MACOS_SIGNING_IDENTITY or CSC_NAME')
  const requireNotarized = parsed.os === 'darwin' && signed && !skipNotarization
  if (requireNotarized) notaryCredentials(env)
  const workDir = join(BUILD_ROOT, 'independent', target)
  const appDir = join(workDir, 'app')
  const builderOut = join(workDir, signed ? 'signed-out' : 'unsigned-out')
  const finalOut = providedOutput ? resolve(providedOutput) : join(BUILD_ROOT, 'artifacts', target)
  mkdirSync(workDir, { recursive: true })

  using compact = providedRuntime ? mkdtempDisposableSync(join(workDir, 'compact-')) : null
  const builtRuntime = compact ? join(compact.path, 'runtime') : assembleRuntime(target, workDir)
  if (compact) await copyDesktopRuntime(resolve(providedRuntime), builtRuntime)
  let runtimeDir = builtRuntime
  if (parsed.os === 'darwin') {
    const signedRuntime = signRuntime({
      sourceDir: builtRuntime,
      outputDir: join(workDir, 'runtime-signed'),
      identity: macIdentity,
      signed,
      entitlements: MACOS_ENTITLEMENTS,
    })
    runtimeDir = signedRuntime.runtimeDir
    console.log(`package: signed ${signedRuntime.signedFiles} runtime binaries and ${signedRuntime.signedBundles} bundles, runtime SHA-256 ${signedRuntime.sha256}`)
  }
  const contentNativeDir = await stageContentNative({
    target,
    outputDir: join(workDir, 'content-native'),
    signed,
    identity: macIdentity,
  })
  const git = resolveGitMetadata()
  await stageAppDirectory({
    appDir,
    runtimeDir,
    version: rel.version,
    signed,
    commit: git.commit,
    dirty: git.dirty,
  })
  stageSpeechLibrary(appDir, target)
  await stageSpeechProgram(appDir, target)

  rmSync(builderOut, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
  mkdirSync(builderOut, { recursive: true })

  const config = createBuilderConfig({
    target,
    version: rel.version,
    appDir,
    runtimeDir,
    contentNativeDir,
    outputDir: builderOut,
    electronDist,
    electronVersion: resolveElectronVersion(electronDist, join(workDir, 'engine')),
    signed,
    skipNotarization,
    commit: git.commit,
    dirty: git.dirty,
    env,
  })

  const builder = await loadElectronBuilder()
  const platformKey = parsed.os === 'darwin' ? 'mac' : 'win'
  const archFlag = parsed.arch === 'arm64' ? builder.Arch.arm64 : builder.Arch.x64
  await builder.build({
    targets: builder.Platform[parsed.os === 'darwin' ? 'MAC' : 'WINDOWS'].createTarget(
      dir ? 'dir' : config[platformKey].target.map(entry => entry.target),
      archFlag,
    ),
    config,
    publish: 'never',
  })

  if (dir) {
    const macDir = parsed.arch === 'arm64' ? 'mac-arm64' : 'mac'
    const unpackedDir = parsed.os === 'darwin'
      ? join(builderOut, macDir, `${PRODUCT_NAME}.app`)
      : join(builderOut, 'win-unpacked')
    const resourcesDir = parsed.os === 'darwin'
      ? join(unpackedDir, 'Contents', 'Resources')
      : join(unpackedDir, 'resources')
    if (existsSync(resourcesDir) && !existsSync(join(resourcesDir, 'app-update.yml'))) {
      writeAppUpdateYml(resourcesDir, { url: resolveUpdateFeedUrl(env), channel: PRODUCT_UPDATE_CHANNEL })
    }
    if (!skipVerify) {
      const { verifyInstaller } = await import('./verify-installer.mjs')
      verifyInstaller(unpackedDir, { requireSigned: signed, requireNotarized })
    }
    return { target, version: rel.version, outputDir: unpackedDir, dir: true, artifacts: [] }
  }

  // The artifacts verifier reads NSIS metadata only. Audit the Windows payload before exporting it.
  if (!skipVerify && parsed.os === 'win32') {
    const { verifyInstaller } = await import('./verify-installer.mjs')
    verifyInstaller(join(builderOut, 'win-unpacked'))
  }

  rmSync(finalOut, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
  mkdirSync(finalOut, { recursive: true })
  const published = selectPublishedArtifacts(builderOut, rel.version)
  if (!published.some(file => file.endsWith('.yml')) || published.length < 2) {
    throw new Error(`package: ${builderOut} has no installer and update channel file for ${rel.version}`)
  }
  for (const file of published) copyFileSync(join(builderOut, file), join(finalOut, file))
  const checksums = writeChecksumManifest(finalOut, published, {
    target,
    version: rel.version,
    signed,
  })
  const update = targetUpdateManifest(parsed, rel, checksums.entries)
  writeFileSync(join(finalOut, update.name), JSON.stringify(update.manifest, null, 2) + '\n')

  if (!skipVerify) {
    const { verifyInstaller } = await import('./verify-installer.mjs')
    verifyInstaller(finalOut, { requireSigned: signed, requireNotarized })
  }

  return {
    target,
    version: rel.version,
    outputDir: finalOut,
    dir: false,
    artifacts: [...published, update.name, 'SHA256SUMS.txt', 'checksums.json'],
    checksums: checksums.entries,
  }
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    options: {
      signed: { type: 'boolean', default: false },
      dir: { type: 'boolean', default: false },
      runtime: { type: 'string' },
      'electron-dist': { type: 'string' },
      output: { type: 'string' },
      'skip-verify': { type: 'boolean', default: false },
    },
    allowPositionals: true,
  })
  const [target] = positionals
  const result = await packageTarget({
    target,
    signed: values.signed,
    dir: values.dir,
    runtimeDir: values.runtime,
    electronDist: values['electron-dist'],
    outputDir: values.output,
    skipVerify: values['skip-verify'],
  })
  console.log(`package: ${result.target} ${result.version} -> ${result.outputDir}`)
  for (const file of result.artifacts) console.log(`  ${join(result.outputDir, file)}`)
}
