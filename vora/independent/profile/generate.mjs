/** Build the independent profile from the Host patch and the pinned DSH presets. */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import yaml from 'js-yaml'
import { loadApprovedUpstream } from '../upgrade/lock.mjs'

/** Installed in the profile in Host activation order. */
export const preinstalled = [
  '@dsh-plugins/dsh-hub',
  '@dsh-plugins/dsh-theme',
  '@dsh-plugins/dsh-assistant',
  '@dsh-plugins/dsh-call',
  '@dsh-plugins/dsh-vora',
  '@dsh-plugins/dsh-content',
  '@dsh-plugins/dsh-news',
  '@dsh-plugins/dsh-workbench',
]

const base = '@deepseek-ai/dsh-base'
const host = '@dsh-plugins/vora-host'
const hostVersion = '1.0.0'
const defaultSource = resolve(import.meta.dirname, '../../../packages/bundle')
const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
const schema = yaml.DEFAULT_SCHEMA.extend(new yaml.Type('tag:yaml.org,2002:js', { kind: 'scalar' }))
const parse = text => yaml.load(text, { schema })

/** Patches are applied in this order after the Host services. */
export const presets = ['standard', 'ptc', 'minimal', 'cordis']

function loadPatchSources(bundleSource = defaultSource, hostPatchPath = join(import.meta.dirname, 'cordis.patch.yml')) {
  const patches = new Map([['cordis.patch.yml', read(hostPatchPath)]])
  for (const id of presets) {
    const name = `presets/${id}.patch.yml`
    patches.set(name, read(join(bundleSource, 'web-app', name)))
  }
  return patches
}

function collect(value, names) {
  if (!value || typeof value !== 'object') return
  if (typeof value.name === 'string' && value.name !== 'cordis:group') {
    if (!/^@deepseek-ai\/dsh-[\w-]+(?:\/[\w-]+)*$/.test(value.name)) {
      throw new Error(`Unexpected plugin: ${value.name}`)
    }
    const name = value.name.split('/').slice(0, 2).join('/')
    if (name.startsWith('@deepseek-ai/dsh-client-') &&
        !['@deepseek-ai/dsh-client-connection', '@deepseek-ai/dsh-client-file-upload'].includes(name)) {
      throw new Error(`Client plugin in Host profile: ${name}`)
    }
    names.add(name)
  }
  for (const child of Object.values(value)) collect(child, names)
}
function register(rows, ids) {
  for (const row of rows) {
    if (ids.has(row.id)) throw new Error(`Duplicate plugin ID: ${row.id}`)
    ids.add(row.id)
    if (row.group) register(row.config, ids)
  }
}

/**
 * Check patch ownership before writing any runtime files.
 * @param {Map<string,string>} sources Host and preset patch contents.
 * @param {object} [options]
 * @param {string} [options.bundleSource] Directory containing `web-app/cordis.patch.yml`.
 * @param {boolean} [options.allowDisabledDrift] Allow upstream disabled-tool diffs in candidate drills.
 * @returns {Set<string>} Required Host plugins.
 */
export function inspect(sources, { bundleSource = defaultSource, allowDisabledDrift = false } = {}) {
  const names = new Set()
  const hostRows = parse(sources.get('cordis.patch.yml'))
  collect(hostRows, names)
  const disabled = rows => rows.filter(row => row.disabled === true).map(row => row.id).sort()
  const reference = parse(read(join(bundleSource, 'web-app/cordis.patch.yml')))
  if (!allowDisabledDrift && !isDeepStrictEqual(disabled(hostRows), disabled(reference))) {
    throw new Error('Review global tool ownership against upstream presets')
  }
  const globals = new Set()
  register(hostRows.flatMap(row => row.insert ?? []), globals)
  for (const id of presets) {
    const rows = parse(sources.get(`presets/${id}.patch.yml`))
    collect(rows, names)
    const preset = rows[0].insert[0]
    if (rows.length !== 1 || rows[0].insert.length !== 1 ||
        preset.name !== '@deepseek-ai/dsh-agent-preset' || preset.config.id !== id) {
      throw new Error(`Expected preset: ${id}`)
    }
    register(preset.config.plugins, new Set())
  }
  return names
}

const defaultPatches = loadPatchSources(defaultSource)
const defaultDependencies = inspect(defaultPatches)

/** Direct upstream roots for runtime assembly, including the base bundle. */
export const modules = [base, ...Array.from(defaultDependencies).sort()]

/**
 * Resolve patches and Host modules for either the production repo or an isolated candidate tree.
 * @param {object} [options]
 * @param {string} [options.upstreamSource] Isolated upstream repo root containing `packages/bundle`.
 * @param {boolean} [options.allowDisabledDrift] Allow upstream disabled-tool diffs in candidate drills.
 * @returns {{bundleSource: string, patches: Map<string,string>, dependencies: Set<string>, modules: string[]}}
 */
