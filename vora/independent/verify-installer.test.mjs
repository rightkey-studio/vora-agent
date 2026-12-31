/** Unit and negative-fixture tests for brand, builder-config, and verify-installer. */
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import yaml from 'js-yaml'
import sharp from 'sharp'
import release from '../release.json' with { type: 'json' }
import { startWindowsInstall } from '../apps/desktop/windows-install.mjs'
import {
  PRODUCT_APP_ID,
  PRODUCT_ARTIFACT_PREFIX,
  PRODUCT_NAME,
  PRODUCT_PREINSTALLED_BUNDLES,
  PRODUCT_UPDATE_CHANNEL,
  brandMessages,
  productAttribution,
} from './brand.mjs'
import { createAppUpdateYml, createBuilderConfig, parseTarget, writeChecksumManifest } from './builder-config.mjs'
import { generate, modules, preinstalled } from './profile/generate.mjs'
import {
  computeRuntimeDigest,
  readAsarArchive,
  verifyBlockmap,
  verifyChannelMetadata,
  verifyUpdateManifest,
  verifyChecksumFiles,
  verifyInstaller,
  verifyModuleImports,
  verifySpeechEngine,
  verifyNoOfficialUi,
} from './verify-installer.mjs'
import { speechProgramOf } from './speech-program.mjs'

const ENGINE_VERSION = release.upstream.tag.slice('dsh-v'.length)

function writeFile(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, typeof content === 'string' || Buffer.isBuffer(content) ? content : JSON.stringify(content, null, 2) + '\n')
}

/** Build a valid Electron ASAR buffer from a map of relative paths to Buffer/string contents. */
const UNPACKED = /sherpa-onnx|packages\/speech/u
function buildAsarBuffer(entries) {
  const tree = { files: {} }
  const chunks = []
  let offset = 0
  for (const [rel, raw] of Object.entries(entries)) {
    const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw, 'utf8')
    const parts = rel.split('/')
    let node = tree.files
    for (let i = 0; i < parts.length - 1; i++) {
      node[parts[i]] ??= { files: {} }
      node = node[parts[i]].files
    }
    if (UNPACKED.test(rel)) { node[parts.at(-1)] = { size: buf.length, unpacked: true }; continue }
    node[parts.at(-1)] = { size: buf.length, offset: String(offset) }
    chunks.push(buf)
    offset += buf.length
  }
  const headerJson = Buffer.from(JSON.stringify(tree), 'utf8')
  const alignedJsonSize = (headerJson.length + 3) & ~3
  const headerStringPickleSize = 4 + alignedJsonSize
  const headerPickleSize = 4 + headerStringPickleSize
  const header = Buffer.alloc(16 + alignedJsonSize)
  header.writeUInt32LE(4, 0)
  header.writeUInt32LE(headerPickleSize, 4)
  header.writeUInt32LE(headerStringPickleSize, 8)
  header.writeUInt32LE(headerJson.length, 12)
  headerJson.copy(header, 16)
  return Buffer.concat([header, ...chunks])
}

/** Create a complete synthetic runtime directory that passes `verify.mjs` and digest checks. */
function createSyntheticRuntime(runtimeDir, target = 'mac-arm64') {
  const mac = target !== 'win-x64'
  const platformTuple = target === 'mac-arm64' ? 'darwin-arm64' : target === 'mac-x64' ? 'darwin-x64' : 'win32-x64'
  const exe = mac ? '' : '.exe'
  const profile = join(runtimeDir, 'profile')
  generate(profile)
  const profileManifestPath = join(profile, 'package.json')
  const profileManifest = JSON.parse(readFileSync(profileManifestPath, 'utf8'))
  profileManifest.dependencies['@deepseek-ai/dsh'] = ENGINE_VERSION
  writeFile(profileManifestPath, profileManifest)

  const cliDir = join(runtimeDir, 'node_modules', '@deepseek-ai', 'dsh')
  writeFile(join(cliDir, 'package.json'), { name: '@deepseek-ai/dsh', version: ENGINE_VERSION, exports: { './profile-boot': './boot.js' } })
  writeFile(join(cliDir, 'boot.js'), 'export {}\n')
  for (const name of modules) {
    writeFile(join(runtimeDir, 'node_modules', name, 'package.json'), { name, version: ENGINE_VERSION })
  }
  for (const name of preinstalled) {
    const dir = join(profile, 'node_modules', name)
    writeFile(join(dir, 'package.json'), {
      name,
      version: release.version,
      main: './index.js',
      dsh: { bundle: { patch: './cordis.patch.yml' } },
    })
    writeFile(join(dir, 'index.js'), 'export {}\n')
    writeFile(join(dir, 'cordis.patch.yml'), '[]\n')
  }

  const office = `node_modules/@deepseek-ai/libreoffice-kit-${platformTuple}`
  const pty = `node_modules/node-pty/prebuilds/${platformTuple}`
  const requiredFiles = [
    'LICENSE.dsh',
    'LICENSE.system',
    'boot.mjs',
    'node_modules/@deepseek-ai/dsh-typert-protocol/lib/types/remote-info.js',
    'node_modules/@deepseek-ai/dsh-api-workspace-controller/lib/typert.host.js',
    `${pty}/${mac ? 'pty.node' : 'conpty.node'}`,
    `${office}/prebuilds.json`,
    `${office}/bin/dsoffice${exe}`,
    `node_modules/@vscode/ripgrep-${platformTuple}/bin/rg${exe}`,
    ...(mac ? [`${pty}/spawn-helper`, 'node_modules/@deepseek-ai/node-addon-system-darwin-arm64/bin/system.node'] : []),
  ]
  for (const rel of requiredFiles) {
    const full = join(runtimeDir, rel)
    writeFile(full, rel.endsWith('.json') ? '{}' : 'stub-binary-data')
    if (mac && /\/(?:spawn-helper|dsoffice|rg)$/u.test(rel)) chmodSync(full, 0o755)
  }
  mkdirSync(join(runtimeDir, office, 'licenses'), { recursive: true })
  writeFile(join(runtimeDir, office, 'licenses', 'LICENSE.txt'), 'MPL-2.0\n')

  const sha256 = computeRuntimeDigest(runtimeDir)
  writeFile(join(runtimeDir, 'runtime.json'), {
    target,
    upstream: release.upstream,
    lock: '0'.repeat(64),
    packages: {},
    sha256,
  })
  return { sha256 }
}

