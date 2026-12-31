/**
 * Vora-owned electron-builder configuration for independent macOS and Windows installers.
 *
 * Packs `app/` into `app.asar` and copies the verified `runtime/` tree into Resources from `afterPack`
 * (electron-builder drops `node_modules` from `extraResources`), so native addons and executables
 * (`pty.node`, `conpty.node`, `spawn-helper`, `dsoffice`, `rg`, `system.node`, `content-parse`)
 * remain directly executable on disk. macOS signing skips that tree: the Host checks
 * the runtime digest at every start, so `sign-runtime.mjs` signs it before the digest is recorded.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import yaml from 'js-yaml'
import {
  PRODUCT_APP_ID,
  PRODUCT_ARTIFACT_PREFIX,
  PRODUCT_NAME,
  PRODUCT_PACKAGE_NAME,
  PRODUCT_PROTOCOL_SCHEME,
  PRODUCT_UPDATE_CHANNEL,
  PRODUCT_UPDATE_FEED_OVERRIDE_ENV,
  PRODUCT_UPDATE_FEED_URL,
  SUPPORTED_INSTALLER_TARGETS,
} from './brand.mjs'
import { notarizeDiskImage } from './notarize.mjs'

const VORA_ROOT = resolve(import.meta.dirname, '..')
const REPO_ROOT = resolve(VORA_ROOT, '..')
/** The executable and its Electron windows share the target platform's artwork. */
export const APP_ICON_PNG = Object.freeze({
  darwin: join(VORA_ROOT, 'brand', 'icon-1024.png'),
  win32: join(VORA_ROOT, 'brand', 'icon-windows.png'),
})
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/u
/** Entitlements for the app executable and for runtime executables signed by `sign-runtime.mjs`. */
export const MACOS_ENTITLEMENTS = join(import.meta.dirname, 'macos-entitlements.plist')
/** electron-builder skips the runtime: `sign-runtime.mjs` signs it before its digest is recorded. */
export const RUNTIME_SIGN_IGNORE = '/Contents/Resources/runtime/'
/** electron-builder skips content native binaries: `package.mjs` signs them and updates their manifest binaryHash. */
export const CONTENT_NATIVE_SIGN_IGNORE = '/Contents/Resources/apps/content/native/'

/**
 * Resolve the macOS signing identity: ad-hoc (`-`) for unsigned builds, otherwise the configured Developer ID.
 * @param {{ signed?: boolean, env?: NodeJS.ProcessEnv }} [options]
 * @returns {string | undefined} Identity, or undefined when a signed build has none configured.
 */
export function resolveMacIdentity({ signed = false, env = process.env } = {}) {
  return signed ? (env.VORA_MACOS_SIGNING_IDENTITY || env.CSC_NAME || undefined) : '-'
}

/**
 * Parse a packaging target identifier into platform and CPU architecture.
 * @param {string} target Target name (`mac-arm64`, `mac-x64`, or `win-x64`).
 * @returns {{ target: string, os: 'darwin' | 'win32', arch: 'arm64' | 'x64', label: 'mac' | 'win' }}
 */
export function parseTarget(target) {
  if (!SUPPORTED_INSTALLER_TARGETS.includes(target)) {
    throw new Error(`builder-config: unsupported target "${target}" (expected ${SUPPORTED_INSTALLER_TARGETS.join(', ')})`)
  }
  const [label, arch] = target.split('-')
  return {
    target,
    label,
    os: label === 'mac' ? 'darwin' : 'win32',
    arch,
  }
}

/**
 * Resolve the update feed URL for packaged artifacts.
 * @param {NodeJS.ProcessEnv} [env] Environment overrides.
 * @returns {string} Trailing-slash normalized feed URL.
 */
export function resolveUpdateFeedUrl(env = process.env) {
  const raw = env[PRODUCT_UPDATE_FEED_OVERRIDE_ENV]?.trim() || PRODUCT_UPDATE_FEED_URL
  const parsed = new URL(raw)
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`builder-config: update feed URL must use http(s): ${raw}`)
  }
  return raw.endsWith('/') ? raw : raw + '/'
}

