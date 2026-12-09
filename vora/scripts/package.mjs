#!/usr/bin/env node
/**
 * Build one Vora Agent installer target with upstream's packaging pipeline.
 *
 * Usage: node vora/scripts/package.mjs <mac-arm64|mac-x64|win-x64|plugins> [--signed] [--dir]
 *
 * `plugins` packs only the preinstalled plugins, into vora/.build/artifacts/plugins/: a plugins-only release
 * (release.json `shell` older than `version`) has nothing else to build. An installer build leaves the same
 * tarballs there too, because every release publishes the plugin set it ships.
 *
 * Unsigned is the default. --signed runs upstream's signed command, which needs the
 * signing configuration described in apps/desktop/packaging (Developer ID and
 * notarization on macOS, a code-signing certificate on Windows).
 * Artifacts, including the update channel files, land in vora/.build/artifacts/<target>/.
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { PRODUCT_APP_ID, PRODUCT_ARTIFACT_PREFIX } from '../../apps/desktop/src/product-brand.ts'
import { PRODUCT_VERSION } from '../../apps/desktop/scripts/product-release.mjs'
import { releaseEntry } from './changelog.mjs'
import { PLUGIN_ARTIFACTS, checkPluginsOnly, productRelease } from './plugin-release.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const DESKTOP = join(ROOT, 'apps', 'desktop')
const TARGETS = new Set(['mac-arm64', 'mac-x64', 'win-x64', 'plugins'])
const { values, positionals } = parseArgs({
  options: { signed: { type: 'boolean', default: false }, dir: { type: 'boolean', default: false } },
  allowPositionals: true,
})
const [target] = positionals
if (!TARGETS.has(target)) throw new Error(`package: target must be one of ${[...TARGETS].join(', ')}`)
const windows = target === 'win-x64'
const run = (command, args) => execFileSync(command, args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' })

releaseEntry()
const release = productRelease()
if (target === 'plugins' && release.kind !== 'plugins') throw new Error(`package: release.json shell ${release.shell} equals version ${release.version}, so this release ships installers`)
if (target !== 'plugins' && release.kind !== 'installer') throw new Error(`package: release.json shell ${release.shell} is older than version ${release.version}, so this release ships plugins only`)
if (release.kind === 'plugins') checkPluginsOnly(release)
run(process.execPath, [join(ROOT, 'vora', 'scripts', 'pack-plugins.mjs')])
const tarballs = join(ROOT, 'vora', '.build', 'plugin-tarballs')
rmSync(PLUGIN_ARTIFACTS, { recursive: true, force: true })
mkdirSync(PLUGIN_ARTIFACTS, { recursive: true })
for (const file of readdirSync(tarballs)) copyFileSync(join(tarballs, file), join(PLUGIN_ARTIFACTS, file))
if (target === 'plugins') {
  console.log(`package: plugins ${PRODUCT_VERSION} in ${PLUGIN_ARTIFACTS}`)
  process.exit(0)
}
if (windows && !values.signed) {
  // Upstream's Windows command always reads .env.windows; the unsigned build needs only the identity.
  writeFileSync(join(DESKTOP, '.env.windows'), `DSH_DESKTOP_APP_ID=${PRODUCT_APP_ID}\n`)
}
const [os, arch] = target.split('-')
const script = `package:desktop:${os === 'mac' ? 'mac' : 'win'}:${arch}${values.signed ? '' : ':unsigned'}`
run('pnpm', ['run', script, '--build-version', PRODUCT_VERSION, ...(values.dir ? ['--dir'] : [])])
if (values.dir) process.exit(0)

const built = join(DESKTOP, '.desktop-build', 'targets', target, values.signed ? 'artifacts' : 'unsigned-artifacts')
const output = join(ROOT, 'vora', '.build', 'artifacts', target)
rmSync(output, { recursive: true, force: true })
mkdirSync(output, { recursive: true })
const published = readdirSync(built).filter(file => file.startsWith(`${PRODUCT_ARTIFACT_PREFIX}-${PRODUCT_VERSION}-`)
  || /^nightly(?:-mac)?\.yml$/u.test(file))
for (const file of published) copyFileSync(join(built, file), join(output, file))
if (!published.some(file => file.endsWith('.yml')) || !existsSync(join(output, published[0]))) {
  throw new Error(`package: ${built} has no installer and update channel file for ${PRODUCT_VERSION}`)
}
console.log(`package: ${target} ${PRODUCT_VERSION}\n${published.map(file => `  ${join(output, file)}`).join('\n')}`)
