#!/usr/bin/env node
/**
 * Build one independent Vora Agent installer target or plugin bundle.
 *
 * Usage: node vora/scripts/package.mjs <mac-arm64|mac-x64|win-x64|plugins> [--signed] [--dir]
 *
 * `plugins` packs only the preinstalled plugins, into vora/.build/artifacts/plugins/: a plugins-only release
 * (release.json `installers` false) has nothing else to build. An installer build leaves the same
 * tarballs there too, because every release publishes the plugin set it ships.
 *
 * Unsigned is the default. --signed enables platform code signing and macOS notarization.
 * Artifacts, including the update channel files and checksums, land in vora/.build/artifacts/<target>/.
 */
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { packageTarget } from '../independent/package.mjs'
import { releaseEntry } from './changelog.mjs'
import { checkShell, productRelease } from './plugin-release.mjs'

const TARGETS = new Set(['mac-arm64', 'mac-x64', 'win-x64', 'plugins'])
const { values, positionals } = parseArgs({
  options: {
    signed: { type: 'boolean', default: false },
    dir: { type: 'boolean', default: false },
    runtime: { type: 'string' },
    'electron-dist': { type: 'string' },
    output: { type: 'string' },
    'skip-verify': { type: 'boolean', default: false },
    'skip-plugins': { type: 'boolean', default: false },
  },
  allowPositionals: true,
})
const [target] = positionals
if (!TARGETS.has(target)) throw new Error(`package: target must be one of ${[...TARGETS].join(', ')}`)

releaseEntry()
const release = productRelease()
if (target === 'plugins' && release.kind !== 'plugins') {
  throw new Error(`package: release.json builds installers for ${release.version}`)
}
if (target !== 'plugins' && !values.dir && release.kind !== 'installer') {
  throw new Error(`package: release.json sets installers to false, so ${release.version} ships plugins only`)
}
// The shell check reads earlier tags; installer jobs check out one commit, and CI's check job ran it already.
if (target === 'plugins') checkShell(release)

const result = await packageTarget({
  target,
  signed: values.signed,
  dir: values.dir,
  runtimeDir: values.runtime,
  electronDist: values['electron-dist'],
  outputDir: values.output,
  skipVerify: values['skip-verify'],
  skipPlugins: values['skip-plugins'],
})

console.log(`package: ${result.target} ${result.version} -> ${result.outputDir}`)
for (const file of result.artifacts) console.log(`  ${join(result.outputDir, file)}`)
