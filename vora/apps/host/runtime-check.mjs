/** Verify every runtime file before importing the first packaged module. */
import { createHash } from 'node:crypto'
import { readFileSync, lstatSync, readdirSync } from 'node:fs'
import { lstat, readFile } from 'node:fs/promises'
import { join, sep } from 'node:path'

const HASH_CONCURRENCY = 32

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

/**
 * Asynchronous equivalent of {@link verifyRuntime} with bounded file-read concurrency.
 * Produces the identical sorted-path SHA-256 digest while overlapping Windows Defender
 * cold-start minifilter scans across CPU cores.
 */
export async function verifyRuntimeAsync(root, expected) {
  const paths = readdirSync(root, { recursive: true }).sort().filter(path => path !== 'runtime.json')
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
        const stat = await lstat(file)
        if (stat.isDirectory()) continue
        if (!stat.isFile()) throw Error('unexpected-runtime-entry')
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
    const fileHash = digests[index]
    if (fileHash === undefined) continue
    hash.update(paths[index].split(sep).join('/') + '\0' + fileHash)
  }
  if (hash.digest('hex') !== expected) throw Error('runtime-digest')
}
