/** Verify every runtime file before importing the first packaged module. */
import { createHash } from 'node:crypto'
import { readFileSync, lstatSync, readdirSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import { join, sep } from 'node:path'

/** Upper bound on parallel directory queries and file reads during launch. */
export const HASH_CONCURRENCY = 32

export function verifyRuntime(root, expected) {
  const hash = createHash('sha256')
  for (const path of readdirSync(root, { recursive: true }).sort()) {
    if (path === 'runtime.json') continue
    const file = join(root, path)
    const stat = lstatSync(file)
    if (stat.isDirectory()) continue
    if (!stat.isFile()) throw Error('unexpected-runtime-entry')
    const fileHash = createHash('sha256').update(readFileSync(file)).digest('hex')
    hash.update(path.split(sep).join('/') + '\0' + fileHash)
  }
  if (hash.digest('hex') !== expected) throw Error('runtime-digest')
}

/** Enumerate each directory once, rejecting links before descent. */
async function runtimeFiles(root) {
  const files = []
  const folders = ['']
  for (let i = 0; i < folders.length;) {
    const batch = folders.slice(i, i + HASH_CONCURRENCY)
    i += batch.length
    await Promise.all(batch.map(async dir => {
      for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) folders.push(path)
        else if (!entry.isFile()) throw Error('unexpected-runtime-entry')
        else if (path !== 'runtime.json') files.push(path)
      }
    }))
  }
  return files.sort()
}

/**
 * Hash the runtime in the same sorted path order as the offline installer verifier.
 * @param {string} root Installed runtime.
 * @returns {Promise<string>} Hex SHA-256 of the file inventory.
 */
export async function runtimeDigest(root) {
  const paths = await runtimeFiles(root)
  const digests = new Array(paths.length)
  let next = 0
  let failed = null
  const workers = Array.from({ length: Math.min(HASH_CONCURRENCY, paths.length || 1) }, async () => {
    while (!failed) {
      const index = next++
      if (index >= paths.length) return
      const rel = paths[index]
      const file = join(root, rel)
      try {
        const data = await readFile(file)
        digests[index] = createHash('sha256').update(data).digest('hex')
      } catch (error) {
        failed ??= error
        return
      }
    }
  })
  await Promise.all(workers)
  if (failed) throw failed
  const hash = createHash('sha256')
  for (let index = 0; index < paths.length; index++) {
    hash.update(paths[index].split(sep).join('/') + '\0' + digests[index])
  }
  return hash.digest('hex')
}

/**
 * Check every file against the build digest before loading the engine.
 * @param {string} root Installed runtime.
 * @param {string} expected Digest pinned by the desktop package.
 */
export async function verifyRuntimeAsync(root, expected) {
  if (await runtimeDigest(root) !== expected) throw Error('runtime-digest')
}
