/**
 * Code-sign the native binaries of a standalone runtime before its digest is recorded.
 *
 * The Host recomputes the runtime digest at every start (`apps/host/runtime-check.mjs`), and macOS code
 * signing rewrites Mach-O files. Signing therefore happens on a copy of the runtime first; the digest in
 * `runtime.json` is recomputed afterwards, and electron-builder is told to leave `Resources/runtime` alone.
 */
import { execFileSync } from 'node:child_process'
import { closeSync, cpSync, lstatSync, openSync, readdirSync, readFileSync, readSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { computeRuntimeDigest } from './verify-installer.mjs'

const THIN_MAGIC = new Set([0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe])
const FAT_MAGIC = new Set([0xcafebabe, 0xcafebabf])
const BUNDLE_SUFFIX = /\.(app|framework|bundle|xpc)$/u

/**
 * Report whether a file starts with a Mach-O header. Fat headers also open Java class files, so a fat
 * candidate must declare a small architecture count.
 * @param {string} file File path.
 * @returns {boolean} True for thin or universal Mach-O files.
 */
export function isMachO(file) {
  const header = Buffer.alloc(8)
  const fd = openSync(file, 'r')
  let read
  try { read = readSync(fd, header, 0, 8, 0) } finally { closeSync(fd) }
  if (read < 8) return false
  const magic = header.readUInt32BE(0)
  if (THIN_MAGIC.has(magic)) return true
  return FAT_MAGIC.has(magic) && header.readUInt32BE(4) > 0 && header.readUInt32BE(4) < 20
}

/**
 * List the signable items of a runtime in signing order: Mach-O files first, then nested bundles from the
 * deepest out, because a bundle signature seals the signatures of its contents.
 * @param {string} root Runtime directory.
 * @returns {{ files: string[], bundles: string[] }} Paths relative to `root`.
 */
export function signingPlan(root) {
  const files = []
  const bundles = []
  for (const rel of readdirSync(root, { recursive: true }).sort()) {
    const stat = lstatSync(join(root, rel))
    if (stat.isDirectory()) {
      if (BUNDLE_SUFFIX.test(rel)) bundles.push(rel)
    } else if (stat.isFile() && isMachO(join(root, rel))) {
      files.push(rel)
    }
  }
  bundles.sort((a, b) => b.split(sep).length - a.split(sep).length)
  return { files, bundles }
}

/**
 * Copy a verified runtime, sign its Mach-O files and nested bundles, and record the new digest.
 * @param {{
 *   sourceDir: string,
 *   outputDir: string,
 *   identity: string,
 *   signed?: boolean,
 *   entitlements?: string,
 *   codesign?: (args: string[]) => void,
 * }} options `identity` is `-` for ad-hoc signing. Signed builds add the hardened runtime, a secure
 * timestamp and `entitlements` for notarization.
 * @returns {{ runtimeDir: string, sha256: string, signedFiles: number, signedBundles: number }}
 */
export function signRuntime({
  sourceDir,
  outputDir,
  identity,
  signed = false,
  entitlements,
  codesign = args => execFileSync('codesign', args, { stdio: ['ignore', 'ignore', 'inherit'] }),
}) {
  const runtimeDir = resolve(outputDir)
  rmSync(runtimeDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
  cpSync(resolve(sourceDir), runtimeDir, { recursive: true, verbatimSymlinks: true })

  const base = ['--force', '--sign', identity]
  if (signed) base.push('--timestamp', '--options', 'runtime', ...(entitlements ? ['--entitlements', entitlements] : []))
  const { files, bundles } = signingPlan(runtimeDir)
  for (const rel of files) codesign([...base, join(runtimeDir, rel)])
  for (const rel of bundles) codesign([...base, join(runtimeDir, rel)])

  const manifestPath = join(runtimeDir, 'runtime.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  manifest.sha256 = computeRuntimeDigest(runtimeDir)
  manifest.codeSignature = { identity: signed ? 'developer-id' : 'ad-hoc', files: files.length, bundles: bundles.length }
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
  return { runtimeDir, sha256: manifest.sha256, signedFiles: files.length, signedBundles: bundles.length }
}
