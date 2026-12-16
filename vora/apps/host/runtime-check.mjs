/** Verify every runtime file before importing the first packaged module. */
import { createHash } from 'node:crypto'
import { readFileSync, lstatSync, readdirSync } from 'node:fs'
import { join, sep } from 'node:path'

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