/** Create a synthetic macOS `.app` or Windows unpacked installation directory. */
function createSyntheticApp(t, { target = 'mac-arm64', useAsar = false, extraAppFiles = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'vora-installer-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }))
  const mac = target !== 'win-x64'
  const appRoot = mac ? join(root, `${PRODUCT_NAME}.app`) : join(root, 'win-unpacked')
  const resourcesDir = mac ? join(appRoot, 'Contents', 'Resources') : join(appRoot, 'resources')

  if (mac) {
    writeFile(join(appRoot, 'Contents', 'Info.plist'), `<plist><dict><key>CFBundleName</key><string>${PRODUCT_NAME}</string></dict></plist>\n`)
    const execPath = join(appRoot, 'Contents', 'MacOS', PRODUCT_NAME)
    writeFile(execPath, '#!/bin/sh\nexit 0\n')
    chmodSync(execPath, 0o755)
  } else {
    writeFile(join(appRoot, `${PRODUCT_NAME}.exe`), 'MZ-stub')
    writeFile(join(resourcesDir, 'windows-update.exe'), 'MZ-stub')
  }

  const runtimeDir = join(resourcesDir, 'runtime')
  const { sha256 } = createSyntheticRuntime(runtimeDir, target)

  const speech = Object.fromEntries(['packages/speech/worker.mjs', 'node_modules/sherpa-onnx-node/package.json',
    `node_modules/sherpa-onnx-${{ 'mac-arm64': 'darwin-arm64', 'mac-x64': 'darwin-x64', 'win-x64': 'win-x64' }[target]}/sherpa-onnx.node`, speechProgramOf(target)].filter(Boolean).map(file => [file, '{}\n']))
  const appFiles = {
    'package.json': JSON.stringify({
      name: 'vora-agent',
      productName: PRODUCT_NAME,
      version: release.version,
      type: 'module',
      main: 'apps/desktop/main.mjs',
      voraUnsigned: true,
    }, null, 2) + '\n',
    'apps/desktop/main.mjs': 'export const ok = true\n',
    'apps/desktop/preload.cjs': "require('electron')\n",
    'apps/host/child.mjs': 'export const ok = true\n',
    'packages/app-skills/package.json': '{ "type": "module" }\n',
    'packages/app-skills/scan-worker.js': 'export const ok = true\n',
    'packages/migration/index.mjs': 'export const ok = true\n',
    ...speech,
    ...(mac ? {} : {
      'node_modules/sherpa-onnx-win-x64/sherpa-onnx-c-api.dll': 'native',
      'node_modules/sherpa-onnx-win-x64/onnxruntime.dll': 'native',
    }),
    'apps/host/protocol.json': JSON.stringify({
      version: 1,
      engine: release.upstream.commit,
      digest: sha256,
    }, null, 2) + '\n',
    'apps/client/index.html': '<!doctype html><html><body><div id="root"></div></body></html>\n',
    'apps/client/startup.html': '<!doctype html><main role="status"></main>\n',
    'apps/client/startup.css': 'main { display:grid }\n',
    'apps/client/startup.mjs': 'export {}\n',
    'apps/client/app.mjs': 'console.log("Vora Agent")\n',
    'apps/client/NOTICE': 'Vora Agent NOTICE\n',
    'apps/client/Apache-2.0.txt': 'Apache License 2.0\n',
    'apps/client/Hugeicons-LICENSE.md': 'MIT\n',
    'apps/client/live2d-studio-LICENSE.txt': 'MIT\n',
    'apps/client/assets/GoogleSansFlex-OFL.txt': 'OFL 1.1\n',
    'apps/client/assets/IBMPlexMono-OFL.txt': 'OFL 1.1\n',
    ...extraAppFiles,
  }

  if (useAsar) {
    writeFile(join(resourcesDir, 'app.asar'), buildAsarBuffer(appFiles))
    for (const [rel, content] of Object.entries(appFiles)) if (UNPACKED.test(rel)) writeFile(join(resourcesDir, 'app.asar.unpacked', rel), content)
  } else {
    for (const [rel, content] of Object.entries(appFiles)) {
      writeFile(join(resourcesDir, 'app', rel), content)
    }
  }

  return { root, appRoot, resourcesDir, runtimeDir, sha256 }
}

test('brand.mjs exports product identity and substitutes upstream branding', () => {
  assert.equal(PRODUCT_NAME, 'Vora Agent')
  assert.equal(PRODUCT_APP_ID, 'studio.rightkey.vora-agent')
  assert.equal(PRODUCT_PREINSTALLED_BUNDLES.length, preinstalled.length)
  assert.equal(Object.isFrozen(PRODUCT_PREINSTALLED_BUNDLES), true)
  const replaced = brandMessages({ title: 'DeepSeek Harness Settings' })
  assert.equal(replaced.title, 'Vora Agent Settings')
  assert.match(productAttribution('en', '0.2.2-rc.5'), /DeepSeek Harness 0\.2\.2-rc\.5/)
  assert.match(productAttribution('zh-CN', '0.2.2-rc.5'), /基于 DeepSeek Harness 0\.2\.2-rc\.5/)
})

test('Windows icons fill the tile while macOS keeps its outer margin', async () => {
  for (const [target, platform] of [['win-x64', 'win'], ['mac-arm64', 'mac']]) {
    const config = createBuilderConfig({ target, version: release.version, appDir: 'app', runtimeDir: 'runtime', outputDir: 'out' })
    const icon = config[platform].icon
    assert.equal(config.extraResources.find(entry => entry.to === 'icon.png').from, icon)
    for (const size of [32, 48]) {
      const alpha = await sharp(icon).resize(size, size).extractChannel('alpha').raw().toBuffer()
      const middle = size / 2
      const edges = [middle, size * (size - 1) + middle, size * middle, size * middle + size - 1]
      for (const index of edges) assert.equal(alpha[index] >= 128, platform === 'win', `${target} at ${size}px`)
      assert.ok(alpha[0] < 128, 'rounded corner')
      assert.equal(alpha[size * middle + middle], 255)
    }
  }
})

test('builder-config.mjs builds macOS & Windows configs and checksum manifests', t => {
  const dir = mkdtempSync(join(tmpdir(), 'vora-builder-cfg-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  assert.deepEqual(parseTarget('mac-arm64'), { target: 'mac-arm64', label: 'mac', os: 'darwin', arch: 'arm64' })
  assert.throws(() => parseTarget('linux-x64'), /unsupported target/)

  const macCfg = createBuilderConfig({
    target: 'mac-arm64',
    version: '0.1.8',
    appDir: join(dir, 'app'),
    runtimeDir: join(dir, 'runtime'),
    outputDir: join(dir, 'out'),
    signed: false,
  })
  assert.equal(macCfg.appId, PRODUCT_APP_ID)
  assert.equal(macCfg.asar, true)
  assert.equal(macCfg.extraMetadata.voraUnsigned, true)
  assert.equal(macCfg.extraMetadata.dshDesktopUpdateChannel, PRODUCT_UPDATE_CHANNEL)
  assert.equal(macCfg.mac.identity, '-')
  assert.equal(macCfg.dmg.format, 'ULMO')
  assert.ok(macCfg.extraResources.every(entry => entry.to !== 'runtime'))
  assert.equal(typeof macCfg.afterPack, 'function')
  assert.ok(macCfg.mac.signIgnore.includes('/Contents/Resources/runtime/'))

  const winCfg = createBuilderConfig({
    target: 'win-x64',
    version: '0.1.8',
    appDir: join(dir, 'app'),
    runtimeDir: join(dir, 'runtime'),
    outputDir: join(dir, 'out'),
    signed: false,
  })
  assert.equal(winCfg.nsis.differentialPackage, true)
  assert.equal(winCfg.win.target[0].target, 'nsis')
  assert.throws(() => createBuilderConfig({
    target: 'mac-arm64',
    version: '0.1.8',
    appDir: join(dir, 'app'),
    runtimeDir: join(dir, 'runtime'),
    outputDir: join(dir, 'out'),
    signed: true,
    env: {},
  }), /VORA_MACOS_SIGNING_IDENTITY/)

  const yml = createAppUpdateYml()
  assert.match(yml, /provider: generic/)
  assert.match(yml, /channel: nightly/)

  writeFile(join(dir, 'sample.bin'), 'artifact-bytes')
  const manifest = writeChecksumManifest(dir, ['sample.bin'], { target: 'mac-arm64', version: '0.1.8', signed: false })
  assert.equal(manifest.entries.length, 1)
  assert.equal(verifyChecksumFiles(dir), 2)
})

test('verifyInstaller accepts valid unpacked macOS .app and packed ASAR .app', t => {
  const macDir = createSyntheticApp(t, { target: 'mac-arm64', useAsar: false })
  const res1 = verifyInstaller(macDir.appRoot)
  assert.equal(res1.ok, true)
  assert.equal(res1.appMode, 'dir')
  assert.equal(res1.plugins, PRODUCT_PREINSTALLED_BUNDLES.length)
  assert.equal(res1.runtimeSha256, macDir.sha256)

  const macAsar = createSyntheticApp(t, { target: 'mac-arm64', useAsar: true })
  const res2 = verifyInstaller(macAsar.appRoot)
  assert.equal(res2.ok, true)
  assert.equal(res2.appMode, 'asar')
})

test('NSIS updates the default Start menu icon and preserves shortcut metadata and user choices', {
  skip: process.platform !== 'win32',
}, async t => {
  const root = mkdtempSync(join(tmpdir(), 'Vora 图标 & update '))
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))
  const config = createBuilderConfig({ target: 'win-x64', version: release.version, appDir: root, runtimeDir: root, outputDir: root })
  const require = createRequire(join(import.meta.dirname, '../../apps/desktop/package.json'))
  const { getMakeNsisPath, getNsisPluginsPath } = require('app-builder-lib/out/toolsets/windows.js')
  const { nsisTemplatesDir } = require('app-builder-lib/out/targets/nsis/nsisUtil.js')
  const compiler = await getMakeNsisPath()
  const plugins = join(await getNsisPluginsPath(), 'x86-unicode')
  copyFileSync(config.nsis.include, join(root, 'shortcut.nsh'))
  copyFileSync(join(import.meta.dirname, 'tests/windows-shortcut.nsi'), join(root, 'probe.nsi'))
  const options = { cwd: root, windowsHide: true, timeout: 30_000 }
  execFileSync(compiler.path, ['/WX', '/V2', `/DPLUGINS=${plugins}`, `/DTEMPLATES=${nsisTemplatesDir}`,
    `/DAPP_ID=${config.appId}`, 'probe.nsi'], { ...options, env: { ...process.env, ...compiler.env } })
  const powershell = join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe')
  execFileSync(powershell, ['-NoProfile', '-NonInteractive', '-Command', `
    $ErrorActionPreference = 'Stop'
    $app = Join-Path $PWD 'probe.exe'
    $file = Join-Path $PWD 'Vora.lnk'
    $shell = New-Object -ComObject WScript.Shell
    $folder = (New-Object -ComObject Shell.Application).NameSpace($PWD.Path)
    function Test-VoraShortcut($expected, $arguments = '') {
      $process = Start-Process -FilePath $app -WindowStyle Hidden -Wait -PassThru
      if ($process.ExitCode -ne 0) { throw "NSIS failed: $($process.ExitCode)" }
      if (!$expected) {
        if (Test-Path -LiteralPath $file) { throw 'Deleted shortcut recreated' }
        return
      }
      $link = $shell.CreateShortcut($file)
      if ($link.IconLocation -ne $expected -or $link.TargetPath -ne $app -or $link.Arguments -ne $arguments) { throw $link.IconLocation }
      if ($folder.ParseName('Vora.lnk').ExtendedProperty('System.AppUserModel.ID') -ne '${PRODUCT_APP_ID}') { throw 'App ID changed' }
    }
    New-Item -ItemType File -Path fresh | Out-Null
    Test-VoraShortcut "$app,-1"
    Remove-Item -LiteralPath fresh
    $link = $shell.CreateShortcut($file)
    $link.Arguments = '--example'
    $link.IconLocation = "$app,0"
    $link.Save()
    Test-VoraShortcut "$app,-1" '--example'
    Test-VoraShortcut "$app,-1" '--example'
    $link.IconLocation = "$app,2"
    $link.Save()
    Test-VoraShortcut "$app,2" '--example'
    Remove-Item -LiteralPath $file
    Test-VoraShortcut $null
  `], options)
})

test('the packaged Windows helper waits for exit, checks the file again and relaunches after NSIS', {
  skip: process.platform !== 'win32',
}, async t => {
  const root = mkdtempSync(join(tmpdir(), "vora 更新 & install's "))
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))
  const appDir = join(root, 'app')
  const resources = join(appDir, 'resources')
  const runtimeDir = join(root, 'runtime')
  mkdirSync(resources, { recursive: true })
  mkdirSync(runtimeDir)
  const builder = createBuilderConfig({ target: 'win-x64', version: '1.0.0', runtimeDir, appDir, outputDir: root })
  await builder.afterPack({ appOutDir: appDir, packager: { getResourcesDir: () => resources, appInfo: {} } })

  const appPath = join(appDir, 'Test App.exe')
  const source = join(root, 'probe.cs')
  writeFile(source, `using System.IO;
    class Probe {
      static int Main(string[] args) {
        if (args.Length == 0) File.WriteAllText("opened", "yes");
        else File.WriteAllText("setup", string.Join(" ", args));
        return File.Exists("fail") ? 17 : 0;
      }
    }`)
  execFileSync(join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    ['/nologo', '/target:winexe', '/out:' + appPath, source], { windowsHide: true })
  const sha256 = createHash('sha256').update(readFileSync(appPath)).digest('hex')
  const opened = join(appDir, 'opened')
  for (const scenario of ['success', 'replaced', 'failed']) {
    const dir = join(root, scenario)
    mkdirSync(dir)
    const filePath = join(dir, 'New Version.exe')
    const errorPath = join(dir, 'error')
    const setup = join(dir, 'setup')
    copyFileSync(appPath, filePath)
    if (scenario === 'failed') writeFile(join(dir, 'fail'), '')
    const parent = spawn(process.execPath, ['-e', 'process.stdin.resume()'], { windowsHide: true })
    try {
      await startWindowsInstall({ pid: parent.pid, appPath, filePath, errorPath, sha256 })
      assert.equal(existsSync(setup), false)
      assert.equal(existsSync(opened), false)
      if (scenario === 'replaced') writeFile(filePath, 'changed after handoff')
    } finally {
      parent.stdin.end()
    }
    await t.waitFor(() => assert.ok(existsSync(opened)), { timeout: 10_000 })
    rmSync(opened)
    if (scenario === 'replaced') assert.equal(existsSync(setup), false)
    else assert.equal(readFileSync(setup, 'utf8'), '/S /currentuser --updated')
    if (scenario === 'success') assert.equal(existsSync(errorPath), false)
    else assert.equal(readFileSync(errorPath, 'utf8'), scenario === 'failed' ? 'nsis-exit-17' : 'checksum-mismatch')
  }
})

