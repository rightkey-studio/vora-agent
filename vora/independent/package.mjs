#!/usr/bin/env node
/**
 * Build an independent Vora Agent installer or plugin bundle without upstream desktop scripts.
 *
 * Usage:
 *   node vora/independent/package.mjs <mac-arm64|mac-x64|win-x64|plugins> [--signed] [--dir]
 *     [--runtime <path>] [--electron-dist <path>] [--output <path>] [--skip-verify] [--skip-plugins]
 *
 * Artifacts land in:
 *   vora/.build/artifacts/plugins/
 *   vora/.build/artifacts/<target>/
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import release from '../release.json' with { type: 'json' }
import {
  PRODUCT_APP_ID,
  PRODUCT_ARTIFACT_PREFIX,
  PRODUCT_NAME,
  PRODUCT_PACKAGE_NAME,
  PRODUCT_UPDATE_CHANNEL,
  SUPPORTED_PACKAGE_TARGETS,
} from './brand.mjs'
import { createBuilderConfig, MACOS_ENTITLEMENTS, parseTarget, resolveMacIdentity, resolveUpdateFeedUrl, writeAppUpdateYml, writeChecksumManifest } from './builder-config.mjs'
import { buildClient } from './client.mjs'
import { signRuntime } from './sign-runtime.mjs'
import { verify } from './verify.mjs'

const VORA_ROOT = resolve(import.meta.dirname, '..')
const REPO_ROOT = resolve(VORA_ROOT, '..')
const BUILD_ROOT = join(VORA_ROOT, '.build')
const PLUGIN_ARTIFACTS = join(BUILD_ROOT, 'artifacts', 'plugins')
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/u
const EXCLUDED_APP_BASENAME = /(?:\.test\.mjs|\.md|\.d\.mts|^(?:.*-)?smoke\.mjs$|^integration\.mjs$|^node_modules$|\.m$)/u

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
 * @returns {{ version: string, shell: string, required: boolean, installers: boolean, kind: 'installer' | 'plugins', upstream: { tag: string, commit: string } }}
 */
export function validateRelease(doc = release) {
  const { version, shell, required = false, installers = shell === version, upstream } = doc ?? {}
  if (!VERSION_PATTERN.test(version ?? '') || !VERSION_PATTERN.test(shell ?? '')) {
    throw new Error('package: release.json version and shell must be x.y.z')
  }
  if (typeof required !== 'boolean' || typeof installers !== 'boolean') {
    throw new Error('package: release.json required and installers must be booleans')
  }
  const changelogPath = join(VORA_ROOT, 'packages', 'dsh-hub', 'changelog', `${version}.md`)
  if (!existsSync(changelogPath)) {
    throw new Error(`package: missing changelog entry ${changelogPath}`)
  }
  return {
    version,
    shell,
    required,
    installers,
    kind: installers ? 'installer' : 'plugins',
    upstream,
  }
}

/**
 * Pack the preinstalled plugin tarballs into `vora/.build/artifacts/plugins/`.
 * @returns {string[]} Copied plugin tarball filenames.
 */
