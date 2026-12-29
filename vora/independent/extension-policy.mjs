/** Parse local, self-contained Host bundles without loading their entry or running a package manager. */
import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import semver from 'semver'
import { parseDocument } from 'yaml'

const reject = reason => { throw Object.assign(Error('Extension rejected'), { reason }) }
const json = path => JSON.parse(readFileSync(path, 'utf8'))
// Extensions written for 0.1.13 and earlier are in the second scope.
const SCOPES = ['@vora', '@dsh-plugins']
const validName = name => typeof name === 'string' && /^(?:@vora|@dsh-plugins)\/[a-z][a-z0-9-]{0,100}$/u.test(name)
const only = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(k => keys.includes(k))
const leaf = path => {
  const info = lstatSync(path)
  if (!info.isFile() || info.nlink !== 1 || info.size > 4 * 1024 * 1024) reject('unsafe-files')
  return readFileSync(path)
}
function tree(root) {
  const files = new Map()
  let bytes = 0
  let count = 0
  function walk(prefix, depth) {
    const path = join(root, prefix)
    if (!lstatSync(path).isDirectory() || depth > 12) reject('unsafe-files')
    for (const name of readdirSync(path).sort()) {
      if (++count > 1024) reject('unsafe-files')
      if (/^(?:node_modules|client|renderer|webview|dist-client)(?:\.|$)/iu.test(name) ||
        /\.(?:html?|vue|tsx?|jsx|css|wasm|node|exe|dll|dylib)$/iu.test(name)) reject('ui')
      if (/^[.]|[\\/:*?"<>|\x00-\x1f]|[. ]$/u.test(name)) reject('unsafe-files')
      const file = prefix + name
      const full = join(root, file)
      if (lstatSync(full).isDirectory()) walk(file + '/', depth + 1)
      else {
        const data = leaf(full)
        bytes += data.length
        if (bytes > 16 * 1024 * 1024) reject('unsafe-files')
        if (/\.[cm]?js$/iu.test(name) && /@deepseek-ai\/dsh-(?:client|ui)-|__ModuleLoader__|typert\.remote-client/u.test(data.toString())) reject('ui')
        files.set(file, data)
      }
    }
  }
  walk('', 0)
  return files
}

/**
 * @param {string} root Native selection or installed directory.
 * @param {object} manifest Distribution manifest, independent of the writable user profile.
 * @returns {object} Validated, immutable-by-copy installation input with a hash over file paths and bytes.
 */
export function snapshot(root, manifest) {
  if (!isAbsolute(root) || !lstatSync(root).isDirectory()) reject('unsafe-files')
  const metadata = leaf(join(root, 'package.json'))
  const pkg = JSON.parse(metadata)
  const { name, version, dsh } = pkg
  if (dsh?.client || pkg.browser || pkg.exports?.['./client'] || pkg.typert?.['remote-client']) reject('ui')
  if (!validName(name) || manifest.dsh.profile.bundles.includes(name) || Object.hasOwn(manifest.dependencies, name) || !semver.valid(version) ||
      pkg.type !== 'module' || !only(pkg.exports, ['.', './dsh', './package.json']) ||
      pkg.exports['./package.json'] !== './package.json' || !only(dsh?.bundle, ['patch','platforms']) ||
      dsh.bundle.patch !== './cordis.patch.yml' || !/^[a-z][a-z0-9-]{0,99}$/u.test(dsh.meta?.id ?? '') ||
      ['__proto__','constructor','prototype','hub','assistant','dsh-call','dsh-news','dsh-content','dsh-workbench','vora','theme'].includes(dsh.meta.id)) reject('manifest')
  if (['scripts','dependencies','devDependencies','optionalDependencies','imports','workspaces'].some(key => Object.keys(pkg[key] ?? {}).length)) reject('dependencies')
  if (pkg.peerDependencies && (!only(pkg.peerDependencies, ['@deepseek-ai/dsh']) ||
      !semver.satisfies(manifest.dependencies['@deepseek-ai/dsh'], pkg.peerDependencies['@deepseek-ai/dsh'], { includePrerelease: true }))) reject('dependencies')
  const range = pkg.engines?.dsh
  if (typeof range !== 'string' || !range.trim() || !semver.satisfies(manifest.dependencies['@deepseek-ai/dsh'], range, { includePrerelease: true }) ||
      (pkg.engines.node && !semver.satisfies(process.versions.node, pkg.engines.node))) reject('version')
  if (dsh.bundle.platforms && (!Array.isArray(dsh.bundle.platforms) || !dsh.bundle.platforms.includes(process.platform))) reject('platform')
  const files = tree(root)
  if (!files.get('package.json')?.equals(metadata)) reject('changed')
  const entry = pkg.exports['.']
  if (typeof entry !== 'string' || !entry.startsWith('./') || !/\.m?js$/u.test(entry) || !files.has(entry.slice(2)) ||
      (pkg.exports['./dsh'] && pkg.exports['./dsh'] !== entry)) reject('manifest')
  const patch = files.get('cordis.patch.yml')?.toString()
  if (!patch || patch.length > 4096 || patch.includes('!!')) reject('manifest')
  const doc = parseDocument(patch, { uniqueKeys: true })
  if (doc.errors.length || doc.warnings.length) reject('manifest')
  const layers = doc.toJS({ maxAliasCount: 0 })
  const rows = layers?.[0]?.insert
  if (!Array.isArray(layers) || layers.length !== 1 || !only(layers[0], ['insert']) ||
      !Array.isArray(rows) || rows.length !== 1 || !only(rows[0], ['id','name']) ||
      rows[0].name !== name || rows[0].id !== name.split('/')[1]) reject('manifest')
  const hash = createHash('sha256')
  for (const [path, data] of files) hash.update(path + '\0').update(createHash('sha256').update(data).digest())
  return { files, approval: { name, version, id: dsh.meta.id, digest: hash.digest('hex') } }
}

/**
 * @param {string} dir User profile directory.
 * @param {object} manifest Distribution manifest.
 * @returns {string[]} Exact ordered layers allowed before DSH resolves any user bundle.
 */
export function verifiedLayers(dir, manifest) {
  const profile = json(join(dir, 'package.json'))
  const base = manifest.dsh.profile.bundles
  const approved = profile.voraApproved ?? []
  const layers = profile.dsh?.profile?.bundles
  const expected = new Set()
  if (!Array.isArray(approved) || !Array.isArray(layers) || new Set(layers).size !== layers.length ||
      base.some((name, i) => name !== layers[i])) reject('bundles')
  for (const item of approved) {
    if (!validName(item.name) || expected.has(item.name) || profile.dependencies?.[item.name] !== item.version) reject('manifest')
    const { approval } = snapshot(join(dir, 'node_modules', item.name), manifest)
    if (Object.keys(approval).some(key => approval[key] !== item[key])) reject('changed')
    expected.add(item.name)
  }
  if (layers.slice(base.length).some(name => !expected.has(name)) ||
      Object.keys(profile.dependencies ?? {}).some(name => !expected.has(name))) reject('bundles')
  const modules = join(dir, 'node_modules')
  const inScope = scope => [join(modules, scope), new Set([...expected].filter(name => name.startsWith(scope + '/')).map(name => name.split('/')[1]))]
  for (const [path, allowed] of [[modules, new Set(SCOPES)], ...SCOPES.map(inScope)]) {
    try {
      if (!lstatSync(path).isDirectory() || readdirSync(path).some(name => !allowed.has(name))) reject('bundles')
    } catch (error) { if (error.code !== 'ENOENT') throw error }
  }
  return layers
}

function replace(file, profile) {
  const tmp = file + '.' + randomUUID()
  try {
    writeFileSync(tmp, JSON.stringify(profile, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
    renameSync(tmp, file)
  } finally { rmSync(tmp, { force: true }) }
}

/**
 * Reconcile the persisted profile's bundle list with the packaged base layers.
 * Retired built-in bundles from earlier releases are dropped so the persisted
 * profile follows the packaged base, while approved user extensions stay in place.
 * @param {string} dir Locked local desktop profile.
 * @param {object} manifest Packaged profile.
 */
export function reconcileBaseLayers(dir, manifest) {
  const file = join(dir, 'package.json')
  const profile = json(file)
  const base = manifest.dsh.profile.bundles
  const approved = new Set((profile.voraApproved ?? []).map(item => item.name))
  const layers = Array.isArray(profile.dsh?.profile?.bundles) ? profile.dsh.profile.bundles : []
  const next = [...new Set([...base, ...layers.filter(name => !base.includes(name) && approved.has(name))])]
  if (next.length === layers.length && next.every((name, index) => name === layers[index])) return
  profile.dsh = { ...manifest.dsh, profile: { ...manifest.dsh.profile, bundles: next } }
  replace(file, profile)
}

/**
 * @param {string} dir Locked local desktop profile.
 * @param {object} manifest Packaged profile.
 * @returns {object} Verified layers and a completion callback for new activations only.
 */
export function beginExtensionStart(dir, manifest) {
  verifiedLayers(dir, manifest)
  const file = join(dir, 'package.json')
  const profile = json(file)
  const approved = profile.voraApproved ?? []
  const starting = new Set()
  let changed = false
  function disable(row, issue, target) {
    row.state = issue
    target.dsh.profile.bundles = target.dsh.profile.bundles.filter(name => name !== row.name)
  }
  for (const row of approved) {
    if (!profile.dsh.profile.bundles.includes(row.name)) continue
    if (row.state === 'testing') {
      // The last process exited before even reporting activation. Existing, proven layers remain enabled.
      disable(row, 'startup-interrupted', profile)
      changed = true
    } else if (row.state === 'pending') {
      row.state = 'testing'
      starting.add(row.name)
      changed = true
    }
  }
  if (changed) replace(file, profile)
  const expected = profile.dsh.profile.bundles
  if (!starting.size) return { expected }
  return { expected, finish(entries) {
    const next = json(file)
    for (const row of next.voraApproved) {
      if (!starting.has(row.name)) continue
      if (entries.some(entry => entry.moduleName === row.name && entry.fiberPhase === 'active')) delete row.state
      else disable(row, 'activation-failed', next)
    }
    replace(file, next)
  } }
}
