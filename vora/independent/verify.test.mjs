/** Isolated negative cases for the M1 artifact audit. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempDisposableSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import release from '../release.json' with { type: 'json' }
import { generate, modules, preinstalled } from './profile/generate.mjs'
import { verify } from './verify.mjs'

const engine = release.upstream.tag.slice('dsh-v'.length)
const renderer = '@deepseek-ai/dsh-client-ui-renderer'
const write = (path, value) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, typeof value === 'string' ? value : JSON.stringify(value))
}
function fixture(t) {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'vora-verify-'))
  t.after(() => temp.remove())
  const root = join(temp.path, 'runtime')
  const profile = join(root, 'profile')
  generate(profile)
  const path = join(profile, 'package.json')
  const manifest = JSON.parse(readFileSync(path))
  manifest.dependencies['@deepseek-ai/dsh'] = engine
  write(path, manifest)
  const cli = join(root, 'node_modules/@deepseek-ai/dsh')
  write(join(cli, 'package.json'), { name: '@deepseek-ai/dsh', version: engine, exports: { './profile-boot': './boot.js' } })
  write(join(cli, 'boot.js'), '')
  for (const name of modules) write(join(root, 'node_modules', name, 'package.json'), { name, version: engine })
  for (const name of preinstalled) {
    const dir = join(profile, 'node_modules', name)
    write(join(dir, 'package.json'), { name, version: release.version, main: './index.js', dsh: { bundle: { patch: './cordis.patch.yml' } } })
    write(join(dir, 'index.js'), '')
    write(join(dir, 'cordis.patch.yml'), '[]\n')
  }
  return root
}

test('Aliased transitive packages, required peers and absent optional modules resolve within the runtime', t => {
  const root = fixture(t)
  const dir = join(root, 'node_modules/consumer')
  write(join(dir, 'package.json'), {
    name: 'consumer', dependencies: { formatter: 'npm:@sample/format@^1' },
    optionalDependencies: { platform: '*' },
    peerDependencies: { platformPeer: '*', required: '^2' },
    peerDependenciesMeta: { platformPeer: { optional: true } },
  })
  write(join(dir, 'node_modules/formatter/package.json'), { name: '@sample/format', version: '1.1.0' })
  assert.throws(() => verify(root), /Missing dependency required/)
  write(join(root, 'node_modules/required/package.json'), { name: 'required', version: '2.1.0' })
  assert.equal(verify(root).plugins, preinstalled.length)
})

for (const [title, file, value, error] of [
  ['nested renderer', 'node_modules/a/node_modules/alias/package.json', { name: renderer }, /Frontend dependency/],
  ['optional frontend alias', 'node_modules/x/package.json', { optionalDependencies: { hidden: 'npm:' + renderer + '@*' } }, /Frontend dependency/],
  ['client registration', 'node_modules/x/package.json', { dsh: { client: {} } }, /Client registration/],
  ['copied UI', 'profile/assets/other.js', 'window.__ModuleLoader__.load({id:"example"})', /Official client resource/],
  ['missing dependency', 'node_modules/x/package.json', { dependencies: { semver: '*' } }, /Missing dependency semver/],
  ['missing entry', 'node_modules/@deepseek-ai/dsh-base/package.json', { name: '@deepseek-ai/dsh-base', version: engine, main: './missing.js' }, /Missing package entry/],
  ['wrong engine', 'node_modules/@deepseek-ai/dsh-base/package.json', { name: '@deepseek-ai/dsh-base', version: '1.0.0' }, /Engine version/],
  ['wrong plugin', 'profile/node_modules/@dsh-plugins/dsh-call/package.json', { name: '@dsh-plugins/dsh-call', version: '0.0.1' }, /Plugin version/],
]) {
  test('Reject ' + title, t => {
    const root = fixture(t)
    write(join(root, file), value)
    assert.throws(() => verify(root), error)
  })
}

test('Reject links outside the runtime', t => {
  const root = fixture(t)
  symlinkSync(dirname(root), join(root, 'profile/outside'), 'junction')
  assert.throws(() => verify(root), /External link/)
})

if (process.env.VORA_RUNTIME) test('Assembled runtime', () => {
  const root = process.env.VORA_RUNTIME
  assert.equal(verify(root).plugins, preinstalled.length)
})
