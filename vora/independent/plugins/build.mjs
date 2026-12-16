/** Stage the active Vora Host plugins in a fresh independent runtime. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, matchesGlob, resolve } from 'node:path'
import { preinstalled } from '../profile/generate.mjs'
import { buildParseBinaries } from '../../packages/dsh-content/native/build-parse.js'
import { verifyBrowserBundle, verifyWindowsBrowser } from '../../packages/dsh-content/dsh/social-browser.js'
import { verifyParseBundle } from '../../packages/dsh-content/dsh/parse-service.js'
import release from '../../release.json' with { type: 'json' }

const vora = resolve(import.meta.dirname, '../..')
const targets = { 'mac-arm64': 'darwin-arm64', 'win-x64': 'win32-x64' }
const [runtime, platform] = process.argv.slice(2)
if (process.argv.length !== 4 || !Object.hasOwn(targets, platform) || !runtime) {
  throw Error('Usage: node build.mjs <runtime> <mac-arm64|win-x64>')
}
const target = targets[platform]
const scope = resolve(runtime, 'profile/node_modules/@dsh-plugins')
const json = path => JSON.parse(readFileSync(path))
const write = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })
const lock = readFileSync(join(vora, 'package-lock.json'))
const packages = JSON.parse(lock).packages
const dependencies = new Map()

// npm hoists shared dependencies. Keep the same relative layout under the scope
// so dsh-news can resolve undici 8 while cheerio and dsh-content resolve 7.
function collect(key, manifest) {
  assert.deepEqual(manifest.dependencies ?? {}, packages[key].dependencies ?? {}, key)
  for (const dep of Object.keys(manifest.dependencies ?? {})) {
    let base = key
    while (base && !packages[base + '/node_modules/' + dep]) {
      const parent = base.lastIndexOf('/node_modules/')
      base = parent < 0 ? '' : base.slice(0, parent)
    }
    const path = (base ? base + '/' : '') + 'node_modules/' + dep
    if (dependencies.has(path)) continue
    const record = packages[path]
    assert.ok(record?.integrity && !dep.startsWith('@deepseek-ai/'), 'Missing or external Host dependency: ' + path)
    const source = join(vora, path)
    const pkg = json(join(source, 'package.json'))
    assert.equal(pkg.name, dep, path)
    assert.equal(pkg.version, record.version, path)
    assert.ok(pkg.license, path)
    for (const peer of Object.keys(pkg.peerDependencies ?? {})) assert.ok(pkg.peerDependenciesMeta?.[peer]?.optional, 'Review required peer: ' + peer)
    assert.equal(Object.keys(pkg.optionalDependencies ?? {}).length, 0, 'Review optional dependencies: ' + dep)
    dependencies.set(path, { version: pkg.version, license: pkg.license, integrity: record.integrity })
    collect(path, pkg)
  }
}

function copyTree(source, destination) {
  cpSync(source, destination, {
    recursive: true, force: false, errorOnExist: true,
    filter(path) {
      if (basename(path) === 'node_modules') return false
      assert.ok(!lstatSync(path).isSymbolicLink(), 'Unexpected link: ' + path)
      return true
    },
  })
}

// Select only the paused entry. Re-enabling voice requires a new native dependency review.
function pausedEntry(source) {
  const text = readFileSync(join(source, 'dsh/index.js'), 'utf8').replaceAll('\r\n', '\n')
  const declarations = text.match(/^export const name = 'dsh-plugins-dsh-call'\nexport const inject = \['connection', 'webServer', 'tools'\]$/mu)
  assert.ok(declarations && /^export async function apply\(\) \{\}$/mu.test(text), 'Review changed call entry')
  return declarations[0] + '\nexport async function apply() {}\n'
}

function copyHostFiles(source, destination, files) {
  const includes = files.filter(pattern => !pattern.startsWith('!'))
  const excludes = ['dsh/client.js', 'native', 'node_modules', ...files.filter(p => p.startsWith('!')).map(p => p.slice(1))]
  const matches = (file, patterns) => patterns.some(pattern => matchesGlob(file, pattern) || file.startsWith(pattern + '/'))
  function visit(relative) {
    for (const entry of readdirSync(join(source, relative), { withFileTypes: true })) {
      const file = relative ? relative + '/' + entry.name : entry.name
      if (matches(file, excludes)) continue
      if (entry.isDirectory()) {
        if (includes.some(p => p.startsWith(file + '/')) || matches(file, includes)) visit(file)
      } else if (matches(file, includes)) {
        assert.ok(entry.isFile(), file)
        mkdirSync(dirname(join(destination, file)), { recursive: true })
        copyFileSync(join(source, file), join(destination, file))
      }
    }
  }
  visit('')
}

async function nativeFiles(source, destination) {
  const native = join(destination, 'native')
  const browser = join(native, 'binaries', target)
  const parse = join(native, 'content-parse')
  const mac = target === 'darwin-arm64'
  const code = mac ? 'SocialBrowser.swift' : 'SocialBrowser.cs'
  copyTree(join(source, 'native/binaries', target), browser)
  copyFileSync(join(source, 'native', code), join(native, code))
  if (mac) await verifyBrowserBundle(browser, { arch: 'arm64' })
  else {
    await verifyWindowsBrowser(browser)
    for (const file of ['LICENSE.txt', 'NOTICE.txt']) assert.ok(lstatSync(join(browser, file)).size)
  }
  await buildParseBinaries({ targets: [target], output: parse })
  const executable = await verifyParseBundle(join(parse, target), target)
  if (mac) assert.ok(lstatSync(executable).mode & 0o111)
  assert.ok(lstatSync(join(parse, 'THIRD_PARTY_NOTICES.txt')).size)
}

mkdirSync(scope, { recursive: true })
for (const name of preinstalled) {
  const id = basename(name)
  const source = join(vora, 'packages', id)
  const destination = join(scope, id)
  const manifest = json(join(source, 'package.json'))
  assert.equal(manifest.name, name)
  mkdirSync(destination)
  if (id === 'dsh-call') {
    mkdirSync(join(destination, 'dsh'))
    writeFileSync(join(destination, 'dsh/index.js'), pausedEntry(source))
    copyFileSync(join(source, 'cordis.patch.yml'), join(destination, 'cordis.patch.yml'))
    mkdirSync(join(destination, 'prompts'))
    copyFileSync(join(source, 'prompts/rules.json'), join(destination, 'prompts/rules.json'))
    delete manifest.dependencies
  } else {
    collect('packages/' + id, manifest)
    copyHostFiles(source, destination, manifest.files)
    if (id === 'dsh-content') await nativeFiles(source, destination)
  }
  manifest.version = release.version
  delete manifest.dsh.client
  delete manifest.exports['./client']
  delete manifest.devDependencies
  delete manifest.files
  delete manifest.scripts
  for (const peer of ['react', 'react-dom']) delete manifest.peerDependencies?.[peer]
  write(join(destination, 'package.json'), manifest)
  for (const file of [...Object.values(manifest.exports), manifest.dsh.bundle.patch]) assert.ok(existsSync(join(destination, file)), name + ' ' + file)
}

for (const key of dependencies.keys()) {
  copyTree(join(vora, key), join(scope, key.replace(/^packages\//u, '')))
}
write(join(scope, 'inventory.json'), {
  target, version: release.version, plugins: preinstalled,
  lockSha256: createHash('sha256').update(lock).digest('hex'),
  dependencies: Object.fromEntries(dependencies),
})
console.log('Vora Host plugins installed', { target, plugins: preinstalled.length, dependencies: dependencies.size })