test('verifyInstaller requires the Windows updater outside the ASAR', t => {
  const win = createSyntheticApp(t, { target: 'win-x64', useAsar: true })
  rmSync(join(win.resourcesDir, 'windows-update.exe'))
  assert.throws(() => verifyInstaller(win.appRoot), /Missing Windows executable: .*windows-update\.exe/)
})

test('verifyInstaller checks the Windows recognizer DLL outside the ASAR', t => {
  const winAsar = createSyntheticApp(t, { target: 'win-x64', useAsar: true })
  const result = verifyInstaller(winAsar.appRoot)
  assert.equal(result.ok, true)
  assert.equal(result.kind, 'win-dir')
  assert.equal(result.target, 'win-x64')
  const dll = join(winAsar.resourcesDir, 'app.asar.unpacked', 'node_modules', 'sherpa-onnx-win-x64', 'sherpa-onnx-c-api.dll')
  writeFile(dll, '')
  assert.throws(() => verifyInstaller(winAsar.appRoot), /Empty speech binary: .*sherpa-onnx-c-api\.dll/)
  writeFile(dll, 'espeak-ng')
  assert.throws(() => verifyInstaller(winAsar.appRoot), /GPL-3\.0 code .*sherpa-onnx-c-api\.dll/)
})

test('verifyInstaller rejects official UI leaks in unpacked app/ and packed app.asar', t => {
  for (const [label, extraAppFiles, useAsar, expected] of [
    ['__ModuleLoader__ in JS', { 'apps/client/leak.mjs': 'window.__ModuleLoader__.load()' }, false, /Official UI reference/],
    ['detection pattern outside the migration inventory', { 'packages/migration/other.mjs': 'const pattern = /__ModuleLoader__/u' }, true, /Official UI reference/],
    ['--dsw- CSS variable in ASAR', { 'apps/client/styles.css': ':root { --dsw-bg: #000; }' }, true, /Official UI reference/],
    ['official client package path in ASAR', { 'node_modules/@deepseek-ai/dsh-client-ui-chat/index.js': 'export {}' }, true, /Official UI leak/],
    ['legacy plugin client.js file', { 'apps/client/dsh/client.js': 'export {}' }, false, /Official UI leak/],
  ]) {
    const fx = createSyntheticApp(t, { target: 'mac-arm64', useAsar, extraAppFiles })
    assert.throws(() => verifyInstaller(fx.appRoot), expected, `should reject ${label}`)
  }
})

