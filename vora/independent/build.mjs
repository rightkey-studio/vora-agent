/** Assemble the Host from an independently built upstream tree, outside the checkout. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { generate, presets } from './profile/generate.mjs'
import { shipsInRuntime } from './runtime-files.mjs'
import { loadApprovedUpstream } from './upgrade/lock.mjs'

function parseArgs(argv) {
  const positional = []
  const opts = {
    candidate: null,
    candidateCommit: null,
    engineVersion: null,
    allowUnlockedModules: false,
    profilePatch: null,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--candidate') opts.candidate = argv[++i]
    else if (arg === '--candidate-commit') opts.candidateCommit = argv[++i]
    else if (arg === '--engine-version') opts.engineVersion = argv[++i]
    else if (arg === '--allow-unlocked-modules') opts.allowUnlockedModules = true
    else if (arg === '--profile-patch') opts.profilePatch = resolve(argv[++i])
    else if (arg.startsWith('--')) throw new Error(`Unknown argument: ${arg}`)
    else positional.push(arg)
  }
  const [input, output, target] = positional
  assert.ok(
    input && output && ['mac-arm64', 'win-x64'].includes(target),
    'Usage: build.mjs <compiled upstream> <new runtime> mac-arm64|win-x64 [--candidate <tag>] [--candidate-commit <sha>] [--engine-version <ver>]',
  )
  return { input, output, target, ...opts }
}

const opts = parseArgs(process.argv.slice(2))
const isCandidate = Boolean(opts.candidate || opts.candidateCommit || opts.engineVersion)
const src = fs.realpathSync(opts.input)
const root = resolve(opts.output)
const platform = opts.target === 'mac-arm64' ? 'darwin-arm64' : 'win32-x64'
const read = path => JSON.parse(fs.readFileSync(path, 'utf8'))
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n')
const digest = path => createHash('sha256').update(fs.readFileSync(path)).digest('hex')
const lock = digest(join(src, 'pnpm-lock.yaml'))

const approved = loadApprovedUpstream()
if (!isCandidate) {
  assert.equal(lock, approved.pnpmLockSha256, 'pnpm-lock.yaml SHA-256 differs from runtime-lock.json')
  for (const file of ['cordis.patch.yml', ...presets.map(name => 'presets/' + name + '.patch.yml')]) {
    const path = 'packages/bundle/web-app/' + file
    assert.equal(digest(join(src, path)), digest(resolve(import.meta.dirname, '../..', path)), path)
  }
}

const workspace = new Map()
for (const pattern of ['packages/*/*', 'vendor/*', 'apps/cli', 'native/system/packages/*']) {
  for (const path of fs.globSync(pattern + '/package.json', { cwd: src })) {
    const file = join(src, path)
    workspace.set(read(file).name, dirname(file))
  }
}
const cli = '@deepseek-ai/dsh'
const cliVersion = read(join(workspace.get(cli), 'package.json')).version
const engine = isCandidate
  ? (opts.engineVersion ?? (opts.candidate ? opts.candidate.replace(/^dsh-v/, '') : cliVersion))
  : approved.engineVersion
assert.equal(cliVersion, engine, `CLI version (${cliVersion}) differs from expected engine version (${engine})`)
const launcher = ['app-boot', 'official-bundles', 'home-paths', 'http-proxy', 'launch-environment', 'cmdline'].map(id => cli + '-' + id)
const installed = new Map()
const inventory = {}
const top = join(root, 'node_modules')
fs.mkdirSync(root)

function locate(name, from) {
  if (workspace.has(name)) return workspace.get(name)
  if (from.startsWith(join(src, '.windows') + sep) && name === 'node-addon-native-custom-loader') {
    const version = read(join(from, 'package.json')).dependencies[name]
    return join(src, 'node_modules/.pnpm', name + '@' + version, 'node_modules', name)
  }
  const paths = createRequire(join(from, 'package.json')).resolve.paths(name)
  const dir = [...paths.map(path => join(path, name)), join(src, '.windows', name)]
    .find(path => path.startsWith(src + sep) && fs.existsSync(join(path, 'package.json')))
  assert.ok(dir, 'Missing ' + name + ' in ' + from)
  const real = fs.realpathSync(dir)
  assert.ok(real.startsWith(src + sep), 'Dependency outside build tree: ' + real)
  return real
}

function hostPackage(dir, dest, pkg) {
  const names = ['lib', 'locale', 'assets', 'skills', 'cordis.patch.yml', 'LICENSE', 'LICENSE.md', 'NOTICE']
  if (pkg.name.startsWith('@deepseek-ai/node-addon-system-')) names.push('bin')
  for (const name of names) {
    const path = join(dir, name)
    if (!fs.existsSync(path)) continue
    fs.cpSync(path, join(dest, name), { recursive: true, filter(file) {
      if (name === 'skills' && relative(path, file).split(sep).join('/') === 'dsh-doc/templates/decoration') return false
      if (name !== 'lib' || file === path) return true
      if (pkg.name === cli) return /^profile-boot(?:-[\w-]+)?\.js$/.test(basename(file))
      return !/^(types$|client(?:\.|$)|typert\.remote-client)|\.(map|ts|tsbuildinfo)$/.test(basename(file))
    } })
  }
  if (pkg.name === '@deepseek-ai/dsh-agent-preset') {
    const doc = join(dest, 'skills/dsh-doc/SKILL.md')
    if (fs.existsSync(doc)) {
      fs.writeFileSync(doc, fs.readFileSync(doc, 'utf8').replace(/^\| UI plugin template .*\n/m, ''))
    }
  }
  delete pkg.dsh?.client
  for (const key of Object.keys(pkg.exports ?? {})) {
    if (/^\.\/(client|src\/|remote-client)/.test(key) || /typert.remote-client/.test(pkg.exports[key]?.default ?? '')) delete pkg.exports[key]
  }
  // Some public Host subpaths resolve directly to TypeScript's JavaScript output.
  const seen = new Set()
  function copyExport(file) {
    if (seen.has(file)) return
    seen.add(file)
    assert.ok(file.startsWith(join(dir, 'lib/types') + sep), file)
    const targetPath = join(dest, relative(dir, file))
    fs.mkdirSync(dirname(targetPath), { recursive: true })
    fs.copyFileSync(file, targetPath)
    const code = fs.readFileSync(file, 'utf8')
    for (const [, dep] of code.matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.{1,2}\/[^'"]+\.js)['"]/g)) {
      copyExport(resolve(dirname(file), dep))
    }
  }
  for (const entry of Object.values(pkg.exports ?? {})) {
    if (entry.default?.startsWith('./lib/types/')) copyExport(join(dir, entry.default))
  }
  for (const key of ['scripts', 'devDependencies', 'files', 'bin', 'types']) delete pkg[key]
  if (pkg.name === cli) pkg.dependencies = Object.fromEntries(launcher.map(name => [name, engine]))
  for (const group of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const [dep, range] of Object.entries(pkg[group] ?? {})) {
      if (range.startsWith('workspace:')) pkg[group][dep] = read(join(workspace.get(dep), 'package.json')).version
    }
  }
}

function install(name, from, owner) {
  const dir = locate(name, from)
  const pkg = read(join(dir, 'package.json'))
  assert.equal(pkg.name, name)
  let dest = join(top, name)
  if (installed.has(dest) && installed.get(dest) !== dir) dest = join(owner, 'node_modules', name)
  if (installed.has(dest)) {
    assert.equal(installed.get(dest), dir)
    return pkg.version
  }
  installed.set(dest, dir)
  fs.mkdirSync(dest, { recursive: true })
  if (workspace.has(name)) hostPackage(dir, dest, pkg)
  else fs.cpSync(dir, dest, { recursive: true, filter(path) {
    if (!shipsInRuntime(relative(root, join(dest, relative(dir, path))).split(sep).join('/'))) return false
    if (basename(path) === 'node_modules' || path.endsWith('.pdb')) return false
    if (name === 'node-pty' && basename(dirname(path)) === 'conpty' && platform !== 'win32-x64') return false
    if (name === 'node-pty' && basename(path) === 'win10-arm64') return false
    if (['node-pty', '@deepseek-ai/libreoffice-kit'].includes(name) && basename(dirname(path)) === 'prebuilds') return basename(path) === platform
    return true
  } })
  const deps = new Set(Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies }))
  for (const dep of Object.keys(pkg.optionalDependencies ?? {})) {
    if (dep.includes(platform) || dep === 'koffi') deps.add(dep)
    else delete pkg.optionalDependencies[dep]
  }
  for (const dep of deps) {
    if (pkg.peerDependenciesMeta?.[dep]?.optional && !pkg.dependencies?.[dep]) continue
    install(dep, dir, dest)
  }
  if (name === 'node-pty' && platform === 'darwin-arm64') fs.chmodSync(join(dest, 'prebuilds', platform, 'spawn-helper'), 0o755)
  write(join(dest, 'package.json'), pkg)
  inventory[relative(root, dest).split(sep).join('/')] = { version: pkg.version, license: pkg.license }
  return pkg.version
}

const profile = join(root, 'profile')
const generated = isCandidate
  ? generate(profile, {
    upstreamSource: src,
    engineVersion: engine,
    allowUnlockedModules: opts.allowUnlockedModules,
    profilePatch: opts.profilePatch ?? undefined,
  })
  : generate(profile)
const file = join(profile, 'package.json')
const manifest = read(file)
for (const name of [cli, ...generated.modules]) manifest.dependencies[name] = install(name, src, root)
write(file, manifest)
fs.copyFileSync(join(src, 'LICENSE'), join(root, 'LICENSE.dsh'))
fs.copyFileSync(join(src, 'native/system/LICENSE'), join(root, 'LICENSE.system'))
fs.copyFileSync(join(import.meta.dirname, 'boot.mjs'), join(root, 'boot.mjs'))
fs.copyFileSync(join(import.meta.dirname, 'extension-policy.mjs'), join(root, 'extension-policy.mjs'))
execFileSync(process.execPath, [join(import.meta.dirname, 'plugins/build.mjs'), root, opts.target], { stdio: 'inherit' })
const hash = createHash('sha256')
const files = fs.readdirSync(root, { recursive: true }).sort()
for (const path of files) {
  const filePath = join(root, path)
  if (fs.lstatSync(filePath).isDirectory()) continue
  assert.ok(fs.lstatSync(filePath).isFile(), filePath)
  hash.update(path.split(sep).join('/') + '\0' + digest(filePath))
}
const sha256 = hash.digest('hex')
const upstreamMeta = isCandidate
  ? { tag: opts.candidate ?? `dsh-v${engine}`, commit: opts.candidateCommit ?? null }
  : approved.upstream
const runtimeManifest = isCandidate
  ? { target: opts.target, mode: 'candidate', upstream: upstreamMeta, lock, packages: inventory, sha256 }
  : { target: opts.target, upstream: upstreamMeta, lock, packages: inventory, sha256 }
write(join(root, 'runtime.json'), runtimeManifest)
console.log('Host SHA-256', sha256)
console.log(opts.target, installed.size, 'Host dependencies')
