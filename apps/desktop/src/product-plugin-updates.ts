/**
 * Apply a staged Vora Agent plugin update before the Host starts. VORA-PATCH(plugin-updates)
 *
 * The Hub downloads a plugins-only release into `<staging>/staged/` while the app runs (vora/docs/dsh-plugin/updates.md).
 * A preinstalled bundle copied into the profile's node_modules shadows the installer's copy while its dependencies
 * keep resolving to the installer's (VORA-PATCH preinstall), so an update is a directory swap; it happens here,
 * before the Host computes its resolution table, because a running Host cannot change where a package resolves.
 * Copies no newer than the installer are taken away, so a newer installer brings its own plugins back.
 */
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { PRODUCT_PREINSTALLED_BUNDLES } from './product-brand.ts'

const VERSION = /^\d+\.\d+\.\d+$/u
const WINDOWS_RETRYABLE = new Set(['EPERM', 'EBUSY', 'EACCES'])
const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4))

function renameWithRetry(from: string, to: string): void {
  const attempts = process.platform === 'win32' ? 5 : 1
  for (let attempt = 1; ; attempt++) {
    try {
      renameSync(from, to)
      return
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (attempt >= attempts || code === undefined || !WINDOWS_RETRYABLE.has(code)) throw error
      Atomics.wait(SLEEP_BUFFER, 0, 0, attempt * 50)
    }
  }
}

const removeOptions = { recursive: true, force: true, maxRetries: 4, retryDelay: 100 } as const

function compareVersions(left: string, right: string): number {
  const a = left.split('.').map(Number)
  const b = right.split('.').map(Number)
  for (let index = 0; index < 3; index++) if (a[index] !== b[index]) return (a[index] ?? 0) - (b[index] ?? 0)
  return 0
}

function readJson(path: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'))
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
  } catch { return undefined }
}

const shortName = (bundle: string): string => bundle.slice('@dsh-plugins/'.length)

/** What the swap did, for the launch log. */
export type PluginUpdateOutcome =
  | { readonly kind: 'applied'; readonly version: string }
  | { readonly kind: 'reverted'; readonly version: string }
  | { readonly kind: 'none' }

/**
 * @param profileDir - the Desktop profile, whose node_modules shadows the installer's plugins.
 * @param stagingDir - where the Hub stages downloads; it must be on the profile's volume.
 * @param shellVersion - the installer's product version.
 * @returns what changed. A failed swap is undone before the error is thrown.
 */
export function applyStagedPluginUpdate(profileDir: string, stagingDir: string, shellVersion: string): PluginUpdateOutcome {
  const target = join(profileDir, 'node_modules', '@dsh-plugins')
  const retired = join(stagingDir, `retired-${process.pid}-${Date.now()}`)
  // A bundle the user installed through the plugin manager belongs to pnpm and is never touched here.
  const dependencies = readJson(join(profileDir, 'package.json'))?.dependencies
  const managed = (bundle: string): boolean => dependencies !== null && typeof dependencies === 'object' && Object.hasOwn(dependencies, bundle)
  const bundles = PRODUCT_PREINSTALLED_BUNDLES.filter(bundle => !managed(bundle))
  const versionOf = (directory: string, bundle: string): string | undefined => {
    const manifest = readJson(join(directory, 'package.json'))
    return manifest?.name === bundle && typeof manifest.version === 'string' && VERSION.test(manifest.version) ? manifest.version : undefined
  }
  const moves: [from: string, to: string][] = []
  const move = (from: string, to: string): void => { renameWithRetry(from, to); moves.push([from, to]) }
  const present = (path: string): boolean => lstatSync(path, { throwIfNoEntry: false }) !== undefined

  const staged = join(stagingDir, 'staged')
  const update = readJson(join(staged, 'update.json'))
  const version = typeof update?.version === 'string' && VERSION.test(update.version) ? update.version : undefined
  const complete = version !== undefined && compareVersions(version, shellVersion) > 0
    && bundles.every(bundle => versionOf(join(staged, shortName(bundle)), bundle) === version)
  let outcome: PluginUpdateOutcome = { kind: 'none' }
  try {
    if (complete) {
      mkdirSync(target, { recursive: true })
      mkdirSync(retired, { recursive: true })
      for (const bundle of bundles) {
        const installed = join(target, shortName(bundle))
        if (present(installed)) move(installed, join(retired, shortName(bundle)))
        move(join(staged, shortName(bundle)), installed)
      }
      outcome = { kind: 'applied', version }
    } else {
      // The Hub's copy names the plugin set the profile holds; at or below the installer it is stale.
      const held = versionOf(join(target, 'dsh-hub'), '@dsh-plugins/dsh-hub')
      if (held !== undefined && compareVersions(held, shellVersion) <= 0) {
        mkdirSync(retired, { recursive: true })
        for (const bundle of bundles) {
          const installed = join(target, shortName(bundle))
          if (present(installed)) move(installed, join(retired, shortName(bundle)))
        }
        outcome = { kind: 'reverted', version: held }
      }
    }
  } catch (error) {
    for (const [from, to] of moves.reverse()) {
      try { renameWithRetry(to, from) } catch (undo) { console.error('desktop: plugin update rollback failed', undo) }
    }
    throw error
  } finally {
    rmSync(retired, removeOptions)
  }
  // A staged set that was applied, is incomplete or is not newer than the installer is never used again.
  rmSync(staged, removeOptions)
  return outcome
}
