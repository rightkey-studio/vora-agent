#!/usr/bin/env node
/**
 * Build one independent Vora Agent installer target.
 *
 * Usage: node vora/scripts/package.mjs <mac-arm64|mac-x64|win-x64> [--signed] [--dir]
 *
 * Unsigned is the default. --signed enables platform code signing and macOS notarization.
 * Artifacts, including the update channel files and checksums, land in vora/.build/artifacts/<target>/.
 */
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { SUPPORTED_INSTALLER_TARGETS } from '../independent/brand.mjs'
import { packageTarget } from '../independent/package.mjs'
import { releaseEntry } from './changelog.mjs'
import { productRelease } from './release-rules.mjs'

const { values, positionals } = parseArgs({
  options: {
    signed: { type: 'boolean', default: false },
    dir: { type: 'boolean', default: false },
    runtime: { type: 'string' },
    'electron-dist': { type: 'string' },
    output: { type: 'string' },
    'skip-verify': { type: 'boolean', default: false },
  },
  allowPositionals: true,
})
const [target] = positionals
if (!SUPPORTED_INSTALLER_TARGETS.includes(target)) throw new Error(`package: target must be one of ${SUPPORTED_INSTALLER_TARGETS.join(', ')}`)

releaseEntry()
productRelease()

const result = await packageTarget({
  target,
  signed: values.signed,
  dir: values.dir,
  runtimeDir: values.runtime,
  electronDist: values['electron-dist'],
  outputDir: values.output,
  skipVerify: values['skip-verify'],
})

console.log(`package: ${result.target} ${result.version} -> ${result.outputDir}`)
for (const file of result.artifacts) console.log(`  ${join(result.outputDir, file)}`)
