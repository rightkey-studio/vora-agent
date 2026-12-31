/** Files needed by the installed engine, including native packages and their licenses. */
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { runtimeDigest, verifyRuntimeAsync } from '../apps/host/runtime-check.mjs'

/**
 * @param {string} path Slash-separated path from the runtime root.
 * @returns {boolean} Whether a file or directory belongs in the desktop runtime.
 */
export function shipsInRuntime(path) {
  if (!path.startsWith('node_modules/') || path.startsWith('node_modules/@deepseek-ai/')) return true
  if (/\.(?:[cm]?ts|[cm]?[jt]s\.map)$/u.test(path)) return false
  return !/^node_modules\/@mixmark-io\/domino\/(?:test|\.yarn)(?:\/|$)/u.test(path)
}

/**
 * A cached build may precede the current packaging rules. Verify it before pinning the smaller copy.
 * @param {string} source Existing standalone runtime.
 * @param {string} target New directory for the desktop payload.
 * @returns {Promise<object>} Identity recorded in both the payload and the desktop protocol.
 */
export async function copyDesktopRuntime(source, target) {
  const manifest = JSON.parse(readFileSync(join(source, 'runtime.json'), 'utf8'))
  await verifyRuntimeAsync(source, manifest.sha256)
  mkdirSync(target)
  cpSync(source, target, {
    recursive: true, verbatimSymlinks: true,
    filter: path => shipsInRuntime(relative(source, path).split(sep).join('/')),
  })
  manifest.sha256 = await runtimeDigest(target)
  writeFileSync(join(target, 'runtime.json'), JSON.stringify(manifest, null, 2) + '\n')
  return manifest
}