test('verifyInstaller rejects app modules whose imports the package cannot resolve', t => {
  const dependency = {
    'node_modules/dep/package.json': JSON.stringify({ name: 'dep', exports: { '.': { import: './index.mjs', require: './index.cjs' }, './sub': './sub.mjs' } }),
    'node_modules/dep/index.mjs': "export * from 'nested'\n",
    'node_modules/dep/index.cjs': "require('./lib/loader')\n",
    'node_modules/dep/lib/loader.js': "require('fs')\n",
    'node_modules/dep/sub.mjs': 'export {}\n',
    'node_modules/dep/node_modules/nested/package.json': JSON.stringify({ name: 'nested', main: 'lib/main' }),
    'node_modules/dep/node_modules/nested/lib/main.js': 'module.exports = 1\n',
  }
  const child = (source, extra = dependency) => createSyntheticApp(t, { useAsar: true, extraAppFiles: { 'apps/host/child.mjs': source, ...extra } })
  const accepted = child("import dep from 'dep'\nimport 'dep/sub'\nimport 'node:fs'\n// import 'commented'\nconst load = () => import('dep')\n")
  assert.equal(verifyInstaller(accepted.appRoot).appModules, 8)

  const without = name => Object.fromEntries(Object.entries(dependency).filter(([rel]) => !rel.startsWith(name)))
  for (const [label, fx, expected] of [
    ['a package only a parent directory provides', child("import yaml from 'js-yaml'\n"), /apps\/host\/child\.mjs -> js-yaml/],
    ['a dynamic import', child("await import('absent')\n"), /child\.mjs -> absent/],
    ['a require that neither the app nor the runtime provides', child("require('absent')\n"), /child\.mjs -> absent/],
    ['an unexported subpath', child("import 'dep/private'\n"), /child\.mjs -> dep\/private/],
    ['a missing entry file', child("import 'dep'\n", without('node_modules/dep/index.mjs')), /child\.mjs -> dep$/mu],
    ['a missing transitive package', child("import 'dep'\n", without('node_modules/dep/node_modules')), /dep\/index\.mjs -> nested/],
    ['a missing relative module', child("import './gone.mjs'\n"), /child\.mjs -> \.\/gone\.mjs/],
    ['electron in the Host process', child("import 'electron'\n"), /child\.mjs -> electron/],
  ]) assert.throws(() => verifyInstaller(fx.appRoot), expected, `should reject ${label}`)

  const missingEntry = createSyntheticApp(t, { useAsar: false })
  rmSync(join(missingEntry.resourcesDir, 'app', 'packages', 'app-skills', 'scan-worker.js'))
  assert.throws(() => verifyInstaller(missingEntry.appRoot), /process entry packages\/app-skills\/scan-worker\.js/)
})