/**
 * Render `app-update.yml` content embedded into packaged Resources for electron-updater.
 * @param {{ url?: string, channel?: string, updaterCacheDirName?: string }} [options]
 * @returns {string} Serialized YAML document.
 */
export function createAppUpdateYml({
  url = PRODUCT_UPDATE_FEED_URL,
  channel = PRODUCT_UPDATE_CHANNEL,
  updaterCacheDirName = `${PRODUCT_PACKAGE_NAME}-updater`,
} = {}) {
  if (typeof url !== 'string' || !url.trim()) throw new Error('builder-config: app-update.yml requires a non-empty url')
  if (typeof channel !== 'string' || !channel.trim()) throw new Error('builder-config: app-update.yml requires a non-empty channel')
  if (typeof updaterCacheDirName !== 'string' || !updaterCacheDirName.trim()) {
    throw new Error('builder-config: app-update.yml requires a non-empty updaterCacheDirName')
  }
  return yaml.dump({
    provider: 'generic',
    url: url.endsWith('/') ? url : url + '/',
    channel,
    updaterCacheDirName,
  }, { lineWidth: -1, noRefs: true })
}

/**
 * Write `app-update.yml` into a packaged application's Resources directory.
 * @param {string} resourcesDir Path to `Contents/Resources` (macOS) or `resources` (Windows).
 * @param {{ url?: string, channel?: string, updaterCacheDirName?: string }} [options]
 * @returns {string} Path to the written `app-update.yml`.
 */
export function writeAppUpdateYml(resourcesDir, options = {}) {
  const file = join(resourcesDir, 'app-update.yml')
  writeFileSync(file, createAppUpdateYml(options), 'utf8')
  return file
}

/**
 * Build an `electron-builder` configuration object for the independent Vora Agent client.
 * @param {{
 *   target: string,
 *   version: string,
 *   appDir: string,
 *   runtimeDir: string,
 *   outputDir: string,
 *   electronDist?: string,
 *   electronVersion?: string,
 *   signed?: boolean,
 *   skipNotarization?: boolean,
 *   commit?: string,
 *   dirty?: boolean,
 *   env?: NodeJS.ProcessEnv,
 * }} options
 * @returns {Record<string, unknown>} electron-builder configuration.
 */
