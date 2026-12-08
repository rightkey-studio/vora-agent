#!/usr/bin/env node
/**
 * Pack the preinstalled plugins into vora/.build/plugin-tarballs, the extra input
 * directory apps/desktop/scripts/prepare-package-set.ts reads (VORA-PATCH preinstall).
 *
 * Usage: node vora/scripts/pack-plugins.mjs [--from <plugins directory>]
 * The default source is vora/packages, the migrated plugin workspace; each bundle @dsh-plugins/<name> lives in <name>/.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { PRODUCT_PREINSTALLED_BUNDLES as bundles } from '../../apps/desktop/src/product-brand.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const { values } = parseArgs({ options: { from: { type: 'string' } } })
const source = resolve(values.from ?? join(ROOT, 'vora', 'packages'))
const output = join(ROOT, 'vora', '.build', 'plugin-tarballs')

rmSync(output, { recursive: true, force: true })
mkdirSync(output, { recursive: true })
for (const bundle of bundles) {
  const directory = join(source, bundle.slice('@dsh-plugins/'.length))
  const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'))
  if (manifest.name !== bundle) throw new Error(`pack-plugins: ${directory} is ${manifest.name}, expected ${bundle}`)
  execFileSync('npm', ['pack', '--ignore-scripts', '--pack-destination', output], { cwd: directory, stdio: ['ignore', 'ignore', 'inherit'] })
}
console.log(`pack-plugins: ${bundles.length} tarballs in ${output}`)