test('verifyInstaller accepts official UI detection patterns in the migration inventory', t => {
  const fx = createSyntheticApp(t, {
    target: 'mac-arm64',
    useAsar: true,
    extraAppFiles: { 'packages/migration/inventory.mjs': 'export const officialUi = /@deepseek-ai\\/dsh-(?:client|ui)-|__ModuleLoader__/u' },
  })
  assert.equal(verifyInstaller(fx.appRoot).ok, true)
})

test('verifyInstaller rejects tampered runtime digest and protocol digest mismatch', t => {
  const fx1 = createSyntheticApp(t, { target: 'mac-arm64', useAsar: true })
  writeFile(join(fx1.runtimeDir, 'boot.mjs'), 'tampered-content')
  assert.throws(() => verifyInstaller(fx1.appRoot), /Runtime SHA-256 digest mismatch/)

  const fx2 = createSyntheticApp(t, {
    target: 'mac-arm64',
    useAsar: true,
    extraAppFiles: {
      'apps/host/protocol.json': JSON.stringify({ version: 1, engine: release.upstream.commit, digest: 'f'.repeat(64) }),
    },
  })
  assert.throws(() => verifyInstaller(fx2.appRoot), /Protocol runtime digest mismatch/)
})

test('the first window has its local resources in the Windows archive and Mac directory', t => {
  for (const ext of ['html', 'css', 'mjs']) {
    for (const target of ['win-x64', 'mac-arm64']) {
      const extraAppFiles = { ['apps/client/startup.' + ext]: '' }
      const fx = createSyntheticApp(t, { target, useAsar: target === 'win-x64', extraAppFiles })
      assert.throws(() => verifyInstaller(fx.appRoot), /Missing startup resource/)
    }
  }
})