export function createBuilderConfig(options) {
  const {
    target,
    version,
    appDir,
    runtimeDir,
    contentNativeDir,
    outputDir,
    electronDist,
    electronVersion,
    signed = false,
    skipNotarization = false,
    commit,
    dirty = false,
    env = process.env,
  } = options ?? {}

  const parsed = parseTarget(target)
  if (typeof version !== 'string' || !VERSION_PATTERN.test(version)) {
    throw new Error(`builder-config: invalid version "${version}"`)
  }
  for (const [label, value] of [['appDir', appDir], ['runtimeDir', runtimeDir], ['outputDir', outputDir]]) {
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(`builder-config: ${label} must be a non-empty path`)
    }
  }
  if (skipNotarization && (!signed || parsed.os !== 'darwin')) {
    throw new Error('builder-config: skipNotarization is only valid for signed macOS builds')
  }

  const unsigned = !signed
  const feedUrl = resolveUpdateFeedUrl(env)
  const noticeFile = join(VORA_ROOT, 'NOTICE')
  const apacheLicense = join(import.meta.dirname, 'Apache-2.0.txt')
  const voraTrayIco = join(VORA_ROOT, 'brand', 'tray-windows.ico')
  const fallbackTrayIco = join(REPO_ROOT, 'apps', 'desktop', 'resources', 'tray-windows.ico')
  const trayIco = existsSync(voraTrayIco) ? voraTrayIco : (existsSync(fallbackTrayIco) ? fallbackTrayIco : null)

  const extraResources = [
    { from: APP_ICON_PNG[parsed.os], to: 'icon.png' },
    { from: noticeFile, to: 'NOTICE' },
    { from: apacheLicense, to: 'Apache-2.0.txt' },
  ]
  if (parsed.os === 'win32' && trayIco) {
    extraResources.push({ from: trayIco, to: 'tray.ico' })
  }

  const macIdentity = resolveMacIdentity({ signed, env })
  if (parsed.os === 'darwin' && signed && !macIdentity) {
    throw new Error('builder-config: signed macOS build requires VORA_MACOS_SIGNING_IDENTITY or CSC_NAME')
  }

  const artifactSuffix = unsigned ? '-unsigned' : ''
  const config = {
    appId: PRODUCT_APP_ID,
    productName: PRODUCT_NAME,
    copyright: `Copyright © ${new Date().getFullYear()} ${PRODUCT_NAME}`,
    protocols: [{ name: PRODUCT_NAME, schemes: [PRODUCT_PROTOCOL_SCHEME] }],
    artifactName: `${PRODUCT_ARTIFACT_PREFIX}-\${version}-\${os}-\${arch}${artifactSuffix}.\${ext}`,
    directories: {
      app: resolve(appDir),
      output: resolve(outputDir),
    },
    asar: true,
    // uv runs the 本地生成 Python core from real files: core-process.js resolves `app.asar.unpacked`.
    // The recognizer process with its native libraries and the speech program load from real files as well.
    // worker_threads loads the skill scan from real files too.
    asarUnpack: [
      'packages/app-win-aigc/core/**/*',
      'packages/app-skills/scan-worker.js',
      'packages/app-skills/scan.js',
      'packages/speech/**/*',
      'node_modules/sherpa-onnx-*/**/*',
    ],
    electronFuses: { runAsNode: true },
    extraMetadata: {
      name: PRODUCT_PACKAGE_NAME,
      productName: PRODUCT_NAME,
      version,
      type: 'module',
      main: 'apps/desktop/main.mjs',
      dshDesktopAppId: PRODUCT_APP_ID,
      dshDesktopUpdateChannel: PRODUCT_UPDATE_CHANNEL,
      voraUnsigned: unsigned,
      voraIndependent: true,
      ...(commit ? { dshBuildCommit: commit, dshBuildDirty: Boolean(dirty) } : {}),
    },
    files: [
      'package.json',
      'icon.png',
      'NOTICE',
      'Apache-2.0.txt',
      'build-manifest.json',
      'independent/brand.mjs',
      'apps/desktop/**/*',
      'apps/host/**/*',
      'apps/client/**/*',
      'packages/account/**/*',
      'packages/remote-link/**/*',
      'packages/theme/**/*',
      'packages/companion/**/*',
      'packages/partners/**/*',
      'packages/client-api/**/*',
      'packages/runtime-adapter/**/*',
      'packages/migration/**/*',
      'packages/data-home/**/*',
      'packages/speech/**/*',
      'packages/app-content/**/*',
      'packages/app-win-aigc/**/*',
      'packages/app-skills/**/*',
      'packages/changelog/**/*',
      '!**/*.test.mjs',
      '!**/*-smoke.mjs',
      '!**/smoke.mjs',
      '!**/integration.mjs',
      '!**/README.md',
      '!**/*.d.mts',
      '!**/*.map',
      '!**/*.tsbuildinfo',
      '!**/*.m',
      '!**/node_modules/**',
      // electron-builder ignores a root node_modules in the list above; package.mjs stages exactly what the app needs.
      { from: 'node_modules', to: 'node_modules', filter: ['**/*', '!**/*.map'] },
    ],
    extraResources,
    mac: {
      icon: APP_ICON_PNG.darwin,
      category: 'public.app-category.developer-tools',
      extendInfo: {
        CFBundleLocalizations: ['en', 'zh_CN', 'ja', 'es', 'fr', 'de', 'ru', 'pt'],
        NSMicrophoneUsageDescription: `${PRODUCT_NAME} uses your microphone for voice input and live calls.`,
      },
      identity: macIdentity,
      forceCodeSigning: signed,
      hardenedRuntime: true,
      entitlements: MACOS_ENTITLEMENTS,
      entitlementsInherit: MACOS_ENTITLEMENTS,
      signIgnore: ['\\.pak$', RUNTIME_SIGN_IGNORE, CONTENT_NATIVE_SIGN_IGNORE],
      notarize: signed && !skipNotarization,
      target: [
        { target: 'dmg', arch: [parsed.arch] },
        { target: 'zip', arch: [parsed.arch] },
      ],
    },
    dmg: {
      format: 'ULMO',
      sign: signed,
      writeUpdateInfo: false,
    },
    win: {
      icon: APP_ICON_PNG.win32,
      forceCodeSigning: signed,
      signtoolOptions: { signingHashAlgorithms: ['sha256'] },
      target: [
        { target: 'nsis', arch: [parsed.arch] },
      ],
    },
    nsis: {
      include: join(import.meta.dirname, 'windows-shortcut.nsh'),
      uninstallDisplayName: '${productName}',
      oneClick: false,
      perMachine: false,
      allowElevation: false,
      allowToChangeInstallationDirectory: false,
      differentialPackage: true,
    },
    detectUpdateChannel: false,
    publish: [{
      provider: 'generic',
      url: feedUrl,
      channel: PRODUCT_UPDATE_CHANNEL,
    }],
    // Runs before electron-builder hashes the file for the update channel.
    ...(parsed.os === 'darwin' && signed && !skipNotarization
      ? { artifactBuildCompleted: ({ file }) => file.endsWith('.dmg') ? notarizeDiskImage(file, env) : undefined }
      : {}),
    afterPack: async context => {
      const resourcesDir = context.packager.getResourcesDir(context.appOutDir)
      if (parsed.os === 'win32') {
        const compiler = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe')
        execFileSync(compiler, ['/nologo', '/target:winexe', '/optimize+', '/out:' + join(resourcesDir, 'windows-update.exe'),
          join(import.meta.dirname, 'windows-update.cs')], { windowsHide: true, stdio: 'inherit' })
      }
      cpSync(resolve(runtimeDir), join(resourcesDir, 'runtime'), { recursive: true, verbatimSymlinks: true })
      if (contentNativeDir) {
        cpSync(resolve(contentNativeDir), join(resourcesDir, 'apps', 'content', 'native'), { recursive: true, verbatimSymlinks: true })
      }
      writeAppUpdateYml(resourcesDir, {
        url: feedUrl,
        channel: PRODUCT_UPDATE_CHANNEL,
        updaterCacheDirName: context.packager.appInfo.updaterCacheDirName || `${PRODUCT_PACKAGE_NAME}-updater`,
      })
    },
  }

  if (electronDist) config.electronDist = resolve(electronDist)
  if (electronVersion) config.electronVersion = electronVersion
  return config
}

