/** Audit an assembled Host without loading any code from the runtime under test. */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path'
import semver from 'semver'
import { preinstalled } from './profile/generate.mjs'
import lockedModules from './profile/modules.json' with { type: 'json' }
import { loadApprovedUpstream } from './upgrade/lock.mjs'

const transport = new Set(['@deepseek-ai/dsh-client-connection', '@deepseek-ai/dsh-client-file-upload'])
const frontend = new Set(['react', 'react-dom', '@deepseek-ai/dsh-host-frontend-static',
  '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-host-directory-picker-auto', '@deepseek-ai/dsh-cordis-client-runner'])
const cli = '@deepseek-ai/dsh'
const isEngine = name => name === cli || name.startsWith('@deepseek-ai/dsh-')
const read = path => JSON.parse(readFileSync(path, 'utf8'))

function checkName(name, path) {
  assert.match(name, /^(?:@[^/\\]+\/)?[^/\\]+$/u, path)
  assert(!name.split('/').some(part => part === '.' || part === '..'), path)
  if (frontend.has(name) || (isEngine(name) && name.includes('-client-') && !transport.has(name))) {
    throw Error(`Frontend dependency ${name} at ${path}`)
  }
}

function inside(root, path) {
  const rel = relative(root, path)
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep)
}

function scanResource(path, file) {
  if (/(?:^|[/\\])(?:lib|dsh)[/\\]client(?:\.browser)?\.js(?:\.map)?$/iu.test(path) ||
      /^(?:boot-page\.module\.css|client\.browser\.js)$/iu.test(file)) {
    throw Error('Client asset: ' + path)
  }
  if (/\.ya?ml$/iu.test(file) && /@deepseek-ai\/dsh-(?:client-(?!connection\b|file-upload\b)|host-frontend-static|web-app)/u.test(readFileSync(path, 'utf8'))) {
    throw Error('Frontend profile registration: ' + path)
  }
  if (!/\.(?:[cm]?js|html?|css|js\.map)$/iu.test(file)) return
  const text = readFileSync(path, 'utf8')
  if (/window\.__ModuleLoader__\.load\s*\(|window\.__DSH_BOOT__\s*=|(?:from\s*|(?:require|import)\s*\(\s*)['"` ]@deepseek-ai\/dsh-client-(?:ui-|modules|web|hmr)|--dsw-font-family\b/u.test(text)) {
    throw Error('Official client resource: ' + path)
  }
}

function inventory(root, expectedVersion) {
  const packages = new Map()
  let files = 0
  function visit(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isSymbolicLink()) {
        assert(inside(root, realpathSync(path)), 'External link: ' + path)
      } else if (entry.isDirectory()) {
        visit(path)
      } else {
        assert(entry.isFile(), 'Unexpected file type: ' + path)
        files++
        scanResource(path, entry.name)
        if (entry.name !== 'package.json') continue
        const pkg = read(path)
        if (pkg.name && (isEngine(pkg.name) || frontend.has(pkg.name))) checkName(pkg.name, path)
        if (pkg.dsh?.client || (isEngine(pkg.name ?? '') && pkg.exports?.['./client'])) {
          throw Error('Client registration: ' + path)
        }
        const parent = basename(dirname(dir))
        const installed = parent === 'node_modules' || (parent.startsWith('@') && basename(dirname(dirname(dir))) === 'node_modules')
        if (installed || dir === join(root, 'profile') || dir === root) packages.set(dir, pkg)
        if (installed) checkName(parent.startsWith('@') ? parent + '/' + basename(dir) : basename(dir), path)
        if (isEngine(pkg.name ?? '')) assert.equal(pkg.version, expectedVersion, 'Engine version: ' + path)
      }
    }
  }
  visit(root)
  return { packages, files }
}

// Keep Node's upward search inside the artifact, even when the checkout contains a matching package.
function resolvePackage(root, packages, from, name, optional = false) {
  for (let dir = from; inside(root, dir); dir = dirname(dir)) {
    if (basename(dir) === 'node_modules') continue
    const candidate = join(dir, 'node_modules', name)
    if (existsSync(candidate)) {
      const pkg = packages.get(realpathSync(candidate))
      assert(pkg, 'Missing package manifest: ' + candidate)
      return pkg
    }
    if (dir === root) break
  }
  if (!optional) throw Error(`Missing dependency ${name} from ${from}`)
}

function checkDependencies(root, packages, dir, pkg) {
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    for (const [name, spec] of Object.entries(pkg[field] ?? {})) {
      if (field === 'dependencies' && Object.hasOwn(pkg.optionalDependencies ?? {}, name)) continue
      checkName(name, dir)
      const alias = /^npm:((?:@[^/]+\/)?[^@]+)(?:@(.+))?$/u.exec(spec)
      const expected = alias?.[1] ?? name
      checkName(expected, dir)
      const optional = field === 'peerDependencies'
        ? pkg.peerDependenciesMeta?.[name]?.optional === true
        : Object.hasOwn(pkg.optionalDependencies ?? {}, name)
      const dep = resolvePackage(root, packages, dir, name, optional)
      if (!dep) continue
      assert.equal(dep.name, expected, `Unexpected dependency ${name} from ${dir}`)
      const range = alias ? alias[2] ?? '*' : spec
      if (semver.validRange(range)) {
        assert(semver.satisfies(dep.version, range, { includePrerelease: true }),
          `Incompatible ${name}@${dep.version}, expected ${range} from ${dir}`)
      }
    }
  }
}

