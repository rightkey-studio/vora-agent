/** Rechecks the M0 release inventory without packaging or starting the app. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { PRODUCT_PREINSTALLED_BUNDLES } from '../../independent/brand.mjs'
import baseline from './release.json' with { type: 'json' }

const { values } = parseArgs({ options: { tarballs: { type: 'string' }, asar: { type: 'string' } } })
const root = resolve(import.meta.dirname, '../../..')
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const at = (commit, path) => execFileSync('git', ['show', commit + ':' + path], { cwd: root, maxBuffer: 16 * 1024 * 1024 })
const { revisions, plugins, assets } = baseline
for (const { commit, release, locks } of Object.values(revisions)) {
  assert.deepEqual(JSON.parse(at(commit, 'vora/release.json')), release)
  for (const [path, hash] of Object.entries(locks)) assert.equal(digest(at(commit, path)), hash, path)
}
const { release } = revisions.production
assert.deepEqual(Object.keys(plugins).sort(), [...PRODUCT_PREINSTALLED_BUNDLES].sort())
const content = '@dsh-plugins/dsh-content'
function isPrunedContentNativeFile(file, platform, key) {
  if (!file.startsWith('native/')) return false
  if (file === 'native/build-parse.js' || file.endsWith('/build-parse.js')) return true
  if (file === 'native/content-parse/THIRD_PARTY_NOTICES.txt') return false
  if (file.startsWith('native/binaries/')) return !file.startsWith('native/binaries/' + key + '/')
  if (file.startsWith('native/content-parse/')) return !file.startsWith('native/content-parse/' + key + '/')
  if (file === 'native/SocialBrowser.swift') return platform !== 'darwin'
  if (file === 'native/SocialBrowser.cs') return platform !== 'win32'
  return false
}
const platformFiles = (name, platform, arch) => plugins[name].files.filter(file =>
  !(name === content && isPrunedContentNativeFile(file, platform, platform + '-' + arch)))
for (const [platform, arch] of [['darwin', 'arm64'], ['darwin', 'x64'], ['win32', 'x64']]) {
  const key = platform + '-' + arch
  const files = platformFiles(content, platform, arch).filter(f => f.startsWith('native/'))
  const browser = platform === 'darwin' ? 'SocialBrowser.swift' : 'SocialBrowser.cs'
  const expected = plugins[content].files.filter(f => f.startsWith('native/binaries/' + key + '/') ||
    f.startsWith('native/content-parse/' + key + '/') || f === 'native/' + browser || f === 'native/content-parse/THIRD_PARTY_NOTICES.txt')
  assert.deepEqual(files, expected)
  const suffix = platform === 'darwin' ? '' : '.exe'
  assert.ok(files.includes('native/binaries/' + key + '/DSHContentBrowser' + suffix))
  assert.ok(files.includes('native/content-parse/' + key + '/content-parse' + suffix))
  assert.ok(isPrunedContentNativeFile('native/build-parse.js', platform, key))
  console.log(key, files.length, 'native files after pruning')
}

for (const [name, { asset, files, version }] of Object.entries(plugins)) {
  assert.equal(version, release.version)
  assert.ok(files.includes('dsh/client.js') && files.includes('dsh/index.js'))
  const entry = assets.find(a => a.name === asset)
  assert.ok(entry)
  if (values.tarballs) {
    const path = resolve(values.tarballs, asset)
    const bytes = readFileSync(path)
    assert.equal(bytes.length, entry.size, asset)
    assert.equal('sha256:' + digest(bytes), entry.digest, asset)
    const tar = process.platform === 'win32' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar'
    const list = execFileSync(tar, ['-tf', path], { encoding: 'utf8' }).trimEnd().split(/\r?\n/u)
    assert.deepEqual(list.sort(), files.map(f => 'package/' + f))
    const manifest = JSON.parse(execFileSync(tar, ['-xOf', path, 'package/package.json']))
    assert.equal(manifest.name, name)
    assert.equal(manifest.version, version)
  }
}

if (values.asar) {
  const app = resolve(values.asar)
  const desktop = createRequire(join(root, 'apps/desktop/package.json'))
  const asar = createRequire(desktop.resolve('app-builder-lib'))('@electron/asar')
  const json = file => JSON.parse(asar.extractFile(app, file))
  const runtime = json('dsh/desktop-runtime.json')
  assert.equal(json('package.json').version, release.shell)
  assert.equal('dsh-v' + runtime.release.version, release.upstream.tag)
  assert.deepEqual([runtime.platform, runtime.arch], ['darwin', 'arm64'])
  for (const [name, version] of Object.entries(baseline.macNative)) {
    assert.equal(json('dsh/node_modules/' + name + '/package.json').version, version, name)
  }
  for (const [name, plugin] of Object.entries(plugins)) {
    const prefix = 'node_modules/' + name + '/'
    assert.equal(json('dsh/' + prefix + 'package.json').version, plugin.version)
    const records = runtime.files.filter(f => f.path.startsWith(prefix) && !f.path.startsWith(prefix + 'node_modules/'))
    assert.deepEqual(records.map(f => f.path.slice(prefix.length)).sort(), platformFiles(name, runtime.platform, runtime.arch))
    for (const file of records) assert.equal(digest(asar.extractFile(app, 'dsh/' + file.path)), file.sha256, file.path)
  }
  console.log('mac-arm64 sealed plugin files verified', runtime.release)
}
console.log('M0 revisions, lock digests and platform rules verified', { releaseTarballs: values.tarballs ? 8 : 'unchecked', macApp: values.asar ? 'verified' : 'unchecked' })
