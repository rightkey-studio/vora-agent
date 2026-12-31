/**
 * release.json, the version a release ships, and its rules (docs/release.md).
 *
 * release.json holds `version`, `minimumVersion` (the oldest version that may keep running), `onboardingVersion` (the
 * last version that sent everybody through the first-run pages again) and `upstream`.
 * Every release builds every installer and whole-app update package. `minimumVersion` never moves backwards
 * from the previous release's, and raising it needs `minimumVersionReason` in this version's changelog entry.
 * `onboardingVersion` keeps the previous release's value, or takes this version to send everybody through again.
 *
 * Usage: node scripts/release-rules.mjs check
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compareVersions } from '../apps/desktop/update-manifest.mjs'
import { VERSION as GUIDE } from '../apps/client/whats-new/steps.mjs'
import { PRODUCT_UPDATE_PUBLIC_KEY } from '../independent/brand.mjs'
import { parseEntry } from '../packages/changelog/index.mjs'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const VERSION = /^\d+\.\d+\.\d+$/u
const FIELDS = new Set(['version', 'minimumVersion', 'onboardingVersion', 'upstream'])

/**
 * A release.json document, checked on its own.
 * @param {unknown} release Parsed release.json.
 * @returns {{ version: string, minimumVersion: string, onboardingVersion: string, upstream: { tag: string, commit: string } }}
 */
export function parseRelease(release) {
  if (release === null || typeof release !== 'object' || Array.isArray(release)) throw Error('release.json: not a JSON object')
  const extra = Object.keys(release).filter(key => !FIELDS.has(key))
  if (extra.length > 0) throw Error(`release.json: unknown fields ${extra.join(', ')}; it holds only version, minimumVersion, onboardingVersion and upstream`)
  const { version, minimumVersion, onboardingVersion, upstream } = release
  if (!VERSION.test(version ?? '')) throw Error('release.json: version must be x.y.z')
  if (minimumVersion === undefined) throw Error('release.json: minimumVersion is missing; keep the previous release\'s value unless old versions must stop')
  if (!VERSION.test(minimumVersion)) throw Error('release.json: minimumVersion must be x.y.z')
  if (compareVersions(minimumVersion, version) > 0) throw Error(`release.json: minimumVersion ${minimumVersion} is newer than version ${version}`)
  if (!VERSION.test(onboardingVersion ?? '')) throw Error('release.json: onboardingVersion must be x.y.z; keep the previous release\'s value unless everybody is to go through the first-run pages again')
  if (compareVersions(onboardingVersion, version) > 0) throw Error(`release.json: onboardingVersion ${onboardingVersion} is newer than version ${version}`)
  if (typeof upstream?.tag !== 'string' || typeof upstream?.commit !== 'string') throw Error('release.json: upstream needs tag and commit')
  return { version, minimumVersion, onboardingVersion, upstream }
}

/** release.json, checked on its own (see parseRelease). */
export function productRelease() {
  return parseRelease(JSON.parse(readFileSync(join(ROOT, 'release.json'), 'utf8')))
}

/**
 * Check `minimumVersion` against the previous release's. Releases from before the field existed set no floor.
 * @param {{ version: string, minimumVersion: string }} release This release.
 * @param {{ previous: string | undefined, reason: string | undefined }} context The previous release's
 *   `minimumVersion` (undefined when there is none) and this version's changelog reason.
 */
export function checkMinimumVersion(release, { previous, reason }) {
  if (previous === undefined) return
  const order = compareVersions(release.minimumVersion, previous)
  if (order < 0) throw Error(`release.json: minimumVersion ${release.minimumVersion} is below the previous release's ${previous}; it never moves backwards`)
  if (order > 0 && reason === undefined) {
    throw Error(`release.json: minimumVersion rises from ${previous} to ${release.minimumVersion}; `
      + `write why in the front matter of packages/changelog/entries/${release.version}.md as minimumVersionReason`)
  }
}

/**
 * Check `onboardingVersion` against the previous release's: the same, or this version. Another one would send through again
 * only whoever comes from a version before it.
 * @param {{ version: string, onboardingVersion: string }} release This release.
 * @param {string | undefined} previous The previous release's, undefined when it has none.
 */
export function checkOnboardingVersion(release, previous) {
  if (previous === undefined || [previous, release.version].includes(release.onboardingVersion)) return
  throw Error(`release.json: onboardingVersion ${release.onboardingVersion} must stay ${previous}, or be ${release.version} to send everybody through the first-run pages again`)
}

/**
 * Check the version the guide after an update is about (apps/client/whats-new/steps.mjs): one that is not out yet would never show it.
 * @param {{ version: string }} release This release.
 * @param {string} guide The guide's version.
 */
export function checkGuideVersion(release, guide) {
  if (!VERSION.test(guide) || compareVersions(guide, release.version) > 0) throw Error(`apps/client/whats-new/steps.mjs: VERSION ${guide} must be x.y.z and no newer than ${release.version}, or the guide never comes`)
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })

/**
 * release.json as a tag has it; up to v0.1.16 the product was in `vora/`.
 * @param {string} tag
 * @param {(tag: string, path: string) => string} [list] Names the path when the tag has it.
 * @param {(tag: string, path: string) => string} [read]
 */
export function releaseAt(tag, list = (tag, path) => git('ls-tree', '--name-only', tag, path), read = (tag, path) => git('show', `${tag}:${path}`)) {
  const path = ['release.json', 'vora/release.json'].find(path => list(tag, path).trim() === path)
  if (path === undefined) throw Error(`release.json: ${tag} has none`)
  return JSON.parse(read(tag, path))
}

/** release.json at the latest `v*` tag below `version`, or {} when there is none; it may predate a field. */
function previousRelease(version) {
  const tags = git('tag', '--list', 'v*').split('\n').map(tag => tag.slice(1)).filter(tag => VERSION.test(tag) && compareVersions(tag, version) < 0)
  const previous = tags.sort(compareVersions).at(-1)
  return previous === undefined ? {} : releaseAt(`v${previous}`)
}

/** This release's minimumVersion reason, read from its changelog entry. */
function releaseReason(version) {
  const file = `${version}.md`
  return parseEntry(readFileSync(join(ROOT, 'packages', 'changelog', 'entries', file), 'utf8'), file).minimumVersionReason
}

/**
 * release.json, checked on its own and against the previous release (needs the `v*` tags).
 * @returns {ReturnType<typeof parseRelease> & { minimumVersionReason: string | undefined }}
 */
export function checkedRelease() {
  const release = productRelease()
  if (!PRODUCT_UPDATE_PUBLIC_KEY) throw Error('brand.mjs: PRODUCT_UPDATE_PUBLIC_KEY is empty, so this version could never update itself; run node scripts/update-signing-key.mjs')
  const reason = releaseReason(release.version)
  const previous = previousRelease(release.version)
  checkMinimumVersion(release, { previous: previous.minimumVersion, reason })
  checkOnboardingVersion(release, previous.onboardingVersion)
  checkGuideVersion(release, GUIDE)
  return { ...release, minimumVersionReason: reason }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] !== 'check') throw Error('usage: node scripts/release-rules.mjs check')
  const { version, minimumVersion, onboardingVersion } = checkedRelease()
  console.log(`release.json: ${version}, minimumVersion ${minimumVersion}, ${onboardingVersion === version ? 'everybody goes through the first-run pages again' : 'first-run pages for new installations only'}`)
}
