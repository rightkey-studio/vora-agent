#!/usr/bin/env node
/**
 * Pack the preinstalled plugins into vora/.build/plugin-tarballs, the extra input
 * directory apps/desktop/scripts/prepare-package-set.ts reads (VORA-PATCH preinstall).
 *
 * Usage: node vora/scripts/pack-plugins.mjs [--from <plugins directory>]
 * The default source is vora/packages, the migrated plugin workspace; each bundle @dsh-plugins/<name> lives in <name>/.
 * Every tarball carries the product version from vora/release.json: the plugin set is released as one, and the
 * Hub reads its own version as the running plugin set's. The workspace's own version numbers are not release
 * versions. Each plugin is packed from a staged copy, because packaging must leave the work tree clean (KB-274).
 */
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { PRODUCT_PREINSTALLED_BUNDLES as bundles } from '../../apps/desktop/src/product-brand.ts'
import { productRelease } from './plugin-release.mjs'
import { verifyWindowsBrowser } from '../packages/dsh-content/dsh/social-browser.js'
import { buildParseBinaries } from '../packages/dsh-content/native/build-parse.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const { values } = parseArgs({ options: { from: { type: 'string' } } })
const source = resolve(values.from ?? join(ROOT, 'vora', 'packages'))
const output = join(ROOT, 'vora', '.build', 'plugin-tarballs')
const stage = join(ROOT, 'vora', '.build', 'plugin-stage')
const { version } = productRelease()

for (const directory of [output, stage]) { rmSync(directory, { recursive: true, force: true }); mkdirSync(directory, { recursive: true }) }
for (const bundle of bundles) {
  const directory = join(source, bundle.slice('@dsh-plugins/'.length))
  const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'))
  if (manifest.name !== bundle) throw new Error(`pack-plugins: ${directory} is ${manifest.name}, expected ${bundle}`)
  const staged = join(stage, bundle.slice('@dsh-plugins/'.length))
  cpSync(directory, staged, { recursive: true, filter: path => !path.split(/[\\/]/u).includes('node_modules') })
  writeFileSync(join(staged, 'package.json'), JSON.stringify({ ...manifest, version }, null, 2) + '\n')
  // 内容运营 ships its parse service for every platform; the binaries are built into the staged copy only.
  if (bundle === '@dsh-plugins/dsh-content') {
    await verifyWindowsBrowser(join(staged, 'native', 'binaries', 'win32-x64'))
    await buildParseBinaries({ output: join(staged, 'native', 'content-parse') })
  }
  // npm is a .cmd shim on Windows, which only a shell runs (the same as package.mjs runs its commands).
  execFileSync('npm', ['pack', '--ignore-scripts', '--loglevel=error', '--pack-destination', output],
    { cwd: staged, stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' })
}
rmSync(stage, { recursive: true, force: true })
console.log(`pack-plugins: ${bundles.length} tarballs of ${version} in ${output}`)