test('verifyInstaller rejects missing native binary, missing license, and platform pruning violations', t => {
  const missingNative = createSyntheticApp(t, { target: 'mac-arm64', useAsar: true })
  rmSync(join(missingNative.runtimeDir, 'node_modules', 'node-pty', 'prebuilds', 'darwin-arm64', 'pty.node'))
  assert.throws(() => verifyInstaller(missingNative.appRoot), /ENOENT|pty\.node/)

  const missingLicense = createSyntheticApp(t, {
    target: 'mac-arm64',
    useAsar: false,
  })
  rmSync(join(missingLicense.resourcesDir, 'app', 'apps', 'client', 'NOTICE'))
  assert.throws(() => verifyInstaller(missingLicense.appRoot), /Missing required client license/)

  const foreignPrebuild = createSyntheticApp(t, { target: 'mac-arm64', useAsar: true })
  writeFile(join(foreignPrebuild.runtimeDir, 'node_modules', 'node-pty', 'prebuilds', 'win32-x64', 'conpty.node'), 'foreign')
  const updatedSha = computeRuntimeDigest(foreignPrebuild.runtimeDir)
  const runtimeJson = JSON.parse(readFileSync(join(foreignPrebuild.runtimeDir, 'runtime.json'), 'utf8'))
  runtimeJson.sha256 = updatedSha
  writeFile(join(foreignPrebuild.runtimeDir, 'runtime.json'), runtimeJson)
  assert.throws(() => verifyInstaller(foreignPrebuild.appRoot), /Platform pruning violation/)

  const unprunedScript = createSyntheticApp(t, { target: 'mac-arm64', useAsar: true })
  writeFile(join(unprunedScript.resourcesDir, 'apps', 'content', 'native', 'build-parse.mjs'), 'console.log(1)')
  assert.throws(() => verifyInstaller(unprunedScript.appRoot), /Platform pruning violation/)
})

test('verifyInstaller rejects corrupt ASAR, corrupt ZIP archive, and corrupt blockmap', t => {
  const corruptAsar = createSyntheticApp(t, { target: 'mac-arm64', useAsar: true })
  writeFile(join(corruptAsar.resourcesDir, 'app.asar'), Buffer.from('not-an-asar-header'))
  assert.throws(() => readAsarArchive(join(corruptAsar.resourcesDir, 'app.asar')), /Corrupt ASAR archive/)
  assert.throws(() => verifyInstaller(corruptAsar.appRoot), /Corrupt ASAR archive/)

  const tempDir = mkdtempSync(join(tmpdir(), 'vora-corrupt-'))
  t.after(() => rmSync(tempDir, { recursive: true, force: true }))
  const badZip = join(tempDir, 'bad.zip')
  writeFile(badZip, 'definitely-not-a-zip-file')
  assert.throws(() => verifyInstaller(badZip), /Corrupt archive/)

  const badBlockmap = join(tempDir, 'bad.blockmap')
  writeFile(badBlockmap, 'not-gzipped-blockmap-data')
  assert.throws(() => verifyBlockmap(badBlockmap), /Corrupt blockmap/)
})

