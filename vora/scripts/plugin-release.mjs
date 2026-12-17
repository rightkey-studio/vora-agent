/**
 * The plugin half of a Vora Agent release (vora/docs/dsh-plugin/updates.md).
 *
 * vora/release.json names the product version, the oldest installer (`shell`) the plugin set runs on,
 * whether this release builds installers (`installers`), and whether older versions must stop (`required`).
 * Installed copies at `shell` or later take the plugin set as a hot update; older ones need an installer.
 * Building installers and raising `shell` are separate choices: a release can ship new installers while
 * keeping `shell` low, so installed copies on every platform still hot-update.
 *
 * Usage: node vora/scripts/plugin-release.mjs check   (prints `installer` or `plugins`)
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PRODUCT_PREINSTALLED_BUNDLES } from '../independent/brand.mjs'
import { compareVersions } from '../packages/dsh-hub/dsh/changelog.js'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const PLUGIN_ARTIFACTS = join(ROOT, 'vora', '.build', 'artifacts', 'plugins')
const VERSION = /^\d+\.\d+\.\d+$/u
// A hot update brings plugin code only: its dependencies keep resolving to the installer's copies.
const DEPENDENCY_FIELDS = ['dependencies', 'optionalDependencies', 'peerDependencies']
const SHELL_PATHS = [
  'vora/apps/desktop',
  'vora/apps/host',
  'vora/independent',
  'vora/packages/client-api',
  'vora/packages/runtime-adapter',
  'vora/packages/migration',
]

/**
 * A release.json document, checked. `installers` defaults to `shell === version`, which is how release.json
 * read before the field existed (earlier tags).
 * @param {unknown} release - Parsed release.json.
 * @returns {{ version: string, shell: string, required: boolean, installers: boolean, kind: 'installer' | 'plugins' }}
 */
export function parseRelease(release) {
  const { version, shell, required = false, installers = shell === version } = release
  if (!VERSION.test(version ?? '') || !VERSION.test(shell ?? '')) throw Error('release.json: version and shell must be x.y.z')
  if (compareVersions(shell, version) > 0) throw Error(`release.json: shell ${shell} is newer than version ${version}`)
  if (typeof required !== 'boolean') throw Error('release.json: required must be true or false')
  if (typeof installers !== 'boolean') throw Error('release.json: installers must be true or false')
  if (shell === version && !installers) throw Error(`release.json: shell ${shell} is this release, so it must build installers`)
  return { version, shell, required, installers, kind: installers ? 'installer' : 'plugins' }
}

/** vora/release.json, checked (see parseRelease). */
export function productRelease() {
  return parseRelease(JSON.parse(readFileSync(join(ROOT, 'vora', 'release.json'), 'utf8')))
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
  const reason = shellChange(shell)
  if (reason !== undefined) throw Error(`plugin release: ${reason}`)
}

/**
 * Why the plugin set at HEAD cannot run on the installer `v<shell>`, or undefined when it can.
 * @param {string} shell - Installer version.
 * @returns {string | undefined}
 */
function shellChange(shell) {
  const tag = `v${shell}`
  try { git('rev-parse', '--verify', '--quiet', `refs/tags/${tag}^{commit}`) }
  catch { return `the installer tag ${tag} does not exist` }
  const shellDiff = git('diff', '--name-only', tag, 'HEAD', '--', ...SHELL_PATHS).trim()
  if (shellDiff !== '') return `independent shell/runtime files changed since ${tag}, so this needs a new shell:\n${shellDiff}`
  const previousRelease = JSON.parse(git('show', `${tag}:vora/release.json`))
  const currentRelease = JSON.parse(readFileSync(join(ROOT, 'vora', 'release.json'), 'utf8'))
  if (previousRelease?.upstream?.commit !== currentRelease?.upstream?.commit) {
    return `vora/release.json upstream commit changed since ${tag}, so this needs a new shell`
  }
  for (const name of PRODUCT_PREINSTALLED_BUNDLES) {
    const path = `${pluginDirectory(name)}/package.json`
    const before = JSON.parse(git('show', `${tag}:${path}`))
    const now = JSON.parse(readFileSync(join(ROOT, path), 'utf8'))
    if (dependencySet(before) !== dependencySet(now)) return `${name} changed its dependencies since ${tag}, so this needs a new shell`
  }
  return undefined
}

/** The shell the latest earlier release (a `v*` tag below `version`) asked for, or undefined if none exists. */
function previousShell(version) {
  const tags = git('tag', '--list', 'v*').split('\n').map(tag => tag.slice(1)).filter(tag => VERSION.test(tag) && compareVersions(tag, version) < 0)
  const previous = tags.sort(compareVersions).at(-1)
  if (previous === undefined) return undefined
  return parseRelease(JSON.parse(git('show', `v${previous}:vora/release.json`))).shell
}

/**
 * The `shell` in release.json is what installed copies need: a plugin set below its own version must run on
 * that installer, and raising it to this version must be forced by a shell change. Raising it without one
 * would stop every installed copy on every platform from hot-updating (0.1.7 did this to ship a Windows
 * installer, and unsigned macOS copies cannot install an installer in place).
 * @param {{ version: string, shell: string }} release - From productRelease().
 */
export function checkShell(release) {
  if (release.shell !== release.version) { checkPluginsOnly(release); return }
  const previous = previousShell(release.version)
  if (previous === undefined || shellChange(previous) !== undefined) return
  throw Error(`release.json: nothing since v${previous} needs a new shell, so keep shell at ${previous}; `
    + 'installed copies then hot-update. Set installers to true to also build installers.')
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
  // Installed copies show what the new version brings before they have it (dsh-hub reads it with parseEntry).
  const changelog = readFileSync(join(ROOT, 'vora', 'packages', 'dsh-hub', 'changelog', `${version}.md`), 'utf8')
  return { version, shell, required, changelog, plugins }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] !== 'check') throw Error('usage: node vora/scripts/plugin-release.mjs check')
  const release = productRelease()
  checkShell(release)
  console.log(release.kind)
}
