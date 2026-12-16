/** Build the independent profile from the Host patch and the pinned DSH presets. */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import yaml from 'js-yaml'
import release from '../../release.json' with { type: 'json' }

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
const engineVersion = release.upstream.tag.replace(/^dsh-v/, '')
const source = resolve(import.meta.dirname, '../../../packages/bundle')
const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
const schema = yaml.DEFAULT_SCHEMA.extend(new yaml.Type('tag:yaml.org,2002:js', { kind: 'scalar' }))
const parse = text => yaml.load(text, { schema })

/** Patches are applied in this order after the Host services. */
export const presets = ['standard', 'ptc', 'minimal', 'cordis']
const patches = new Map([['cordis.patch.yml', read(join(import.meta.dirname, 'cordis.patch.yml'))]])
for (const id of presets) {
  const name = `presets/${id}.patch.yml`
  patches.set(name, read(join(source, 'web-app', name)))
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
 * @returns {Set<string>} Required Host plugins.
 */
export function inspect(sources) {
  const names = new Set()
  const hostRows = parse(sources.get('cordis.patch.yml'))
  collect(hostRows, names)
  const disabled = rows => rows.filter(row => row.disabled === true).map(row => row.id).sort()
  const reference = parse(read(join(source, 'web-app/cordis.patch.yml')))
  if (!isDeepStrictEqual(disabled(hostRows), disabled(reference))) {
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

const dependencies = inspect(patches)

/** Direct upstream roots for runtime assembly, including the base bundle. */
export const modules = [base, ...Array.from(dependencies).sort()]

/**
 * Write a new profile in a staging directory. Plugin installation belongs to the packager.
 * @param {string} profileDir Fresh profile root.
 */
export function generate(profileDir) {
  const locked = JSON.parse(read(join(import.meta.dirname, 'modules.json')))
  if (!isDeepStrictEqual(modules, locked)) throw new Error('Review Host dependencies in modules.json')
  if (JSON.parse(read(join(source, 'base/package.json'))).version !== engineVersion) {
    throw new Error('The base bundle version differs from release.json')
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
      ...Object.fromEntries(preinstalled.map(name => [name, release.version])),
    },
    dsh: { profile: { bundles: [base, host, ...preinstalled] } },
  })
  manifest(target, {
    name: host, version: hostVersion, private: true,
    dependencies: Object.fromEntries([...dependencies].sort().map(name => [name, engineVersion])),
    dsh: { bundle: { patch: Array.from(patches.keys(), name => './' + name) } },
  })
  for (const [name, text] of patches) write(join(target, name), text)
}

if (import.meta.main) {
  const arg = process.argv[2]
  if (arg === '--modules') console.log(JSON.stringify(modules))
  else if (arg) generate(resolve(arg))
  else throw new Error('Usage: node generate.mjs <runtime/profile> | --modules')
}
