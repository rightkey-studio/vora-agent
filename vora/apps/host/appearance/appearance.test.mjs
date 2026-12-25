/** Only files created in the managed directory may be read or removed by a renderer. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, linkSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { appearanceExamples, appearanceOperations } from '../../../packages/client-api/appearance.mjs'
import { createAppearance } from './index.mjs'

test('Wallpaper operations refuse paths, links, replaced content and invalid image data', async t => {
  for (const [name, check] of Object.entries(appearanceOperations)) {
    assert(check(appearanceExamples[name]))
    assert(!check({ ...appearanceExamples[name], path: 'foreign' }))
  }
  const root = mkdtempSync(join(tmpdir(), 'vora-wallpaper-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const home = join(root, 'home')
  const invoke = createAppearance({ home })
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

test('The built-in theme reads and saves as enabled, so the client applies the wallpaper', async t => {
  const root = mkdtempSync(join(tmpdir(), 'vora-theme-state-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const invoke = createAppearance({ home: join(root, 'home') })
  mkdirSync(join(root, 'home/plugins'), { recursive: true })
  const read = await invoke('appearance/state', {})
  assert.equal(read.plugin.enabled, true)
  const saved = await invoke('appearance/configure', { revision: read.plugin.revision, config: { wallpaper: 'preset:street', wallpaperBlur: 8, wallpaperVisibility: 40, wallpaperHue: 340, wallpaperSaturation: 50 } })
  assert.equal(saved.plugin.enabled, true)
  assert.equal(saved.plugin.config.wallpaper, 'preset:street')
  const config = { wallpaper: 'color:custom', wallpaperBlur: 8, wallpaperVisibility: 70, wallpaperHue: 200, wallpaperSaturation: 100 }
  const colored = await invoke('appearance/configure', { revision: saved.plugin.revision, config })
  assert.deepEqual(colored.plugin.config, config)
  for (const wallpaper of ['color:unknown', 'color:mist;}']) {
    await assert.rejects(invoke('appearance/configure', { revision: colored.plugin.revision, config: { ...config, wallpaper } }), { code: 'invalid-argument' })
  }
})