/**
 * Verify package resolution, UI exclusion and release identity in a standalone runtime.
 * @param {string} directory Runtime root.
 * @param {object} [options]
 * @param {string} [options.engineVersion] Expected candidate DSH engine version (e.g. `0.3.0-rc.3`).
 * @param {{tag: string, commit?: string|null}} [options.expectedUpstream] Expected candidate upstream metadata.
 * @param {string[]} [options.modules] Expected root engine modules; defaults to locked production modules.
 * @returns {{files:number, packages:number, engine:string, plugins:number}} Checked inventory counts.
 */
export function verify(directory, options = {}) {
  const approved = loadApprovedUpstream()
  const isCandidate = Boolean(options.engineVersion || options.expectedUpstream)
  const expectedVersion = (options.engineVersion ?? options.expectedUpstream?.tag?.replace(/^dsh-v/, '')) || approved.engineVersion
  const root = realpathSync(directory)
  const { packages, files } = inventory(root, expectedVersion)
  const profile = join(root, 'profile')
  const host = '@dsh-plugins/vora-host'
  const manifest = packages.get(profile)
  const hostPkg = packages.get(join(profile, 'node_modules', host))
  const expectedModules = options.modules ?? (
    isCandidate && hostPkg?.dependencies
      ? ['@deepseek-ai/dsh-base', ...Object.keys(hostPkg.dependencies).sort()]
      : lockedModules
  )
  assert.deepEqual(manifest?.dsh?.profile?.bundles, [expectedModules[0], host, ...preinstalled], 'Profile bundles')
  assert(statSync(join(profile, 'cordis.yml')).isFile(), 'Missing profile root')
  assert.equal(manifest.dependencies[cli], expectedVersion, 'Missing pinned DSH launcher')
  for (const name of [cli, ...expectedModules]) {
    const pkg = resolvePackage(root, packages, root, name)
    assert.equal(pkg.name, name, 'Engine module identity: ' + name)
  }
  for (const name of [host, ...preinstalled]) {
    const dir = join(profile, 'node_modules', name)
    const pkg = packages.get(dir)
    assert.equal(pkg?.name, name, 'Missing profile plugin: ' + name)
    assert.equal(pkg.version, name === host ? '1.0.0' : approved.release.version, 'Plugin version: ' + name)
    if (pkg.engines?.dsh) assert(semver.satisfies(expectedVersion, pkg.engines.dsh, { includePrerelease: true }), 'Plugin engine: ' + name)
    const patches = pkg.dsh?.bundle?.patch
    for (const file of Array.isArray(patches) ? patches : [patches]) {
      const path = join(dir, file)
      assert(inside(dir, path) && statSync(path).isFile(), 'Bundle patch: ' + path)
    }
  }
  for (const [dir, pkg] of packages) {
    checkDependencies(root, packages, dir, pkg)
    if (!isEngine(pkg.name ?? '') && !preinstalled.includes(pkg.name)) continue
    const key = pkg.name === cli ? './profile-boot' : '.'
    const entry = pkg.exports?.[key]
    const main = typeof entry === 'string' ? entry : entry?.default ?? pkg.main
    if (main || pkg.name === cli || preinstalled.includes(pkg.name)) {
      assert(typeof main === 'string' && inside(dir, join(dir, main)) && existsSync(join(dir, main)) &&
        statSync(join(dir, main)).isFile(), 'Missing package entry: ' + dir + ' ' + main)
    }
  }
  if (existsSync(join(root, 'runtime.json'))) {
    const identity = read(join(root, 'runtime.json'))
    if (isCandidate) {
      if (options.expectedUpstream) {
        assert.equal(identity.upstream?.tag, options.expectedUpstream.tag)
        if (options.expectedUpstream.commit) assert.equal(identity.upstream?.commit, options.expectedUpstream.commit)
      } else {
        assert.equal(identity.upstream?.tag, `dsh-v${expectedVersion}`)
      }
    } else {
      assert.deepEqual(identity.upstream, approved.upstream)
    }
    assert(['mac-arm64', 'win-x64'].includes(identity.target))
    const mac = identity.target === 'mac-arm64'
    const target = mac ? 'darwin-arm64' : 'win32-x64'
    const office = 'node_modules/@deepseek-ai/libreoffice-kit-' + target
    const pty = 'node_modules/node-pty/prebuilds/' + target
    const executable = mac ? '' : '.exe'
    for (const file of [
      'LICENSE.dsh', 'LICENSE.system', 'boot.mjs',
      'profile/node_modules/@dsh-plugins/dsh-call/prompts/rules.json',
      'node_modules/@deepseek-ai/dsh-typert-protocol/lib/types/remote-info.js',
      'node_modules/@deepseek-ai/dsh-api-workspace-controller/lib/typert.host.js',
      pty + (mac ? '/pty.node' : '/conpty.node'),
      office + '/prebuilds.json', office + '/bin/dsoffice' + executable,
      'node_modules/@vscode/ripgrep-' + target + '/bin/rg' + executable,
      ...(mac ? [pty + '/spawn-helper', 'node_modules/@deepseek-ai/node-addon-system-darwin-arm64/bin/system.node'] : []),
    ]) {
      const stat = statSync(join(root, file))
      assert(stat.isFile() && stat.size > 0, file)
      if (mac && /\/(?:spawn-helper|dsoffice|rg)$/.test(file)) assert(stat.mode & 0o111, file)
    }
    assert(statSync(join(root, office, 'licenses')).isDirectory())
  }
  return { files, packages: packages.size, engine: expectedVersion, plugins: preinstalled.length }
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  let runtimeDir = null
  let engineVersion
  let candidateTag
  let candidateCommit
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--engine-version' || arg === '--candidate-version') engineVersion = args[++i]
    else if (arg === '--candidate') candidateTag = args[++i]
    else if (arg === '--candidate-commit') candidateCommit = args[++i]
    else if (arg.startsWith('--')) throw new Error(`Unknown argument: ${arg}`)
    else if (!runtimeDir) runtimeDir = arg
    else throw new Error(`Unexpected argument: ${arg}`)
  }
  assert(runtimeDir, 'Usage: node vora/independent/verify.mjs <runtime> [--engine-version <ver>] [--candidate <tag>]')
  const options = {}
  if (engineVersion) options.engineVersion = engineVersion
  if (candidateTag) options.expectedUpstream = { tag: candidateTag, commit: candidateCommit }
  console.log(JSON.stringify(verify(runtimeDir, options)))
}
