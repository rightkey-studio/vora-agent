/** Assemble a directory installation with a private data profile for dual-platform verification. */
import { buildClient } from './client.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { verify } from './verify.mjs'
import release from '../release.json' with { type: 'json' }

const root = resolve(import.meta.dirname, '..')
const [source, engine, target] = process.argv.slice(2).map(path => resolve(path))
const mac = process.platform === 'darwin'
assert.equal(readFileSync(join(engine, 'version'), 'utf8').trim(), '44.7.0')
assert.equal(mac ? process.arch : process.platform + '-' + process.arch, mac ? 'arm64' : 'win32-x64')
const identity = JSON.parse(readFileSync(join(source, 'runtime.json')))
assert.equal(identity.target, mac ? 'mac-arm64' : 'win-x64')
verify(source)
mkdirSync(target)
let resources
if (mac) {
  const app = join(target, 'Vora Agent.app')
  execFileSync('ditto', [join(engine, 'Electron.app'), app])
  resources = join(app, 'Contents/Resources')
  const plist = join(app, 'Contents/Info.plist')
  for (const [key, value] of Object.entries({
    CFBundleName: 'Vora Agent', CFBundleDisplayName: 'Vora Agent', CFBundleExecutable: 'Vora Agent',
    CFBundleIdentifier: 'studio.rightkey.vora-agent.independent', CFBundleShortVersionString: release.version,
  })) execFileSync('plutil', ['-replace', key, '-string', value, plist])
  renameSync(join(app, 'Contents/MacOS/Electron'), join(app, 'Contents/MacOS/Vora Agent'))
  for (const file of ['LICENSE', 'LICENSES.chromium.html']) copyFileSync(join(engine, file), join(target, file))
} else {
  cpSync(engine, target, { recursive: true })
  renameSync(join(target, 'electron.exe'), join(target, 'Vora Agent.exe'))
  resources = join(target, 'resources')
}
const app = join(resources, 'app')
mkdirSync(app)
const write = (file, value) => writeFileSync(join(app, file), JSON.stringify(value, null, 2) + '\n')
write('package.json', { name: 'vora-agent-independent', productName: 'Vora Agent', version: release.version,
  private: true, type: 'module', main: 'apps/desktop/main.mjs' })
await buildClient(join(app, 'apps/client'))
for (const path of ['apps/desktop', 'apps/host', 'packages/client-api', 'packages/runtime-adapter', 'packages/migration']) {
  cpSync(join(root, path), join(app, path), { recursive: true, filter: file =>
    !/(?:\.test\.mjs|\.md|\.d\.mts|^(?:.*-)?smoke\.mjs$|^integration\.mjs$|^node_modules|\.m)$/.test(basename(file)) })
}
mkdirSync(join(app, 'independent'), { recursive: true })
copyFileSync(join(import.meta.dirname, 'brand.mjs'), join(app, 'independent/brand.mjs'))
const contract = JSON.parse(readFileSync(join(root, 'apps/host/protocol.json')))
assert.equal(identity.upstream.commit, contract.engine)
write('apps/host/protocol.json', { ...contract, digest: identity.sha256 })
copyFileSync(join(root, 'brand/icon-1024.png'), join(app, 'icon.png'))
cpSync(source, join(resources, 'runtime'), { recursive: true })
if (mac) {
  const headers = resolve(dirname(process.execPath), '../include/node')
  execFileSync('clang', ['-fobjc-arc', '-bundle', '-undefined', 'dynamic_lookup', '-framework', 'AppKit',
    '-I', headers, join(root, 'apps/desktop/native-test.m'), '-o', join(app, 'apps/desktop/native-test.node')])
  execFileSync('codesign', ['--force', '--sign', '-', join(target, 'Vora Agent.app')])
}
console.log('Staged Vora desktop', identity.target)
