/** The installed engine keeps the same digest rules as a standalone build. */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempDisposableSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { verifyRuntimeAsync } from '../apps/host/runtime-check.mjs'
import { copyDesktopRuntime } from './runtime-files.mjs'
import { computeRuntimeDigest } from './verify-installer.mjs'

test('cached builds lose development files before pinning the installed digest', async () => {
  using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-runtime-'))
  const source = join(temp.path, 'cache')
  const target = join(temp.path, 'installed')
  const keep = ['node_modules/a/index.js', 'node_modules/a/package.json', 'node_modules/a/LICENSE',
    'node_modules/b/bin/addon.node', 'node_modules/@deepseek-ai/dsh/lib/types/api.js', 'profile/skill/example.ts']
  const omit = ['node_modules/a/index.d.mts', 'node_modules/a/index.js.map', 'node_modules/a/src/index.ts',
    'node_modules/@mixmark-io/domino/test/fixture.html']
  for (const path of [...keep, ...omit]) {
    mkdirSync(dirname(join(source, path)), { recursive: true })
    writeFileSync(join(source, path), '{}')
  }
  const sha256 = computeRuntimeDigest(source)
  writeFileSync(join(source, 'runtime.json'), JSON.stringify({ sha256 }))
  const installed = await copyDesktopRuntime(source, target)
  for (const path of keep) assert(existsSync(join(target, path)), path)
  for (const path of omit) assert(!existsSync(join(target, path)), path)
  assert.notEqual(installed.sha256, sha256)
  await verifyRuntimeAsync(target, installed.sha256)
  writeFileSync(join(source, keep[0]), 'changed')
  await assert.rejects(copyDesktopRuntime(source, join(temp.path, 'another')), /runtime-digest/)
  writeFileSync(join(target, keep[0]), '[]')
  await assert.rejects(verifyRuntimeAsync(target, installed.sha256), /runtime-digest/)
})

test('the concurrent walk covers all directories, additions, removals and junctions', async () => {
  using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-tree-'))
  const root = join(temp.path, 'runtime')
  for (let n = 0; n < 80; n++) {
    const dir = join(root, String(n), 'lib')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'module.js'), String(n))
  }
  const digest = computeRuntimeDigest(root)
  await verifyRuntimeAsync(root, digest)
  writeFileSync(join(root, 'extra.js'), '')
  await assert.rejects(verifyRuntimeAsync(root, digest), /runtime-digest/)
  rmSync(join(root, 'extra.js'))
  rmSync(join(root, '79/lib/module.js'))
  await assert.rejects(verifyRuntimeAsync(root, digest), /runtime-digest/)
  symlinkSync(root, join(root, 'loop'), process.platform === 'win32' ? 'junction' : 'dir')
  await assert.rejects(verifyRuntimeAsync(root, digest), /unexpected-runtime-entry/)
})
