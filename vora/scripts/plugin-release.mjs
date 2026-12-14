/**
 * The plugin half of a Vora Agent release (vora/docs/dsh-plugin/updates.md).
 *
 * vora/release.json names the product version, the oldest installer (`shell`) the plugin set runs on,
 * and whether older versions must stop (`required`). A release whose shell is its own version ships an
 * installer; an older shell makes it a plugins-only release, which installed copies take as a hot update.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PRODUCT_PREINSTALLED_BUNDLES } from '../../apps/desktop/src/product-brand.ts'
import { compareVersions } from '../packages/dsh-hub/dsh/changelog.js'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const PLUGIN_ARTIFACTS = join(ROOT, 'vora', '.build', 'artifacts', 'plugins')
const VERSION = /^\d+\.\d+\.\d+$/u
// A hot update brings plugin code only: its dependencies keep resolving to the installer's copies.
const DEPENDENCY_FIELDS = ['dependencies', 'optionalDependencies', 'peerDependencies']

/** release.json, checked: `{ version, shell, required, kind: 'installer' | 'plugins' }`. */
export function productRelease() {
  const release = JSON.parse(readFileSync(join(ROOT, 'vora', 'release.json'), 'utf8'))
  const { version, shell, required = false } = release
  if (!VERSION.test(version ?? '') || !VERSION.test(shell ?? '')) throw Error('release.json: version and shell must be x.y.z')
  if (compareVersions(shell, version) > 0) throw Error(`release.json: shell ${shell} is newer than version ${version}`)
  if (typeof required !== 'boolean') throw Error('release.json: required must be true or false')
  return { version, shell, required, kind: shell === version ? 'installer' : 'plugins' }
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const pluginDirectory = name => `vora/packages/${name.slice('@dsh-plugins/'.length)}`
const dependencySet = manifest => JSON.stringify(DEPENDENCY_FIELDS.map(field => Object.entries(manifest[field] ?? {}).sort()))

/**
 * A plugins-only release must run on the installer it names: nothing outside vora/ changed since that
 * installer's tag (the shell, the dsh runtime and the preinstalled list are all there), and every
 * preinstalled plugin declares the dependencies it had then.
 */
export function checkPluginsOnly({ shell }) {
  const tag = `v${shell}`
  try { git('rev-parse', '--verify', '--quiet', `refs/tags/${tag}^{commit}`) }
  catch { throw Error(`plugin release: the installer tag ${tag} does not exist`) }
  // .github only drives CI; nothing under it ships in the installer.
  const outside = git('diff', '--name-only', tag, 'HEAD', '--', '.', ':(exclude)vora', ':(exclude).github').trim()
  if (outside !== '') throw Error(`plugin release: files outside vora/ and .github/ changed since ${tag}, so this needs an installer:\n${outside}`)
  for (const name of PRODUCT_PREINSTALLED_BUNDLES) {
    const path = `${pluginDirectory(name)}/package.json`
    const before = JSON.parse(git('show', `${tag}:${path}`))
    const now = JSON.parse(readFileSync(join(ROOT, path), 'utf8'))
    if (dependencySet(before) !== dependencySet(now)) throw Error(`plugin release: ${name} changed its dependencies since ${tag}, so this needs an installer`)
  }
}

const sha256 = path => createHash('sha256').update(readFileSync(path)).digest('hex')

/** plugins.json for the packed tarballs in `directory`, each served at `urlOf(file)`. */
export function pluginFeed(directory, urlOf) {
  const { version, shell, required } = productRelease()
  const files = readdirSync(directory).filter(file => file.endsWith('.tgz'))
  const plugins = PRODUCT_PREINSTALLED_BUNDLES.map(name => {
    const file = `${name.slice(1).replace('/', '-')}-${version}.tgz`
    if (!files.includes(file)) throw Error(`plugin feed: ${directory} has no ${file}`)
    const path = join(directory, file)
    return { name, url: urlOf(file), sha256: sha256(path), size: statSync(path).size }
  })
  if (files.length !== plugins.length) throw Error(`plugin feed: ${directory} holds tarballs of another version or plugin`)
  return { version, shell, required, plugins }
}