export function packPreinstalledPlugins() {
  runProcess(process.execPath, [join(VORA_ROOT, 'scripts', 'pack-plugins.mjs')])
  const tarballsDir = join(BUILD_ROOT, 'plugin-tarballs')
  rmSync(PLUGIN_ARTIFACTS, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
  mkdirSync(PLUGIN_ARTIFACTS, { recursive: true })
  const files = readdirSync(tarballsDir).filter(file => file.endsWith('.tgz')).sort()
  for (const file of files) copyFileSync(join(tarballsDir, file), join(PLUGIN_ARTIFACTS, file))
  return files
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
  const resolvedRuntime = resolve(runtimeDir)
  const resolvedApp = resolve(appDir)
  const identity = JSON.parse(readFileSync(join(resolvedRuntime, 'runtime.json'), 'utf8'))
  verify(resolvedRuntime)

  rmSync(resolvedApp, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
  mkdirSync(resolvedApp, { recursive: true })

  await buildClient(join(resolvedApp, 'apps', 'client'))
  for (const rel of ['apps/desktop', 'apps/host', 'packages/client-api', 'packages/runtime-adapter', 'packages/migration']) {
    cpSync(join(VORA_ROOT, rel), join(resolvedApp, rel), {
      recursive: true,
      filter: file => !EXCLUDED_APP_BASENAME.test(basename(file)),
    })
  }

  const contractPath = join(VORA_ROOT, 'apps', 'host', 'protocol.json')
  const contract = JSON.parse(readFileSync(contractPath, 'utf8'))
  assert.equal(identity.upstream.commit, contract.engine, 'Runtime upstream commit must match apps/host/protocol.json engine')
  writeFileSync(
    join(resolvedApp, 'apps', 'host', 'protocol.json'),
    JSON.stringify({ ...contract, digest: identity.sha256 }, null, 2) + '\n',
    'utf8',
  )

  copyFileSync(join(VORA_ROOT, 'brand', 'icon-1024.png'), join(resolvedApp, 'icon.png'))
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
 * Execute the independent packaging pipeline for one target.
 * @param {{
 *   target: string,
 *   signed?: boolean,
 *   dir?: boolean,
 *   runtimeDir?: string,
 *   electronDist?: string,
 *   outputDir?: string,
 *   skipVerify?: boolean,
 *   skipPlugins?: boolean,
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
    skipPlugins = false,
    env = process.env,
  } = options

  if (!SUPPORTED_PACKAGE_TARGETS.includes(target)) {
    throw new Error(`package: target must be one of ${SUPPORTED_PACKAGE_TARGETS.join(', ')}`)
  }

  const rel = validateRelease()
  if (target === 'plugins' && rel.kind !== 'plugins') {
    throw new Error(`package: release.json builds installers for ${rel.version}`)
  }
  if (target !== 'plugins' && !dir && rel.kind !== 'installer') {
    throw new Error(`package: release.json sets installers to false, so ${rel.version} ships plugins only`)
  }

  if (!skipPlugins) {
    const tarballs = packPreinstalledPlugins()
    if (target === 'plugins') {
      return { target, version: rel.version, outputDir: PLUGIN_ARTIFACTS, artifacts: tarballs }
    }
  } else if (target === 'plugins') {
    throw new Error('package: --skip-plugins cannot be used with the plugins target')
  }

  const parsed = parseTarget(target)
  const workDir = join(BUILD_ROOT, 'independent', target)
  const appDir = join(workDir, 'app')
  const builderOut = join(workDir, signed ? 'signed-out' : 'unsigned-out')
  const finalOut = providedOutput ? resolve(providedOutput) : join(BUILD_ROOT, 'artifacts', target)
  mkdirSync(workDir, { recursive: true })

  const builtRuntime = providedRuntime ? resolve(providedRuntime) : assembleRuntime(target, workDir)
  let runtimeDir = builtRuntime
  if (parsed.os === 'darwin') {
    const identity = resolveMacIdentity({ signed, env })
    if (!identity) throw new Error('package: signed macOS build requires VORA_MACOS_SIGNING_IDENTITY or CSC_NAME')
    const signedRuntime = signRuntime({
      sourceDir: builtRuntime,
      outputDir: join(workDir, 'runtime-signed'),
      identity,
      signed,
      entitlements: MACOS_ENTITLEMENTS,
    })
    runtimeDir = signedRuntime.runtimeDir
    console.log(`package: signed ${signedRuntime.signedFiles} runtime binaries and ${signedRuntime.signedBundles} bundles, runtime SHA-256 ${signedRuntime.sha256}`)
  }
  const git = resolveGitMetadata()
  await stageAppDirectory({
    appDir,
    runtimeDir,
    version: rel.version,
    signed,
    commit: git.commit,
    dirty: git.dirty,
  })

  rmSync(builderOut, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
  mkdirSync(builderOut, { recursive: true })

  const config = createBuilderConfig({
    target,
    version: rel.version,
    appDir,
    runtimeDir,
    outputDir: builderOut,
    electronDist,
    electronVersion: resolveElectronVersion(electronDist, join(workDir, 'engine')),
    signed,
    skipNotarization: env.VORA_MACOS_SKIP_NOTARIZATION === '1',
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
      verifyInstaller(unpackedDir)
    }
    return { target, version: rel.version, outputDir: unpackedDir, dir: true, artifacts: [] }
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

  if (!skipVerify) {
    const { verifyInstaller } = await import('./verify-installer.mjs')
    verifyInstaller(finalOut)
  }

  return {
    target,
    version: rel.version,
    outputDir: finalOut,
    dir: false,
    artifacts: [...published, 'SHA256SUMS.txt', 'checksums.json'],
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
      'skip-plugins': { type: 'boolean', default: false },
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
    skipPlugins: values['skip-plugins'],
  })
  console.log(`package: ${result.target} ${result.version} -> ${result.outputDir}`)
  for (const file of result.artifacts) console.log(`  ${join(result.outputDir, file)}`)
}