/**
 * Compute SHA-256 (hex), SHA-512 (base64), and byte size for a single file.
 * @param {string} filePath Absolute file path.
 * @returns {{ sha256: string, sha512: string, size: number }}
 */
export function hashArtifactFile(filePath) {
  const bytes = readFileSync(filePath)
  return {
    sha256: createHash('sha256').update(bytes).digest('hex'),
    sha512: createHash('sha512').update(bytes).digest('base64'),
    size: statSync(filePath).size,
  }
}

/**
 * Write `SHA256SUMS.txt` and `checksums.json` for published artifacts in `artifactDir`.
 * @param {string} artifactDir Directory containing built artifacts.
 * @param {string[]} filenames Relative filenames to record.
 * @param {{ target?: string, version?: string, signed?: boolean }} [meta]
 * @returns {{ checksumsJson: string, sha256Sums: string, entries: Array<{ file: string, sha256: string, sha512: string, size: number }> }}
 */
export function writeChecksumManifest(artifactDir, filenames, meta = {}) {
  const sorted = [...filenames].sort()
  const entries = sorted.map(file => ({
    file,
    ...hashArtifactFile(join(artifactDir, file)),
  }))
  const sha256Sums = join(artifactDir, 'SHA256SUMS.txt')
  const checksumsJson = join(artifactDir, 'checksums.json')
  writeFileSync(
    sha256Sums,
    entries.map(entry => `${entry.sha256}  ${entry.file}`).join('\n') + (entries.length ? '\n' : ''),
    'utf8',
  )
  writeFileSync(
    checksumsJson,
    JSON.stringify({
      version: meta.version ?? null,
      target: meta.target ?? null,
      signed: Boolean(meta.signed),
      generatedAt: new Date().toISOString(),
      files: entries,
    }, null, 2) + '\n',
    'utf8',
  )
  return { checksumsJson, sha256Sums, entries }
}
