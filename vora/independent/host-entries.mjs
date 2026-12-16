// Upstream defers these four Node entries to the browser build. Use only its Node recipes.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const src = resolve(process.argv[2])
const { build } = await import(pathToFileURL(createRequire(join(src, 'package.json')).resolve('tsdown')))
for (const id of ['api/gateway', 'typert/registry', 'client/connection', 'client/file-upload']) {
  const cwd = join(src, 'packages', id)
  const config = await import(pathToFileURL(join(cwd, 'tsdown.config.ts')))
  const [host] = config.default({ env: { DSH_BUILD_FACE: 'client' } })
  assert.deepEqual(host.entry, ['lib/types/index.js'])
  assert.equal(host.platform, 'node')
  await build({ ...host, cwd, config: false })
}