test('verifyInstaller validates artifacts directory with the update manifest, nightly-mac.yml, zip, dmg, blockmap, and checksums', async t => {
  const { targetUpdateManifest } = await import('./package.mjs')
  const fx = createSyntheticApp(t, { target: 'mac-arm64', useAsar: true })
  const outDir = mkdtempSync(join(tmpdir(), 'vora-artifacts-dir-'))
  t.after(() => rmSync(outDir, { recursive: true, force: true }))

  const zipName = `${PRODUCT_ARTIFACT_PREFIX}-${release.version}-mac-arm64-unsigned.zip`
  const zipPath = join(outDir, zipName)
  if (process.platform === 'darwin') {
    execFileSync('ditto', ['-c', '-k', '--keepParent', fx.appRoot, zipPath], { windowsHide: true })
  } else {
    execFileSync('tar', ['-a', '-cf', zipPath, '-C', fx.root, `${PRODUCT_NAME}.app`], { windowsHide: true })
  }
  const blockmapName = `${zipName}.blockmap`
  writeFile(join(outDir, blockmapName), gzipSync(Buffer.from(JSON.stringify({ version: '2', files: [{ name: 'file', offset: 0, sizes: [1], checksums: ['abc'] }] }))))

  const zipBytes = readFileSync(zipPath)
  const sha512 = createHash('sha512').update(zipBytes).digest('base64')
  const ymlPath = join(outDir, 'nightly-mac.yml')
  writeFile(ymlPath, yaml.dump({
    version: release.version,
    path: zipName,
    sha512,
    files: [{ url: zipName, sha512, size: statSync(zipPath).size }],
  }))
  const dmgName = `${PRODUCT_ARTIFACT_PREFIX}-${release.version}-mac-arm64-unsigned.dmg`
  writeFile(join(outDir, dmgName), 'synthetic-dmg-bytes')
  const checksums = writeChecksumManifest(outDir, [zipName, dmgName, blockmapName, 'nightly-mac.yml'], {
    target: 'mac-arm64',
    version: release.version,
    signed: false,
  })
  assert.throws(() => verifyInstaller(outDir), /Expected one update manifest/)
  const update = targetUpdateManifest(parseTarget('mac-arm64'), release, checksums.entries)
  assert.equal(update.name, 'manifest-darwin-arm64.json')
  assert.deepEqual([update.manifest.package.url, update.manifest.installer.url], [zipName, dmgName])
  writeFile(join(outDir, update.name), JSON.stringify(update.manifest))

  const result = verifyInstaller(outDir)
  assert.equal(result.ok, true)
  assert.equal(result.kind, 'artifacts-dir')
  assert.deepEqual(result.manifests, [{ file: update.name, version: release.version, minimumVersion: release.minimumVersion, files: [zipName, dmgName] }])
  assert.equal(result.blockmaps, 1)
  assert.equal(result.zipAudits.length, 1)
  assert.equal(result.zipAudits[0].ok, true)

  // A same-size change to the installer fails the manifest's SHA-256.
  writeFile(join(outDir, dmgName), 'synthetic-dmg-BYTES')
  assert.throws(() => verifyUpdateManifest(join(outDir, update.name)), /SHA-256 mismatch/)

  // Tamper the zip and verify channel YAML rejects it.
  writeFile(zipPath, Buffer.concat([zipBytes, Buffer.from('tamper')]))
  assert.throws(() => verifyChannelMetadata(ymlPath), /SHA-512 mismatch/)
})

test('the speech recognizer and the speech program are packed for their platform, outside the archive', () => {
  const files = (native, unpacked = true, program = 'speech.exe') => new Map(['packages/speech/worker.mjs', `packages/speech/bin/${program}`, 'node_modules/sherpa-onnx-node/package.json', ...native.flatMap(name => [`node_modules/${name}/package.json`, `node_modules/${name}/sherpa-onnx.node`])].map(name => [name, { unpacked, read: () => Buffer.from('native') }]))
  const windows = files(['sherpa-onnx-win-x64'])
  const dll = 'node_modules/sherpa-onnx-win-x64/sherpa-onnx-c-api.dll'
  assert.throws(() => verifySpeechEngine(windows, 'asar', 'win-x64'), /Missing speech file: .*sherpa-onnx-c-api\.dll/)
  windows.set(dll, { unpacked: true, read: () => Buffer.from('native') })
  assert.throws(() => verifySpeechEngine(windows, 'asar', 'win-x64'), /Missing speech file: .*onnxruntime\.dll/)
  windows.set('node_modules/sherpa-onnx-win-x64/onnxruntime.dll', { unpacked: true, read: () => Buffer.from('native') })
  verifySpeechEngine(windows, 'asar', 'win-x64')
  windows.set('node_modules/sherpa-onnx-win-x64/onnxruntime.dll', { unpacked: true, read: () => Buffer.alloc(0) })
  assert.throws(() => verifySpeechEngine(windows, 'asar', 'win-x64'), /Empty speech binary: .*onnxruntime\.dll/)
  assert.throws(() => verifySpeechEngine(files(['sherpa-onnx-win-x64'], false), 'asar', 'win-x64'), /cannot be loaded/)
  assert.throws(() => verifySpeechEngine(files(['sherpa-onnx-darwin-arm64']), 'dir', 'mac-x64'), /Missing speech file: node_modules\/sherpa-onnx-darwin-x64/)
  assert.throws(() => verifySpeechEngine(files(['sherpa-onnx-darwin-arm64', 'sherpa-onnx-darwin-x64'], true, 'speech'), 'dir', 'mac-arm64'), /foreign package/)
  assert.throws(() => verifySpeechEngine(files(['sherpa-onnx-darwin-arm64']), 'dir', 'mac-arm64'), /Missing speech file: packages\/speech\/bin\/speech/)
  verifySpeechEngine(files(['sherpa-onnx-darwin-x64']), 'dir', 'mac-x64')
  const gpl = files(['sherpa-onnx-darwin-x64'])
  gpl.set('node_modules/sherpa-onnx-darwin-x64/libsherpa-onnx-c-api.dylib', { unpacked: true, read: () => Buffer.from('/usr/share/espeak-ng-data') })
  assert.throws(() => verifySpeechEngine(gpl, 'dir', 'mac-x64'), /GPL-3\.0 code \(espeak-ng\) in node_modules\/sherpa-onnx-darwin-x64\/libsherpa-onnx-c-api\.dylib/)
})