export function resolveProfile({ upstreamSource, allowDisabledDrift = false, profilePatch } = {}) {
  if (!upstreamSource && !profilePatch) {
    return {
      bundleSource: defaultSource,
      patches: defaultPatches,
      dependencies: defaultDependencies,
      modules,
    }
  }
  const bundleSource = upstreamSource ? join(resolve(upstreamSource), 'packages/bundle') : defaultSource
  const patches = loadPatchSources(bundleSource, profilePatch ? resolve(profilePatch) : undefined)
  const dependencies = inspect(patches, { bundleSource, allowDisabledDrift })
  return {
    bundleSource,
    patches,
    dependencies,
    modules: [base, ...Array.from(dependencies).sort()],
  }
}

/**
 * Write a new profile in a staging directory. Plugin installation belongs to the packager.
 * @param {string} profileDir Fresh profile root.
 * @param {object} [options]
 * @param {string} [options.upstreamSource] Isolated candidate upstream root.
 * @param {string} [options.engineVersion] Explicit candidate engine version override.
 * @param {boolean} [options.allowUnlockedModules] Skip strict `modules.json` equality check in candidate mode.
 * @returns {{engineVersion: string, modules: string[]}}
 */
export function generate(profileDir, {
  upstreamSource,
  engineVersion,
  allowUnlockedModules = false,
  profilePatch,
} = {}) {
  const approved = loadApprovedUpstream()
  const isCandidate = Boolean(upstreamSource || engineVersion || profilePatch)
  const resolved = resolveProfile({ upstreamSource, allowDisabledDrift: allowUnlockedModules, profilePatch })
  if (!allowUnlockedModules) {
    const locked = JSON.parse(read(join(import.meta.dirname, 'modules.json')))
    if (!isDeepStrictEqual(resolved.modules, locked)) {
      throw new Error('Review Host dependencies in modules.json')
    }
  }
  const baseVersion = JSON.parse(read(join(resolved.bundleSource, 'base/package.json'))).version
  const expectedEngine = engineVersion ?? (isCandidate ? baseVersion : approved.engineVersion)
  if (baseVersion !== expectedEngine) {
    throw new Error(`The base bundle version (${baseVersion}) differs from expected engine version (${expectedEngine})`)
  }
  const target = join(profileDir, 'node_modules', host)
  mkdirSync(join(target, 'presets'), { recursive: true })
  const write = (path, data) => writeFileSync(path, data, { flag: 'wx' })
  const manifest = (dir, data) => write(join(dir, 'package.json'), JSON.stringify(data, null, 2) + '\n')
  write(join(profileDir, 'cordis.yml'), '[]\n')
  manifest(profileDir, {
    name: 'dsh-profile-vora', private: true,
    dependencies: {
      [host]: hostVersion,
      ...Object.fromEntries(preinstalled.map(name => [name, approved.release.version])),
    },
    dsh: { profile: { bundles: [base, host, ...preinstalled] } },
  })
  manifest(target, {
    name: host, version: hostVersion, private: true,
    dependencies: Object.fromEntries([...resolved.dependencies].sort().map(name => [name, expectedEngine])),
    dsh: { bundle: { patch: Array.from(resolved.patches.keys(), name => './' + name) } },
  })
  for (const [name, text] of resolved.patches) write(join(target, name), text)
  return { engineVersion: expectedEngine, modules: resolved.modules }
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  let dest = null
  let showModules = false
  let upstreamSource
  let engineVersion
  let allowUnlockedModules = false
  let profilePatch
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--modules') showModules = true
    else if (arg === '--upstream-source') upstreamSource = resolve(args[++i])
    else if (arg === '--engine-version') engineVersion = args[++i]
    else if (arg === '--allow-unlocked-modules') allowUnlockedModules = true
    else if (arg === '--profile-patch') profilePatch = resolve(args[++i])
    else if (arg.startsWith('--')) throw new Error(`Unknown argument: ${arg}`)
    else if (!dest) dest = resolve(arg)
    else throw new Error(`Unexpected argument: ${arg}`)
  }
  if (showModules) {
    console.log(JSON.stringify(resolveProfile({ upstreamSource, allowDisabledDrift: allowUnlockedModules, profilePatch }).modules))
  } else if (dest) {
    generate(dest, { upstreamSource, engineVersion, allowUnlockedModules, profilePatch })
  } else {
    throw new Error('Usage: node generate.mjs <runtime/profile> [--upstream-source <dir>] [--engine-version <ver>] | --modules')
  }
}
