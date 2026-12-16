// VORA-PATCH(plugin-updates): the launch-time swap that applies a staged plugin update.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { PRODUCT_PREINSTALLED_BUNDLES } from '../src/product-brand.ts'
import { applyStagedPluginUpdate } from '../src/product-plugin-updates.ts'

let root: string
let profile: string
let staging: string
const short = (bundle: string): string => bundle.slice('@dsh-plugins/'.length)
const installed = (bundle: string): string => join(profile, 'node_modules', '@dsh-plugins', short(bundle))
const writePackage = (directory: string, name: string, version: string): void => {
  mkdirSync(directory, { recursive: true })
  writeFileSync(join(directory, 'package.json'), JSON.stringify({ name, version }))
}
const stage = (version: string, bundles: readonly string[] = PRODUCT_PREINSTALLED_BUNDLES): void => {
  for (const bundle of bundles) writePackage(join(staging, 'staged', short(bundle)), bundle, version)
  writeFileSync(join(staging, 'staged', 'update.json'), JSON.stringify({ version }))
}
const versionAt = (bundle: string): string | undefined =>
  existsSync(installed(bundle)) ? (JSON.parse(readFileSync(join(installed(bundle), 'package.json'), 'utf8')) as { version: string }).version : undefined

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vora-plugin-updates-'))
  profile = join(root, 'profiles', 'desktop')
  staging = join(root, 'vora-updates')
  mkdirSync(profile, { recursive: true })
  mkdirSync(staging, { recursive: true })
  writeFileSync(join(profile, 'package.json'), JSON.stringify({ name: 'dsh-profile-desktop', dependencies: {} }))
})
afterEach(() => { rmSync(root, { recursive: true, force: true }) })

it('replaces a broken symlink or junction at an installed target', async () => {
  const { symlinkSync } = await import('node:fs')
  const brokenTarget = join(root, 'missing-target')
  const broken = installed(PRODUCT_PREINSTALLED_BUNDLES[0])
  mkdirSync(join(profile, 'node_modules', '@dsh-plugins'), { recursive: true })
  symlinkSync(brokenTarget, broken, process.platform === 'win32' ? 'junction' : 'dir')
  stage('0.1.3')
  expect(applyStagedPluginUpdate(profile, staging, '0.1.2')).toEqual({ kind: 'applied', version: '0.1.3' })
  expect(versionAt(PRODUCT_PREINSTALLED_BUNDLES[0])).toBe('0.1.3')
})

it('moves a complete staged set newer than the installer into the profile', () => {
  stage('0.1.3')
  expect(applyStagedPluginUpdate(profile, staging, '0.1.2')).toEqual({ kind: 'applied', version: '0.1.3' })
  for (const bundle of PRODUCT_PREINSTALLED_BUNDLES) expect(versionAt(bundle)).toBe('0.1.3')
  expect(existsSync(join(staging, 'staged'))).toBe(false)
})

it('replaces an earlier update and leaves nothing retired behind', () => {
  for (const bundle of PRODUCT_PREINSTALLED_BUNDLES) writePackage(installed(bundle), bundle, '0.1.3')
  stage('0.1.4')
  applyStagedPluginUpdate(profile, staging, '0.1.2')
  expect(versionAt('@dsh-plugins/dsh-hub')).toBe('0.1.4')
  expect(readdirSync(staging)).toEqual([])
})

it('discards an incomplete or outdated staged set without touching the profile', () => {
  stage('0.1.3', PRODUCT_PREINSTALLED_BUNDLES.slice(1))
  expect(applyStagedPluginUpdate(profile, staging, '0.1.2')).toEqual({ kind: 'none' })
  expect(existsSync(join(profile, 'node_modules'))).toBe(false)
  expect(existsSync(join(staging, 'staged'))).toBe(false)
  stage('0.1.2')
  expect(applyStagedPluginUpdate(profile, staging, '0.1.2')).toEqual({ kind: 'none' })
  expect(existsSync(join(profile, 'node_modules'))).toBe(false)
})

it('takes away copies a newer installer already carries', () => {
  for (const bundle of PRODUCT_PREINSTALLED_BUNDLES) writePackage(installed(bundle), bundle, '0.1.3')
  expect(applyStagedPluginUpdate(profile, staging, '0.1.3')).toEqual({ kind: 'reverted', version: '0.1.3' })
  for (const bundle of PRODUCT_PREINSTALLED_BUNDLES) expect(versionAt(bundle)).toBeUndefined()
})

it('never touches a bundle the plugin manager installed', () => {
  const bundle = '@dsh-plugins/dsh-news'
  writeFileSync(join(profile, 'package.json'), JSON.stringify({ name: 'dsh-profile-desktop', dependencies: { [bundle]: '1.0.0' } }))
  writePackage(installed(bundle), bundle, '1.0.0')
  stage('0.1.3', PRODUCT_PREINSTALLED_BUNDLES.filter(name => name !== bundle))
  expect(applyStagedPluginUpdate(profile, staging, '0.1.2').kind).toBe('applied')
  expect(versionAt(bundle)).toBe('1.0.0')
})

it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('puts every copy back when a move fails', () => {
  for (const bundle of PRODUCT_PREINSTALLED_BUNDLES) writePackage(installed(bundle), bundle, '0.1.3')
  stage('0.1.4')
  // The last staged plugin cannot leave a read-only staging directory, so the swap fails part-way.
  chmodSync(join(staging, 'staged'), 0o555)
  try {
    expect(() => applyStagedPluginUpdate(profile, staging, '0.1.2')).toThrow()
  } finally {
    chmodSync(join(staging, 'staged'), 0o755)
  }
  for (const bundle of PRODUCT_PREINSTALLED_BUNDLES) expect(versionAt(bundle)).toBe('0.1.3')
})