test('stageAppDirectory and builder-config include migration modules and brand.mjs without test files', async t => {
  const { stageAppDirectory } = await import('./package.mjs')
  const { pathToFileURL } = await import('node:url')
  const { existsSync, readdirSync } = await import('node:fs')
  const { matchesGlob, sep } = await import('node:path')
  const fx = createSyntheticApp(t, { target: 'mac-arm64', useAsar: false })
  const stagedApp = join(fx.root, 'staged-app')
  await stageAppDirectory({
    appDir: stagedApp,
    runtimeDir: fx.runtimeDir,
    version: release.version,
    signed: false,
  })

  for (const rel of [
    'independent/brand.mjs',
    'packages/migration/index.mjs',
    'packages/migration/lock.mjs',
    'packages/migration/inventory.mjs',
    'packages/migration/snapshot.mjs',
    'packages/migration/convert.mjs',
    'packages/migration/verify.mjs',
    'packages/migration/rollback.mjs',
    'packages/migration/data-home.mjs',
    'packages/data-home/index.mjs',
    'apps/desktop/main.mjs',
    'apps/desktop/updater.mjs',
    'apps/desktop/windows-install.mjs',
    'apps/desktop/update-manifest.mjs',
    'apps/desktop/rename.mjs',
  ]) {
    assert.ok(existsSync(join(stagedApp, rel)), `staged app must include ${rel}`)
  }
  assert.equal(existsSync(join(stagedApp, 'packages/migration/migration.test.mjs')), false, 'staged app must exclude *.test.mjs')
  assert.equal(existsSync(join(stagedApp, 'apps/desktop/updater.test.mjs')), false, 'staged app must exclude updater.test.mjs')

  // Verify staged modules import cleanly with zero ERR_MODULE_NOT_FOUND.
  const migrationMod = await import(pathToFileURL(join(stagedApp, 'packages/migration/index.mjs')).href)
  assert.equal(typeof migrationMod.runMigration, 'function')
  const updaterMod = await import(pathToFileURL(join(stagedApp, 'apps/desktop/updater.mjs')).href)
  assert.equal(typeof updaterMod.createDesktopUpdater, 'function')

  const cfg = createBuilderConfig({
    target: 'mac-arm64',
    version: release.version,
    appDir: stagedApp,
    runtimeDir: fx.runtimeDir,
    outputDir: join(fx.root, 'out'),
    signed: false,
  })
  assert.deepEqual(readFileSync(join(stagedApp, 'icon.png')), readFileSync(cfg.mac.icon))
  assert.ok(cfg.files.includes('packages/migration/**/*'), 'builder-config files must include packages/migration/**/*')
  assert.ok(cfg.files.includes('independent/brand.mjs'), 'builder-config files must include independent/brand.mjs')

  // Emulate the packed file list, then follow imports from every process entry.
  const patterns = cfg.files.filter(entry => typeof entry === 'string')
  const copied = cfg.files.filter(entry => typeof entry === 'object')
  const packed = rel => copied.some(({ from }) => rel.startsWith(`${from}/`)) ||
    (patterns.some(glob => !glob.startsWith('!') && matchesGlob(rel, glob)) &&
      !patterns.some(glob => glob.startsWith('!') && matchesGlob(rel, glob.slice(1))))
  const files = new Map(readdirSync(stagedApp, { recursive: true })
    .map(file => file.split(sep).join('/'))
    .filter(rel => packed(rel) && statSync(join(stagedApp, rel)).isFile())
    .map(rel => [rel, { read: () => readFileSync(join(stagedApp, rel)) }]))
  verifyNoOfficialUi(files)
  assert.throws(() => verifyModuleImports(files, fx.runtimeDir), /connection\.mjs -> @modelcontextprotocol\/client\/stdio/)
  for (const name of ['sharp', '@modelcontextprotocol/client', '@deepseek-ai/dsh-subprocess']) {
    writeFile(join(fx.runtimeDir, 'node_modules', name, 'package.json'), { name })
  }
  assert.ok(verifyModuleImports(files, fx.runtimeDir) > 50)
  assert.deepEqual(readdirSync(join(stagedApp, 'node_modules')).sort(), ['@noble', 'argparse', 'js-yaml', 'sherpa-onnx-darwin-arm64', 'sherpa-onnx-node'],
    'only packages the Desktop and Host processes load are staged')

  for (const rel of files.keys()) if (rel.startsWith('node_modules/')) files.delete(rel)
  assert.throws(() => verifyModuleImports(files, fx.runtimeDir), /packages\/partners\/core\/partners\/memory\.js -> js-yaml/)
})
