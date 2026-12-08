import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { requireDSH } from './dsh-runtime.mjs'
import { desktopVersion } from './desktop/runtime.mjs'

// The DSH version fence of every plugin package. Desktop's app-boot decides
// compatibility from the package's own `engines.dsh` alone and ignores the
// peers once it is declared (`evaluatePluginCompatibility`, KB-109); npm and
// older hosts read `dsh.engines.dsh` and the DSH peers. All of them carry one
// range: a lower bound at the oldest verified Desktop and no upper bound
// (A-129). A newer DSH loads every plugin; an interface it lacks turns off
// only the capability that needs it (partner-engine.js, check-partner-degraded).
const semver = requireDSH('semver')
const repository = resolve(import.meta.dirname, '..')
const MATCH = { includePrerelease: true }

const packages = readdirSync(join(repository, 'packages'), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && entry.name.startsWith('dsh-'))
  .map(entry => ({ name: entry.name, manifest: JSON.parse(readFileSync(join(repository, 'packages', entry.name, 'package.json'), 'utf8')) }))
assert.ok(packages.length > 0, 'plugin packages exist')

function fences({ name, manifest }) {
  const rows = [['engines.dsh', manifest.engines?.dsh], ['dsh.engines.dsh', manifest.dsh?.engines?.dsh]]
  const peers = Object.entries(manifest.peerDependencies ?? {}).filter(([peer]) => peer === '@deepseek-ai/dsh' || peer.startsWith('@deepseek-ai/dsh-'))
  assert.ok(peers.some(([peer]) => peer === '@deepseek-ai/dsh'), `${name} declares the @deepseek-ai/dsh peer`)
  assert.equal(manifest.peerDependenciesMeta?.['@deepseek-ai/dsh']?.optional, true, `${name}: the DSH peer is optional, the host provides it`)
  return [...rows, ...peers.map(([peer, range]) => [`peerDependencies["${peer}"]`, range])]
}

const declared = packages.flatMap(entry => fences(entry).map(([field, range]) => ({ package: entry.name, field, range })))
const ranges = [...new Set(declared.map(row => row.range))]
assert.equal(ranges.length, 1, `one DSH range across every package and field, found ${JSON.stringify(declared.filter(row => row.range !== declared[0].range))}`)
const [range] = ranges
assert.equal(typeof range, 'string')

// The range is exactly one lower bound.
const comparators = new semver.Range(range, MATCH).set
assert.equal(comparators.length, 1, `${range} is one interval, not a union`)
assert.ok(comparators[0].length === 1 && comparators[0][0].operator === '>=', `${range} has a lower (>=) bound and no upper bound`)
const floor = comparators[0][0].semver
assert.ok(semver.satisfies(desktopVersion, range, MATCH), `the verified Desktop ${desktopVersion} is in ${range}`)
assert.equal(floor.version, desktopVersion, `the lower bound is the oldest verified Desktop ${desktopVersion}`)
for (const outside of ['0.2.1-rc.2', '0.2.0']) assert.equal(semver.satisfies(outside, range, MATCH), false, `${outside} is outside ${range}`)

// Newer releases load, as app-boot matches them (prereleases included);
// `upgrade-gate.mjs <App> --simulate-version` asks the application's own rule.
const newer = ['0.3.0-rc.1', '0.3.0', '0.4.2', '1.0.0']
for (const version of newer) assert.ok(semver.satisfies(version, range, MATCH), `DSH ${version} is inside ${range}`)

console.log(`DSH fence: ${packages.length} packages declare ${range} in engines.dsh, dsh.engines.dsh and their DSH peers; Desktop ${desktopVersion} and ${newer.join(', ')} are inside, 0.2.0 and 0.2.1-rc.2 outside`)
