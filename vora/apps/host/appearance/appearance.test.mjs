/** Only files created in the managed directory may be read or removed by a renderer. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { appearanceExamples, appearanceOperations } from '../../../packages/client-api/appearance.mjs'
import { createAppearance } from './index.mjs'

test('Wallpaper operations refuse paths, links, replaced content and invalid image data', async t => {
  for (const [name, check] of Object.entries(appearanceOperations)) {
    assert(check(appearanceExamples[name]))
    assert(!check({ ...appearanceExamples[name], path: 'foreign' }))
  }
  const root = mkdtempSync(join(tmpdir(), 'vora-wallpaper-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dir = join(root, 'profile/node_modules/@dsh-plugins/dsh-theme/dsh')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  for (const file of ['appearance.js', 'wallpapers.js']) copyFileSync(resolve(import.meta.dirname, '../../../packages/dsh-theme/dsh', file), join(dir, file))
  const home = join(root, 'home')
  const invoke = createAppearance({ home, runtime: root })
  const id = 'b'.repeat(32)
  const bytes = Buffer.from('iVBORw0KGgo=', 'base64')
  await assert.rejects(invoke('appearance/read', { id: '../outside' }), { code: 'invalid-argument' })
  await assert.rejects(invoke('appearance/upload', { base64: Buffer.from('<svg />').toString('base64') }), { code: 'invalid-argument' })
  const folder = join(home, 'plugins/theme/wallpapers')
  mkdirSync(folder, { recursive: true })
  const path = join(folder, id + '.png')
  const foreign = join(root, 'outside')
  writeFileSync(foreign, bytes)
  if (process.platform !== 'win32') {
    symlinkSync(foreign, path)
    await assert.rejects(invoke('appearance/read', { id }), { code: 'not-found' })
    rmSync(path)
  }
  linkSync(foreign, path)
  await assert.rejects(invoke('appearance/remove', { id }), { code: 'access-denied' })
  rmSync(path)
  writeFileSync(path, bytes)
  await assert.rejects(invoke('appearance/read', { id }), { code: 'access-denied' })
  assert.ok(existsSync(foreign) && existsSync(path))
  rmSync(join(home, 'plugins/theme'), { recursive: true })
  symlinkSync(root, join(home, 'plugins/theme'), 'junction')
  await assert.rejects(invoke('appearance/upload', { base64: bytes.toString('base64') }), { code: 'access-denied' })
})
