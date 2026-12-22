/** Offline checks for the profile generator and rejected patch changes. */
import assert from 'node:assert/strict'
import { mkdtempDisposableSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { generate, inspect, modules, preinstalled, presets } from './generate.mjs'

const read = path => readFileSync(path, 'utf8')
test('Independent profile resolves only the reviewed bundles and pinned preset files', () => {
  using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-profile-'))
  generate(temp.path)
  const root = JSON.parse(read(join(temp.path, 'package.json')))
  const host = join(temp.path, 'node_modules/@dsh-plugins/vora-host')
  const manifest = JSON.parse(read(join(host, 'package.json')))
  assert.deepEqual(preinstalled, [], 'every Vora feature starts in the Host; no Cordis plugin is preinstalled')
  assert.deepEqual(root.dsh.profile.bundles, ['@deepseek-ai/dsh-base', '@dsh-plugins/vora-host', ...preinstalled])
  assert.deepEqual(modules, ['@deepseek-ai/dsh-base', ...Object.keys(manifest.dependencies)])
  assert.deepEqual(presets, ['standard', 'ptc', 'minimal', 'cordis'])
  const patches = new Map(manifest.dsh.bundle.patch.map(path => [path.slice(2), read(join(host, path))]))
  assert.equal(patches.size, 5)
  const patch = patches.get('cordis.patch.yml')
  const preset = patches.get('presets/standard.patch.yml')
  assert.match(patch, /default: standard/)
  assert.throws(() => generate(temp.path), { code: 'EEXIST' })
  assert.throws(() => inspect(new Map(patches).set('cordis.patch.yml',
    patch.replace('dsh-host-directory-picker-native', 'dsh-client-ui-layout'))), /Client plugin/)
  assert.throws(() => inspect(new Map(patches).set('cordis.patch.yml',
    patch.replace('disabled: true', 'disabled: false'))), /global tool ownership/)
  assert.throws(() => inspect(new Map(patches).set('presets/standard.patch.yml',
    preset.replace('id: tool-fs-search', 'id: tool-fs'))), /Duplicate plugin ID/)
})
